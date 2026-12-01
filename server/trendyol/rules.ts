import { sql } from "drizzle-orm";
import { db } from "../db";
import { channelPrice, digest, TyError } from "./domain";
import { rows, dashboard, json } from "./repository";
import { savePreview, loadPreview } from "./plan";
import type { TyRule, TyDashboard, TyPreview } from "../../shared/trendyol";

function ruleContext(d:TyDashboard) {
  return digest({rules:d.rules,products:d.products.map(p=>({id:p.id,price:p.basePrice,categories:p.categoryIds})),min:d.settings.minPrice,max:d.settings.maxPrice});
}
export async function previewRule(owner:string,rule:TyRule,deleting=false):Promise<TyPreview> {
  const d=await dashboard();
  if (rule.scope!=="general" && !rule.targetId) throw new TyError("Kuralın uygulanacağı ürün veya kategoriyi seçin.");
  if (rule.scope!=="product" && rule.fixedPrice!==null) throw new TyError("Sabit satış fiyatı yalnızca ürün kuralında kullanılabilir.");
  if (rule.scope==="category" && !d.categories.some(c=>c.id===rule.targetId) || rule.scope==="product" && !d.products.some(p=>p.id===rule.targetId)) throw new TyError("Kural hedefi bulunamadı.");
  const rules=d.rules.filter(r=>r.id!==rule.id);
  const oldRule=d.rules.find(r=>r.id===rule.id);
  if (!deleting) rules.push(rule);
  const items:TyPreview["items"]=[];
  for (const p of d.products) {
    const applies=(r:TyRule|undefined)=>!!r && (r.scope==="general" || r.scope==="product" && r.targetId===p.id || r.scope==="category" && p.categoryIds.includes(r.targetId || ""));
    if (!applies(rule) && !applies(oldRule)) continue;
    const errors:string[]=[]; let price:number|undefined;
    try { price=Number(channelPrice(p.basePrice,p.categoryIds,p.id,rules,d.settings).price); } catch(e) { errors.push((e as Error).message); }
    const matches=rule.scope==="general" || rule.scope==="product" && rule.targetId===p.id || rule.scope==="category" && p.categoryIds.includes(rule.targetId || "");
    if (matches || price!==Number(p.channelPrice) || errors.length) items.push({
      productId:p.id,name:p.name,barcode:p.variants[0]?.barcode || "",sku:p.sku,sitePrice:p.channelPrice || p.basePrice,
      salePrice:price,errors,
    });
  }
  const errors=items.some(i=>i.errors.length) ? ["Geçersiz fiyatlar veya çakışan kurallar düzeltilmeden kaydedilemez."] : [];
  const token=await savePreview(owner,{kind:"rule",rule,deleting,context:ruleContext(d),errors});
  return {token:token.token,expiresAt:token.expiresAt,action:"price",environment:d.settings.environment,items,errors};
}
export async function commitRule(owner:string,id:string,token:string,rule:TyRule|null) {
  const d=await dashboard();
  await db.transaction(async tx=>{
    const p=await loadPreview(owner,token,tx), b=p.body;
    if (b.kind!=="rule" || b.rule.id!==id || b.deleting!==!rule || b.context!==ruleContext(d) ||
      b.errors.length || rule && digest(rule)!==digest(b.rule)) throw new TyError("Kural veya katalog değişti. Yeni önizleme oluşturun.",409);
    if (rule) await tx.execute(sql`INSERT INTO ty_rules(id,config) VALUES(${id},${json(rule)}::jsonb) ON CONFLICT(id) DO UPDATE SET config=excluded.config`);
    else await tx.execute(sql`DELETE FROM ty_rules WHERE id=${id}`);
    await tx.execute(sql`INSERT INTO ty_dirty(product_id) SELECT product_id FROM ty_products ON CONFLICT(product_id) DO UPDATE SET changed_at=clock_timestamp()`);
    await tx.execute(sql`UPDATE ty_previews SET consumed_at=now() WHERE token=${token}::uuid`);
  });
  return {success:true};
}
