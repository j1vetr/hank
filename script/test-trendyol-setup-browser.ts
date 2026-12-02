import { chromium, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import { sql } from "drizzle-orm";
import { db } from "../server/db";
import { defaults } from "../server/trendyol/domain";

if (!process.env.REPLIT_DEV_DOMAIN) throw new Error("Development domain required");
const origin = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const username = `setup_${randomUUID().slice(0, 8)}`, password = `Test-${randomUUID()}`;
const fixtureKey = "browser-fixture-key", fixtureSecret = "browser-fixture-secret";
let adminId = "";
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"], ...(existsSync("/repl/tools/bin/chromium") ? { executablePath: "/repl/tools/bin/chromium" } : {}) });
try {
  const hash = await bcrypt.hash(password, 10);
  adminId = String((await db.execute(sql`INSERT INTO admin_users(username,password) VALUES(${username},${hash}) RETURNING id`)).rows[0].id);
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  expect((await page.request.put(`${origin}/api/admin/trendyol/credentials`, { data: {} })).status()).toBe(401);
  await page.goto(`${origin}/toov-admin/login`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: /GİRİŞ YAP|Giriş Yap/ }).click();
  await page.waitForURL(url => url.pathname === "/toov-admin");
  let state: any = { ...defaults, credentialsPresent: false, webhookKeyPresent: false, credentialsSource: "none", credentialStorageReady: true };
  let failConnection = true, failReferences = true, referenceRequests = 0, savedCount = 0;
  const addresses = [{ id: 11, name: "Kargo Deposu" }, { id: 22, name: "İade Deposu" }];
  // Only the Trendyol UI contract is stubbed. Never touch real marketplace settings.
  await page.route("**/api/admin/trendyol**", async route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace("/api/admin/trendyol", "");
    const respond = (body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (!path || path === "/") return respond({ settings: state, products: [], categories: [], mappings: [], rules: [], jobs: [] });
    if (path === "/credentials" && request.method() === "PUT") {
      const body = request.postDataJSON();
      expect(body.apiKey).toBe(fixtureKey);
      expect(body.apiSecret).toBe(fixtureSecret);
      expect(body.sellerId).toBe("123456");
      state = { ...state, sellerId: body.sellerId, environment: body.environment, credentialsPresent: true, webhookKeyPresent: true, credentialsSource: "panel" };
      return respond(state);
    }
    if (path === "/connection") {
      if (failConnection) return respond({ error: "Trendyol yetkilendirmesi başarısız. API bilgilerini kontrol edin." }, 401);
      state = { ...state, connectionCheckedAt: new Date().toISOString() };
      return respond({ success: true, checkedAt: state.connectionCheckedAt, addresses });
    }
    if (path === "/reference") {
      referenceRequests++;
      if (failReferences) return respond({ error: "Referans listesi geçici olarak alınamadı." }, 503);
      return respond({ items: new URL(request.url()).searchParams.get("kind") === "addresses" ? addresses : [{ id: 7, name: "HANK" }] });
    }
    if (path === "/settings" && request.method() === "PUT") {
      const body = request.postDataJSON();
      expect(body.enabled).toBe(false);
      expect(body.autoStock).toBe(false);
      expect(body.apiKey).toBeUndefined();
      state = { ...state, ...body };
      savedCount++;
      return respond(state);
    }
    throw new Error(`Unexpected request blocked: ${request.method()} ${path}`);
  });
  await page.goto(`${origin}/toov-admin?tab=trendyol`);
  await page.getByRole("tab", { name: /^Ayarlar/ }).click();
  const panel = page.getByRole("tabpanel");
  await expect(panel.getByRole("heading", { name: "Önce bağlantı, sonra ürün ayarları" })).toBeVisible();
  expect(referenceRequests).toBe(0);
  await expect(panel.getByRole("button", { name: "Bağlantıyı doğrula", exact: true })).toBeDisabled();
  const field = (name: string) => panel.locator("label").filter({ has: page.getByText(name, { exact: true }) }).locator("input,select");
  await field("Satıcı ID (Cari ID)").fill("123456");
  await field("Ortam").selectOption("production");
  await field("API Key").fill(fixtureKey);
  await field("API Secret").fill(fixtureSecret);
  expect(await field("API Key").getAttribute("type")).toBe("password");
  expect(await field("API Secret").getAttribute("type")).toBe("password");
  await panel.getByRole("button", { name: "API bilgilerini kaydet" }).click();
  await expect(field("API Key")).toHaveValue("");
  await expect(field("API Secret")).toHaveValue("");
  await expect(panel.getByText("Güvenli biçimde kaydedildi")).toBeVisible();
  await panel.getByRole("button", { name: "Bağlantıyı doğrula", exact: true }).click();
  await expect(panel.getByRole("alert")).toContainText("yetkilendirmesi başarısız");
  failConnection = false;
  await panel.getByRole("button", { name: "Bağlantıyı doğrula", exact: true }).click();
  await expect(panel.getByRole("alert")).toContainText("adres veya marka listesi yüklenemedi");
  failReferences = false;
  await panel.getByRole("button", { name: "Yeniden Dene", exact: true }).click();
  await expect(field("Kargo çıkış adresi")).toBeVisible();
  await field("Kargo çıkış adresi").selectOption("11");
  await field("İade kabul adresi").selectOption("22");
  await field("Marka").selectOption("7");
  await field("KDV oranı").selectOption("10");
  await field("Mağazanın herkese açık web adresi").fill("https://hank.com.tr");
  await panel.getByRole("button", { name: "Adres ve ürün ayarlarını kaydet" }).click();
  await expect(panel.getByText("Ayarlar kaydedildi. Ürün gönderilmedi, otomatik aktarım kapalı.")).toBeVisible();
  expect(savedCount).toBe(1);
  expect(state.returningAddressId).toBe(22);
  expect(state.shipmentAddressId).toBe(11);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain(fixtureSecret);
  await field("API Key").fill("unsaved-fixture");
  await expect(panel.getByRole("button", { name: "Bağlantıyı yeniden kontrol et" })).toBeDisabled();
  await field("API Key").fill("");
  await page.reload();
  await page.getByRole("tab", { name: /^Ayarlar/ }).click();
  await expect(field("Kargo çıkış adresi")).toHaveValue("11");
  await expect(field("API Key")).toHaveValue("");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "generated-artifacts/trendyol-setup-desktop.jpg" });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(async () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await field("API Key").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `generated-artifacts/trendyol-setup-${width}.jpg` });
    await field("Kargo çıkış adresi").scrollIntoViewIfNeeded();
    await expect(field("Kargo çıkış adresi")).toBeVisible();
    await page.screenshot({ path: `generated-artifacts/trendyol-setup-addresses-${width}.jpg` });
  }
  state = { ...state, enabled: true, connectionCheckedAt: null };
  await page.reload();
  await page.getByRole("tab", { name: /^Ayarlar/ }).click();
  page.once("dialog", dialog => dialog.accept());
  await panel.getByRole("button", { name: "Otomatik aktarımı duraklat" }).click();
  await expect(panel.getByText("Otomatik aktarım duraklatıldı. Trendyol'daki satışlar kapatılmadı.")).toBeVisible();
  expect(state.enabled).toBe(false);
  expect(errors).toEqual([]);
  console.log("PASS guided setup: save, errors, retry, automatic address loading, persistence, secret clearing, 1440/390/320 layouts. Marketplace responses stubbed.");
} finally {
  await browser.close();
  if (adminId) await db.execute(sql`DELETE FROM admin_users WHERE id=${adminId}`);
  await (db as any).$client.end();
}
