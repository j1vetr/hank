import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Send } from "lucide-react";
import type { TyDashboard, TyPreview, TyStatus } from "@shared/trendyol";
import { jsonBody, tyRequest } from "./api";
import { Button, Modal, Notice } from "./TrendyolPrimitives";

/** Shares the cache with the Trendyol panel so the product list shows live channel status. */
export function useTrendyolDashboard() {
  return useQuery<TyDashboard>({
    queryKey: ["admin-trendyol"],
    queryFn: () => tyRequest<TyDashboard>("/"),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

const LABELS: Record<TyStatus, { text: string; tone: "ok" | "wait" | "bad" | "none" }> = {
  live: { text: "Trendyol'da yayında", tone: "ok" },
  approved: { text: "Trendyol'da onaylandı", tone: "ok" },
  pending: { text: "Trendyol onayında", tone: "wait" },
  processing: { text: "Trendyol'a gönderiliyor", tone: "wait" },
  queued: { text: "Gönderim sırasında", tone: "wait" },
  dirty: { text: "Trendyol'da güncelleme bekliyor", tone: "wait" },
  rejected: { text: "Trendyol reddetti", tone: "bad" },
  uncertain: { text: "Trendyol sonucu kontrol edilmeli", tone: "bad" },
  missing: { text: "Trendyol'a gönderilemiyor", tone: "bad" },
  archived: { text: "Trendyol'da arşivde", tone: "none" },
  not_sent: { text: "Trendyol'a gönderilmedi", tone: "none" },
};
const TONES = {
  ok: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  wait: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  bad: "border-rose-500/40 bg-rose-500/10 text-rose-300",
  none: "border-zinc-700 bg-zinc-800/60 text-zinc-500",
};
// Worst state wins so a rejected variant is never hidden by a live one.
const PRIORITY: TyStatus[] = ["rejected", "uncertain", "missing", "processing", "queued", "pending", "dirty", "approved", "live", "archived", "not_sent"];

export function TrendyolBadge({ status }: { status: TyStatus | undefined }) {
  if (!status) return null;
  const label = LABELS[status];
  return <span title={label.text} className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium ${TONES[label.tone]}`}>
    <span aria-hidden="true" className={`flex size-4 items-center justify-center rounded-[4px] text-[10px] font-black leading-none ${label.tone === "none" ? "bg-zinc-700 text-zinc-400" : "bg-[#f27a1a] text-white"}`}>T</span>
    {label.text}
  </span>;
}

export function trendyolStatusByProduct(dashboard: TyDashboard | undefined) {
  const map = new Map<string, TyStatus>();
  dashboard?.products.forEach((product) => {
    const statuses = new Set(product.variants.map((variant) => variant.status));
    const worst = PRIORITY.find((status) => statuses.has(status));
    if (worst) map.set(product.id, worst);
  });
  return map;
}

export function TrendyolBulkSend({ productIds, onDone }: { productIds: string[]; onDone?: () => void }) {
  const dashboard = useTrendyolDashboard();
  const [preview, setPreview] = useState<TyPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState("");

  const known = useMemo(() => new Set(dashboard.data?.products.map((product) => product.id) || []), [dashboard.data]);
  const eligible = productIds.filter((id) => known.has(id));
  const names = useMemo(() => new Map(dashboard.data?.products.map((product) => [product.id, product.name]) || []), [dashboard.data]);
  const badProducts = useMemo(() => {
    const bad = new Map<string, string[]>();
    preview?.items.forEach((item) => { if (item.errors.length) bad.set(item.productId, [...(bad.get(item.productId) || []), ...item.errors]); });
    return bad;
  }, [preview]);
  const sendable = useMemo(() => {
    const ids = new Set<string>();
    preview?.items.forEach((item) => { if (!badProducts.has(item.productId)) ids.add(item.productId); });
    return Array.from(ids);
  }, [preview, badProducts]);

  async function prepare(ids: string[]) {
    setBusy(true); setMessage(""); setResult("");
    try { setPreview(await tyRequest<TyPreview>("/preview", { method: "POST", body: jsonBody({ productIds: ids, action: "create" }) })); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Önizleme alınamadı."); setPreview(null); }
    finally { setBusy(false); }
  }
  async function commit(token: string) {
    const response = await tyRequest<{ queued: number }>("/commit", { method: "POST", body: jsonBody({ token, confirmed: true }) });
    return response.queued;
  }
  async function send() {
    if (!preview) return;
    setBusy(true); setMessage("");
    try {
      let token = preview.token;
      // Some products failed validation. Re-run the preview with only the clean ones so one bad product cannot block the rest.
      if (badProducts.size) {
        const clean = await tyRequest<TyPreview>("/preview", { method: "POST", body: jsonBody({ productIds: sendable, action: "create" }) });
        if (clean.errors.length || clean.items.some((item) => item.errors.length)) throw new Error("Hatasız ürünler yeniden doğrulanamadı. Önizlemeyi yenileyin.");
        token = clean.token;
      }
      const queued = await commit(token);
      setResult(`${queued} ürün Trendyol gönderim sırasına alındı. Durum bu listedeki Trendyol rozetinde görünür.`);
      setPreview(null);
      dashboard.refetch();
      onDone?.();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gönderim başlatılamadı."); }
    finally { setBusy(false); }
  }

  const blocked = !!preview?.errors.length || !sendable.length;
  return <>
    <button type="button" onClick={() => void prepare(eligible)} disabled={busy || !eligible.length}
      className="flex items-center gap-2 rounded-lg bg-[#f27a1a] px-4 py-2 font-medium text-white transition-colors hover:bg-[#ff8a2e] disabled:opacity-50" data-testid="button-trendyol-bulk-send">
      <Send className="h-4 w-4" />Trendyol'a Gönder ({eligible.length})
    </button>
    {(message || result) && !preview && <div className="w-full"><Notice tone={result ? "success" : "error"}>{result || message}</Notice></div>}
    {preview && <Modal title="Trendyol'a Toplu Gönderim" onClose={() => setPreview(null)} footer={<>
      <Button onClick={() => setPreview(null)}>Vazgeç</Button>
      <Button variant="primary" disabled={busy || blocked} onClick={() => void send()}>{busy ? "Gönderiliyor" : badProducts.size ? `Hatasız ${sendable.length} Ürünü Gönder` : `${sendable.length} Ürünü Gönder`}</Button>
    </>}>
      <div className="space-y-3">
        <Notice tone={preview.environment === "production" ? "warning" : "neutral"}>Hedef ortam: <strong>{preview.environment === "production" ? "Canlı" : "Test"}</strong>. Bu işlem ürünleri Trendyol'a oluşturur. Daha önce gönderilmiş ürünler atlanır.</Notice>
        {message && <Notice tone="error">{message}</Notice>}
        {preview.errors.map((error) => <Notice key={error} tone="error">{error}</Notice>)}
        <p className="text-sm text-zinc-300">Gönderilecek: <strong className="text-white">{sendable.length}</strong> ürün{badProducts.size > 0 && <> · Gönderilemeyen: <strong className="text-rose-300">{badProducts.size}</strong> ürün</>}</p>
        {badProducts.size > 0 && <div className="space-y-2">{Array.from(badProducts).map(([id, errors]) => <article key={id} className="rounded-xl border border-rose-900/60 bg-rose-950/20 p-3">
          <strong className="text-sm text-zinc-100">{names.get(id) || id}</strong>
          {Array.from(new Set(errors)).map((error) => <p key={error} className="mt-1 text-xs text-rose-300">{error}</p>)}
        </article>)}</div>}
        {sendable.length > 0 && <ul className="max-h-48 space-y-1 overflow-y-auto text-xs text-zinc-400">{sendable.map((id) => <li key={id}>{names.get(id) || id}</li>)}</ul>}
        {!sendable.length && !preview.errors.length && <Notice tone="warning">Gönderilecek ürün kalmadı. Ürünler zaten gönderilmiş olabilir.</Notice>}
      </div>
    </Modal>}
  </>;
}
