import type { TyAttribute, TyMapping } from "../../shared/trendyol";
import { TyError } from "./domain";

type Metadata = {
  attribute: { id: number; name: string };
  required?: boolean;
  varianter?: boolean;
  slicer?: boolean;
  allowCustom?: boolean;
  allowMultipleAttributeValues?: boolean;
};

/** Validate saved mappings before they can reach the transfer queue. */
export function validateMapping(mapping: TyMapping, metadata: Metadata[]) {
  const byId = new Map(metadata.map(item => [item.attribute.id, item]));
  if (mapping.sizeAttributeId && !byId.get(mapping.sizeAttributeId)?.varianter) {
    throw new TyError("Beden için kategorinin varyant özelliğini seçin.");
  }
  if (mapping.colorAttributeId && !byId.get(mapping.colorAttributeId)?.slicer) {
    throw new TyError("Renk için kategorinin renk ayırıcı özelliğini seçin.");
  }
  if (mapping.sizeAttributeId && mapping.sizeAttributeId === mapping.colorAttributeId) {
    throw new TyError("Beden ve renk aynı özellik olamaz.");
  }
  const webId = mapping.webColorAttributeId || null;
  const webValues = mapping.webColorValues || {};
  if (webId && (!byId.has(webId) || webId === mapping.sizeAttributeId || webId === mapping.colorAttributeId)) {
    throw new TyError("Web Color özelliği bu Trendyol kategorisine ait değil.");
  }
  if (!webId && Object.keys(webValues).length) throw new TyError("Web Color özelliğini seçin.");
  function validateValue(value: TyAttribute) {
    const meta = byId.get(value.attributeId);
    if (!meta) throw new TyError("Seçilen özellik Trendyol kategorisine ait değil.");
    const ids = value.attributeValueIds || [];
    const custom = !!value.attributeValue?.trim();
    if ((!ids.length && !custom) || (ids.length && custom)) {
      throw new TyError(`${meta.attribute.name} için tek bir değer biçimi seçin.`);
    }
    if (custom && !meta.allowCustom) throw new TyError(`${meta.attribute.name} için listeden değer seçin.`);
    if (ids.length > 1 && !meta.allowMultipleAttributeValues) {
      throw new TyError(`${meta.attribute.name} tek değer alabilir.`);
    }
    if (new Set(ids).size !== ids.length) throw new TyError("Özellik değerleri yinelenemez.");
  }
  const generic = new Set<number>();
  for (const value of mapping.attributes) {
    if (generic.has(value.attributeId)) throw new TyError("Aynı özellik birden fazla kez tanımlanamaz.");
    generic.add(value.attributeId);
    // Older screens also stored dimension defaults. Per-variant mappings take precedence.
    if (value.attributeId !== mapping.sizeAttributeId && value.attributeId !== mapping.colorAttributeId && value.attributeId !== webId) validateValue(value);
  }
  for (const [attributeId, values, label] of [
    [mapping.sizeAttributeId, mapping.sizeValues, "Beden"],
    [mapping.colorAttributeId, mapping.colorValues, "Renk"],
    [webId, webValues, "Web Color"],
  ] as const) {
    if (Object.keys(values).length && !attributeId) throw new TyError(`${label} özelliğini seçin.`);
    for (const [name, value] of Object.entries(values)) {
      if (!name.trim()) throw new TyError(`${label} değeri boş olamaz.`);
      if (value.attributeId !== attributeId) throw new TyError(`${label} değerinin özellik kimliği uyuşmuyor.`);
      validateValue(value);
    }
  }
  for (const meta of metadata) {
    if (!meta.required) continue;
    if (meta.attribute.id === mapping.sizeAttributeId) {
      if (!Object.keys(mapping.sizeValues).length) throw new TyError("Zorunlu beden değerlerini eşleştirin.");
    } else if (meta.attribute.id === mapping.colorAttributeId) {
      if (!Object.keys(mapping.colorValues).length) throw new TyError("Zorunlu renk değerlerini eşleştirin.");
    } else if (meta.attribute.id === webId) {
      if (!Object.keys(webValues).length) throw new TyError("Zorunlu Web Color değerlerini eşleştirin.");
    } else if (!generic.has(meta.attribute.id)) {
      throw new TyError(`Zorunlu özellik eksik: ${meta.attribute.name}`);
    }
  }
}
