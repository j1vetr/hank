export type TyAction = "create" | "content" | "stock" | "price" | "withdraw" | "archive";
export type TyStatus = "not_sent" | "missing" | "queued" | "processing" | "pending" | "live" | "approved" | "rejected" | "dirty" | "archived" | "uncertain";
export interface TyAttribute {
  attributeId: number;
  attributeValueIds?: number[];
  attributeValue?: string;
}
export interface TyMapping {
  localCategoryId: string;
  categoryId: number;
  categoryName: string;
  attributes: TyAttribute[];
  sizeAttributeId: number | null;
  colorAttributeId: number | null;
  sizeValues: Record<string, TyAttribute>;
  colorValues: Record<string, TyAttribute>;
  /** Trendyol's color group ("Web Color") is chosen per local color, not once per category. */
  webColorAttributeId?: number | null;
  webColorValues?: Record<string, TyAttribute>;
}
export interface TyRule {
  id: string;
  name: string;
  scope: "general" | "category" | "product";
  targetId: string | null;
  priority: number;
  percent: string;
  fixed: string;
  fixedPrice: string | null;
  rounding: "cent" | "up_90" | "up_99";
}
export interface TySettings {
  environment: "stage" | "production";
  sellerId: string;
  publicBaseUrl: string;
  brandId: number | null;
  vatRate: number | null;
  dimensionalWeight: number;
  deliveryDuration: 0 | 1 | null;
  shipmentAddressId: number | null;
  returningAddressId: number | null;
  enabled: boolean;
  autoStock: boolean;
  autoPrice: boolean;
  safetyStock: number;
  maxStock: number;
  minPrice: string;
  maxPrice: string;
  connectionCheckedAt: string | null;
  catalogCheckedAt: string | null;
  baselineAt: string | null;
  lastOrderSyncAt: string | null;
  lastError: string | null;
  stockOwnershipConfirmed: boolean;
  credentialsPresent: boolean;
  webhookKeyPresent: boolean;
  credentialsSource?: "panel" | "environment" | "none";
  credentialStorageReady?: boolean;
  credentialsError?: string | null;
  webhookRegisteredAt?: string | null;
  pilotProductIds: string[];
  pilotVerifiedAt: string | null;
}
export interface TyVariant {
  id: string;
  sku: string | null;
  size: string | null;
  color: string | null;
  stock: number;
  barcode: string;
  status: TyStatus;
  error: string | null;
  contentId: string | null;
  lastSuccessAt: string | null;
}
export interface TyProduct {
  id: string;
  name: string;
  sku: string | null;
  categoryIds: string[];
  images: string[];
  basePrice: string;
  channelPrice: string | null;
  ruleName: string;
  errors: string[];
  syncError?: string | null;
  variants: TyVariant[];
  availableSizes?: string[];
  availableColors?: { name: string; hex: string }[];
  categoryId: string | null;
  modelId: string;
  priceLocked: boolean;
  stockLocked: boolean;
  disconnected: boolean;
  title: string | null;
  description: string | null;
  active: boolean;
  sourceDescription: string;
}
export interface TyJob {
  id: string;
  productId: string | null;
  action: string;
  status: string;
  error: string | null;
  attempts: number;
  batchId: string | null;
  createdAt: string;
}
export interface TyDashboard {
  settings: TySettings;
  products: TyProduct[];
  categories: Array<{ id: string; name: string }>;
  mappings: TyMapping[];
  rules: TyRule[];
  jobs: TyJob[];
}
export interface TyPreview {
  token: string;
  action: TyAction;
  expiresAt: string;
  environment: "stage" | "production";
  items: Array<{ productId: string; name: string; barcode: string; sku: string | null; sitePrice: string; salePrice?: number; quantity?: number; errors: string[] }>;
  errors: string[];
}
