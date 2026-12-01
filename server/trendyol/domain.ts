import { createHash } from "node:crypto";
import type { TyRule, TySettings, TyAttribute } from "../../shared/trendyol";

export class TyError extends Error {
  constructor(message: string, public status = 400, public uncertain = false, public retryAfter = 0) { super(message); }
}
export const defaults: Omit<TySettings, "credentialsPresent" | "webhookKeyPresent"> = {
  environment: "stage", sellerId: "", publicBaseUrl: "", brandId: null, vatRate: null,
  dimensionalWeight: 1, deliveryDuration:null, shipmentAddressId: null, returningAddressId: null,
  enabled: false, autoStock: false, autoPrice: false, safetyStock: 1, maxStock: 20000,
  minPrice: "1", maxPrice: "999999", connectionCheckedAt: null, catalogCheckedAt: null,
  baselineAt: null, lastOrderSyncAt: null, lastError: null, stockOwnershipConfirmed: false,
  pilotProductIds:[],pilotVerifiedAt:null,
};
export const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value,(_key,v)=>
  v && typeof v==="object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v
)).digest("hex");
export function cents(value: string | number): bigint {
  const s = String(value);
  if (!/^-?\d{1,10}(?:\.\d{1,2})?$/.test(s)) throw new TyError("Tutar en fazla iki ondalık basamak içermeli.");
  const [whole, fraction = ""] = s.replace("-", "").split(".");
  return (BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"))) * (s.startsWith("-") ? -1n : 1n);
}
const divideRound = (n: bigint, d: bigint) => n >= 0n ? (n + d / 2n) / d : -((-n + d / 2n) / d);
export function channelPrice(base: string, categoryIds: string[], productId: string, rules: TyRule[], settings: Pick<TySettings, "minPrice" | "maxPrice">) {
  const matching = rules.filter(r => r.scope === "general" || (r.scope === "product" ? r.targetId === productId : categoryIds.includes(r.targetId || "")));
  const rank = (r: TyRule) => r.scope === "product" ? 2 : r.scope === "category" ? 1 : 0;
  matching.sort((a,b) => rank(b) - rank(a) || b.priority - a.priority);
  const rule = matching[0];
  if (rule && matching[1] && rank(rule) === rank(matching[1]) && rule.priority === matching[1].priority) {
    throw new TyError("Aynı öncelikte birden fazla fiyat kuralı var. Kural önceliğini düzeltin.");
  }
  let amount = cents(base);
  if (rule) {
    const percent = cents(rule.percent);
    if (percent < -10000n || percent > 1000000n) throw new TyError("Yüzde oranı -100 ile 10000 arasında olmalı.");
    amount = rule.fixedPrice != null ? cents(rule.fixedPrice) : divideRound(amount * (10000n + percent), 10000n) + cents(rule.fixed);
    if (rule.rounding !== "cent") {
      const ending = rule.rounding === "up_90" ? 90n : 99n;
      let rounded = (amount / 100n) * 100n + ending;
      if (rounded < amount) rounded += 100n;
      amount = rounded;
    }
  }
  if (amount <= 0n || amount < cents(settings.minPrice) || amount > cents(settings.maxPrice)) throw new TyError("Hesaplanan fiyat güvenli fiyat sınırlarının dışında.");
  return { price: `${amount / 100n}.${String(amount % 100n).padStart(2, "0")}`, ruleName: rule?.name || "Katalog Fiyatı" };
}
export function quantity(stock: number, active: boolean, safety: number, max: number) {
  return active ? Math.max(0, Math.min(20000, max, Math.floor(stock) - safety)) : 0;
}
export function normalizeRemote(data: any, approved: boolean) {
  return (data.content || []).flatMap((p: any) => (p.variants || [p]).map((v: any) => ({
    barcode: String(v.barcode), title: String(p.title || ""), description:String(p.description || ""),
    images:(p.images || p.media || []).map((i:any)=>i.url), productMainId: String(p.productMainId || ""),
    contentId: approved ? String(p.contentId) : null, categoryId: p.category?.id ?? p.categoryId,
    brandId: p.brand?.id ?? p.brandId, stockCode: v.stockCode || "", quantity: Number(v.stock?.quantity ?? v.quantity ?? 0),
    vatRate:v.vatRate,origin:v.origin,dimensionalWeight:v.dimensionalWeight,
    shipmentAddressId:v.shipmentAddressId,returningAddressId:v.returningAddressId,deliveryDuration:v.deliveryOption?.deliveryDuration,
    salePrice: Number(v.price?.salePrice ?? v.salePrice ?? 0),
    listPrice: Number(v.price?.listPrice ?? v.listPrice ?? v.price?.salePrice ?? v.salePrice ?? 0),
    status: approved ? v.archived ? "archived" : v.onSale ? "live" : "approved" : p.status === "rejected" ? "rejected" : "pending",
    attributes: [...(p.attributes || []), ...(v.attributes || [])],
    errors: (p.rejectReasonDetails || []).map((r: any) => r.rejectReasonDetail || r.rejectReason).join(" "),
  })));
}
export function minimalStockEvents(body: any) {
  const packages = Array.isArray(body?.content) ? body.content : [body];
  return packages.flatMap((p: any) => {
    const created = Number(p.orderDate);
    const modified = Number(p.lastModifiedDate ?? p.packageLastModifiedDate ?? 0);
    if (!Number.isSafeInteger(created) || !Number.isSafeInteger(modified) || !p.orderNumber || !Array.isArray(p.lines)) throw new TyError("Stok bildirimi biçimi geçersiz.");
    return p.lines.flatMap((l: any) => {
      const lineId = l.lineId ?? l.id;
      const n = Number(l.quantity);
      if (!lineId || !l.barcode || !Number.isSafeInteger(n) || n < 0 || n > 20000) throw new TyError("Sipariş satırı geçersiz.");
      const base = {
        orderId: String(p.orderNumber), lineId: String(lineId), barcode: String(l.barcode), quantity: n,
        created, modified, status: String(l.orderLineItemStatusName || p.shipmentPackageStatus || p.status || "").toUpperCase().replaceAll("_",""),
      };
      const ids = (l.discountDetails || []).map((d:any)=>d.lineItemId).filter((id:any)=>id!=null).map(String);
      return ids.length===n && new Set(ids).size===n ? ids.map((itemId:string)=>({...base,itemId,quantity:1})) : [{...base,itemId:null}];
    });
  });
}
export function validAttribute(a: TyAttribute) {
  return Number.isInteger(a.attributeId) && a.attributeId > 0 &&
    ((!!a.attributeValue?.trim() && !a.attributeValueIds?.length) ||
    (!a.attributeValue && !!a.attributeValueIds?.length && a.attributeValueIds.every(v => Number.isInteger(v) && v > 0)));
}
