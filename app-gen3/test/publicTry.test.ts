// The public "Try it now" check, offline: real Amazon Nova 2 Lite markings of
// the five demo sources and two drafts, recorded once in
// fixtures/public-demo-markings.json, replay through the same prepare() shape
// as NovaExtractor, so this runs with no AWS.
//   node --test 'test/*.test.ts'      (from app-gen3/)
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { publicCheck, clearPublicCache, PUBLIC_SOURCES, PUBLIC_TEAM } from "../server/publicTry.ts";
import { FixtureExtractor } from "../../app/src/extractorPort.ts";
import type { AsyncExtractorSource } from "../../gateway/src/checkTool.ts";
import type { Extraction } from "../../verifier/src/extractor.ts";

const RECORDED = JSON.parse(readFileSync(new URL("./fixtures/public-demo-markings.json", import.meta.url), "utf8")).markings as Record<string, Extraction>;
const TABLE: Record<string, Extraction> = { ...RECORDED };
// Counts how often each text is sent for marking.
function fixtureNova(calls: Map<string, number>): AsyncExtractorSource {
  return {
    async prepare(texts: string[]) {
      for (const t of texts) calls.set(t, (calls.get(t) ?? 0) + 1);
      return new FixtureExtractor(TABLE);
    },
  };
}
beforeEach(() => clearPublicCache());

test("the public team is the seeded demo team: five sources, three declared names", () => {
  assert.deepEqual(PUBLIC_TEAM.sources.map((s) => s.text), PUBLIC_SOURCES.map(([, t]) => t));
  assert.equal(PUBLIC_TEAM.sources.length, 5);
  assert.deepEqual(PUBLIC_TEAM.entities.map((e) => e.canonical), ["hall b", "kiro", "bedrock"]);
  assert.ok(PUBLIC_TEAM.entities.every((e) => e.proper && e.number === "sg"));
});

test("the server's copy of the sources and names is the one the page shows (web/examples.json)", () => {
  const page = JSON.parse(readFileSync(new URL("../web/examples.json", import.meta.url), "utf8"));
  assert.deepEqual(PUBLIC_SOURCES.map(([, t]) => t), page.sources);
  assert.deepEqual(PUBLIC_TEAM.entities.map((e) => e.canonical), page.names.map((n: string) => n.toLowerCase()));
});

test("a draft that matches a source is CLEAR, with that source line", async () => {
  const { screen } = await publicCheck("Hall B has 80 seats.", fixtureNova(new Map()));
  assert.equal(screen.verdict, "CLEAR");
  if (screen.verdict !== "CLEAR") return;
  assert.equal(screen.facts[0].sourceLine, "Hall B has 80 seats.");
});

test("a wrong number is HOLD on the number slot", async () => {
  const { screen } = await publicCheck("Hall B has 120 seats.", fixtureNova(new Map()));
  assert.equal(screen.verdict, "HOLD");
  if (screen.verdict !== "HOLD") return;
  assert.equal(screen.headline, "slot number");
});

test("a draft the model could not mark fails closed (HOLD, never CLEAR)", async () => {
  const { screen } = await publicCheck("Hall B has eighty seats, honestly.", fixtureNova(new Map()));
  assert.equal(screen.verdict, "HOLD");
});

test("a wrong condition is HOLD, on recorded Nova markings", async () => {
  const { screen } = await publicCheck("Entry is free for everyone.", fixtureNova(new Map()));
  assert.equal(screen.verdict, "HOLD");
});

test("an unmarked source taints the check: HOLD, never CLEAR", async () => {
  const only: Record<string, Extraction> = { "Hall B has 80 seats.": RECORDED["Hall B has 80 seats."] };
  const nova: AsyncExtractorSource = { async prepare() { return new FixtureExtractor(only); } };
  const { screen } = await publicCheck("Hall B has 80 seats.", nova);
  assert.equal(screen.verdict, "HOLD");
});

test("source markings are cached: the next check marks only the draft", async () => {
  const calls = new Map<string, number>();
  await publicCheck("Hall B has 80 seats.", fixtureNova(calls));
  await publicCheck("Hall B has 120 seats.", fixtureNova(calls));
  // Hall B's source marked once and cached; the draft "Hall B has 80 seats." was also
  // asked once as a draft (same text, separate draft call)
  assert.equal(calls.get("Hall B has 120 seats."), 1);
  assert.equal(calls.get("Hall B has 80 seats."), 2, "once as the first draft, once as the source; not again on the second check");
});

test("a source whose marking failed is not cached, so it is asked again next time", async () => {
  const calls = new Map<string, number>();
  const missing: Record<string, Extraction> = { ...RECORDED };
  delete missing["Entry is free for students."];
  const nova: AsyncExtractorSource = {
    async prepare(texts: string[]) {
      for (const t of texts) calls.set(t, (calls.get(t) ?? 0) + 1);
      return new FixtureExtractor(missing);
    },
  };
  await publicCheck("Hall B has 80 seats.", nova);
  await publicCheck("Hall B has 80 seats.", nova);
  assert.equal(calls.get("Entry is free for students."), 2, "failed both times, asked both times");
  assert.equal(calls.get("The meetup is on 23 January 2027."), 1, "marked once, then cached");
});
