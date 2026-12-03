import { chromium, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import { sql } from "drizzle-orm";
import { db } from "../server/db";
import { defaults } from "../server/trendyol/domain";

if (!process.env.REPLIT_DEV_DOMAIN) throw new Error("Development domain required");
const origin = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const username = `mapping_${randomUUID().slice(0, 8)}`, password = `Test-${randomUUID()}`;
let adminId = "";
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"], ...(existsSync("/repl/tools/bin/chromium") ? { executablePath: "/repl/tools/bin/chromium" } : {}) });
try {
  const hash = await bcrypt.hash(password, 10);
  adminId = String((await db.execute(sql`INSERT INTO admin_users(username,password) VALUES(${username},${hash}) RETURNING id`)).rows[0].id);
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors: string[] = [], requests: string[] = [], saves: any[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`${origin}/toov-admin/login`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: /GİRİŞ YAP|Giriş Yap/ }).click();
  await page.waitForURL(url => url.pathname === "/toov-admin");
  const state: any = {
    settings: { ...defaults, credentialsPresent: true, connectionCheckedAt: new Date().toISOString() },
    categories: [{ id: "shirts", name: "HANK Tişört" }, { id: "tops", name: "HANK Atlet" }],
    mappings: [], rules: [], jobs: [],
    products: [{
      id: "fixture", name: "Test Tişört", sku: "203", categoryIds: ["shirts"], categoryId: null,
      basePrice: "1000", channelPrice: "1000", images: [], errors: [], modelId: "fixture",
      availableSizes: ["M", "L"], availableColors: [{ name: "Siyah", hex: "#000000" }],
      variants: [{ id: "v1", size: "M", color: "Siyah", sku: "203-M", stock: 1, status: "not_sent" }],
    }, {
      id: "fixture2", name: "Test Atlet", sku: "204", categoryIds: ["tops"], categoryId: null,
      basePrice: "1000", channelPrice: "1000", images: [], errors: [], modelId: "fixture2",
      availableSizes: [], availableColors: [], variants: [],
    }],
  };
  let failValues = true;
  await page.route("**/api/admin/trendyol**", async route => {
    const request = route.request(), url = new URL(request.url());
    const path = url.pathname.replace("/api/admin/trendyol", "");
    requests.push(`${request.method()} ${path}${url.search}`);
    const respond = (body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (!path || path === "/") return respond(state);
    if (path === "/reference") {
      const kind = url.searchParams.get("kind"), category = Number(url.searchParams.get("categoryId"));
      if (kind === "categories") return respond({ items: [{ id: 11, name: "Giyim / Erkek / Tişört" }, { id: 22, name: "Giyim / Erkek / Atlet" }] });
      const sizeId = category === 22 ? 294 : 293;
      if (kind === "attributes") return respond({ items: [
        { attribute: { id: sizeId, name: "Beden" }, varianter: true, slicer: false, required: true, allowCustom: false },
        { attribute: { id: 47, name: "Renk" }, slicer: true, varianter: false, required: true, allowCustom: true },
        { attribute: { id: 88, name: "Cinsiyet" }, required: true, allowCustom: false },
      ] });
      if (kind === "values") {
        const id = Number(url.searchParams.get("attributeId")), pageNumber = Number(url.searchParams.get("page"));
        if (id === 47 && failValues) return respond({ error: "Renk referansları alınamadı. Tekrar deneyin." }, 503);
        if (id === sizeId) return respond({ items: pageNumber ? [{ id: 2, name: "L" }] : [{ id: 1, name: "M" }], totalPages: 2 });
        return respond({ items: id === 47 ? [{ id: 5, name: "Siyah" }] : [{ id: 8, name: "Erkek" }], totalPages: 1 });
      }
    }
    if (path.startsWith("/mappings/") && request.method() === "PUT") {
      const body = request.postDataJSON();
      saves.push(body);
      state.mappings = [...state.mappings.filter((item: any) => item.localCategoryId !== body.localCategoryId), body];
      return respond(body);
    }
    return respond({ error: `Unexpected marketplace action blocked: ${path}` }, 500);
  });
  await page.goto(`${origin}/toov-admin?tab=trendyol`);
  await page.getByRole("tab", { name: /^Eşleştirmeler/ }).click();
  const panel = page.getByRole("tabpanel");
  await expect(panel.getByRole("heading", { name: "Kategori eşleştirmeleri", exact: true })).toBeVisible();
  const local = panel.getByLabel("HANK Yerel Kategorisi", { exact: true });
  const remote = panel.getByLabel("Trendyol Yaprak Kategorisi", { exact: true });
  const save = panel.getByRole("button", { name: "Eşleştirmeyi Kaydet", exact: true });
  await expect(remote).toBeEnabled();
  await expect(panel.getByText("M", { exact: true })).toBeVisible();
  await expect(panel.getByText("L", { exact: true })).toBeVisible();
  await expect(panel.getByText("Siyah", { exact: true })).toBeVisible();
  await remote.selectOption("11");
  await expect(panel.getByRole("alert")).toContainText("Renk referansları alınamadı");
  await expect(save).toBeDisabled();
  failValues = false;
  await panel.getByRole("button", { name: "Yeniden Dene", exact: true }).click();
  await expect(panel.getByLabel("Beden Özelliği", { exact: true })).toHaveValue("293");
  await expect(panel.getByLabel("Renk Özelliği", { exact: true })).toHaveValue("47");
  const sizeM = () => panel.getByLabel("Beden eşleştirmeleri M Trendyol Değeri", { exact: true });
  const sizeL = () => panel.getByLabel("Beden eşleştirmeleri L Trendyol Değeri", { exact: true });
  const color = () => panel.getByLabel("Renk eşleştirmeleri Siyah Trendyol Değeri", { exact: true });
  await expect(sizeL().locator("option", { hasText: /^L$/ })).toHaveCount(1);
  expect(requests.some(request => request.includes("attributeId=293&page=1"))).toBe(true);
  await sizeM().selectOption("1");
  await sizeL().selectOption("2");
  await color().selectOption("5");
  await panel.getByLabel("Cinsiyet Özellik Değeri", { exact: true }).selectOption("8");
  await expect(save).toBeEnabled();
  page.once("dialog", dialog => dialog.dismiss());
  await local.selectOption("tops");
  await expect(local).toHaveValue("shirts");
  await save.click();
  await expect(panel.getByText("Eşleştirme kaydedildi. Ürün yayınlanmadı.", { exact: true })).toBeVisible();
  expect(saves).toHaveLength(1);
  expect(saves[0].sizeValues.L.attributeValueIds).toEqual([2]);
  expect(saves[0].colorValues.Siyah.attributeValueIds).toEqual([5]);
  await panel.getByLabel("Trendyol Kategorilerinde Ara").fill("Atlet");
  await expect(remote).toHaveValue("11");
  await panel.getByLabel("Trendyol Kategorilerinde Ara").fill("");
  await remote.selectOption("22");
  await expect(panel.getByLabel("Beden Özelliği", { exact: true })).toHaveValue("294");
  await expect(sizeM()).toHaveValue("");
  await expect(sizeL()).toHaveValue("");
  await expect(save).toBeDisabled();
  page.once("dialog", dialog => dialog.accept());
  await local.selectOption("tops");
  await expect(remote).toHaveValue("");
  await local.selectOption("shirts");
  await expect(remote).toHaveValue("11");
  await expect(sizeM()).toHaveValue("1");
  await expect(sizeL()).toHaveValue("2");
  await expect(color()).toHaveValue("5");
  // Custom text retains focus across rerenders and cannot coexist with an ID.
  const custom = panel.getByLabel("Renk eşleştirmeleri Siyah Özel Değeri", { exact: true });
  await custom.fill("");
  await custom.pressSequentially("Koyu Siyah");
  await expect(custom).toHaveValue("Koyu Siyah");
  await expect(custom).toBeFocused();
  await expect(color()).toHaveValue("");
  await color().selectOption("5");
  await expect(custom).toHaveValue("");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "generated-artifacts/trendyol-mapping-desktop.jpg" });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(async () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await sizeL().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `generated-artifacts/trendyol-mapping-${width}.jpg` });
  }
  expect(requests.filter(request => /^(POST|PATCH|DELETE) /.test(request))).toEqual([]);
  expect(errors).toEqual([]);
  console.log("PASS manual mappings: local category, declared sizes/colors, complete pagination, retry, save, persistence, reset, discard confirmation, custom input focus, desktop/390/320. Marketplace API stubbed, no products sent.");
} finally {
  await browser.close();
  if (adminId) await db.execute(sql`DELETE FROM admin_users WHERE id=${adminId}`);
  await (db as any).$client.end();
}
