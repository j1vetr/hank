import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Save, Search, Trash2 } from "lucide-react";
import type { TyAttribute, TyDashboard, TyMapping, TyPreview, TyRule } from "@shared/trendyol";
import { jsonBody, tyRequest, type ReferenceAttribute, type ReferenceItem } from "./api";
import { Button, ErrorRetry, Field, Input, LoadingRows, Notice, Select } from "./TrendyolPrimitives";

export function MappingsSection({ dashboard, refresh }: { dashboard: TyDashboard; refresh: () => void }) {
  const [localCategoryId, setLocalCategoryId] = useState(dashboard.categories[0]?.id || "");
  const [remoteCategories, setRemoteCategories] = useState<ReferenceItem[]>([]);
  const [attributes, setAttributes] = useState<ReferenceAttribute[]>([]);
  const [referenceValues, setReferenceValues] = useState<Record<number, ReferenceItem[]>>({});
  const initialMapping = (id: string) => dashboard.mappings.find((item) => item.localCategoryId === id) || (id ? { localCategoryId: id, categoryId: 0, categoryName: "", attributes: [], sizeAttributeId: null, colorAttributeId: null, sizeValues: {}, colorValues: {} } : null);
  const [mapping, setMapping] = useState<TyMapping | null>(() => initialMapping(dashboard.categories[0]?.id || ""));
  const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify(initialMapping(dashboard.categories[0]?.id || "")));
  const mappingRef = useRef(mapping);
  const [referenceState, setReferenceState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [attributeState, setAttributeState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [referenceError, setReferenceError] = useState("");
  const [attributeError, setAttributeError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [savedNotice, setSavedNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [categorySearch, setCategorySearch] = useState("");
  const referenceRequest = useRef(0);
  const attributeRequest = useRef(0);
  const referenceAttempted = useRef(false);
  mappingRef.current = mapping;
  const activeCategory = dashboard.categories.find((item) => item.id === localCategoryId);
  const products = dashboard.products.filter((product) => product.categoryIds.includes(localCategoryId) || product.categoryId === localCategoryId);
  const productDimensions = products as Array<(typeof products)[number] & { availableSizes?: string[]; availableColors?: Array<{ name: string; hex?: string }> }>;
  const collectValues = (variantValues: Array<string | null | undefined>, declaredValues: Array<string | null | undefined>) => {
    const found = new Set<string>();
    variantValues.forEach((value) => {
      if (value && value.trim()) found.add(value);
    });
    declaredValues.forEach((value) => {
      const trimmed = value?.trim();
      if (trimmed) found.add(trimmed);
    });
    return Array.from(found);
  };
  const sizes = collectValues(
    productDimensions.flatMap((product) => product.variants.map((variant) => variant.size)),
    productDimensions.flatMap((product) => product.availableSizes || []),
  );
  const colors = collectValues(
    productDimensions.flatMap((product) => product.variants.map((variant) => variant.color)),
    productDimensions.flatMap((product) => (product.availableColors || []).map((color) => color?.name)),
  );
  const dimensionsRef = useRef({ sizes, colors });
  dimensionsRef.current = { sizes, colors };
  const dirty = !!mapping && JSON.stringify(mapping) !== savedSnapshot;
  const filteredRemoteCategories = useMemo(() => {
    const term = categorySearch.trim().toLocaleLowerCase("tr-TR");
    return term ? remoteCategories.filter((item) => item.name.toLocaleLowerCase("tr-TR").includes(term)) : remoteCategories;
  }, [categorySearch, remoteCategories]);

  const loadCategoryAttributes = useCallback(async (categoryId: number) => {
    const request = ++attributeRequest.current;
    setAttributeState("loading");
    setAttributeError("");
    setAttributes([]);
    setReferenceValues({});
    try {
      const response = await tyRequest<{ items: ReferenceAttribute[] }>(`/reference?kind=attributes&categoryId=${categoryId}`);
      const valueRows = await Promise.all(response.items.map(async (item) => {
        const pages: ReferenceItem[] = [];
        let page = 0;
        let totalPages = 1;
        while (page < totalPages) {
          if (request !== attributeRequest.current) return [item.attribute.id, []] as const;
          const result = await tyRequest<{ items: ReferenceItem[]; totalPages: number }>(`/reference?kind=values&categoryId=${categoryId}&attributeId=${item.attribute.id}&page=${page}`);
          pages.push(...result.items);
          totalPages = Math.max(1, result.totalPages || 1);
          if (!Number.isInteger(totalPages) || totalPages > 1000) throw new Error("Özellik değerlerinin tamamı alınamadı. Tekrar deneyin.");
          page += 1;
        }
        return [item.attribute.id, pages] as const;
      }));
      if (request !== attributeRequest.current) return;
      setAttributes(response.items);
      const valuesByAttribute = Object.fromEntries(valueRows) as Record<number, ReferenceItem[]>;
      setReferenceValues(valuesByAttribute);
      setAttributeState("ready");
      setMapping((current) => {
        if (!current || current.categoryId !== categoryId) return current;
        const { sizes, colors } = dimensionsRef.current;
        let sizeId = current.sizeAttributeId;
        let colorId = current.colorAttributeId;
        if (!sizeId && sizes.length > 0) {
          const matches = response.items.filter((item) => item.varianter && item.attribute.name.trim().toLocaleLowerCase("tr-TR") === "beden");
          if (matches.length === 1) sizeId = matches[0].attribute.id;
        }
        if (!colorId && colors.length > 0) {
          const matches = response.items.filter((item) => item.slicer && item.attribute.name.trim().toLocaleLowerCase("tr-TR") === "renk");
          if (matches.length === 1) colorId = matches[0].attribute.id;
        }
        const sizeValues = { ...current.sizeValues };
        const colorValues = { ...current.colorValues };
        if (sizeId && !current.sizeAttributeId) sizes.forEach((value) => { sizeValues[value] = { attributeId: sizeId! }; });
        if (colorId && !current.colorAttributeId) colors.forEach((value) => { colorValues[value] = { attributeId: colorId! }; });
        // Fill values whose name exactly matches a Trendyol value. Nothing is saved until the user confirms.
        const norm = (value: string) => value.trim().toLocaleLowerCase("tr-TR");
        const autoFill = (values: string[], entries: Record<string, TyAttribute>, attributeId: number | null) => {
          if (!attributeId) return;
          const options = valuesByAttribute[attributeId] || [];
          values.forEach((value) => {
            if (entries[value]?.attributeValueIds?.length || entries[value]?.attributeValue) return;
            const match = options.find((option) => norm(option.name) === norm(value));
            if (match) entries[value] = { attributeId, attributeValueIds: [match.id] };
          });
        };
        autoFill(sizes, sizeValues, sizeId);
        autoFill(colors, colorValues, colorId);
        const webMeta = response.items.find((item) => /^web\s*color$/i.test(item.attribute.name.trim()) && !item.varianter && !item.slicer);
        let webId = current.webColorAttributeId || null;
        const webValues = { ...(current.webColorValues || {}) };
        if (!webId && webMeta && colors.length > 0) webId = webMeta.attribute.id;
        if (webId && colors.length > 0) autoFill(colors, webValues, webId);
        return { ...current, sizeAttributeId: sizeId, colorAttributeId: colorId, sizeValues, colorValues, ...(webId ? { webColorAttributeId: webId, webColorValues: webValues } : {}) };
      });
    } catch (error) {
      if (request !== attributeRequest.current) return;
      setAttributeState("error");
      setAttributeError(error instanceof Error ? error.message : "Kategori özellikleri alınamadı.");
    }
  }, []);

  const loadReferences = useCallback(async () => {
    const request = ++referenceRequest.current;
    setReferenceState("loading");
    setReferenceError("");
    try {
      const cats = await tyRequest<{ items: ReferenceItem[] }>("/reference?kind=categories");
      if (request !== referenceRequest.current) return;
      setRemoteCategories(cats.items);
      setReferenceState("ready");
      if (mappingRef.current?.categoryId) void loadCategoryAttributes(mappingRef.current.categoryId);
      else setAttributeState("idle");
    } catch (error) {
      if (request !== referenceRequest.current) return;
      setReferenceState("error");
      setReferenceError(error instanceof Error ? error.message : "Trendyol kategorileri alınamadı.");
    }
  }, [loadCategoryAttributes]);

  useEffect(() => {
    if (dashboard.settings.connectionCheckedAt && !referenceAttempted.current) {
      referenceAttempted.current = true;
      void loadReferences();
    }
  }, [dashboard.settings.connectionCheckedAt]);

  useEffect(() => {
    if (!mappingRef.current?.categoryId) setCategorySearch(dashboard.categories.find((item) => item.id === localCategoryId)?.name || "");
  }, [localCategoryId]);

  useEffect(() => () => {
    referenceRequest.current += 1;
    attributeRequest.current += 1;
    referenceAttempted.current = false;
  }, []);

  function selectLocalCategory(id: string) {
    if (busy || id === localCategoryId || (dirty && !window.confirm("Kaydedilmemiş değişiklikler silinecek. Kategori değiştirilsin mi?"))) return;
    attributeRequest.current += 1;
    setLocalCategoryId(id);
    const next = initialMapping(id);
    setMapping(next);
    setSavedSnapshot(JSON.stringify(next));
    setAttributes([]);
    setReferenceValues({});
    setAttributeError("");
    setAttributeState("idle");
    setSavedNotice("");
    setSaveError("");
    if (next?.categoryId && referenceState === "ready") void loadCategoryAttributes(next.categoryId);
  }
  function selectRemoteCategory(categoryId: number) {
    if (busy || !mapping || categoryId === mapping.categoryId || (dirty && !window.confirm("Kaydedilmemiş değişiklikler bu kategori seçimiyle sıfırlanacak. Devam edilsin mi?"))) return;
    attributeRequest.current += 1;
    const item = remoteCategories.find((cat) => cat.id === categoryId);
    setMapping({ ...mapping, categoryId, categoryName: item?.name || mapping.categoryName || "", attributes: [], sizeAttributeId: null, colorAttributeId: null, sizeValues: {}, colorValues: {} });
    setAttributes([]);
    setReferenceValues({});
    setAttributeError("");
    setAttributeState(categoryId ? "loading" : "idle");
    setSavedNotice("");
    setSaveError("");
    if (categoryId) void loadCategoryAttributes(categoryId);
  }
  async function save() {
    if (!mapping || !canSave) return;
    setBusy(true);
    setSaveError("");
    setSavedNotice("");
    try {
      const saved = await tyRequest<TyMapping>(`/mappings/${encodeURIComponent(localCategoryId)}`, { method: "PUT", body: jsonBody(mapping) });
      setMapping(saved);
      setSavedSnapshot(JSON.stringify(saved));
      setSavedNotice("Eşleştirme kaydedildi. Ürün yayınlanmadı.");
      refresh();
    } catch (error) { setSaveError(error instanceof Error ? error.message : "Eşleştirme kaydedilemedi."); }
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
  function setCustom(attribute: ReferenceAttribute, value: string) {
    if (!mapping) return;
    const filtered = mapping.attributes.filter((item) => item.attributeId !== attribute.attribute.id);
    if (value.trim()) filtered.push({ attributeId: attribute.attribute.id, attributeValue: value });
    setMapping({ ...mapping, attributes: filtered });
  }
  function updateDimension(name: "size" | "color", selectedId: number) {
    if (!mapping) return;
    const field = name === "size" ? "sizeAttributeId" : "colorAttributeId";
    const valuesField = name === "size" ? "sizeValues" : "colorValues";
    const previousId = mapping[field];
    if (previousId === (selectedId || null)) return;
    const values = name === "size" ? sizes : colors;
    const entries = selectedId ? Object.fromEntries(values.map((value) => [value, { attributeId: selectedId }])) : {};
    setMapping({ ...mapping, [field]: selectedId || null, [valuesField]: entries });
  }
  const selectedRemote = remoteCategories.find((item) => item.id === mapping?.categoryId);
  const selectedRemoteFilteredOut = !!mapping?.categoryId && !!selectedRemote && !filteredRemoteCategories.some((item) => item.id === selectedRemote.id);
  const savedRemoteName = mapping?.categoryName || (mapping?.categoryId ? `Trendyol kategori ID ${mapping.categoryId}` : "");
  const roleIds = new Set([sizes.length ? mapping?.sizeAttributeId : null, colors.length ? mapping?.colorAttributeId : null].filter((id): id is number => !!id));
  const webId = colors.length > 0 ? mapping?.webColorAttributeId || null : null;
  if (webId) roleIds.add(webId);
  const genericAttributes = attributes.filter((item) => !roleIds.has(item.attribute.id));
  const missingRequired = genericAttributes.filter((item) => item.required && !mapping?.attributes.some((value) => value.attributeId === item.attribute.id && (value.attributeValue?.trim() || value.attributeValueIds?.length)));
  const dimensionMissing = (values: string[], entries: Record<string, TyAttribute>, attributeId: number | null) => {
    if (!values.length) return 0;
    if (!attributeId) return values.length;
    const allowCustom = attributes.find((item) => item.attribute.id === attributeId)?.allowCustom || false;
    return values.filter((value) => {
      const entry = entries[value];
      return !entry || entry.attributeId !== attributeId || (!entry.attributeValueIds?.length && !(allowCustom && entry.attributeValue?.trim()));
    }).length;
  };
  const missingDimensions = mapping ? dimensionMissing(sizes, mapping.sizeValues, mapping.sizeAttributeId) + dimensionMissing(colors, mapping.colorValues, mapping.colorAttributeId) + (webId ? dimensionMissing(colors, mapping.webColorValues || {}, webId) : 0) : 0;
  const dimensionsLoading = referenceState !== "ready" || attributeState === "loading" || attributeState === "error";
  const canSave = !!mapping?.categoryId && referenceState === "ready" && attributeState === "ready" && !busy && missingRequired.length === 0 && missingDimensions === 0;
  const savedMappings = dashboard.categories.map((category) => {
    const saved = dashboard.mappings.find((item) => item.localCategoryId === category.id);
    return saved ? { category, mapping: saved } : null;
  }).filter((item): item is { category: (typeof dashboard.categories)[number]; mapping: TyMapping } => !!item);
  return <div className="space-y-4">
    <header className="rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-900 to-zinc-950 p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-xl"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-amber-400">HANK × Trendyol</p><h2 className="mt-1 text-lg font-semibold text-zinc-100">Kategori eşleştirmeleri</h2><p className="mt-1 text-xs leading-5 text-zinc-400">Önce HANK kategorisini, ardından Trendyol’daki en alt kategori yolunu seçin. Beden ve renkleri tek tek eşleştirin.</p></div>
        <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-[11px] text-zinc-400"><span className={`size-1.5 rounded-full ${referenceState === "ready" ? "bg-emerald-400" : referenceState === "error" ? "bg-rose-400" : "bg-amber-400"}`} />{referenceState === "ready" ? "Referanslar hazır" : referenceState === "loading" ? "Referanslar yükleniyor" : referenceState === "error" ? "Referans hatası" : "Bağlantı bekleniyor"}</div>
      </div>
    </header>
    {savedMappings.length > 0 && <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Kayıtlı eşleştirmeler</h3><span className="text-[11px] text-zinc-600">{savedMappings.length} kategori</span></div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{savedMappings.map(({ category, mapping: saved }) => <button type="button" key={category.id} disabled={busy} onClick={() => selectLocalCategory(category.id)} className={`min-w-0 rounded-xl border p-3 text-left transition-colors hover:border-zinc-600 disabled:cursor-not-allowed disabled:opacity-50 ${category.id === localCategoryId ? "border-amber-500/40 bg-amber-500/[.06]" : "border-zinc-800 bg-zinc-950/60"}`}>
        <span className="flex items-center justify-between gap-2"><strong className="truncate text-xs text-zinc-200">{category.name}</strong>{category.id === localCategoryId && dirty ? <span className="shrink-0 text-[10px] text-amber-300">Kaydedilmedi</span> : <Check size={13} className="shrink-0 text-emerald-500" />}</span>
        <span className="mt-1 block truncate text-[11px] text-zinc-500">{saved.categoryName || `Trendyol kategori ID ${saved.categoryId}`}</span>
        <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-zinc-500"><span>{Object.keys(saved.sizeValues || {}).length} beden</span><span>{Object.keys(saved.colorValues || {}).length} renk</span><span>{saved.attributes.length} özellik</span></span>
      </button>)}</div>
    </section>}
    {!dashboard.categories.length && <Notice tone="warning">Yerel kategori verisi henüz bulunmuyor.</Notice>}
    {referenceState === "error" && <ErrorRetry message={referenceError} onRetry={() => void loadReferences()} busy={false} />}
    {referenceState === "idle" && <Notice>Trendyol referansları, bağlantı doğrulandıktan sonra otomatik yüklenir. Önce bağlantı kontrolünü tamamlayın.</Notice>}
    {referenceState === "loading" && <LoadingRows count={2} />}
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
      <Field label="HANK Yerel Kategorisi"><Select aria-label="HANK Yerel Kategorisi" value={localCategoryId} disabled={busy} onChange={(event) => selectLocalCategory(event.target.value)}><option value="">Kategori Seçin</option>{dashboard.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></Field>
      {dirty && <div className="flex items-end"><span className="rounded-lg border border-amber-900/50 bg-amber-950/20 px-3 py-2.5 text-[11px] text-amber-200">Kaydedilmemiş düzenleme</span></div>}
    </div>
    {mapping && <>
      <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4 sm:p-5">
        <div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-amber-400">Eşleştirme adımı</p><h3 className="mt-1 text-sm font-semibold text-white">{activeCategory?.name || "Kategori"} eşleştirmesi</h3><p className="mt-1 text-xs leading-5 text-zinc-500">Buradaki kayıt yalnızca kategori eşleştirmesini kaydeder. Ürün Trendyol’da yayınlanmaz.</p></div>
        {saveError && <Notice tone="error">{saveError}</Notice>}
        {savedNotice && <Notice tone="success">{savedNotice}</Notice>}
        <div className="space-y-2">
          <Field label="Trendyol yaprak kategorisi" hint="Yalnızca en alt kategori yolunu seçin. Arama, kategori yolunun tamamında yapılır.">
            <div className="relative"><Search size={15} className="pointer-events-none absolute left-3 top-3 text-zinc-500" /><Input aria-label="Trendyol Kategorilerinde Ara" value={categorySearch} onChange={(event) => setCategorySearch(event.target.value)} placeholder="Kategori yolunda ara" className="pl-9" disabled={referenceState !== "ready" || busy} /></div>
            <div className="relative mt-2"><Select aria-label="Trendyol Yaprak Kategorisi" value={mapping.categoryId || ""} onChange={(event) => selectRemoteCategory(Number(event.target.value))} disabled={referenceState !== "ready" || busy}>
              <option value="">Yaprak kategori seçin</option>
              {mapping.categoryId && (!selectedRemote || selectedRemoteFilteredOut) && <option value={mapping.categoryId}>{selectedRemote?.name || savedRemoteName} · kayıtlı seçim</option>}
              {filteredRemoteCategories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </Select><ChevronDown size={14} className="pointer-events-none absolute right-3 top-3 text-zinc-500" /></div>
          </Field>
          {mapping.categoryId > 0 && <p className="break-words text-[11px] text-zinc-500">Seçili Trendyol yolu: <span className="text-zinc-300">{selectedRemote?.name || savedRemoteName}</span></p>}
          {referenceState === "ready" && !filteredRemoteCategories.length && <p className="text-[11px] text-zinc-500">Bu aramayla eşleşen yaprak kategori bulunamadı.</p>}
        </div>
        <section className="space-y-3 border-t border-zinc-800 pt-4">
          <div><h4 className="text-xs font-bold uppercase tracking-wider text-zinc-300">Beden ve renk varyantları</h4><p className="mt-1 text-[11px] leading-5 text-zinc-500">Beden alanında yalnızca varyant seçiciler, renk alanında yalnızca dilimleyiciler gösterilir. Kategori seçilene kadar bu alanları inceleyebilirsiniz. Beyan edilen değerler ürün varyantı oluşturmaz.</p></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={`Beden alanı · ${sizes.length} yerel değer`}><Select aria-label="Beden Özelliği" value={mapping.sizeAttributeId || ""} disabled={attributeState !== "ready" || busy || sizes.length === 0} onChange={(event) => updateDimension("size", Number(event.target.value))}><option value="">Beden alanı seçin</option>{attributes.filter((item) => item.varianter).map((item) => <option key={item.attribute.id} value={item.attribute.id}>{item.attribute.name}</option>)}</Select></Field>
            <Field label={`Renk alanı · ${colors.length} yerel değer`}><Select aria-label="Renk Özelliği" value={mapping.colorAttributeId || ""} disabled={attributeState !== "ready" || busy || colors.length === 0} onChange={(event) => updateDimension("color", Number(event.target.value))}><option value="">Renk alanı seçin</option>{attributes.filter((item) => item.slicer).map((item) => <option key={item.attribute.id} value={item.attribute.id}>{item.attribute.name}</option>)}</Select></Field>
          </div>
          {attributeState === "ready" && sizes.length > 0 && !attributes.some((item) => item.varianter) && <p className="text-[11px] leading-5 text-amber-200">Bu Trendyol kategorisi beden varyantı sunmuyor. Bedenleri ayrı ayrı eşleştirmek için uygun bir Trendyol kategorisi seçin.</p>}
          {attributeState === "ready" && colors.length > 0 && !attributes.some((item) => item.slicer) && <p className="text-[11px] leading-5 text-amber-200">Bu Trendyol kategorisi renk varyantı sunmuyor. Renkleri ayrı ayrı eşleştirmek için uygun bir Trendyol kategorisi seçin.</p>}
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <div className="min-w-0"><p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Yerel bedenler</p><div className="flex flex-wrap gap-1.5">{sizes.length ? sizes.map((value) => <span key={value} className="max-w-full break-words rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300">{value}</span>) : <span className="text-[11px] text-zinc-600">Yok</span>}</div></div>
            <div className="min-w-0"><p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Yerel renkler</p><div className="flex flex-wrap gap-1.5">{colors.length ? colors.map((value) => <span key={value} className="max-w-full break-words rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300">{value}</span>) : <span className="text-[11px] text-zinc-600">Yok</span>}</div></div>
          </div>
          {sizes.length > 0 && mapping.sizeAttributeId && <DimensionMap title="Beden eşleştirmeleri" role="size" values={sizes} entries={mapping.sizeValues} options={referenceValues[mapping.sizeAttributeId] || []} attributeId={mapping.sizeAttributeId} allowCustom={attributes.find((item) => item.attribute.id === mapping.sizeAttributeId)?.allowCustom || false} dimensionsLoading={dimensionsLoading} busy={busy} onChange={(values) => setMapping({ ...mapping, sizeValues: values })} />}
          {colors.length > 0 && mapping.colorAttributeId && <DimensionMap title="Renk eşleştirmeleri" role="color" values={colors} entries={mapping.colorValues} options={referenceValues[mapping.colorAttributeId] || []} attributeId={mapping.colorAttributeId} allowCustom={attributes.find((item) => item.attribute.id === mapping.colorAttributeId)?.allowCustom || false} dimensionsLoading={dimensionsLoading} busy={busy} onChange={(values) => setMapping({ ...mapping, colorValues: values })} />}
          {colors.length > 0 && webId && <DimensionMap title="Web Color eşleştirmeleri" role="color" values={colors} entries={mapping.webColorValues || {}} options={referenceValues[webId] || []} attributeId={webId} allowCustom={attributes.find((item) => item.attribute.id === webId)?.allowCustom || false} dimensionsLoading={dimensionsLoading} busy={busy} onChange={(values) => setMapping({ ...mapping, webColorAttributeId: webId, webColorValues: values })} />}
          {sizes.length === 0 && colors.length === 0 && <p className="rounded-lg bg-zinc-900/70 px-3 py-2.5 text-[11px] text-zinc-500">Bu yerel kategoride mevcut beden veya renk yok. Olmayan değerler için eşleştirme oluşturulmaz.</p>}
          {attributeState === "idle" && <p className="text-[11px] text-zinc-500">Trendyol yaprak kategorisi seçilince uygun beden ve renk alanları burada açılır.</p>}
          {attributeState === "loading" && <LoadingRows count={1} />}
          {attributeState === "error" && <ErrorRetry message={attributeError} onRetry={() => mapping.categoryId && void loadCategoryAttributes(mapping.categoryId)} busy={false} />}
        </section>
        {attributes.length > 0 && <div className="space-y-3 border-t border-zinc-800 pt-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Diğer kategori özellikleri</h4>
          {genericAttributes.length ? genericAttributes.map((item) => {
          const assigned = mapping.attributes.find((attr) => attr.attributeId === item.attribute.id);
          const choice = assigned?.attributeValueIds?.[0]?.toString() || "";
          return <Field key={item.attribute.id} label={`${item.attribute.name}${item.required ? " · Zorunlu" : ""}`} hint={item.allowCustom ? "Özel metin yalnızca Trendyol izin verdiğinde kabul edilir." : "Yalnızca Trendyol referans değerlerinden seçin."}>
            {item.allowMultipleAttributeValues ? <Select multiple aria-label={`${item.attribute.name} Özellik Değerleri`} value={assigned?.attributeValueIds?.map(String) || []} onChange={(event) => {
              const ids = Array.from(event.target.selectedOptions).map((option) => Number(option.value));
              const rest = mapping.attributes.filter((attr) => attr.attributeId !== item.attribute.id);
              if (ids.length) rest.push({ attributeId: item.attribute.id, attributeValueIds: ids });
              setMapping({ ...mapping, attributes: rest });
            }} disabled={busy} className="min-h-24 py-2">
              {(referenceValues[item.attribute.id] || []).map((value) => <option key={value.id} value={value.id}>{value.name}</option>)}
            </Select> : <Select aria-label={`${item.attribute.name} Özellik Değeri`} value={choice} disabled={busy} onChange={(event) => setRequired(item, event.target.value)}>
              <option value="">{item.required ? "Zorunlu değer seçin" : "Değer seçin"}</option>
              {(referenceValues[item.attribute.id] || []).map((value) => <option key={value.id} value={value.id}>{value.name}</option>)}
            </Select>}
            {item.allowCustom && <Input aria-label={`${item.attribute.name} Özel Değer`} value={assigned?.attributeValue || ""} disabled={busy} onChange={(event) => setCustom(item, event.target.value)} placeholder="İzin verilen özel değer" />}
          </Field>;
          }) : <p className="text-xs text-zinc-500">Beden ve renk dışında ek kategori özelliği bulunmuyor.</p>}
        </div>}
        {missingRequired.length > 0 && <Notice tone="warning">Zorunlu alanları tamamlayın: {missingRequired.map((item) => item.attribute.name).join(", ")}</Notice>}
        {missingDimensions > 0 && <Notice tone="warning">{missingDimensions} yerel beden veya renk değerinin eşleştirmesi eksik.</Notice>}
        <div className="flex flex-col-reverse gap-3 border-t border-zinc-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] leading-5 text-zinc-500">Kaydetmek yayına göndermez. Değişiklikler yalnızca bu yerel kategori için saklanır.</p>
          <Button variant="primary" onClick={() => void save()} disabled={!canSave}><Save size={14} />{busy ? "Kaydediliyor" : "Eşleştirmeyi Kaydet"}</Button>
        </div>
      </section>
    </>}
  </div>;
}

function DimensionMap({ title, role, values, entries, options, attributeId, allowCustom, dimensionsLoading, busy, onChange }: {
  title: string;
  role: "size" | "color";
  values: string[];
  entries: Record<string, TyAttribute>;
  options: ReferenceItem[];
  attributeId: number | null;
  allowCustom: boolean;
  dimensionsLoading: boolean;
  busy: boolean;
  onChange: (value: Record<string, TyAttribute>) => void;
}) {
  const normalize = (value: string) => value.trim().toLocaleLowerCase("tr-TR");
  if (!values.length) return <div className="rounded-xl border border-dashed border-zinc-800 px-3 py-3 text-xs text-zinc-500">Bu kategoride kayıtlı {role === "size" ? "beden" : "renk"} değeri yok.</div>;
  const exactOption = (value: string) => options.find((option) => normalize(option.name) === normalize(value));
  return <section className="space-y-2.5 border-t border-zinc-800 pt-4">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><h4 className="text-xs font-bold text-zinc-200">{title} <span className="font-normal text-zinc-500">({values.length})</span></h4><span className="text-[10px] text-zinc-600">Her satır ayrı eşleştirilir</span></div>
    {values.map((value) => {
      const entry = entries[value];
      const exact = exactOption(value);
      return <div key={value} className="grid min-w-0 gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/40 p-2.5 sm:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] sm:items-center">
        <span className="min-w-0 break-words text-xs font-semibold text-zinc-200">{value}</span>
        <div className="grid min-w-0 gap-2">
          <Select aria-label={`${title} ${value} Trendyol Değeri`} disabled={!attributeId || dimensionsLoading || busy} value={String(entry?.attributeValueIds?.[0] || "")} onChange={(event) => onChange({ ...entries, [value]: event.target.value ? { attributeId: attributeId!, attributeValueIds: [Number(event.target.value)] } : { attributeId: attributeId! } })}>
            <option value="">{options.length ? "Trendyol karşılığını seçin" : "Bu alan için değer yok"}</option>
            {options.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </Select>
          {allowCustom && attributeId && <Input aria-label={`${title} ${value} Özel Değeri`} disabled={busy || dimensionsLoading} value={entry?.attributeValue || ""} onChange={(event) => onChange({ ...entries, [value]: event.target.value ? { attributeId, attributeValue: event.target.value } : { attributeId } })} placeholder="İzin verilen özel değer" />}
          {exact && attributeId && !entry?.attributeValueIds?.length && <button type="button" disabled={busy || dimensionsLoading} onClick={() => onChange({ ...entries, [value]: { attributeId, attributeValueIds: [exact.id] } })} className="justify-self-start text-left text-[11px] font-medium text-amber-300 underline decoration-amber-300/30 underline-offset-4 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-50">Aynı adlı değeri seç: {exact.name}</button>}
        </div>
      </div>;
    })}
  </section>;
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
      {message && <Notice tone={message.includes("kaydedilemedi") || message.includes("alınamadı") || message.includes("geçersiz") || message.includes("Hata") ? "error" : "neutral"}>{message}</Notice>}
      <div className="flex flex-wrap justify-end gap-2"><Button onClick={()=>{setRule(freshRule());setDeleteId(null);setPreview(null);setMessage("");}}>Formu Temizle</Button><Button variant="primary" onClick={() => { setDeleteId(null); void getPreview(); }} disabled={busy}><Save size={14} />Kuralı Önizle ve Kaydet</Button></div>
      <p className="text-[11px] text-zinc-500">Kural adı, kapsam ve yüzdeyi doldurup "Kuralı Önizle ve Kaydet" düğmesine basın. Açılan pencerede "Önizlemeyi Onayla ve Kaydet" ile kural aşağıdaki listeye eklenir.</p>
      <p className="text-[11px] text-zinc-600">Örnek: 1.000 TL + %25 + 50 TL = 1.300 TL yuvarlama öncesi.</p>
    </section>
    <section className="space-y-2"><h3 className="text-sm font-semibold text-zinc-200">Kayıtlı Kurallar</h3>{dashboard.rules.length ? dashboard.rules.map((item) => <article key={item.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950/50 p-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><strong className="break-words text-sm text-zinc-100">{item.name || "Adsız Kural"}</strong><p className="mt-1 text-[11px] text-zinc-500">{item.scope === "general" ? "Genel" : item.scope === "category" ? "Kategori" : "Ürün"} · Öncelik {item.priority} · %{item.percent} · {item.fixed} TL</p></div><div className="flex flex-wrap gap-2"><Button onClick={()=>{setRule({...item});setDeleteId(null);setPreview(null);}}>Düzenle</Button><Button variant="danger" onClick={() => { setDeleteId(item.id); void getPreview(true, item.id); }} disabled={busy}><Trash2 size={14} />Silme Önizlemesi</Button></div></article>) : <div className="rounded-xl border border-dashed border-zinc-700 p-6 text-center text-xs text-zinc-500">Henüz fiyat kuralı yok. Ürün baz fiyatı tüm varyantlarda ortak olmalıdır.</div>}</section>
    {preview && <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4"><section role="dialog" aria-modal="true" aria-labelledby="rule-preview-title" className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-zinc-700 bg-zinc-950 sm:rounded-2xl"><header className="flex items-center justify-between border-b border-zinc-800 p-4"><h3 id="rule-preview-title" className="font-semibold text-white">Fiyat Kuralı Etki Önizlemesi</h3><button type="button" aria-label="Önizlemeyi Kapat" onClick={() => setPreview(null)} className="size-9 rounded-lg border border-zinc-700 text-zinc-300">×</button></header><div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
      {preview.errors.length ? <Notice tone="error">{preview.errors.join(" · ")}</Notice> : <Notice tone="warning">Bu onay yalnızca kuralı kaydeder. Web sitesi fiyatı değiştirilmez.</Notice>}
      {preview.items.map((item) => <article key={item.productId} className="rounded-lg border border-zinc-800 p-3"><strong className="text-sm text-zinc-200">{item.name}</strong><p className="mt-1 text-xs text-zinc-400">Eski Kanal Fiyatı {Number(item.sitePrice).toLocaleString("tr-TR")} TL · Yeni Fiyat {item.salePrice == null ? "-" : `${item.salePrice.toLocaleString("tr-TR")} TL`}</p>{item.errors.map((error) => <p key={error} className="mt-1 text-xs text-rose-300">{error}</p>)}</article>)}
    </div><footer className="flex flex-col-reverse gap-2 border-t border-zinc-800 p-4 sm:flex-row sm:justify-end"><Button onClick={() => setPreview(null)}>Vazgeç</Button><Button variant="primary" onClick={() => void saveRule()} disabled={busy || !!preview.errors.length || preview.items.some((item) => !!item.errors.length)}>{deleteId ? "Önizlemeyi Onayla ve Sil" : "Önizlemeyi Onayla ve Kaydet"}</Button></footer></section></div>}
  </div>;
}
