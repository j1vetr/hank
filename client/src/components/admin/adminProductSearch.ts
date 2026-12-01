export interface AdminProductSearchRecord {
  name?: unknown;
  sku?: unknown;
}

const normalizeSearchText = (value: unknown) =>
  String(value ?? '').trim().toLocaleLowerCase('tr-TR');

export function matchesAdminProductSearch(
  query: string,
  product: AdminProductSearchRecord,
  variantSkus: readonly unknown[] = [],
  additionalTerms: readonly unknown[] = [],
): boolean {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;

  return [product.name, product.sku, ...variantSkus, ...additionalTerms]
    .some(value => normalizeSearchText(value).includes(normalizedQuery)
      // Stock codes use ASCII case conventions even when names are Turkish.
      || String(value ?? '').trim().toLowerCase().includes(query.trim().toLowerCase()));
}
