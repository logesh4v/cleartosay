import { test } from "node:test";
import assert from "node:assert/strict";
import { TeamStore, policyFromTeam, approvedSourceInputs } from "../src/teamStore.ts";
import { createExtractor } from "../src/extractorPort.ts";
import { runCheck } from "../src/verifyService.ts";
import { demoTeams, demoFixtureTable, TEAM_A, TEAM_B, SRC_TEAM_B } from "../src/fixtures/demo.ts";

const extractor = () => createExtractor({ mode: "fixture", table: demoFixtureTable });

test("a team's check sees only its own approved sources", async () => {
  const store = new TeamStore(demoTeams);
  const a = await store.loadTeam(TEAM_A);
  const b = await store.loadTeam(TEAM_B);
  assert.ok(a && b);
  assert.deepEqual(a!.sources.map((s) => s.sourceId), ["venue-email-2-feb"]);
  assert.deepEqual(b!.sources.map((s) => s.sourceId), ["chennai-venue-1"]);
  // team-a's context never contains team-b's source text
  assert.ok(!a!.sources.some((s) => s.text === SRC_TEAM_B));
});

test("team-b's source cannot back team-a's draft (no cross-team leak)", async () => {
  const store = new TeamStore(demoTeams);
  // This draft is backed ONLY by team-b's "Main Hall has 300 seats." source.
  const checked = await runCheck({ orgId: TEAM_A, draft: SRC_TEAM_B }, store, extractor());
  assert.ok(!("error" in checked));
  if ("error" in checked) return;
  // If the boundary leaked, this would be CLEAR. It must HOLD.
  assert.equal(checked.result.verdict, "HOLD");
});

test("a caller scoped to one team cannot load or write another team", async () => {
  const onlyA = new TeamStore(demoTeams.filter((t) => t.orgId === TEAM_A));
  assert.equal(await onlyA.loadTeam(TEAM_B), null);
  const checked = await runCheck({ orgId: TEAM_B, draft: "anything" }, onlyA, extractor());
  assert.deepEqual(checked, { error: "unknown_team" });
  assert.throws(() => onlyA.addSource(TEAM_B, {
    sourceId: "x", eventId: "E_MAR", approvedAt: "2027-02-01", text: "leak", approved: true,
  }), /not accessible/);
});

test("entity settings become the verifier policy fields the verifier needs", () => {
  const team = demoTeams.find((t) => t.orgId === TEAM_A)!;
  const policy = policyFromTeam(team);
  // proper name -> declared alias; singular/plural -> entityNumber
  assert.deepEqual(policy.aliases["hall b"], ["hall b"]);
  assert.equal(policy.entityNumber?.["hall b"], "sg");
});

test("author-submitted sources are excluded until approved", () => {
  const team = { ...demoTeams[0], sources: [
    { sourceId: "pending", eventId: "E_MAR", approvedAt: "2027-02-01", text: "x", approved: false },
    { sourceId: "ok", eventId: "E_MAR", approvedAt: "2027-02-01", text: "y", approved: true },
  ] };
  assert.deepEqual(approvedSourceInputs(team).map((s) => s.sourceId), ["ok"]);
});
