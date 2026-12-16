// REDTEAM37 invariant: one token, one consumer. A status cue ("free", "open",
// "full", "cancelled", "canceled", "confirmed", "included") that fills its
// typed status span may NOT also let the authority phrase reach out and consume
// a duplicate copy of the same cue elsewhere in the clause. So a doubled cue
// ("Entry is free free.") keeps its second copy uncovered and HOLDs instead of
// collapsing into the single-cue fact ("Entry is free."), in both directions.
// Controls: a single status cue still CLEARs, and a legitimate combined
// authority phrase of two DISTINCT cues ("Entry is confirmed free.") still
// CLEARs and still differs from the bare status, exactly as before.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_INV_37";
const POLICY: Policy = defaultPolicy({
  aliases: {
    entry: ["entry"], registration: ["registration"], lunch: ["lunch"],
    participants: ["participants"], "the session": ["the session"],
  },
});
function one(t: string, f: Frame, r: Roles): Extraction {
  return ex(cl(t.replace(/[.!]$/, ""), f, r, null, "s1"));
}
function verdict(draft: string, src: string, f: Frame, dr: Roles, sr: Roles) {
  const c: Case = {
    id: "x", group: "adversarial", expect: "HOLD", eventId: E,
    draftText: draft, draftEx: one(draft, f, dr),
    sources: [{ sourceId: "s", eventId: E, approvedAt: "2027-12-01T00:00:00Z", text: src, ex: one(src, f, sr) }],
    policy: POLICY,
  };
  return runCase(c).verdict;
}
const status = (s: string, v: string): Roles => ({ subject: s, status: v });

// subject + frame + the status cue word; cancelled/canceled are both covered.
const CUES: Array<[string, Frame, string]> = [
  ["Entry", "F9", "free"],
  ["Registration", "F9", "open"],
  ["The session", "F9", "full"],
  ["The session", "F9", "cancelled"],
  ["The session", "F9", "canceled"],
  ["Participants", "F9", "confirmed"],
  ["Lunch", "F9", "included"],
];

for (const [subj, frame, cue] of CUES) {
  const single = `${subj} is ${cue}.`;
  const doubled = `${subj} is ${cue} ${cue}.`;
  const r = status(subj, cue); // the typed status span is the single cue

  test(`inv37 single status cue CLEARs - ${single}`, () => {
    assert.equal(verdict(single, single, frame, r, r), "CLEAR", single);
  });

  // the cue is doubled: first copy fills the status span, the duplicate sits
  // just outside it. It must HOLD, never collapse to the single-cue fact.
  test(`inv37 doubled cue in draft HOLDs (draft-to-source) - ${doubled}`, () => {
    assert.equal(verdict(doubled, single, frame, r, r), "HOLD", doubled);
  });
  test(`inv37 doubled cue in source HOLDs (source-to-draft) - ${doubled}`, () => {
    assert.equal(verdict(single, doubled, frame, r, r), "HOLD", doubled);
  });
  // a doubled cue cannot even clear against an identically doubled copy: the
  // second copy is always an uncovered leftover on both sides.
  test(`inv37 doubled cue HOLDs against a doubled copy - ${doubled}`, () => {
    assert.equal(verdict(doubled, doubled, frame, r, r), "HOLD", doubled);
  });
}

// Controls on a DISTINCT combined authority phrase. "free" is a status cue and
// "confirmed"/"officially" are separate authority cues; each occurs once, so
// each is explained by its own consume site and nothing collapses. The fix
// touches only same-cue duplicates, so these keep their prior verdicts.
const rFree = status("Entry", "free");

test("inv37 control: combined distinct cues 'confirmed free' CLEARs against itself", () => {
  assert.equal(verdict("Entry is confirmed free.", "Entry is confirmed free.", "F9", rFree, rFree), "CLEAR");
});
test("inv37 control: combined distinct cues 'officially free' CLEARs against itself", () => {
  assert.equal(verdict("Entry is officially free.", "Entry is officially free.", "F9", rFree, rFree), "CLEAR");
});
test("inv37 control: a combined authority phrase still differs from the bare status", () => {
  assert.equal(verdict("Entry is officially free.", "Entry is free.", "F9", rFree, rFree), "HOLD");
});
test("inv37 control: a doubled authority cue outside any role span HOLDs", () => {
  assert.equal(verdict("Entry is officially officially free.", "Entry is free.", "F9", rFree, rFree), "HOLD");
});
