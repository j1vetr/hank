import { sql } from "drizzle-orm";
import { db } from "../db";
import { TrendyolClient } from "./client";
import { rows, json, settings } from "./repository";
import { TyError } from "./domain";

function leaves(nodes: any[], prefix = ""): any[] {
  return nodes.flatMap(n => {
    const name = prefix + n.name;
    return n.subCategories?.length ? leaves(n.subCategories, `${name} / `) : [{ id:n.id,name }];
  });
}
export async function reference(kind: string, categoryId = 0, attributeId = 0, page = 0, search = "", force = false): Promise<{items:any[];totalPages?:number}> {
  const s = await settings(), client = new TrendyolClient(s);
  const key = [s.environment,s.sellerId,kind,categoryId,attributeId,page,search].join(":");
  if (!force) {
    const [cached] = await rows(sql`SELECT value FROM ty_reference WHERE key=${key} AND checked_at > now()-interval '7 days'`);
    if (cached) return cached.value;
  }
  let data: any, result: {items:any[];totalPages?:number};
  switch(kind) {
    case "categories":
      data = await client.request("/product/product-categories");
      result = {items:leaves(data.categories || [])};
      break;
    case "brands":
      data = await client.request(search ? `/product/brands/by-name?name=${encodeURIComponent(search)}` : "/product/brands?page=0&size=1000");
      result = {items:Array.isArray(data) ? data : data.brands || data.content || []};
      break;
    case "addresses":
      data = await client.request(`/sellers/${s.sellerId}/addresses`);
      result = {items:(data.supplierAddresses || data.addresses || []).map((a:any)=>({id:a.id,name:a.addressType ? `${a.addressType} ${a.address || ""}` : a.name || String(a.id)}))};
      break;
    case "attributes":
      if (!categoryId) throw new TyError("Kategori gerekli.");
      data = await client.request(`/product/categories/${categoryId}/attributes`);
      result = {items:data.categoryAttributes || []};
      break;
    case "values":
      if (!categoryId || !attributeId) throw new TyError("Kategori ve özellik gerekli.");
      data = await client.request(`/product/categories/${categoryId}/attributes/${attributeId}/values?size=1000&page=${page}`);
      result = {items:(data.content || []).map((v:any)=>({id:v.attributeValueId,name:v.attributeValue})),totalPages:data.totalPages || 1};
      break;
    default: throw new TyError("Bilinmeyen referans türü.");
  }
  await db.execute(sql`INSERT INTO ty_reference(key,value) VALUES(${key},${json(result)}::jsonb) ON CONFLICT(key) DO UPDATE SET value=excluded.value,checked_at=now()`);
  return result;
}
