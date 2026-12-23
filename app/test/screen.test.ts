import { test } from "node:test";
import assert from "node:assert/strict";
import { buildScreen, fixHint, slotView } from "../src/screen.ts";
import type { CheckResult } from "../src/verifyService.ts";
import { TeamStore } from "../src/teamStore.ts";
import { createExtractor } from "../src/extractorPort.ts";
import { runCheck } from "../src/verifyService.ts";
import { demoTeams, demoFixtureTable, TEAM_A, DRAFT_CLEAR, DRAFT_HOLD } from "../src/fixtures/demo.ts";
import { cl, ex } from "../../verifier/test/build.ts";

async function check(draft: string): Promise<CheckResult> {
  const store = new TeamStore(demoTeams);
  const extractor = createExtractor({ mode: "fixture", table: demoFixtureTable });
  const r = await runCheck({ orgId: TEAM_A, draft }, store, extractor);
  assert.ok(!("error" in r));
  return r as CheckResult;
}

test("CLEAR screen lists each fact and the approved source lines", async () => {
  const screen = buildScreen(await check(DRAFT_CLEAR));
  assert.equal(screen.verdict, "CLEAR");
  if (screen.verdict !== "CLEAR") return;
  assert.equal(screen.facts.length, 1);
  assert.equal(screen.facts[0].text, "Hall B has 80 seats");
  assert.equal(screen.facts[0].slots.subject, "Hall B");
  assert.ok(screen.sources.some((s) => s.text === "Hall B has 80 seats."));
  // Each CLEAR fact is paired with the exact source line it matched
  // (verifier matchedFactId), not just the event's source list.
  assert.equal(screen.facts[0].sourceId, "venue-email-2-feb");
  assert.equal(screen.facts[0].sourceLine, "Hall B has 80 seats.");
});

test("HOLD screen shows the mismatch, the source line and a fix hint", async () => {
  const screen = buildScreen(await check(DRAFT_HOLD));
  assert.equal(screen.verdict, "HOLD");
  if (screen.verdict !== "HOLD") return;
  assert.ok(screen.headline.length > 0);
  const d = screen.details[0];
  assert.equal(d.draftQuote, "Hall B has 120 seats");
  assert.ok(d.differingSlots?.includes("number"));
  assert.equal(d.sourceLine, "Hall B has 80 seats."); // the exact source it conflicts with
  assert.match(d.fixHint, /Correct the number/);
});

test("HOLD screen also lists the facts of the same draft that matched (cleared), verdict stays HOLD", async () => {
  const draft = "Hall B has 80 seats. Hall B has 120 seats.";
  const table = {
    ...demoFixtureTable,
    [draft]: ex(
      cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }, null, "s1"),
      cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }, null, "s2"),
    ),
  };
  const r = await runCheck({ orgId: TEAM_A, draft }, new TeamStore(demoTeams), createExtractor({ mode: "fixture", table }));
  assert.ok(!("error" in r));
  const screen = buildScreen(r as CheckResult);
  assert.equal(screen.verdict, "HOLD");
  if (screen.verdict !== "HOLD") return;
  assert.deepEqual(screen.details.map((d) => d.draftQuote), ["Hall B has 120 seats"]);
  assert.equal(screen.cleared?.length, 1);
  assert.equal(screen.cleared?.[0].text, "Hall B has 80 seats");
  assert.equal(screen.cleared?.[0].sourceLine, "Hall B has 80 seats.");
});

test("a single held fact has no cleared list", async () => {
  const screen = buildScreen(await check(DRAFT_HOLD));
  assert.equal(screen.verdict, "HOLD");
  if (screen.verdict !== "HOLD") return;
  assert.equal(screen.cleared, undefined);
});

test("fixHint maps the common verifier reasons to one plain next action", () => {
  assert.match(fixHint("unknown word", undefined), /approved source/);
  assert.match(fixHint("slot context", ["context"]), /^Correct the condition in the draft/);
  assert.match(fixHint("slot relation", undefined), /^Correct the verb in the draft/);
  assert.match(fixHint("no approved fact", undefined), /Add or approve a source/);
  assert.match(fixHint("conflict", undefined), /Retire the stale source/);
  assert.match(fixHint("slot date", ["date"]), /Correct the date/);
  assert.match(fixHint("superseded", undefined), /newer approved source/);
});

test("slotView renders only the meaning-bearing slots, comparator and negation", () => {
  const v = slotView({ subject: "hall b", relation: "CAPACITY", number: "80", unit: "seat", comparator: "GT", negation: true });
  assert.equal(v.subject, "hall b");
  assert.equal(v.relation, "CAPACITY");
  assert.match(v.value ?? "", /NOT/);
  assert.match(v.value ?? "", /GT/);
  assert.match(v.value ?? "", /80/);
});
