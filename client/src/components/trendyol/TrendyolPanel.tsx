import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, CircleDollarSign, Clock3, PackageCheck, RefreshCw, Settings2, Unplug } from "lucide-react";
import type { TyDashboard } from "@shared/trendyol";
import { tyRequest } from "./api";
import ProductsSection, { RemoteReview } from "./ProductsSection";
import { MappingsSection, RulesSection } from "./MappingRulesSections";
import { HistorySection, SettingsSection } from "./SettingsHistory";
import { Button, ErrorRetry, LoadingRows, Notice } from "./TrendyolPrimitives";

type Section = "products" | "mappings" | "rules" | "history" | "settings";
const tabs: Array<{ id: Section; title: string; icon: typeof PackageCheck; caption: string }> = [
  { id: "products", title: "Ürünler", icon: PackageCheck, caption: "Yayın ve stok" },
  { id: "mappings", title: "Eşleştirmeler", icon: Unplug, caption: "Yerel katalog" },
  { id: "rules", title: "Fiyat Kuralları", icon: CircleDollarSign, caption: "Kanal fiyatı" },
  { id: "history", title: "İşlem Geçmişi", icon: Clock3, caption: "Kuyruk ve sonuçlar" },
  { id: "settings", title: "Ayarlar", icon: Settings2, caption: "Bağlantı ve stok" },
];
export default function TrendyolPanel() {
  const [active, setActive] = useState<Section>("products");
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery<TyDashboard>({
    queryKey: ["admin-trendyol"],
    queryFn: () => tyRequest<TyDashboard>("/"),
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });
  const refresh = () => { void refetch(); };
  return <main className="min-w-0 space-y-5 text-zinc-100" style={{ fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif" }}>
    <header className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-[radial-gradient(ellipse_at_top_right,rgba(255,255,255,.09),transparent_46%),linear-gradient(130deg,#171717,#090909_65%)] p-4 sm:p-6">
      <div className="absolute right-4 top-4 hidden select-none font-black italic tracking-[-.09em] text-white/[.035] sm:block sm:text-7xl" aria-hidden="true">HANK</div>
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0"><div className="mb-3 flex items-center gap-2"><img src="/uploads/branding/hank-logo.svg" alt="HANK" className="size-7 object-contain invert" /><span className="text-[10px] font-bold uppercase tracking-[.2em] text-zinc-500">Kanal Yönetimi / Trendyol</span></div><h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">Ürün Yayın Merkezi</h1><p className="mt-2 max-w-2xl text-xs leading-5 text-zinc-400 sm:text-sm">HANK ürün kataloğunu açık kontrollerle eşleştirin. Her gönderim önce doğrulanır, sonra sizin onayınızla kuyruğa girer.</p></div>
        <div className="flex shrink-0 flex-wrap items-center gap-2"><EnvironmentBadge environment={data?.settings.environment} /><Button onClick={refresh} disabled={isFetching}><RefreshCw size={14} className={isFetching ? "animate-spin" : ""} />Yenile</Button></div>
      </div>
    </header>
    {isLoading ? <LoadingRows count={4} /> : isError || !data ? <ErrorRetry message={error instanceof Error ? error.message : "Trendyol yönetim verisi alınamadı."} onRetry={() => void refetch()} busy={isFetching} /> : <>
      <div className="grid gap-2 sm:grid-cols-3">
        <Metric label="HANK Ürünü" value={String(data.products.length)} note="Yerel ürün kataloğu" />
        <Metric label="Varyantlar" value={String(data.products.reduce((count, product) => count + product.variants.length, 0))} note="HANK katalog varyantları" />
        <Metric label="Entegrasyon" value={data.settings.enabled ? "Etkin" : "Taslak"} note={data.settings.connectionCheckedAt ? "Bağlantı doğrulandı" : "Kurulum adımları bekliyor"} />
      </div>
      {data.settings.lastError && <Notice tone="error">Son işlem hatası: {data.settings.lastError}</Notice>}
      <nav aria-label="Trendyol Yönetim Bölümleri" className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-2">
        <div className="flex gap-1 overflow-x-auto pb-1" role="tablist" aria-label="Trendyol Bölümleri">
          {tabs.map(({ id, title, icon: Icon, caption }) => <button key={id} type="button" role="tab" aria-selected={active === id} aria-controls={`trendyol-panel-${id}`} id={`trendyol-tab-${id}`} onClick={() => setActive(id)} className={`flex min-h-12 shrink-0 items-center gap-2.5 rounded-xl px-3 text-left transition sm:min-h-[58px] sm:px-4 ${active === id ? "bg-white text-zinc-950" : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"}`}><Icon size={16} /><span><span className="block whitespace-nowrap text-xs font-bold">{title}</span><span className={`mt-0.5 hidden text-[10px] sm:block ${active === id ? "text-zinc-600" : "text-zinc-600"}`}>{caption}</span></span></button>)}
        </div>
      </nav>
      <section role="tabpanel" id={`trendyol-panel-${active}`} aria-labelledby={`trendyol-tab-${active}`} className="min-w-0 outline-none">
        {active === "products" && <ProductsSection dashboard={data} refresh={refresh} />}
        {active === "mappings" && <div className="space-y-4"><MappingsSection dashboard={data} refresh={refresh} /><RemoteReview dashboard={data} refresh={refresh} /></div>}
        {active === "rules" && <RulesSection dashboard={data} refresh={refresh} />}
        {active === "history" && <HistorySection dashboard={data} refresh={refresh} />}
        {active === "settings" && <SettingsSection dashboard={data} refresh={refresh} />}
      </section>
    </>}
    <footer className="flex flex-col gap-1 border-t border-zinc-900 pt-4 text-[10px] leading-5 text-zinc-600 sm:flex-row sm:justify-between"><span>Stok ve fiyat otomasyonu HANK tarafından kontrol edilir.</span><span className="inline-flex items-center gap-1"><Activity size={11} />Son yenileme canlı sunucu verisinden</span></footer>
  </main>;
}

function EnvironmentBadge({ environment }: { environment?: "stage" | "production" }) {
  return <span className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-[10px] font-bold tracking-[.14em] ${environment === "production" ? "border-rose-900 bg-rose-950/30 text-rose-200" : "border-amber-900 bg-amber-950/20 text-amber-100"}`}><span className="size-1.5 rounded-full bg-current" />{environment === "production" ? "CANLI" : "TEST"}</span>;
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return <article className="min-w-0 rounded-xl border border-zinc-800 bg-zinc-950/55 px-4 py-3"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-zinc-500">{label}</p><p className="mt-1 truncate text-xl font-semibold tracking-tight text-zinc-100">{value}</p><p className="mt-1 truncate text-[10px] text-zinc-600">{note}</p></article>;
}
