import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesAdminProductSearch } from "../client/src/components/admin/adminProductSearch";

test("admin product and inventory search match parent and variant SKUs", () => {
  const product = { name: "HANK Atlet", sku: "203" };
  assert.equal(matchesAdminProductSearch("203", product), true);
  assert.equal(matchesAdminProductSearch("  203-m  ", product, ["203-M", "203-L"]), true);
  assert.equal(matchesAdminProductSearch("atlet", product), true);
  assert.equal(matchesAdminProductSearch("İ", { name: "SİYAH" }), true);
  assert.equal(matchesAdminProductSearch("stk3", product, ["203-M"]), false);
  assert.equal(matchesAdminProductSearch("  ", product), true);
  assert.equal(matchesAdminProductSearch("custom-blue", product, ["CUSTOM-BLUE"]), true);
  assert.equal(matchesAdminProductSearch("fit203", { name: "Atlet", sku: "FIT203" }), true);
  assert.equal(matchesAdminProductSearch("203", { name: "Atlet" }, [], ["203"]), true);
});

test("admin search tolerates missing product data", () => {
  assert.equal(matchesAdminProductSearch("203", { sku: null, name: undefined }, [null]), false);
  assert.equal(matchesAdminProductSearch("", {}), true);
});
