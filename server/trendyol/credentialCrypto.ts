import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { TyError } from "./domain";

export interface StoredTrendyolCredentials {
  apiKey?: string;
  apiSecret?: string;
  webhookKey?: string;
}

export function credentialStorageReady(secret = process.env.SESSION_SECRET): boolean {
  return typeof secret === "string" && secret.length >= 32;
}

function encryptionKey(secret: string | undefined) {
  if (!credentialStorageReady(secret)) {
    throw new TyError("Güvenli kayıt için sunucuda en az 32 karakterli, kalıcı SESSION_SECRET tanımlanmalı. Değerini bu ekrana girmeyin.", 409);
  }
  return Buffer.from(hkdfSync("sha256", secret!, "hank-trendyol", "credentials-v1", 32));
}

export function encryptCredentials(value: StoredTrendyolCredentials, secret = process.env.SESSION_SECRET): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(secret), iv);
  cipher.setAAD(Buffer.from("hank-trendyol-credentials-v1"));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), encrypted.toString("base64")].join(".");
}

export function decryptCredentials(value: string, secret = process.env.SESSION_SECRET): StoredTrendyolCredentials {
  try {
    const [version, iv, tag, encrypted, extra] = value.split(".");
    if (version !== "v1" || !iv || !tag || !encrypted || extra) throw new Error("Invalid envelope");
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(secret), Buffer.from(iv, "base64"));
    decipher.setAAD(Buffer.from("hank-trendyol-credentials-v1"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    const parsed = JSON.parse(Buffer.concat([decipher.update(Buffer.from(encrypted, "base64")), decipher.final()]).toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
      Object.values(parsed).some(v => typeof v !== "string") ||
      (!!parsed.apiKey !== !!parsed.apiSecret)) throw new Error("Invalid credentials");
    return parsed;
  } catch {
    throw new TyError("Kayıtlı Trendyol bilgileri açılamadı. Sunucunun SESSION_SECRET değeri değişmiş olabilir. Önce kalıcı anahtarı geri yükleyin veya API bilgilerini yeniden kaydedin.", 409);
  }
}
