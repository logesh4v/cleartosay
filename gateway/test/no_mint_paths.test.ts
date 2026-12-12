// B1: prove no agent-reachable gateway tool can create a receipt. The two tools
// the agent can call through the gateway are get_verification and publish_post.
// Neither has a store.put path. This wraps the store so any put is a hard test
// failure, then runs the full CLEAR -> verify -> publish happy path and asserts
// put was never called by the tools. The only put in the system is cts-check's.

import { test } from "node:test";
import assert from "node:assert/strict";
import { InMemoryReceiptStore } from "../src/receiptStore.ts";
import type { ReceiptStore, MarkExpectation } from "../src/receiptStore.ts";
import type { Receipt } from "../../verifier/src/receipt.ts";
import { getVerification, publishPost } from "../src/tools.ts";
import { clearReceipt, countingDeliver } from "./helpers.ts";

const TEAM = "team-madurai";
const NOW = 2_000_000;
const now = () => NOW;

// A store whose put() fails the test if a gateway tool ever calls it. The
// receipt is seeded directly into the inner map via the real put at setup time;
// the guard only watches calls made by the tools under test.
class NoPutDuringToolsStore implements ReceiptStore {
  guard = false;
  putCalls = 0;
  private inner = new InMemoryReceiptStore();
  async seed(r: Receipt) { await this.inner.put(r); }
  async put(r: Receipt) { this.putCalls++; if (this.guard) throw new Error("a gateway tool attempted store.put"); return this.inner.put(r); }
  get(id: string) { return this.inner.get(id); }
  markUsed(id: string, e: MarkExpectation) { return this.inner.markUsed(id, e); }
}

test("get_verification and publish_post never write a receipt", async () => {
  const store = new NoPutDuringToolsStore();
  const d = countingDeliver();
  const text = "Hall B has 80 seats.";
  const r = clearReceipt(text, { now, ttlSeconds: 3600 })!;
  await store.seed(r); // the ONLY put, done at setup (stands in for cts-check)
  store.guard = true; // from here, any put is a failure

  const v = await getVerification({ receiptId: r.receiptId }, store, NOW + 1, TEAM);
  assert.equal(v.verdict, "CLEAR");

  const p = await publishPost({ receiptId: r.receiptId, text }, { store, deliver: d.deliver, expectedTeam: TEAM, now });
  assert.equal(p.published, true);
  assert.equal(p.delivered, true);

  assert.equal(store.putCalls, 0, "no gateway tool called put; the only receipt was the setup seed (cts-check's job)");
});

test("publishing text that was never CLEARed has no receipt to consume", async () => {
  // There is no store.put the attacker can reach: without a prior cts-check
  // CLEAR, the receipt simply does not exist, so publish refuses.
  const store = new NoPutDuringToolsStore();
  store.guard = true;
  const d = countingDeliver();
  const p = await publishPost(
    { receiptId: "forged-id", text: "Unchecked claim." },
    { store, deliver: d.deliver, expectedTeam: TEAM, now },
  );
  assert.equal(p.published, false);
  assert.equal(p.reason, "no_receipt");
  assert.equal(d.calls, 0);
  assert.equal(store.putCalls, 0);
});
