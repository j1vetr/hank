import test from "node:test";
import assert from "node:assert/strict";
import type { TyMapping } from "../shared/trendyol";
import { validateMapping } from "./trendyol/mappingValidation";

const metadata = [
  { attribute: { id: 293, name: "Beden" }, required: true, varianter: true },
  { attribute: { id: 47, name: "Renk" }, required: true, slicer: true, allowCustom: true },
  { attribute: { id: 88, name: "Cinsiyet" }, required: true },
];
const mapping = (): TyMapping => ({
  localCategoryId: "local", categoryId: 2, categoryName: "Giyim / Tişört",
  attributes: [{ attributeId: 88, attributeValueIds: [10] }],
  sizeAttributeId: 293, colorAttributeId: 47,
  sizeValues: { M: { attributeId: 293, attributeValueIds: [1] } },
  colorValues: { Siyah: { attributeId: 47, attributeValue: "Siyah" } },
});
test("manual category mapping accepts separate size and color values", () => {
  assert.doesNotThrow(() => validateMapping(mapping(), metadata));
});
test("category changes cannot retain dimensions from the previous category", () => {
  assert.throws(() => validateMapping(mapping(), []), /Beden/);
});
test("changing dimension ids cannot retain stale value attribute ids", () => {
  const value = mapping();
  value.sizeValues.M.attributeId = 47;
  assert.throws(() => validateMapping(value, metadata), /kimliği/);
});
test("empty dimension values and unsupported custom values are rejected", () => {
  const value = mapping();
  value.sizeValues.M = { attributeId: 293 };
  assert.throws(() => validateMapping(value, metadata), /değer biçimi/);
  value.sizeValues.M.attributeValue = "M";
  assert.throws(() => validateMapping(value, metadata), /listeden/);
});
test("required category characteristics cannot be silently omitted", () => {
  const value = mapping();
  value.attributes = [];
  assert.throws(() => validateMapping(value, metadata), /Cinsiyet/);
  value.attributes = mapping().attributes;
  value.sizeValues = {};
  assert.throws(() => validateMapping(value, metadata), /beden/);
});
test("dimensions use the roles permitted by Trendyol metadata", () => {
  const value = mapping();
  value.sizeAttributeId = 88;
  assert.throws(() => validateMapping(value, metadata), /varyant/);
  value.sizeAttributeId = 293;
  value.colorAttributeId = 88;
  assert.throws(() => validateMapping(value, metadata), /renk ayırıcı/);
});
test("dimension values cannot be saved without an attribute", () => {
  const value = mapping();
  value.sizeAttributeId = null;
  assert.throws(() => validateMapping(value, metadata), /Beden özelliğini/);
});
test("ambiguous and duplicate selections are rejected", () => {
  const value = mapping();
  value.colorValues.Siyah.attributeValueIds = [2];
  assert.throws(() => validateMapping(value, metadata), /değer biçimi/);
  const duplicate = mapping();
  duplicate.attributes.push(duplicate.attributes[0]);
  assert.throws(() => validateMapping(duplicate, metadata), /birden fazla/);
});

test("Web Color is mapped per local color and required when the category demands it", () => {
  const meta = [...metadata, { attribute: { id: 348, name: "Web Color" }, required: true }];
  const value = mapping();
  assert.throws(() => validateMapping(value, meta), /Web Color/);
  value.webColorAttributeId = 348;
  value.webColorValues = { Siyah: { attributeId: 348, attributeValueIds: [7] } };
  assert.doesNotThrow(() => validateMapping(value, meta));
  value.webColorValues.Siyah.attributeId = 47;
  assert.throws(() => validateMapping(value, meta), /kimliği/);
});
