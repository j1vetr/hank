export interface ProductAvailability {
  isArchived?: boolean;
  stockQuantity?: number;
  variants?: { stock: number; isActive?: boolean }[];
}

/** Missing inventory is unknown, not proof that a product is sold out. */
export function isProductOutOfStock(product: ProductAvailability): boolean {
  if (product.isArchived) return true;
  if (typeof product.stockQuantity === "number" && Number.isFinite(product.stockQuantity)) {
    return product.stockQuantity <= 0;
  }
  if (Array.isArray(product.variants)) {
    return !product.variants.some(variant => variant.isActive !== false && variant.stock > 0);
  }
  return false;
}
