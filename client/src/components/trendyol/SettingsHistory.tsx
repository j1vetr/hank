import { useEffect, useState } from "react";
import { Activity, CheckCircle2, Circle, RefreshCw, RotateCcw, ShieldCheck, Wifi } from "lucide-react";
import type { TyDashboard, TyPreview, TySettings } from "@shared/trendyol";
import { jsonBody, tyRequest, type ReferenceItem } from "./api";
import { Button, CheckField, Field, Input, Notice, Select } from "./TrendyolPrimitives";

const dateText = (value: string | null) => value ? new Date(value).toLocaleString("tr-TR") : "Henüz Yok";

export function SettingsSection({ dashboard, refresh }: { dashboard: TyDashboard; refresh: () => void }) {
  const [settings, setSettings] = useState<TySettings>(dashboard.settings);
  const [addresses, setAddresses] = useState<ReferenceItem[]>([]);
  const [brands, setBrands] = useState<ReferenceItem[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const ruleSignature = JSON.stringify(dashboard.rules);
  const [pricePreviewDone, setPricePreviewDone] = useState(() => {
    if (typeof window === "undefined") return false;
    try { return window.sessionStorage.getItem("hank-trendyol-price-preview") === ruleSignature && dashboard.rules.length > 0; }
    catch { return false; }
  });
  useEffect(() => {
    try { setPricePreviewDone(window.sessionStorage.getItem("hank-trendyol-price-preview") === ruleSignature && dashboard.rules.length > 0); }
    catch { setPricePreviewDone(false); }
  }, [dashboard.rules.length, ruleSignature]);
  useEffect(() => {
    if (!dirty) setSettings(dashboard.settings);
  }, [dashboard.settings, dirty]);
  useEffect(() => {
    void tyRequest<{ items: ReferenceItem[] }>("/reference?kind=addresses").then((result) => setAddresses(result.items)).catch(() => setAddresses([]));
    void tyRequest<{ items: ReferenceItem[] }>("/reference?kind=brands&search=HANK").then((result) => setBrands(result.items)).catch(() => setBrands([]));
  }, []);
  const ready = !!settings.connectionCheckedAt && !!settings.catalogCheckedAt && !!settings.baselineAt && settings.stockOwnershipConfirmed;
  const update = <K extends keyof TySettings>(key: K, value: TySettings[K]) => {
    setDirty(true);
    setSettings((old) => ({ ...old, [key]: value }));
  };
  async function save(fields: Partial<TySettings> = settings) {
    setBusy("save"); setMessage("");
    const form = fields as TySettings;
    const editable: Partial<TySettings> = {
      environment: form.environment, sellerId: form.sellerId, publicBaseUrl: form.publicBaseUrl,
      brandId: form.brandId, vatRate: form.vatRate, dimensionalWeight: form.dimensionalWeight,
      shipmentAddressId: form.shipmentAddressId, returningAddressId: form.returningAddressId,
      deliveryDuration: form.deliveryDuration,
      enabled: form.enabled, autoStock: form.autoStock, autoPrice: form.autoPrice,
      safetyStock: form.safetyStock, maxStock: form.maxStock, minPrice: form.minPrice,
      maxPrice: form.maxPrice, stockOwnershipConfirmed: form.stockOwnershipConfirmed,
    };
    try { const result = await tyRequest<TySettings>("/settings", { method: "PUT", body: jsonBody(editable) }); setSettings(result); setDirty(false); setMessage("Ayarlar kaydedildi."); refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Ayarlar kaydedilemedi."); }
    finally { setBusy(""); }
  }
  async function operation(name: string, path: string, body: unknown = {}) {
    setBusy(name); setMessage("");
    try { await tyRequest(path, { method: "POST", body: jsonBody(body) }); setMessage(name === "connection" ? "Bağlantı doğrulandı." : name === "catalog" ? "Uzak katalog kontrol edildi. Ürünler içe aktarılmadı." : name === "webhook" ? "Webhook sunucu tarafından kaydedildi." : "İşlem kuyruğa alındı."); refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "İşlem tamamlanamadı."); }
    finally { setBusy(""); }
  }
  async function baseline() {
    if (!window.confirm("Mevcut fiziksel stok yeni başlangıç noktası olarak kullanılacak. Eski ve açık siparişlerin incelendiğini onaylıyor musunuz?")) return;
    await operation("baseline", "/baseline", { confirmed: true, openOrdersReviewed: true });
  }
  async function previewPriceRule() {
    const rule = dashboard.rules[0];
    if (!rule) { setMessage("Önce Fiyat Kuralları bölümünde bir kural oluşturun."); return; }
    setBusy("price-preview"); setMessage("");
    try {
      const result = await tyRequest<TyPreview>("/rules/preview", { method: "POST", body: jsonBody({ rule }) });
      const hasErrors = result.errors.length > 0 || result.items.some((item) => item.errors.length > 0);
      if (hasErrors || result.items.length === 0) {
        setMessage(hasErrors ? "Fiyat önizlemesi hatalı. Devam etmeden önce ürün ve kural hatalarını çözün." : "Önizleme için etkilenen ürün bulunamadı.");
        setPricePreviewDone(false);
        try { window.sessionStorage.removeItem("hank-trendyol-price-preview"); } catch { /* No storage is required for the preview operation. */ }
        return;
      }
      try { window.sessionStorage.setItem("hank-trendyol-price-preview", ruleSignature); } catch { /* Preview remains confirmed for this view only. */ }
      setPricePreviewDone(true);
      setMessage("Fiyat önizlemesi başarılı. Bu işlem web sitesi fiyatını değiştirmedi.");
    } catch (error) {
      setPricePreviewDone(false);
      try { window.sessionStorage.removeItem("hank-trendyol-price-preview"); } catch { /* No storage is required for the preview operation. */ }
      setMessage(error instanceof Error ? error.message : "Fiyat önizlemesi alınamadı.");
    }
    finally { setBusy(""); }
  }
  return <div className="space-y-4">
    <section className="rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-zinc-500">HANK Kanal Bağlantısı</p><h3 className="mt-1 text-base font-semibold text-white">Yayına Geçmeden Önce Kurulumu Tamamlayın</h3><p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-500">Kimlik bilgileri yalnızca sunucu ortam değişkenlerinden okunur. Bu ekranda gizli anahtar girişi yoktur.</p></div><span className={`inline-flex shrink-0 items-center gap-2 self-start rounded-full border px-3 py-1.5 text-[10px] font-bold tracking-wider ${settings.environment === "production" ? "border-rose-900 bg-rose-950/30 text-rose-200" : "border-amber-900 bg-amber-950/25 text-amber-100"}`}><span className="size-1.5 rounded-full bg-current" />{settings.environment === "production" ? "CANLI ORTAM" : "TEST ORTAMI"}</span></div>
      {message && <div className="mt-4"><Notice tone={message.includes("kaydedilemedi") || message.includes("tamamlanamadı") ? "error" : "neutral"}>{message}</Notice></div>}
      {!settings.credentialsPresent && <div className="mt-4"><Notice tone="error">Trendyol kimlik bilgileri eksik. Bağlantı kurulamaz. Sunucu ortamında TRENDYOL_API_KEY ve TRENDYOL_API_SECRET tanımlanmalıdır. Düz metin anahtar girmeyin.</Notice></div>}
      {!settings.webhookKeyPresent && <div className="mt-3"><Notice tone="warning">TRENDYOL_WEBHOOK_KEY sunucu ortamında tanımlı değil. Anahtar hiçbir zaman bu ekranda gösterilmez.</Notice></div>}
      <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <Step label="Bağlantı" done={!!settings.connectionCheckedAt} detail={dateText(settings.connectionCheckedAt)} />
        <Step label="Uzak Katalog" done={!!settings.catalogCheckedAt} detail={dateText(settings.catalogCheckedAt)} />
        <Step label="Eşleştirme" done={dashboard.mappings.length > 0} detail={`${dashboard.mappings.length} kategori`} />
        <Step label="Fiyat Önizlemesi" done={pricePreviewDone} detail={pricePreviewDone ? "Kural önizlendi" : `${dashboard.rules.length} kural, önizleme gerekli`} />
        <Step label="Stok Başlangıcı" done={!!settings.baselineAt} detail={dateText(settings.baselineAt)} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2"><Button onClick={() => void previewPriceRule()} disabled={busy !== "" || dashboard.rules.length === 0}><Activity size={14} />Fiyat Önizlemesi Al</Button><span className="text-[11px] text-zinc-500">Önizleme sunucuda doğrulanır, fiyat yazımı yapmaz.</span></div>
      {settings.lastError && <div className="mt-4"><Notice tone="error">Son Sunucu Hatası: {settings.lastError}</Notice></div>}
      <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Button onClick={() => void operation("connection", "/connection")} disabled={busy !== "" || !settings.credentialsPresent}><Wifi size={14} />Bağlantıyı Doğrula</Button>
        <Button onClick={() => void operation("catalog", "/catalog")} disabled={busy !== "" || !settings.credentialsPresent || !settings.connectionCheckedAt}>Uzak Kataloğu Kontrol Et</Button>
        <Button onClick={() => void operation("webhook", "/webhook")} disabled={busy !== "" || !settings.webhookKeyPresent}>Sunucu Webhook Kaydı</Button>
        <Button onClick={() => void operation("sync", "/sync")} disabled={busy !== "" || !ready || !settings.enabled}><RefreshCw size={14} />Mutabakatı Başlat</Button>
      </div>
      {!settings.credentialsPresent && <p className="mt-3 text-[11px] text-rose-300">Eksik kimlik bilgileri nedeniyle Trendyol bağlantı işlemleri engellendi.</p>}
    </section>
    <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4 sm:p-5">
      <div><h3 className="text-sm font-semibold text-white">Entegrasyon Ayarları</h3><p className="mt-1 text-xs leading-5 text-zinc-500">Ortam ve satıcı değişimini yalnızca entegrasyon kapalıyken yapın. Kaydetme önceki ortam bağlantısını temizleyebilir.</p></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Ortam"><Select value={settings.environment} disabled={settings.enabled} onChange={(e) => update("environment", e.target.value as TySettings["environment"])}><option value="stage">Test</option><option value="production">Canlı</option></Select></Field>
        <Field label="Satıcı Kimliği"><Input value={settings.sellerId} disabled={settings.enabled} onChange={(e) => update("sellerId", e.target.value)} /></Field>
        <Field label="Trendyol Markası"><Select value={settings.brandId ?? ""} onChange={(e) => update("brandId", e.target.value ? Number(e.target.value) : null)}><option value="">HANK Markası Seçin</option>{brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select><span className="text-[11px] text-zinc-600">Sunucudaki marka referansından yüklenir.</span></Field>
        <Field label="Genel Web Adresi" hint="Sunucu webhook kaydı için geçerli, herkese açık HTTPS adresi gerekir."><Input type="url" value={settings.publicBaseUrl} placeholder="https://magaza.example" onChange={(e) => update("publicBaseUrl", e.target.value)} /></Field>
        <Field label="KDV Oranı"><Input type="number" step="0.01" value={settings.vatRate ?? ""} onChange={(e) => update("vatRate", e.target.value ? Number(e.target.value) : null)} /></Field>
        <Field label="Desi"><Input type="number" min="0" step="0.1" value={settings.dimensionalWeight} onChange={(e) => update("dimensionalWeight", Number(e.target.value))} /></Field>
        <Field label="Kargoya Verme Süresi"><Select value={settings.deliveryDuration ?? ""} onChange={(e) => update("deliveryDuration", e.target.value === "" ? null : Number(e.target.value) as 0 | 1)}><option value="">Değiştirme</option><option value="0">Bugün Kargoda</option><option value="1">En Geç Yarın Kargoda</option></Select></Field>
        <Field label="Kargo Adresi"><Select value={settings.shipmentAddressId ?? ""} onChange={(e) => update("shipmentAddressId", e.target.value ? Number(e.target.value) : null)}><option value="">Adres Seçin</option>{addresses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></Field>
        <Field label="İade Adresi"><Select value={settings.returningAddressId ?? ""} onChange={(e) => update("returningAddressId", e.target.value ? Number(e.target.value) : null)}><option value="">Adres Seçin</option>{addresses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></Field>
        <Field label="Güvenlik Stoğu"><Input type="number" min="0" value={settings.safetyStock} onChange={(e) => update("safetyStock", Number(e.target.value))} /></Field>
        <Field label="En Fazla Stok"><Input type="number" min="0" value={settings.maxStock} onChange={(e) => update("maxStock", Number(e.target.value))} /></Field>
        <Field label="En Düşük Kanal Fiyatı"><Input inputMode="decimal" value={settings.minPrice} onChange={(e) => update("minPrice", e.target.value)} /></Field>
        <Field label="En Yüksek Kanal Fiyatı"><Input inputMode="decimal" value={settings.maxPrice} onChange={(e) => update("maxPrice", e.target.value)} /></Field>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <CheckField label="Stok Sahipliği Onayı" checked={settings.stockOwnershipConfirmed} onChange={(value) => update("stockOwnershipConfirmed", value)} description="HANK fiziksel stok miktarının yetkili kaynağıdır." />
        <CheckField label="Trendyol Entegrasyonu Açık" checked={settings.enabled} onChange={(value) => update("enabled", value)} disabled={settings.enabled ? false : !ready} description={!ready ? "Bağlantı, katalog, stok başlangıcı ve sahiplik onayından sonra kullanılabilir." : "Kapalı tutmak uzak satışları durdurmaz. Otomatik işlemler yalnızca bu entegrasyonu kontrol eder."} />
        <CheckField label="Otomatik Stok" checked={settings.autoStock} onChange={(value) => update("autoStock", value)} description="Stok değişikliklerini güvenlik stoğu ve üst sınırla aktar." />
        <CheckField label="Otomatik Fiyat" checked={settings.autoPrice} onChange={(value) => update("autoPrice", value)} description="Etkin fiyat kuralını kanalda uygula." />
      </div>
      {settings.enabled && !ready && <Notice tone="error">Kurulum doğrulamaları tamamlanmadan entegrasyon açılamaz. Mevcut durum değişmeden kalır.</Notice>}
      <div className="flex flex-col gap-2 border-t border-zinc-800 pt-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-[11px] leading-5 text-zinc-600">Son sipariş eşitleme: {dateText(settings.lastOrderSyncAt)}. Uzaktaki satışlar stok kaynağı değildir.</p><Button variant="primary" onClick={() => {
        if ((settings.environment !== dashboard.settings.environment || settings.sellerId !== dashboard.settings.sellerId) && dashboard.settings.enabled && !window.confirm("Ortam ve satıcı kimliği yalnızca entegrasyon kapalıyken değiştirilebilir. Devam edilsin mi?")) return;
        if (settings.enabled && !ready) { setMessage("Bağlantı, katalog, stok başlangıcı ve stok sahipliği doğrulanmadan etkinleştirilemez."); return; }
        void save();
      }} disabled={busy !== ""}><CheckCircle2 size={14} />Ayarları Kaydet</Button></div>
    </section>
    <section className="rounded-2xl border border-amber-900/50 bg-amber-950/10 p-4 sm:p-5"><div className="flex items-start gap-3"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-amber-200" /><div className="min-w-0"><h3 className="text-sm font-semibold text-amber-100">Güvenli Stok Başlangıcı</h3><p className="mt-1 text-xs leading-5 text-amber-100/70">Başlangıç, satılabilir fiziksel stoğu şimdi temel alır. Eski satışları geriye dönük düşürmez. Açık siparişlere ayrılan ürünleri satılabilir adetten çıkarın. Başka bir entegratör aynı stoğa yazmamalı. Önce stok sahipliği onay kutusunu kaydedin.</p><p className="mt-2 text-[11px] text-amber-100/60">Son başlangıç: {dateText(settings.baselineAt)}</p><Button className="mt-3" onClick={() => void baseline()} disabled={busy !== "" || dirty || !settings.credentialsPresent || !settings.connectionCheckedAt || !settings.catalogCheckedAt || !settings.stockOwnershipConfirmed}><Activity size={14} />Fiziksel Stok Başlangıcı Yap</Button></div></div></section>
    <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4 sm:p-5">
      <h3 className="text-sm font-semibold text-white">Kontrollü Canlı Deneme</h3>
      <p className="text-xs leading-5 text-zinc-400">İlk canlı aktarım en fazla 3 ürünle sınırlandırılır. Onaylanan ürünlerin gerçek fiyatı, stoğu, modeli ve görselleri mağazadan doğrulanmadan tüm katalog için otomasyon açılmaz. Test ortamını ayrı bir test veritabanında kullanın. Bağlı kayıt oluştuktan sonra aynı veritabanında mağaza veya ortam değiştirilemez.</p>
      <p className="text-xs text-zinc-500">{settings.pilotVerifiedAt ? `Doğrulandı: ${dateText(settings.pilotVerifiedAt)}` : "Canlı deneme henüz doğrulanmadı."}</p>
      <Button disabled={busy!=="" || !settings.enabled || !settings.pilotProductIds.length || !!settings.pilotVerifiedAt} onClick={()=>{if(window.confirm("Deneme ürünlerinin Trendyol mağazasında fiyat, stok, görsel ve beden gruplarını kontrol ettiniz mi?")) void operation("pilot","/pilot/verify",{confirmed:true});}}>Deneme Ürünlerini Doğrula</Button>
      <p className="text-[11px] leading-5 text-zinc-500">Görseller herkese açık HTTPS adresinde olmalı. En fazla 8 görsel kullanılabilir. Trendyol 1200 × 1800 piksel önerir. Kaynak görseller değiştirilmez.</p>
    </section>
  </div>;
}

function Step({ label, done, detail }: { label: string; done: boolean; detail: string }) {
  return <div className={`min-w-0 rounded-xl border p-3 ${done ? "border-emerald-900/70 bg-emerald-950/20" : "border-zinc-800 bg-zinc-950/70"}`}><div className="flex items-center gap-2">{done ? <CheckCircle2 size={14} className="shrink-0 text-emerald-300" /> : <Circle size={14} className="shrink-0 text-zinc-600" />}<span className={`text-xs font-semibold ${done ? "text-emerald-100" : "text-zinc-300"}`}>{label}</span></div><p className="mt-2 truncate text-[10px] text-zinc-500">{detail}</p></div>;
}

const jobStatus: Record<string, string> = {
  running: "İşleniyor", polling: "Sonuç Bekliyor", succeeded: "Tamamlandı", superseded: "Güncel Bilgi Bekliyor", blocked: "İnceleme Gerekli",
  queued: "Sırada", processing: "İşleniyor", pending: "Bekliyor", success: "Tamamlandı",
  completed: "Tamamlandı", failed: "Başarısız", rejected: "Reddedildi", uncertain: "Sonucu Kontrol Et",
};

export function HistorySection({ dashboard, refresh }: { dashboard: TyDashboard; refresh: () => void }) {
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");
  const retry = async (id: string) => {
    setBusyId(id); setMessage("");
    try { await tyRequest(`/jobs/${encodeURIComponent(id)}/retry`, { method: "POST" }); setMessage("İş yeniden kuyruğa alındı."); refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "İş yeniden denenemedi."); }
    finally { setBusyId(""); }
  };
  return <section className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-zinc-500">Aktarım Günlüğü</p><h3 className="mt-1 text-base font-semibold text-white">İşlem Geçmişi</h3><p className="mt-1 text-xs leading-5 text-zinc-500">Başarısız işlerde hata ve deneme sayısını inceleyin. Belirsiz sonuçta körlemesine göndermek yerine Trendyol durumunu kontrol edin.</p></div><Button onClick={refresh}><RefreshCw size={14} />Yenile</Button></div>
    {message && <Notice>{message}</Notice>}
    {dashboard.jobs.length ? <div className="space-y-2">{dashboard.jobs.map((job) => {
      const uncertain = job.status === "uncertain" || job.status === "unknown";
      const canRetry = !uncertain && ["failed", "rejected"].includes(job.status);
      return <article key={job.id} className="min-w-0 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 sm:p-4"><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><strong className="text-sm text-zinc-100">{job.action}</strong><span className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${uncertain ? "border-amber-900 text-amber-200" : job.status === "failed" || job.status === "rejected" ? "border-rose-900 text-rose-200" : job.status === "completed" || job.status === "success" ? "border-emerald-900 text-emerald-200" : "border-zinc-700 text-zinc-300"}`}>{uncertain ? "Sonucu Kontrol Et" : jobStatus[job.status] || job.status}</span></div><p className="mt-1 break-all font-mono text-[10px] text-zinc-500">İş {job.id}{job.batchId ? ` · Grup ${job.batchId}` : ""}{job.productId ? ` · Ürün ${job.productId}` : ""}</p><p className="mt-1 text-[11px] text-zinc-500">{new Date(job.createdAt).toLocaleString("tr-TR")} · {job.attempts} deneme</p>{job.error && <p className="mt-2 break-words text-xs leading-5 text-rose-200">{job.error}</p>}</div>{uncertain ? <Notice tone="warning">Sonuç belirsiz. Önce Trendyol durumunu inceleyin.</Notice> : canRetry && <Button onClick={() => void retry(job.id)} disabled={!!busyId}><RotateCcw size={14} />{busyId === job.id ? "Yeniden Kuyrukta" : "Yeniden Dene"}</Button>}</div></article>;
    })}</div> : <div className="rounded-2xl border border-dashed border-zinc-700 bg-zinc-950/40 px-5 py-12 text-center"><p className="text-sm font-semibold text-zinc-200">Henüz Aktarım Kaydı Yok</p><p className="mt-2 text-xs text-zinc-500">Önizleme onaylandığında işler burada görünür.</p></div>}
  </section>;
}
