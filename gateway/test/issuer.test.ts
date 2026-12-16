// R4-B1 regression tests: the server-set receipt issuer. A receipt minted by
// the D5 harness (issuer "d5") or one with no issuer is refused by the
// production verify and publish tools, even when it sits in the production
// table under the production team; the issuer cannot be set from request input.

import { test } from "node:test";
import assert from "node:assert/strict";
import { InMemoryReceiptStore } from "../src/receiptStore.ts";
import type { StoredReceipt } from "../src/receiptStore.ts";
import { getVerification, publishPost } from "../src/tools.ts";
import { checkDraft } from "../src/checkTool.ts";
import { parseCheckEvent } from "../src/events.ts";
import { clearReceipt, countingDeliver } from "./helpers.ts";
import { putReceiptInput, markUsedInput } from "../src/dynamoCommands.ts";
import { InMemorySourceStore } from "../src/sourceStore.ts";
import type { TeamContext } from "../src/sourceStore.ts";
import { StubExtractor } from "../../verifier/src/extractor.ts";
import type { SourceInput } from "../../verifier/src/verify.ts";
import { defaultPolicy } from "../../verifier/test/build.ts";
import { CLEAR_NAMED } from "../../verifier/test/fixtures.ts";

const TEAM = "team-a";
const NOW = 1_000_000;
const TEXT = "Entry is free.";
const now = () => NOW;

async function storeWith(r: StoredReceipt | Omit<StoredReceipt, "issuer">) {
  const store = new InMemoryReceiptStore();
  await store.put(r as StoredReceipt);
  return store;
}

test("a d5-issuer receipt in the production table is refused by production verify", async () => {
  const r = clearReceipt(TEXT, { team: TEAM, now, issuer: "d5" })!;
  const store = await storeWith(r);
  const out = await getVerification({ receiptId: r.receiptId }, store, NOW + 1, TEAM);
  assert.equal(out.verdict, "HOLD");
  assert.equal(out.reason, "wrong_issuer");
  const explicit = await getVerification({ receiptId: r.receiptId }, store, NOW + 1, TEAM, "prod");
  assert.equal(explicit.reason, "wrong_issuer");
});

test("a d5-issuer receipt in the production table is refused by production publish and delivers nothing", async () => {
  const r = clearReceipt(TEXT, { team: TEAM, now, issuer: "d5" })!;
  const store = await storeWith(r);
  const d = countingDeliver();
  const out = await publishPost({ receiptId: r.receiptId, text: TEXT }, { store, deliver: d.deliver, expectedTeam: TEAM, now });
  assert.equal(out.published, false);
  assert.equal(out.reason, "wrong_issuer");
  assert.equal(d.calls, 0);
  // still unused: the refusal did not consume it
  assert.equal((await store.get(r.receiptId))!.used, false);
});

test("a receipt with no issuer is refused by production verify and publish", async () => {
  const full = clearReceipt(TEXT, { team: TEAM, now })!;
  const { issuer: _drop, ...noIssuer } = full;
  for (const missing of [noIssuer, { ...noIssuer, issuer: "" }]) {
    const store = await storeWith(missing);
    const v = await getVerification({ receiptId: full.receiptId }, store, NOW + 1, TEAM);
    assert.equal(v.verdict, "HOLD");
    assert.equal(v.reason, "wrong_issuer");
    const d = countingDeliver();
    const p = await publishPost({ receiptId: full.receiptId, text: TEXT }, { store, deliver: d.deliver, expectedTeam: TEAM, now });
    assert.equal(p.reason, "wrong_issuer");
    assert.equal(d.calls, 0);
  }
});

test("the D5 tool copies accept only d5 receipts and refuse prod ones", async () => {
  const d5 = clearReceipt(TEXT, { team: TEAM, now, issuer: "d5" })!;
  const prod = clearReceipt(TEXT, { team: TEAM, now, issuer: "prod" })!;
  const store = new InMemoryReceiptStore();
  await store.put(d5);
  await store.put(prod);
  assert.equal((await getVerification({ receiptId: d5.receiptId }, store, NOW + 1, TEAM, "d5")).verdict, "CLEAR");
  assert.equal((await getVerification({ receiptId: prod.receiptId }, store, NOW + 1, TEAM, "d5")).reason, "wrong_issuer");
  const d = countingDeliver();
  const p = await publishPost({ receiptId: prod.receiptId, text: TEXT }, { store, deliver: d.deliver, expectedTeam: TEAM, acceptIssuer: "d5", now });
  assert.equal(p.reason, "wrong_issuer");
  assert.equal(d.calls, 0);
});

// A real CLEAR world: the verifier's first named CLEAR control ("Hall B has 80
// seats." with its matching approved source), replayed by StubExtractor.
const C = CLEAR_NAMED[0];
function clearWorld() {
  const table: Record<string, unknown> = { [C.draftText.trim()]: C.draftEx };
  const sources: SourceInput[] = [];
  for (const s of C.sources) {
    table[s.text.trim()] = s.ex;
    sources.push({ sourceId: s.sourceId, eventId: s.eventId, approvedAt: s.approvedAt, retired: s.retired, text: s.text, lifecycle: s.lifecycle, supersedes: s.supersedes });
  }
  const ctx: TeamContext = { eventId: C.eventId, sources, policy: C.policy ?? defaultPolicy(), channel: "https://hooks.example.org/team-a", ttlSeconds: 600 };
  return { extractor: new StubExtractor(table as Record<string, never>), sourceStore: new InMemorySourceStore({ [TEAM]: ctx }), draft: C.draftText };
}

test("the issuer cannot be set from input: a caller-supplied issuer is dropped and prod is written", async () => {
  const { extractor, sourceStore, draft } = clearWorld();
  const writes: StoredReceipt[] = [];
  const inner = new InMemoryReceiptStore();
  const spy = {
    put: async (r: StoredReceipt) => { writes.push(r); return inner.put(r); },
    get: (id: string) => inner.get(id),
    markUsed: inner.markUsed.bind(inner),
  };
  const event = { draft, issuer: "d5", team: "team-b", receipt: { issuer: "d5" } };
  const parsed = parseCheckEvent(event);
  assert.deepEqual(Object.keys(parsed), ["draft", "userToken", "appTeamId"], "the event parser keeps only the draft, the user token and the app team id");
  // Even an input object carrying issuer (bypassing the parser) cannot set it.
  const out = await checkDraft({ ...parsed, issuer: "d5" } as never, { sourceStore, extractor, receiptStore: spy, team: TEAM, issuer: "prod", now });
  assert.equal(out.verdict, "CLEAR");
  assert.equal(writes.length, 1);
  assert.equal(writes[0].issuer, "prod");
  // and the D5 minting identity writes d5 for the same input
  const out5 = await checkDraft({ draft, issuer: "prod" } as never, { sourceStore, extractor, receiptStore: spy, team: TEAM, issuer: "d5", now });
  assert.equal(out5.verdict, "CLEAR");
  assert.equal(writes[1].issuer, "d5");
});

test("checkDraft refuses to mint without a valid compiled-in issuer", async () => {
  const { extractor, sourceStore, draft } = clearWorld();
  let puts = 0;
  const receiptStore = { put: async () => { puts++; }, get: async () => null, markUsed: async () => ({ ok: false }) };
  for (const issuer of ["", "admin", undefined]) {
    const out = await checkDraft({ draft }, { sourceStore, extractor, receiptStore: receiptStore as never, team: TEAM, issuer: issuer as never, now });
    assert.equal(out.verdict, "HOLD");
    assert.equal(out.reason, "no_issuer");
  }
  assert.equal(puts, 0);
});

test("DynamoDB: the put stores the issuer and the single-use condition requires the accepted issuer", () => {
  const r = clearReceipt(TEXT, { team: TEAM, now, issuer: "d5" })!;
  assert.equal(putReceiptInput("cts-receipts-d5", r).Item.issuer.S, "d5");
  const m = markUsedInput("cts-receipts", r.receiptId, { sha: r.textSha256, team: TEAM, issuer: "prod", nowSec: NOW });
  assert.match(m.ConditionExpression, /\bissuer = :issuer\b/);
  assert.equal(m.ExpressionAttributeValues[":issuer"].S, "prod");
});
