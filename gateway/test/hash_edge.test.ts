// m1: the exact-byte contract is deliberate. A receipt is bound to one exact
// UTF-8 byte sequence, with no normalization. Unicode NFC vs NFD, a trailing
// space, and LF vs CRLF each produce a different hash, so publishing any such
// variant of the CLEARed text is refused (sha_mismatch), never silently
// accepted. The matching text publishes.

import { test } from "node:test";
import assert from "node:assert/strict";
import { InMemoryReceiptStore } from "../src/receiptStore.ts";
import { publishPost } from "../src/tools.ts";
import { clearReceipt } from "./helpers.ts";

const NOW = 2_000_000;
const now = () => NOW;
const TEAM = "team-madurai";

// "Café" composed (NFC, e + U+0301 -> é as one code point) vs decomposed (NFD).
const NFC = "Caf\u00e9 opens at 9.";
const variants: Array<[string, string]> = [
  ["NFD (decomposed accent)", "Cafe\u0301 opens at 9."],
  ["trailing space", NFC + " "],
  ["CRLF vs LF", NFC.replace("opens", "opens\r\n")],
];

for (const [label, variant] of variants) {
  test(`publishing a ${label} variant of the CLEARed text is refused`, async () => {
    assert.notEqual(variant, NFC, "the variant must differ in bytes");
    const store = new InMemoryReceiptStore();
    const r = clearReceipt(NFC, { now, ttlSeconds: 3600 })!;
    await store.put(r);
    let delivered = 0;
    const deliver = async () => { delivered++; return { deliveryId: "d" }; };
    const res = await publishPost({ receiptId: r.receiptId, text: variant }, { store, deliver, expectedTeam: TEAM, now });
    assert.equal(res.published, false);
    assert.equal(res.reason, "sha_mismatch");
    assert.equal(delivered, 0);
  });
}

test("publishing the exact CLEARed bytes succeeds", async () => {
  const store = new InMemoryReceiptStore();
  const r = clearReceipt(NFC, { now, ttlSeconds: 3600 })!;
  await store.put(r);
  const res = await publishPost({ receiptId: r.receiptId, text: NFC }, { store, deliver: async () => ({ deliveryId: "d" }), expectedTeam: TEAM, now });
  assert.equal(res.published, true);
  assert.equal(res.delivered, true);
});
