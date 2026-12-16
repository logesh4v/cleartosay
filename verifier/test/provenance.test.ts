// Design-level tests for the REDTEAM-5 invariants: raw-text provenance and
// tiling, explicit implied subject, per-occurrence "only", anchored value
// grammars and trusted lifecycle metadata. Each test pins one core rule.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction } from "../src/extractor.ts";
import { bindProvenance } from "../src/pipeline.ts";
import { parseMoney } from "../src/parse.ts";

const E = "E_PROV";
const POLICY = defaultPolicy({ aliases: { attendees: ["attendees"] } });
const snacks = (t = "The workshop includes snacks") => ex(cl(t, "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }));
const lunch = (t = "the workshop includes lunch") => ex(cl(t, "F6", { subject: "the workshop", relationVerb: "includes", object: "lunch" }));
function src(id: string, text: string, e: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-06-01T00:00:00Z", text, ex: e, ...extra };
}
function run(draftText: string, draftEx: Extraction, sources: SrcSpec[]) {
  const c: Case = { id: "p", group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy: POLICY };
  return runCase(c);
}
const OLD = src("old", "The workshop includes snacks.", snacks());

// ---- invariant 1: provenance and tiling ---------------------------------
test("PROV control: a clause bound to and tiling its raw sentence CLEARs", () => {
  assert.equal(run("The workshop includes snacks.", snacks(), [OLD]).verdict, "CLEAR");
});
test("PROV hand-written offsets that do not slice to the clause text HOLD", () => {
  const e = snacks();
  e.clauses[0].start = 1; e.clauses[0].end = 29;
  // "!" keeps the draft's stub key apart from the source's "." text
  assert.equal(run("The workshop includes snacks!", snacks(), [OLD]).verdict, "CLEAR");
  const r = run("The workshop includes snacks!", e, [OLD]);
  assert.equal(r.verdict, "HOLD");
  assert.equal(r.reason, "provenance");
});
test("PROV overlapping or out-of-order clauses fail binding", () => {
  const raw = "Hall B has 80 seats; entry is free.";
  const a = { clauseId: "a", sentenceId: "x", text: "Hall B has 80 seats", start: 0, end: 19 };
  const b = { clauseId: "b", sentenceId: "x", text: "entry is free", start: 21, end: 34 };
  assert.equal(bindProvenance({ clauses: [a, b] }, raw, "draft").ok, true);
  assert.equal(bindProvenance({ clauses: [b, a] }, raw, "draft").ok, false);
  assert.equal(bindProvenance({ clauses: [a, { ...a, clauseId: "c" }] }, raw, "draft").ok, false);
});
test("PROV an uncovered word between, before or after clauses fails binding", () => {
  const raw = "Hall B has 80 seats plus entry is free.";
  const a = { clauseId: "a", sentenceId: "x", text: "Hall B has 80 seats", start: 0, end: 19 };
  const b = { clauseId: "b", sentenceId: "x", text: "entry is free", start: 25, end: 38 };
  assert.equal(bindProvenance({ clauses: [a, b] }, raw, "draft").ok, false);
  assert.equal(bindProvenance({ clauses: [a] }, "Hall B has 80 seats, sadly.", "draft").ok, false);
  assert.equal(bindProvenance({ clauses: [{ ...a, start: 4, end: 23 }] }, "Hey Hall B has 80 seats.", "draft").ok, false);
});
test("PROV sentence identity and connectors come from raw text, not the extractor", () => {
  const raw = "Hall B has 80 seats or entry is free. Doors open at 6 PM.";
  const p = bindProvenance({ clauses: [
    { clauseId: "a", sentenceId: "s9", text: "Hall B has 80 seats", start: 0, end: 19, connector: ";" },
    { clauseId: "b", sentenceId: "s7", text: "entry is free", start: 23, end: 36, connector: null },
    { clauseId: "c", sentenceId: "s1", text: "Doors open at 6 PM", start: 38, end: 56, connector: "or" },
  ] }, raw, "draft");
  assert.equal(p.ok, true);
  assert.deepEqual(p.clauses.map((c) => [c.sentenceId, c.connector]), [["raw-s0", null], ["raw-s0", "or"], ["raw-s1", null]]);
});
test("PROV a heading is legal only at a source sentence start", () => {
  const c = { clauseId: "a", sentenceId: "x", text: "the workshop includes lunch", start: 9, end: 36 };
  const raw = "Updated: the workshop includes lunch.";
  assert.deepEqual(bindProvenance({ clauses: [c] }, raw, "source").headings, ["updated"]);
  assert.equal(bindProvenance({ clauses: [c] }, raw, "draft").ok, false);
});
test("PROV an unsafe raw draft HOLDs even when the clause is clean", () => {
  const r = run("The workshop includes sna\u200dcks.", snacks(), [OLD]);
  assert.equal(r.reason, "unsafe text");
});

// ---- invariant 2: subject ----------------------------------------------
test("SUBJ an implied marker on a verb frame HOLDs; on a place frame it is THIS_EVENT", () => {
  const e = snacks("Workshop includes snacks");
  e.clauses[0].spans!.subject = "implied";
  assert.equal(run("Workshop includes snacks.", e, [OLD]).reason, "missing subject");
  const place = ex(cl("Join us in Hall B", "F5", { relationVerb: "in", object: "Hall B" }));
  const srcPlace = src("p", "The event is in Hall B.", ex(cl("The event is in Hall B", "F5", { subject: "the event", relationVerb: "in", object: "Hall B" })));
  assert.equal(run("Join us in Hall B.", place, [srcPlace]).verdict, "CLEAR");
});

// ---- invariant 3: only --------------------------------------------------
test("ONLY one occurrence directly before the subject is scoped; a mid-clause one HOLDs", () => {
  const roles = { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badges" };
  const s = src("o", "Only attendees receive badges.", ex(cl("Only attendees receive badges", "F8", roles)));
  assert.equal(run("Only attendees receive badges.", ex(cl("Only attendees receive badges", "F8", roles)), [s]).verdict, "CLEAR");
  const mid = run("Attendees only receive badges.", ex(cl("Attendees only receive badges", "F8", roles)), [s]);
  assert.equal(mid.reason, "ambiguous only");
});

// ---- invariant 4: anchored money ---------------------------------------
test("MONEY anchored grammar: one currency, one strict amount, nothing else", () => {
  assert.deepEqual(parseMoney("Rs 500"), { value: "500/1", unit: "INR" });
  assert.deepEqual(parseMoney("500 Canadian dollars"), { value: "500/1", unit: "CAD" });
  assert.deepEqual(parseMoney("A$25"), { value: "25/1", unit: "AUD" });
  assert.deepEqual(parseMoney("EUR 500"), { value: "500/1", unit: "EUR" });
  assert.deepEqual(parseMoney("500 GBP"), { value: "500/1", unit: "GBP" });
  for (const bad of ["INR 5 00", "INR five 500", "USD 5 seats 00", "$5 00", "INR500", "Rs -500", "INR 500 only"]) {
    assert.equal(parseMoney(bad).value, null, bad);
  }
});

// ---- invariant 5: trusted lifecycle metadata ---------------------------
test("LIFE trusted supersedes retires the named source even without any marker word", () => {
  const newer = src("new", "The workshop includes lunch.", lunch("The workshop includes lunch"), { approvedAt: "2027-06-02T00:00:00Z", supersedes: ["old"] });
  assert.equal(run("The workshop includes snacks.", snacks(), [OLD, newer]).verdict, "HOLD");
  assert.equal(run("The workshop includes lunch.", lunch("The workshop includes lunch"), [OLD, newer]).verdict, "CLEAR");
});
test("LIFE a trusted correction that cannot be read taints the event", () => {
  const newer = src("new", "The workshop includes lunch.", ex(), { approvedAt: "2027-06-02T00:00:00Z", lifecycle: "correction" });
  assert.equal(run("The workshop includes snacks.", snacks(), [OLD, newer]).reason, "tainted source");
});
test("LIFE an unknown source heading taints; a known one with a readable body does not", () => {
  const unknown = src("u", "Heads up: the workshop includes lunch.", lunch(), { approvedAt: "2027-06-02T00:00:00Z" });
  assert.equal(run("The workshop includes snacks.", snacks(), [OLD, unknown]).reason, "tainted source");
  const known = src("k", "Update: the workshop includes snacks.", ex(cl("the workshop includes snacks", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" })), { approvedAt: "2027-06-02T00:00:00Z" });
  assert.equal(run("The workshop includes snacks.", snacks(), [OLD, known]).verdict, "CLEAR");
});
