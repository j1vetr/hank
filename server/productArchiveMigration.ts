import { sql } from "drizzle-orm";
import { db } from "./db";

/** Additive, safe to run on every application startup and on self-hosted servers. */
export async function runProductArchiveMigration() {
  await db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(71643017)`);
    await tx.execute(sql.raw(`
      ALTER TABLE products ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false;

      CREATE OR REPLACE FUNCTION hank_archived_variant_stock() RETURNS trigger AS $$
      DECLARE archived boolean;
      BEGIN
        -- Serialize with archiving, including direct SQL imports and automatic
        -- cancellation/return stock restores, not just the admin stock editor.
        SELECT is_archived INTO archived FROM products
          WHERE id = NEW.product_id FOR SHARE;
        IF archived THEN NEW.stock := 0; END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
      DROP TRIGGER IF EXISTS hank_archived_variant_stock ON product_variants;
      CREATE TRIGGER hank_archived_variant_stock
        BEFORE INSERT OR UPDATE OF stock, product_id ON product_variants
        FOR EACH ROW EXECUTE FUNCTION hank_archived_variant_stock();

      CREATE OR REPLACE FUNCTION hank_archive_product_stock() RETURNS trigger AS $$
      BEGIN
        IF NEW.is_archived THEN
          UPDATE product_variants SET stock = 0
            WHERE product_id = NEW.id AND stock <> 0;
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
      DROP TRIGGER IF EXISTS hank_archive_product_stock ON products;
      CREATE TRIGGER hank_archive_product_stock
        AFTER UPDATE OF is_archived ON products
        FOR EACH ROW EXECUTE FUNCTION hank_archive_product_stock();
    `));
  });
}
