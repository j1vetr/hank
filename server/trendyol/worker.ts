import { sql } from "drizzle-orm";
import { db } from "../db";
import { TrendyolClient } from "./client";
import { digest, TyError } from "./domain";
import { rows, settings, patchSettings, dashboard, json } from "./repository";
import { sourceHash, transferPlan, type ProductPlan, type Operation } from "./plan";
import { findRemote } from "./catalog";
import { processStockEvents, pollOrders } from "./inventory";

export async function enqueue(product:ProductPlan,action:string,executor:Pick<typeof db,"execute">=db,automatic=false) {
  if (!product.operations.length) return 0;
  const [quarantine]=await rows(sql`SELECT 1 FROM ty_jobs WHERE product_id=${product.productId} AND status='uncertain' LIMIT 1`,executor);
  if (quarantine) return 0;
  const r=await rows(sql`INSERT INTO ty_jobs(product_id,action,payload)
    VALUES(${product.productId},${action},${json({...product,index:0,automatic})}::jsonb)
    ON CONFLICT(product_id,action) WHERE status IN ('queued','running','polling') DO NOTHING RETURNING id`,executor);
  return r.length;
}
async function markJob(id:string,status:string,error:string|null=null,nextSeconds=10) {
  await db.execute(sql`UPDATE ty_jobs SET status=${status},error=${error},next_at=now()+${nextSeconds}*interval '1 second' WHERE id=${id}::uuid`);
}
async function applySuccess(job:any,op:Operation,item:any) {
  if (op.path.endsWith("archive-state") && item.archived===false) {
    await db.execute(sql`UPDATE ty_listings SET status='approved',error=NULL,last_success_at=now() WHERE barcode=${item.barcode}`);
  } else if (job.action==="create" && op.path.endsWith("/v2/products")) {
    await db.execute(sql`UPDATE ty_listings SET remote_identity=${json(item)}::jsonb,status='pending',error=NULL,
      last_stock=${item.quantity},last_price=${Number(item.salePrice).toFixed(2)},last_success_at=now() WHERE barcode=${item.barcode}`);
  } else if (op.path.endsWith("price-and-inventory")) {
    if (item.quantity!==undefined) await db.execute(sql`UPDATE ty_listings SET last_stock=${item.quantity},last_success_at=now(),error=NULL WHERE barcode=${item.barcode}`);
    if (item.salePrice!==undefined) await db.execute(sql`UPDATE ty_listings SET last_price=${Number(item.salePrice).toFixed(2)},
      remote_identity=remote_identity || ${json({salePrice:item.salePrice,listPrice:item.listPrice})}::jsonb,
      last_success_at=now(),error=NULL WHERE barcode=${item.barcode}`);
  } else if (op.path.endsWith("content-bulk-update")) {
    await db.execute(sql`UPDATE ty_listings SET last_content_hash=${digest(item)},error=NULL,last_success_at=now() WHERE product_id=${job.product_id} AND content_id=${String(item.contentId)}`);
  } else if (op.path.endsWith("variant-bulk-update")) {
    const {barcode,...fields}=item;
    await db.execute(sql`UPDATE ty_listings SET remote_identity=remote_identity || ${json(fields)}::jsonb,error=NULL,last_success_at=now() WHERE barcode=${barcode}`);
  } else if (op.path.endsWith("delivery-info-bulk-update")) {
    await db.execute(sql`UPDATE ty_listings SET remote_identity=remote_identity || ${json({deliveryDuration:item.deliveryOptions.deliveryDuration})}::jsonb,last_success_at=now(),error=NULL WHERE barcode=${item.barcode}`);
  } else if (op.path.endsWith("unapproved-bulk-update")) {
    await db.execute(sql`UPDATE ty_listings SET remote_identity=remote_identity || ${json(item)}::jsonb,status='pending',error=NULL,last_success_at=now() WHERE barcode=${item.barcode}`);
  }
}
async function finishOperation(job:any) {
  const payload=job.payload, next=(payload.index || 0)+1;
  if (next<payload.operations.length) {
    await db.execute(sql`UPDATE ty_jobs SET payload=jsonb_set(payload,'{index}',${json(next)}::jsonb),batch_id=NULL,status='queued',next_at=now()+interval '10 seconds' WHERE id=${job.id}::uuid`);
  } else if (job.action==="withdraw" || job.action==="archive") {
    await reconcile(job);
  } else await markJob(job.id,"succeeded");
}
export async function pollBatch(job:any) {
  if (Date.now()-new Date(job.submitted_at).getTime()>4*3600000) {
    await markJob(job.id,"uncertain","Toplu işlem sorgulama süresi doldu. Mağaza sonucu kontrol edilecek.");
    return;
  }
  const client=new TrendyolClient(await settings());
  const response=await client.request(client.productPath(`/batch-requests/${encodeURIComponent(job.batch_id)}`));
  const results=response.items, op:Operation=job.payload.operations[job.payload.index || 0];
  if (!Array.isArray(results) || !results.length) {
    await markJob(job.id,"polling","Kalem sonuçları henüz alınamadı.",30); return;
  }
  const status=(r:any)=>String(r.status || "").toUpperCase();
  if (results.some((r:any)=>!["SUCCESS","FAILED","FAILURE"].includes(status(r)))) {
    await markJob(job.id,"polling",null,20); return;
  }
  let failures=0;
  for (const item of op.items) {
    const result=results.find((r:any)=>r.requestItem?.barcode===item.barcode && item.barcode ||
      r.requestItem?.contentId===item.contentId && item.contentId) || (op.items.length===1 && results.length===1 ? results[0] : undefined);
    if (!result) { await markJob(job.id,"uncertain","Bazı barkodların işlem sonucu belirlenemedi."); return; }
    if (status(result)==="SUCCESS") await applySuccess(job,op,item);
    else {
      failures++;
      const message=Array.isArray(result.failureReasons) ? result.failureReasons.map((m:any)=>typeof m==="string"?m:String(m.message || m.key || "Kalem reddedildi")).join(" ").slice(0,2000) : "Trendyol bu kalemi reddetti.";
      // Provider product errors are kept only on product records, never arbitrary response bodies.
      await db.execute(sql`UPDATE ty_listings SET error=${message},status=CASE WHEN remote_identity IS NULL THEN 'rejected' ELSE status END
        WHERE product_id=${job.product_id} AND (${item.barcode || null}::text IS NULL OR barcode=${item.barcode || null})`);
    }
  }
  if (failures) await markJob(job.id,"failed",`${failures} kalem reddedildi. Ürün satırındaki hata nedenlerini düzeltip yeni önizleme oluşturun.`);
  else await finishOperation(job);
}
async function reconcile(job:any) {
  const ls=await rows(sql`SELECT * FROM ty_listings WHERE product_id=${job.product_id}`);
  const op:Operation=job.payload.operations[job.payload.index || 0];
  let incomplete=false;
  for (const item of op.items) {
    const candidates=item.barcode ? ls.filter(l=>l.barcode===item.barcode) : ls.filter(l=>l.content_id===String(item.contentId));
    if (!candidates.length) { incomplete=true; continue; }
    for (const l of candidates) {
      const remote=await findRemote(l.barcode);
      if (!remote) { incomplete=true; continue; }
    await db.execute(sql`UPDATE ty_listings SET remote_identity=${json(remote)}::jsonb,status=${remote.status},
      content_id=${remote.contentId},error=${remote.errors||null},last_stock=${remote.quantity},
      last_price=${Number(remote.salePrice).toFixed(2)},last_success_at=now() WHERE variant_id=${l.variant_id}`);
      let matched=true;
      if (job.action==="create" && op.path.endsWith("/v2/products")) matched=remote.productMainId===item.productMainId && remote.categoryId===item.categoryId && remote.brandId===item.brandId;
      else if (op.path.endsWith("price-and-inventory")) matched=(item.quantity===undefined || remote.quantity===item.quantity) && (item.salePrice===undefined || remote.salePrice===item.salePrice);
      else if (op.path.endsWith("archive-state")) matched=item.archived===false ? remote.status!=="archived" : remote.status==="archived" && remote.quantity===0;
      else if (op.path.endsWith("variant-bulk-update")) matched=Object.entries(item).every(([k,v])=>k==="barcode" || remote[k]===v);
      else if (op.path.endsWith("delivery-info-bulk-update")) matched=remote.deliveryDuration===item.deliveryOptions.deliveryDuration;
      else if (op.path.endsWith("unapproved-bulk-update")) matched=remote.title===item.title && remote.description===item.description && remote.stockCode===item.stockCode;
      else if (op.path.endsWith("content-bulk-update")) matched=remote.title===item.title && remote.description===item.description && digest(remote.images)===digest(item.images.map((i:any)=>i.url));
      if (!matched) incomplete=true;
      else await applySuccess({...job,action:job.action==="create"?"reconciled_create":job.action},op,item);
    }
  }
  if (incomplete) {
    await markJob(job.id,"uncertain","Mağazadaki sonuç henüz doğrulanamadı. Oluşturma isteği yeniden gönderilmedi.",120);
  } else {
    const next=(job.payload.index || 0)+1;
    if (next<job.payload.operations.length) {
      await db.execute(sql`UPDATE ty_jobs SET payload=jsonb_set(payload,'{index}',${json(next)}::jsonb),batch_id=NULL,status='queued',next_at=now() WHERE id=${job.id}::uuid`);
    } else await markJob(job.id,"succeeded");
  }
}
async function submit(job:any) {
  const data=await dashboard(), product=data.products.find(p=>p.id===job.product_id);
  if (!product || product.disconnected) { await markJob(job.id,"blocked","Ürün bulunamadı veya bağlantısı kapatıldı."); return; }
  if (job.payload.automatic && (job.action==="stock" && !data.settings.autoStock || job.action==="price" && !data.settings.autoPrice)) {
    await markJob(job.id,"blocked","Bu işlem için otomasyon kapatıldı."); return;
  }
  if (!["withdraw","archive"].includes(job.action) && sourceHash(product,data,job.action)!==job.payload.sourceHash) {
    await markJob(job.id,"superseded","Ürün, stok veya fiyat önizlemeden sonra değişti. Güncel önizleme gerekli.");
    await db.execute(sql`INSERT INTO ty_dirty(product_id) VALUES(${product.id}) ON CONFLICT DO NOTHING`);
    return;
  }
  const op:Operation=job.payload.operations[job.payload.index || 0];
  if (!op) { await markJob(job.id,"failed","İşlem içeriği bulunamadı."); return; }
  const [backlog]=await rows(sql`SELECT count(*)::int AS n FROM ty_stock_events WHERE processed_at IS NULL`);
  if (op.items.some(i=>i.quantity>0) && (backlog.n || !data.settings.lastOrderSyncAt || Date.now()-Date.parse(data.settings.lastOrderSyncAt)>5*60000)) {
    await markJob(job.id,"queued","Sipariş takibi güncel değil. Stok artışı bekletildi.",60); return;
  }
  const [recent]=await rows(sql`SELECT id FROM ty_jobs WHERE id<>${job.id}::uuid AND submitted_at>now()-interval '15 minutes'
    AND payload->'operations' @> ${json([{fingerprint:op.fingerprint}])}::jsonb LIMIT 1`);
  if (recent) { await markJob(job.id,"queued","Aynı istek için 15 dakikalık tekrar sınırı bekleniyor.",60); return; }
  // Persist BEFORE the network call. A process crash is an unknown result, never permission to create again.
  await db.execute(sql`UPDATE ty_jobs SET status='running',attempts=attempts+1,submitted_at=now(),lease_until=now()+interval '2 minutes',error=NULL WHERE id=${job.id}::uuid`);
  try {
    const result=await new TrendyolClient(data.settings).request(op.path,op.method,{items:op.items});
    if (!result.batchRequestId || typeof result.batchRequestId!=="string") throw new TyError("Toplu işlem kimliği alınamadı.",502,true);
    await db.execute(sql`UPDATE ty_jobs SET batch_id=${result.batchRequestId},status='polling',next_at=now()+interval '15 seconds' WHERE id=${job.id}::uuid`);
  } catch(e) {
    const error=e instanceof TyError ? e : new TyError("İşlem sonucu bilinmiyor.",503,true);
    await markJob(job.id,error.uncertain ? "uncertain" : error.status===429 || error.status>=500 ? "queued" : "failed",error.message,error.retryAfter || Math.min(900,30*2**Math.min(job.attempts,5)));
  }
}
// xmin is the lossless PostgreSQL row version. Never round-trip changed_at through
// JavaScript Date for acknowledgement: PostgreSQL timestamps have finer precision.
export async function acknowledgeDirty(productId:string,version:string) {
  const deleted=await rows(sql`DELETE FROM ty_dirty d WHERE d.product_id=${productId} AND d.xmin::text=${version}
    AND NOT EXISTS(SELECT 1 FROM ty_jobs j WHERE j.product_id=d.product_id AND j.status IN ('queued','running','polling','uncertain'))
    RETURNING product_id`);
  return deleted.length>0;
}
export async function scanChanges() {
  const data=await dashboard(), s=data.settings;
  if (!s.enabled) return 0;
  const dirty=await rows(sql`SELECT d.product_id,d.xmin::text AS version FROM ty_dirty d
    WHERE EXISTS(SELECT 1 FROM ty_listings l WHERE l.product_id=d.product_id AND remote_identity IS NOT NULL)
    AND (${s.environment!=="production" || !!s.pilotVerifiedAt} OR d.product_id IN (SELECT jsonb_array_elements_text(${json(s.pilotProductIds)}::jsonb)))
    ORDER BY d.last_scanned_at NULLS FIRST,d.changed_at,d.product_id LIMIT 40`);
  let queued=0;
  for (const d of dirty) {
    // Rotate deferred products behind unattempted ones, without changing the
    // catalog-edit timestamp. The returned version also protects edits racing this claim.
    const [claimed]=await rows(sql`UPDATE ty_dirty SET last_scanned_at=clock_timestamp(),last_error=NULL
      WHERE product_id=${d.product_id} AND xmin::text=${d.version} RETURNING xmin::text AS version`);
    if (!claimed) continue;
    let converged=true;
    const errors:string[]=[];
    const product=data.products.find(p=>p.id===d.product_id);
    try {
      if (!product) throw new TyError("Ürün bilgileri yeniden kontrol edilecek.");
      if (!product.disconnected) for (const action of ["stock","price","content"] as const) {
        if (action==="stock" && (!s.autoStock || product.stockLocked) || action==="price" && (!s.autoPrice || product.priceLocked)) continue;
        if (action==="content") {
          const [changed]=await rows(sql`SELECT 1 FROM ty_listings l JOIN product_variants v ON v.id=l.variant_id
            WHERE l.product_id=${d.product_id} AND l.remote_identity IS NOT NULL
            AND l.remote_identity->>'stockCode' IS DISTINCT FROM v.sku LIMIT 1`);
          if (!changed) continue;
        }
        const plan=await transferPlan([d.product_id],action,false,{allowUnchanged:true});
        const validation=[...plan.errors,...plan.items.flatMap(i=>i.errors)];
        if (validation.length) { converged=false; errors.push(...validation); continue; }
        const p=plan.products[0];
        if (!p) { converged=false; errors.push("Ürün planı henüz oluşturulamadı."); continue; }
        // Only stockCode follows a SKU rename automatically. Text/images need a reviewed content preview.
        if (action==="content") {
          p.operations=p.operations.filter(op=>op.path.endsWith("variant-bulk-update")).map(op=>{
            const items=op.items.filter(i=>i.stockCode!==undefined).map(i=>({barcode:i.barcode,stockCode:i.stockCode}));
            return {...op,items,fingerprint:digest({path:op.path,method:op.method,items})};
          }).filter(op=>op.items.length);
          // An unapproved listing may not yet support the SKU-only endpoint.
          // Keep its desired rename until approval or an explicit content update.
          if (!p.operations.length) { converged=false; errors.push("Stok kodu güncellemesi ürün onayını veya içerik aktarımını bekliyor."); }
        }
        if (p.operations.length) {
          converged=false;
          queued+=await enqueue(p,action,db,true);
        }
      }
    } catch(e) {
      converged=false;
      errors.push(e instanceof TyError ? e.message : "Otomatik eşitleme geçici olarak tamamlanamadı.");
    }
    if (converged) await acknowledgeDirty(d.product_id,claimed.version);
    else if (errors.length) await db.execute(sql`UPDATE ty_dirty SET last_error=${[...new Set(errors)].join(" ").slice(0,2000)}
      WHERE product_id=${d.product_id} AND xmin::text=${claimed.version}`);
  }
  return queued;
}
let busy=false;
export async function workerTick() {
  if (busy) return;
  busy=true;
  try {
    await db.transaction(async tx=>{
      const [lock]=await rows(sql`SELECT pg_try_advisory_xact_lock(71643016) AS acquired`,tx);
      if (!lock.acquired) return;
      await db.execute(sql`UPDATE ty_jobs SET status='uncertain',next_at=now(),error='İş kilidi sona erdi. Önce mağaza sonucu doğrulanacak.'
        WHERE status='running' AND (lease_until<now() OR submitted_at<now()-interval '2 minutes')`);
      const s=await settings();
      if (!s.credentialsPresent || !s.connectionCheckedAt) return;
      await processStockEvents();
      if (s.enabled) {
        const [timing]=await rows(sql`SELECT config->>'nextOrderPollAt' AS next FROM ty_settings WHERE id=1`);
        if (!timing.next || Date.parse(timing.next)<Date.now()) {
          await db.execute(sql`UPDATE ty_settings SET config=config || ${json({nextOrderPollAt:new Date(Date.now()+6000).toISOString()})}::jsonb WHERE id=1`);
          try { await pollOrders(); } catch(e) { await patchSettings({lastError:e instanceof TyError?e.message:"Sipariş takibi geçici olarak durdu."}); }
        }
        await scanChanges();
        const [pending]=await rows(sql`SELECT barcode FROM ty_listings WHERE status IN ('pending','approved','rejected')
          AND remote_identity IS NOT NULL ORDER BY last_success_at NULLS FIRST LIMIT 1`);
        if (pending) await findRemote(pending.barcode);
      }
      const [job]=await rows(sql`SELECT * FROM ty_jobs WHERE status IN ('queued','polling','uncertain') AND next_at<=now()
        AND (${s.enabled} OR action IN ('withdraw','archive')) ORDER BY
        CASE action WHEN 'withdraw' THEN 0 WHEN 'archive' THEN 0 ELSE 1 END,created_at LIMIT 1`);
      if (job) {
        try {
          if (job.status==="uncertain") await reconcile(job);
          else if (job.status==="polling") await pollBatch(job);
          else await submit(job);
        } catch(e) { await markJob(job.id,job.status,e instanceof TyError?e.message:"İşlem kontrolü geçici olarak tamamlanamadı.",60); }
      }
      await db.execute(sql`DELETE FROM ty_previews WHERE expires_at<now()-interval '1 day'`);
    });
  } finally { busy=false; }
}
export async function startTrendyolWorker() {
  await db.transaction(async tx=>{
    const [lock]=await rows(sql`SELECT pg_try_advisory_xact_lock(71643016) AS acquired`,tx);
    if (lock.acquired) await tx.execute(sql`UPDATE ty_jobs SET status='uncertain',error='Sunucu yeniden başladı. Önce mağaza sonucu kontrol edilecek.',next_at=now() WHERE status='running'`);
  });
  const timer=setInterval(()=>{ void workerTick().catch(()=>console.error("[marketplace] Arka plan kontrolü tamamlanamadı.")); },10000);
  timer.unref();
}
