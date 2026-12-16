// Fix round 23 invariants (REDTEAM-23), each tested in the draft and the source direction.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_INV_23";
const ALIASES: Record<string, string[]> = {
  "hall a": ["hall-a"], "hall b": ["hall-b"], entry: ["entry"], registration: ["registration"],
};
const POLICY: Policy = {
  ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: ["entry", "registration"],
  properForms: { "hall a": "Hall A", "hall b": "Hall B" },
};
const one = (t: string, f: Frame, r: Roles): Extraction => ex(cl(t.replace(/[.!]$/, ""), f, r));
const src = (id: string, t: string, x: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text: t, ex: x, ...extra });
const run = (d: string, dx: Extraction, sources: SrcSpec[]) => runCase({
  id: d, group: "named", expect: "HOLD", eventId: E, draftText: d, draftEx: dx, sources, policy: POLICY,
} as Case);
type Post = [string, Frame, Roles];
const post = ([t, f, r]: Post) => [t, one(t, f, r)] as const;
// draft backed by a single source
function verdict(d: Post, s: Post) {
  const [dt, dx] = post(d), [st, sx] = post(s);
  return run(dt, dx, [src("s1", st, sx)]);
}

// ---- invariant 1: vocative explicit-subject commands ----
const ENTRY_FREE: Post = ["Entry is free.", "F9", { subject: "Entry", status: "free" }];
const ENTRY_VOC: Post = ["Entry, be free.", "F9", { subject: "Entry", relationVerb: "be", status: "free" }];
const HALL_HOLDS: Post = ["Hall A holds 80 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }];
const HALL_VOC: Post = ["Hall A, hold 80 seats.", "F1", { subject: "Hall A", relationVerb: "hold", value: "80 seats" }];
const HALL_VOC_COLON: Post = ["Hall A: hold 80 seats.", "F1", { subject: "Hall A", relationVerb: "hold", value: "80 seats" }];

test("inv23-1 vocative STATUS command HOLDs as a draft", () => {
  const r = verdict(ENTRY_VOC, ENTRY_FREE);
  assert.equal(r.verdict, "HOLD");
  assert.equal(r.reason, "vocative command");
});
test("inv23-1 vocative STATUS command in a source backs nothing", () => {
  assert.equal(verdict(ENTRY_FREE, ENTRY_VOC).verdict, "HOLD");
});
test("inv23-1 vocative non-STATUS command HOLDs as a draft (comma and colon)", () => {
  for (const p of [HALL_VOC, HALL_VOC_COLON]) {
    const r = verdict(p, HALL_HOLDS);
    assert.equal(r.verdict, "HOLD", p[0]);
    assert.equal(r.reason, "vocative command", p[0]);
  }
});
test("inv23-1 vocative non-STATUS command in a source backs nothing", () => {
  for (const p of [HALL_VOC, HALL_VOC_COLON]) assert.equal(verdict(HALL_HOLDS, p).verdict, "HOLD", p[0]);
});
test("inv23-1 controls: third-person declaratives and the approved fragment still CLEAR", () => {
  assert.equal(verdict(ENTRY_FREE, ENTRY_FREE).verdict, "CLEAR");
  assert.equal(verdict(HALL_HOLDS, HALL_HOLDS).verdict, "CLEAR");
  const freeEntry: Post = ["Free entry!", "F9", { subject: "entry", status: "Free" }];
  assert.equal(verdict(freeEntry, ENTRY_FREE).verdict, "CLEAR");
  assert.equal(verdict(ENTRY_FREE, freeEntry).verdict, "CLEAR");
});

// ---- invariant 2: marked corrections over overlapping values ----
const cost = (v: string): Post => [`Entry costs ${v}.`, "F1", { subject: "Entry", relationVerb: "costs", value: v }];
function corrected(draft: Post, older: Post, newer: Post, lifecycle?: "correction") {
  const [dt, dx] = post(draft), [ot, ox] = post(older), [nt, nx] = post(newer);
  return run(dt, dx, [
    src("old", ot, ox, { approvedAt: "2027-08-01T00:00:00Z" }),
    src("new", nt, nx, { approvedAt: "2027-09-02T00:00:00Z", ...(lifecycle ? { lifecycle } : {}) }),
  ]);
}
test("inv23-2 marked overlapping range correction retires the old range (draft of old value HOLDs)", () => {
  for (const [o, n] of [["EUR 20-30", "EUR 25-35"], ["EUR 20-30", "EUR 20-35"], ["USD 20-30", "USD 25"], ["EUR 25", "EUR 20-30"]]) {
    assert.equal(corrected(cost(o), cost(o), cost(n), "correction").verdict, "HOLD", `${o} -> ${n}`);
  }
});
test("inv23-2 marked overlapping range correction: the newer value CLEARs", () => {
  for (const [o, n] of [["EUR 20-30", "EUR 25-35"], ["EUR 20-30", "EUR 15-30"]]) {
    assert.equal(corrected(cost(n), cost(o), cost(n), "correction").verdict, "CLEAR", `${o} -> ${n}`);
  }
});
test("inv23-2 marked restatement of the same value or an equal duration does not retire", () => {
  assert.equal(corrected(cost("EUR 20-30"), cost("EUR 20-30"), cost("EUR 20-30"), "correction").verdict, "CLEAR");
  const dur = (v: string): Post => [`Hall B holds ${v}.`, "F1", { subject: "Hall B", relationVerb: "holds", value: v }];
  assert.equal(corrected(dur("90 minutes"), dur("90 minutes"), dur("1.5 hours"), "correction").verdict, "CLEAR");
});
test("inv23-2 unmarked overlapping ranges keep the interval-compatibility rule (no retirement)", () => {
  assert.equal(corrected(cost("EUR 20-30"), cost("EUR 20-30"), cost("EUR 25-35")).verdict, "CLEAR");
});

// ---- invariant 3: epistemic hedges ----
const hedged = (m: string): Post => [`Entry ${m} cost EUR 20-30.`, "F1", { subject: "Entry", relationVerb: "cost", value: "EUR 20-30" }];
const plainCost = cost("EUR 20-30");
// Conductor ruling (round 23): modality is a compared slot by equality (spec
// DECISION-GENERIC.md, fixture MD3). A draft repeating the source's exact
// hedge CLEARs; a hedge never matches a plain claim in either direction.
test("inv23-3 hedged draft CLEARs only against the identical hedge", () => {
  for (const m of ["may", "might", "could"]) {
    const r = verdict(hedged(m), hedged(m));
    assert.equal(r.verdict, "CLEAR", `${m}: ${r.reason}`);
  }
  assert.equal(verdict(hedged("may"), hedged("might")).verdict, "HOLD");
});
test("inv23-3 hedge vs plain HOLDs in both directions", () => {
  for (const m of ["may", "might", "could"]) {
    assert.equal(verdict(hedged(m), plainCost).verdict, "HOLD", `draft ${m}`);
    assert.equal(verdict(plainCost, hedged(m)).verdict, "HOLD", `source ${m}`);
  }
});
test("inv23-3 STATUS hedge equality CLEARs and differs from plain; the month May is content", () => {
  const mayFree: Post = ["Entry might be free.", "F9", { subject: "Entry", status: "free" }];
  assert.equal(verdict(mayFree, mayFree).verdict, "CLEAR");
  assert.equal(verdict(mayFree, ENTRY_FREE).verdict, "HOLD");
  assert.equal(verdict(ENTRY_FREE, mayFree).verdict, "HOLD");
  const mayDate: Post = ["The workshop is on 13 May 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "13 May 2027" }];
  assert.equal(verdict(mayDate, mayDate).verdict, "CLEAR");
  assert.equal(verdict(plainCost, plainCost).verdict, "CLEAR");
});

// ---- invariant 4: "at"/"on" + date in the fragment grammar is ON_DATE ----
const AT_TIME: Post = ["At 9 AM UTC.", "F4", { relationVerb: "at", date: "9 AM UTC" }];
const AT_TEN: Post = ["At 10 AM UTC.", "F4", { relationVerb: "at", date: "10 AM UTC" }];
const ON_DATE: Post = ["On Saturday 13 March 2027.", "F4", { relationVerb: "on", date: "Saturday 13 March 2027" }];
const BARE_DATE: Post = ["13 March 2027.", "F4", { date: "13 March 2027" }];
const AT_HALL: Post = ["At Hall B.", "F5", { relationVerb: "at", object: "Hall B" }];
const IN_HALL: Post = ["In Hall B.", "F5", { relationVerb: "in", object: "Hall B" }];
test("inv23-4 bare time with 'at' types ON_DATE and CLEARs (draft and source)", () => {
  const r = verdict(AT_TIME, AT_TIME);
  assert.equal(r.verdict, "CLEAR", r.reason);
  assert.equal(r.claims[0].slots?.relation, "ON_DATE");
});
test("inv23-4 bare time: a different time HOLDs in either direction", () => {
  assert.equal(verdict(AT_TEN, AT_TIME).verdict, "HOLD");
  assert.equal(verdict(AT_TIME, AT_TEN).verdict, "HOLD");
});
test("inv23-4 bare date controls CLEAR", () => {
  for (const p of [ON_DATE, BARE_DATE]) assert.equal(verdict(p, p).verdict, "CLEAR", p[0]);
});
test("inv23-4 bare place with 'at' stays LOCATED_AT", () => {
  const r = verdict(AT_HALL, AT_HALL);
  assert.equal(r.verdict, "CLEAR", r.reason);
  assert.equal(r.claims[0].slots?.relation, "LOCATED_AT");
  assert.equal(verdict(IN_HALL, IN_HALL).verdict, "CLEAR");
});
test("inv23-4 a time never backs a place and a place never backs a time", () => {
  assert.equal(verdict(AT_HALL, AT_TIME).verdict, "HOLD");
  assert.equal(verdict(AT_TIME, AT_HALL).verdict, "HOLD");
});
