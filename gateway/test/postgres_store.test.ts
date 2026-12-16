// PostgresSourceStore: reads the bound team through the Gen 3 Data API AS THE
// USER (their JWT), so RLS decides membership. These tests replace the Data API
// with a fake that applies the same rule the migration's policies do (a row is
// visible only to members of its team), and drive cts-check's checkDraft over
// the store with the real verifier.

import { test } from "node:test";
import assert from "node:assert/strict";
import { PostgresSourceStore, postgresConfigFromEnv, type FetchLike } from "../src/postgresSourceStore.ts";
import { checkDraft } from "../src/checkTool.ts";
import { InMemoryReceiptStore } from "../src/receiptStore.ts";
import { StubExtractor } from "../../verifier/src/extractor.ts";
import { CLEAR_NAMED } from "../../verifier/test/fixtures.ts";

const TEAM_ID = "11111111-2222-4333-8444-555555555555";
const OTHER_TEAM = "99999999-2222-4333-8444-555555555555";
const MEMBER = "aaa.member.sig";
const OUTSIDER = "bbb.outsider.sig";
const API = { url: "https://backend.example", key: "hpk_test" };

function fakeDataApi(calls: string[]): FetchLike {
  const members: Record<string, string[]> = { [MEMBER]: [TEAM_ID], [OUTSIDER]: [] };
  return async (url, init) => {
    calls.push(url);
    assert.equal(init.headers.apikey, API.key);
    const jwt = (init.headers.authorization ?? "").replace(/^Bearer /, "");
    const mine = members[jwt];
    if (!mine) return { ok: false, status: 401, json: async () => ({}) };
    const u = new URL(url);
    const table = u.pathname.replace("/rest/", "");
    const teamFilter = u.searchParams.get(table === "teams" ? "id" : "team_id");
    const visible = teamFilter === `eq.${TEAM_ID}` && mine.includes(TEAM_ID);
    const rows: Record<string, unknown[]> = {
      teams: [{ id: TEAM_ID, event_id: "E_MAR" }],
      sources: [{ id: "s1", text: "Hall B has 80 seats.", lifecycle: "active", approved: true, approved_at: "2026-12-01T00:00:00Z" }],
      entities: [{ canonical: "Hall B", proper: true, number: "sg" }],
    };
    return { ok: true, status: 200, json: async () => (visible ? rows[table] : []) };
  };
}

const CFG = (calls: string[]) => ({ api: API, tenant: "team-a", channel: "https://receiver.example/?team=team-a", ttlSeconds: 3600, fetch: fakeDataApi(calls) });

test("a member's JWT loads the bound team's approved sources and declared names (no team input from the caller)", async () => {
  const calls: string[] = [];
  const ctx = await new PostgresSourceStore(CFG(calls), MEMBER, TEAM_ID).loadTeam("team-a");
  assert.ok(ctx);
  assert.equal(ctx!.eventId, "E_MAR");
  assert.deepEqual(ctx!.sources.map((s) => s.text), ["Hall B has 80 seats."]);
  assert.deepEqual(ctx!.policy.aliases["hall b"], ["hall b"]);
  assert.equal(ctx!.policy.entityNumber?.["hall b"], "sg");
  assert.equal(ctx!.channel, "https://receiver.example/?team=team-a");
  assert.ok(calls.every((c) => c.includes(encodeURIComponent(TEAM_ID))), "every read is filtered to the bound team");
});

test("a non-member (RLS shows no team row), a junk token and another tenant name all get null", async () => {
  assert.equal(await new PostgresSourceStore(CFG([]), OUTSIDER, TEAM_ID).loadTeam("team-a"), null);
  assert.equal(await new PostgresSourceStore(CFG([]), "", TEAM_ID).loadTeam("team-a"), null);
  assert.equal(await new PostgresSourceStore(CFG([]), MEMBER, TEAM_ID).loadTeam("team-b"), null);
});

test("the app team id is the user's pick but RLS decides: a team the user is not in, or a non-uuid, gets null with no read", async () => {
  assert.equal(await new PostgresSourceStore(CFG([]), MEMBER, OTHER_TEAM).loadTeam("team-a"), null);
  const calls: string[] = [];
  assert.equal(await new PostgresSourceStore(CFG(calls), MEMBER, "team-a").loadTeam("team-a"), null);
  assert.equal(await new PostgresSourceStore(CFG(calls), MEMBER, "").loadTeam("team-a"), null);
  assert.deepEqual(calls, []);
});

test("a Data API error throws (the call fails, nothing is minted)", async () => {
  const cfg = { ...CFG([]), fetch: (async () => ({ ok: false, status: 503, json: async () => ({}) })) as FetchLike };
  await assert.rejects(new PostgresSourceStore(cfg, MEMBER, TEAM_ID).loadTeam("team-a"), /HTTP 503/);
});

test("cts-check over the Postgres store: member CLEAR mints one receipt; outsider HOLDs unknown_team and mints none", async () => {
  const c = CLEAR_NAMED[0]; // "Hall B has 80 seats."
  const table: Record<string, unknown> = { [c.draftText.trim()]: c.draftEx };
  for (const s of c.sources) table[s.text.trim()] = s.ex;
  const extractor = new StubExtractor(table as Record<string, never>);
  const receipts = new InMemoryReceiptStore();
  const deps = { extractor, receiptStore: receipts, team: "team-a", issuer: "prod" as const, now: () => 1_000_000 };
  const ok = await checkDraft({ draft: c.draftText }, { ...deps, sourceStore: new PostgresSourceStore(CFG([]), MEMBER, TEAM_ID) });
  assert.equal(ok.verdict, "CLEAR");
  const stored = await receipts.get(ok.receiptId!);
  assert.equal(stored!.team, "team-a");
  assert.equal(stored!.channel, "https://receiver.example/?team=team-a");
  const no = await checkDraft({ draft: c.draftText }, { ...deps, sourceStore: new PostgresSourceStore(CFG([]), OUTSIDER, TEAM_ID) });
  assert.deepEqual(no, { verdict: "HOLD", reason: "unknown_team" });
});

test("config from env: every setting is required and checked", () => {
  const env = { CTS_DATA_API_URL: "https://b.example", CTS_DATA_API_KEY: "hpk", CTS_CHANNEL: "https://r.example/?team=team-a" };
  assert.equal(postgresConfigFromEnv(env, "team-a").ttlSeconds, 3600);
  for (const k of Object.keys(env)) assert.throws(() => postgresConfigFromEnv({ ...env, [k]: undefined }, "team-a"), new RegExp(k));
  assert.throws(() => postgresConfigFromEnv({ ...env, CTS_DATA_API_URL: "http://b.example" }, "team-a"), /https/);
});
