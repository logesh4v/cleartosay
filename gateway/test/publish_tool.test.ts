import { test } from "node:test";
import assert from "node:assert/strict";
import { InMemoryReceiptStore } from "../src/receiptStore.ts";
import { publishPost } from "../src/tools.ts";
import { clearReceipt, countingDeliver } from "./helpers.ts";

const NOW = 2_000_000;
const now = () => NOW;
const TEAM = "team-madurai";

// 1. Un-CLEARed publish is refused: no receipt was ever issued/stored.
test("publish of a receipt id that was never issued is refused", async () => {
  const store = new InMemoryReceiptStore();
  const d = countingDeliver();
  const res = await publishPost(
    { receiptId: "never-issued", text: "Hall B has 80 seats." },
    { store, deliver: d.deliver, expectedTeam: TEAM, now },
  );
  assert.equal(res.published, false);
  assert.equal(res.reason, "no_receipt");
  assert.equal(d.calls, 0);
});

// 2. Tampered text is refused: the text being published does not hash to the
//    receipt's stored sha.
test("publish of text that differs from the CLEARed text is refused", async () => {
  const store = new InMemoryReceiptStore();
  const d = countingDeliver();
  const cleared = "Hall B has 80 seats.";
  const r = clearReceipt(cleared, { now, ttlSeconds: 3600 })!;
  await store.put(r);
  const res = await publishPost(
    { receiptId: r.receiptId, text: "Hall B has 800 seats." },
    { store, deliver: d.deliver, expectedTeam: TEAM, now },
  );
  assert.equal(res.published, false);
  assert.equal(res.reason, "sha_mismatch");
  assert.equal(d.calls, 0);
});

// 3. A reused receipt is refused: the second publish of the same receipt holds.
test("a receipt publishes once, then every reuse is refused", async () => {
  const store = new InMemoryReceiptStore();
  const d = countingDeliver();
  const text = "Entry is free.";
  const r = clearReceipt(text, { now, ttlSeconds: 3600 })!;
  await store.put(r);

  const first = await publishPost({ receiptId: r.receiptId, text }, { store, deliver: d.deliver, expectedTeam: TEAM, now });
  assert.equal(first.published, true);
  assert.equal(first.delivered, true);

  const second = await publishPost({ receiptId: r.receiptId, text }, { store, deliver: d.deliver, expectedTeam: TEAM, now });
  assert.equal(second.published, false);
  assert.equal(second.reason, "already_used");
  assert.equal(d.calls, 1);
});

// 4. An expired receipt is refused.
test("publish of an expired receipt is refused", async () => {
  const store = new InMemoryReceiptStore();
  const d = countingDeliver();
  const text = "Registration closes on 10 March 2027.";
  // Issue it well in the past so it is already expired at NOW.
  const r = clearReceipt(text, { now: () => NOW - 10_000, ttlSeconds: 60 })!;
  await store.put(r);
  const res = await publishPost({ receiptId: r.receiptId, text }, { store, deliver: d.deliver, expectedTeam: TEAM, now });
  assert.equal(res.published, false);
  assert.equal(res.reason, "expired");
  assert.equal(d.calls, 0);
});

// 5. A CLEARed publish is delivered exactly once under two concurrent attempts.
test("two concurrent publishes of one CLEAR receipt deliver exactly once", async () => {
  const store = new InMemoryReceiptStore();
  const d = countingDeliver();
  const text = "Join us on Saturday 13 March 2027 at Hall B.";
  const r = clearReceipt(text, { now, ttlSeconds: 3600 })!;
  await store.put(r);

  const [a, b] = await Promise.all([
    publishPost({ receiptId: r.receiptId, text }, { store, deliver: d.deliver, expectedTeam: TEAM, now }),
    publishPost({ receiptId: r.receiptId, text }, { store, deliver: d.deliver, expectedTeam: TEAM, now }),
  ]);

  const delivered = [a, b].filter((x) => x.published && x.delivered);
  const refused = [a, b].filter((x) => !x.published);
  assert.equal(d.calls, 1, "the webhook is called exactly once");
  assert.equal(delivered.length, 1, "exactly one attempt delivers");
  assert.equal(refused.length, 1, "the other attempt is refused");
  assert.equal(refused[0].reason, "already_used");
});
