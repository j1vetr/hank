import { useEffect, useMemo, useState } from "react";
import { Activity, Check, CheckCircle2, Circle, RefreshCw, ShieldCheck, Wifi } from "lucide-react";
import type { TyDashboard, TyPreview, TySettings } from "@shared/trendyol";
import { jsonBody, tyRequest, type ReferenceItem } from "./api";
import { Button, CheckField, ErrorRetry, Field, Input, Notice, Select } from "./TrendyolPrimitives";

type SetupSettings = TySettings & {
  credentialsSource?: "panel" | "environment" | "none";
  credentialStorageReady?: boolean;
  credentialsError?: string | null;
  webhookRegisteredAt?: string | null;
};

type ConnectionResult = {
  success: boolean;
  checkedAt: string;
  addresses: ReferenceItem[];
};

const dateText = (value: string | null | undefined) => value ? new Date(value).toLocaleString("tr-TR") : "Henüz yapılmadı";
const identitySame = (a: SetupSettings, b: SetupSettings) => a.sellerId === b.sellerId && a.environment === b.environment;
const productSettingKeys: Array<keyof TySettings> = [
  "publicBaseUrl", "brandId", "vatRate", "dimensionalWeight", "deliveryDuration",
  "shipmentAddressId", "returningAddressId", "enabled", "autoStock", "autoPrice",
  "safetyStock", "maxStock", "minPrice", "maxPrice", "stockOwnershipConfirmed",
];
const hasProductDraft = (current: SetupSettings, saved: SetupSettings) => productSettingKeys.some((key) => JSON.stringify(current[key]) !== JSON.stringify(saved[key]));

export function TrendyolSetup({ dashboard, refresh }: { dashboard: TyDashboard; refresh: () => void }) {
  const initialSettings = dashboard.settings as SetupSettings;
  const [settings, setSettings] = useState<SetupSettings>(initialSettings);
  const [dirty, setDirty] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [addresses, setAddresses] = useState<ReferenceItem[]>([]);
  const [brands, setBrands] = useState<ReferenceItem[]>([]);
  const [referencesLoading, setReferencesLoading] = useState(false);
  const [referencesError, setReferencesError] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error" | "neutral">("neutral");
  const ruleSignature = JSON.stringify(dashboard.rules);
  const [pricePreviewDone, setPricePreviewDone] = useState(() => {
    try { return window.sessionStorage.getItem("hank-trendyol-price-preview") === ruleSignature && dashboard.rules.length > 0; }
    catch { return false; }
  });

  useEffect(() => {
    if (!dirty) setSettings(dashboard.settings as SetupSettings);
  }, [dashboard.settings, dirty]);

  useEffect(() => {
    try { setPricePreviewDone(window.sessionStorage.getItem("hank-trendyol-price-preview") === ruleSignature && dashboard.rules.length > 0); }
    catch { setPricePreviewDone(false); }
  }, [dashboard.rules.length, ruleSignature]);

  const identityChanged = !identitySame(settings, initialSettings);
  const hasCredentialInput = apiKey.length > 0 || apiSecret.length > 0;
  const credentialsValid = settings.credentialsPresent || (!!apiKey && !!apiSecret);
  const connectionVerified = !!settings.connectionCheckedAt;
  const addressesReady = !!settings.shipmentAddressId && !!settings.returningAddressId && !!settings.brandId;
  const ready = connectionVerified && !!settings.catalogCheckedAt && !!settings.baselineAt && settings.stockOwnershipConfirmed;
  const canOperate = !dirty && !identityChanged && !hasCredentialInput && !busy;

  async function loadReferences(force = false) {
    setReferencesLoading(true);
    setReferencesError("");
    try {
      const suffix = force ? "&force=true" : "";
      const [addressResult, brandResult] = await Promise.all([
        tyRequest<{ items: ReferenceItem[] }>(`/reference?kind=addresses${suffix}`),
        tyRequest<{ items: ReferenceItem[] }>(`/reference?kind=brands&search=HANK${suffix}`),
      ]);
      setAddresses(addressResult.items);
      setBrands(brandResult.items);
    } catch (error) {
      setReferencesError(error instanceof Error ? error.message : "Adres ve marka listesi yüklenemedi.");
    } finally {
      setReferencesLoading(false);
    }
  }

  useEffect(() => {
    if (initialSettings.connectionCheckedAt && initialSettings.credentialsPresent) void loadReferences();
  }, []);

  const update = <K extends keyof TySettings>(key: K, value: TySettings[K]) => {
    setDirty(true);
    setSettings((old) => ({ ...old, [key]: value }));
  };

  function announce(text: string, tone: "success" | "error" | "neutral") {
    setMessage(text);
    setMessageTone(tone);
  }

  async function pauseIntegration() {
    if (!window.confirm("HANK üzerinden otomatik aktarım duraklatılacak. Bu işlem Trendyol'daki satışları kapatmaz. Devam edilsin mi?")) return;
    setBusy("pause");
    try {
      const result = await tyRequest<TySettings>("/settings", { method: "PUT", body: jsonBody({ enabled: false, autoStock: false, autoPrice: false }) });
      setSettings(result);
      setDirty(false);
      announce("Otomatik aktarım duraklatıldı. Trendyol'daki satışlar kapatılmadı.", "success");
      refresh();
    } catch (error) {
      announce(error instanceof Error ? error.message : "Aktarım duraklatılamadı.", "error");
    } finally {
      setBusy("");
    }
  }

  async function saveCredentials() {
    if (!/^\d+$/.test(settings.sellerId.trim())) {
      announce("Satıcı kimliği yalnızca rakamlardan oluşmalı.", "error");
      return;
    }
    if (!!apiKey !== !!apiSecret) {
      announce("API anahtarı ve gizli anahtar birlikte girilmeli.", "error");
      return;
    }
    if (!apiKey && !settings.credentialsPresent) {
      announce("Devam etmek için Trendyol API bilgilerini girin.", "error");
      return;
    }
    if (settings.credentialStorageReady === false) {
      announce("Sunucuda güvenli kimlik bilgisi saklama hazır değil.", "error");
      return;
    }
    if (settings.enabled && hasCredentialInput && !window.confirm("API bilgileri değişince bağlantı onayı temizlenecek ve otomatik aktarım duraklatılacak. Devam edilsin mi?")) return;
    setBusy("credentials");
    setMessage("");
    try {
      const body: { sellerId: string; environment: SetupSettings["environment"]; apiKey?: string; apiSecret?: string } = {
        sellerId: settings.sellerId.trim(),
        environment: settings.environment,
      };
      if (apiKey && apiSecret) {
        body.apiKey = apiKey;
        body.apiSecret = apiSecret;
      }
      const result = await tyRequest<TySettings>("/credentials", { method: "PUT", body: jsonBody(body) });
      const otherChanges = hasProductDraft(settings, initialSettings);
      const returned = result as SetupSettings;
      setSettings({
        ...settings,
        ...returned,
        publicBaseUrl: settings.publicBaseUrl,
        brandId: settings.brandId,
        vatRate: settings.vatRate,
        dimensionalWeight: settings.dimensionalWeight,
        deliveryDuration: settings.deliveryDuration,
        shipmentAddressId: settings.shipmentAddressId,
        returningAddressId: settings.returningAddressId,
        enabled: returned.enabled,
        autoStock: returned.autoStock,
        autoPrice: returned.autoPrice,
        safetyStock: settings.safetyStock,
        maxStock: settings.maxStock,
        minPrice: settings.minPrice,
        maxPrice: settings.maxPrice,
        stockOwnershipConfirmed: settings.stockOwnershipConfirmed,
      });
      setDirty(otherChanges);
      setApiKey("");
      setApiSecret("");
      if (!returned.connectionCheckedAt) {
        setAddresses([]);
        setBrands([]);
        setReferencesError("");
      }
      announce(returned.connectionCheckedAt ? "Kayıtlı bilgiler korundu. Bağlantı kontrolüne devam edebilirsiniz." : "Bilgiler güvenli kaydedildi. Şimdi 2. adımda bağlantıyı doğrulayın.", "success");
      refresh();
    } catch (error) {
      announce(error instanceof Error ? error.message : "Bilgiler kaydedilemedi.", "error");
    } finally {
      setBusy("");
    }
  }

  async function verifyConnection() {
    if (identityChanged || hasCredentialInput) {
      announce("Önce adım 1 bilgilerindeki değişiklikleri kaydedin.", "error");
      return;
    }
    if (!credentialsValid) {
      announce("Önce API bilgilerini kaydedin.", "error");
      return;
    }
    setBusy("connection");
    setMessage("");
    let result: ConnectionResult;
    try {
      result = await tyRequest<ConnectionResult>("/connection", { method: "POST" });
      if (!result.success) throw new Error("Trendyol bağlantı kontrolü başarısız oldu.");
    } catch (error) {
      announce(error instanceof Error ? error.message : "Bağlantı doğrulanamadı.", "error");
      setSettings(old => ({ ...old, connectionCheckedAt: null }));
      setAddresses([]);
      setBrands([]);
      refresh();
      setBusy("");
      return;
    }
    setAddresses(result.addresses);
    setSettings((old) => ({ ...old, connectionCheckedAt: result.checkedAt }));
    announce("Bağlantı doğrulandı. Trendyol adres ve marka listeleri yenileniyor.", "success");
    setReferencesLoading(true);
    setReferencesError("");
    try {
      const [addressResult, brandResult] = await Promise.all([
        tyRequest<{ items: ReferenceItem[] }>("/reference?kind=addresses&force=true"),
        tyRequest<{ items: ReferenceItem[] }>("/reference?kind=brands&search=HANK&force=true"),
      ]);
      setAddresses(addressResult.items);
      setBrands(brandResult.items);
      setReferencesError("");
    } catch (error) {
      setReferencesError(error instanceof Error ? error.message : "Adres ve marka listesi yüklenemedi.");
    } finally {
      setReferencesLoading(false);
      refresh();
      setBusy("");
    }
  }

  async function saveSettings() {
    if (identityChanged || hasCredentialInput) {
      announce("Önce 1. adımdaki API bilgilerini kaydedin ve bağlantıyı doğrulayın.", "error");
      return;
    }
    if (!connectionVerified) {
      announce("Önce Trendyol bağlantısını doğrulayın.", "error");
      return;
    }
    if (!addressesReady) {
      announce("Kargo adresi, iade adresi ve HANK markası seçilmelidir.", "error");
      return;
    }
    setBusy("settings");
    setMessage("");
    const editable: Partial<TySettings> = {
      publicBaseUrl: settings.publicBaseUrl,
      brandId: settings.brandId,
      vatRate: settings.vatRate,
      dimensionalWeight: settings.dimensionalWeight,
      shipmentAddressId: settings.shipmentAddressId,
      returningAddressId: settings.returningAddressId,
      deliveryDuration: settings.deliveryDuration,
      enabled: settings.enabled,
      autoStock: settings.autoStock,
      autoPrice: settings.autoPrice,
      safetyStock: settings.safetyStock,
      maxStock: settings.maxStock,
      minPrice: settings.minPrice,
      maxPrice: settings.maxPrice,
      stockOwnershipConfirmed: settings.stockOwnershipConfirmed,
    };
    try {
      const result = await tyRequest<TySettings>("/settings", { method: "PUT", body: jsonBody(editable) });
      setSettings(result as SetupSettings);
      setDirty(false);
      announce(result.enabled ? "Ayarlar kaydedildi. Seçtiğiniz otomatik aktarım ayarları etkin." : "Ayarlar kaydedildi. Ürün gönderilmedi, otomatik aktarım kapalı.", "success");
      refresh();
    } catch (error) {
      announce(error instanceof Error ? error.message : "Ürün ayarları kaydedilemedi.", "error");
    } finally {
      setBusy("");
    }
  }

  async function operation(name: string, path: string, body?: unknown) {
    if (!canOperate) {
      announce("Önce ekrandaki değişiklikleri kaydedin. Kaydedilmemiş ayarlarla işlem başlatılamaz.", "error");
      return;
    }
    setBusy(name);
    setMessage("");
    try {
      await tyRequest(path, { method: "POST", ...(body === undefined ? {} : { body: jsonBody(body) }) });
      const success = name === "catalog"
        ? "Uzak katalog kontrol edildi. Ürünler içe aktarılmadı."
        : name === "webhook"
          ? "Webhook sunucu tarafından kaydedildi."
          : name === "sync"
            ? "Mutabakat başlatıldı."
            : name === "pilot"
              ? "Deneme ürünleri doğrulandı."
              : "İşlem tamamlandı.";
      announce(success, "success");
      refresh();
    } catch (error) {
      announce(error instanceof Error ? error.message : "İşlem tamamlanamadı.", "error");
    } finally {
      setBusy("");
    }
  }

  async function previewPriceRule() {
    if (!canOperate) {
      announce("Önce ekrandaki değişiklikleri kaydedin.", "error");
      return;
    }
    const rule = dashboard.rules[0];
    if (!rule) {
      announce("Önce Fiyat Kuralları bölümünde bir kural oluşturun.", "error");
      return;
    }
    setBusy("price-preview");
    setMessage("");
    try {
      const result = await tyRequest<TyPreview>("/rules/preview", { method: "POST", body: jsonBody({ rule }) });
      const hasErrors = result.errors.length > 0 || result.items.some((item) => item.errors.length > 0);
      if (hasErrors || result.items.length === 0) {
        setPricePreviewDone(false);
        try { window.sessionStorage.removeItem("hank-trendyol-price-preview"); } catch { /* Preview confirmation is optional. */ }
        announce(hasErrors ? "Fiyat önizlemesi hatalı. Ürün ve kural hatalarını çözün." : "Önizleme için etkilenen ürün bulunamadı.", "error");
        return;
      }
      try { window.sessionStorage.setItem("hank-trendyol-price-preview", ruleSignature); } catch { /* Confirmation lasts for this view. */ }
      setPricePreviewDone(true);
      announce("Fiyat önizlemesi başarılı. Mağaza fiyatı değiştirilmedi.", "success");
    } catch (error) {
      setPricePreviewDone(false);
      try { window.sessionStorage.removeItem("hank-trendyol-price-preview"); } catch { /* Preview confirmation is optional. */ }
      announce(error instanceof Error ? error.message : "Fiyat önizlemesi alınamadı.", "error");
    } finally {
      setBusy("");
    }
  }

  async function runBaseline() {
    if (!canOperate || !settings.connectionCheckedAt || !settings.catalogCheckedAt || !settings.stockOwnershipConfirmed) return;
    if (!window.confirm("Mevcut fiziksel stok yeni başlangıç noktası olacak. Eski ve açık siparişleri incelediniz mi?")) return;
    await operation("baseline", "/baseline", { confirmed: true, openOrdersReviewed: true });
  }

  async function completeSetup() {
    if (!canOperate || !connectionVerified || !addressesReady) {
      announce("Önce 1 ile 3. adımları tamamlayıp ekrandaki değişiklikleri kaydedin.", "error");
      return;
    }
    if (!window.confirm("Kurulum şu işlemleri sırayla yapacak: katalog kontrolü, stok sahipliği onayı, mevcut stoğu başlangıç noktası yapma, entegrasyonu açma ve sipariş takibini başlatma. Bu işlem ürün göndermez. Devam edilsin mi?")) return;
    setBusy("complete");
    setMessage("");
    let stage = "Katalog kontrolü";
    try {
      if (!settings.catalogCheckedAt) await tyRequest("/catalog", { method: "POST" });
      stage = "Stok sahipliği onayı";
      if (!settings.stockOwnershipConfirmed) await tyRequest("/settings", { method: "PUT", body: jsonBody({ stockOwnershipConfirmed: true }) });
      stage = "Stok başlangıcı";
      if (!settings.baselineAt) await tyRequest("/baseline", { method: "POST", body: jsonBody({ confirmed: true, openOrdersReviewed: true }) });
      stage = "Entegrasyonu açma";
      if (!settings.enabled) await tyRequest("/settings", { method: "PUT", body: jsonBody({ enabled: true }) });
      stage = "Sipariş takibi";
      await tyRequest("/sync", { method: "POST" });
      announce("Kurulum tamamlandı. Ürünler sekmesinden aktarıma başlayabilirsiniz.", "success");
    } catch (error) {
      announce(`${stage} adımında durdu: ${error instanceof Error ? error.message : "İşlem tamamlanamadı."}`, "error");
    } finally {
      setBusy("");
      refresh();
    }
  }

  const setupStep = useMemo(() => {
    if (!settings.credentialsPresent || !settings.sellerId) return 1;
    if (!connectionVerified) return 2;
    if (!addressesReady) return 3;
    return 4;
  }, [settings.credentialsPresent, settings.sellerId, connectionVerified, addressesReady]);

  return <div className="space-y-4">
    <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/50">
      <header className="border-b border-zinc-800 px-4 py-5 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-zinc-500">HANK · Trendyol bağlantısı</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-white sm:text-2xl">Önce bağlantı, sonra ürün ayarları</h2>
            <p className="mt-2 max-w-2xl text-xs leading-5 text-zinc-400">Bu kurulum ürün göndermez ve otomasyonu açmaz. Her adım kaydedilir ve ayrı doğrulanır.</p>
          </div>
          <span className={`inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] font-bold tracking-wider ${settings.environment === "production" ? "border-rose-900 bg-rose-950/30 text-rose-200" : "border-amber-900 bg-amber-950/25 text-amber-100"}`}><span className="size-1.5 rounded-full bg-current" />{settings.environment === "production" ? "CANLI ORTAM" : "TEST ORTAMI"}</span>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <ProgressStep number="01" label="API bilgileri" active={setupStep === 1} done={!!settings.credentialsPresent && !!settings.sellerId} />
          <ProgressStep number="02" label="Bağlantı kontrolü" active={setupStep === 2} done={connectionVerified} />
          <ProgressStep number="03" label="Adres ve marka" active={setupStep === 3} done={addressesReady} />
          <ProgressStep number="04" label="Aktarıma hazırlık" active={setupStep === 4} done={ready && pricePreviewDone && dashboard.mappings.length > 0} />
        </div>
      </header>

      {message && <div className="px-4 pt-4 sm:px-6"><Notice tone={messageTone}>{message}</Notice></div>}
      {settings.credentialsError && <div className="px-4 pt-4 sm:px-6"><Notice tone="error">{settings.credentialsError}</Notice></div>}
      {initialSettings.enabled && <div className="flex flex-col gap-3 px-4 pt-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-xs leading-5 text-zinc-400">Otomatik aktarım açık. Bağlantı sorunu olsa bile buradan duraklatabilirsiniz.</p>
        <Button variant="danger" disabled={busy !== ""} onClick={() => void pauseIntegration()}>{busy === "pause" ? "Duraklatılıyor" : "Otomatik aktarımı duraklat"}</Button>
      </div>}

      <div className="space-y-0">
        <section className="grid gap-4 border-b border-zinc-800 px-4 py-5 sm:grid-cols-[44px_minmax(0,1fr)] sm:px-6">
          <StepNumber number="01" done={!!settings.credentialsPresent && !!settings.sellerId} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-white">Trendyol API bilgilerini kaydedin</h3>
              {settings.credentialsSource === "environment" && <span className="rounded-full border border-zinc-700 px-2 py-1 text-[10px] text-zinc-300">Sunucu ayarıyla bağlı</span>}
              {settings.credentialsSource === "panel" && <span className="rounded-full border border-emerald-900 bg-emerald-950/20 px-2 py-1 text-[10px] text-emerald-200">Güvenli biçimde kaydedildi</span>}
            </div>
            <p className="mt-1 text-xs leading-5 text-zinc-400">Trendyol Satıcı Paneli içindeki Entegrasyon Bilgileri bölümünü açın. Satıcı ID, API Key ve API Secret bilgilerini aşağıya girin. Entegrasyon Referans Kodu ve Token gerekmez. Gerçek mağazanız için Canlı ortamı seçin.</p>
            {settings.credentialStorageReady === false && <div className="mt-3"><Notice tone="warning">Sunucu henüz API bilgilerini saklamaya hazır değil. Sunucuyu çalıştıran kişi SESSION_SECRET ayarını yapılandırmalı. Bu değeri burada istemiyoruz.</Notice></div>}
            {settings.credentialsSource === "environment" && <div className="mt-3"><Notice>Mevcut API bilgileri sunucu tarafından sağlanıyor. Yeni bilgi girerseniz paneldeki kayıt kullanılır.</Notice></div>}
            <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
              <Field label="Satıcı ID (Cari ID)" hint="Trendyol entegrasyon bilgilerindeki sayısal satıcı kimliği.">
                <Input inputMode="numeric" pattern="[0-9]*" value={settings.sellerId} disabled={settings.enabled} onChange={(event) => { setDirty(true); setSettings((old) => ({ ...old, sellerId: event.target.value })); }} placeholder="Örn. 847201" />
              </Field>
              <Field label="Ortam">
                <Select value={settings.environment} disabled={settings.enabled} onChange={(event) => { setDirty(true); setSettings((old) => ({ ...old, environment: event.target.value as SetupSettings["environment"] })); }}>
                  <option value="stage">Test ortamı</option><option value="production">Canlı ortam</option>
                </Select>
              </Field>
              <Field label="API Key" hint={settings.credentialsPresent ? "Boş bırakınca kayıtlı bilgi korunur." : "Trendyol ekranındaki API Key bilgisini girin."}>
                <Input type="password" autoComplete="new-password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={settings.credentialsPresent ? "Kayıtlı, değiştirmek için girin" : "API anahtarı"} disabled={settings.credentialStorageReady === false} />
              </Field>
              <Field label="API Secret" hint={settings.credentialsPresent ? "Güncelleme için iki anahtarı da girin." : "Trendyol ekranındaki API Secret bilgisini girin."}>
                <Input type="password" autoComplete="new-password" value={apiSecret} onChange={(event) => setApiSecret(event.target.value)} placeholder={settings.credentialsPresent ? "Kayıtlı, değiştirmek için girin" : "API gizli anahtarı"} disabled={settings.credentialStorageReady === false} />
              </Field>
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
              <Button variant="primary" onClick={() => void saveCredentials()} disabled={busy !== "" || settings.credentialStorageReady === false}><Check size={14} />{busy === "credentials" ? "Kaydediliyor" : "API bilgilerini kaydet"}</Button>
              {settings.enabled && <span className="text-[11px] leading-5 text-amber-200">Entegrasyon açıkken satıcı kimliği ve ortam değiştirilemez.</span>}
              {settings.credentialsPresent && !hasCredentialInput && !identityChanged && <span className="text-[11px] text-zinc-500">Kimlik bilgileri tarayıcıda saklanmaz.</span>}
            </div>
          </div>
        </section>

        <section className="grid gap-4 border-b border-zinc-800 px-4 py-5 sm:grid-cols-[44px_minmax(0,1fr)] sm:px-6">
          <StepNumber number="02" done={connectionVerified} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-white">Bağlantıyı doğrulayın</h3>{connectionVerified && <span className="text-[10px] text-emerald-300">Son kontrol {dateText(settings.connectionCheckedAt)}</span>}</div>
            <p className="mt-1 text-xs leading-5 text-zinc-500">Bu kontrol yalnızca Trendyol erişimini sınar ve adresleri getirir. Ürün veya fiyat aktarımı yapmaz.</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <Button onClick={() => void verifyConnection()} disabled={busy !== "" || !credentialsValid || identityChanged || hasCredentialInput}><Wifi size={14} />{busy === "connection" ? "Kontrol ediliyor" : connectionVerified ? "Bağlantıyı yeniden kontrol et" : "Bağlantıyı doğrula"}</Button>
              {identityChanged || hasCredentialInput ? <span className="text-[11px] text-amber-200">Kaydedilmemiş kimlik bilgileri var. Önce adım 1'i kaydedin.</span> : !credentialsValid && <span className="text-[11px] text-zinc-500">Önce API bilgilerini kaydedin.</span>}
            </div>
          </div>
        </section>

        <section className="grid gap-4 border-b border-zinc-800 px-4 py-5 sm:grid-cols-[44px_minmax(0,1fr)] sm:px-6">
          <StepNumber number="03" done={addressesReady} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-white">Adresleri ve HANK markasını seçin</h3>{addressesReady && <span className="text-[10px] text-emerald-300">Seçimler hazır</span>}</div>
            <p className="mt-1 text-xs leading-5 text-zinc-500">Kargo adresi siparişleri çıkardığınız depodur. İade adresi müşterilerin ürünü geri göndereceği noktadır. Bunlar mağazanızın herkese açık web adresinden farklıdır.</p>
            {!connectionVerified && <div className="mt-3"><Notice>Önce 2. adımda bağlantıyı doğrulayın. Adresleriniz ve markalarınız Trendyol'dan otomatik yüklenecek.</Notice></div>}
            {referencesError && <div className="mt-3"><ErrorRetry message={`Trendyol adres veya marka listesi yüklenemedi. ${referencesError}`} onRetry={() => void loadReferences(true)} busy={referencesLoading} /></div>}
            {referencesLoading && !referencesError && <div className="mt-3 grid gap-2 sm:grid-cols-3"><div className="h-16 animate-pulse rounded-lg border border-zinc-800 bg-zinc-900/70" /><div className="h-16 animate-pulse rounded-lg border border-zinc-800 bg-zinc-900/70" /><div className="h-16 animate-pulse rounded-lg border border-zinc-800 bg-zinc-900/70" /></div>}
            {connectionVerified && !referencesLoading && !referencesError && <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
              <Field label="Kargo çıkış adresi">
                <Select value={settings.shipmentAddressId ?? ""} onChange={(event) => update("shipmentAddressId", event.target.value ? Number(event.target.value) : null)}><option value="">Kargo adresi seçin</option>{addresses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
              </Field>
              <Field label="İade kabul adresi">
                <Select value={settings.returningAddressId ?? ""} onChange={(event) => update("returningAddressId", event.target.value ? Number(event.target.value) : null)}><option value="">İade adresi seçin</option>{addresses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
              </Field>
              <Field label="Marka">
                <Select value={settings.brandId ?? ""} onChange={(event) => update("brandId", event.target.value ? Number(event.target.value) : null)}><option value="">HANK markasını seçin</option>{brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
              </Field>
              <Field label="KDV oranı">
                <Select value={settings.vatRate ?? ""} onChange={(event) => update("vatRate", event.target.value === "" ? null : Number(event.target.value))}><option value="">KDV oranını seçin</option>{[0,1,10,20].map(rate => <option key={rate} value={rate}>%{rate}</option>)}</Select>
              </Field>
              <Field label="Desi">
                <Input type="number" min="0" step="0.1" value={settings.dimensionalWeight} onChange={(event) => update("dimensionalWeight", Number(event.target.value))} />
              </Field>
              <Field label="Kargoya verme süresi">
                <Select value={settings.deliveryDuration ?? ""} onChange={(event) => update("deliveryDuration", event.target.value === "" ? null : Number(event.target.value) as 0 | 1)}><option value="">Varsayılanı kullan</option><option value="0">Bugün kargoda</option><option value="1">En geç yarın kargoda</option></Select>
              </Field>
              <Field label="Mağazanın herkese açık web adresi" hint="Webhook kaydı için HTTPS ile başlayan herkese açık adres gerekir. Kargo ve iade adresi değildir.">
                <Input type="url" value={settings.publicBaseUrl} onChange={(event) => update("publicBaseUrl", event.target.value)} placeholder="https://magaza.example" />
              </Field>
            </div>}
            {connectionVerified && !referencesLoading && !referencesError && <div className="mt-3 space-y-2">
              {addresses.length === 0 && <Notice tone="warning">Trendyol'da adres bulunamadı. Trendyol Satıcı Paneli'nden sevkiyat ve iade adreslerinizi tanımlayın, ardından listeleri yenileyin.</Notice>}
              {brands.length === 0 && <Notice tone="warning">HANK markası bulunamadı. Trendyol'daki marka kaydınızı kontrol edip listeleri yenileyin.</Notice>}
              <Button onClick={() => void loadReferences(true)} disabled={busy !== ""}><RefreshCw size={14} />Adres ve marka listelerini yenile</Button>
            </div>}
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
              <Button variant="primary" onClick={() => void saveSettings()} disabled={busy !== "" || !connectionVerified || !addressesReady || !!referencesError || identityChanged || hasCredentialInput}><Check size={14} />{busy === "settings" ? "Kaydediliyor" : "Adres ve ürün ayarlarını kaydet"}</Button>
              <span className="text-[11px] leading-5 text-zinc-500">Kaydetmek ürün göndermez ve otomasyonu açmaz.</span>
            </div>
          </div>
        </section>

        <section className="grid gap-4 px-4 py-5 sm:grid-cols-[44px_minmax(0,1fr)] sm:px-6">
          <StepNumber number="04" done={ready} />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white">Ürün aktarımını kontrollü hazırlayın</h3>
            <p className="mt-1 text-xs leading-5 text-zinc-500">Aşağıdaki işlemler mevcut katalog, fiyat önizlemesi, stok başlangıcı ve senkronizasyon güvenlik kontrollerini korur.</p>
            <ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-5 text-zinc-400">
              <li>Önce kataloğu kontrol edin. Mevcut Trendyol ilanları yalnızca okunur.</li>
              <li>Eşleştirmeler sekmesinde kategorileri ve bedenleri tamamlayın. Fiyat Kuralları sekmesinde Trendyol fiyatınızı belirleyip önizleyin.</li>
              <li>Bu ekrandaki gelişmiş ayarları açın. Stok sahipliğini onaylayıp kaydedin, ardından fiziksel stok başlangıcını yapın.</li>
              <li>Bildirim bağlantısını kurun. Hazır olduğunuzda gelişmiş ayarlardan entegrasyonu açın.</li>
              <li>Ürünler sekmesinden önce en fazla 3 ürünle deneyin. Mağazada doğruladıktan sonra kapsamı genişletin.</li>
            </ol>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <StatusTile label="Uzak katalog" detail={dateText(settings.catalogCheckedAt)} done={!!settings.catalogCheckedAt} />
              <StatusTile label="Kategori eşleştirme" detail={`${dashboard.mappings.length} kategori eşleştirildi`} done={dashboard.mappings.length > 0} />
              <StatusTile label="Fiyat önizlemesi" detail={pricePreviewDone ? "Kural önizlendi" : `${dashboard.rules.length} kural, önizleme gerekli`} done={pricePreviewDone} />
              <StatusTile label="Fiziksel stok başlangıcı" detail={dateText(settings.baselineAt)} done={!!settings.baselineAt} />
              <StatusTile label="Stok sahipliği onayı" detail={settings.stockOwnershipConfirmed ? "Onaylandı" : "Onay bekliyor"} done={settings.stockOwnershipConfirmed} />
              <StatusTile label="Entegrasyon" detail={settings.enabled ? "Açık" : "Kapalı"} done={settings.enabled} />
              <StatusTile label="Sipariş takibi" detail={dateText(settings.lastOrderSyncAt)} done={!!settings.lastOrderSyncAt && Date.now() - Date.parse(settings.lastOrderSyncAt) < 5 * 60000} />
            </div>
            <div className="mt-4 flex flex-col gap-3 rounded-xl border border-zinc-700 bg-zinc-900/60 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0"><p className="text-xs font-semibold text-white">Kurulumu tek tuşla tamamla</p><p className="mt-1 text-[11px] leading-5 text-zinc-400">Eksik adımları sırayla yapar: katalog kontrolü, stok sahipliği, stok başlangıcı, entegrasyonu açma, sipariş takibi. Ürün göndermez.</p></div>
              <Button variant="primary" onClick={() => void completeSetup()} disabled={!canOperate || !connectionVerified || !addressesReady}><CheckCircle2 size={14} />{busy === "complete" ? "Kuruluyor" : "Kurulumu tamamla"}</Button>
            </div>
            {(busy === "complete" || message) && <div className="mt-3"><Notice tone={busy === "complete" ? "neutral" : messageTone}>{busy === "complete" ? "Kurulum yapılıyor, lütfen bekleyin." : message}</Notice></div>}
            {settings.lastError && <div className="mt-3"><Notice tone="error">Son sunucu hatası: {settings.lastError}</Notice></div>}
            <div className="mt-4 flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0"><p className="text-xs font-semibold text-zinc-200">Canlı işlemler ayrı ayrı başlatılır</p><p className="mt-1 text-[11px] leading-5 text-zinc-500">Katalog kontrolü ürün içe aktarmaz. Senkronizasyon için stok başlangıcı ve sahiplik onayı gerekir.</p></div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void operation("catalog", "/catalog")} disabled={!canOperate || !credentialsValid || !connectionVerified}>Kataloğu kontrol et</Button>
                <Button onClick={() => void operation("webhook", "/webhook")} disabled={!canOperate || !connectionVerified || !settings.webhookKeyPresent || !settings.publicBaseUrl}>Bildirim bağlantısını kur</Button>
                <Button onClick={() => void operation("sync", "/sync")} disabled={!canOperate || !ready || !settings.enabled}><RefreshCw size={14} />Mutabakatı başlat</Button>
              </div>
            </div>
            {settings.webhookRegisteredAt && <p className="mt-2 text-[11px] text-zinc-500">Webhook son kaydı: {dateText(settings.webhookRegisteredAt)}</p>}
          </div>
        </section>
      </div>
    </section>

    <details className="group rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4 sm:p-5">
      <summary className="cursor-pointer text-sm font-semibold text-white">Gelişmiş aktarım ve stok ayarları</summary>
      <div className="mt-5 space-y-4">
    <section className="space-y-4">
      <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-zinc-500">İleri ayarlar</p><h3 className="mt-1 text-sm font-semibold text-white">Stok ve fiyat sınırları</h3><p className="mt-1 text-xs leading-5 text-zinc-500">Günlük aktarım kontrolleri. Değişiklikleri kaydetmeden temel alma veya eşitleme çalıştırılamaz.</p></div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <Field label="Güvenlik stoğu"><Input type="number" min="0" value={settings.safetyStock} onChange={(event) => update("safetyStock", Number(event.target.value))} /></Field>
        <Field label="En fazla aktarılacak stok"><Input type="number" min="0" value={settings.maxStock} onChange={(event) => update("maxStock", Number(event.target.value))} /></Field>
        <Field label="En düşük kanal fiyatı"><Input inputMode="decimal" value={settings.minPrice} onChange={(event) => update("minPrice", event.target.value)} /></Field>
        <Field label="En yüksek kanal fiyatı"><Input inputMode="decimal" value={settings.maxPrice} onChange={(event) => update("maxPrice", event.target.value)} /></Field>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <CheckField label="Stok sahipliği onayı" checked={settings.stockOwnershipConfirmed} onChange={(value) => update("stockOwnershipConfirmed", value)} description="HANK fiziksel stok miktarının yetkili kaynağıdır." />
        <CheckField label="Trendyol entegrasyonu açık" checked={settings.enabled} onChange={(value) => update("enabled", value)} disabled={settings.enabled ? false : !ready} description={!ready ? "Bağlantı, katalog, stok başlangıcı ve sahiplik onayından sonra kullanılabilir." : "Bu ayar yalnızca HANK entegrasyonunu kontrol eder. Uzak mağazadaki satışları kapatmaz."} />
        <CheckField label="Otomatik stok" checked={settings.autoStock} onChange={(value) => update("autoStock", value)} disabled={!settings.autoStock && !settings.webhookRegisteredAt} description={settings.webhookRegisteredAt ? "Stok değişikliklerini güvenlik stoğu ve üst sınırla aktar." : "Önce 4. adımda bildirim bağlantısını kurun. Anahtar otomatik hazırlanır."} />
        <CheckField label="Otomatik fiyat" checked={settings.autoPrice} onChange={(value) => update("autoPrice", value)} description="Etkin fiyat kuralını kanalda uygula." />
      </div>
      {settings.enabled && !ready && <Notice tone="error">Kurulum doğrulamaları tamamlanmadan entegrasyon açılamaz. Mevcut durum değişmeden kalır.</Notice>}
      <div className="flex flex-col gap-2 border-t border-zinc-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[11px] leading-5 text-zinc-500">Son sipariş eşitleme: {dateText(settings.lastOrderSyncAt)}. Trendyol satışları fiziksel stok kaynağı değildir.</p>
        <Button variant="primary" onClick={() => {
          if (settings.enabled && !ready) { announce("Bağlantı, katalog, stok başlangıcı ve sahiplik onayı olmadan entegrasyon açılamaz.", "error"); return; }
          void saveSettings();
        }} disabled={busy !== "" || !connectionVerified || !addressesReady || identityChanged || hasCredentialInput}><CheckCircle2 size={14} />İleri ayarları kaydet</Button>
      </div>
    </section>

    <section className="rounded-2xl border border-amber-900/50 bg-amber-950/10 p-4 sm:p-5">
      <div className="flex items-start gap-3"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-amber-200" /><div className="min-w-0">
        <h3 className="text-sm font-semibold text-amber-100">Güvenli stok başlangıcı</h3>
        <p className="mt-1 text-xs leading-5 text-amber-100/70">Başlangıç, satılabilir fiziksel stoğu şimdi temel alır. Eski satışları geriye dönük düşürmez. Açık siparişlere ayrılan ürünleri satılabilir adetten çıkarın. Başka bir entegratör aynı stoğa yazmamalı. Önce stok sahipliği onayını kaydedin.</p>
        <p className="mt-2 text-[11px] text-amber-100/60">Son başlangıç: {dateText(settings.baselineAt)}</p>
        <Button className="mt-3" onClick={() => void runBaseline()} disabled={!canOperate || !settings.credentialsPresent || !settings.connectionCheckedAt || !settings.catalogCheckedAt || !settings.stockOwnershipConfirmed}><Activity size={14} />Fiziksel stok başlangıcı yap</Button>
      </div></div>
    </section>

    <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div><h3 className="text-sm font-semibold text-white">Fiyat önizlemesi</h3><p className="mt-1 text-xs leading-5 text-zinc-500">Sunucuda kural ve ürünler doğrulanır. Bu işlem mağaza fiyatını değiştirmez.</p></div>
        <Button onClick={() => void previewPriceRule()} disabled={!canOperate || dashboard.rules.length === 0}><Activity size={14} />Fiyat önizlemesi al</Button>
      </div>
      <p className="text-[11px] text-zinc-500">{dashboard.rules.length} kayıtlı fiyat kuralı · {pricePreviewDone ? "Son önizleme başarılı" : "Önizleme bekliyor"}</p>
    </section>

    <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4 sm:p-5">
      <h3 className="text-sm font-semibold text-white">Kontrollü canlı deneme</h3>
      <p className="text-xs leading-5 text-zinc-400">İlk canlı aktarım en fazla 3 ürünle sınırlandırılır. Onaylanan ürünlerin gerçek fiyatı, stoğu, modeli ve görselleri mağazadan doğrulanmadan tüm katalog için otomasyon açılmaz. Test ortamını ayrı bir test veritabanında kullanın. Bağlı kayıt oluştuktan sonra aynı veritabanında mağaza veya ortam değiştirilemez.</p>
      <p className="text-xs text-zinc-500">{settings.pilotVerifiedAt ? `Doğrulandı: ${dateText(settings.pilotVerifiedAt)}` : "Canlı deneme henüz doğrulanmadı."}</p>
      <Button disabled={!canOperate || !settings.enabled || !settings.pilotProductIds.length || !!settings.pilotVerifiedAt} onClick={() => {
        if (window.confirm("Deneme ürünlerinin Trendyol mağazasında fiyat, stok, görsel ve beden gruplarını kontrol ettiniz mi?")) void operation("pilot", "/pilot/verify", { confirmed: true });
      }}>Deneme ürünlerini doğrula</Button>
      <p className="text-[11px] leading-5 text-zinc-500">Görseller herkese açık HTTPS adresinde olmalı. En fazla 8 görsel kullanılabilir. Trendyol 1200 × 1800 piksel önerir. Kaynak görseller değiştirilmez.</p>
    </section>
      </div>
    </details>
  </div>;
}

function ProgressStep({ number, label, active, done }: { number: string; label: string; active: boolean; done: boolean }) {
  return <div className={`min-w-0 rounded-lg border p-2.5 ${done ? "border-emerald-900/70 bg-emerald-950/20" : active ? "border-zinc-500 bg-zinc-900" : "border-zinc-800 bg-zinc-950/70"}`}>
    <div className="flex items-center gap-2">{done ? <CheckCircle2 size={13} className="shrink-0 text-emerald-300" /> : <span className="font-mono text-[10px] text-zinc-500">{number}</span>}<span className={`truncate text-[10px] font-semibold ${done ? "text-emerald-100" : active ? "text-white" : "text-zinc-400"}`}>{label}</span></div>
  </div>;
}

function StepNumber({ number, done }: { number: string; done: boolean }) {
  return <div className={`flex size-9 items-center justify-center rounded-xl border ${done ? "border-emerald-900 bg-emerald-950/30 text-emerald-200" : "border-zinc-800 bg-zinc-900 text-zinc-500"}`}>{done ? <CheckCircle2 size={16} /> : <span className="font-mono text-xs">{number}</span>}</div>;
}

function StatusTile({ label, detail, done }: { label: string; detail: string; done: boolean }) {
  return <div className={`flex min-w-0 items-start gap-2.5 rounded-lg border p-3 ${done ? "border-emerald-900/60 bg-emerald-950/10" : "border-zinc-800 bg-zinc-950/50"}`}>
    {done ? <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-300" /> : <Circle size={14} className="mt-0.5 shrink-0 text-zinc-600" />}
    <div className="min-w-0"><p className="text-xs font-semibold text-zinc-200">{label}</p><p className="mt-1 break-words text-[10px] leading-4 text-zinc-500">{detail}</p></div>
  </div>;
}
