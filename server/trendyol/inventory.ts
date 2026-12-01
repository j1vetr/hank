import { sql } from "drizzle-orm";
import { db } from "../db";
import { cache } from "../cache";
import { digest, minimalStockEvents, TyError } from "./domain";
import { rows, settings, patchSettings, json } from "./repository";
import { TrendyolClient } from "./client";

const cancellable=new Set(["CANCELLED","UNSUPPLIED"]);
const committed=new Set(["SHIPPED","DELIVERED","RETURNED","UNDELIVERED","ATCOLLECTIONPOINT"]);
const reservable=new Set(["CREATED","PICKING","INVOICED","AWAITING","VERIFIED",...committed]);
export async function persistStockEvents(body:any) {
  const events=minimalStockEvents(body);
  await db.transaction(async tx=>{
    for (const event of events) {
      await tx.execute(sql`INSERT INTO ty_stock_events(event_key,body) VALUES(${digest(event)},${json(event)}::jsonb) ON CONFLICT DO NOTHING`);
    }
  });
  return events.length;
}
export async function processStockEvents() {
  const s=await settings();
  if (!s.baselineAt || !s.stockOwnershipConfirmed) return;
  const baseline=Date.parse(s.baselineAt);
  const events=await rows(sql`SELECT * FROM ty_stock_events WHERE processed_at IS NULL ORDER BY created_at LIMIT 500`);
  for (const pending of events) {
    try {
      await db.transaction(async tx=>{
        const [event]=await rows(sql`SELECT * FROM ty_stock_events WHERE event_key=${pending.event_key} AND processed_at IS NULL FOR UPDATE`,tx);
        if (!event) return;
        const e=event.body;
        if (e.created>=baseline && e.status!=="UNPACKED") {
          if (!cancellable.has(e.status) && !reservable.has(e.status)) throw new TyError("Bilinmeyen stok olay durumu. Stok artışları inceleme bekliyor.");
          const [listing]=await rows(sql`SELECT l.variant_id FROM ty_listings l JOIN ty_products p ON p.product_id=l.product_id
            WHERE l.barcode=${e.barcode} AND l.remote_identity IS NOT NULL AND COALESCE((p.config->>'disconnected')::boolean,false)=false`,tx);
          if (listing) {
            // Unit IDs survive package splitting. Package IDs are deliberately not ledger keys.
            if (!e.itemId) throw new TyError("Sipariş kaleminin sabit birim kimliği eksik. Körlemesine stok düşülmedi.");
            const key=`${e.orderId}:${e.itemId}`;
            await tx.execute(sql`INSERT INTO ty_stock_lines(line_key,variant_id,modified) VALUES(${key},${listing.variant_id},0) ON CONFLICT DO NOTHING`);
            const [line]=await rows(sql`SELECT * FROM ty_stock_lines WHERE line_key=${key} FOR UPDATE`,tx);
            if (line.variant_id!==listing.variant_id) throw new TyError("Sipariş birimi farklı barkodla tekrar geldi. İnceleme gerekli.");
            if (Number(line.modified)<=e.modified && !line.terminal) {
              let delta=0, terminal=false;
              if (cancellable.has(e.status)) { delta=line.reserved-line.released; terminal=true; }
              else if (line.reserved===0) delta=-1;
              if (committed.has(e.status)) terminal=true;
              const [v]=await rows(sql`SELECT stock FROM product_variants WHERE id=${listing.variant_id} FOR UPDATE`,tx);
              const actual=delta<0 ? -Math.max(0,Math.min(v.stock,1)) : delta;
              await tx.execute(sql`UPDATE product_variants SET stock=GREATEST(0,stock+${actual}) WHERE id=${listing.variant_id}`);
              await tx.execute(sql`UPDATE ty_stock_lines SET reserved=reserved+${actual<0?-actual:0},
                released=released+${actual>0?actual:0},modified=${e.modified},terminal=${terminal}
                WHERE line_key=${key}`);
              if (delta<0 && actual===0) {
                await tx.execute(sql`UPDATE ty_settings SET config=config || '{"lastError":"Trendyol satışında yerel stok yetersiz kaldı. Fiziksel stok sayımı gerekli."}'::jsonb WHERE id=1`);
              }
            }
          }
        }
        await tx.execute(sql`UPDATE ty_stock_events SET processed_at=now(),error=NULL WHERE event_key=${pending.event_key}`);
      });
    } catch(e) {
      const message=e instanceof TyError ? e.message : "Stok olayı işlenemedi. Yeniden denenecek.";
      await db.execute(sql`UPDATE ty_stock_events SET error=${message} WHERE event_key=${pending.event_key}`);
      await patchSettings({lastError:message});
    }
  }
  cache.invalidatePattern("product");
}
export async function pollOrders() {
  const s=await settings();
  if (!s.enabled || !s.baselineAt) return;
  const [state]=await rows(sql`SELECT config->'orderPoll' AS poll FROM ty_settings WHERE id=1`);
  let poll=state.poll;
  if (!poll) {
    const start=Math.max(Date.parse(s.baselineAt),s.lastOrderSyncAt ? Date.parse(s.lastOrderSyncAt)-10*60000 : Date.parse(s.baselineAt));
    if (Date.now()-start>89*86400000) throw new TyError("Sipariş takibi üç aydan uzun süre durmuş. Yeni stok mutabakatı gerekli.");
    poll={start,end:Math.min(start+13*86400000,Date.now()),cursor:""};
  }
  const q=new URLSearchParams({size:"200",lastModifiedStartDate:String(poll.start),lastModifiedEndDate:String(poll.end)});
  if (poll.cursor) q.set("nextCursor",poll.cursor);
  const data=await new TrendyolClient(s).request(`/order/sellers/${s.sellerId}/orders/stream?${q}`);
  if (!Array.isArray(data.content) || typeof data.hasMore!=="boolean") throw new TyError("Sipariş akışı yanıtı doğrulanamadı.",502);
  await persistStockEvents(data);
  await processStockEvents();
  const [backlog]=await rows(sql`SELECT count(*)::int AS n FROM ty_stock_events WHERE processed_at IS NULL`);
  if (backlog.n) throw new TyError("İşlenemeyen stok bildirimleri var. Stok artışları bekletiliyor.",409);
  if (data.hasMore) {
    if (!data.nextCursor || data.nextCursor===poll.cursor) throw new TyError("Sipariş akışı imleci ilerlemedi.",502);
    await db.execute(sql`UPDATE ty_settings SET config=jsonb_set(config,'{orderPoll}',${json({...poll,cursor:data.nextCursor})}::jsonb) WHERE id=1`);
  } else {
    // Cursor and upper watermark advance atomically only after every event is durable and applied.
    await db.execute(sql`UPDATE ty_settings SET config=(config-'orderPoll') || ${json({lastOrderSyncAt:new Date(poll.end).toISOString()})}::jsonb WHERE id=1`);
  }
}
