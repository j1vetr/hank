import { chromium, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import bcrypt from "bcrypt";
import { sql } from "drizzle-orm";
import { db } from "../server/db";

if (!process.env.REPLIT_DEV_DOMAIN) throw new Error("Development domain required");
const origin = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const suffix = randomUUID().slice(0, 8);
const username = `archive_test_${suffix}`, password = `Test-${randomUUID()}`;
const names = [`Arşiv Kontrol ${suffix} A`, `Arşiv Kontrol ${suffix} B`];
const productIds: string[] = [], variantIds: string[] = [];
let adminId = "";
const browser = await chromium.launch({
  headless: true, args: ["--no-sandbox"],
  ...(existsSync("/repl/tools/bin/chromium") ? { executablePath: "/repl/tools/bin/chromium" } : {}),
});
try {
  const hash = await bcrypt.hash(password, 10);
  adminId = String((await db.execute(sql`INSERT INTO admin_users(username,password) VALUES(${username},${hash}) RETURNING id`)).rows[0].id);
  for (let index = 0; index < 2; index++) {
    const productId = String((await db.execute(sql`
      INSERT INTO products(name,slug,sku,base_price) VALUES(
        ${names[index]},${`archive-browser-${suffix}-${index}`},${`P-${suffix}-${index}`},1000
      ) RETURNING id
    `)).rows[0].id);
    productIds.push(productId);
    variantIds.push(String((await db.execute(sql`
      INSERT INTO product_variants(product_id,sku,size,price,stock)
      VALUES(${productId},${`VAR-${suffix}-${index}-M`},'M',1000,5) RETURNING id
    `)).rows[0].id));
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  let acceptDialog = true;
  page.on("dialog", dialog => acceptDialog ? dialog.accept() : dialog.dismiss());
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style");
    style.textContent = "#replit-dev-banner{display:none!important}";
    document.head.append(style);
  }));
  expect((await page.request.post(`${origin}/api/admin/products/archive`, {
    data: { productIds, archived: true },
  })).status()).toBe(401);
  await page.goto(`${origin}/toov-admin/login`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: /GİRİŞ YAP|Giriş Yap/ }).click();
  await page.waitForURL(url => url.pathname === "/toov-admin");
  expect((await page.request.post(`${origin}/api/admin/products/archive`, {
    data: { productIds: [], archived: true },
  })).status()).toBe(400);
  await page.goto(`${origin}/toov-admin?tab=products`);
  const search = page.getByTestId("input-search-products");
  const activeTab = page.getByRole("tab", { name: /^Ürünler \(/ });
  const archiveTab = page.getByRole("tab", { name: /^Arşiv \(/ });
  await expect(activeTab).toBeVisible();
  const initialArchiveCount = Number((await archiveTab.innerText()).match(/\d+/)![0]);
  const rowA = page.getByTestId(`row-product-${productIds[0]}`);
  const rowB = page.getByTestId(`row-product-${productIds[1]}`);
  await search.fill(` p-${suffix}-0 `);
  await expect(rowA).toBeVisible();
  await expect(rowB).toHaveCount(0);
  await search.fill(` var-${suffix}-0-m `);
  await expect(rowA).toBeVisible();
  await expect(rowB).toHaveCount(0);
  acceptDialog = false;
  await rowA.getByRole("button", { name: `${names[0]} ürününü arşivle`, exact: true }).click();
  await expect(rowA).toBeVisible();
  acceptDialog = true;
  await rowA.getByRole("button", { name: `${names[0]} ürününü arşivle`, exact: true }).click();
  await expect(rowA).toHaveCount(0);
  await expect(archiveTab).toHaveText(`Arşiv (${initialArchiveCount + 1})`);
  await archiveTab.click();
  await expect(rowA).toBeVisible();
  await expect(rowA).toContainText("Arşivde");
  const detail = await (await page.request.get(`${origin}/api/products/archive-browser-${suffix}-0`)).json();
  expect(detail.isActive).toBe(true);
  expect(detail.variants.every((variant: any) => variant.stock === 0)).toBe(true);
  const visibleCatalog = await (await page.request.get(`${origin}/api/products?search=${encodeURIComponent(names[0])}`)).json();
  expect(visibleCatalog.some((product: any) => product.id === productIds[0])).toBe(true);
  const blockedStock = await page.request.post(`${origin}/api/admin/inventory/bulk-update`, {
    data: { updates: [{ variantId: variantIds[0], stock: 3 }] },
  });
  expect(blockedStock.status()).toBe(409);
  await page.reload();
  await archiveTab.click();
  await search.fill(suffix);
  await expect(rowA).toBeVisible();
  await rowA.getByRole("button", { name: `${names[0]} ürününü arşivden geri yükle`, exact: true }).click();
  await expect(rowA).toHaveCount(0);
  await expect(archiveTab).toHaveText(`Arşiv (${initialArchiveCount})`);
  await activeTab.click();
  await search.fill(suffix);
  await expect(rowA).toBeVisible();
  await expect(rowB).toBeVisible();
  await page.getByRole("checkbox", { name: "Filtrelenmiş ürünleri seç, en fazla 1000 ürün" }).check();
  await page.getByRole("button", { name: "Seçilenleri Arşivle (2)", exact: true }).click();
  await expect(rowA).toHaveCount(0);
  await expect(rowB).toHaveCount(0);
  await archiveTab.click();
  await expect(rowA).toBeVisible();
  await expect(rowB).toBeVisible();
  await expect(archiveTab).toHaveText(`Arşiv (${initialArchiveCount + 2})`);
  mkdirSync("generated-artifacts", { recursive: true });
  await page.screenshot({ path: "generated-artifacts/product-archive-desktop.jpg" });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => page.locator("aside").evaluate(element => element.getBoundingClientRect().right <= 1)).toBe(true);
    await expect(rowA).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await page.screenshot({ path: `generated-artifacts/product-archive-${width}.jpg` });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${origin}/toov-admin?tab=inventory`);
  const inventorySearch = page.getByTestId("input-inventory-search");
  await inventorySearch.fill(`P-${suffix}-0`);
  let inventoryRow = page.getByRole("row").filter({ hasText: names[0] });
  await expect(inventoryRow).toBeVisible();
  await expect(inventoryRow.getByRole("spinbutton")).toBeDisabled();
  await expect(inventoryRow.getByRole("spinbutton")).toHaveValue("0");
  await inventorySearch.fill(` var-${suffix}-0-m `);
  await expect(inventoryRow).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.locator("aside").evaluate(element => element.getBoundingClientRect().right <= 1)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.screenshot({ path: "generated-artifacts/product-archive-inventory-mobile.jpg" });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${origin}/toov-admin?tab=products`);
  await archiveTab.click();
  await search.fill(suffix);
  await page.getByRole("checkbox", { name: "Filtrelenmiş ürünleri seç, en fazla 1000 ürün" }).check();
  await page.getByRole("button", { name: "Seçilenleri Geri Yükle (2)", exact: true }).click();
  await expect(rowA).toHaveCount(0);
  await expect(archiveTab).toHaveText(`Arşiv (${initialArchiveCount})`);
  const stocks = (await db.execute(sql`SELECT stock FROM product_variants WHERE product_id IN (${productIds[0]},${productIds[1]})`)).rows;
  expect(stocks.every(row => row.stock === 0)).toBe(true);
  expect(errors).toEqual([]);
  console.log("PASS authenticated SKU search, single/bulk archive and restore, persistence, storefront visibility, zero stock, invalid/unauthorized requests and 1440/390/320px layouts.");
} finally {
  await browser.close();
  for (const productId of productIds) {
    await db.execute(sql`DELETE FROM products WHERE id=${productId}`);
    await db.execute(sql`DELETE FROM ty_dirty WHERE product_id=${productId}`);
  }
  if (adminId) await db.execute(sql`DELETE FROM admin_users WHERE id=${adminId}`);
}
process.exit(0);
