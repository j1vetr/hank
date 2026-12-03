import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import express from "express";
import type { Server } from "node:http";

// Isolated schema and generated test credentials only. No real marketplace requests.
const schema = `ty_setup_${randomUUID().replaceAll("-", "")}`;
const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL });
let pool: pg.Pool | undefined, server: Server | undefined;
const realFetch = globalThis.fetch;
let checks = 0, addressRequests = 0, failAuth = false, remoteWebhookExists = false, webhookWrites = 0;
const fixtureKey = `fixture-key-${randomUUID()}`, fixtureSecret = `fixture-secret-${randomUUID()}`;
try {
  await admin.query(`CREATE SCHEMA ${schema}`);
  for (const table of ["categories", "products", "product_categories", "product_variants"]) {
    await admin.query(`CREATE TABLE ${schema}.${table} (LIKE public.${table} INCLUDING ALL)`);
  }
  process.env.PGOPTIONS = `-c search_path=${schema}`;
  process.env.SESSION_SECRET = `fixture-session-${randomUUID()}`;
  delete process.env.TRENDYOL_API_KEY;
  delete process.env.TRENDYOL_API_SECRET;
  delete process.env.TRENDYOL_WEBHOOK_KEY;
  const { db } = await import("../server/db");
  pool = (db as any).$client;
  const { sql } = await import("drizzle-orm");
  const { runTrendyolMigration } = await import("../server/trendyol/migration");
  const { registerTrendyolRoutes } = await import("../server/trendyol/routes");
  const { settings, patchSettings, rows } = await import("../server/trendyol/repository");
  const { loadCredentials } = await import("../server/trendyol/credentials");
  await runTrendyolMigration();
  await runTrendyolMigration();
  assert.equal((await rows(sql`SELECT current_schema() AS s`))[0].s, schema);
  const app = express();
  app.use(express.json());
  registerTrendyolRoutes(app, (req, res, next) => req.get("x-fixture-admin") === "yes" ? next() : res.sendStatus(401));
  server = await new Promise<Server>(resolve => { const running = app.listen(0, "127.0.0.1", () => resolve(running)); });
  const port = (server.address() as { port: number }).port;
  const origin = `http://127.0.0.1:${port}`;
  globalThis.fetch = async (input: any, init?: RequestInit) => {
    const url = String(input);
    if (!url.startsWith("https://apigw.trendyol.com/") && !url.startsWith("https://stageapigw.trendyol.com/")) return realFetch(input, init);
    assert.equal(new Headers(init?.headers).get("Authorization"), `Basic ${Buffer.from(`${fixtureKey}:${fixtureSecret}`).toString("base64")}`);
    if (failAuth) return Response.json({}, { status: 401 });
    if (url.endsWith("/addresses")) { addressRequests++; return Response.json({ supplierAddresses: [{ id: 11, addressType: "Shipment", address: "Fixture warehouse" }, { id: 22, addressType: "Returning", address: "Fixture return" }] }); }
    if (url.includes("/brands/")) return Response.json([{ id: 7, name: "HANK" }]);
    if (url.endsWith("/webhooks")) {
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        assert.equal(body.authenticationType, "API_KEY");
        assert.equal(body.url, "https://8.8.8.8/api/marketplace/events");
        assert(body.apiKey.length >= 32);
        webhookWrites++;
        remoteWebhookExists = true;
        return Response.json({ success: true });
      }
      return Response.json(remoteWebhookExists ? [{ url: "https://8.8.8.8/api/marketplace/events" }] : []);
    }
    throw new Error("Unexpected marketplace request blocked");
  };
  const call = async (path: string, method = "GET", body?: unknown, auth = true) => {
    const response = await realFetch(`${origin}/api/admin/trendyol${path}`, {
      method, headers: { "Content-Type": "application/json", ...(auth ? { "x-fixture-admin": "yes" } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = await response.json().catch(() => null);
    const serialized = JSON.stringify(data);
    assert(!serialized.includes(fixtureKey) && !serialized.includes(fixtureSecret), "API response must not expose credentials");
    return { response, data };
  };
  assert.equal((await call("/credentials", "PUT", {}, false)).response.status, 401); checks++;
  assert.equal((await call("/credentials", "PUT", { sellerId: "123", environment: "production", apiKey: fixtureKey })).response.status, 400); checks++;
  const saved = await call("/credentials", "PUT", { sellerId: "123", environment: "production", apiKey: fixtureKey, apiSecret: fixtureSecret });
  assert.equal(saved.response.status, 200);
  assert.equal(saved.data.credentialsSource, "panel");
  assert.equal(saved.data.webhookKeyPresent, true);
  assert.equal(saved.data.enabled, false);
  assert.equal(saved.response.headers.get("cache-control"), "no-store"); checks++;
  const [record] = await rows(sql`SELECT secret_config, config::text AS config FROM ty_settings WHERE id=1`);
  assert(record.secret_config.startsWith("v1."));
  assert(!record.secret_config.includes(fixtureKey));
  assert(!record.config.includes(fixtureKey) && !record.config.includes(fixtureSecret)); checks++;
  assert.equal((await loadCredentials()).apiKey, fixtureKey); checks++;
  const generatedWebhook = (await loadCredentials()).webhookKey!;
  const event = { supplierId: "123", orderNumber: "fixture-order", orderDate: Date.now(), lastModifiedDate: Date.now(), lines: [{ lineId: "fixture-line", barcode: "fixture-barcode", quantity: 1, orderLineItemStatusName: "Created" }] };
  const postEvent = (key: string) => realFetch(`${origin}/api/marketplace/events`, { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": key }, body: JSON.stringify(event) });
  assert.equal((await postEvent("wrong-fixture")).status, 401);
  assert.equal((await postEvent(generatedWebhook)).status, 202); checks++;
  let connected = await call("/connection", "POST");
  assert.equal(connected.response.status, 200);
  assert.equal(connected.data.addresses[0].id, 11);
  assert((await settings()).connectionCheckedAt); checks++;
  await patchSettings({ publicBaseUrl: "https://8.8.8.8" });
  assert.equal((await call("/webhook", "POST")).response.status, 200);
  assert((await settings()).webhookRegisteredAt);
  assert.equal((await call("/webhook", "POST")).response.status, 200);
  assert.equal(webhookWrites, 1); checks++;
  await call("/reference?kind=addresses");
  assert.equal(addressRequests, 1);
  await call("/reference?kind=addresses&force=true");
  assert.equal(addressRequests, 2); checks++;
  assert.equal((await call("/settings", "PUT", { shipmentAddressId: 11, returningAddressId: 22, brandId: 7, vatRate: 10 })).response.status, 200);
  assert.equal((await settings()).returningAddressId, 22); checks++;
  // Blank omitted API inputs preserve credentials and existing verification.
  const retained = await call("/credentials", "PUT", { sellerId: "123", environment: "production" });
  assert.equal(retained.response.status, 200);
  assert(retained.data.connectionCheckedAt);
  assert.equal((await loadCredentials()).apiSecret, fixtureSecret); checks++;
  // Explicitly re-entered API credentials invalidate old verification and pause automation.
  await patchSettings({ enabled: true, autoStock: true, autoPrice: true, catalogCheckedAt: new Date().toISOString() });
  assert.equal((await call("/credentials", "PUT", { sellerId: "456", environment: "production", apiKey: fixtureKey, apiSecret: fixtureSecret })).response.status, 400);
  assert.equal((await settings()).sellerId, "123"); checks++;
  const rotated = await call("/credentials", "PUT", { sellerId: "123", environment: "production", apiKey: fixtureKey, apiSecret: fixtureSecret });
  assert.equal(rotated.response.status, 200);
  assert.equal(rotated.data.connectionCheckedAt, null);
  assert.equal(rotated.data.catalogCheckedAt, null);
  assert.equal(rotated.data.enabled, false);
  assert.equal(rotated.data.autoStock, false); checks++;
  failAuth = true;
  connected = await call("/connection", "POST");
  assert.equal(connected.response.status, 401);
  assert.equal((await settings()).connectionCheckedAt, null); checks++;
  failAuth = false;
  await call("/connection", "POST");
  failAuth = true;
  assert.equal((await call("/connection", "POST")).response.status, 401);
  assert.equal((await settings()).connectionCheckedAt, null); checks++;
  failAuth = false;
  await call("/connection", "POST");
  await db.execute(sql`INSERT INTO ty_jobs(action,payload) VALUES('fixture','{}')`);
  assert.equal((await call("/credentials", "PUT", { sellerId: "456", environment: "production", apiKey: fixtureKey, apiSecret: fixtureSecret })).response.status, 400);
  assert.equal((await settings()).sellerId, "123"); checks++;
  // A replaced encryption key must fail explicitly, never silently use another account.
  process.env.SESSION_SECRET = `different-fixture-${randomUUID()}`;
  assert.equal((await settings()).credentialsPresent, false);
  assert((await settings()).credentialsError);
  assert.equal((await call("/connection", "POST")).response.status, 409); checks++;
  assert.equal((await call("/credentials", "PUT", { sellerId: "123", environment: "production", apiKey: fixtureKey, apiSecret: fixtureSecret })).response.status, 200);
  assert.equal((await settings()).credentialsPresent, true); checks++;
  await call("/connection", "POST");
  // Existing provider registration cannot be silently reused after losing its authentication key.
  assert.equal((await call("/webhook", "POST")).response.status, 409); checks++;
  // Real mapping route and dashboard in the isolated schema, using cached provider fixtures.
  const [category] = await rows(sql`INSERT INTO categories(name,slug) VALUES('Fixture Shirts','fixture-shirts') RETURNING id`);
  const [product] = await rows(sql`INSERT INTO products(name,slug,base_price,category_id,available_sizes,available_colors)
    VALUES('Fixture Shirt','fixture-shirt','1000',${category.id},'["M","L"]','[{"name":"Siyah","hex":"#000000"}]') RETURNING id`);
  await db.execute(sql`INSERT INTO product_variants(product_id,sku,size,color,price,stock) VALUES(${product.id},'203-M','M','Siyah','1000',2)`);
  const cache = async (key: string, data: unknown) => db.execute(sql`
    INSERT INTO ty_reference(key,value) VALUES(${`production:123:${key}`},${JSON.stringify(data)}::jsonb)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value`);
  await cache("categories:0:0:0:", { items: [{ id: 11, name: "Giyim / Tişört" }] });
  await cache("attributes:11:0:0:", { items: [
    { attribute: { id: 293, name: "Beden" }, required: true, varianter: true },
    { attribute: { id: 47, name: "Renk" }, required: true, slicer: true },
  ] });
  const mapping = {
    localCategoryId: category.id, categoryId: 11, categoryName: "Untrusted name", attributes: [],
    sizeAttributeId: 293, colorAttributeId: 47,
    sizeValues: { M: { attributeId: 293, attributeValueIds: [1] }, L: { attributeId: 293, attributeValueIds: [2] } },
    colorValues: { Siyah: { attributeId: 47, attributeValueIds: [5] } },
  };
  assert.equal((await call(`/mappings/${category.id}`, "PUT", mapping, false)).response.status, 401); checks++;
  const result = await call(`/mappings/${category.id}`, "PUT", mapping);
  assert.equal(result.response.status, 200);
  assert.equal(result.data.categoryName, "Giyim / Tişört");
  assert.equal((await rows(sql`SELECT count(*)::int AS n FROM ty_dirty WHERE product_id=${product.id}`))[0].n, 1); checks++;
  const listed = await call("/");
  const savedProduct = listed.data.products.find((item: any) => item.id === product.id);
  assert.deepEqual(savedProduct.availableSizes, ["M", "L"]);
  assert.deepEqual(savedProduct.availableColors, [{ name: "Siyah", hex: "#000000" }]);
  assert.equal(savedProduct.variants[0].color, "Siyah");
  assert.equal(savedProduct.categoryId, category.id); checks++;
  const invalid = structuredClone(mapping);
  invalid.sizeValues.M.attributeId = 47;
  assert.equal((await call(`/mappings/${category.id}`, "PUT", invalid)).response.status, 400);
  assert.deepEqual((await rows(sql`SELECT config FROM ty_mappings WHERE local_category_id=${category.id}`))[0].config.sizeValues.M.attributeValueIds, [1]); checks++;
  assert.equal((await call("/mappings/missing", "PUT", { ...mapping, localCategoryId: "missing" })).response.status, 400); checks++;
  console.log(`Passed ${checks} isolated Trendyol setup checks. No live marketplace writes.`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  globalThis.fetch = realFetch;
  if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
  await pool?.end();
  await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await admin.end();
}
// The shared application cache owns a cleanup timer. This one-shot test has finished.
process.exit(process.exitCode ?? 0);
