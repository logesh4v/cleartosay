// Design-level tests for the REDTEAM-10 allowlist grammars (VERIFIER-REPORT-11.md).
// 1. A source walk of every place typeClause consumes or skips clause text:
//    each site must be in the table below with the gate that admits it, and a
//    new, unlisted site fails this test.
// 2. Allowlist property: inside a declarative report prefix or condition range,
//    a token that is on NO list (a made-up word) inserted at any position, or
//    replacing any token, makes the clause HOLD, on draft and source sides. A
//    denylist would let those through; an allowlist cannot.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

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
  "for (const a of [...FUTURE_AUX, ...PAST_AUX]) if (hasWord(coreForNeg, a)) consumedCues.push(a);": "closed tense auxiliaries of the asserted core, typed into the tense slot",
  "for (const p of authRes.phrases) consumedCues.push(p);": "closed AUTHORITY_CUES, typed into the authority slot",
  "if (nr.detRange) covered.push(nr.detRange);": "closed DETERMINER table, typed into quant",
  "covered.push(...lm.ranges);": "closed MATERIAL_NOUNS, typed into link identity",
  // REDTEAM22: replaces the positional invitationEnd skip below
  "if (frag) covered.push(...frag.invitation);": "closed invitation opener, only after impliedFragment parsed the whole clause",
  // REDTEAM24 (conductor ruling, fix round 24): STATUS copula "remains"/"remain"
  "if (m && ss) covered.push([ss.end + m[1].length, ss.end + m[1].length + m[2].length]);": "closed copula word list (remains, remain) in STATUS_COPULA_GAP, only when it is the whole gap between the subject span and the status span",
  "covered.push(...vg.cover);": "REDTEAM30: exactly the has/have/did tokens the typed verb group (verbGroup) validated",
  "covered.push(...vg.chainCover);": "REDTEAM31: the other chain tokens (modal, tense and function auxiliaries) verbGroup validated, by position",
  "covered.push(...frameConnectors(text, sc.list, covered, c.frame, relationId, roles.status));": "REDTEAM32: the frame connectors frameConnectors licensed, by exact position before their role",
};
const LEFTOVER_SKIPS = [
  "if (ranges.some(([s, e]) => tk.start >= s && tk.end <= e)) { flush(); continue; }",
  "if (QUANT_WORDS.has(t)) { leftovers.push(t); continue; }",
  "if (EVENT_VOCAB.has(t)) { runHasVocab = true; continue; }",
  "if (FUNCTION_WORDS.has(t)) continue;",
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
  assert.match(tc, /const exclusions = forceExclusions\(text, rf, condRange, policy, sc\.list\);/);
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
  assert.match(cc, /return parseConditionRange\(text, range, boundSubject\(text, range\.start, list\)\) \? "declarative" : "unparsed";/);
  // the old denylist helpers are gone
  assert.doesNotMatch(code, /REQUEST_WORDS|WH_WORDS\b/);
});

// ---------------------------------------------------------------------------
const E = "E_INV10";
const POLICY: Policy = { ...defaultPolicy({ aliases: { entry: ["entry"], registration: ["registration"], participants: ["participants"], "hall a": ["hall a"], "the organisers": ["the organisers"] } }),
  // REDTEAM17 ruling: an undeclared configured alias is a proper name (exact
  // case); these common nouns are declared, so the probes test grammar, not case.
  caseInsensitive: ["entry", "registration", "participants"] };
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

// Closed words of every class the red team used, inserted before any token of
// the range, must HOLD. (REDTEAM11 closed every condition slot; the arbitrary-
// token property is tested in the "inv11" block at the end of this file.)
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

// ---------------------------------------------------------------------------
// REDTEAM11 (VERIFIER-REPORT-12.md): no grammar slot accepts an arbitrary
// token. Every slot of the condition grammar and of the report prefix is a
// closed table; a made-up word, an epistemic verb, or a quantity put into, or
// in place of, any token of a parsed range HOLDs.
// ---------------------------------------------------------------------------
const hallA = (t: string) => one(t, "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" });
const CONDS11: Array<[string, (t: string) => Extraction, RegExp]> = [
  ["Entry is free when registration is open.", (t) => free(t, "Entry"), /\.$/],
  ["Entry is free when the room is Hall A.", (t) => free(t, "Entry"), /\.$/],
  ["Entry is free when Room 2 is ready.", (t) => free(t, "Entry"), /\.$/],
  ["Entry is free when the main hall opens.", (t) => free(t, "Entry"), /\.$/],
  ["Entry is free when doors open early.", (t) => free(t, "Entry"), /\.$/],
  ["Entry is free when the organiser opens registration.", (t) => free(t, "Entry"), /\.$/],
  ["Entry is free when the student card is shown.", (t) => free(t, "Entry"), /\.$/],
  ["Participants who register early receive badges.", badges, / receive /],
  ["Participants who can join receive badges.", badges, / receive /],
  ["Hall A, which is the larger room, holds 80 people.", hallA, /, holds /],
];
const selfCase = (id: string, expect: "CLEAR" | "HOLD", t: string, mk: (t: string) => Extraction) =>
  runCase(kase(id, expect, t, mk(t), [src("s", t, mk(t))])).verdict;
for (const [c, mk] of CONDS11) test(`inv11 condition control CLEARs: ${c}`, () => {
  assert.equal(selfCase(c, "CLEAR", c, mk), "CLEAR");
});

// arbitrary tokens: made-up words of every shape, epistemic/evidential verbs,
// and quantities (number words, digits, units, ordinals, currency)
const ARBITRARY = ["quux", "zorbs", "zorbed", "Blarg", "Qx", "seems", "appears", "looks", "feels", "risks",
  "suggests", "seem", "eighty", "80", "seats", "percent", "dollars", "first", "fifty"];
test("inv11 closed slots: an arbitrary token inserted at, or replacing, any condition token HOLDs", () => {
  let n = 0;
  for (const [c, mk, endRe] of CONDS11) {
    const s = c.search(/\b(when|who|which)\b/);
    const e = c.search(endRe);
    const words = c.slice(s, e).split(" ");
    for (const a of ARBITRARY) for (let i = 1; i <= words.length; i++) {
      const muts = [[...words.slice(0, i), a, ...words.slice(i)]];
      // a name ID ("Hall A", "Room 2") replaced by another ID is a different
      // name, compared exactly; that is the ID slot's own closed class
      const idSwap = /^[0-9]+$/.test(a) && /^([A-Z]|[0-9]+)$/.test(words[i] ?? "");
      if (i < words.length && !idSwap) muts.push([...words.slice(0, i), a, ...words.slice(i + 1)]);
      for (const m of muts) {
        const t = c.slice(0, s) + m.join(" ") + c.slice(e);
        if (t === c) continue;
        n++;
        assert.equal(selfCase(t, "HOLD", t, mk), "HOLD", t);
      }
    }
  }
  assert.ok(n >= 1000, `only ${n} mutations`);
});

// subject-verb and subject-copula agreement inside the condition
const AGREE: Array<[string, "CLEAR" | "HOLD", (t: string) => Extraction]> = [
  ["Participants who registers receive badges.", "HOLD", badges],
  ["Participants who is ready receive badges.", "HOLD", badges],
  ["Participants who are ready receive badges.", "CLEAR", badges],
  ["Entry is free when doors opens.", "HOLD", (t) => free(t, "Entry")],
  ["Entry is free when registration open.", "HOLD", (t) => free(t, "Entry")],
  ["Entry is free when doors is open.", "HOLD", (t) => free(t, "Entry")],
  ["Entry is free when doors are open.", "CLEAR", (t) => free(t, "Entry")],
  ["Entry is free when registration closed.", "CLEAR", (t) => free(t, "Entry")],
  ["Entry is free when tickets sell out.", "CLEAR", (t) => free(t, "Entry")],
  ["Entry is free when tickets sell.", "HOLD", (t) => free(t, "Entry")],
  ["Entry is free when capacity is full.", "HOLD", (t) => free(t, "Entry")],
  ["Entry is free when Room two is ready.", "HOLD", (t) => free(t, "Entry")],
];
for (const [t, expect, mk] of AGREE) test(`inv11 condition agreement ${t} -> ${expect}`, () => {
  assert.equal(selfCase(t, expect, t, mk), expect);
});

// static: the condition grammar has no open-word helper or open regex slot
test("inv11 static: parseConditionRange reads only closed tables", () => {
  const pc = body("parseConditionRange");
  assert.doesNotMatch(code, /function openWord\(|function nameWord\(|CLOSED_CLASS/);
  assert.doesNotMatch(pc, /\[a-z\]\[a-z-\]\*|\[A-Z\]\[a-z\]\+/, "an open word regex is back in a slot");
  for (const t of ["CONDITION_NOUNS", "CONDITION_VERB_FORMS", "CONDITION_STATES", "CONDITION_MODIFIERS", "CONDITION_NAME_HEADS", "conditionQuantity"]) {
    assert.match(pc, new RegExp(t), `${t} not used`);
  }
});

// report verb slot: entailing verbs reduce; communication verbs never do
const ENTAILING = ["confirmed", "verified", "documented", "showed", "clarified", "stated", "announced", "declared", "reiterated"];
const COMMUNICATION = ["mentioned", "noted", "wrote"];
test("inv11 report verbs: only the pinned entailing set reduces", async () => {
  const t = await import("../src/tables.ts");
  const lemmas = new Set(Object.keys(t.REPORT_VERB_FORMS).filter((k) => t.REPORT_VERB_FORMS[k].has("base")));
  assert.deepEqual([...lemmas].sort(), ["announce", "clarify", "confirm", "declare", "document", "reiterate", "show", "state", "verify"]);
  for (const v of ["mention", "mentions", "note", "notes", "write", "wrote", "written"]) assert.ok(!t.REPORT_VERB_FORMS[v], v);
});
for (const v of ENTAILING) test(`inv11 entailing report verb reduces both sides: ${v}`, () => {
  const r = `The organiser ${v} that entry is free.`;
  assert.equal(runCase(kase(r, "CLEAR", r, free(r), [src("s", "Entry is free.", FREE)])).verdict, "CLEAR");
  assert.equal(runCase(kase(r, "CLEAR", "Entry is free.", FREE, [src("s", r, free(r))])).verdict, "CLEAR");
});
for (const v of COMMUNICATION) test(`inv11 communication verb is attribution, never the fact: ${v}`, () => {
  const r = `The organiser ${v} that entry is free.`;
  const other = `The team ${v} that entry is free.`;
  assert.equal(runCase(kase(r, "HOLD", r, free(r), [src("s", "Entry is free.", FREE)])).verdict, "HOLD", "draft side");
  assert.equal(runCase(kase(r, "HOLD", "Entry is free.", FREE, [src("s", r, free(r))])).verdict, "HOLD", "source side");
  assert.equal(runCase(kase(r, "HOLD", r, free(r), [src("s", other, free(other))])).verdict, "HOLD", "other reporter");
  assert.equal(runCase(kase(r, "CLEAR", r, free(r), [src("s", r, free(r))])).verdict, "CLEAR", "same attribution");
});
// an unlisted communication verb in the verb slot is unparsed, both sides
for (const v of ["said", "posted", "shared", "added", "suggested", "told", "hinted", "implied", "tweeted"]) test(`inv11 unlisted report verb HOLDs: ${v}`, () => {
  const r = `The organiser ${v} that entry is free.`;
  assert.equal(runCase(kase(r, "HOLD", r, free(r), [src("s", "Entry is free.", FREE)])).verdict, "HOLD");
  assert.equal(runCase(kase(r, "HOLD", "Entry is free.", FREE, [src("s", r, free(r))])).verdict, "HOLD");
});

// ---------------------------------------------------------------------------
// REDTEAM12 design: condition verbs take only their listed argument shapes,
// who/which agreement reads only the closed noun-number table, and a one-letter
// Roman numeral is never a name id.
test("inv12 static: no suffix agreement guess and no shared object path", () => {
  const pc = body("parseConditionRange");
  const an = body("antecedent");
  for (const [name, b] of [["parseConditionRange", pc], ["antecedent", an]] as const) {
    assert.doesNotMatch(b, /s\$\/|endsWith\(\s*["']s["']\s*\)|\[a-z\]\{2,\}s|slice\(-1\)/, `${name} guesses number from spelling`);
  }
  assert.doesNotMatch(code, /function antecedentNumber\(/, "the old suffix-guess helper is back");
  assert.match(an, /NOUN_NUMBER\[/, "antecedent does not read NOUN_NUMBER");
  assert.doesNotMatch(pc, /objOk/, "a global objOk object path is back");
  assert.match(pc, /CONDITION_VERB_SHAPES\[/, "verb arguments are not read from CONDITION_VERB_SHAPES");
  assert.match(body("nameId"), /ROMAN_LETTER_IDS/, "name ids do not reject one-letter Roman numerals");
});

test("inv12 every condition verb accepts exactly its listed subject/object classes", async () => {
  const { parseConditionRange } = await import("../src/pipeline.ts");
  const t = await import("../src/tables.ts");
  const nouns = Object.entries(t.CONDITION_NOUNS);
  const forms: Array<[string, string, string]> = []; // [surface, lemma, form]
  for (const [w, f] of Object.entries(t.CONDITION_VERB_FORMS)) for (const k of f.forms) if (k !== "base") forms.push([w, f.lemma, k]);
  let n = 0;
  for (const [vw, lemma, form] of forms) {
    const shapes = t.CONDITION_VERB_SHAPES[lemma];
    assert.ok(shapes && shapes.length, `${lemma} has no listed shape`);
    for (const [sw, s] of nouns) {
      if (form === "s" && s.num !== "sg") continue; // agreement is tested elsewhere
      const subjOk = (pred: (sh: (typeof shapes)[number]) => boolean) => shapes.some((sh) => sh.subj.has(s.cls) && pred(sh));
      // intransitive: bare only when no particle is required; a particle only
      // when that lemma's shape lists it (REDTEAM13)
      const intr = `Entry is free when the ${sw} ${vw}`;
      const r = (x: string) => parseConditionRange(x, { start: x.indexOf("when"), end: x.length });
      assert.equal(r(intr), subjOk((sh) => sh.obj === null && !sh.particleRequired), intr); n++;
      for (const p of [...t.CONDITION_PARTICLES, "away", "off", "in"]) {
        const withP = `${intr} ${p}`;
        assert.equal(r(withP), subjOk((sh) => sh.obj === null && !!sh.particles?.has(p)), withP); n++;
      }
      for (const [ow, o] of nouns) {
        const tr = `${intr} the ${ow}`;
        assert.equal(r(tr), subjOk((sh) => !!sh.obj && sh.obj.has(o.cls)), tr); n++;
      }
    }
  }
  assert.ok(n >= 5000, `only ${n} verb-argument combinations`);
});

test("inv12 who/which agreement reads only the closed noun-number table", async () => {
  const { parseConditionRange } = await import("../src/pipeline.ts");
  const t = await import("../src/tables.ts");
  // the bound subject is the "The <w>" span right before ", which"
  const r = (x: string) => parseConditionRange(x, { start: x.indexOf("which"), end: x.indexOf(",", x.indexOf("which")) },
    { start: 0, end: x.indexOf(","), surface: x.slice(0, x.indexOf(",")) });
  const words = [...Object.keys(t.NOUN_NUMBER), "glass", "campuses", "address", "alumni", "fish", "sheep", "criteria", "bonus", "kids", "folks"];
  for (const w of words) {
    const num = Object.hasOwn(t.NOUN_NUMBER, w) ? t.NOUN_NUMBER[w] : undefined;
    const sg = `The ${w}, which is ready, includes snacks.`;
    const pl = `The ${w}, which are ready, includes snacks.`;
    assert.equal(r(sg), num === "sg", sg);
    assert.equal(r(pl), num === "pl", pl);
  }
});

test("inv12 one-letter Roman numerals are never condition name ids", async () => {
  const { parseConditionRange } = await import("../src/pipeline.ts");
  const t = await import("../src/tables.ts");
  const r = (x: string) => parseConditionRange(x, { start: x.indexOf("when"), end: x.length });
  for (const h of t.CONDITION_NAME_HEADS) {
    for (const id of ["I", "V", "X", "L", "C", "D", "M"]) assert.equal(r(`Entry is free when ${h} ${id} is ready`), false, `${h} ${id}`);
    for (const id of ["A", "B", "2"]) assert.equal(r(`Entry is free when ${h} ${id} is ready`), true, `${h} ${id}`);
  }
});

// ---------------------------------------------------------------------------
// REDTEAM13 design: who/which binds to the subject span right before it,
// particles are listed per verb shape, an event-verb participle is no settled
// state, proper-name-capable subjects keep their case, the reporter's own
// auxiliary is no slot, and an approved source with an unreadable clause is
// quarantined (supports no CLEAR, taints what it names).
const many = (parts: Array<[string, Frame, Roles]>): Extraction =>
  ex(...parts.map(([t, f, r], i) => cl(t.replace(/\.$/, ""), f, r, null, `s${i + 1}`)));
const self = (t: string, x: Extraction, expect: "CLEAR" | "HOLD") => runCase(kase(t, expect, t, x, [src("s", t, x)])).verdict;

test("inv13 static: particles and who/which subjects come only from their bound structure", () => {
  const pc = body("parseConditionRange");
  assert.match(pc, /s\.particles\?\.has\(/, "a particle is accepted without reading its VerbShape");
  assert.doesNotMatch(pc, /s\.particle ===|particle\(j\) && j \+ 1 === ts\.length\)(?!\s*&&)/, "a shape-free particle path is back");
  assert.match(pc, /if \(!subject\) return false;/, "who/which parses without a bound subject span");
  assert.match(body("antecedent"), /subject\.start/, "antecedent does not read the bound subject span");
  assert.doesNotMatch(body("antecedent"), /t\.end <= start\)/, "antecedent reads the last raw token before the marker again");
});

test("inv13 every particle is accepted exactly where a VerbShape lists it (who/which too)", async () => {
  const t = await import("../src/tables.ts");
  for (const [lemma, shapes] of Object.entries(t.CONDITION_VERB_SHAPES)) {
    if (!shapes.some((sh) => sh.subj.has("person"))) continue;
    const verb = Object.entries(t.CONDITION_VERB_FORMS).find(([, f]) => f.lemma === lemma && f.forms.has("base"))![0];
    for (const p of [...t.CONDITION_PARTICLES, "away", "off"]) {
      const listed = shapes.some((sh) => sh.subj.has("person") && sh.obj === null && !!sh.particles?.has(p));
      const s = `Participants who ${verb} ${p} receive badges.`;
      assert.equal(self(s, badges(s), listed ? "CLEAR" : "HOLD"), listed ? "CLEAR" : "HOLD", s);
    }
  }
});

test("inv13 who/which with a context span between it and the subject HOLDs; adjacent subject parses", () => {
  const inc = (t: string, subject: string, verb: string, context?: string) =>
    one(t, "F6", { subject, relationVerb: verb, object: "snacks", ...(context ? { context: [context] } : {}) });
  for (const [s, subj, v, ctx] of [
    ["The class, with participants, which are ready, includes snacks.", "The class", "includes", "with participants"],
    ["The class, with participants, which is ready, includes snacks.", "The class", "includes", "with participants"],
    ["The buses, near the organiser, which is ready, include snacks.", "The buses", "include", "near the organiser"],
    ["The buses, near the organiser, which are ready, include snacks.", "The buses", "include", "near the organiser"],
  ] as const) assert.equal(self(s, inc(s, subj, v, ctx), "HOLD"), "HOLD", s);
  for (const [s, subj, v] of [
    ["The class, which is ready, includes snacks.", "The class", "includes"],
    ["The buses, which are ready, include snacks.", "The buses", "include"],
  ] as const) assert.equal(self(s, inc(s, subj, v), "CLEAR"), "CLEAR", s);
  // a relative clause after the object binds to no subject
  const o = "The workshop includes lunch for students who register.";
  assert.equal(self(o, one(o, "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch", context: ["for students"] }), "HOLD"), "HOLD", o);
});

test("inv13 a state that is a condition verb's past form is not a settled state", async () => {
  const t = await import("../src/tables.ts");
  const { parseConditionRange, eventParticiple } = await import("../src/pipeline.ts");
  const r = (x: string) => parseConditionRange(x, { start: x.indexOf("when"), end: x.length });
  for (const w of t.CONDITION_STATES) {
    const x = `Entry is free when the doors are ${w}`;
    assert.equal(r(x), !eventParticiple(w), x);
  }
  assert.ok(eventParticiple("closed") && eventParticiple("opened") && !eventParticiple("open"));
});

test("inv13 proper-name-capable subjects keep their case; common role words fold", () => {
  for (const w of ["May", "March", "Will", "Bill", "Turkey", "Kiro", "Nova"]) {
    const d = `The organiser confirmed that ${w} includes snacks.`;
    const s = `The organiser confirmed that ${w.toLowerCase()} includes snacks.`;
    const x = (t: string, subj: string) => one(t, "F6", { subject: subj, relationVerb: "includes", object: "snacks" });
    assert.equal(runCase(kase(d, "HOLD", d, x(d, w.toLowerCase()), [src("s", s, x(s, w.toLowerCase()))])).verdict, "HOLD", d);
    assert.equal(runCase(kase(d, "HOLD", d, x(d, w), [src("s", s, x(s, w.toLowerCase()))])).verdict, "HOLD", `${d} exact surface`);
  }
  const d = "The organiser confirmed that the workshop includes snacks.";
  const x = (t: string, subj: string) => one(t, "F6", { subject: subj, relationVerb: "includes", object: "snacks" });
  assert.equal(runCase(kase(d, "CLEAR", d, x(d, "The workshop"), [src("s", "The workshop includes snacks.", x("The workshop includes snacks.", "The workshop"))])).verdict, "CLEAR");
});

test("inv13 tense and modality come from the asserted core, not the reporter's auxiliary", () => {
  const hb = (t: string, v: string) => one(t, "F1", { subject: "Hall B", relationVerb: v, value: "120 seats" });
  const base = "Hall B has 120 seats.";
  for (const r of ["The venue had formally stated that Hall B has 120 seats.", "The organisers have stated that Hall B has 120 seats.", "The organisers did verify that Hall B has 120 seats."]) {
    assert.equal(runCase(kase(r, "CLEAR", r, hb(r, "has"), [src("s", base, hb(base, "has"))])).verdict, "CLEAR", r);
  }
  for (const r of ["The venue stated that Hall B had 120 seats.", "The venue stated that Hall B will have 120 seats.", "The venue stated that Hall B may have 120 seats."]) {
    const v = r.includes(" had ") ? "had" : "have";
    assert.equal(runCase(kase(r, "HOLD", r, hb(r, v), [src("s", base, hb(base, "has"))])).verdict, "HOLD", r);
  }
});

// Each unreadable second sentence makes the whole approved source unusable:
// the readable sentence beside it supports nothing, and the source taints its
// subject or (no resolvable subject) the event, so a clean second source
// cannot back the claim either.
const UNREADABLE: Array<[string, Frame, Roles]> = [
  ["It holds 41 people", "F1", { subject: "It", relationVerb: "holds", value: "41 people" }],
  ["They swap labs for talks", "F6", { subject: "They", relationVerb: "swap", object: "talks" }],
  ["Hall A holds about 40 people", "F1", { subject: "Hall A", relationVerb: "holds", value: "about 40 people" }],
  ["Hall A seems full", "F9", { subject: "Hall A", status: "full" }],
  ["Hall A holds 41 people when doors are closed", "F1", { subject: "Hall A", relationVerb: "holds", value: "41 people" }],
];
test("inv13 an approved source with an unreadable clause supports no CLEAR", async () => {
  const { typeExtraction } = await import("../src/pipeline.ts");
  const { quarantined } = await import("../src/verify.ts");
  const d = "Hall A holds 131 people.";
  const fact: [string, Frame, Roles] = ["Hall A holds 131 people", "F1", { subject: "Hall A", relationVerb: "holds", value: "131 people" }];
  const dx = one(d, ...fact.slice(1) as [Frame, Roles]);
  // control: the readable sentence alone backs the claim
  assert.equal(runCase(kase("ctl", "CLEAR", d, dx, [src("s", d, one(d, ...fact.slice(1) as [Frame, Roles]))])).verdict, "CLEAR");
  for (const bad of UNREADABLE) {
    const text = `${fact[0]}. ${bad[0]}.`;
    const sx = many([fact, bad]);
    const typed = typeExtraction(sx, E, POLICY);
    assert.ok(typed.some((t) => t.kind === "hold"), `${bad[0]} was readable, pick another probe`);
    assert.ok(quarantined(typed), bad[0]);
    assert.equal(runCase(kase(text, "HOLD", d, dx, [src("q", text, sx)])).verdict, "HOLD", text);
    // a clean second source cannot back it past the quarantined one
    assert.equal(runCase(kase(`${text} +clean`, "HOLD", d, dx, [src("q", text, sx), src("c", d, one(d, ...fact.slice(1) as [Frame, Roles]))])).verdict, "HOLD", `${text} + clean source`);
  }
});
