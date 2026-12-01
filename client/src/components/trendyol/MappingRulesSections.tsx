import { useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import type { TyAttribute, TyDashboard, TyMapping, TyPreview, TyRule } from "@shared/trendyol";
import { jsonBody, tyRequest, type ReferenceAttribute, type ReferenceItem } from "./api";
import { Button, Field, Input, Notice, Select } from "./TrendyolPrimitives";

export function MappingsSection({ dashboard, refresh }: { dashboard: TyDashboard; refresh: () => void }) {
  const [localCategoryId, setLocalCategoryId] = useState(dashboard.categories[0]?.id || "");
  const [remoteCategories, setRemoteCategories] = useState<ReferenceItem[]>([]);
  const [brands, setBrands] = useState<ReferenceItem[]>([]);
  const [attributes, setAttributes] = useState<ReferenceAttribute[]>([]);
  const [referenceValues, setReferenceValues] = useState<Record<number, ReferenceItem[]>>({});
  const [mapping, setMapping] = useState<TyMapping | null>(() => {
    const id = dashboard.categories[0]?.id || "";
    return dashboard.mappings.find((item) => item.localCategoryId === id) || (id ? { localCategoryId: id, categoryId: 0, categoryName: "", attributes: [], sizeAttributeId: null, colorAttributeId: null, sizeValues: {}, colorValues: {} } : null);
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const activeCategory = dashboard.categories.find((item) => item.id === localCategoryId);
  const products = dashboard.products.filter((product) => product.categoryIds.includes(localCategoryId) || product.categoryId === localCategoryId);
  const sizes = Array.from(new Set(products.flatMap((product) => product.variants.map((variant) => variant.size).filter((value): value is string => !!value))));
  const colors = Array.from(new Set(products.flatMap((product) => product.variants.map((variant) => variant.color).filter((value): value is string => !!value))));

  async function loadCategoryAttributes(categoryId: number) {
    setBusy(true);
    try {
      const response = await tyRequest<{ items: ReferenceAttribute[] }>(`/reference?kind=attributes&categoryId=${categoryId}`);
      const valueRows = await Promise.all(response.items.map(async (item) => {
        try {
          const values = await tyRequest<{ items: ReferenceItem[] }>(`/reference?kind=values&categoryId=${categoryId}&attributeId=${item.attribute.id}&page=0`);
          return [item.attribute.id, values.items] as const;
        } catch { return [item.attribute.id, []] as const; }
      }));
      setAttributes(response.items);
      setReferenceValues(Object.fromEntries(valueRows));
    } catch (error) { setMessage(error instanceof Error ? error.message : "Kategori özellikleri alınamadı."); }
    finally { setBusy(false); }
  }

  async function loadReferences() {
    setBusy(true);
    try {
      const [cats, brandItems] = await Promise.all([
        tyRequest<{ items: ReferenceItem[] }>("/reference?kind=categories"),
        tyRequest<{ items: ReferenceItem[] }>("/reference?kind=brands&search=HANK"),
      ]);
      setRemoteCategories(cats.items); setBrands(brandItems.items);
      if (mapping?.categoryId) await loadCategoryAttributes(mapping.categoryId);
      setMessage("Trendyol kategori, marka ve özellik referansları yüklendi.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Referans verileri alınamadı."); }
    finally { setBusy(false); }
  }
  function selectLocalCategory(id: string) {
    setLocalCategoryId(id);
    const existing = dashboard.mappings.find((item) => item.localCategoryId === id);
    setMapping(existing || { localCategoryId: id, categoryId: 0, categoryName: "", attributes: [], sizeAttributeId: null, colorAttributeId: null, sizeValues: {}, colorValues: {} });
    setRemoteCategories([]); setAttributes([]);
  }
  async function save() {
    if (!mapping) return;
    setBusy(true);
    try { await tyRequest(`/mappings/${encodeURIComponent(localCategoryId)}`, { method: "PUT", body: jsonBody(mapping) }); setMessage("Kategori eşleştirmesi kaydedildi."); refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Eşleştirme kaydedilemedi."); }
    finally { setBusy(false); }
  }
  function attributeValue(attributeId: number, value: string, values: ReferenceItem[]): TyAttribute {
    const found = values.find((item) => item.name === value || String(item.id) === value);
    return found ? { attributeId, attributeValueIds: [found.id] } : { attributeId, attributeValue: value };
  }
  function setRequired(attribute: ReferenceAttribute, value: string) {
    if (!mapping) return;
    const filtered = mapping.attributes.filter((item) => item.attributeId !== attribute.attribute.id);
    if (value) filtered.push(attributeValue(attribute.attribute.id, value, referenceValues[attribute.attribute.id] || []));
    setMapping({ ...mapping, attributes: filtered });
  }
  async function updateDimension(name: "size" | "color", selectedId: number) {
    if (!mapping) return;
    if (!selectedId) {
      setMapping({ ...mapping, [name === "size" ? "sizeAttributeId" : "colorAttributeId"]: null, [name === "size" ? "sizeValues" : "colorValues"]: {} });
      return;
    }
    const values = name === "size" ? sizes : colors;
    const current = name === "size" ? mapping.sizeValues : mapping.colorValues;
    const entries = { ...current };
    for (const value of values) if (!entries[value]) {
      entries[value] = { attributeId: selectedId };
    }
    setMapping({ ...mapping, [name === "size" ? "sizeAttributeId" : "colorAttributeId"]: selectedId || null, [name === "size" ? "sizeValues" : "colorValues"]: entries });
  }
  const selectedRemote = remoteCategories.find((item) => item.id === mapping?.categoryId);
  const missingRequired = attributes.filter((item) => item.required && item.attribute.id !== mapping?.sizeAttributeId && item.attribute.id !== mapping?.colorAttributeId && !mapping?.attributes.some((value) => value.attributeId === item.attribute.id && (value.attributeValue || value.attributeValueIds?.length)));
  const missingSizes = Object.values(mapping?.sizeValues || {}).filter((value) => !value.attributeValue && !value.attributeValueIds?.length).length;
  const missingColors = Object.values(mapping?.colorValues || {}).filter((value) => !value.attributeValue && !value.attributeValueIds?.length).length;
  const missingDimensions = missingSizes + missingColors;
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
      <Field label="HANK Yerel Kategorisi"><Select aria-label="HANK Yerel Kategorisi" value={localCategoryId} onChange={(event) => selectLocalCategory(event.target.value)}><option value="">Kategori Seçin</option>{dashboard.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></Field>
      <div className="flex items-end"><Button onClick={() => void loadReferences()} disabled={busy || !mapping}><Plus size={14} />Trendyol Referanslarını Getir</Button></div>
    </div>
    {!dashboard.categories.length && <Notice tone="warning">Yerel kategori verisi henüz bulunmuyor.</Notice>}
    {mapping && <>
      <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4 sm:p-5">
        <div><h3 className="text-sm font-semibold text-white">{activeCategory?.name || "Kategori"} Eşleştirmesi</h3><p className="mt-1 text-xs leading-5 text-zinc-500">Kategori yolunun en alt yaprağını seçin. Kumaş, cinsiyet veya benzeri değerler otomatik tahmin edilmez.</p></div>
        {message && <Notice tone={message.includes("alınamadı") || message.includes("kaydedilemedi") ? "error" : "neutral"}>{message}</Notice>}
        <Field label="Trendyol Yaprak Kategorisi"><Select aria-label="Trendyol Yaprak Kategorisi" value={mapping.categoryId || ""} onChange={(event) => { const categoryId = Number(event.target.value); const item = remoteCategories.find((cat) => cat.id === categoryId); setMapping({ ...mapping, categoryId, categoryName: item?.name || "", attributes: [], sizeValues: {}, colorValues: {} }); setAttributes([]); setReferenceValues({}); if (categoryId) void loadCategoryAttributes(categoryId); }}><option value="">Yaprak Kategori Seçin</option>{remoteCategories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></Field>
        {selectedRemote && <p className="text-[11px] text-zinc-500">Seçili: {selectedRemote.name}</p>}
        <p className="text-xs text-zinc-400">Trendyol Marka Referansı: {brands.find((item) => item.name.toLocaleUpperCase("tr-TR") === "HANK")?.name || "HANK marka kaydı bulunamadı"}{brands.find((item) => item.name.toLocaleUpperCase("tr-TR") === "HANK") ? ` · ID ${brands.find((item) => item.name.toLocaleUpperCase("tr-TR") === "HANK")?.id}` : ""}</p>
        {attributes.length > 0 ? <div className="space-y-3 border-t border-zinc-800 pt-4"><h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Kategori Özellikleri</h4>{attributes.map((item) => {
          const assigned = mapping.attributes.find((attr) => attr.attributeId === item.attribute.id);
          const choice = assigned?.attributeValueIds?.[0]?.toString() || "";
          return <Field key={item.attribute.id} label={`${item.attribute.name}${item.required ? " · Zorunlu" : ""}`} hint={item.allowCustom ? "Özel metin yalnızca Trendyol izin verdiğinde kabul edilir." : "Yalnızca Trendyol referans değerlerinden seçin."}>
            {item.allowMultipleAttributeValues ? <Select multiple aria-label={`${item.attribute.name} Özellik Değerleri`} value={assigned?.attributeValueIds?.map(String) || []} onChange={(event) => {
              const ids = Array.from(event.target.selectedOptions).map((option) => Number(option.value));
              const rest = mapping.attributes.filter((attr) => attr.attributeId !== item.attribute.id);
              if (ids.length) rest.push({ attributeId: item.attribute.id, attributeValueIds: ids });
              setMapping({ ...mapping, attributes: rest });
            }} className="min-h-24 py-2">
              {(referenceValues[item.attribute.id] || []).map((value) => <option key={value.id} value={value.id}>{value.name}</option>)}
            </Select> : <Select aria-label={`${item.attribute.name} Özellik Değeri`} value={choice} onChange={(event) => setRequired(item, event.target.value)}>
              <option value="">{item.required ? "Zorunlu Değer Seçin" : "Değer Seçin"}</option>
              {(referenceValues[item.attribute.id] || []).map((value) => <option key={value.id} value={value.id}>{value.name}</option>)}
            </Select>}
            {item.allowCustom && <Input aria-label={`${item.attribute.name} Özel Değer`} value={assigned?.attributeValue || ""} onChange={(event) => setRequired(item, event.target.value)} placeholder="İzinli özel metin" />}
          </Field>;
        })}</div> : <Notice>Özellik alanları için önce Trendyol referanslarını yükleyin ve yaprak kategori seçin.</Notice>}
        <div className="grid gap-3 border-t border-zinc-800 pt-4 sm:grid-cols-2">
          <Field label="Beden Özelliği"><Select aria-label="Beden Özelliği" value={mapping.sizeAttributeId || ""} onChange={(event) => void updateDimension("size", Number(event.target.value))}><option value="">Beden Alanı Yok</option>{attributes.map((item) => <option key={item.attribute.id} value={item.attribute.id}>{item.attribute.name}</option>)}</Select></Field>
          <Field label="Renk Özelliği"><Select aria-label="Renk Özelliği" value={mapping.colorAttributeId || ""} onChange={(event) => void updateDimension("color", Number(event.target.value))}><option value="">Renk Alanı Yok</option>{attributes.map((item) => <option key={item.attribute.id} value={item.attribute.id}>{item.attribute.name}</option>)}</Select></Field>
        </div>
        {sizes.length > 0 && mapping.sizeAttributeId && <DimensionMap title="Beden Değerleri" values={sizes} entries={mapping.sizeValues} options={referenceValues[mapping.sizeAttributeId] || []} attributeId={mapping.sizeAttributeId} allowCustom={attributes.find((item) => item.attribute.id === mapping.sizeAttributeId)?.allowCustom || false} onChange={(values) => setMapping({ ...mapping, sizeValues: values })} />}
        {colors.length > 0 && mapping.colorAttributeId && <DimensionMap title="Renk Değerleri" values={colors} entries={mapping.colorValues} options={referenceValues[mapping.colorAttributeId] || []} attributeId={mapping.colorAttributeId} allowCustom={attributes.find((item) => item.attribute.id === mapping.colorAttributeId)?.allowCustom || false} onChange={(values) => setMapping({ ...mapping, colorValues: values })} />}
        {missingRequired.length > 0 && <Notice tone="warning">Zorunlu alanları tamamlayın: {missingRequired.map((item) => item.attribute.name).join(", ")}</Notice>}
        {missingDimensions > 0 && <Notice tone="warning">{missingDimensions} beden veya renk değeri için Trendyol değeri seçin.</Notice>}
        <div className="flex justify-end"><Button variant="primary" onClick={() => void save()} disabled={busy || !mapping.categoryId || missingRequired.length > 0 || missingDimensions > 0}><Save size={14} />Eşleştirmeyi Kaydet</Button></div>
      </section>
    </>}
  </div>;
}

function DimensionMap({ title, values, entries, options, attributeId, allowCustom, onChange }: { title: string; values: string[]; entries: Record<string, TyAttribute>; options: ReferenceItem[]; attributeId: number; allowCustom: boolean; onChange: (value: Record<string, TyAttribute>) => void }) {
  return <section className="space-y-2 border-t border-zinc-800 pt-4"><h4 className="text-xs font-bold text-zinc-300">{title}</h4>{values.map((value) => <div key={value} className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"><span className="flex min-h-10 items-center break-words rounded-lg bg-zinc-900 px-3 text-xs text-zinc-200">HANK: {value}</span><div className="grid min-w-0 gap-2"><Select aria-label={`${title} ${value} Trendyol Değeri`} value={String(entries[value]?.attributeValueIds?.[0] || "")} onChange={(event) => onChange({ ...entries, [value]: event.target.value ? { attributeId, attributeValueIds: [Number(event.target.value)] } : { attributeId } })}><option value="">Trendyol Değeri Seçin</option>{options.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>{allowCustom && <Input aria-label={`${title} ${value} Özel Değeri`} value={entries[value]?.attributeValue || ""} onChange={(event) => onChange({ ...entries, [value]: event.target.value ? { attributeId, attributeValue: event.target.value } : { attributeId } })} placeholder="İzinli özel değer" />}</div></div>)}</section>;
}

export function RulesSection({ dashboard, refresh }: { dashboard: TyDashboard; refresh: () => void }) {
  const freshRule = ():TyRule => ({ id: crypto.randomUUID(), name: "", scope: "general", targetId: null, priority: 100, percent: "0", fixed: "0", fixedPrice: null, rounding: "cent" });
  const [rule, setRule] = useState<TyRule>(freshRule);
  const [preview, setPreview] = useState<TyPreview | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const products = dashboard.products;
  async function getPreview(deleting = false, targetId = deleteId) {
    setBusy(true); setMessage("");
    try { setPreview(await tyRequest<TyPreview>("/rules/preview", { method: "POST", body: jsonBody({ rule: deleting ? dashboard.rules.find((item) => item.id === targetId) : rule, ...(deleting ? { delete: true } : {}) }) })); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Fiyat önizlemesi alınamadı."); }
    finally { setBusy(false); }
  }
  async function saveRule() {
    if (!preview || preview.errors.length || preview.items.some((item) => item.errors.length)) return;
    setBusy(true);
    try {
      if (deleteId) await tyRequest(`/rules/${encodeURIComponent(deleteId)}`, { method: "DELETE", body: jsonBody({ token: preview.token }) });
      else await tyRequest(`/rules/${encodeURIComponent(rule.id)}`, { method: "PUT", body: jsonBody({ rule, token: preview.token }) });
      setMessage(deleteId ? "Fiyat kuralı silindi." : "Fiyat kuralı kaydedildi. Web sitesi fiyatı değiştirilmedi.");
      setDeleteId(null); setPreview(null); setRule(freshRule()); refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Fiyat kuralı kaydedilemedi."); }
    finally { setBusy(false); }
  }
  const update = <K extends keyof TyRule>(field: K, value: TyRule[K]) => setRule((old) => ({ ...old, [field]: value }));
  return <div className="space-y-4">
    <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4 sm:p-5">
      <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-zinc-500">Kanal Fiyatı</p><h3 className="mt-1 text-base font-semibold text-white">Kuralları Önizle, Sonra Kaydet</h3><p className="mt-1 text-xs leading-5 text-zinc-500">Kural Trendyol fiyatı hesaplar, web sitesi fiyatını yazmaz. Yüzde ve sabit tutar kâr marjı değildir. Kupon ve sepet kampanyaları kopyalanmaz.</p></div>
      {message && <Notice tone={message.includes("kaydedilemedi") || message.includes("alınamadı") ? "error" : "neutral"}>{message}</Notice>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Kural Adı"><Input value={rule.name} onChange={(e) => update("name", e.target.value)} placeholder="Örnek: Temel Giyim" /></Field>
        <Field label="Kapsam"><Select value={rule.scope} onChange={(e) => { const scope = e.target.value as TyRule["scope"]; setRule({ ...rule, scope, targetId: null, fixedPrice: scope === "product" ? rule.fixedPrice : null }); }}><option value="general">Genel</option><option value="category">Kategori</option><option value="product">Ürün</option></Select></Field>
        {rule.scope !== "general" && <Field label={rule.scope === "category" ? "Kategori" : "Ürün"}><Select value={rule.targetId || ""} onChange={(e) => update("targetId", e.target.value || null)}><option value="">Seçin</option>{(rule.scope === "category" ? dashboard.categories : products).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></Field>}
        <Field label="Öncelik" hint="Aynı kapsamda büyük değer önce gelir. Ürün kuralı kategori kuralından, kategori kuralı genel kuraldan önceliklidir."><Input type="number" min="0" value={rule.priority} onChange={(e) => update("priority", Number(e.target.value))} /></Field>
        <Field label="Yüzde Değişimi"><Input inputMode="decimal" value={rule.percent} onChange={(e) => update("percent", e.target.value)} /></Field>
        <Field label="Sabit Tutar Değişimi"><Input inputMode="decimal" value={rule.fixed} onChange={(e) => update("fixed", e.target.value)} /></Field>
        {rule.scope === "product" && <Field label="Sabit Ürün Fiyatı" hint="Boş bırakılırsa yüzde ve sabit tutar uygulanır."><Input inputMode="decimal" value={rule.fixedPrice || ""} onChange={(e) => update("fixedPrice", e.target.value || null)} placeholder="İsteğe bağlı" /></Field>}
        <Field label="Yuvarlama"><Select value={rule.rounding} onChange={(e) => update("rounding", e.target.value as TyRule["rounding"])}><option value="cent">Kuruşa</option><option value="up_90">Yukarı .90</option><option value="up_99">Yukarı .99</option></Select></Field>
      </div>
      <div className="flex flex-wrap justify-end gap-2"><Button onClick={()=>{setRule(freshRule());setDeleteId(null);setPreview(null);}}>Yeni Kural</Button><Button onClick={() => { setDeleteId(null); void getPreview(); }} disabled={busy}><Save size={14} />Fiyat Kuralı Önizle</Button></div>
      <p className="text-[11px] text-zinc-600">Örnek: 1.000 TL + %25 + 50 TL = 1.300 TL yuvarlama öncesi.</p>
    </section>
    <section className="space-y-2"><h3 className="text-sm font-semibold text-zinc-200">Kayıtlı Kurallar</h3>{dashboard.rules.length ? dashboard.rules.map((item) => <article key={item.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950/50 p-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><strong className="break-words text-sm text-zinc-100">{item.name || "Adsız Kural"}</strong><p className="mt-1 text-[11px] text-zinc-500">{item.scope === "general" ? "Genel" : item.scope === "category" ? "Kategori" : "Ürün"} · Öncelik {item.priority} · %{item.percent} · {item.fixed} TL</p></div><div className="flex flex-wrap gap-2"><Button onClick={()=>{setRule({...item});setDeleteId(null);setPreview(null);}}>Düzenle</Button><Button variant="danger" onClick={() => { setDeleteId(item.id); void getPreview(true, item.id); }} disabled={busy}><Trash2 size={14} />Silme Önizlemesi</Button></div></article>) : <div className="rounded-xl border border-dashed border-zinc-700 p-6 text-center text-xs text-zinc-500">Henüz fiyat kuralı yok. Ürün baz fiyatı tüm varyantlarda ortak olmalıdır.</div>}</section>
    {preview && <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4"><section role="dialog" aria-modal="true" aria-labelledby="rule-preview-title" className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-zinc-700 bg-zinc-950 sm:rounded-2xl"><header className="flex items-center justify-between border-b border-zinc-800 p-4"><h3 id="rule-preview-title" className="font-semibold text-white">Fiyat Kuralı Etki Önizlemesi</h3><button type="button" aria-label="Önizlemeyi Kapat" onClick={() => setPreview(null)} className="size-9 rounded-lg border border-zinc-700 text-zinc-300">×</button></header><div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
      {preview.errors.length ? <Notice tone="error">{preview.errors.join(" · ")}</Notice> : <Notice tone="warning">Bu onay yalnızca kuralı kaydeder. Web sitesi fiyatı değiştirilmez.</Notice>}
      {preview.items.map((item) => <article key={item.productId} className="rounded-lg border border-zinc-800 p-3"><strong className="text-sm text-zinc-200">{item.name}</strong><p className="mt-1 text-xs text-zinc-400">Eski Kanal Fiyatı {Number(item.sitePrice).toLocaleString("tr-TR")} TL · Yeni Fiyat {item.salePrice == null ? "-" : `${item.salePrice.toLocaleString("tr-TR")} TL`}</p>{item.errors.map((error) => <p key={error} className="mt-1 text-xs text-rose-300">{error}</p>)}</article>)}
    </div><footer className="flex flex-col-reverse gap-2 border-t border-zinc-800 p-4 sm:flex-row sm:justify-end"><Button onClick={() => setPreview(null)}>Vazgeç</Button><Button variant="primary" onClick={() => void saveRule()} disabled={busy || !!preview.errors.length || preview.items.some((item) => !!item.errors.length)}>{deleteId ? "Önizlemeyi Onayla ve Sil" : "Önizlemeyi Onayla ve Kaydet"}</Button></footer></section></div>}
  </div>;
}
