import { sql } from "drizzle-orm";
import { db } from "../server/db";
import { reference } from "../server/trendyol/reference";
import { rows, json } from "../server/trendyol/repository";
import { validateMapping } from "../server/trendyol/mappingValidation";
import type { TyAttribute, TyMapping } from "../shared/trendyol";

// Maps each HANK category to a Trendyol leaf category and fills required attributes.
// Dry run by default. Pass --apply to save. Nothing is sent to Trendyol.
const APPLY = process.argv.includes("--apply");
const norm = (v: string) => v.trim().toLocaleLowerCase("tr-TR");
const RULES: Array<[RegExp, number]> = [
  [/aksesuar/, 394],
  [/build alone/, 3188],
  [/çorap|corap/, 3202],
  [/sweat|hoodie|kapüşon/, 3213],
  [/s[ıi]f[ıi]r kol|atlet/, 3209],
  [/t-?shirt|tişört|özel seri/, 3214],
  [/eşofman/, 3188],
  [/şalvar|pantolon/, 3191],
  [/şort/, 3192],
];
const SIZE_ALIAS: Record<string, string> = { xxl: "2XL", xxxl: "3XL", xxxxl: "4XL", xxxxxl: "5XL" };
// Fixed answers for required category fields. Values are matched by name in Trendyol's own list.
const FIXED: Record<string, string[]> = {
  "cinsiyet": ["Unisex"],
  "yaş grubu": ["Yetişkin"],
  "menşei": ["TR"],
  "kumaş tipi": ["Belirtilmemiş"],
  "kalıp": ["Belirtilmemiş"],
  "boy": ["Belirtilmemiş"],
  "bel": ["Belirtilmemiş"],
  "ortam": ["Casual"],
};
// Local color names that differ from Trendyol's color group list.
const WEB_COLOR_ALIAS: Record<string, string> = { antrasit: "Gri", füme: "Gri", lacivert: "Lacivert", "çöl grisi": "Gri", kiremit: "Turuncu", bordo: "Kırmızı", ekru: "Krem", "açık gri": "Gri", "koyu gri": "Gri" };

async function values(categoryId: number, attributeId: number) {
  const out: Array<{ id: number; name: string }> = [];
  let page = 0, total = 1;
  while (page < total) {
    const r = await reference("values", categoryId, attributeId, page);
    out.push(...r.items);
    total = r.totalPages || 1;
    page++;
  }
  return out;
}

async function main() {
  const leaves = (await reference("categories")).items;
  const cats = await rows(sql`SELECT id, name FROM categories ORDER BY name`);
  for (const cat of cats) {
    const rule = RULES.find(([re]) => re.test(norm(cat.name).replace(/ı/g, "i")));
    if (!rule) { console.log(`ATLANDI  ${cat.name}: hangi Trendyol kategorisine gideceği belli değil`); continue; }
    const leaf = leaves.find((l: any) => l.id === rule[1]);
    if (!leaf) { console.log(`HATA     ${cat.name}: Trendyol kategorisi ${rule[1]} bulunamadı`); continue; }
    const attrs = (await reference("attributes", leaf.id)).items;
    const problems: string[] = [];
    const sizes = (await rows(sql`SELECT DISTINCT v.size AS s FROM product_variants v JOIN products p ON p.id=v.product_id WHERE p.category_id=${cat.id} AND v.size IS NOT NULL AND v.size<>''`)).map((r: any) => r.s as string);
    const colors = (await rows(sql`SELECT DISTINCT v.color AS c FROM product_variants v JOIN products p ON p.id=v.product_id WHERE p.category_id=${cat.id} AND v.color IS NOT NULL AND v.color<>''`)).map((r: any) => r.c as string);
    const mapping: TyMapping = { localCategoryId: cat.id, categoryId: leaf.id, categoryName: leaf.name, attributes: [], sizeAttributeId: null, colorAttributeId: null, sizeValues: {}, colorValues: {} };
    for (const a of attrs) {
      const name = norm(a.attribute.name), id = a.attribute.id as number;
      if (a.varianter) {
        mapping.sizeAttributeId = id;
        const list = await values(leaf.id, id);
        for (const s of sizes) {
          const m = list.find(v => norm(v.name) === norm(s)) || list.find(v => norm(v.name) === norm(SIZE_ALIAS[norm(s)] || "-"));
          if (m) mapping.sizeValues[s] = { attributeId: id, attributeValueIds: [m.id] };
          else problems.push(`beden "${s}" Trendyol'da yok`);
        }
      } else if (a.slicer) {
        mapping.colorAttributeId = id;
        const list = a.allowCustom ? [] : await values(leaf.id, id);
        for (const c of colors) {
          if (a.allowCustom) { mapping.colorValues[c] = { attributeId: id, attributeValue: c }; continue; }
          const m = list.find(v => norm(v.name) === norm(c));
          if (m) mapping.colorValues[c] = { attributeId: id, attributeValueIds: [m.id] };
          else problems.push(`renk "${c}" Trendyol'da yok`);
        }
      } else if (name === "web color") {
        mapping.webColorAttributeId = id;
        mapping.webColorValues = {};
        const list = await values(leaf.id, id);
        for (const c of colors) {
          const m = list.find(v => norm(v.name) === norm(c)) || list.find(v => norm(v.name) === norm(WEB_COLOR_ALIAS[norm(c)] || ""));
          if (m) mapping.webColorValues[c] = { attributeId: id, attributeValueIds: [m.id] };
          else problems.push(`Web Color için "${c}" karşılığı bulunamadı`);
        }
      } else if (a.required) {
        const wanted = FIXED[name];
        if (!wanted) { problems.push(`zorunlu alan "${a.attribute.name}" için hazır cevabım yok`); continue; }
        const list = await values(leaf.id, id);
        const m = list.find(v => wanted.some(w => norm(w) === norm(v.name)));
        if (m) mapping.attributes.push({ attributeId: id, attributeValueIds: [m.id] } as TyAttribute);
        else problems.push(`"${a.attribute.name}" için "${wanted[0]}" değeri Trendyol listesinde yok`);
      }
    }
    if (problems.length) { console.log(`ATLANDI  ${cat.name} -> ${leaf.name}:\n   - ${problems.join("\n   - ")}`); continue; }
    try { validateMapping(mapping, attrs); } catch (e) { console.log(`ATLANDI  ${cat.name}: ${(e as Error).message}`); continue; }
    if (!APPLY) { console.log(`HAZIR    ${cat.name} -> ${leaf.name} (${sizes.length} beden, ${colors.length} renk)`); continue; }
    await db.transaction(async tx => {
      await tx.execute(sql`INSERT INTO ty_mappings(local_category_id,config) VALUES(${cat.id},${json(mapping)}::jsonb) ON CONFLICT(local_category_id) DO UPDATE SET config=excluded.config`);
      await tx.execute(sql`INSERT INTO ty_dirty(product_id) SELECT p.id FROM products p WHERE p.category_id=${cat.id} ON CONFLICT(product_id) DO UPDATE SET changed_at=clock_timestamp()`);
    });
    console.log(`KAYDEDİLDİ ${cat.name} -> ${leaf.name}`);
  }
}
main().then(() => process.exit(0)).catch(e => { console.error("Hata:", e instanceof Error ? e.message : e); process.exit(1); });
