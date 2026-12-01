import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Search, Send } from "lucide-react";
import type { TyAction, TyDashboard, TyPreview, TyProduct } from "@shared/trendyol";
import { jsonBody, tyRequest, type RemotePage } from "./api";
import { Button, Input, Modal, Notice, Select } from "./TrendyolPrimitives";

const actions: Array<{ id: TyAction; label: string }> = [
  { id: "create", label: "Oluştur" }, { id: "content", label: "İçeriği Güncelle" },
  { id: "stock", label: "Stoğu Güncelle" }, { id: "price", label: "Fiyatı Güncelle" },
  { id: "withdraw", label: "Satıştan Kaldır" },
];
const statusText: Record<string, string> = {
  not_sent: "Gönderilmedi", missing: "Eksik Bilgi", queued: "Sırada", processing: "İşleniyor",
  pending: "Onay Bekliyor", live: "Yayında", approved: "Onaylandı", rejected: "Reddedildi",
  dirty: "Değişiklik Var", archived: "Arşivde", uncertain: "Sonucu Kontrol Et",
};
const money = (amount: string | number | null | undefined) => amount == null ? "-" : new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Number(amount) || 0);

export default function ProductsSection({ dashboard, refresh }: { dashboard: TyDashboard; refresh: () => void }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<TyPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const filtered = useMemo(() => dashboard.products.filter((product) => {
    const phrase = `${product.name} ${product.sku || ""} ${product.variants.map((v) => `${v.sku || ""} ${v.barcode}`).join(" ")}`.toLocaleLowerCase("tr-TR");
    return (!search || phrase.includes(search.toLocaleLowerCase("tr-TR"))) &&
      (category === "all" || product.categoryIds.includes(category) || product.categoryId === category) &&
      (status === "all" || product.variants.some((variant) => variant.status === status));
  }), [dashboard.products, search, category, status]);

  async function prepare(action: TyAction, ids = selected) {
    if (!ids.length) { setMessage("Önce en az bir ürün seçin."); return; }
    setBusy(true); setMessage("");
    try { setPreview(await tyRequest<TyPreview>("/preview", { method: "POST", body: jsonBody({ productIds: ids, action }) })); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Önizleme alınamadı."); }
    finally { setBusy(false); }
  }
  async function commit() {
    if (!preview || preview.errors.length || preview.items.some((item) => item.errors.length)) return;
    setBusy(true);
    try {
      const result = await tyRequest<{ queued: number }>("/commit", { method: "POST", body: jsonBody({ token: preview.token, confirmed: true }) });
      setMessage(`${result.queued} ürün kuyruğa alındı.`); setPreview(null); setSelected([]); refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "İşlem tamamlanamadı."); }
    finally { setBusy(false); }
  }
  const toggle = (id: string) => setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  return <div className="space-y-4">
    <div className="grid gap-3 rounded-xl border border-zinc-800 bg-zinc-950/50 p-3 sm:grid-cols-[minmax(0,1fr)_180px_180px]">
      <label className="relative block min-w-0"><span className="sr-only">Ürün, SKU veya barkod ara</span><Search size={15} className="absolute left-3 top-3 text-zinc-500" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ürün, SKU veya barkod ara" className="pl-9" /></label>
      <Select aria-label="Kategori Filtresi" value={category} onChange={(e) => setCategory(e.target.value)}><option value="all">Tüm Kategoriler</option>{dashboard.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
      <Select aria-label="Trendyol Durum Filtresi" value={status} onChange={(e) => setStatus(e.target.value)}><option value="all">Tüm Durumlar</option>{Object.entries(statusText).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</Select>
    </div>
    {message && <Notice tone={message.includes("alınamadı") || message.includes("tamamlanamadı") ? "error" : "neutral"}>{message}</Notice>}
    <div className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950/50 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3"><label className="flex min-h-10 items-center gap-2 px-1 text-xs text-zinc-300"><input type="checkbox" aria-label="Görünen Ürünleri Seç" checked={filtered.length > 0 && filtered.every((p) => selected.includes(p.id))} onChange={(e) => setSelected(e.target.checked ? Array.from(new Set([...selected, ...filtered.map((p) => p.id)])) : selected.filter((id) => !filtered.some((p) => p.id === id)))} className="size-4 accent-white" />{selected.length} ürün seçili</label></div>
      <div className="flex flex-wrap gap-2">{actions.map((action) => <Button key={action.id} onClick={() => void prepare(action.id)} disabled={busy || !selected.length} variant={action.id === "create" ? "primary" : action.id === "withdraw" ? "danger" : "secondary"}><Send size={13} />{action.label}</Button>)}</div>
    </div>
    {filtered.length ? <div className="space-y-2">{filtered.map((product) => <ProductRow key={product.id} product={product} categories={dashboard.categories} chosen={selected.includes(product.id)} onToggle={() => toggle(product.id)} onAction={prepare} refresh={refresh} />)}</div> :
      <div className="rounded-2xl border border-dashed border-zinc-700 bg-zinc-950/40 px-5 py-12 text-center"><p className="text-sm font-semibold text-zinc-200">{dashboard.products.length ? "Bu Filtrelerle Ürün Bulunamadı" : "Henüz Ürün Verisi Yok"}</p><p className="mx-auto mt-2 max-w-lg text-xs leading-5 text-zinc-500">Ürün listesi sunucudaki HANK kataloğundan gelir. Bağlantı veya katalog kontrolü eksikse Ayarlar bölümündeki adımları tamamlayın.</p></div>}
    {preview && <Modal title="Gönderim Önizlemesi" onClose={() => setPreview(null)} footer={<><Button onClick={() => setPreview(null)}>Vazgeç</Button><Button variant="primary" disabled={busy || !!preview.errors.length || preview.items.some((item) => !!item.errors.length)} onClick={() => void commit()}>{busy ? "Gönderiliyor" : "Onayla ve Kuyruğa Al"}</Button></>}>
      <div className="space-y-4"><Notice tone={preview.errors.length || preview.items.some((item) => item.errors.length) ? "error" : "warning"}>{preview.errors.length || preview.items.some((item) => item.errors.length) ? "Hatalar çözülmeden hiçbir ürün gönderilemez." : <>Hedef Ortam: <strong>{preview.environment === "production" ? "Canlı" : "Test"}</strong>. Bu onay ürünleri kuyruğa alır, sunucu token süresini doğrular.</>}</Notice>
        <div className="space-y-2">{preview.items.map((item) => <article key={`${item.productId}-${item.barcode}`} className="rounded-xl border border-zinc-800 bg-zinc-950 p-3"><div className="flex flex-wrap justify-between gap-2"><strong className="min-w-0 break-words text-sm text-zinc-100">{item.name}</strong><span className="font-mono text-[11px] text-zinc-400">{item.sku || item.barcode}</span></div><p className="mt-2 text-xs text-zinc-400">Site Fiyatı {money(item.sitePrice)} <span className="mx-1 text-zinc-700">/</span> Trendyol Fiyatı {item.salePrice == null ? "-" : money(item.salePrice)} <span className="mx-1 text-zinc-700">/</span> Stok {item.quantity ?? "-"}</p>{item.errors.map((error) => <p key={error} className="mt-2 text-xs text-rose-300">{error}</p>)}</article>)}</div>
        {preview.errors.map((error) => <p key={error} className="text-xs text-rose-300">{error}</p>)}
        <p className="text-[11px] text-zinc-600">Önizleme Süresi: {new Date(preview.expiresAt).toLocaleString("tr-TR")}</p>
      </div>
    </Modal>}
  </div>;
}

function ProductRow({ product, categories, chosen, onToggle, onAction, refresh }: { product: TyProduct; categories: TyDashboard["categories"]; chosen: boolean; onToggle: () => void; onAction: (action: TyAction, ids: string[]) => void; refresh: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [singleAction, setSingleAction] = useState<TyAction>("create");
  const [message, setMessage] = useState("");
  const [title, setTitle] = useState(product.title || product.name);
  const [description, setDescription] = useState(product.description || "");
  const [localCategory, setLocalCategory] = useState(product.categoryId || product.categoryIds[0] || "");
  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    try { await tyRequest(`/products/${encodeURIComponent(product.id)}`, { method: "PATCH", body: jsonBody(body) }); refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Ürün güncellenemedi."); }
    finally { setBusy(false); }
  }
  const summary = product.variants.reduce((acc, item) => acc + item.stock, 0);
  return <article className={`min-w-0 rounded-xl border ${chosen ? "border-zinc-400 bg-zinc-900/80" : "border-zinc-800 bg-zinc-950/50"}`}>
    <div className="flex flex-wrap gap-2 px-3 pt-3 text-[10px] sm:px-4">
      {Array.from(new Set(product.variants.map(v=>v.status))).map(status=><span key={status} className={`rounded border px-2 py-1 ${status==="live"?"border-emerald-900 text-emerald-300":status==="rejected"||status==="uncertain"?"border-rose-900 text-rose-300":"border-zinc-800 text-zinc-400"}`}>{statusText[status] || status}</span>)}
      {!!product.errors.length && <span className="rounded border border-amber-900 px-2 py-1 text-amber-300">{product.errors.length} Eksik Bilgi</span>}
      <span className="py-1 text-zinc-500">HANK {money(product.basePrice)} · Trendyol {product.channelPrice?money(product.channelPrice):"Hesaplanamadı"} · {product.ruleName}</span>
      {product.syncError && <span className="w-full break-words rounded border border-amber-900 px-2 py-1 text-amber-200">Eşitleme Bekliyor: {product.syncError}</span>}
    </div>
    <div className="flex min-w-0 flex-col gap-3 p-3 sm:flex-row sm:items-center sm:p-4">
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3"><input aria-label={`${product.name} Ürününü Seç`} type="checkbox" checked={chosen} onChange={onToggle} className="mt-1 size-4 shrink-0 accent-white" /><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><strong className="break-words text-sm font-semibold text-zinc-100">{product.name}</strong>{product.disconnected && <span className="rounded border border-amber-900 px-2 py-0.5 text-[10px] text-amber-200">Bağlantı Kesik</span>}</span><span className="mt-1 block break-all font-mono text-[10px] text-zinc-500">{product.sku || product.id} · {product.variants.length} Varyant · Toplam Stok {summary}</span></span></label>
      <div className="flex flex-wrap items-center gap-2 sm:justify-end"><span className="mr-auto text-xs text-zinc-300 sm:mr-2">{money(product.channelPrice || product.basePrice)}</span><Button onClick={() => setExpanded(!expanded)}>{expanded ? "Detayı Kapat" : "Detay"}</Button><Select aria-label={`${product.name} İçin Gönderim Türü`} value={singleAction} onChange={(e) => setSingleAction(e.target.value as TyAction)} className="w-auto min-w-[140px]"><option value="create">Oluştur</option><option value="content">İçeriği Güncelle</option><option value="stock">Stoğu Güncelle</option><option value="price">Fiyatı Güncelle</option><option value="withdraw">Satıştan Kaldır</option></Select><Button onClick={() => onAction(singleAction, [product.id])} variant={singleAction === "withdraw" ? "danger" : "primary"}><Send size={13} />Önizle</Button></div>
    </div>
    {expanded && <div className="space-y-3 border-t border-zinc-800 p-3 sm:p-4">
      {message && <Notice tone={message.includes("güncellenemedi") ? "error" : "success"}>{message}</Notice>}
      {product.errors.length > 0 && <Notice tone="error">{product.errors.map((error) => <span key={error} className="block">{error}</span>)}</Notice>}
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-zinc-400"><span>Kategori: {product.categoryId || "Seçilmedi"}</span><span>Fiyat Kuralı: {product.ruleName || "Yok"}</span><span>Model: {product.modelId || "-"}</span></div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1.5 text-xs font-medium text-zinc-300">Trendyol Başlığı<Input aria-label={`${product.name} Trendyol Başlığı`} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="grid min-w-0 gap-1.5 text-xs font-medium text-zinc-300">Yerel Kategori Seçimi<Select aria-label={`${product.name} Yerel Kategorisi`} value={localCategory} onChange={(e) => setLocalCategory(e.target.value)}><option value="">Kategori Eşleşmesi Kullan</option>{Array.from(new Set([...product.categoryIds, ...(product.categoryId ? [product.categoryId] : [])])).map((id) => <option key={id} value={id}>{categories.find((item) => item.id === id)?.name || id}</option>)}</Select></label>
        <label className="grid min-w-0 gap-1.5 text-xs font-medium text-zinc-300 sm:col-span-2">Trendyol Açıklaması<textarea aria-label={`${product.name} Trendyol Açıklaması`} value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className="w-full min-w-0 resize-y rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-400 focus:outline-none" /></label>
      </div>
      <div className="flex justify-end"><Button disabled={busy} onClick={() => void patch({ title: title || null, description: description || null, categoryId: localCategory || null })}>Ürün Bilgilerini Kaydet</Button></div>
      <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={() => void patch({ priceLocked: !product.priceLocked })}>{product.priceLocked ? "Fiyat Kilidini Aç" : "Fiyatı Kilitle"}</Button><Button disabled={busy} onClick={() => void patch({ stockLocked: !product.stockLocked })}>{product.stockLocked ? "Stok Kilidini Aç" : "Stoğu Kilitle"}</Button><Button disabled={busy} variant={product.disconnected ? "primary" : "secondary"} onClick={() => void patch({ disconnected: !product.disconnected })}>{product.disconnected ? "Yeniden Bağla" : "Kanaldan Ayır"}</Button></div>
      <p className="text-[11px] leading-5 text-zinc-600">Fiyat ve stok kilitleri birbirinden bağımsızdır. Kanaldan ayırma yalnızca HANK eşitlemesini kapatır, Trendyol'daki mevcut satış durumunu değiştirmez.</p>
      <div className="space-y-1">{product.variants.map((variant) => <div key={variant.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-lg bg-zinc-900/70 px-3 py-2 text-[11px] sm:grid-cols-[1fr_1fr_1fr_auto]"><span className="truncate text-zinc-200">{variant.size || "Beden Yok"} · {variant.color || "Renk Yok"}</span><code className="truncate font-mono text-zinc-400">{variant.barcode}</code><span className="text-zinc-400">{variant.stock} Adet</span><span className={variant.status === "rejected" ? "text-rose-300" : variant.status === "live" ? "text-emerald-300" : "text-zinc-400"}>{statusText[variant.status] || variant.status}</span>{variant.error && <span className="col-span-full break-words text-rose-300">{variant.error}</span>}</div>)}</div>
    </div>}
  </article>;
}

export function RemoteReview({ dashboard, refresh }: { dashboard: TyDashboard; refresh: () => void }) {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<RemotePage | null>(null);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function load(next = page) {
    setBusy(true);
    try { const query = new URLSearchParams({ page: String(next), search }); setResult(await tyRequest<RemotePage>(`/remote?${query}`)); setPage(next); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Uzak katalog okunamadı."); }
    finally { setBusy(false); }
  }
  async function linkVariant(barcode: string) {
    const variantId = picked[barcode];
    if (!variantId) { setMessage("Eşleştirme için yerel varyantı açıkça seçin."); return; }
    setBusy(true);
    try { await tyRequest(`/variants/${encodeURIComponent(variantId)}/link`, { method: "POST", body: jsonBody({ barcode, confirmed: true }) }); setMessage("Varyant eşleştirildi."); refresh(); await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Eşleştirme tamamlanamadı."); }
    finally { setBusy(false); }
  }
  return <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950/40 p-4 sm:p-5">
    <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-zinc-500">Uzak Katalog</p><h3 className="mt-1 text-base font-semibold text-white">Mevcut Trendyol Ürünlerini İncele</h3><p className="mt-1 text-xs leading-5 text-zinc-500">Katalog okuma uzaktaki ürünleri içe aktarmaz ve uzak stokları değiştirmez. Eşleştirme adlarını veya SKU değerlerini tahmin etmez.</p></div>
    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]"><Input aria-label="Uzak Katalogda Ara" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Başlık veya barkod ara" /><Button onClick={() => void load(0)} disabled={busy}><Search size={14} />Kataloğu Getir</Button><Button onClick={() => void tyRequest<{ count: number }>("/catalog", { method: "POST" }).then((v) => { setMessage(`${v.count} uzak katalog kaydı kontrol edildi.`); refresh(); }).catch((e) => setMessage(e.message))} disabled={busy}>Katalog Kontrolü</Button></div>
    {message && <Notice tone={message.includes("tamamlanamadı") || message.includes("okunamadı") ? "error" : "neutral"}>{message}</Notice>}
    {result && <>
      {result.items.length ? <div className="space-y-2">{result.items.map((item) => <article key={item.barcode} className="grid min-w-0 gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0"><strong className="break-words text-sm text-zinc-100">{item.title}</strong><p className="mt-1 break-all font-mono text-[10px] text-zinc-500">Barkod {item.barcode} · Stok Kodu {item.stockCode || "-"}</p><p className="mt-1 text-[11px] text-zinc-400">Durum {item.status} · Stok {item.quantity} · Fiyat {money(item.salePrice)}</p></div>
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row"><Select aria-label={`${item.barcode} Barkodu İçin Yerel Varyant`} value={picked[item.barcode] || ""} onChange={(e) => setPicked((v) => ({ ...v, [item.barcode]: e.target.value }))}><option value="">Yerel Varyant Seçin</option>{dashboard.products.flatMap((product) => product.variants.map((variant) => <option key={variant.id} value={variant.id}>{product.name} · {variant.size || "Beden Yok"} · {variant.color || "Renk Yok"} · {variant.sku || variant.barcode}</option>))}</Select><Button disabled={busy || !picked[item.barcode]} onClick={() => void linkVariant(item.barcode)}><ExternalLink size={13} />Barkodu Eşleştir</Button></div>
      </article>)}</div> : <Notice>Uzak katalogda bu aramayla eşleşen ürün yok veya katalog henüz yüklenmedi.</Notice>}
      <div className="flex items-center justify-between"><Button onClick={() => void load(Math.max(0, page - 1))} disabled={busy || page <= 0}><ChevronLeft size={14} />Önceki</Button><span className="text-xs text-zinc-500">Sayfa {page + 1} / {Math.max(1, result.totalPages)}</span><Button onClick={() => void load(page + 1)} disabled={busy || page + 1 >= result.totalPages}>Sonraki<ChevronRight size={14} /></Button></div>
    </>}
  </section>;
}
