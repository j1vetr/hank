import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

// Isolated temporary schema. Never change the application's real catalog, settings or orders.
const schema=`ty_test_${randomUUID().replaceAll("-","")}`;
const admin=new pg.Pool({connectionString:process.env.DATABASE_URL});
let pool:pg.Pool|undefined;
let checks=0;
async function main() {
  await admin.query(`CREATE SCHEMA ${schema}`);
  for (const table of ["categories","products","product_categories","product_variants"]) {
    await admin.query(`CREATE TABLE ${schema}.${table} (LIKE public.${table} INCLUDING ALL)`);
  }
  process.env.PGOPTIONS=`-c search_path=${schema}`;
  process.env.TRENDYOL_API_KEY="fixture-key";
  process.env.TRENDYOL_API_SECRET="fixture-secret";
  const {db}=await import("../server/db");
  pool=(db as any).$client;
  const {sql}=await import("drizzle-orm");
  const {runTrendyolMigration}=await import("../server/trendyol/migration");
  const {rows,settings,patchSettings,dashboard}=await import("../server/trendyol/repository");
  const {transferPlan,loadPreview}=await import("../server/trendyol/plan");
  const {previewRule,commitRule}=await import("../server/trendyol/rules");
  const {persistStockEvents,processStockEvents,pollOrders}=await import("../server/trendyol/inventory");
  const {enqueue,workerTick,pollBatch,scanChanges,acknowledgeDirty}=await import("../server/trendyol/worker");
  const {TrendyolClient}=await import("../server/trendyol/client");
  await runTrendyolMigration();
  await runTrendyolMigration(); // idempotent restart
  const [actual]=await rows(sql`SELECT current_schema() AS s`);
  assert.equal(actual.s,schema);
  const [c]=await rows(sql`INSERT INTO categories(name,slug) VALUES('Fixture Category',${schema}) RETURNING id`);
  const [p]=await rows(sql`INSERT INTO products(name,slug,sku,base_price,description,category_id,images)
    VALUES('Fixture Product',${schema},'STK3','1000','Fixture description',${c.id},'["https://example.com/image.jpg"]') RETURNING id`);
  const variants=[];
  for (const size of ["M","L"]) {
    const [v]=await rows(sql`INSERT INTO product_variants(product_id,sku,size,price,stock,is_active)
      VALUES(${p.id},${`STK3-${size}`},${size},'777',10,true) RETURNING id`);
    variants.push(v.id);
  }
  await dashboard();
  const before=await rows(sql`SELECT * FROM ty_listings ORDER BY variant_id`);
  assert.equal(new Set(before.map(v=>v.barcode)).size,2); checks++;
  const [identity]=await rows(sql`SELECT model_id FROM ty_products WHERE product_id=${p.id}`);
  await db.execute(sql`UPDATE product_variants SET sku=replace(sku,'STK3','203') WHERE product_id=${p.id}`);
  await db.execute(sql`UPDATE products SET sku='203' WHERE id=${p.id}`);
  await dashboard();
  const after=await rows(sql`SELECT * FROM ty_listings ORDER BY variant_id`);
  assert.deepEqual(after.map(v=>v.barcode),before.map(v=>v.barcode)); checks++;
  await patchSettings({sellerId:"123",enabled:true,connectionCheckedAt:new Date().toISOString(),catalogCheckedAt:new Date().toISOString(),
    baselineAt:new Date(Date.now()-60000).toISOString(),lastOrderSyncAt:new Date().toISOString(),stockOwnershipConfirmed:true,safetyStock:0,brandId:1,vatRate:10});
  const rule={id:randomUUID(),name:"Fixture",scope:"general" as const,targetId:null,priority:0,percent:"25",fixed:"50",fixedPrice:null,rounding:"cent" as const};
  const rp=await previewRule("fixture-admin",rule);
  assert.equal(rp.items[0].salePrice,1300);
  await assert.rejects(()=>commitRule("wrong-admin",rule.id,rp.token,rule)); checks++;
  await commitRule("fixture-admin",rule.id,rp.token,rule);
  await assert.rejects(()=>commitRule("fixture-admin",rule.id,rp.token,rule)); checks++;
  const d=await dashboard();
  assert.equal(d.products[0].channelPrice,"1300.00");
  const [base]=await rows(sql`SELECT base_price FROM products WHERE id=${p.id}`);
  assert.equal(base.base_price,"1000.00"); checks++;
  for (const l of after) {
    await db.execute(sql`UPDATE ty_listings SET status='live',content_id='80',last_stock=10,last_price='1000.00',
      remote_identity=${JSON.stringify({productMainId:identity.model_id,brandId:1,categoryId:2,stockCode:"old",vatRate:10})}::jsonb WHERE variant_id=${l.variant_id}`);
  }
  const price=await transferPlan([p.id],"price");
  assert.equal(price.errors.length,0); assert(price.items.every(i=>i.errors.length===0));
  const items=price.products[0].operations[0].items;
  assert(items.every(i=>i.salePrice===1300 && i.listPrice===1300 && !("quantity" in i)));
  assert.equal(items.length,2); checks++;
  await assert.rejects(()=>db.execute(sql`DELETE FROM products WHERE id=${p.id}`)); checks++;
  const barcode=after[0].barcode;
  let seq=Date.now();
  const event=(status:string,itemId:string,modified=++seq,created=Date.now())=>({orderNumber:"fixture-order",orderDate:created,lastModifiedDate:modified,
    shipmentPackageId:Math.random(),customerEmail:"do-not-retain@example.invalid",
    lines:[{lineId:"original-line",barcode,quantity:1,orderLineItemStatusName:status,discountDetails:[{lineItemId:itemId}]}]});
  await persistStockEvents(event("Created","unit-a",seq));
  await persistStockEvents(event("Created","unit-a",seq)); // exact duplicate
  await processStockEvents();
  const stock=async()=>Number((await rows(sql`SELECT stock FROM product_variants WHERE id=${after[0].variant_id}`))[0].stock);
  assert.equal(await stock(),9); checks++;
  await persistStockEvents(event("Picking","unit-a")); // split, same unit, another package
  await persistStockEvents(event("Created","unit-b"));
  await processStockEvents(); assert.equal(await stock(),8); checks++;
  await persistStockEvents(event("Cancelled","unit-a"));
  await processStockEvents(); assert.equal(await stock(),9);
  await persistStockEvents(event("Created","unit-a",seq-100)); // out of order
  await processStockEvents(); assert.equal(await stock(),9); checks++;
  await persistStockEvents(event("Returned","unit-b"));
  await processStockEvents(); assert.equal(await stock(),9);
  await persistStockEvents(event("Cancelled","unit-b")); // no automatic restock after shipping/return
  await processStockEvents(); assert.equal(await stock(),9); checks++;
  await persistStockEvents(event("Created","historic",++seq,Date.now()-120000));
  await processStockEvents(); assert.equal(await stock(),9); checks++;
  await persistStockEvents(event("Cancelled","cancel-first"));
  await persistStockEvents(event("Created","cancel-first"));
  await processStockEvents(); assert.equal(await stock(),9); checks++;
  const [safe]=await rows(sql`SELECT body::text AS b FROM ty_stock_events LIMIT 1`);
  assert(!safe.b.includes("customerEmail")); checks++;
  // Concurrent channel movement and web-like atomic stock movement cannot overwrite each other.
  await persistStockEvents(event("Created","parallel"));
  await Promise.all([processStockEvents(),db.execute(sql`UPDATE product_variants SET stock=GREATEST(0,stock-2) WHERE id=${after[0].variant_id}`)]);
  assert.equal(await stock(),6); checks++;
  const requests:any[]=[], batches=new Map<string,any[]>();
  let mode="normal";
  globalThis.fetch=async(url:any,init?:RequestInit)=>{
    const path=new URL(String(url)).pathname;
    requests.push({path,method:init?.method || "GET",body:init?.body ? JSON.parse(String(init.body)):null});
    if (mode==="429") return Response.json({}, {status:429,headers:{"Retry-After":"120"}});
    if (mode==="timeout") throw new Error("fixture network interruption");
    if (path.endsWith("/orders/stream")) return Response.json({hasMore:false,content:[]});
    if (path.includes("/batch-requests/")) return Response.json({items:(batches.get(path.split("/").at(-1)!) || []).map((requestItem,i)=>({
      requestItem,status:mode==="partial" && i===1?"FAILED":"SUCCESS",failureReasons:["Fixture attribute error"],
    }))});
    if (path.endsWith("/approved") || path.endsWith("/unapproved")) return Response.json({content:[],totalPages:0});
    if (init?.method==="POST") {
      const batchRequestId=randomUUID(); batches.set(batchRequestId,JSON.parse(String(init.body)).items);
      return Response.json({batchRequestId});
    }
    throw new Error("Unexpected fixture endpoint");
  };
  const limitClient=new TrendyolClient(await settings());
  mode="429";
  await assert.rejects(()=>limitClient.request("/product/brands"),(e:any)=>e.status===429 && e.retryAfter===120); checks++;
  mode="timeout";
  await assert.rejects(()=>limitClient.request("/product/sellers/123/v2/products","POST",{items:[]}), (e:any)=>e.uncertain===true); checks++;
  mode="normal";
  await pollOrders();
  await db.execute(sql`UPDATE ty_dirty SET changed_at=now()`);
  const currentPrice=await transferPlan([p.id],"price");
  assert.equal(await enqueue(currentPrice.products[0],"price"),1);
  assert.equal(await enqueue(currentPrice.products[0],"price"),0); checks++;
  await workerTick();
  let [job]=await rows(sql`SELECT * FROM ty_jobs ORDER BY created_at DESC LIMIT 1`);
  assert.equal(job.status,"polling");
  await pollBatch(job);
  [job]=await rows(sql`SELECT * FROM ty_jobs WHERE id=${job.id}`);
  assert.equal(job.status,"succeeded"); checks++;
  const prices=await rows(sql`SELECT last_price FROM ty_listings`);
  assert(prices.every(p=>p.last_price==="1300.00")); checks++;
  // An unlisted new variant does not stop updates to existing listed sizes.
  const [nv]=await rows(sql`INSERT INTO product_variants(product_id,sku,size,price,stock,is_active) VALUES(${p.id},'203-XL','XL','900',2,true) RETURNING id`);
  const stockPlan=await transferPlan([p.id],"stock");
  assert(stockPlan.items.every(i=>!i.errors.length)); assert.equal(stockPlan.items.length,2); checks++;
  await enqueue(stockPlan.products[0],"stock");
  await db.execute(sql`UPDATE product_variants SET stock=stock-1 WHERE id=${after[0].variant_id}`);
  await workerTick();
  const [stale]=await rows(sql`SELECT * FROM ty_jobs WHERE action='stock' ORDER BY created_at DESC LIMIT 1`);
  assert.equal(stale.status,"superseded"); checks++;
  // Paused/locked prices never add quantities and a stale feed cannot increase stock.
  await patchSettings({lastOrderSyncAt:new Date(Date.now()-10*60000).toISOString()});
  await db.execute(sql`UPDATE ty_listings SET last_stock=0`);
  const blocked=await transferPlan([p.id],"stock");
  assert(blocked.items.some(i=>i.errors.some(e=>e.includes("güncel değil")))); checks++;
  await patchSettings({lastOrderSyncAt:new Date().toISOString()});
  await db.execute(sql`UPDATE ty_products SET config='{\"priceLocked\":true}'`);
  assert((await transferPlan([p.id],"price")).items.some(i=>i.errors.some(e=>e.includes("kilitli")))); checks++;
  await db.execute(sql`UPDATE ty_products SET config='{}'`);
  await db.execute(sql`UPDATE ty_listings SET last_price='1100.00'`);
  const duplicate=await transferPlan([p.id],"price"); await enqueue(duplicate.products[0],"price");
  const beforeDuplicate=requests.filter(r=>r.method==="POST").length;
  await workerTick();
  assert.equal(requests.filter(r=>r.method==="POST").length,beforeDuplicate);
  await db.execute(sql`UPDATE ty_jobs SET status='superseded' WHERE status='queued'`); checks++;
  await db.execute(sql`UPDATE products SET base_price='1100.00' WHERE id=${p.id}`);
  const partial=await transferPlan([p.id],"price"); await enqueue(partial.products[0],"price");
  await workerTick();
  const [pj]=await rows(sql`SELECT * FROM ty_jobs WHERE action='price' ORDER BY created_at DESC LIMIT 1`);
  mode="partial"; await pollBatch(pj);
  assert.equal((await rows(sql`SELECT status FROM ty_jobs WHERE id=${pj.id}`))[0].status,"failed"); checks++;
  // The same unchanged payload is not posted twice within 15 minutes.
  const retry=await transferPlan([p.id],"price"); await enqueue(retry.products[0],"price");
  const postsBefore=requests.filter(r=>r.method==="POST").length;
  mode="normal"; await workerTick();
  // Its payload differs (only the failed variant), so sending is permitted.
  const [retryJob]=await rows(sql`SELECT * FROM ty_jobs WHERE action='price' ORDER BY created_at DESC LIMIT 1`);
  if (retryJob.status==="polling") await pollBatch(retryJob);
  await db.execute(sql`UPDATE ty_jobs SET status='succeeded' WHERE status IN ('polling','queued')`);
  const automaticPlan=await transferPlan([p.id],"stock");
  await enqueue(automaticPlan.products[0],"stock",db,true);
  const beforePause=requests.filter(r=>r.method==="POST").length;
  await workerTick();
  assert.equal(requests.filter(r=>r.method==="POST").length,beforePause);
  assert.equal((await rows(sql`SELECT status FROM ty_jobs WHERE action='stock' ORDER BY created_at DESC LIMIT 1`))[0].status,"blocked"); checks++;
  // Crash recovery quarantines unknown writes, not blind retries.
  const uncertainPlan=await transferPlan([p.id],"stock"); await enqueue(uncertainPlan.products[0],"stock");
  await db.execute(sql`UPDATE ty_jobs SET status='running',submitted_at=now()-interval '3 minutes',lease_until=now()-interval '1 minute' WHERE status='queued'`);
  const beforeRecover=requests.filter(r=>r.method==="POST").length;
  await workerTick();
  assert.equal(requests.filter(r=>r.method==="POST").length,beforeRecover);
  assert((await rows(sql`SELECT status FROM ty_jobs WHERE action='stock' ORDER BY created_at DESC LIMIT 1`))[0].status==="uncertain"); checks++;
  assert.equal(await enqueue(uncertainPlan.products[0],"stock"),0); checks++;
  // Product V2 attributes come from current category metadata, not guessed labels.
  const mapping={localCategoryId:c.id,categoryId:2,categoryName:"Fixture",attributes:[],sizeAttributeId:293,colorAttributeId:47,
    sizeValues:{M:{attributeId:293,attributeValueIds:[1]},L:{attributeId:293,attributeValueIds:[2]},XL:{attributeId:293,attributeValueIds:[3]}},
    colorValues:{Siyah:{attributeId:47,attributeValue:"Siyah"}}};
  await db.execute(sql`INSERT INTO ty_mappings(local_category_id,config) VALUES(${c.id},${JSON.stringify(mapping)}::jsonb)`);
  const cacheReference=async(kind:string,attributeId:number,value:any)=>db.execute(sql`
    INSERT INTO ty_reference(key,value) VALUES(${`stage:123:${kind}:2:${attributeId}:0:`},${JSON.stringify(value)}::jsonb)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value`);
  await cacheReference("attributes",0,{items:[{attribute:{id:293,name:"Beden"},required:true,varianter:true,slicer:false,allowCustom:false},
    {attribute:{id:47,name:"Renk"},required:true,varianter:false,slicer:true,allowCustom:true}]});
  await cacheReference("values",293,{items:[{id:1,name:"M"},{id:2,name:"L"},{id:3,name:"XL"}],totalPages:1});
  await db.execute(sql`UPDATE product_variants SET color='Siyah' WHERE product_id=${p.id}`);
  await db.execute(sql`UPDATE ty_listings SET status='not_sent',remote_identity=NULL WHERE variant_id=${nv.id}`);
  const createPlan=await transferPlan([p.id],"create");
  assert(createPlan.items.every(i=>i.errors.length===0));
  assert.equal(createPlan.products[0].operations[0].items.length,1);
  const createItem=createPlan.products[0].operations[0].items[0];
  assert.equal(createItem.productMainId,identity.model_id);
  assert(createItem.attributes.some((a:any)=>a.attributeId===293 && a.attributeValueIds[0]===3));
  assert.equal(createItem.salePrice,1425); checks++;
  mapping.sizeValues.XL={attributeId:293,attributeValueIds:[999]};
  await db.execute(sql`UPDATE ty_mappings SET config=${JSON.stringify(mapping)}::jsonb WHERE local_category_id=${c.id}`);
  assert((await transferPlan([p.id],"create")).items.some(i=>i.errors.some(e=>e.includes("geçersiz değer")))); checks++;
  await db.execute(sql`UPDATE products SET images='[]' WHERE id=${p.id}`);
  assert((await transferPlan([p.id],"create")).items.some(i=>i.errors.some(e=>e.includes("görsel")))); checks++;
  // Missing unit identities are quarantined without changing physical inventory.
  const prior=await stock();
  await persistStockEvents({orderNumber:"unknown-unit",orderDate:Date.now(),lastModifiedDate:Date.now(),lines:[{lineId:"new-line",barcode,quantity:1,status:"Created",orderLineItemStatusName:"Created"}]});
  await processStockEvents(); assert.equal(await stock(),prior);
  assert((await rows(sql`SELECT count(*)::int AS n FROM ty_stock_events WHERE processed_at IS NULL AND error IS NOT NULL`))[0].n>0); checks++;
  // More than one 40-row page must drain even when timestamps have microseconds.
  // An older, invalid SKU rename remains deferred and must not starve later products.
  await patchSettings({autoStock:false,autoPrice:false});
  const queueProducts=await rows(sql`INSERT INTO products(name,slug,sku,base_price,description,category_id,images)
    SELECT 'Queue fixture '||i,${schema}||'-queue-'||i,'QUEUE-'||i,'1000','Queue description',${c.id},'["https://example.com/image.jpg"]'
    FROM generate_series(1,45) i RETURNING id`);
  const queueIds=queueProducts.map(p=>p.id);
  await db.execute(sql`INSERT INTO product_variants(product_id,sku,size,price,stock,is_active)
    SELECT id,sku||'-M','M','1000',5,true FROM products WHERE id IN (SELECT jsonb_array_elements_text(${JSON.stringify(queueIds)}::jsonb))`);
  await dashboard();
  await db.execute(sql`UPDATE ty_listings l SET status='live',content_id='fixture-content',last_stock=5,last_price='1300.00',
    remote_identity=jsonb_build_object('stockCode',v.sku,'listPrice',1300,'salePrice',1300)
    FROM product_variants v WHERE v.id=l.variant_id AND l.product_id IN (SELECT jsonb_array_elements_text(${JSON.stringify(queueIds)}::jsonb))`);
  await db.execute(sql`UPDATE ty_dirty SET changed_at=date_trunc('millisecond',clock_timestamp())+interval '123 microseconds'
    WHERE product_id IN (SELECT jsonb_array_elements_text(${JSON.stringify(queueIds)}::jsonb))`);
  assert.equal((await rows(sql`SELECT count(*)::int n FROM ty_dirty WHERE product_id IN (SELECT jsonb_array_elements_text(${JSON.stringify(queueIds)}::jsonb))`))[0].n,45);
  await scanChanges(); await scanChanges();
  assert.equal((await rows(sql`SELECT count(*)::int n FROM ty_dirty WHERE product_id IN (SELECT jsonb_array_elements_text(${JSON.stringify(queueIds)}::jsonb))`))[0].n,0);
  assert.equal((await rows(sql`SELECT count(*)::int n FROM ty_dirty WHERE product_id=${p.id}`))[0].n,1); checks++;
  // Forty deferred increases must not hide five safe zero-stock updates behind them.
  const safeZeroIds=queueIds.slice(40);
  await db.execute(sql`UPDATE product_variants SET stock=CASE WHEN product_id IN
    (SELECT jsonb_array_elements_text(${JSON.stringify(safeZeroIds)}::jsonb)) THEN 0 ELSE 1 END
    WHERE product_id IN (SELECT jsonb_array_elements_text(${JSON.stringify(queueIds)}::jsonb))`);
  await db.execute(sql`UPDATE ty_dirty d SET changed_at='2026-01-01'::timestamptz+x.n*interval '1 microsecond'
    FROM jsonb_array_elements_text(${JSON.stringify(queueIds)}::jsonb) WITH ORDINALITY x(id,n) WHERE d.product_id=x.id`);
  await patchSettings({autoStock:true,lastOrderSyncAt:new Date(Date.now()-10*60000).toISOString()});
  await scanChanges(); await scanChanges();
  assert.equal((await rows(sql`SELECT count(*)::int n FROM ty_jobs WHERE product_id IN
    (SELECT jsonb_array_elements_text(${JSON.stringify(safeZeroIds)}::jsonb)) AND status='queued'`))[0].n,5);
  assert.equal((await rows(sql`SELECT count(*)::int n FROM ty_dirty WHERE product_id IN
    (SELECT jsonb_array_elements_text(${JSON.stringify(queueIds.slice(0,40))}::jsonb)) AND last_error LIKE '%güncel değil%'`))[0].n,40); checks++;
  // Stale feed recovery must enqueue the remembered stock change without another edit.
  await db.execute(sql`UPDATE ty_stock_events SET processed_at=now() WHERE processed_at IS NULL`);
  await db.execute(sql`UPDATE ty_jobs SET status='succeeded' WHERE status IN ('queued','running','polling','uncertain')`);
  await db.execute(sql`UPDATE ty_products SET config='{"stockLocked":true,"priceLocked":true}' WHERE product_id=${p.id}`);
  await db.execute(sql`UPDATE ty_listings l SET remote_identity=l.remote_identity || jsonb_build_object('stockCode',v.sku)
    FROM product_variants v WHERE v.id=l.variant_id AND l.product_id=${p.id} AND l.remote_identity IS NOT NULL`);
  const queueProduct=queueIds[0];
  await db.execute(sql`UPDATE ty_products SET config='{"stockLocked":true}' WHERE product_id<>${queueProduct}
    AND product_id IN (SELECT jsonb_array_elements_text(${JSON.stringify(queueIds)}::jsonb))`);
  const [queueVariant]=await rows(sql`UPDATE product_variants SET stock=9 WHERE product_id=${queueProduct} RETURNING id`);
  await patchSettings({autoStock:true,lastOrderSyncAt:new Date(Date.now()-10*60000).toISOString()});
  await scanChanges();
  const [deferred]=await rows(sql`SELECT last_error FROM ty_dirty WHERE product_id=${queueProduct}`);
  assert(deferred.last_error.includes("güncel değil"));
  assert.equal((await rows(sql`SELECT count(*)::int n FROM ty_jobs WHERE product_id=${queueProduct}`))[0].n,0); checks++;
  await patchSettings({lastOrderSyncAt:new Date().toISOString()});
  await scanChanges();
  let [recovered]=await rows(sql`SELECT * FROM ty_jobs WHERE product_id=${queueProduct} AND action='stock'`);
  assert.equal(recovered.status,"queued");
  assert.equal(recovered.payload.operations[0].items[0].quantity,9);
  assert.equal((await rows(sql`SELECT count(*)::int n FROM ty_dirty WHERE product_id=${queueProduct}`))[0].n,1);
  await workerTick();
  [recovered]=await rows(sql`SELECT * FROM ty_jobs WHERE id=${recovered.id}`);
  assert.equal(recovered.status,"polling");
  await pollBatch(recovered); await scanChanges();
  assert.equal((await rows(sql`SELECT last_stock FROM ty_listings WHERE variant_id=${queueVariant.id}`))[0].last_stock,9);
  assert.equal((await rows(sql`SELECT count(*)::int n FROM ty_dirty WHERE product_id=${queueProduct}`))[0].n,0,
    JSON.stringify({dirty:await rows(sql`SELECT last_error FROM ty_dirty WHERE product_id=${queueProduct}`),jobs:await rows(sql`SELECT action,status,error FROM ty_jobs WHERE product_id=${queueProduct}`)})); checks++;
  // Either interleaving of acknowledgement and a source edit retains the new change.
  await db.execute(sql`INSERT INTO ty_dirty(product_id) VALUES(${queueProduct}) ON CONFLICT DO NOTHING`);
  const [observed]=await rows(sql`SELECT xmin::text AS version FROM ty_dirty WHERE product_id=${queueProduct}`);
  await Promise.all([acknowledgeDirty(queueProduct,observed.version),
    db.execute(sql`UPDATE product_variants SET stock=stock-1 WHERE id=${queueVariant.id}`)]);
  assert.equal((await rows(sql`SELECT count(*)::int n FROM ty_dirty WHERE product_id=${queueProduct}`))[0].n,1); checks++;
  console.log(`PASS ${checks} isolated PostgreSQL integration checks. No real marketplace requests were sent.`);
}
main().then(()=>finish(0)).catch(e=>{console.error(e);void finish(1)});
async function finish(code:number) {
  if (pool) await pool.end().catch(()=>{});
  await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`).catch(()=>{});
  await admin.end();
  process.exit(code);
}
