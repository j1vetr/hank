import { chromium, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { sql } from "drizzle-orm";
import { db } from "../server/db";
import { withProductStock } from "../server/productStock";

if (!process.env.REPLIT_DEV_DOMAIN) throw new Error("Development domain required");
const origin = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const suffix = randomUUID().slice(0, 8), slug = `stok-kontrol-${suffix}`;
let categoryId = "";
const ids: string[] = [];
const browser = await chromium.launch({
  headless: true, args: ["--no-sandbox"],
  ...(existsSync("/repl/tools/bin/chromium") ? { executablePath: "/repl/tools/bin/chromium" } : {}),
});
try {
  categoryId = String((await db.execute(sql`
    INSERT INTO categories(name,slug,show_on_homepage) VALUES('Stok Kontrolü',${slug},false) RETURNING id
  `)).rows[0].id);
  const image = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="#252525"/><text x="150" y="210" text-anchor="middle" font-family="sans-serif" font-size="40" fill="white">HANK</text></svg>')}`;
  const definitions = [
    { name: "Stoğu Tükenen Ürün", variants: [{ stock: 0, active: true }] },
    { name: "Bedeni Stokta Olan Ürün", variants: [{ stock: 0, active: true }, { stock: 3, active: true }] },
    { name: "Pasif Bedenli Ürün", variants: [{ stock: 9, active: false }] },
    { name: "Varyantsız Ürün", variants: [] },
  ];
  for (let i = 0; i < definitions.length; i++) {
    const id = String((await db.execute(sql`
      INSERT INTO products(name,slug,base_price,category_id,images)
      VALUES(${definitions[i].name},${`${slug}-${i}`},1000,${categoryId},${JSON.stringify([image])}::jsonb)
      RETURNING id
    `)).rows[0].id);
    ids.push(id);
    for (const [index, variant] of definitions[i].variants.entries()) {
      await db.execute(sql`
        INSERT INTO product_variants(product_id,sku,size,price,stock,is_active)
        VALUES(${id},${`${slug}-${i}-${index}`},${index === 0 ? "M" : "L"},1000,${variant.stock},${variant.active})
      `);
    }
  }
  const totals = await withProductStock(ids.map(id => ({ id })));
  expect(totals.map(row => row.stockQuantity)).toEqual([0, 3, 0, 0]);
  expect(await withProductStock([])).toEqual([]);
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`${origin}/kategori/${slug}`);
  const response = await page.request.get(`${origin}/api/products?categoryId=${categoryId}`);
  expect(response.ok()).toBe(true);
  const items = await response.json();
  expect(items.find((item: any) => item.id === ids[0]).stockQuantity).toBe(0);
  expect(items.find((item: any) => item.id === ids[1]).stockQuantity).toBe(3);
  for (let i = 0; i < ids.length; i++) {
    const card = page.getByTestId(`card-product-${ids[i]}`);
    await expect(card).toBeVisible();
    const badge = card.getByTestId(`badge-out-of-stock-${ids[i]}`);
    if (i === 1) await expect(badge).toHaveCount(0);
    else await expect(badge).toHaveText("STOKTA YOK");
  }
  const soldCard = page.getByTestId(`card-product-${ids[0]}`);
  async function expectCenteredBadge() {
    const badge = soldCard.getByTestId(`badge-out-of-stock-${ids[0]}`);
    await expect(badge).toBeVisible();
    // Measure both in one animation frame while the card entrance/hover can move.
    const offset = await soldCard.evaluate(card => {
      const image = card.querySelector("img")!;
      const box = image.parentElement!.getBoundingClientRect();
      const label = card.querySelector('[data-testid^="badge-out-of-stock-"]')!.getBoundingClientRect();
      return {
        x: Math.abs(label.x + label.width / 2 - box.x - box.width / 2),
        y: Math.abs(label.y + label.height / 2 - box.y - box.height / 2),
      };
    });
    expect(offset.x).toBeLessThan(2);
    expect(offset.y).toBeLessThan(2);
    const filter = await soldCard.getByTestId(`img-product-${ids[0]}`).evaluate(image => getComputedStyle(image).filter);
    expect(filter).toMatch(/blur\(/);
    expect(await badge.evaluate(label => getComputedStyle(label).filter)).toBe("none");
  }
  await expectCenteredBadge();
  expect(await page.getByTestId(`img-product-${ids[1]}`).evaluate(image => getComputedStyle(image).filter)).toBe("none");
  await soldCard.hover();
  const badgeRect = await soldCard.getByTestId(`badge-out-of-stock-${ids[0]}`).boundingBox();
  const quickRect = await soldCard.getByTestId(`button-quick-view-${ids[0]}`).boundingBox();
  expect(badgeRect!.y + badgeRect!.height).toBeLessThanOrEqual(quickRect!.y);
  mkdirSync("generated-artifacts", { recursive: true });
  await page.screenshot({ path: "generated-artifacts/stock-badge-desktop.jpg", fullPage: true });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await soldCard.scrollIntoViewIfNeeded();
    const badge = soldCard.getByTestId(`badge-out-of-stock-${ids[0]}`);
    await expect(badge).toBeVisible();
    await expectCenteredBadge();
    const rect = await badge.boundingBox();
    expect(rect!.x).toBeGreaterThanOrEqual(0);
    expect(rect!.x + rect!.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: `generated-artifacts/stock-badge-${width}.jpg` });
  }
  expect(errors).toEqual([]);
  console.log("PASS real inventory totals, mixed sizes, inactive/empty variants, centered STOKTA YOK labels, image-only blur, Quick View separation and 1280/390/320px.");
} finally {
  await browser.close();
  for (const id of ids) {
    await db.execute(sql`DELETE FROM products WHERE id=${id}`);
    await db.execute(sql`DELETE FROM ty_dirty WHERE product_id=${id}`);
  }
  if (categoryId) await db.execute(sql`DELETE FROM categories WHERE id=${categoryId}`);
}
process.exit(0);
