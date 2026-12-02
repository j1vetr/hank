import { test } from "node:test";
import assert from "node:assert/strict";
import { credentialStorageReady, encryptCredentials, decryptCredentials } from "./trendyol/credentialCrypto";

const key = "fixture-encryption-key-not-a-real-secret-123";
test("Trendyol credentials use randomized authenticated encryption", () => {
  const value = { apiKey: "fixture-api-key", apiSecret: "fixture-api-secret", webhookKey: "fixture-hook-key" };
  const one = encryptCredentials(value, key), two = encryptCredentials(value, key);
  assert.notEqual(one, two);
  assert(!one.includes(value.apiKey) && !one.includes(value.apiSecret));
  assert.deepEqual(decryptCredentials(one, key), value);
  assert.throws(() => decryptCredentials(one, "another-fixture-encryption-key-123456"));
  const pieces = one.split(".");
  pieces[3] = Buffer.from("tampered ciphertext").toString("base64");
  assert.throws(() => decryptCredentials(pieces.join("."), key));
});
test("Trendyol credential storage rejects missing and short encryption keys", () => {
  assert.equal(credentialStorageReady(""), false);
  assert.equal(credentialStorageReady("short"), false);
  assert.equal(credentialStorageReady(key), true);
  assert.throws(() => encryptCredentials({ apiKey: "a", apiSecret: "b" }, ""));
  assert.throws(() => decryptCredentials("invalid", key));
});
