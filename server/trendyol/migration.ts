import { sql } from "drizzle-orm";
import { db } from "../db";

export async function runTrendyolMigration() {
  await db.transaction(async tx=>{
    await tx.execute(sql`SELECT pg_advisory_xact_lock(71643015)`);
    await tx.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS ty_settings (id integer PRIMARY KEY CHECK(id=1), config jsonb NOT NULL DEFAULT '{}');
    ALTER TABLE ty_settings ADD COLUMN IF NOT EXISTS secret_config text;
    INSERT INTO ty_settings(id) VALUES(1) ON CONFLICT DO NOTHING;
    CREATE TABLE IF NOT EXISTS ty_products (
      product_id varchar PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
      model_id text UNIQUE NOT NULL DEFAULT ('HNK-' || replace(gen_random_uuid()::text,'-','')),
      config jsonb NOT NULL DEFAULT '{}'
    );
    CREATE TABLE IF NOT EXISTS ty_listings (
      variant_id varchar PRIMARY KEY REFERENCES product_variants(id) ON DELETE CASCADE,
      product_id varchar NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      barcode text UNIQUE NOT NULL DEFAULT ('HNK-' || replace(gen_random_uuid()::text,'-','')),
      status text NOT NULL DEFAULT 'not_sent', content_id text, error text,
      last_success_at timestamptz, last_stock integer, last_price text, remote_identity jsonb,
      last_content_hash text
    );
    CREATE TABLE IF NOT EXISTS ty_mappings (local_category_id varchar PRIMARY KEY REFERENCES categories(id) ON DELETE CASCADE, config jsonb NOT NULL);
    CREATE TABLE IF NOT EXISTS ty_rules (id text PRIMARY KEY, config jsonb NOT NULL);
    CREATE TABLE IF NOT EXISTS ty_remote (barcode text PRIMARY KEY, config jsonb NOT NULL, checked_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS ty_reference (key text PRIMARY KEY, value jsonb NOT NULL, checked_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS ty_dirty (product_id varchar PRIMARY KEY, changed_at timestamptz NOT NULL DEFAULT clock_timestamp());
    ALTER TABLE ty_dirty ADD COLUMN IF NOT EXISTS last_scanned_at timestamptz;
    ALTER TABLE ty_dirty ADD COLUMN IF NOT EXISTS last_error text;
    CREATE TABLE IF NOT EXISTS ty_jobs (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id varchar REFERENCES products(id) ON DELETE SET NULL,
      action text NOT NULL, status text NOT NULL DEFAULT 'queued', payload jsonb NOT NULL,
      attempts integer NOT NULL DEFAULT 0, batch_id text, error text,
      created_at timestamptz NOT NULL DEFAULT now(), next_at timestamptz NOT NULL DEFAULT now(),
      submitted_at timestamptz
    );
    ALTER TABLE ty_jobs ADD COLUMN IF NOT EXISTS lease_until timestamptz;
    CREATE INDEX IF NOT EXISTS ty_jobs_ready ON ty_jobs(status,next_at);
    CREATE UNIQUE INDEX IF NOT EXISTS ty_jobs_one_active ON ty_jobs(product_id,action)
      WHERE status IN ('queued','running','polling');
    CREATE TABLE IF NOT EXISTS ty_previews (
      token uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id text NOT NULL, body jsonb NOT NULL,
      expires_at timestamptz NOT NULL DEFAULT (now()+interval '10 minutes'), consumed_at timestamptz
    );
    CREATE TABLE IF NOT EXISTS ty_stock_events (
      event_key text PRIMARY KEY, body jsonb NOT NULL, processed_at timestamptz,
      error text, created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS ty_stock_lines (
      line_key text PRIMARY KEY, variant_id varchar NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
      reserved integer NOT NULL DEFAULT 0 CHECK(reserved>=0), released integer NOT NULL DEFAULT 0,
      modified bigint NOT NULL, terminal boolean NOT NULL DEFAULT false
    );
    CREATE TABLE IF NOT EXISTS ty_rate_limits (bucket text PRIMARY KEY, window_at timestamptz NOT NULL, count integer NOT NULL);
    CREATE OR REPLACE FUNCTION ty_mark_dirty() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE pid varchar;
    BEGIN
      IF TG_TABLE_NAME='products' THEN pid := COALESCE(NEW.id,OLD.id);
      ELSE pid := COALESCE(NEW.product_id,OLD.product_id); END IF;
      INSERT INTO ty_dirty(product_id) VALUES(pid) ON CONFLICT(product_id)
        DO UPDATE SET changed_at=clock_timestamp();
      RETURN COALESCE(NEW,OLD);
    END $$;
    DROP TRIGGER IF EXISTS ty_products_dirty ON products;
    CREATE TRIGGER ty_products_dirty AFTER INSERT OR UPDATE OR DELETE ON products FOR EACH ROW EXECUTE FUNCTION ty_mark_dirty();
    DROP TRIGGER IF EXISTS ty_variants_dirty ON product_variants;
    CREATE TRIGGER ty_variants_dirty AFTER INSERT OR UPDATE OR DELETE ON product_variants FOR EACH ROW EXECUTE FUNCTION ty_mark_dirty();
    DROP TRIGGER IF EXISTS ty_categories_dirty ON product_categories;
    CREATE TRIGGER ty_categories_dirty AFTER INSERT OR UPDATE OR DELETE ON product_categories FOR EACH ROW EXECUTE FUNCTION ty_mark_dirty();
    CREATE OR REPLACE FUNCTION ty_protect_listing() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF EXISTS (SELECT 1 FROM ty_listings l WHERE
        (TG_TABLE_NAME='products' AND l.product_id=OLD.id OR TG_TABLE_NAME='product_variants' AND l.variant_id=OLD.id)
        AND l.status NOT IN ('not_sent','missing','archived')) THEN
        RAISE EXCEPTION 'Önce ürünü Trendyol üzerinden satıştan kaldırın.';
      END IF;
      RETURN OLD;
    END $$;
    DROP TRIGGER IF EXISTS ty_protect_product ON products;
    CREATE TRIGGER ty_protect_product BEFORE DELETE ON products FOR EACH ROW EXECUTE FUNCTION ty_protect_listing();
    DROP TRIGGER IF EXISTS ty_protect_variant ON product_variants;
    CREATE TRIGGER ty_protect_variant BEFORE DELETE ON product_variants FOR EACH ROW EXECUTE FUNCTION ty_protect_listing();
    `));
  });
}
