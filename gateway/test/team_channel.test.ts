// M1: the receipt's team and channel are enforced server-side. A receipt from
// one team is not a bearer token for another, and delivery always goes to the
// receipt's OWN stored channel, never a caller-supplied URL.

import { test } from "node:test";
import assert from "node:assert/strict";
import { InMemoryReceiptStore } from "../src/receiptStore.ts";
import { getVerification, publishPost } from "../src/tools.ts";
import { clearReceipt } from "./helpers.ts";

const NOW = 2_000_000;
const now = () => NOW;

test("get_verification HOLDs a receipt that belongs to a different team", async () => {
  const store = new InMemoryReceiptStore();
  const r = clearReceipt("Hall B has 80 seats.", { now, ttlSeconds: 3600, team: "team-a" })!;
  await store.put(r);
  const out = await getVerification({ receiptId: r.receiptId }, store, NOW + 1, "team-b");
  assert.equal(out.verdict, "HOLD");
  assert.equal(out.reason, "wrong_team");
});

test("publish_post refuses a receipt from another team (no cross-team bearer token)", async () => {
  const store = new InMemoryReceiptStore();
  const text = "Hall B has 80 seats.";
  const r = clearReceipt(text, { now, ttlSeconds: 3600, team: "team-a" })!;
  await store.put(r);
  let delivered = 0;
  const deliver = async () => { delivered++; return { deliveryId: "d" }; };
  const res = await publishPost({ receiptId: r.receiptId, text }, { store, deliver, expectedTeam: "team-b", now });
  assert.equal(res.published, false);
  assert.equal(res.reason, "wrong_team");
  assert.equal(delivered, 0);
});

test("publish_post delivers to the receipt's OWN stored channel", async () => {
  const store = new InMemoryReceiptStore();
  const text = "Entry is free.";
  const boundChannel = "https://hooks.example.org/team-a";
  const r = clearReceipt(text, { now, ttlSeconds: 3600, team: "team-a", channel: boundChannel })!;
  await store.put(r);
  let deliveredTo = "";
  const deliver = async (channel: string) => { deliveredTo = channel; return { deliveryId: "d" }; };
  const res = await publishPost({ receiptId: r.receiptId, text }, { store, deliver, expectedTeam: "team-a", now });
  assert.equal(res.published, true);
  assert.equal(res.delivered, true);
  assert.equal(deliveredTo, boundChannel, "delivery uses the receipt's stored channel, not a caller value");
});
