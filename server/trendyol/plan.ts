import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import sharp from "sharp";
import { sql } from "drizzle-orm";
import { db } from "../db";
import { digest, quantity, validAttribute, TyError } from "./domain";
import { rows, json, dashboard, assertReady } from "./repository";
import { reference } from "./reference";
import type { TyAction, TyAttribute, TyDashboard, TyPreview, TyProduct, TyMapping } from "../../shared/trendyol";

export interface Operation { path: string; method: string; items: any[]; fingerprint: string }
export interface ProductPlan { productId: string; operations: Operation[]; sourceHash: string }
export interface TransferPlan { action: TyAction; products: ProductPlan[]; items: TyPreview["items"]; errors: string[]; environment: string }

function publicAddress(address: string) {
  if (isIP(address) === 4) {
    const p = address.split(".").map(Number);
    return p[0] !== 0 && p[0] !== 10 && p[0] !== 127 && p[0] < 224 &&
      !(p[0] === 169 && p[1] === 254) && !(p[0] === 172 && p[1] >= 16 && p[1] <= 31) &&
      !(p[0] === 192 && (p[1] === 168 || p[1] === 0)) && !(p[0] === 100 && p[1] >= 64 && p[1] <= 127);
  }
  // IPv4-mapped and non-global IPv6 must not bypass the IPv4 checks.
  return /^2[0-9a-f]{3}:/i.test(address);
}
export async function publicHttps(raw: string) {
  let url: URL;
  try { url = new URL(raw); } catch { throw new TyError("Herkese açık HTTPS adresi gerekli."); }
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) throw new TyError("Herkese açık HTTPS adresi gerekli.");
  const addresses = await lookup(url.hostname, { all: true }).catch(() => []);
  if (!addresses.length || addresses.some(a => !publicAddress(a.address))) throw new TyError("Adres herkese açık bir sunucuya çözümlenmiyor.");
  return url;
}
export function imageUrls(images: string[], base: string) {
  return images.map(image => {
    let u: URL;
    try { u = new URL(image, base || undefined); } catch { throw new TyError("Görseller için herkese açık mağaza adresini tanımlayın."); }
    if (u.protocol !== "https:" || u.username || u.password) throw new TyError("Görseller HTTPS olmalı.");
    return {url:u.toString()};
  });
}
async function checkImage(url: string) {
  await publicHttps(url);
  const res = await fetch(url, { signal:AbortSignal.timeout(15000), redirect:"error" });
  if (!res.ok || !res.headers.get("content-type")?.startsWith("image/") || !res.body) throw new TyError("Ürün görseline herkese açık erişim sağlanamadı.");
  const chunks: Uint8Array[] = [];
  let length=0;
  for await (const chunk of res.body as any) {
    length+=chunk.length;
    if (length>12*1024*1024) { await res.body.cancel().catch(()=>{}); throw new TyError("Ürün görseli 12 MB sınırını aşıyor."); }
    chunks.push(chunk);
  }
  const metadata=await sharp(Buffer.concat(chunks)).metadata().catch(()=>null);
  if (!metadata?.width || !metadata.height) throw new TyError("Ürün görseli okunamıyor.");
  // 1200x1800 is the provider's recommendation, not a justification to stretch originals.
}
export async function validateAttributes(categoryId: number, values: TyAttribute[]) {
  const metadata = (await reference("attributes",categoryId)).items;
  const seen = new Set<number>();
  for (const a of values) {
    if (seen.has(a.attributeId) || !validAttribute(a)) throw new TyError("Özellik değerleri eksik veya yineleniyor.");
    seen.add(a.attributeId);
    const m = metadata.find(m => m.attribute.id === a.attributeId);
    if (!m) throw new TyError(`Özellik bu kategoriye ait değil: ${a.attributeId}`);
    if (a.attributeValue && !m.allowCustom) throw new TyError(`${m.attribute.name} için listeden değer seçin.`);
    if (a.attributeValueIds) {
      if (a.attributeValueIds.length > 1 && !m.allowMultipleAttributeValues) throw new TyError(`${m.attribute.name} tek değer alabilir.`);
      let page=0, total=1; const allowed = new Set<number>();
      do {
        const data=await reference("values",categoryId,a.attributeId,page);
        data.items.forEach(v=>allowed.add(v.id));
        total=data.totalPages || 1;
        if (total>1000) throw new TyError("Özellik değerlerinin tamamı doğrulanamadı.");
      } while (++page<total);
      if (a.attributeValueIds.some(v=>!allowed.has(v))) throw new TyError(`${m.attribute.name} için geçersiz değer.`);
    }
  }
  for (const m of metadata) if (m.required && !seen.has(m.attribute.id)) throw new TyError(`Zorunlu özellik eksik: ${m.attribute.name}`);
  return metadata;
}
export function variantAttributes(mapping:TyMapping,size:string|null,color:string|null) {
  const webId=mapping.webColorAttributeId || null;
  const attrs=[...mapping.attributes.filter(a=>a.attributeId!==mapping.sizeAttributeId && a.attributeId!==mapping.colorAttributeId && a.attributeId!==webId)];
  if (webId) {
    const web=mapping.webColorValues?.[color || ""];
    if (!web) throw new TyError(`Web Color eşleştirmesi eksik: ${color || "Tanımsız"}`);
    attrs.push(web);
  }
  for (const [attributeId,entries,key,label] of [
    [mapping.sizeAttributeId,mapping.sizeValues,size,"Beden"],
    [mapping.colorAttributeId,mapping.colorValues,color,"Renk"],
  ] as const) {
    if (attributeId) {
      if (!entries[key || ""]) throw new TyError(`${label} eşleştirmesi eksik: ${key || "Tanımsız"}`);
      attrs.push(entries[key || ""]);
    }
  }
  return attrs;
}
function assertDimensions(mapping:TyMapping,size:string|null,color:string|null,metadata:any[]) {
  if (size && metadata.some(a=>a.varianter) && !mapping.sizeAttributeId) throw new TyError("HANK bedenleri için ayrı beden özelliğini ve değerlerini eşleştirin.");
  if (color && metadata.some(a=>a.slicer) && !mapping.colorAttributeId) throw new TyError("HANK renkleri için ayrı renk özelliğini ve değerlerini eşleştirin.");
}
function remoteAttribute(a:any):TyAttribute {
  const ids=a.attributeValueIds || (a.attributeValueId!=null ? [a.attributeValueId] : null);
  return {attributeId:a.attributeId,...(ids ? {attributeValueIds:ids} : {attributeValue:a.attributeValue ?? a.customAttributeValue})};
}
export function sourceHash(p: TyProduct, data: TyDashboard, action:TyAction) {
  if (action==="price") return digest({id:p.id,price:p.channelPrice,locked:p.priceLocked,disconnected:p.disconnected,
    variants:p.variants.map(v=>({id:v.id,barcode:v.barcode})),environment:data.settings.environment,sellerId:data.settings.sellerId,
    min:data.settings.minPrice,max:data.settings.maxPrice});
  if (action==="stock") return digest({id:p.id,active:p.active,locked:p.stockLocked,disconnected:p.disconnected,
    variants:p.variants.map(v=>({id:v.id,barcode:v.barcode,stock:v.stock,active:(v as any).active})),
    environment:data.settings.environment,sellerId:data.settings.sellerId,safety:data.settings.safetyStock,max:data.settings.maxStock});
  return digest({product:{id:p.id,sku:p.sku,name:p.name,basePrice:p.basePrice,images:p.images,
    categoryId:p.categoryId,categoryIds:p.categoryIds,channelPrice:p.channelPrice,title:p.title,
    description:p.description,sourceDescription:p.sourceDescription,active:p.active,modelId:p.modelId,priceLocked:p.priceLocked,stockLocked:p.stockLocked,
    disconnected:p.disconnected,variants:p.variants.map(v=>({id:v.id,sku:v.sku,barcode:v.barcode,stock:v.stock,size:v.size,color:v.color,active:(v as any).active}))}, settings:{
    environment:data.settings.environment,sellerId:data.settings.sellerId,brandId:data.settings.brandId,
    publicBaseUrl:data.settings.publicBaseUrl,vatRate:data.settings.vatRate,dimensionalWeight:data.settings.dimensionalWeight,
    deliveryDuration:data.settings.deliveryDuration,
    shipmentAddressId:data.settings.shipmentAddressId,returningAddressId:data.settings.returningAddressId,
    safetyStock:data.settings.safetyStock,maxStock:data.settings.maxStock,
  },mapping:data.mappings.find(m=>m.localCategoryId===p.categoryId)});
}
export async function transferPlan(ids: string[], action: TyAction, verifyImages = false, options:{allowUnchanged?:boolean}={}): Promise<TransferPlan> {
  const data=await dashboard(), s=data.settings;
  const plan: TransferPlan={action,products:[],items:[],errors:[],environment:s.environment};
  try { assertReady(s,action!=="withdraw" && action!=="archive"); } catch(e) { plan.errors.push((e as Error).message); }
  if (!ids.length || ids.length>1000 || new Set(ids).size!==ids.length) throw new TyError("1 ile 1000 arasında benzersiz ürün seçin.");
  const originals=await rows(sql`SELECT id,description,is_active FROM products WHERE id IN (SELECT jsonb_array_elements_text(${json(ids)}::jsonb))`);
  const listings=await rows(sql`SELECT * FROM ty_listings WHERE product_id IN (SELECT jsonb_array_elements_text(${json(ids)}::jsonb))`);
  const [backlog]=await rows(sql`SELECT count(*)::int AS n FROM ty_stock_events WHERE processed_at IS NULL`);
  for (const id of ids) {
    const p=data.products.find(p=>p.id===id), original=originals.find(p=>p.id===id);
    if (!p || !original) { plan.errors.push("Seçili ürünlerden biri artık bulunmuyor."); continue; }
    const errors: string[]=[];
    const operations:Operation[]=[];
    const add = (path:string,method:string,items:any[]) => {
      for (let i=0;i<items.length;i+=1000) {
        const chunk=items.slice(i,i+1000);
        if (chunk.length) operations.push({path,method,items:chunk,fingerprint:digest({path,method,items:chunk})});
      }
    };
    const prefix=`/product/sellers/${s.sellerId}/products`;
    const inventory=`/inventory/sellers/${s.sellerId}/products/price-and-inventory`;
    if (p.disconnected) errors.push("Ürünün kanal bağlantısı kapalı.");
    if (!p.variants.length) errors.push("Stok varyantı bulunmuyor.");
    const inventoryItems:any[]=[], createItems:any[]=[], draftItems:any[]=[], deliveryItems:any[]=[], contentItems=new Map<string,any>(), variantItems:any[]=[], restoreItems:any[]=[];
    const mapping=data.mappings.find(m=>m.localCategoryId===p.categoryId);
    const title=p.title || p.name, description=p.description || original.description || "";
    let images:{url:string}[]=[];
    if (action==="create" || action==="content") {
      errors.push(...p.errors);
      if (!s.brandId || s.vatRate==null) errors.push("Marka ve KDV seçin.");
      if (!title.trim() || title.length>100) errors.push("Başlık 1 ile 100 karakter arasında olmalı.");
      if (!description.trim() || description.length>30000) errors.push("Açıklama 1 ile 30000 karakter arasında olmalı.");
      if (!p.images.length) errors.push("En az 1 ürün görseli gerekli.");
      try {
        images=imageUrls(p.images.slice(0,8),s.publicBaseUrl);
        if (verifyImages) for (const image of images) await checkImage(image.url);
      } catch(e) { errors.push(e instanceof TyError ? e.message : "Görsellerin erişimi doğrulanamadı."); }
    }
    for (const v of p.variants) {
      const l=listings.find(l=>l.variant_id===v.id);
      const ve:string[]=[];
      let q=quantity(v.stock,original.is_active && (v as any).active!==false,s.safetyStock,s.maxStock);
      if (action==="withdraw" || action==="archive") q=0;
      const remote=!!l.remote_identity;
      if (action==="create" && remote && l.status!=="archived" || action!=="create" && !remote) continue;
      if (!/^[A-Za-z0-9ĞğÜüŞşİıÖöÇç._-]{1,40}$/.test(v.barcode)) ve.push("Barkod biçimi geçersiz.");
      if ((v.sku || "").length>100 || !v.sku) ve.push("Stok kodu 1 ile 100 karakter arasında olmalı.");
      if (["price","stock","withdraw","archive","content"].includes(action) && !remote) ve.push("Önce mevcut ilanı bağlayın veya yeni ürünü gönderin.");
      const stockWrite=["stock","create"].includes(action);
      if (stockWrite && p.stockLocked) ve.push("Bu üründe stok kilitli.");
      if (stockWrite && (!s.baselineAt || !s.stockOwnershipConfirmed)) ve.push("Ortak stok başlangıcı ve stok sahipliği onaylanmalı.");
      if (stockWrite && q>0 && (backlog.n || !s.lastOrderSyncAt || Date.now()-Date.parse(s.lastOrderSyncAt)>5*60000)) ve.push("Sipariş takibi güncel değil. Stok gönderimi güvenlik için bekletildi.");
      if (action==="price" && p.priceLocked) ve.push("Bu üründe fiyat kilitli.");
      if ((action==="price" || action==="create") && !p.channelPrice) ve.push("Geçerli kanal fiyatı hesaplanamadı.");
      const price=Number(p.channelPrice);
      const entry={productId:p.id,name:p.name,barcode:v.barcode,sku:v.sku,sitePrice:p.basePrice,errors:ve,
        ...(["price","create"].includes(action) ? {salePrice:price}:{}), ...(["stock","create","withdraw","archive"].includes(action) ? {quantity:q}:{})};
      plan.items.push(entry);
      if (action==="create" && remote) {
        // Listing was archived on Trendyol. Bring it back instead of creating it again.
        restoreItems.push({barcode:v.barcode,archived:false});
        inventoryItems.push({barcode:v.barcode,quantity:q,salePrice:price,listPrice:price});
      } else if (action==="create") {
        if (!["not_sent","missing","rejected"].includes(l.status)) ve.push("Önceki oluşturma işleminin sonucu kontrol edilmeli.");
        if (mapping) {
          try {
            const attrs=variantAttributes(mapping,v.size,v.color);
            const metadata=await validateAttributes(mapping.categoryId,attrs);
            assertDimensions(mapping,v.size,v.color,metadata);
            createItems.push({
              barcode:v.barcode,title,description,productMainId:p.modelId,brandId:s.brandId,categoryId:mapping.categoryId,
              quantity:q,stockCode:v.sku,dimensionalWeight:s.dimensionalWeight,vatRate:s.vatRate,
              listPrice:price,salePrice:price,images,attributes:attrs,
              ...(s.shipmentAddressId ? {shipmentAddressId:s.shipmentAddressId}:{}),
              ...(s.returningAddressId ? {returningAddressId:s.returningAddressId}:{}),
              ...(s.deliveryDuration!=null ? {deliveryOption:{deliveryDuration:s.deliveryDuration}}:{}),
            });
          } catch(e) { ve.push((e as Error).message); }
        }
      } else if (action==="price" && (l.last_price!==p.channelPrice || Number(l.remote_identity?.listPrice)!==price)) inventoryItems.push({barcode:v.barcode,salePrice:price,listPrice:price});
      else if (action==="stock" && l.last_stock!==q) inventoryItems.push({barcode:v.barcode,quantity:q});
      else if ((action==="withdraw" || action==="archive") && l.last_stock!==0) inventoryItems.push({barcode:v.barcode,quantity:0});
      else if (action==="content" && remote) {
        if (v.contentId && mapping && (l.remote_identity.categoryId!==mapping.categoryId || l.remote_identity.brandId!==s.brandId || l.remote_identity.productMainId!==p.modelId)) ve.push("Onaylı ürünün marka, model veya kategorisi değiştirilemez.");
        try {
          if (!mapping) throw new TyError("Kategori eşleştirmesi eksik.");
          const attrs=variantAttributes(mapping,v.size,v.color);
          const metadata=await validateAttributes(mapping.categoryId,attrs);
          assertDimensions(mapping,v.size,v.color,metadata);
          if (!v.contentId) {
            draftItems.push({barcode:v.barcode,title,description,images,attributes:attrs,stockCode:v.sku,productMainId:p.modelId,categoryId:mapping.categoryId,brandId:s.brandId,
              dimensionalWeight:s.dimensionalWeight,vatRate:s.vatRate});
          } else {
            const oldAttrs=(l.remote_identity.attributes || []).map(remoteAttribute);
            for (const m of metadata.filter(m=>m.varianter || m.slicer)) {
              const old=oldAttrs.find((a:TyAttribute)=>a.attributeId===m.attribute.id), selected=attrs.find(a=>a.attributeId===m.attribute.id);
              if (digest(old || null)!==digest(selected || null)) throw new TyError(`${m.attribute.name} onaydan sonra değiştirilemez.`);
            }
            const contentAttrs=new Map<number,TyAttribute>();
            for (const a of [...oldAttrs,...attrs]) if (!metadata.find(m=>m.attribute.id===a.attributeId)?.varianter) contentAttrs.set(a.attributeId,a);
            const content={contentId:Number(v.contentId),title,description,images,attributes:[...contentAttrs.values()].sort((a,b)=>a.attributeId-b.attributeId)};
            const existing=contentItems.get(v.contentId);
            if (existing && digest(existing)!==digest(content)) throw new TyError("Aynı Trendyol içeriğine farklı renk veya özellikler eşleştirildi.");
            if (l.last_content_hash!==digest(content)) contentItems.set(v.contentId,content);
            const variant:any={barcode:v.barcode};
            if (l.remote_identity.stockCode!==v.sku) variant.stockCode=v.sku;
            if (l.remote_identity.vatRate!==s.vatRate) variant.vatRate=s.vatRate;
            if (s.shipmentAddressId!=null && l.remote_identity.shipmentAddressId!==s.shipmentAddressId) variant.shipmentAddressId=s.shipmentAddressId;
            if (s.returningAddressId!=null && l.remote_identity.returningAddressId!==s.returningAddressId) variant.returningAddressId=s.returningAddressId;
            if (Object.keys(variant).length>1) variantItems.push(variant);
            if (s.deliveryDuration!=null && l.remote_identity.deliveryDuration!==s.deliveryDuration) deliveryItems.push({barcode:v.barcode,deliveryOptions:{deliveryDuration:s.deliveryDuration}});
          }
        } catch(e) { ve.push((e as Error).message); }
      }
    }
    add(`${prefix}/archive-state`,"PUT",restoreItems);
    add(`/product/sellers/${s.sellerId}/v2/products`,"POST",createItems);
    add(inventory,"POST",inventoryItems);
    add(`${prefix}/content-bulk-update`,"POST",[...contentItems.values()]);
    add(`${prefix}/variant-bulk-update`,"POST",variantItems);
    add(`${prefix}/delivery-info-bulk-update`,"POST",deliveryItems);
    add(`${prefix}/unapproved-bulk-update`,"POST",draftItems);
    if (action==="withdraw" || action==="archive") add(`${prefix}/archive-state`,"PUT",p.variants.filter(v=>listings.find(l=>l.variant_id===v.id)?.remote_identity).map(v=>({barcode:v.barcode,archived:true})));
    if (!options.allowUnchanged && !operations.length && !errors.length) errors.push("Gönderilecek değişiklik yok. Mevcut ilanlar yeniden oluşturulmaz.");
    const entries=plan.items.filter(item=>item.productId===id);
    for (const item of entries) item.errors.push(...errors);
    if (!entries.length) plan.errors.push(...errors);
    plan.products.push({productId:id,operations,sourceHash:sourceHash(p,data,action)});
  }
  return plan;
}
export async function savePreview(ownerId:string, body:any): Promise<{token:string;expiresAt:string}> {
  const [p]=await rows(sql`INSERT INTO ty_previews(owner_id,body) VALUES(${ownerId},${json(body)}::jsonb) RETURNING token,expires_at`);
  return {token:p.token,expiresAt:new Date(p.expires_at).toISOString()};
}
export async function createPreview(ownerId:string, ids:string[], action:TyAction) {
  const plan=await transferPlan(ids,action,true);
  return {...plan,...await savePreview(ownerId,{kind:"transfer",plan}),environment:plan.environment as "stage"|"production"};
}
export async function loadPreview(ownerId:string, token:string, executor:Pick<typeof db,"execute">=db) {
  const [p]=await rows(sql`SELECT * FROM ty_previews WHERE token=${token}::uuid AND owner_id=${ownerId}
    AND expires_at>now() AND consumed_at IS NULL FOR UPDATE`,executor);
  if (!p) throw new TyError("Önizleme süresi doldu veya daha önce kullanıldı. Yeniden önizleyin.",409);
  return p;
}
