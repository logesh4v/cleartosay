// Design-level tests for the REDTEAM-9 invariants (VERIFIER-REPORT-10.md).
// Invariant 3: no token range leaves sentence-force detection unless that
// range was itself classified declarative. Checked two ways: a source scan of
// every exclusion path in pipeline.ts, and per-kind behaviour probes on both
// draft and source sides with inputs the red-team suite does not use.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";
import { EXCLUSION_KINDS } from "../src/pipeline.ts";
import type { ExclusionKind } from "../src/pipeline.ts";

const E = "E_INV9";
const POLICY: Policy = { ...defaultPolicy({ aliases: { entry: ["entry"], registration: ["registration"], participants: ["participants"], "hall a": ["hall a"] } }),
  // REDTEAM17 ruling: an undeclared configured alias is a proper name (exact
  // case); these common nouns are declared, so the probes test grammar, not case.
  caseInsensitive: ["entry", "registration", "participants"] };
const one = (text: string, frame: Frame, roles: Roles): Extraction => ex(cl(text.replace(/\.$/, ""), frame, roles));
const src = (id: string, text: string, x: Extraction): SrcSpec => ({ sourceId: id, eventId: E, approvedAt: "2027-06-01T00:00:00Z", text, ex: x });
const kase = (id: string, expect: "CLEAR" | "HOLD", draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case =>
  ({ id, group: expect === "HOLD" ? "adversarial" : "clear", expect, eventId: E, draftText, draftEx, sources, policy: POLICY });
const free = (t: string, subject = "entry") => one(t, "F9", { subject, status: "free" });
const hall = (t: string) => one(t, "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" });

// self-backed: draft and source identical, so only sentence force can HOLD it
const self = (id: string, expect: "CLEAR" | "HOLD", t: string, x: Extraction) => kase(id, expect, t, x, [src("s", t, x)]);
// source side: a plain declarative draft backed only by the probed sentence
const bySource = (id: string, t: string, x: Extraction, draft: string, dx: Extraction) => kase(id, "HOLD", draft, dx, [src("s", t, x)]);

const FREE = free("Entry is free.", "Entry");
const HALL = hall("Hall A has 80 seats.");
const COND = free("Entry is free when registration is open.", "Entry");

const PROBES: Record<ExclusionKind, Case[]> = {
  report: [
    // controls: a legitimate declarative report reduces to its fact
    // ("confirmed" is avoided: it is also a CONFIRMED authority cue, a separate rule)
    kase("declarative report", "CLEAR", "The organiser announced that entry is free.", free("The organiser announced that entry is free."), [src("s", "Entry is free.", FREE)]),
    kase("declarative perfect report", "CLEAR", "The club has stated that entry is free.", free("The club has stated that entry is free."), [src("s", "Entry is free.", FREE)]),
    kase("declarative report as source", "CLEAR", "Entry is free.", FREE, [src("s", "The organiser announced that entry is free.", free("The organiser announced that entry is free."))]),
    // non-declarative prefixes, draft side
    kase("kindly-request report", "HOLD", "Kindly note that entry is free.", free("Kindly note that entry is free."), [src("s", "Entry is free.", FREE)]),
    kase("perfect-aux inversion", "HOLD", "Has the club announced that Hall A has 80 seats.", hall("Has the club announced that Hall A has 80 seats."), [src("s", "Hall A has 80 seats.", HALL)]),
    kase("modal inversion", "HOLD", "Should the team state that entry is free.", free("Should the team state that entry is free."), [src("s", "Entry is free.", FREE)]),
    kase("bare imperative", "HOLD", "Mention that Hall A has 80 seats.", hall("Mention that Hall A has 80 seats."), [src("s", "Hall A has 80 seats.", HALL)]),
    // non-declarative prefixes, source side
    bySource("inverted report source", "Did the club announce that entry is free.", free("Did the club announce that entry is free."), "Entry is free.", FREE),
    bySource("imperative report source", "Kindly confirm that Hall A has 80 seats.", hall("Kindly confirm that Hall A has 80 seats."), "Hall A has 80 seats.", HALL),
  ],
  condition: [
    // controls: a legitimate declarative condition stays a compared context
    self("declarative trailing condition", "CLEAR", "Entry is free when registration is open.", COND),
    kase("declarative condition as source", "CLEAR", "Entry is free when registration is open.", COND, [src("s", "Entry is free when registration is open.", COND)]),
    // non-declarative conditions, draft side (self-backed)
    self("will-inversion in condition", "HOLD", "Entry is free when will registration open.", free("Entry is free when will registration open.", "Entry")),
    self("aux before capitalised subject", "HOLD", "Entry is free when is Hall A open.", free("Entry is free when is Hall A open.", "Entry")),
    self("leading which-question", "HOLD", "Which room is open, entry is free.", free("Which room is open, entry is free.")),
    self("leading who-question", "HOLD", "Who registers, entry is free.", free("Who registers, entry is free.")),
    self("who + aux + alias subject", "HOLD", "Entry is free who can participants register.", free("Entry is free who can participants register.", "Entry")),
    // non-declarative condition on the source only
    kase("interrogative condition source", "HOLD", "Entry is free when registration is open.", COND,
      [src("s", "Entry is free when is registration open.", free("Entry is free when is registration open.", "Entry"))]),
  ],
};

test("inv9 every exclusion kind has declarative controls and non-declarative probes", () => {
  assert.deepEqual(Object.keys(PROBES).sort(), [...EXCLUSION_KINDS].sort());
  for (const k of EXCLUSION_KINDS) {
    assert.ok(PROBES[k].some((c) => c.expect === "CLEAR"), `${k}: no declarative control`);
    assert.ok(PROBES[k].some((c) => c.expect === "HOLD"), `${k}: no non-declarative probe`);
  }
});

for (const k of EXCLUSION_KINDS) for (const c of PROBES[k]) test(`inv9 ${k}: ${c.id} expects ${c.expect}`, () => {
  const r = runCase(c);
  assert.equal(r.verdict, c.expect, `${c.id}: got ${r.verdict} (${r.reason})`);
});

// Source scan of every exclusion path. Fails if a new path skips tokens
// without going through forceExclusions(), or if a kind is added without
// being classified.
test("inv9 source scan: force detection excludes only classified ranges", () => {
  const code = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
  const body = (name: string) => {
    const i = code.indexOf(`function ${name}(`);
    assert.ok(i >= 0, `${name} missing`);
    const j = code.indexOf("\n}\n", i);
    return code.slice(i, j);
  };
  const inv = body("invertedAux");
  // the gate: any non-declarative exclusion marks the clause non-declarative
  assert.match(inv, /excl\.some\(\(x\) => x\.force !== "declarative"\)\) return true/);
  // the only token filter drops tokens inside excl ranges, nothing else
  const filters = inv.match(/tokensOf\(text\)\.filter\([^\n]*/g) ?? [];
  assert.equal(filters.length, 1);
  assert.match(filters[0], /^tokensOf\(text\)\.filter\(\(t\) => !excl\.some\(/);
  assert.doesNotMatch(inv, /floor|cond\b/);
  // every call site passes the output of forceExclusions()
  const calls = [...code.matchAll(/invertedAux\(([^)]*)\)/g)].filter((m) => !m[0].startsWith("invertedAux(text: string"));
  assert.ok(calls.length >= 1);
  for (const m of calls) assert.match(m[1], /,\s*exclusions$/, `call site ${m[0]}`);
  const assigns = [...code.matchAll(/const exclusions = ([^;]+);/g)];
  assert.equal(assigns.length, calls.length);
  for (const a of assigns) assert.match(a[1], /^forceExclusions\(/);
  // every kind is pushed with a classifier, never a literal force
  const fe = body("forceExclusions");
  for (const k of EXCLUSION_KINDS) assert.match(fe, new RegExp(`kind: "${k}"[^\\n]*force: classify\\w+\\(`), `${k} not classified`);
  assert.doesNotMatch(fe, /force: "/);
});
