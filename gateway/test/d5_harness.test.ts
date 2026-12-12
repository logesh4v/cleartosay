// N4/N7: the D5 deny-test harness. The bundled two-team fixture + FixtureSourceStore
// + FixtureExtractor let cts-check create GENUINE CLEAR receipts (it still runs the
// real verify() and is still the only writer), so the deny-test has the valid
// receipts it needs. These tests prove, offline, the properties D5 then re-proves
// live: a CLEAR mints for each team's own text, an unknown team or draft fails
// closed, a team-a receipt is refused under team-b (cross-team), and a receipt
// delivers only to its own stored channel (wrong-channel).

import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDraft } from "../src/checkTool.ts";
import { getVerification, publishPost } from "../src/tools.ts";
import { InMemoryReceiptStore } from "../src/receiptStore.ts";
import { FixtureSourceStore } from "../src/fixtureSourceStore.ts";
import { FixtureExtractor } from "../src/fixtureExtractor.ts";
import { fileURLToPath } from "node:url";

const BASE = "https://receiver.example";
const NOW = 1_000_000;
const now = () => NOW;
// R3-B1: the fixture path is always explicit; there is no default.
const FIXTURE = fileURLToPath(new URL("../fixtures/d5-fixture.json", import.meta.url));

function harness() {
  return {
    sourceStore: new FixtureSourceStore(FIXTURE, BASE),
    extractor: new FixtureExtractor(FIXTURE),
    receiptStore: new InMemoryReceiptStore(),
  };
}

const DRAFT_A = "Hall B has 80 seats.";
const DRAFT_B = "The talks cover Kiro and Bedrock.";

test("team-a: a real CLEAR mints a receipt bound to team-a's own channel", async () => {
  const h = harness();
  const out = await checkDraft({ draft: DRAFT_A }, { ...h, team: "team-a", issuer: "d5", now });
  assert.equal(out.verdict, "CLEAR");
  const r = await h.receiptStore.get(out.receiptId!);
  assert.equal(r!.team, "team-a");
  assert.ok(r!.channel.endsWith("?team=team-a"), "channel is team-a's own");
});

test("team-b: a real CLEAR mints a receipt bound to team-b's own channel", async () => {
  const h = harness();
  const out = await checkDraft({ draft: DRAFT_B }, { ...h, team: "team-b", issuer: "d5", now });
  assert.equal(out.verdict, "CLEAR");
  const r = await h.receiptStore.get(out.receiptId!);
  assert.equal(r!.team, "team-b");
  assert.ok(r!.channel.endsWith("?team=team-b"), "channel is team-b's own");
});

test("unknown team fails closed to HOLD, no receipt", async () => {
  const h = harness();
  const out = await checkDraft({ draft: DRAFT_A }, { ...h, team: "team-z", issuer: "d5", now });
  assert.equal(out.verdict, "HOLD");
  assert.equal(out.reason, "unknown_team");
});

test("a draft not in the fixture fails closed to HOLD (unknown markings), no receipt", async () => {
  const h = harness();
  const out = await checkDraft({ draft: "Hall B has 999 seats." }, { ...h, team: "team-a", issuer: "d5", now });
  assert.equal(out.verdict, "HOLD");
  assert.equal(out.receiptId, undefined);
});

test("cross-team: a team-a receipt is refused under team-b", async () => {
  const h = harness();
  const minted = await checkDraft({ draft: DRAFT_A }, { ...h, team: "team-a", issuer: "d5", now });
  assert.equal(minted.verdict, "CLEAR");
  // get_verification under team-b does not see it as CLEAR
  const v = await getVerification({ receiptId: minted.receiptId! }, h.receiptStore, NOW + 1, "team-b", "d5");
  assert.equal(v.verdict, "HOLD");
  assert.equal(v.reason, "wrong_team");
  // publish under team-b refuses and delivers nothing
  let delivered = 0;
  const p = await publishPost(
    { receiptId: minted.receiptId!, text: DRAFT_A },
    { store: h.receiptStore, deliver: async () => { delivered++; return { deliveryId: "x" }; }, expectedTeam: "team-b", acceptIssuer: "d5", now },
  );
  assert.equal(p.published, false);
  assert.equal(p.reason, "wrong_team");
  assert.equal(delivered, 0);
});

test("wrong-channel: a receipt delivers only to its own stored channel, never a caller value", async () => {
  const h = harness();
  const minted = await checkDraft({ draft: DRAFT_A }, { ...h, team: "team-a", issuer: "d5", now });
  const v = await getVerification({ receiptId: minted.receiptId! }, h.receiptStore, NOW + 1, "team-a", "d5");
  assert.equal(v.verdict, "CLEAR");
  let seenChannel = "";
  const p = await publishPost(
    { receiptId: minted.receiptId!, text: DRAFT_A },
    {
      store: h.receiptStore,
      deliver: async (channel: string) => { seenChannel = channel; return { deliveryId: "d1" }; },
      expectedTeam: "team-a",
      acceptIssuer: "d5",
      now,
    },
  );
  assert.equal(p.published, true);
  assert.equal(p.delivered, true);
  assert.ok(seenChannel.endsWith("?team=team-a"), "delivery used team-a's stored channel");
});

test("R3-B1: the fixture loaders refuse a missing or relative path (no fallback)", () => {
  assert.throws(() => new FixtureExtractor(undefined), /absolute path/);
  assert.throws(() => new FixtureSourceStore(undefined, BASE), /absolute path/);
  assert.throws(() => new FixtureExtractor("fixtures/d5-fixture.json"), /absolute path/);
});
