// Design-level tests for the REDTEAM-10 allowlist grammars (VERIFIER-REPORT-11.md).
// 1. A source walk of every place typeClause consumes or skips clause text:
//    each site must be in the table below with the gate that admits it, and a
//    new, unlisted site fails this test.
// 2. Allowlist property: inside a declarative report prefix or condition range,
//    a token that is on NO list (a made-up word) inserted at any position, or
//    replacing any token, makes the clause HOLD, on draft and source sides. A
//    denylist would let those through; an allowlist cannot.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const code = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
const body = (name: string) => {
  const i = code.indexOf(`function ${name}(`);
  assert.ok(i >= 0, `${name} missing`);
  return code.slice(i, code.indexOf("\n}\n", i));
};

// Every consumption / skip site in typeClause and leftoverCheck, with the gate
// that makes it allowlist-only. Keys are exact source lines (trimmed).
const CONSUME_SITES: Record<string, string> = {
  "if (reportHandled) consumedCues.push(text.slice(0, rf.prefixEnd));": "report prefix: only after parseReportPrefix accepted it (unparsed -> HOLD earlier)",
  "if (condPhrase) consumedCues.push(condPhrase);": "condition range: only after parseConditionRange accepted it",
  "if (cmp) { comparator = cmp.cmp; consumedCues.push(cmp.phrase); }": "closed COMPARATOR_CUES phrase, typed into the comparator slot",
  "if (hasWord(lowN, cue)) consumedCues.push(cue);": "closed NEGATION_CUES, typed into the negation slot",
  "if (mod) { modality = mod.modality; consumedCues.push(mod.phrase); }": "closed MODALITY_CUES, typed into the modality slot",
  "for (const a of [...FUTURE_AUX, ...PAST_AUX]) if (hasWord(text, a)) consumedCues.push(a);": "closed tense auxiliaries, typed into the tense slot",
  "for (const p of authRes.phrases) consumedCues.push(p);": "closed AUTHORITY_CUES, typed into the authority slot",
  "if (nr.detRange) covered.push(nr.detRange);": "closed DETERMINER table, typed into quant",
  "covered.push(...lm.ranges);": "closed MATERIAL_NOUNS, typed into link identity",
};
const LEFTOVER_SKIPS = [
  "if (ranges.some(([s, e]) => tk.start >= s && tk.end <= e)) { flush(); continue; }",
  "if (QUANT_WORDS.has(t)) { leftovers.push(t); continue; }",
  "if (EVENT_VOCAB.has(t)) { runHasVocab = true; continue; }",
  "if (FUNCTION_WORDS.has(t)) continue;",
  "if (FRAMING_WORDS.has(t) && tk.end <= invitationEnd) continue;",
];

test("inv10 source walk: every consume/skip site is listed and allowlist-gated", () => {
  const tc = body("typeClause");
  const sites = tc.split("\n").map((l) => l.trim()).filter((l) => /consumedCues\.push|covered\.push/.test(l));
  assert.deepEqual(sites.sort(), Object.keys(CONSUME_SITES).sort(), "a consume site was added or changed");
  // both grammar-consumed ranges are pushed only after the unparsed gate
  const gate = tc.indexOf('if (exclusions.some((x) => x.force === "unparsed")) return');
  assert.ok(gate > 0, "unparsed gate missing");
  for (const s of Object.keys(CONSUME_SITES).slice(0, 2)) assert.ok(tc.indexOf(s) > gate, `${s} precedes the gate`);
  // the consumed condition text is exactly the range that was classified
  assert.match(tc, /const condPhrase = condRange \? text\.slice\(condRange\.start, condRange\.end\)/);
  assert.match(tc, /const exclusions = forceExclusions\(text, rf, condRange, policy\);/);
  // leftoverCheck skips only these closed-set tokens
  // (the token loop only; the entity loop above it skips a check, not text)
  const lo = body("leftoverCheck").split("for (const tk of toks)")[1] ?? "";
  const skips = lo.split("\n").map((l) => l.trim()).filter((l) => /\bcontinue\b/.test(l) && !l.startsWith("//"));
  assert.deepEqual(skips.filter((l) => !l.startsWith("if (!ph) continue;")).sort(), [...LEFTOVER_SKIPS].sort());
  // a classifier says "declarative" only through its grammar
  const rp = body("classifyReportPrefix");
  assert.equal((rp.match(/return "declarative"/g) ?? []).length, 1);
  assert.match(rp, /if \(parseReportPrefix\(text, thatIdx, policy\)\) return "declarative";/);
  const cc = body("classifyCondition");
  assert.equal((cc.match(/"declarative"/g) ?? []).length, 1);
  assert.match(cc, /return parseConditionRange\(text, range\) \? "declarative" : "unparsed";/);
  // the old denylist helpers are gone
  assert.doesNotMatch(code, /REQUEST_WORDS|WH_WORDS\b/);
});

// ---------------------------------------------------------------------------
const E = "E_INV10";
const POLICY = defaultPolicy({ aliases: { entry: ["entry"], registration: ["registration"], participants: ["participants"], "hall a": ["hall a"], "the organisers": ["the organisers"] } });
const one = (text: string, frame: Frame, roles: Roles): Extraction => ex(cl(text.replace(/\.$/, ""), frame, roles));
const src = (id: string, text: string, x: Extraction): SrcSpec => ({ sourceId: id, eventId: E, approvedAt: "2027-06-01T00:00:00Z", text, ex: x });
const kase = (id: string, expect: "CLEAR" | "HOLD", draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case =>
  ({ id, group: expect === "HOLD" ? "adversarial" : "clear", expect, eventId: E, draftText, draftEx, sources, policy: POLICY });
const free = (t: string, subject = "entry") => one(t, "F9", { subject, status: "free" });
const FREE = free("Entry is free.", "Entry");
const badges = (t: string) => one(t, "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" });

// declarative controls
const REPORTS = [
  "The organiser confirmed that entry is free.",
  "The organisers have formally confirmed that entry is free.",
  "The team did announce that entry is free.",
  "Our newsletter states that entry is free.",
];
const CONDS: Array<[string, (t: string) => Extraction]> = [
  ["Entry is free when registration is open.", (t) => free(t, "Entry")],
  ["Entry is free when the room is Hall A.", (t) => free(t, "Entry")],
  ["Participants who register early receive badges.", badges],
];
const NOVEL = ["zorbly", "quux", "Blarg"]; // on no list anywhere

for (const r of REPORTS) {
  test(`inv10 report control CLEARs both sides: ${r}`, () => {
    assert.equal(runCase(kase(r, "CLEAR", r, free(r), [src("s", "Entry is free.", FREE)])).verdict, "CLEAR");
    assert.equal(runCase(kase(r, "CLEAR", "Entry is free.", FREE, [src("s", r, free(r))])).verdict, "CLEAR");
  });
}
for (const [c, mk] of CONDS) {
  test(`inv10 condition control CLEARs: ${c}`, () => {
    assert.equal(runCase(kase(c, "CLEAR", c, mk(c), [src("s", c, mk(c))])).verdict, "CLEAR");
  });
}

// mutate every word slot of the prefix/range: insert before it, or replace it
function mutations(text: string, from: number, to: number): string[] {
  const words = text.slice(from, to).split(" ");
  const out: string[] = [];
  for (const n of NOVEL) for (let i = 0; i < words.length; i++) {
    const ins = [...words.slice(0, i), n, ...words.slice(i)].join(" ");
    const rep = [...words.slice(0, i), n, ...words.slice(i + 1)].join(" ");
    for (const m of [ins, rep]) {
      let t = text.slice(0, from) + m + text.slice(to);
      if (from === 0) t = t[0].toUpperCase() + t.slice(1);
      out.push(t);
    }
  }
  return out;
}

test("inv10 allowlist: an unlisted word anywhere in a report prefix HOLDs, draft and source", () => {
  let n = 0;
  for (const r of REPORTS) {
    for (const m of mutations(r, 0, r.indexOf(" that "))) {
      n++;
      assert.equal(runCase(kase(m, "HOLD", m, free(m), [src("s", "Entry is free.", FREE)])).verdict, "HOLD", `draft: ${m}`);
      assert.equal(runCase(kase(m, "HOLD", "Entry is free.", FREE, [src("s", m, free(m))])).verdict, "HOLD", `source: ${m}`);
    }
  }
  assert.ok(n >= 60, `only ${n} mutations`);
});

// A condition has OPEN slots (any lowercase noun/verb/adjective may fill them:
// "when quux is open" is grammatical and compared exactly on both sides), so
// its property is about the words that may never fill a slot: an unknown -ly
// adverb, and closed words of every class the red team used, inserted before
// any token of the range, must HOLD.
const NEVER_SLOT = ["zorbily", "whether", "why", "if", "perhaps", "maybe", "assuming", "supposing",
  // ("is"/"can" are left out: they are the grammar's own copula/modal slots)
  "does", "did", "has", "should", "not", "of", "among", "who", "which", "just", "exactly", "suppose"];
test("inv10 allowlist: a never-slot word inserted anywhere in a condition range HOLDs (self-backed)", () => {
  let n = 0;
  for (const [c, mk] of CONDS) {
    const s = c.search(/\b(when|who)\b/);
    const e = c.includes(" receive ") ? c.indexOf(" receive ") : c.length - 1;
    const words = c.slice(s, e).split(" ");
    for (const w of NEVER_SLOT) for (let i = 1; i <= words.length; i++) {
      const m = c.slice(0, s) + [...words.slice(0, i), w, ...words.slice(i)].join(" ") + c.slice(e);
      n++;
      assert.equal(runCase(kase(m, "HOLD", m, mk(m), [src("s", m, mk(m))])).verdict, "HOLD", m);
    }
  }
  assert.ok(n >= 150, `only ${n} mutations`);
});

// Shape probes the red-team suite does not use.
const SHAPES: Array<[string, "CLEAR" | "HOLD", string]> = [
  ["agreement: plural reporter + 3sg verb", "HOLD", "The organisers confirms that entry is free."],
  ["agreement: singular reporter + base verb", "HOLD", "The organiser confirm that entry is free."],
  ["perfect aux + non-participle", "HOLD", "The organiser has confirm that entry is free."],
  ["emphatic did + past", "HOLD", "The organiser did confirmed that entry is free."],
  ["two adverbs", "HOLD", "The organiser has formally publicly confirmed that entry is free."],
  ["bare plural reporter", "HOLD", "Organisers confirmed that entry is free."],
  ["two verbs", "HOLD", "The organiser noted confirmed that entry is free."],
  ["comma inside prefix", "HOLD", "The organiser, confirmed that entry is free."],
  ["alias reporter", "CLEAR", "The organisers stated that entry is free."],
];
for (const [name, expect, t] of SHAPES) test(`inv10 report shape ${name} -> ${expect}`, () => {
  assert.equal(runCase(kase(name, expect, t, free(t), [src("s", "Entry is free.", FREE)])).verdict, expect);
});
const CSHAPES: Array<[string, "CLEAR" | "HOLD", string]> = [
  ["hypothetical verb as noun", "HOLD", "Entry is free when suppose registration is open."],
  ["bare compound noun", "HOLD", "Entry is free when imagine registration is open."],
  ["negated condition", "HOLD", "Entry is free when registration is not open."],
  ["apostrophe in range", "HOLD", "Entry is free when registration isn't open."],
  ["modal other than can/will", "HOLD", "Entry is free when registration might open."],
  ["determiner compound", "CLEAR", "Entry is free when the student desk is open."],
  ["finite verb + object", "CLEAR", "Entry is free when the organiser opens registration."],
];
for (const [name, expect, t] of CSHAPES) test(`inv10 condition shape ${name} -> ${expect}`, () => {
  const x = free(t, "Entry");
  assert.equal(runCase(kase(name, expect, t, x, [src("s", t, x)])).verdict, expect);
});
