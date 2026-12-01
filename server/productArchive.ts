import type { Express, RequestHandler } from "express";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { cache } from "./cache";

export const archiveProductsSchema = z.object({
  productIds: z.array(z.string().trim().min(1).max(100)).min(1).max(1000),
  archived: z.boolean(),
}).strict();

export class ProductArchiveError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export async function archiveProducts(
  input: z.infer<typeof archiveProductsSchema>,
  authorId?: string,
) {
  const { productIds, archived } = archiveProductsSchema.parse(input);
  const ids = [...new Set(productIds)].sort();
  return db.transaction(async tx => {
    const selected = await tx.execute(sql`
      SELECT id, is_archived FROM products
      WHERE id IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))
      ORDER BY id FOR UPDATE
    `);
    if (selected.rows.length !== ids.length) {
      throw new ProductArchiveError("Seçilen ürünlerden biri bulunamadı. Listeyi yenileyip tekrar deneyin.", 404);
    }
    const changed = selected.rows.filter(row => row.is_archived !== archived);
    if (!changed.length) return { success: true, updatedCount: 0 };
    const changedIds = JSON.stringify(changed.map(row => row.id));
    if (archived) {
      // Lock and record the actual stock before the product trigger clears it.
      // The entire selection, audit entries and stock change commit together.
      await tx.execute(sql`
        SELECT id FROM product_variants
        WHERE product_id IN (SELECT jsonb_array_elements_text(${changedIds}::jsonb))
        ORDER BY id FOR UPDATE
      `);
      await tx.execute(sql`
        INSERT INTO stock_adjustments
          (variant_id, previous_stock, new_stock, adjustment_type, reason, author_id)
        SELECT id, stock, 0, 'correction', 'Ürün arşive alındı', ${authorId ?? null}
        FROM product_variants
        WHERE product_id IN (SELECT jsonb_array_elements_text(${changedIds}::jsonb))
          AND stock <> 0
      `);
    }
    await tx.execute(sql`
      UPDATE products SET is_archived = ${archived}, updated_at = now()
      WHERE id IN (SELECT jsonb_array_elements_text(${changedIds}::jsonb))
    `);
    return { success: true, updatedCount: changed.length };
  });
}

export function registerProductArchiveRoutes(app: Express, requireAdmin: RequestHandler) {
  app.post("/api/admin/products/archive", requireAdmin, async (req, res) => {
    try {
      const result = await archiveProducts(req.body, (req as any).adminId);
      cache.invalidatePattern("product");
      res.json(result);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "1 ile 1000 arasında ürün ve geçerli bir arşiv işlemi seçin." });
      }
      if (error instanceof ProductArchiveError) {
        return res.status(error.status).json({ error: error.message });
      }
      console.error("Product archive transaction failed");
      res.status(500).json({ error: "Arşiv işlemi tamamlanamadı. Hiçbir değişiklik kaydedilmedi, tekrar deneyin." });
    }
  });
}
