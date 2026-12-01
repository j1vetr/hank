import { test } from "node:test";
import assert from "node:assert/strict";
import { isProductOutOfStock } from "../shared/productAvailability";

test("listing cards use server stock totals without treating unknown inventory as sold out", () => {
  assert.equal(isProductOutOfStock({ stockQuantity: 0 }), true);
  assert.equal(isProductOutOfStock({ stockQuantity: 5 }), false);
  assert.equal(isProductOutOfStock({}), false);
  assert.equal(isProductOutOfStock({ stockQuantity: NaN }), false);
  assert.equal(isProductOutOfStock({ isArchived: true }), true);
});

test("variant fallback checks only sellable variants and mixed sizes", () => {
  assert.equal(isProductOutOfStock({ variants: [] }), true);
  assert.equal(isProductOutOfStock({ variants: [{ stock: 0 }, { stock: 3 }] }), false);
  assert.equal(isProductOutOfStock({ variants: [{ stock: 0 }, { stock: 0 }] }), true);
  assert.equal(isProductOutOfStock({ variants: [{ stock: 3, isActive: false }] }), true);
  assert.equal(isProductOutOfStock({ variants: [{ stock: 0, isActive: true }, { stock: 8, isActive: false }] }), true);
});
