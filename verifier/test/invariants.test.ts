// Design-level tests for the REDTEAM-4 invariants. Spans are written by hand
// here (not through the build.ts stub), so each test pins the core's own rule.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { verify } from "../src/verify.ts";
import { StubExtractor, withRawOffsets } from "../src/extractor.ts";
import type { Extraction, ExtractedClause, RoleSpans, Span } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import { parseNumber, ratCmp, ratKey } from "../src/parse.ts";
import { textUnsafe } from "../src/pipeline.ts";
import { defaultPolicy } from "./build.ts";

const E = "E_INV";
const POLICY = defaultPolicy({ aliases: { attendees: ["attendees"] } });

// Span of the n-th exact (case-sensitive) occurrence of `surface` in `text`.
function at(text: string, surface: string, n = 0, claimed = surface): Span {
  let i = -1;
  for (let k = 0; k <= n; k++) i = text.indexOf(surface, i + 1);
  assert.ok(i >= 0, `test bug: ${surface} not in ${text}`);
  return { start: i, end: i + surface.length, surface: claimed };
}
let id = 0;
function clause(text: string, frame: Frame | undefined, spans: RoleSpans, sentenceId = "s1"): ExtractedClause {
  return { clauseId: `inv${++id}`, sentenceId, text, frame, spans };
}
interface Src { text: string; ex: Extraction; approvedAt?: string; }
// Separate draft and source tables: a draft whose text equals a source text
// must keep its own (possibly corrupted) extraction.
function run(draft: string, draftEx: Extraction, sources: Src[]) {
  const srcTable: Record<string, Extraction> = {};
  for (const s of sources) srcTable[s.text] = s.ex;
  const sourceSide = new StubExtractor(srcTable);
  // the draft side gets raw offsets the same way the stub gives the source side
  const extractor = { extractDraft: () => withRawOffsets(draft, draftEx), extractSource: (t: string) => sourceSide.extractSource(t) };
  return verify({
    draft, eventId: E, policy: POLICY,
    sources: sources.map((s, i) => ({ sourceId: `src${i}`, eventId: E, approvedAt: s.approvedAt ?? "2027-05-01", text: s.text })),
  }, extractor);
}
// F6 "<subj> includes <obj>" with honest spans.
function includes(text: string, subj: string, obj: string): Extraction {
  return { clauses: [clause(text, "F6", { subject: at(text, subj), relationVerb: at(text, "includes"), object: at(text, obj) })] };
}
const SRC_LABS: Src = { text: "The workshop includes labs.", ex: includes("The workshop includes labs", "The workshop", "labs") };

// ---- invariant 1: identity-bearing spans --------------------------------
test("INV1 honest spans CLEAR (control)", () => {
  const r = run("The workshop includes labs.", includes("The workshop includes labs", "The workshop", "labs"), [SRC_LABS]);
  assert.equal(r.verdict, "CLEAR", r.reason);
});
test("INV1 clause-initial capital folds, nothing else does", () => {
  const t = "The workshop includes labs";
  const ok = run(`${t}.`, { clauses: [clause(t, "F6", { subject: at(t, "The workshop", 0, "the workshop"), relationVerb: at(t, "includes"), object: at(t, "labs") })] }, [SRC_LABS]);
  assert.equal(ok.verdict, "CLEAR", ok.reason);
  const bad = run(`${t}.`, { clauses: [clause(t, "F6", { subject: at(t, "The workshop"), relationVerb: at(t, "includes"), object: at(t, "labs", 0, "Labs") })] }, [SRC_LABS]);
  assert.equal(bad.verdict, "HOLD");
  assert.equal(bad.reason, "role span");
});
test("INV1 out-of-bounds, empty, inverted and non-integer spans HOLD", () => {
  const t = "The workshop includes labs";
  for (const object of [
    { start: 22, end: 40, surface: "labs" }, { start: 22, end: 22, surface: "" },
    { start: 26, end: 22, surface: "labs" }, { start: 22.5, end: 26, surface: "labs" }, { start: -4, end: 0, surface: "labs" },
  ]) {
    const r = run(`${t}.`, { clauses: [clause(t, "F6", { subject: at(t, "The workshop"), relationVerb: at(t, "includes"), object })] }, [SRC_LABS]);
    assert.equal(r.verdict, "HOLD", JSON.stringify(object));
  }
});
test("INV1 a span inside a word fails the whole-token boundary", () => {
  const t = "The workshop includes notes";
  const r = run(`${t}.`, { clauses: [clause(t, "F6", { subject: at(t, "The workshop"), relationVerb: at(t, "includes"), object: at(t, "note") })] },
    [{ text: "The workshop includes note.", ex: includes("The workshop includes note", "The workshop", "note") }]);
  assert.equal(r.verdict, "HOLD");
  assert.equal(r.reason, "role span");
});
test("INV1 two roles on the same characters HOLD even when surfaces are equal", () => {
  const t = "The workshop includes labs";
  const r = run(`${t}.`, { clauses: [clause(t, "F6", { subject: at(t, "The workshop"), relationVerb: at(t, "includes"), object: at(t, "labs"), context: [at(t, "labs")] })] }, [SRC_LABS]);
  assert.equal(r.verdict, "HOLD");
});
test("INV1 the relation verb is a checked span: a verb not at its offsets HOLDs", () => {
  const t = "The workshop uses labs";
  const r = run(`${t}.`, { clauses: [clause(t, "F6", { subject: at(t, "The workshop"), relationVerb: { start: 13, end: 17, surface: "includes" }, object: at(t, "labs") })] }, [SRC_LABS]);
  assert.equal(r.verdict, "HOLD");
  assert.equal(r.reason, "role span");
});
test("INV1 invisible, combining, non-NFC and look-alike text never types", () => {
  for (const s of ["bad\u200bge", "bad\u2060ge", "ba\u0301dge", "b\u0430dge", "badge\u202e", "80\u00a0seats", "\u0661\u0662"]) {
    assert.equal(textUnsafe(`Attendees receive a ${s}`), true, JSON.stringify(s));
  }
  assert.equal(textUnsafe("Attendees receive a b\u00e1dge"), false); // precomposed Latin is NFC and fine
});
test("INV1 an implied subject is THIS_EVENT only, and its words still need coverage", () => {
  const t = "The lab includes labs";
  const r = run(`${t}.`, { clauses: [clause(t, "F6", { subject: "implied", relationVerb: at(t, "includes"), object: at(t, "labs") })] }, [SRC_LABS]);
  assert.equal(r.verdict, "HOLD");
});
test("INV1 a clause with no frame or no spans never types", () => {
  const t = "The workshop includes labs";
  const noFrame = run(`${t}.`, { clauses: [clause(t, undefined, { subject: at(t, "The workshop"), relationVerb: at(t, "includes"), object: at(t, "labs") })] }, [SRC_LABS]);
  assert.equal(noFrame.verdict, "HOLD");
  const noSpans = run(`${t}.`, { clauses: [{ clauseId: "ns", sentenceId: "s1", text: t, frame: "F6" }] }, [SRC_LABS]);
  assert.equal(noSpans.verdict, "HOLD");
});

// ---- invariant 2: per-clause coverage ------------------------------------
test("INV2 a role span pointing into a sibling clause cannot satisfy this clause", () => {
  const a = "The workshop includes snacks", b = "attendees receive labs";
  const draft = `${a}; ${b}.`;
  // object claims "labs" at b's offsets: out of a's bounds
  const ex: Extraction = { clauses: [
    clause(a, "F6", { subject: at(a, "The workshop"), relationVerb: at(a, "includes"), object: { start: 18, end: 22, surface: "labs" } }),
    clause(b, "F8", { subject: at(b, "attendees"), relationVerb: at(b, "receive"), recipient: at(b, "attendees"), object: at(b, "labs") }),
  ] };
  assert.equal(run(draft, ex, [SRC_LABS]).verdict, "HOLD");
});
test("INV2 an uncovered content word or quantifier is a leftover", () => {
  const t = "The workshop includes free labs";
  const r = run(`${t}.`, { clauses: [clause(t, "F6", { subject: at(t, "The workshop"), relationVerb: at(t, "includes"), object: at(t, "labs") })] }, [SRC_LABS]);
  assert.equal(r.verdict, "HOLD");
  const q = "The workshop includes labs each";
  const r2 = run(`${q}.`, { clauses: [clause(q, "F6", { subject: at(q, "The workshop"), relationVerb: at(q, "includes"), object: at(q, "labs") })] }, [SRC_LABS]);
  assert.equal(r2.verdict, "HOLD");
});

// ---- invariant 3: typed quantifiers ---------------------------------------
test("INV3 each/every/all/some/most/no on a role never equals the bare form", () => {
  for (const q of ["all", "every", "each", "some", "most", "no", "any", "both"]) {
    const t = `The workshop includes ${q} labs`;
    const r = run(`${t}.`, includes(t, "The workshop", `${q} labs`), [SRC_LABS]);
    assert.equal(r.verdict, "HOLD", q);
  }
});
test("INV3 the same quantifier on both sides CLEARs; a different one HOLDs", () => {
  const t = "The workshop includes all labs";
  const src: Src = { text: `${t}.`, ex: includes(t, "The workshop", "all labs") };
  assert.equal(run(`${t}.`, includes(t, "The workshop", "all labs"), [src]).verdict, "CLEAR");
  const u = "The workshop includes some labs";
  assert.equal(run(`${u}.`, includes(u, "The workshop", "some labs"), [src]).verdict, "HOLD");
});
test("INV3 a quantifier just before the subject span is typed", () => {
  const t = "All attendees receive a badge", s = "Attendees receive a badge";
  const ex = (x: string): Extraction => ({ clauses: [clause(x, "F8", { subject: at(x, x.startsWith("All") ? "attendees" : "Attendees", 0, "attendees"), relationVerb: at(x, "receive"), recipient: at(x, x.startsWith("All") ? "attendees" : "Attendees", 0, "attendees"), object: at(x, "a badge") })] });
  // claimed surface "attendees" over "attendees" (mid-clause, exact) and over "Attendees" (clause-initial fold)
  assert.equal(run(`${s}.`, ex(s), [{ text: `${s}.`, ex: ex(s) }]).verdict, "CLEAR");
  assert.equal(run(`${t}.`, ex(t), [{ text: `${s}.`, ex: ex(s) }]).verdict, "HOLD");
});
test("INV3 singular and plural objects are different cardinalities", () => {
  const t = "The workshop includes a lab";
  assert.equal(run(`${t}.`, includes(t, "The workshop", "a lab"), [SRC_LABS]).verdict, "HOLD");
});

// ---- invariant 4: exact numbers -------------------------------------------
test("INV4 BigInt integers and exact decimals never collapse", () => {
  assert.notEqual(parseNumber("9007199254740992").value, parseNumber("9007199254740993").value);
  assert.notEqual(parseNumber("0.1").value, parseNumber("0.10000000000000001").value);
  assert.equal(parseNumber("1.50").value, parseNumber("1.5").value);
  assert.equal(parseNumber("1.5").value, ratKey(3n, 2n));
  assert.equal(ratCmp(parseNumber("0.000000001").value!, parseNumber("0.000000002").value!), -1);
});
test("INV4 malformed, over-long, signed and ungrammatical numbers are rejected", () => {
  for (const s of ["9".repeat(31), "-1", "1e3", "080", "8,0", "1 000", "one-two", "one and two", "one hundred hundred", "one million million", "twenty hundred", "one two"]) {
    const p = parseNumber(s);
    assert.ok(p.value === null, `${s} parsed to ${p.value}`);
  }
  assert.equal(parseNumber("one hundred and twenty").value, ratKey(120n));
  assert.equal(parseNumber("twenty-five").value, ratKey(25n));
  assert.equal(parseNumber("two thousand and five").value, ratKey(2005n));
  assert.equal(parseNumber("a dozen").value, ratKey(12n));
});
test("INV4 durations compare as exact rational seconds", () => {
  const dur = (text: string, value: string): Extraction => ({ clauses: [clause(text, "F1", { subject: at(text, "The lab"), relationVerb: at(text, "lasts"), value: at(text, value) })] });
  const src: Src = { text: "The lab lasts 1.5 hours.", ex: dur("The lab lasts 1.5 hours", "1.5 hours") };
  assert.equal(run("The lab lasts 90 minutes.", dur("The lab lasts 90 minutes", "90 minutes"), [src]).verdict, "CLEAR");
  assert.equal(run("The lab lasts 5401 seconds.", dur("The lab lasts 5401 seconds", "5401 seconds"), [src]).verdict, "HOLD");
});

// ---- invariant 5: unreadable newer corrections taint ----------------------
const OLD: Src = { ...SRC_LABS, approvedAt: "2027-05-01" };
test("INV5 a marked source with an untypable clause taints the subject", () => {
  const t = "the workshop swaps labs for talks";
  const r = run("The workshop includes labs.", SRC_LABS.ex, [OLD, { text: `Updated: ${t}.`, approvedAt: "2027-05-02",
    ex: { clauses: [clause(t, "F6", { subject: at(t, "the workshop"), relationVerb: at(t, "swaps"), object: at(t, "talks") })] } }]);
  assert.equal(r.verdict, "HOLD");
  assert.equal(r.reason, "tainted source");
});
test("INV5 an empty marked correction taints the whole event", () => {
  const r = run("The workshop includes labs.", SRC_LABS.ex, [OLD, { text: "Revised: see the new plan.", approvedAt: "2027-05-02", ex: { clauses: [] } }]);
  assert.equal(r.verdict, "HOLD");
});
test("INV5 any source with a malformed approvedAt taints what it names", () => {
  for (const bad of ["not-a-time", "2027-99-99", "2027-02-30", "2027-05-01T25:00:00Z", ""]) {
    const r = run("The workshop includes labs.", SRC_LABS.ex, [OLD, { text: "Updated: The workshop includes labs.", approvedAt: bad, ex: includes("The workshop includes labs", "The workshop", "labs") }]);
    assert.equal(r.verdict, "HOLD", bad);
  }
});
test("INV5 control: a readable agreeing update does not taint", () => {
  const agree = run("The workshop includes labs.", SRC_LABS.ex, [OLD, { text: "Updated: The workshop includes labs.", approvedAt: "2027-05-02", ex: includes("The workshop includes labs", "The workshop", "labs") }]);
  assert.equal(agree.verdict, "CLEAR", agree.reason);
});
// REDTEAM13 reverses the old "unmarked untypable source does not taint"
// control: an approved source with an unreadable clause is quarantined, marked
// or not, and taints the subjects it names.
test("INV5 (REDTEAM13) an unmarked untypable source taints the subject it names", () => {
  const t = "the workshop swaps labs for talks";
  const noise = run("The workshop includes labs.", SRC_LABS.ex, [OLD, { text: `${t}.`, approvedAt: "2027-05-02",
    ex: { clauses: [clause(t, "F6", { subject: at(t, "the workshop"), relationVerb: at(t, "swaps"), object: at(t, "talks") })] } }]);
  assert.equal(noise.verdict, "HOLD");
  assert.equal(noise.reason, "tainted source");
});

// ---- invariant 6: full URL and material identity -------------------------
function link(text: string, dest: string): Extraction {
  return { clauses: [clause(text, "F11", { subject: "implied", link: at(text, dest) })] };
}
test("INV6 fragment, query and material noun are all part of link identity", () => {
  const base = "The guide link is https://example.org/guide#start";
  const src: Src = { text: `${base}.`, ex: link(base, "https://example.org/guide#start") };
  assert.equal(run(`${base}.`, link(base, "https://example.org/guide#start"), [src]).verdict, "CLEAR");
  const frag = "The guide link is https://example.org/guide#end";
  assert.equal(run(`${frag}.`, link(frag, "https://example.org/guide#end"), [src]).verdict, "HOLD");
  const query = "The guide link is https://example.org/guide?x=1#start";
  assert.equal(run(`${query}.`, link(query, "https://example.org/guide?x=1#start"), [src]).verdict, "HOLD");
  const mat = "The form link is https://example.org/guide#start";
  assert.equal(run(`${mat}.`, link(mat, "https://example.org/guide#start"), [src]).verdict, "HOLD");
  const bare = "The slides are on the event page", other = "The recording is on the event page";
  assert.equal(run(`${bare}.`, link(bare, "event page"), [{ text: `${other}.`, ex: link(other, "event page") }]).verdict, "HOLD");
});
