import { sql } from "drizzle-orm";
import { db } from "../db";
import { TyError } from "./domain";
import type { TySettings } from "../../shared/trendyol";

export type TyTransport = (url: string, init: RequestInit) => Promise<Response>;
export class TrendyolClient {
  constructor(public settings: TySettings, private transport: TyTransport = fetch) {}
  async request(path: string, method = "GET", body?: unknown): Promise<any> {
    if (!/^\d+$/.test(this.settings.sellerId)) throw new TyError("Geçerli Trendyol satıcı numarası gerekli.");
    const key = process.env.TRENDYOL_API_KEY, secret = process.env.TRENDYOL_API_SECRET;
    if (!key || !secret) throw new TyError("Sunucuda TRENDYOL_API_KEY ve TRENDYOL_API_SECRET tanımlanmalı.", 409);
    const group = path.startsWith("/order") ? "orders" : method === "GET" ? "read" : path.startsWith("/inventory") ? "inventory" : "write";
    // Conservative grouped limits, shared by every process and all endpoints.
    const limit = group === "orders" ? 20 : group === "read" ? 120 : 60;
    const bucket = `${this.settings.environment}:${this.settings.sellerId}:${group}`;
    const r = await db.execute(sql`
      INSERT INTO ty_rate_limits(bucket,window_at,count) VALUES(${bucket},now(),1)
      ON CONFLICT(bucket) DO UPDATE SET
        count=CASE WHEN ty_rate_limits.window_at < now()-interval '1 minute' THEN 1 ELSE ty_rate_limits.count+1 END,
        window_at=CASE WHEN ty_rate_limits.window_at < now()-interval '1 minute' THEN now() ELSE ty_rate_limits.window_at END
      RETURNING count
    `);
    if (Number(r.rows[0].count) > limit) throw new TyError("İstek sınırı doldu. İşlem kısa süre sonra tekrar denenecek.", 429);
    const base = this.settings.environment === "production" ? "https://apigw.trendyol.com/integration" : "https://stageapigw.trendyol.com/integration";
    let response: Response;
    try {
      response = await this.transport(base + path, {
        method, signal: AbortSignal.timeout(20000), redirect: "error",
        headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`, "User-Agent": `${this.settings.sellerId} - SelfIntegration`, "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new TyError("Trendyol bağlantısı kesildi. Yazma işleminin sonucu kontrol edilmeli.", 503, method !== "GET");
    }
    if (!response.ok) {
      // Do not relay provider bodies, request headers or credentials to logs/UI.
      const header=response.headers.get("retry-after") || "";
      const wait=/^\d+$/.test(header) ? Number(header) : Math.ceil((Date.parse(header)-Date.now())/1000);
      throw new TyError(response.status === 401 || response.status === 403 ? "Trendyol yetkilendirmesi başarısız. API bilgilerini ve mağaza yetkisini kontrol edin." : `Trendyol servisi ${response.status} yanıtı verdi. İşlem geçmişinden yeniden kontrol edin.`, response.status, method !== "GET" && response.status >= 500,Number.isFinite(wait)?Math.max(0,Math.min(wait,3600)):0);
    }
    try { return await response.json(); }
    catch { throw new TyError("Trendyol yanıtı okunamadı. Sonuç doğrulanmalı.", 502, method !== "GET"); }
  }
  productPath(suffix: string) { return `/product/sellers/${this.settings.sellerId}/products${suffix}`; }
}
