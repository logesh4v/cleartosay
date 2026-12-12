// One end-to-end local run with fixture Nova: the same app logic the UI calls,
// showing one CLEAR and one HOLD, plus the stubbed Publish seam reporting
// not_wired (never a fake success). No AWS, no network.

import { test } from "node:test";
import assert from "node:assert/strict";
import { TeamStore } from "../src/teamStore.ts";
import { createExtractor } from "../src/extractorPort.ts";
import { runCheck } from "../src/verifyService.ts";
import { buildScreen } from "../src/screen.ts";
import { UnwiredPublishPort } from "../src/publishPort.ts";
import { REGION_OK, CTS_REGION } from "../src/config.ts";
import { demoTeams, demoFixtureTable, TEAM_A, DRAFT_CLEAR, DRAFT_HOLD } from "../src/fixtures/demo.ts";

const store = new TeamStore(demoTeams);
const extractor = createExtractor({ mode: "fixture", table: demoFixtureTable });

test("region is pinned to ap-southeast-2 and matches the gateway Nova region", () => {
  assert.equal(CTS_REGION, "ap-southeast-2");
  assert.equal(REGION_OK, true);
});

test("e2e: a matching draft is CLEAR", async () => {
  const checked = await runCheck({ orgId: TEAM_A, draft: DRAFT_CLEAR }, store, extractor);
  assert.ok(!("error" in checked));
  if ("error" in checked) return;
  const screen = buildScreen(checked);
  assert.equal(screen.verdict, "CLEAR");
});

test("e2e: a contradicting draft is HOLD with the exact mismatch", async () => {
  const checked = await runCheck({ orgId: TEAM_A, draft: DRAFT_HOLD }, store, extractor);
  assert.ok(!("error" in checked));
  if ("error" in checked) return;
  const screen = buildScreen(checked);
  assert.equal(screen.verdict, "HOLD");
  if (screen.verdict !== "HOLD") return;
  assert.equal(screen.details[0].draftQuote, "Hall B has 120 seats");
  assert.ok(screen.details[0].differingSlots?.includes("number"));
});

test("e2e: Publish is stubbed and never reports a fake success", async () => {
  const r = await new UnwiredPublishPort().publish({
    orgId: TEAM_A, decisionId: "d1", channel: "#madurai-announce", draftText: DRAFT_CLEAR,
  });
  assert.equal(r.state, "not_wired");
  assert.equal(r.published, false);
  assert.equal(r.receiptId, undefined);
});
