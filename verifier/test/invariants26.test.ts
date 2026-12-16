// Fix round 26 invariants (REDTEAM-26): sentence force on raw punctuation with
// an abbreviation validator, per-clause lexical correction markers, licensed
// base-form "be", and a bracket that splits a glued token. Each fix is tested
// as the draft and as the source.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";
import { typeClause } from "../src/pipeline.ts";

const E = "E_INV_26";
const ALIASES: Record<string, string[]> = {
  "hall a": ["hall-a"], "hall b": ["hall-b"], entry: ["entry"], workshop: ["workshop"], registration: ["registration"],
  asha: ["asha"], meena: ["meena"], ravi: ["ravi"],
  "dr. asha": ["dr-asha"], "u.s. hall": ["us-hall"], "acme inc.": ["acme-inc"], "ravi jr.": ["ravi-jr"],
  "hall a. hold": ["hall-a"], "hall a! hold": ["hall-a"], "hall a... hold": ["hall-a"], "entry. be": ["entry"],
  "hall a.. hold": ["hall-a"], "acme inc. hold": ["acme-inc"], "a. hall": ["hall-a"],
  "updated hall": ["updated-hall"], "moved hall": ["moved-hall"],
};
const PROPER: Record<string, string> = {
  "hall a": "Hall A", "hall b": "Hall B", asha: "Asha", meena: "Meena", ravi: "Ravi",
  "dr. asha": "Dr. Asha", "u.s. hall": "U.S. Hall", "acme inc.": "Acme Inc.", "ravi jr.": "Ravi Jr.",
  "hall a. hold": "Hall A. Hold", "hall a! hold": "Hall A! Hold", "hall a... hold": "Hall A... Hold", "entry. be": "Entry. Be",
  "hall a.. hold": "Hall A.. Hold", "acme inc. hold": "Acme Inc. Hold", "a. hall": "A. Hall",
  "updated hall": "Updated Hall", "moved hall": "Moved Hall",
};
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES,
  caseInsensitive: ["entry", "workshop", "registration"], properForms: PROPER };

type Post = [string, Frame, Roles];
const clause = (t: string, f: Frame, r: Roles, s = "s1"): ExtractedClause => cl(t.replace(/[.!]$/, ""), f, r, null, s);
const one = (t: string, f: Frame, r: Roles): Extraction => ex(clause(t, f, r));
const src = (id: string, [t, f, r]: Post, extra: Partial<SrcSpec> = {}): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text: t, ex: one(t, f, r), ...extra });
const run = (d: Post, sources: SrcSpec[]) => {
  const [dt, df, dr] = d;
  return runCase({ id: dt, group: "named", expect: "HOLD", eventId: E, draftText: dt, draftEx: one(dt, df, dr), sources, policy: POLICY } as Case).verdict;
};
const verdict = (d: Post, s: Post) => run(d, [src("s1", s)]);
const reason = ([t, f, r]: Post) => {
  const tc = typeClause(one(t, f, r).clauses[0], E, POLICY);
  return tc.kind === "hold" ? tc.reason : tc.kind;
};
const both = (bad: Post, good: Post) => {
  assert.equal(verdict(bad, good), "HOLD", `draft ${bad[0]}`);
  assert.equal(verdict(good, bad), "HOLD", `source ${bad[0]}`);
};
const qty = (t: string, s: string, v: string, n: string): Post => [t, "F1", { subject: s, relationVerb: v, value: n }];
const HALL = qty("Hall A holds 80 seats.", "Hall A", "holds", "80 seats");
const ENTRY: Post = ["Entry is free.", "F9", { subject: "Entry", status: "free" }];
const rep = (t: string, s: string, v: string, o: string): Post => [t, "F6", { subject: s, relationVerb: v, object: o }];

// ---- fix 1: a declared name never swallows a sentence boundary ----
const SWALLOW: Array<[Post, Post]> = [
  [["Hall A. Hold, 80 seats.", "F2", { subject: "Hall A. Hold", value: "80 seats" }], HALL],
  [["Hall A! Hold, 80 seats.", "F2", { subject: "Hall A! Hold", value: "80 seats" }], HALL],
  [["Hall A... Hold, 80 seats.", "F2", { subject: "Hall A... Hold", value: "80 seats" }], HALL],
  [["Hall A.. Hold, 80 seats.", "F2", { subject: "Hall A.. Hold", value: "80 seats" }], HALL],
  [["Entry. Be free.", "F9", { subject: "Entry. Be", status: "free" }], ENTRY],
  // a post-nominal followed by a base-form predicate, inside and after the span
  [["Acme Inc. Hold, 80 seats.", "F2", { subject: "Acme Inc. Hold", value: "80 seats" }],
    qty("Acme Inc. holds 80 seats.", "Acme Inc.", "holds", "80 seats")],
  [qty("Acme Inc. hold 80 seats.", "Acme Inc.", "hold", "80 seats"), qty("Acme Inc. holds 80 seats.", "Acme Inc.", "holds", "80 seats")],
  // a post-nominal followed by an upper-case word starts another sentence
  [rep("Ravi Jr. Replaces Meena.", "Ravi Jr.", "Replaces", "Meena"), rep("Ravi Jr. replaces Meena.", "Ravi Jr.", "replaces", "Meena")],
  // a lone capital letter is not an abbreviation
  [qty("A. Hall holds 80 seats.", "A. Hall", "holds", "80 seats"), HALL],
];
test("inv26-1 a declared alias span cannot mask '!', an ellipsis or a non-abbreviation period", () => {
  for (const [bad] of SWALLOW) assert.equal(reason(bad), "sentence terminator in clause", bad[0]);
});
test("inv26-1 a swallowed boundary HOLDs as a draft and backs nothing as a source", () => {
  for (const [bad, good] of SWALLOW) both(bad, good);
});
const ABBR: Post[] = [
  rep("Dr. Asha replaces Meena.", "Dr. Asha", "replaces", "Meena"),
  qty("U.S. Hall holds 80 seats.", "U.S. Hall", "holds", "80 seats"),
  rep("Asha replaces Dr. Asha.", "Asha", "replaces", "Dr. Asha"),
];
test("inv26-1/4 abbreviation periods inside or ending a declared alias CLEAR in both directions", () => {
  const ENDING: Post[] = [
    rep("Acme Inc. provides the certificate.", "Acme Inc.", "provides", "the certificate"),
    rep("Ravi Jr. replaces Meena.", "Ravi Jr.", "replaces", "Meena"),
  ];
  for (const p of [...ABBR, ...ENDING]) {
    assert.equal(reason(p), "fact", p[0]);
    assert.equal(verdict(p, p), "CLEAR", p[0]);
  }
  // as a source, the declared alias backs the same fact written with the same alias
  const inc = rep("Acme Inc. provides the certificate.", "Acme Inc.", "provides", "the certificate");
  assert.equal(run(inc, [src("a", inc), src("b", HALL)]), "CLEAR");
});

// ---- fix 2: a lexical correction word marks only its own clause ----
const OLD = HALL, NEW = qty("Hall A holds 120 seats.", "Hall A", "holds", "120 seats");
const withSibling = (id: string, sib: Post, main: Post = NEW, extra: Partial<SrcSpec> = {}): SrcSpec => {
  const t = `${sib[0]} ${main[0]}`;
  return { sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text: t,
    ex: ex(clause(sib[0], sib[1], sib[2], "s1"), clause(main[0], main[1], main[2], "s2")), ...extra };
};
const older = () => src("old", OLD, { approvedAt: "2027-08-01T00:00:00Z" });
const SIBLINGS: Post[] = [
  qty("Updated Hall holds 50 seats.", "Updated Hall", "holds", "50 seats"),
  qty("Moved Hall holds 50 seats.", "Moved Hall", "holds", "50 seats"),
  ["The guide link is https://example.org/changed.", "F11", { subject: "the event", link: "https://example.org/changed" }],
  ["Registration is now open.", "F9", { subject: "Registration", status: "open" }],
];
test("inv26-2 a marker in a sibling clause, an entity name or a link does not retire another fact (draft of the new value HOLDs)", () => {
  for (const sib of SIBLINGS) assert.equal(run(NEW, [older(), withSibling("new", sib)]), "HOLD", sib[0]);
});
test("inv26-2 the same contaminated source leaves the older value in conflict (draft of the old value HOLDs)", () => {
  for (const sib of SIBLINGS) assert.equal(run(OLD, [older(), withSibling("new", sib)]), "HOLD", sib[0]);
});
test("inv26-2 a marker in the fact's own clause still corrects, in both directions", () => {
  const own = qty("Hall A now holds 120 seats.", "Hall A", "holds", "120 seats");
  const fresh = src("new", own);
  assert.equal(run(own, [older(), fresh]), "CLEAR");
  assert.equal(run(OLD, [older(), fresh]), "HOLD");
  // own-clause marker next to an unrelated sibling: still only its own fact
  const mixed = withSibling("new", qty("Updated Hall holds 50 seats.", "Updated Hall", "holds", "50 seats"), own);
  assert.equal(run(own, [older(), mixed]), "CLEAR");
  assert.equal(run(OLD, [older(), mixed]), "HOLD");
});
test("inv26-2 admin lifecycle: correction stays source-level, in both directions", () => {
  const sib = qty("Updated Hall holds 50 seats.", "Updated Hall", "holds", "50 seats");
  const corr = withSibling("new", sib, NEW, { lifecycle: "correction" });
  assert.equal(run(NEW, [older(), corr]), "CLEAR");
  assert.equal(run(OLD, [older(), corr]), "HOLD");
});
test("inv26-2 the marker scan text blanks entity and link spans", () => {
  const tc = typeClause(clause("Updated Hall holds 50 seats", "F1", { subject: "Updated Hall", relationVerb: "holds", value: "50 seats" }), E, POLICY);
  assert.equal(tc.kind, "fact");
  assert.doesNotMatch(tc.markerText ?? "", /updated/i);
  assert.match(tc.markerText ?? "", /holds 50 seats/);
  const lk = typeClause(clause("The guide link is https://example.org/now", "F11", { subject: "the event", link: "https://example.org/now" }), E, POLICY);
  assert.equal(lk.kind, "fact");
  assert.doesNotMatch(lk.markerText ?? "", /now/);
});

// ---- fix 3: base-form "be" needs a modal or future auxiliary ----
const BARE: Array<[Post, Post]> = [
  [["Entry be free.", "F9", { subject: "Entry", relationVerb: "be", status: "free" }], ENTRY],
  [["Entry be free.", "F9", { subject: "Entry", status: "free" }], ENTRY],
  [["Registration not be open.", "F9", { subject: "Registration", status: "open" }], ["Registration is not open.", "F9", { subject: "Registration", status: "open" }]],
  [["The workshop be in Hall A.", "F5", { subject: "The workshop", relationVerb: "be in", object: "Hall A" }],
    ["The workshop is in Hall A.", "F5", { subject: "The workshop", relationVerb: "is in", object: "Hall A" }]],
];
test("inv26-3 a bare base-form 'be' after an explicit subject HOLDs, as draft and as source", () => {
  for (const [bad, good] of BARE) {
    assert.equal(reason(bad), "bare base-form be", bad[0]);
    both(bad, good);
  }
});
test("inv26-3 modal and future 'be' stay licensed (exact hedge CLEARs both ways)", () => {
  for (const t of ["Entry may be free.", "Entry might be free.", "Entry must be free.", "Entry will be free."]) {
    const p: Post = [t, "F9", { subject: "Entry", status: "free" }];
    assert.equal(reason(p), "fact", t);
    assert.equal(verdict(p, p), "CLEAR", t);
  }
});

// ---- fix 4: compact F3 ----
const F3 = (t: string, v = "80 seats"): Post => [t, "F3", { subject: "Hall B", value: v }];
const HALL_B = qty("Hall B holds 80 seats.", "Hall B", "holds", "80 seats");
test("inv26-4 compact 'Hall B(80 seats)' CLEARs in both directions", () => {
  const p = F3("Hall B(80 seats).");
  assert.equal(reason(p), "fact");
  assert.equal(verdict(p, HALL_B), "CLEAR");
  assert.equal(verdict(HALL_B, p), "CLEAR");
});
test("inv26-4 splitting a glued bracket opens no skip path (malformed compact F3 HOLDs both ways)", () => {
  for (const p of [F3("Hall B(8(0) seats).", "8(0) seats"), F3("Hall B(80 seats)(x)."), F3("Hall B((80 seats))."), F3("Hall B(80 seats.")]) {
    assert.notEqual(reason(p), "fact", p[0]);
    both(p, HALL_B);
  }
  const glued = qty("Hall A holds(80 seats).", "Hall A", "holds", "80 seats");
  assert.notEqual(reason(glued), "fact");
  both(glued, HALL);
});

// ---- source scan ----
const PIPE = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
const VERIFY = readFileSync(new URL("../src/verify.ts", import.meta.url), "utf8");
const body = (code: string, name: string) => {
  const i = code.indexOf(`function ${name}(`);
  assert.ok(i >= 0, `${name} missing`);
  return code.slice(i, code.indexOf("\n}\n", i));
};
const SITES_26 = [
  "if (reportHandled) consumedCues.push(text.slice(0, rf.prefixEnd));",
  "if (condPhrase) consumedCues.push(condPhrase);",
  "if (cmp) { comparator = cmp.cmp; consumedCues.push(cmp.phrase); }",
  "if (hasWord(lowN, cue)) consumedCues.push(cue);",
  "if (mod) { modality = mod.modality; consumedCues.push(mod.phrase); }",
  "for (const a of [...FUTURE_AUX, ...PAST_AUX]) if (hasWord(coreForNeg, a)) consumedCues.push(a);",
  "for (const p of authRes.phrases) consumedCues.push(p);",
  "if (nr.detRange) covered.push(nr.detRange);",
  "covered.push(...lm.ranges);",
  "if (frag) covered.push(...frag.invitation);",
  "if (m && ss) covered.push([ss.end + m[1].length, ss.end + m[1].length + m[2].length]);",
  "covered.push(...vg.cover);",
  "covered.push(...vg.chainCover);",
  "covered.push(...frameConnectors(text, sc.list, covered, c.frame, relationId, roles.status));",
];
test("inv26 source scan: no new consume site; mask, marker, copula and token rules are anchored", () => {
  const tc = body(PIPE, "typeClause");
  const sites = tc.split("\n").map((l) => l.trim()).filter((l) => /consumedCues\.push|covered\.push/.test(l));
  assert.deepEqual(sites.sort(), [...SITES_26].sort());
  // fix 1: the mask neutralises single validated periods only, never a whole span
  const mask = body(PIPE, "maskDeclaredProper");
  assert.doesNotMatch(mask, /\.repeat\(/, "whole-span mask is back");
  assert.match(mask, /const periods = abbreviationPeriods\(s, text\.slice\(n\.span\.end\)\);/);
  assert.match(mask, /out\[n\.span\.start \+ p\] = "x";/);
  assert.equal((PIPE.match(/abbreviationPeriods\(/g) ?? []).length, 2, "one definition, one use");
  const ab = body(PIPE, "abbreviationPeriods");
  assert.match(ab, /if \(w\[j\] === "\."\) periods\.push/, "only '.' may be neutralised");
  assert.match(ab, /baseFormVerb\(/, "a period before a base-form predicate must stay");
  assert.match(PIPE, /const INITIALISM = \/\^\(\?:\\p\{Lu\}\\\.\)\{2,\}\$\/u;/);
  assert.match(PIPE, /const TITLE_ABBR: ReadonlySet<string> = new Set\(\[/);
  assert.match(PIPE, /const POSTNOMINAL_ABBR: ReadonlySet<string> = new Set\(\[/);
  // question mark and hashtag gates still read the unmasked text
  assert.ok(tc.indexOf("if (QUESTION_CH.test(outside))") < tc.indexOf("const masked = maskDeclaredProper(text, sc, policy);"));
  // fix 3: the be gate sits with the force gates, before delimiter and leftover coverage
  const be = tc.indexOf("if (!licensedBe(text, sc))");
  assert.ok(be > tc.indexOf("if (vocativeCommand(text, sc))"), "be gate before vocative gate");
  assert.ok(be < tc.indexOf("if (untypedDelimiter(text, outside, c.frame, sc))"));
  assert.ok(be < tc.indexOf("const lo = leftoverCheck("));
  assert.equal((PIPE.match(/licensedBe\(/g) ?? []).length, 2, "one definition, one use");
  assert.match(PIPE, /const BE_LICENSORS: ReadonlySet<string> = new Set\(\["may", "might", "must", "should", "can", "could", "will", "would", "shall"\]\);/);
  // fix 4: brackets split tokens
  assert.match(body(PIPE, "tokensOf"), /text\.matchAll\(\/\[\^\\s\(\)\]\+\/g\)/);
  // fix 2: the fact's marker text blanks entity and link spans; the source-level
  // mark has no lexical scan; the fact mark reads its own clause only
  assert.match(tc, /if \(!ENTITY_ROLES\.has\(n\.role\) && n\.role !== "link"\) continue;/);
  const bsf = body(VERIFY, "buildSourceFacts");
  const sm = bsf.slice(bsf.indexOf("const sourceMarked ="), bsf.indexOf("const marked ="));
  assert.ok(sm.length > 0, "sourceMarked missing");
  assert.doesNotMatch(sm, /CORRECTION_MARKER/, "a lexical word marks the whole source again");
  assert.match(bsf, /marked: sourceMarked \|\| CORRECTION_MARKER\.test\(stripHashtags\(t\.markerText \?\? ""\)\),/);
  assert.equal((bsf.match(/\bmarked,/g) ?? []).length, 0, "the source-wide lexical mark reached a fact");
});
