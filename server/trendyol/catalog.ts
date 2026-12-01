import { sql } from "drizzle-orm";
import { db } from "../db";
import { TrendyolClient } from "./client";
import { normalizeRemote, TyError } from "./domain";
import { rows, settings, patchSettings, json } from "./repository";

export async function readCatalogPage(client:TrendyolClient, approved:boolean, page=0, token="", barcode="") {
  const q=new URLSearchParams({size:"100"});
  if (token) q.set("nextPageToken",token); else q.set("page",String(page));
  if (barcode) q.set("barcode",barcode);
  const data=await client.request(client.productPath(`/${approved?"approved":"unapproved"}?${q}`));
  if (!Array.isArray(data.content)) throw new TyError("Trendyol katalog yanıtı beklenen biçimde değil.",502);
  return {raw:data,items:normalizeRemote(data,approved)};
}
export async function storeRemote(items:any[]) {
  for (const item of items) {
    await db.execute(sql`INSERT INTO ty_remote(barcode,config) VALUES(${item.barcode},${json(item)}::jsonb)
      ON CONFLICT(barcode) DO UPDATE SET config=excluded.config,checked_at=now()`);
    await db.execute(sql`UPDATE ty_listings SET status=${item.status},content_id=${item.contentId},error=${item.errors || null},
      remote_identity=${json(item)}::jsonb,last_success_at=now(),last_stock=${item.quantity},last_price=${Number(item.salePrice).toFixed(2)}
      WHERE barcode=${item.barcode} AND remote_identity IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM ty_jobs j WHERE j.product_id=ty_listings.product_id AND j.status IN ('running','polling'))`);
  }
}
export async function discoverCatalog() {
  const s=await settings(), client=new TrendyolClient(s);
  let count=0;
  for (const approved of [true,false]) {
    let page=0, token="";
    while (true) {
      const {raw,items}=await readCatalogPage(client,approved,page,token);
      await storeRemote(items); count+=items.length;
      if (!items.length || (!raw.nextPageToken && page+1 >= (raw.totalPages || 1))) break;
      if (raw.nextPageToken) { if (token===raw.nextPageToken) throw new TyError("Katalog sayfalaması ilerlemedi.",502); token=raw.nextPageToken; }
      else if (++page*100>=10000) throw new TyError("Katalog için sonraki sayfa anahtarı alınamadı.",502);
    }
  }
  await patchSettings({catalogCheckedAt:new Date().toISOString()});
  return {count};
}
export async function findRemote(barcode:string) {
  const client=new TrendyolClient(await settings());
  for (const approved of [true,false]) {
    const {items}=await readCatalogPage(client,approved,0,"",barcode);
    const exact=items.find((i:any)=>i.barcode===barcode);
    if (exact) { await storeRemote([exact]); return exact; }
  }
  return null;
}
export async function linkVariant(variantId:string,barcode:string) {
  const remote=await findRemote(barcode);
  if (!remote) throw new TyError("Bu barkod seçili mağazada bulunamadı.");
  await db.transaction(async tx=>{
    const [local]=await rows(sql`SELECT * FROM ty_listings WHERE variant_id=${variantId} FOR UPDATE`,tx);
    if (!local) throw new TyError("Varyant bulunamadı.",404);
    const [product]=await rows(sql`SELECT * FROM ty_products WHERE product_id=${local.product_id} FOR UPDATE`,tx);
    const others=await rows(sql`SELECT * FROM ty_listings WHERE product_id=${local.product_id} AND variant_id<>${variantId} AND remote_identity IS NOT NULL`,tx);
    if (others.some(o=>o.remote_identity.productMainId!==remote.productMainId)) throw new TyError("Aynı yerel ürün farklı Trendyol model kimliklerine bağlanamaz.");
    if (local.remote_identity && local.barcode!==barcode) throw new TyError("Bağlı barkod değiştirilemez. Önce satıştan kaldırın.");
    if (!remote.productMainId || remote.productMainId.length>40) throw new TyError("Uzak model kimliği geçersiz.");
    await tx.execute(sql`UPDATE ty_products SET model_id=${remote.productMainId} WHERE product_id=${product.product_id}`);
    await tx.execute(sql`UPDATE ty_listings SET barcode=${barcode},remote_identity=${json(remote)}::jsonb,
      status=${remote.status},content_id=${remote.contentId},last_stock=${remote.quantity},last_price=${remote.salePrice.toFixed(2)},
      last_success_at=now(),error=${remote.errors||null} WHERE variant_id=${variantId}`);
  });
  return {success:true};
}
