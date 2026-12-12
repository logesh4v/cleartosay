// B1/N5: cts-check is the only receipt writer, and it mints only on a real
// CLEAR from the deterministic verifier over SERVER-loaded sources. The caller
// passes only { draft }; the tenant (team) is the SERVER-configured CTS_TEAM,
// supplied through deps, never a caller input. The caller cannot supply a
// verdict, hash, team or channel. These tests drive checkDraft with the real
// verifier (via a StubExtractor built the same way the verifier suite builds
// CLEAR controls) and a fake SourceStore.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { checkDraft } from "../src/checkTool.ts";
import { InMemoryReceiptStore } from "../src/receiptStore.ts";
import { InMemorySourceStore } from "../src/sourceStore.ts";
import type { TeamContext } from "../src/sourceStore.ts";
import { StubExtractor } from "../../verifier/src/extractor.ts";
import type { SourceInput } from "../../verifier/src/verify.ts";
import { defaultPolicy } from "../../verifier/test/build.ts";
import { CLEAR_NAMED } from "../../verifier/test/fixtures.ts";

const TEAM = "team-madurai";
const CHANNEL = "https://hooks.example.org/clear";
const NOW = 1_000_000;

// Build (extractor, team context) from a verifier CLEAR fixture case. When
// withSources is false the team has no sources, so a factual draft HOLDs.
function fromCase(c: (typeof CLEAR_NAMED)[number], withSources: boolean) {
  const table: Record<string, unknown> = { [c.draftText.trim()]: c.draftEx };
  const sources: SourceInput[] = [];
  if (withSources) {
    for (const s of c.sources) {
      table[s.text.trim()] = s.ex;
      sources.push({
        sourceId: s.sourceId,
        eventId: s.eventId,
        approvedAt: s.approvedAt,
        retired: s.retired,
        text: s.text,
        lifecycle: s.lifecycle,
        supersedes: s.supersedes,
      });
    }
  }
  const extractor = new StubExtractor(table as Record<string, never>);
  const ctx: TeamContext = {
    eventId: c.eventId,
    sources,
    policy: c.policy ?? defaultPolicy(),
    channel: CHANNEL,
    ttlSeconds: 3600,
  };
  return { extractor, sourceStore: new InMemorySourceStore({ [TEAM]: ctx }), draft: c.draftText };
}

const CLEAR_CASE = CLEAR_NAMED[0]; // "Hall B has 80 seats." with a matching approved source

test("checkDraft mints exactly one receipt on a real CLEAR, bound to the verifier hash and the team's own channel", async () => {
  const { extractor, sourceStore, draft } = fromCase(CLEAR_CASE, true);
  const receiptStore = new InMemoryReceiptStore();
  const out = await checkDraft({ draft }, { sourceStore, extractor, receiptStore, team: TEAM, issuer: "prod", now: () => NOW });
  assert.equal(out.verdict, "CLEAR");
  assert.ok(out.receiptId, "a receipt id is returned on CLEAR");
  const stored = await receiptStore.get(out.receiptId!);
  assert.ok(stored, "the receipt was persisted");
  // hash is the verifier's own hash of the exact draft, not a caller value
  assert.equal(stored!.textSha256, createHash("sha256").update(draft, "utf8").digest("hex"));
  // team and channel come from server config + the SourceStore, not the caller
  assert.equal(stored!.team, TEAM);
  assert.equal(stored!.channel, CHANNEL);
  assert.equal(stored!.used, false);
});

test("checkDraft writes NO receipt when the verifier HOLDs (unchecked claim has no approved source)", async () => {
  const { extractor, sourceStore, draft } = fromCase(CLEAR_CASE, false); // same factual draft, no sources
  const receiptStore = new InMemoryReceiptStore();
  let puts = 0;
  const counting = {
    put: async (r: never) => { puts++; return receiptStore.put(r); },
    get: (id: string) => receiptStore.get(id),
    markUsed: (id: string, e: never) => receiptStore.markUsed(id, e),
  };
  const out = await checkDraft({ draft }, { sourceStore, extractor, receiptStore: counting as never, team: TEAM, issuer: "prod", now: () => NOW });
  assert.equal(out.verdict, "HOLD");
  assert.equal(out.receiptId, undefined);
  assert.equal(puts, 0, "no receipt is written for a HOLD draft");
});

test("checkDraft HOLDs an unknown team and writes nothing", async () => {
  const { extractor, draft } = fromCase(CLEAR_CASE, true);
  const sourceStore = new InMemorySourceStore({}); // no teams
  const receiptStore = new InMemoryReceiptStore();
  const out = await checkDraft({ draft }, { sourceStore, extractor, receiptStore, team: TEAM, issuer: "prod", now: () => NOW });
  assert.equal(out.verdict, "HOLD");
  assert.equal(out.reason, "unknown_team");
});

test("checkDraft rejects a non-string draft as bad_request and an empty server team as no_tenant", async () => {
  const { extractor, sourceStore } = fromCase(CLEAR_CASE, true);
  const receiptStore = new InMemoryReceiptStore();
  const a = await checkDraft({ draft: 123 as never }, { sourceStore, extractor, receiptStore, team: TEAM, issuer: "prod" });
  assert.equal(a.reason, "bad_request");
  const b = await checkDraft({ draft: "x" }, { sourceStore, extractor, receiptStore, team: "", issuer: "prod" });
  assert.equal(b.reason, "no_tenant");
});
