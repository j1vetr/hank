import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

// Temporary schema only. No application catalog or customer data is modified.
const schema = `archive_test_${randomUUID().replaceAll("-", "")}`;
const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL });
let client: pg.Pool | undefined;
let checks = 0;
async function main() {
  await admin.query(`CREATE SCHEMA ${schema}`);
  for (const table of ["categories", "products", "product_categories", "product_variants", "stock_adjustments"]) {
    await admin.query(`CREATE TABLE ${schema}.${table} (LIKE public.${table} INCLUDING ALL)`);
  }
  process.env.PGOPTIONS = `-c search_path=${schema}`;
  const { db } = await import("../server/db");
  client = (db as any).$client;
  const { sql } = await import("drizzle-orm");
  const { runProductArchiveMigration } = await import("../server/productArchiveMigration");
  const { archiveProducts, archiveProductsSchema } = await import("../server/productArchive");
  const { storage } = await import("../server/storage");
  const rows = async (query: any) => (await db.execute(query)).rows;
  await runProductArchiveMigration();
  await runProductArchiveMigration();
  assert.equal((await rows(sql`SELECT current_schema() AS s`))[0].s, schema);
  const a = await storage.createProduct({ name: "Archive Fixture A", slug: "archive-a", sku: "203", basePrice: "1000" });
  const b = await storage.createProduct({ name: "Archive Fixture B", slug: "archive-b", sku: "204", basePrice: "900", isActive: false });
  const c = await storage.createProduct({ name: "Archive Fixture C", slug: "archive-c", sku: "205", basePrice: "800" });
  const va = await storage.createProductVariant({ productId: a.id, sku: "203-M", price: "1000", size: "M", stock: 7 });
  const va2 = await storage.createProductVariant({ productId: a.id, sku: "203-L", price: "1000", size: "L", stock: 4 });
  const vb = await storage.createProductVariant({ productId: b.id, sku: "204-M", price: "900", size: "M", stock: 9 });
  const vc = await storage.createProductVariant({ productId: c.id, sku: "205-M", price: "800", size: "M", stock: 8 });
  const readStock = async (id: string) => (await storage.getProductVariant(id))!.stock;

  assert.equal(archiveProductsSchema.safeParse({ productIds: [], archived: true }).success, false);
  assert.equal(archiveProductsSchema.safeParse({ productIds: [a.id], archived: "true" }).success, false);
  assert.equal(archiveProductsSchema.safeParse({ productIds: Array(1001).fill(a.id), archived: true }).success, false);
  checks++;
  await assert.rejects(archiveProducts({ productIds: [a.id, "missing"], archived: true }), /bulunamadı/);
  assert.equal((await storage.getProduct(a.id))!.isArchived, false);
  assert.equal(await readStock(va.id), 7);
  checks++;

  const result = await archiveProducts({ productIds: [a.id, b.id, a.id], archived: true }, "fixture-admin");
  assert.equal(result.updatedCount, 2);
  for (const id of [va.id, va2.id, vb.id]) assert.equal(await readStock(id), 0);
  assert.equal(await readStock(vc.id), 8);
  assert.equal((await storage.getProduct(a.id))!.isActive, true);
  assert.equal((await storage.getProduct(b.id))!.isActive, false);
  assert.equal((await storage.getProduct(a.id))!.basePrice, "1000.00");
  checks++;

  const adjustments = await rows(sql`SELECT * FROM stock_adjustments ORDER BY previous_stock`);
  assert.equal(adjustments.length, 3);
  assert.deepEqual(adjustments.map(r => r.previous_stock), [4, 7, 9]);
  assert.ok(adjustments.every(r => r.new_stock === 0 && r.author_id === "fixture-admin"));
  checks++;
  assert.equal((await archiveProducts({ productIds: [a.id, b.id], archived: true })).updatedCount, 0);
  assert.equal((await rows(sql`SELECT * FROM stock_adjustments`)).length, 3);
  checks++;

  // Customer catalog and product URL continue to return active archived products.
  assert.ok((await storage.getProducts()).some(p => p.id === a.id));
  assert.equal((await storage.getProductBySlug(a.slug))!.isArchived, true);
  assert.ok(!(await storage.getLowStockVariants()).some(v => [a.id, b.id].includes(v.productId)));
  checks++;

  // Automatic cancellation/restock, direct SQL import and newly created variants
  // all preserve archived zero stock.
  await storage.adjustProductVariantStock(va.id, 5);
  assert.equal(await readStock(va.id), 0);
  await db.execute(sql`UPDATE product_variants SET stock = 31 WHERE id = ${va2.id}`);
  assert.equal(await readStock(va2.id), 0);
  const extra = await storage.createProductVariant({ productId: a.id, sku: "203-XL", size: "XL", price: "1000", stock: 22 });
  assert.equal(extra.stock, 0);
  checks++;

  // An old editor payload cannot undo archive state through the generic editor.
  await storage.updateProduct(a.id, { name: "Archive Fixture A edited", isArchived: false } as any);
  assert.equal((await storage.getProduct(a.id))!.isArchived, true);
  checks++;

  await assert.rejects(storage.bulkUpdateStock([
    { variantId: vc.id, stock: 99 }, { variantId: va.id, stock: 3 },
  ]), /Önce ürünü arşivden çıkarın/);
  assert.equal(await readStock(vc.id), 8);
  assert.equal((await rows(sql`SELECT * FROM stock_adjustments`)).length, 3);
  checks++;

  assert.equal((await archiveProducts({ productIds: [a.id, b.id], archived: false })).updatedCount, 2);
  assert.equal(await readStock(va.id), 0);
  assert.equal(await readStock(vb.id), 0);
  assert.equal((await storage.getProduct(b.id))!.isActive, false);
  checks++;
  await storage.bulkUpdateStock([{ variantId: va.id, stock: 6 }]);
  assert.equal(await readStock(va.id), 6);
  await archiveProducts({ productIds: [a.id], archived: true });
  assert.equal(await readStock(va.id), 0);
  checks++;

  // Opposite concurrency orderings must either serialize or fail atomically.
  // A failed transaction can be retried, but no archived stock may reappear.
  for (let i = 0; i < 4; i++) {
    await archiveProducts({ productIds: [a.id], archived: false });
    await db.execute(sql`UPDATE product_variants SET stock=10 WHERE id=${va.id}`);
    const outcomes = await Promise.allSettled([
      archiveProducts({ productIds: [a.id], archived: true }),
      storage.adjustProductVariantStock(va.id, 5),
    ]);
    if (outcomes[0].status === "rejected") {
      await archiveProducts({ productIds: [a.id], archived: true });
    }
    assert.equal((await storage.getProduct(a.id))!.isArchived, true);
    assert.equal(await readStock(va.id), 0);
  }
  checks++;
  console.log(`PASS ${checks} isolated PostgreSQL archive checks.`);
}
try { await main(); } finally {
  await client?.end();
  await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await admin.end();
}
process.exit(0);
