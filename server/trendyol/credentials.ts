import { sql } from "drizzle-orm";
import { db } from "../db";
import { credentialStorageReady, decryptCredentials, type StoredTrendyolCredentials } from "./credentialCrypto";
import { TyError } from "./domain";

export function resolveCredentials(encrypted: string | null): StoredTrendyolCredentials {
  const stored = encrypted ? decryptCredentials(encrypted) : {};
  return {
    apiKey: stored.apiKey || process.env.TRENDYOL_API_KEY,
    apiSecret: stored.apiSecret || process.env.TRENDYOL_API_SECRET,
    webhookKey: stored.webhookKey || process.env.TRENDYOL_WEBHOOK_KEY,
  };
}

export function credentialStatus(encrypted: string | null) {
  try {
    const value = resolveCredentials(encrypted);
    const present = !!(value.apiKey && value.apiSecret);
    return {
      credentialsPresent: present,
      webhookKeyPresent: !!value.webhookKey && value.webhookKey.length >= 32,
      credentialsSource: (present ? encrypted && decryptCredentials(encrypted).apiKey ? "panel" : "environment" : "none") as "panel" | "environment" | "none",
      credentialStorageReady: credentialStorageReady(),
      credentialsError: null as string | null,
    };
  } catch {
    return {
      credentialsPresent: false, webhookKeyPresent: false, credentialsSource: "none" as const,
      credentialStorageReady: credentialStorageReady(),
      credentialsError: "Kayıtlı API bilgileri açılamıyor. Sunucunun kalıcı SESSION_SECRET değerini kontrol edin veya API bilgilerini yeniden kaydedin.",
    };
  }
}

export async function loadCredentials(): Promise<StoredTrendyolCredentials> {
  const result = await db.execute(sql`SELECT secret_config FROM ty_settings WHERE id=1`);
  return resolveCredentials((result.rows[0]?.secret_config as string | null) ?? null);
}

export async function requireApiCredentials(expected?: { sellerId: string; environment: string }) {
  const result = await db.execute(sql`SELECT secret_config,config FROM ty_settings WHERE id=1`);
  const record = result.rows[0] as { secret_config: string | null; config: { sellerId?: string; environment?: string } };
  if (expected && (record.config.sellerId !== expected.sellerId || (record.config.environment || "stage") !== expected.environment)) {
    throw new TyError("Bağlantı bilgileri işlem sırasında değişti. Ekranı yenileyip tekrar deneyin.", 409);
  }
  const credentials = resolveCredentials(record.secret_config);
  if (!credentials.apiKey || !credentials.apiSecret) throw new TyError("Önce Ayarlar bölümündeki 1. adımda Satıcı ID, API Key ve API Secret bilgilerini kaydedin.", 409);
  return credentials;
}
