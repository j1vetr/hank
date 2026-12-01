const ROOT = "/api/admin/trendyol";

export async function tyRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(`${ROOT}${path}`, {
    credentials: "include",
    ...init,
    headers,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || body.message || "İşlem tamamlanamadı.");
  return body as T;
}

export const jsonBody = (body: unknown) => JSON.stringify(body);
export type ReferenceItem = { id: number; name: string };
export type RemoteVariant = {
  barcode: string; title: string; productMainId: string; contentId: string;
  status: string; stockCode: string; quantity: number; salePrice: number;
};
export type RemotePage = { items: RemoteVariant[]; totalPages: number };
export type ReferenceAttribute = {
  attribute: { id: number; name: string }; required: boolean; allowCustom: boolean;
  allowMultipleAttributeValues: boolean; varianter: boolean; slicer: boolean;
};
