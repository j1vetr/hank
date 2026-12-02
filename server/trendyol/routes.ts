import { Router, type Express, type RequestHandler } from "express";
import { timingSafeEqual, createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { db } from "../db";
import { rows, settings, patchSettings, dashboard, json, assertReady } from "./repository";
import { TrendyolClient } from "./client";
import { digest, cents, quantity, TyError } from "./domain";
import { reference } from "./reference";
import { discoverCatalog, linkVariant, findRemote } from "./catalog";
import { createPreview, loadPreview, transferPlan, publicHttps } from "./plan";
import { previewRule, commitRule } from "./rules";
import { enqueue, scanChanges, workerTick } from "./worker";
import { persistStockEvents, pollOrders } from "./inventory";
import { decryptCredentials, encryptCredentials, type StoredTrendyolCredentials } from "./credentialCrypto";
import { loadCredentials } from "./credentials";
import type { TySettings } from "../../shared/trendyol";

const decimal=z.string().regex(/^-?\d{1,10}(\.\d{1,2})?$/);
const id=z.string().min(1).max(100);
const attribute=z.object({attributeId:z.number().int().positive(),attributeValueIds:z.array(z.number().int().positive()).min(1).max(100).optional(),attributeValue:z.string().trim().min(1).max(1000).optional()});
const ruleSchema=z.object({
  id:z.string().uuid(),name:z.string().trim().min(1).max(100),scope:z.enum(["general","category","product"]),targetId:id.nullable(),
  priority:z.number().int().min(0).max(10000),percent:decimal,fixed:decimal,fixedPrice:decimal.nullable(),rounding:z.enum(["cent","up_90","up_99"]),
});
const mappingSchema=z.object({
  localCategoryId:id,categoryId:z.number().int().positive(),categoryName:z.string().max(1000),
  attributes:z.array(attribute).max(100),sizeAttributeId:z.number().int().positive().nullable(),colorAttributeId:z.number().int().positive().nullable(),
  sizeValues:z.record(attribute),colorValues:z.record(attribute),
});
const settingsSchema=z.object({
  environment:z.enum(["stage","production"]).optional(),sellerId:z.string().regex(/^\d*$/).max(30).optional(),
  publicBaseUrl:z.string().max(500).optional(),brandId:z.number().int().positive().nullable().optional(),
  vatRate:z.union([z.literal(0),z.literal(1),z.literal(10),z.literal(20)]).nullable().optional(),
  dimensionalWeight:z.number().min(0.01).max(1000).optional(),shipmentAddressId:z.number().int().nonnegative().nullable().optional(),
  deliveryDuration:z.union([z.literal(0),z.literal(1)]).nullable().optional(),
  returningAddressId:z.number().int().nonnegative().nullable().optional(),
  enabled:z.boolean().optional(),autoStock:z.boolean().optional(),autoPrice:z.boolean().optional(),
  safetyStock:z.number().int().min(0).max(20000).optional(),maxStock:z.number().int().min(0).max(20000).optional(),
  minPrice:decimal.optional(),maxPrice:decimal.optional(),stockOwnershipConfirmed:z.boolean().optional(),
});
const confirm=z.object({confirmed:z.literal(true)});
const credentialSchema=z.object({
  sellerId:z.string().trim().regex(/^\d+$/).max(30),
  environment:z.enum(["stage","production"]),
  apiKey:z.string().trim().min(1).max(4096).regex(/^[^\s:]+$/).optional(),
  apiSecret:z.string().trim().min(1).max(4096).regex(/^\S+$/).optional(),
}).strict().refine(v=>!!v.apiKey===!!v.apiSecret);
const action=z.enum(["create","content","stock","price","withdraw","archive"]);
const uuid=z.string().uuid();
function safe(handler:(req:any,res:any)=>Promise<any>):RequestHandler {
  return (req,res)=>{ void handler(req,res).catch((e:any)=>{
    if (e instanceof z.ZodError) return res.status(400).json({error:"Form bilgileri geçersiz. Alanları ve sayı biçimlerini kontrol edin."});
    if (e instanceof TyError) return res.status(e.status>=400 && e.status<600 ? e.status : 400).json({error:e.message});
    if (e?.code==="23505") return res.status(409).json({error:"Barkod, model veya işlem başka bir kayda bağlı. Eşleştirmeyi kontrol edin."});
    return res.status(500).json({error:"İşlem tamamlanamadı. Kaydı yenileyip tekrar deneyin."});
  }); };
}
async function saveSettings(body:unknown, credentials?:z.infer<typeof credentialSchema>) {
  return db.transaction(async tx=>{
  await tx.execute(sql`SELECT id FROM ty_settings WHERE id=1 FOR UPDATE`);
  const patch:Partial<TySettings>=settingsSchema.parse(body);
  const old=await settings(tx), next={...old,...patch};
  if (cents(next.minPrice)<=0n || cents(next.maxPrice)<cents(next.minPrice)) throw new TyError("Güvenli fiyat sınırları geçersiz.");
  if (next.publicBaseUrl) {
    const url=await publicHttps(next.publicBaseUrl);
    if (url.pathname!=="/" || url.search || url.hash) throw new TyError("Mağaza adresi yalnızca HTTPS alan adı olmalı.");
  }
  if (next.publicBaseUrl!==old.publicBaseUrl) {
    patch.webhookRegisteredAt=null;
    next.webhookRegisteredAt=null;
  }
  const identityChanged=next.environment!==old.environment || next.sellerId!==old.sellerId;
  if (identityChanged) {
    if (old.enabled) throw new TyError("Mağaza veya ortam değiştirmeden önce aktarımı durdurun.");
    const [r]=await rows(sql`SELECT EXISTS(SELECT 1 FROM ty_listings WHERE remote_identity IS NOT NULL)
      OR EXISTS(SELECT 1 FROM ty_jobs) AS used`,tx);
    if (r.used) throw new TyError("Bu bağlantı mağazaya bağlı kayıtlar içeriyor. Ortamı sessizce değiştirmek güvenli değil.");
    Object.assign(patch,{connectionCheckedAt:null,catalogCheckedAt:null,baselineAt:null,lastOrderSyncAt:null,enabled:false,autoStock:false,autoPrice:false,webhookRegisteredAt:null,shipmentAddressId:null,returningAddressId:null,brandId:null});
    await tx.execute(sql`DELETE FROM ty_remote`);
    await tx.execute(sql`DELETE FROM ty_reference WHERE split_part(key,':',3)='addresses'`);
  }
  if (credentials) {
    const [stored]=await rows(sql`SELECT secret_config FROM ty_settings WHERE id=1`,tx);
    let value:StoredTrendyolCredentials={};
    try { value=stored.secret_config?decryptCredentials(stored.secret_config):{}; }
    catch (error) { if (!credentials.apiKey || !credentials.apiSecret) throw error; }
    if (credentials.apiKey && credentials.apiSecret) {
      value.apiKey=credentials.apiKey;
      value.apiSecret=credentials.apiSecret;
      Object.assign(patch,{connectionCheckedAt:null,catalogCheckedAt:null,lastError:null,enabled:false,autoStock:false,autoPrice:false});
      await tx.execute(sql`DELETE FROM ty_reference WHERE split_part(key,':',3)='addresses'`);
    } else if (!old.credentialsPresent) {
      throw new TyError("API Key ve API Secret alanlarının ikisini de doldurun.");
    }
    if (!value.webhookKey && (!process.env.TRENDYOL_WEBHOOK_KEY || process.env.TRENDYOL_WEBHOOK_KEY.length<32)) value.webhookKey=randomBytes(32).toString("hex");
    await tx.execute(sql`UPDATE ty_settings SET secret_config=${encryptCredentials(value)} WHERE id=1`);
  }
  if (next.enabled && !credentials) {
    assertReady(next);
    if (!next.catalogCheckedAt || !next.baselineAt || !next.stockOwnershipConfirmed) throw new TyError("Katalog kontrolünü, stok sahipliğini ve stok başlangıcını tamamlayın.");
    if (next.autoStock && (!next.webhookKeyPresent || !next.webhookRegisteredAt)) throw new TyError("Otomatik stok için önce bildirim bağlantısını kaydedin.");
  }
  const result=await patchSettings(patch,tx);
  if (next.enabled && (!old.enabled || next.autoPrice!==old.autoPrice || next.autoStock!==old.autoStock || next.safetyStock!==old.safetyStock || next.maxStock!==old.maxStock)) {
    await tx.execute(sql`INSERT INTO ty_dirty(product_id) SELECT product_id FROM ty_products ON CONFLICT(product_id) DO UPDATE SET changed_at=clock_timestamp()`);
  }
  return result;
  });
}
export function registerTrendyolRoutes(app:Express,requireAdmin:RequestHandler) {
  const router=Router();
  router.use(requireAdmin);
  router.use((_req,res,next)=>{res.setHeader("Cache-Control","no-store");next();});
  router.get("/",safe(async(_req,res)=>res.json(await dashboard())));
  router.put("/settings",safe(async(req,res)=>res.json(await saveSettings(req.body))));
  router.put("/credentials",safe(async(req,res)=>{
    const input=credentialSchema.parse(req.body);
    res.json(await saveSettings({sellerId:input.sellerId,environment:input.environment},input));
  }));
  router.post("/connection",safe(async(_req,res)=>{
    const result=await db.transaction(async tx=>{
      // Serialize credential changes with verification so an old success cannot approve new keys.
      await tx.execute(sql`SELECT id FROM ty_settings WHERE id=1 FOR UPDATE`);
      try {
        const addresses=await reference("addresses",0,0,0,"",true);
        const checkedAt=new Date().toISOString();
        await patchSettings({connectionCheckedAt:checkedAt,lastError:null},tx);
        return {success:true,checkedAt,addresses:addresses.items};
      } catch (error) {
        const message=error instanceof TyError?error.message:"Bağlantı doğrulanamadı. Tekrar deneyin.";
        await patchSettings({connectionCheckedAt:null,lastError:message},tx);
        return {error};
      }
    });
    if ("error" in result) throw result.error;
    res.json(result);
  }));
  router.post("/catalog",safe(async(_req,res)=>res.json(await discoverCatalog())));
  router.get("/remote",safe(async(req,res)=>{
    const page=z.coerce.number().int().min(0).max(10000).parse(req.query.page || 0);
    const search=z.string().max(100).parse(req.query.search || "");
    const [r]=await rows(sql`SELECT count(*)::int AS n FROM ty_remote WHERE config->>'title' ILIKE ${`%${search}%`} OR barcode ILIKE ${`%${search}%`}`);
    const items=await rows(sql`SELECT config FROM ty_remote WHERE config->>'title' ILIKE ${`%${search}%`} OR barcode ILIKE ${`%${search}%`} ORDER BY barcode LIMIT 30 OFFSET ${page*30}`);
    res.json({items:items.map(i=>i.config),totalPages:Math.ceil(r.n/30)});
  }));
  router.get("/reference",safe(async(req,res)=>{
    const kind=z.enum(["categories","brands","addresses","attributes","values"]).parse(req.query.kind);
    const number=(n:unknown)=>z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).parse(n || 0);
    res.json(await reference(kind,number(req.query.categoryId),number(req.query.attributeId),number(req.query.page),z.string().max(100).parse(req.query.search || ""),req.query.force==="true"));
  }));
  router.put("/mappings/:categoryId",safe(async(req,res)=>{
    const mapping=mappingSchema.parse(req.body);
    if (mapping.localCategoryId!==req.params.categoryId) throw new TyError("Kategori kimliği uyuşmuyor.");
    const leaf=(await reference("categories")).items.find(c=>c.id===mapping.categoryId);
    if (!leaf) throw new TyError("Trendyol'da en alt kategori seçilmeli.");
    const metadata=(await reference("attributes",mapping.categoryId)).items;
    if (mapping.sizeAttributeId && !metadata.find(m=>m.attribute.id===mapping.sizeAttributeId)?.varianter) throw new TyError("Beden için kategorinin varyant özelliğini seçin.");
    if (mapping.colorAttributeId && !metadata.find(m=>m.attribute.id===mapping.colorAttributeId)?.slicer) throw new TyError("Renk için kategorinin renk ayırıcı özelliğini seçin.");
    if (mapping.sizeAttributeId===mapping.colorAttributeId && mapping.sizeAttributeId) throw new TyError("Beden ve renk aynı özellik olamaz.");
    for (const a of Object.values(mapping.sizeValues)) if (a.attributeId!==mapping.sizeAttributeId) throw new TyError("Beden değerinin özellik kimliği uyuşmuyor.");
    for (const a of Object.values(mapping.colorValues)) if (a.attributeId!==mapping.colorAttributeId) throw new TyError("Renk değerinin özellik kimliği uyuşmuyor.");
    mapping.categoryName=leaf.name;
    await db.execute(sql`INSERT INTO ty_mappings(local_category_id,config) VALUES(${mapping.localCategoryId},${json(mapping)}::jsonb) ON CONFLICT(local_category_id) DO UPDATE SET config=excluded.config`);
    await db.execute(sql`INSERT INTO ty_dirty(product_id) SELECT p.id FROM products p WHERE p.category_id=${mapping.localCategoryId}
      OR EXISTS(SELECT 1 FROM product_categories c WHERE c.product_id=p.id AND c.category_id=${mapping.localCategoryId})
      ON CONFLICT(product_id) DO UPDATE SET changed_at=clock_timestamp()`);
    res.json(mapping);
  }));
  router.patch("/products/:id",safe(async(req,res)=>{
    const patch=z.object({categoryId:id.nullable().optional(),title:z.string().max(100).nullable().optional(),description:z.string().max(30000).nullable().optional(),
      priceLocked:z.boolean().optional(),stockLocked:z.boolean().optional(),disconnected:z.boolean().optional()}).parse(req.body);
    if (patch.disconnected) {
      const [r]=await rows(sql`SELECT count(*)::int AS n FROM ty_listings WHERE product_id=${req.params.id} AND remote_identity IS NOT NULL AND status<>'archived'`);
      if (r.n) throw new TyError("Bağlantıyı kesmeden önce ürünü satıştan kaldırın. Aktarımı durdurmak uzaktaki ilanı kapatmaz.");
    }
    if (patch.categoryId) {
      const [r]=await rows(sql`SELECT 1 FROM products p WHERE p.id=${req.params.id} AND
        (p.category_id=${patch.categoryId} OR EXISTS(SELECT 1 FROM product_categories c WHERE c.product_id=p.id AND c.category_id=${patch.categoryId}))`);
      if (!r) throw new TyError("Seçilen kategori ürüne ait değil.");
    }
    const result=await rows(sql`UPDATE ty_products SET config=config || ${json(patch)}::jsonb WHERE product_id=${req.params.id} RETURNING product_id`);
    if (!result.length) throw new TyError("Ürün bulunamadı.",404);
    await db.execute(sql`INSERT INTO ty_dirty(product_id) VALUES(${req.params.id}) ON CONFLICT(product_id) DO UPDATE SET changed_at=clock_timestamp()`);
    res.json({success:true});
  }));
  router.post("/variants/:id/link",safe(async(req,res)=>{
    confirm.parse(req.body); const barcode=z.string().regex(/^[A-Za-z0-9ĞğÜüŞşİıÖöÇç._-]{1,40}$/).parse(req.body.barcode);
    res.json(await linkVariant(req.params.id,barcode));
  }));
  router.post("/preview",safe(async(req,res)=>{
    const body=z.object({productIds:z.array(id).min(1).max(1000),action}).parse(req.body);
    res.json(await createPreview(req.adminId,body.productIds,body.action));
  }));
  router.post("/commit",safe(async(req,res)=>{
    confirm.parse(req.body); const token=uuid.parse(req.body.token);
    const [stored]=await rows(sql`SELECT body FROM ty_previews WHERE token=${token}::uuid AND owner_id=${req.adminId}`);
    if (!stored || stored.body.kind!=="transfer") throw new TyError("Aktarım önizlemesi bulunamadı.",409);
    const old=stored.body.plan, plan=await transferPlan(old.products.map((p:any)=>p.productId),old.action);
    if (plan.errors.length || plan.items.some(i=>i.errors.length) || digest(plan)!==digest(old)) throw new TyError("Önizlemedeki bilgiler değişti veya hata içeriyor. Yeniden önizleyin.",409);
    let queued=0;
    await db.transaction(async tx=>{
      await loadPreview(req.adminId,token,tx);
      if (plan.environment==="production" && !["withdraw","archive"].includes(plan.action)) {
        const [state]=await rows(sql`SELECT config FROM ty_settings WHERE id=1 FOR UPDATE`,tx);
        if (!state.config.pilotVerifiedAt) {
          const ids=[...new Set([...(state.config.pilotProductIds || []),...plan.products.map(p=>p.productId)])];
          if (ids.length>3) throw new TyError("Önce en fazla 3 ürünlük canlı denemeyi tamamlayın ve Ayarlar bölümünden doğrulayın.");
          await tx.execute(sql`UPDATE ty_settings SET config=config || ${json({pilotProductIds:ids})}::jsonb WHERE id=1`);
        }
      }
      for (const p of plan.products) queued+=await enqueue(p,plan.action,tx);
      if (!queued) throw new TyError("Seçili ürünler için işlem zaten sırada.",409);
      if (plan.action==="withdraw" || plan.action==="archive") {
        for (const p of plan.products) await tx.execute(sql`UPDATE ty_products SET config=config || '{"stockLocked":true}'::jsonb WHERE product_id=${p.productId}`);
      }
      await tx.execute(sql`UPDATE ty_previews SET consumed_at=now() WHERE token=${token}::uuid`);
    });
    res.json({queued});
  }));
  router.post("/rules/preview",safe(async(req,res)=>{
    res.json(await previewRule(req.adminId,ruleSchema.parse(req.body.rule),req.body.delete===true));
  }));
  router.put("/rules/:id",safe(async(req,res)=>{
    res.json(await commitRule(req.adminId,uuid.parse(req.params.id),uuid.parse(req.body.token),ruleSchema.parse(req.body.rule)));
  }));
  router.delete("/rules/:id",safe(async(req,res)=>{
    res.json(await commitRule(req.adminId,uuid.parse(req.params.id),uuid.parse(req.body.token),null));
  }));
  router.post("/baseline",safe(async(req,res)=>{
    z.object({confirmed:z.literal(true),openOrdersReviewed:z.literal(true)}).parse(req.body);
    const s=await settings(); assertReady(s);
    if (!s.catalogCheckedAt || !s.stockOwnershipConfirmed) throw new TyError("Katalog kontrolü ve stok sahipliği onayı gerekli.");
    if (s.enabled || s.baselineAt) throw new TyError("Mevcut stok başlangıcı otomatik olarak sıfırlanamaz.");
    const now=new Date().toISOString();
    res.json(await patchSettings({baselineAt:now,lastOrderSyncAt:null}));
  }));
  router.post("/pilot/verify",safe(async(req,res)=>{
    confirm.parse(req.body);
    const d=await dashboard(), s=d.settings;
    assertReady(s,true);
    if (!s.pilotProductIds.length) throw new TyError("Önce 1 ile 3 ürün arasında kontrollü canlı aktarım yapın.");
    for (const productId of s.pilotProductIds) {
      const p=d.products.find(p=>p.id===productId);
      if (!p || !p.channelPrice) throw new TyError("Deneme ürünü veya fiyatı bulunamadı.");
      const mapping=d.mappings.find(m=>m.localCategoryId===p.categoryId);
      for (const v of p.variants) {
        const r=await findRemote(v.barcode);
        const expected=quantity(v.stock,p.active && (v as any).active!==false,s.safetyStock,s.maxStock);
        if (!r || !["live","approved"].includes(r.status) || r.quantity!==expected ||
          r.salePrice!==Number(p.channelPrice) || r.listPrice!==Number(p.channelPrice) || r.productMainId!==p.modelId ||
          r.categoryId!==mapping?.categoryId || r.brandId!==s.brandId || !r.images.length) {
          throw new TyError("Deneme ürününün onayı, fiyatı, stoğu, modeli veya görselleri henüz eşleşmiyor. Ürün satırlarını kontrol edin.",409);
        }
      }
    }
    res.json(await patchSettings({pilotVerifiedAt:new Date().toISOString()}));
  }));
  router.post("/webhook",safe(async(_req,res)=>{
    const s=await settings(); assertReady(s);
    const {webhookKey}=await loadCredentials();
    if (!webhookKey || webhookKey.length<32) throw new TyError("Önce 1. adımdaki bağlantı bilgilerini kaydedin. Bildirim anahtarı otomatik hazırlanır.");
    const url=new URL("/api/marketplace/events",(await publicHttps(s.publicBaseUrl)).origin).toString();
    if (/trendyol|dolap|localhost/i.test(url)) throw new TyError("Bildirim adresi Trendyol, Dolap veya Localhost içeremez.");
    const client=new TrendyolClient(s), path=`/webhook/sellers/${s.sellerId}/webhooks`;
    const existing=await client.request(path);
    const list=Array.isArray(existing)?existing:existing.webhooks || existing.content;
    if (!Array.isArray(list)) throw new TyError("Mevcut webhook kayıtları doğrulanamadı.",502);
    const found=list.find((v:any)=>v.url===url);
    const registrationHash=createHash("sha256").update(`${url}:${webhookKey}`).digest("hex");
    const [stored]=await rows(sql`SELECT config->>'webhookRegistrationHash' AS hash FROM ty_settings WHERE id=1`);
    if (found && stored.hash!==registrationHash) throw new TyError("Bu adres için Trendyol'da eski bir bildirim kaydı var. Eski kaydı Trendyol'dan kaldırıp yeniden kaydedin. Mevcut kaydın anahtarı doğrulanamadı.",409);
    if (!found) await client.request(path,"POST",{url,authenticationType:"API_KEY",apiKey:webhookKey,subscribedStatuses:[]});
    await db.execute(sql`UPDATE ty_settings SET config=config || ${json({webhookRegisteredAt:new Date().toISOString(),webhookRegistrationHash:registrationHash})}::jsonb WHERE id=1`);
    res.json({success:true});
  }));
  router.post("/sync",safe(async(_req,res)=>{
    const s=await settings(); assertReady(s,true);
    await pollOrders(); res.json({queued:await scanChanges()}); void workerTick().catch(()=>{});
  }));
  router.post("/jobs/:id/retry",safe(async(req,res)=>{
    const jobId=uuid.parse(req.params.id), [j]=await rows(sql`SELECT * FROM ty_jobs WHERE id=${jobId}::uuid`);
    if (!j) throw new TyError("İşlem bulunamadı.",404);
    if (!["failed","uncertain","blocked","superseded"].includes(j.status)) throw new TyError("Bu işlem zaten sırada.");
    if (j.action==="create" || j.status==="uncertain") await db.execute(sql`UPDATE ty_jobs SET status='uncertain',next_at=now() WHERE id=${jobId}::uuid`);
    else {
      const plan=await transferPlan([j.product_id],j.action);
      if (plan.errors.length || plan.items.some(i=>i.errors.length)) throw new TyError("Eksikleri düzeltin ve yeni önizleme oluşturun.");
      if (digest(plan.products[0])!==digest({productId:j.payload.productId,operations:j.payload.operations,sourceHash:j.payload.sourceHash})) throw new TyError("Ürün değişti. Yeni önizleme üzerinden onaylayın.",409);
      await db.execute(sql`UPDATE ty_jobs SET status='queued',next_at=now(),error=NULL WHERE id=${jobId}::uuid`);
    }
    res.json({success:true});
  }));
  app.use("/api/admin/trendyol",router);
  app.post("/api/marketplace/events",safe(async(req,res)=>{
    const {webhookKey:expected}=await loadCredentials();
    if (!expected || expected.length<32) return res.status(503).json({error:"Bildirim alıcısı hazır değil."});
    const hash=(v:string)=>createHash("sha256").update(v).digest();
    if (!timingSafeEqual(hash(req.get("x-api-key") || ""),hash(expected))) return res.status(401).json({error:"Yetkisiz bildirim."});
    const s=await settings();
    const packages=Array.isArray(req.body?.content)?req.body.content:[req.body];
    if (packages.some((p:any)=>p.supplierId!=null && String(p.supplierId)!==s.sellerId)) throw new TyError("Mağaza kimliği uyuşmuyor.");
    await persistStockEvents(req.body);
    res.status(202).json({received:true});
  }));
}
