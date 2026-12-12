import { test } from "node:test";
import assert from "node:assert/strict";
import { InMemoryReceiptStore } from "../src/receiptStore.ts";
import { getVerification } from "../src/tools.ts";
import { clearReceipt } from "./helpers.ts";

const NOW = 1_000_000;
const TEAM = "team-madurai";

test("get_verification returns CLEAR for a live, unused receipt of this tenant", async () => {
  const store = new InMemoryReceiptStore();
  const r = clearReceipt("Hall B has 80 seats.", { now: () => NOW, ttlSeconds: 3600 })!;
  await store.put(r);
  const out = await getVerification({ receiptId: r.receiptId }, store, NOW + 10, TEAM);
  assert.equal(out.verdict, "CLEAR");
  assert.equal(out.receiptId, r.receiptId);
});

test("get_verification HOLDs an unknown receipt id", async () => {
  const store = new InMemoryReceiptStore();
  const out = await getVerification({ receiptId: "nope" }, store, NOW, TEAM);
  assert.equal(out.verdict, "HOLD");
  assert.equal(out.reason, "no_receipt");
});

test("get_verification HOLDs an expired receipt", async () => {
  const store = new InMemoryReceiptStore();
  const r = clearReceipt("Entry is free.", { now: () => NOW, ttlSeconds: 60 })!;
  await store.put(r);
  const out = await getVerification({ receiptId: r.receiptId }, store, NOW + 61, TEAM);
  assert.equal(out.verdict, "HOLD");
  assert.equal(out.reason, "expired");
});

test("get_verification HOLDs a used receipt", async () => {
  const store = new InMemoryReceiptStore();
  const r = clearReceipt("Entry is free.", { now: () => NOW, ttlSeconds: 3600 })!;
  await store.put(r);
  await store.markUsed(r.receiptId, { sha: r.textSha256, team: TEAM, issuer: "prod", nowSec: NOW + 1 });
  const out = await getVerification({ receiptId: r.receiptId }, store, NOW + 2, TEAM);
  assert.equal(out.verdict, "HOLD");
  assert.equal(out.reason, "already_used");
});
