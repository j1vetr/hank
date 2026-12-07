import { sql, type SQL } from "drizzle-orm";
import { db } from "../db";
import { defaults, channelPrice, TyError } from "./domain";
import type { TyDashboard, TySettings, TyMapping, TyRule, TyProduct } from "../../shared/trendyol";
import { credentialStatus } from "./credentials";

export const json = (value: unknown) => JSON.stringify(value);
export async function rows<T = any>(statement: SQL, executor: Pick<typeof db, "execute"> = db): Promise<T[]> {
  return (await executor.execute(statement)).rows as T[];
}
export async function settings(executor: Pick<typeof db, "execute"> = db): Promise<TySettings> {
  const [r] = await rows(sql`SELECT config,secret_config FROM ty_settings WHERE id=1`, executor);
  return { ...defaults, ...r.config, ...credentialStatus(r.secret_config) };
}
export async function patchSettings(patch: Partial<TySettings>, executor: Pick<typeof db, "execute"> = db) {
  const { credentialsPresent, webhookKeyPresent, credentialsSource, credentialStorageReady, credentialsError, ...safe } = patch;
  await executor.execute(sql`UPDATE ty_settings SET config=config || ${json(safe)}::jsonb WHERE id=1`);
  return settings(executor);
}
export async function identities() {
  await db.execute(sql`INSERT INTO ty_products(product_id) SELECT id FROM products ON CONFLICT DO NOTHING`);
  await db.execute(sql`INSERT INTO ty_listings(variant_id,product_id) SELECT id,product_id FROM product_variants ON CONFLICT DO NOTHING`);
}
export async function dashboard(): Promise<TyDashboard> {
  await identities();
  const [s, catalog, categories, mappings, rules, jobs] = await Promise.all([
    settings(),
    rows(sql`SELECT p.id,p.name,p.sku,p.base_price,p.images,p.description,p.is_active,p.category_id,p.available_sizes,p.available_colors,
      t.model_id,t.config,(SELECT d.last_error FROM ty_dirty d WHERE d.product_id=p.id) AS sync_error,
      ARRAY(SELECT category_id FROM product_categories WHERE product_id=p.id) AS category_ids,
      COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id',v.id,'sku',v.sku,'size',v.size,'color',v.color,'stock',v.stock,'active',v.is_active,
        'barcode',l.barcode,'status',COALESCE((SELECT CASE WHEN j.status='queued' THEN 'queued'
          WHEN j.status IN ('running','polling') THEN 'processing' ELSE 'uncertain' END
          FROM ty_jobs j WHERE j.product_id=p.id AND j.status IN ('queued','running','polling','uncertain')
          ORDER BY j.created_at LIMIT 1),l.status),'error',l.error,'contentId',l.content_id,
        'lastSuccessAt',l.last_success_at,'lastStock',l.last_stock,'lastPrice',l.last_price
      ) ORDER BY v.id) FROM product_variants v JOIN ty_listings l ON l.variant_id=v.id WHERE v.product_id=p.id),'[]') AS variants
      FROM products p JOIN ty_products t ON t.product_id=p.id ORDER BY p.created_at DESC`),
    rows(sql`SELECT id,name FROM categories ORDER BY name`),
    rows(sql`SELECT config FROM ty_mappings`), rows(sql`SELECT config FROM ty_rules ORDER BY id`),
    rows(sql`SELECT id,product_id AS "productId",action,status,error,attempts,batch_id AS "batchId",created_at AS "createdAt" FROM ty_jobs ORDER BY created_at DESC LIMIT 200`),
  ]);
  const rs = rules.map(r => r.config) as TyRule[], ms = mappings.map(r => r.config) as TyMapping[];
  const products: TyProduct[] = catalog.map(p => {
    const ids: string[] = [...new Set([...(p.category_ids || []), p.category_id].filter(Boolean))] as string[];
    const applicable = ms.filter(m => ids.includes(m.localCategoryId));
    const chosen = p.config.categoryId ? ms.find(m => m.localCategoryId === p.config.categoryId && ids.includes(m.localCategoryId)) : applicable.length === 1 ? applicable[0] : applicable.find(m => m.localCategoryId === p.category_id);
    const errors: string[] = [];
    if (!chosen) errors.push(applicable.length > 1 ? "Birden fazla kategori eşleştirmesi var. Ürünün kanal kategorisini seçin." : "Kategori eşleştirmesi eksik.");
    if (!p.variants.length) errors.push("Gerçek stok varyantı bulunmuyor.");
    let price: string | null = null, ruleName = "Katalog Fiyatı";
    try { const v = channelPrice(String(p.base_price), ids, p.id, rs, s); price=v.price; ruleName=v.ruleName; } catch(e) { errors.push((e as Error).message); }
    return {
      id:p.id, name:p.name, sku:p.sku, basePrice:String(p.base_price), images:p.images || [], categoryIds:ids,
      channelPrice:price, ruleName, errors, syncError:p.sync_error, variants:p.variants,
      availableSizes:p.available_sizes || [],availableColors:p.available_colors || [],
      categoryId:chosen?.localCategoryId || null,
      modelId:p.model_id, title:p.config.title || null, description:p.config.description || null,
      priceLocked:!!p.config.priceLocked, stockLocked:!!p.config.stockLocked, disconnected:!!p.config.disconnected,
      active:p.is_active,sourceDescription:p.description || "",
    };
  });
  return { settings:s, products, categories, mappings:ms, rules:rs, jobs };
}
export function assertReady(s: TySettings, writing = false) {
  if (!s.credentialsPresent) throw new TyError(s.credentialsError || "Trendyol API bilgileri eksik. Ayarlar bölümündeki 1. adımı tamamlayın.", 409);
  if (!s.connectionCheckedAt) throw new TyError("Önce bağlantıyı doğrulayın.", 409);
  if (writing && (!s.enabled || !s.catalogCheckedAt)) throw new TyError("Kataloğu kontrol edip aktarımı Ayarlar bölümünden açın.", 409);
}
