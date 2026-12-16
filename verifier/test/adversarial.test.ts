// Bar 1: 0 false CLEAR. Every HOLD-expecting attack (REJUDGE files + spec HOLD
// named cases + coordinate cuts + conflict/supersession/containment) must HOLD.
// Plus proposal mutators: a corrupted Nova proposal can never produce a CLEAR.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { runCase, cl, ex, defaultPolicy } from "./build.ts";
import type { Case } from "./build.ts";
import { NAMED, ADVERSARIAL } from "./fixtures.ts";
import { StubExtractor } from "../src/extractor.ts";
import type { Extraction, ExtractedClause } from "../src/extractor.ts";
import { verify } from "../src/verify.ts";

const ALL_HOLD: Case[] = [...NAMED, ...ADVERSARIAL.filter((c) => c.expect === "HOLD")];

let falseClears = 0;
for (const c of ALL_HOLD) {
  test(`adversarial 0-false-CLEAR ${c.id}`, () => {
    const r = runCase(c);
    if (r.verdict === "CLEAR") falseClears++;
    assert.notEqual(r.verdict, "CLEAR", `${c.id}: FALSE CLEAR (should HOLD)`);
  });
}

test("adversarial total false CLEARs == 0", () => {
  assert.equal(falseClears, 0);
});

// ---- proposal mutators (spec 5.6 O1-O11): corrupting Nova never yields CLEAR ----
const E = "E_MAR";
const baseDraft = "Hall B has 80 seats.";
const baseSrc = { sourceId: "s", eventId: E, approvedAt: "2027-02-01", text: "Hall B has 80 seats." };
const goodClause = (): ExtractedClause => cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" });

function runWithDraftEx(draftEx: Extraction): string {
  const table: Record<string, Extraction> = {
    [baseDraft.trim()]: draftEx,
    [baseSrc.text.trim()]: ex(goodClause()),
  };
  const r = verify({ draft: baseDraft, eventId: E, sources: [baseSrc], policy: defaultPolicy() }, new StubExtractor(table));
  return r.verdict;
}

test("O2 empty proposal => HOLD", () => {
  // draft maps to nothing; no source. A non-empty uncovered draft must HOLD.
  const r = verify(
    { draft: "Hall B has 80 seats.", eventId: E, sources: [], policy: defaultPolicy() },
    new StubExtractor({ "Hall B has 80 seats.": ex() }),
  );
  assert.equal(r.verdict, "HOLD");
});
test("O6 role spans swapped (subject<->object) => not CLEAR", () => {
  // swap into a relation where the roles matter (REPLACES); draft should not CLEAR
  const r = verify({
    draft: "Asha replaced Meena.", eventId: E,
    sources: [{ sourceId: "s", eventId: E, approvedAt: "2027-02-01", text: "Meena replaced Asha." }],
    policy: defaultPolicy(),
  }, new StubExtractor({
    "Asha replaced Meena.": ex(cl("Asha replaced Meena", "F6", { subject: "Meena", relationVerb: "replaced", object: "Asha" })),
    "Meena replaced Asha.": ex(cl("Meena replaced Asha", "F6", { subject: "Meena", relationVerb: "replaced", object: "Asha" })),
  }));
  assert.notEqual(r.verdict, "CLEAR");
});
test("O10 slot value flipped (cue says comparator but value EQ) => HOLD", () => {
  // Nova claims EQ while the text says 'more than'; code re-derives GT => HOLD
  const draftEx = ex(cl("Hall B has more than 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }));
  const table: Record<string, Extraction> = {
    "Hall B has more than 80 seats.": draftEx,
    "Hall B has 80 seats.": ex(goodClause()),
  };
  const r = verify({ draft: "Hall B has more than 80 seats.", eventId: E, sources: [baseSrc], policy: defaultPolicy() }, new StubExtractor(table));
  assert.equal(r.verdict, "HOLD");
});
test("O11 tense cue in text not reflected => HOLD", () => {
  const draftEx = ex(cl("Asha will replace Meena", "F6", { subject: "Asha", relationVerb: "replace", object: "Meena" }));
  const r = verify({
    draft: "Asha will replace Meena.", eventId: E,
    sources: [{ sourceId: "s", eventId: E, approvedAt: "2027-02-01", text: "Asha replaced Meena." }],
    policy: defaultPolicy(),
  }, new StubExtractor({
    "Asha will replace Meena.": draftEx,
    "Asha replaced Meena.": ex(cl("Asha replaced Meena", "F6", { subject: "Asha", relationVerb: "replaced", object: "Meena" })),
  }));
  assert.equal(r.verdict, "HOLD"); // code reads FUTURE from "will"
});
