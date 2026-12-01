import { and, eq, inArray, sql } from "drizzle-orm";
import { productVariants } from "@shared/schema";
import { db } from "./db";

export type ProductStock = { stockQuantity: number };

/** One aggregate query per list, never one request or query per card. */
export async function withProductStock<T extends { id: string }>(items: T[]): Promise<(T & ProductStock)[]> {
  if (!items.length) return [];
  const totals = await db.select({
    productId: productVariants.productId,
    quantity: sql<string>`SUM(GREATEST(${productVariants.stock}, 0))`,
  }).from(productVariants).where(and(
    inArray(productVariants.productId, items.map(item => item.id)),
    eq(productVariants.isActive, true),
  )).groupBy(productVariants.productId);
  const quantities = new Map(totals.map(row => [row.productId, Number(row.quantity)]));
  return items.map(item => ({ ...item, stockQuantity: quantities.get(item.id) ?? 0 }));
}
