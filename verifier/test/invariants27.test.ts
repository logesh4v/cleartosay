// Fix round 27 invariants (REDTEAM-27): an abbreviation period never joins a
// predicate-shaped word, an auxiliary chain is parsed as written (one modal or
// future construction, never normalised), and the adverb and cannot/can't
// licensors keep the adverb and the negation as compared parts of the claim.
// Each fix is tested as the draft and as the source.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";
import { typeClause } from "../src/pipeline.ts";

const E = "E_INV_27";
const ALIASES: Record<string, string[]> = {
  "hall a": ["hall-a"], entry: ["entry"], registration: ["registration"], workshop: ["workshop"], badge: ["badge"],
  asha: ["asha"], meena: ["meena"], kiro: ["kiro"], bedrock: ["bedrock"],
  "dr. asha": ["dr-asha"], "u.s. hall": ["us-hall"], "acme inc.": ["acme"], "st. john": ["st-john"], "nova ltd.": ["nova-ltd"],
  // hostile declared forms: a finite verb, modal or report verb after the period
  "dr. holds": ["hall-a"], "acme inc. provides": ["acme"], "dr. supports kiro": ["kiro"], "st. gives meena": ["meena"],
  "u.s. covers bedrock": ["bedrock"], "dr. will hold": ["hall-a"], "dr. confirmed": ["hall-a"], "nova ltd. offers": ["nova-ltd"],
};
const PROPER: Record<string, string> = {
  "hall a": "Hall A", asha: "Asha", meena: "Meena", kiro: "Kiro", bedrock: "Bedrock",
  "dr. asha": "Dr. Asha", "u.s. hall": "U.S. Hall", "acme inc.": "Acme Inc.", "st. john": "St. John", "nova ltd.": "Nova Ltd.",
  "dr. holds": "Dr. Holds", "acme inc. provides": "Acme Inc. Provides", "dr. supports kiro": "Dr. Supports Kiro",
  "st. gives meena": "St. Gives Meena", "u.s. covers bedrock": "U.S. Covers Bedrock", "dr. will hold": "Dr. Will Hold",
  "dr. confirmed": "Dr. Confirmed", "nova ltd. offers": "Nova Ltd. Offers",
};
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES,
  caseInsensitive: ["entry", "registration", "workshop", "badge"], properForms: PROPER };

type Post = [string, Frame, Roles];
const clause = (t: string, f: Frame, r: Roles, s = "s1"): ExtractedClause => cl(t.replace(/[.!]$/, ""), f, r, null, s);
const one = (t: string, f: Frame, r: Roles): Extraction => ex(clause(t, f, r));
const src = (id: string, [t, f, r]: Post): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text: t, ex: one(t, f, r) });
const verdict = ([dt, df, dr]: Post, s: Post) =>
  runCase({ id: dt, group: "named", expect: "HOLD", eventId: E, draftText: dt, draftEx: one(dt, df, dr), sources: [src("s1", s)], policy: POLICY } as Case).verdict;
const reason = ([t, f, r]: Post) => {
  const tc = typeClause(one(t, f, r).clauses[0], E, POLICY);
  return tc.kind === "hold" ? tc.reason : tc.kind;
};
// bad must HOLD as the draft against good, and as the only source for good
const both = (bad: Post, good: Post) => {
  assert.equal(verdict(bad, good), "HOLD", `draft ${bad[0]}`);
  assert.equal(verdict(good, bad), "HOLD", `source ${bad[0]}`);
};
const self = (p: Post) => verdict(p, p);
const qty = (t: string, s: string, v: string, n: string): Post => [t, "F1", { subject: s, relationVerb: v, value: n }];
const rep = (t: string, s: string, v: string, o: string): Post => [t, "F6", { subject: s, relationVerb: v, object: o }];
const st = (t: string, s: string, v: string): Post => [t, "F9", { subject: s, status: v }];
const HALL = qty("Hall A holds 80 seats.", "Hall A", "holds", "80 seats");

// ---- fix A: an abbreviation period never joins a predicate-shaped word ----
const SWALLOW: Array<[string, Post, Post]> = [
  ["subject, finite relation", ["Dr. Holds, 80 seats.", "F2", { subject: "Dr. Holds", value: "80 seats" }], HALL],
  ["subject, post-nominal", ["Acme Inc. Provides, 80 seats.", "F2", { subject: "Acme Inc. Provides", value: "80 seats" }],
    qty("Acme Inc. holds 80 seats.", "Acme Inc.", "holds", "80 seats")],
  ["subject, modal", ["Dr. Will Hold, 80 seats.", "F2", { subject: "Dr. Will Hold", value: "80 seats" }], HALL],
  ["subject, report verb", ["Dr. Confirmed, 80 seats.", "F2", { subject: "Dr. Confirmed", value: "80 seats" }], HALL],
  ["object", rep("Asha replaces Dr. Supports Kiro.", "Asha", "replaces", "Dr. Supports Kiro"), rep("Asha replaces Kiro.", "Asha", "replaces", "Kiro")],
  ["object, post-nominal at clause end", rep("Asha replaces Nova Ltd. Offers.", "Asha", "replaces", "Nova Ltd. Offers"),
    rep("Asha replaces Nova Ltd..", "Asha", "replaces", "Nova Ltd.")],
  ["recipient", ["Asha gives a badge to St. Gives Meena.", "F8", { subject: "Asha", relationVerb: "gives", object: "a badge", recipient: "St. Gives Meena" }],
    ["Asha gives a badge to Meena.", "F8", { subject: "Asha", relationVerb: "gives", object: "a badge", recipient: "Meena" }]],
  ["topic", ["The workshop covers U.S. Covers Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["U.S. Covers Bedrock"] }],
    ["The workshop covers Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Bedrock"] }]],
  ["inside a report frame", ["The organisers confirmed that Dr. Holds, 80 seats.", "F2", { subject: "Dr. Holds", value: "80 seats" }], HALL],
  ["before a bracket", ["Dr. Holds (80 seats).", "F3", { subject: "Dr. Holds", value: "80 seats" }], HALL],
];
for (const [name, bad, good] of SWALLOW) test(`inv27-A a period before a predicate-shaped word is a boundary (${name}), both directions`, () => {
  both(bad, good);
  assert.equal(reason(bad), "sentence terminator in clause", bad[0]);
});
const NAMES: Post[] = [
  rep("Dr. Asha replaces Meena.", "Dr. Asha", "replaces", "Meena"),
  qty("U.S. Hall holds 80 seats.", "U.S. Hall", "holds", "80 seats"),
  rep("Acme Inc. provides the badge.", "Acme Inc.", "provides", "the badge"),
  ["Asha gives a badge to St. John.", "F8", { subject: "Asha", relationVerb: "gives", object: "a badge", recipient: "St. John" }],
  ["The workshop covers Nova Ltd. and Kiro.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Nova Ltd.", "Kiro"] }],
];
for (const p of NAMES) test(`inv27-A a declared abbreviation still joins one name: ${p[0]}`, () => {
  assert.equal(self(p), "CLEAR");
});

// ---- fix B: an auxiliary chain is valid as written, never normalised ----
const MALFORMED: Array<[Post, Post]> = [
  [st("Entry is going to will be free.", "Entry", "free"), st("Entry is going to be free.", "Entry", "free")],
  [st("Entry will is going to be free.", "Entry", "free"), st("Entry will be free.", "Entry", "free")],
  [st("Entry is going will be free.", "Entry", "free"), st("Entry is going to be free.", "Entry", "free")],
  [st("Entry will can be free.", "Entry", "free"), st("Entry will be free.", "Entry", "free")],
  [st("Entry cannot will be free.", "Entry", "free"), st("Entry cannot be free.", "Entry", "free")],
  [st("Entry may not not be free.", "Entry", "free"), st("Entry may not be free.", "Entry", "free")],
  // two constructions with no "be" at all
  [qty("Hall A is going to will hold 80 seats.", "Hall A", "hold", "80 seats"), qty("Hall A will hold 80 seats.", "Hall A", "hold", "80 seats")],
  // "be" must end the chain once
  [st("Entry will be be free.", "Entry", "free"), st("Entry will be free.", "Entry", "free")],
];
for (const [bad, good] of MALFORMED) test(`inv27-B malformed chain HOLDs both directions: ${bad[0]}`, () => {
  both(bad, good);
  assert.equal(self(bad), "HOLD", "even against an identical source");
});
for (const p of [
  st("Entry will be free.", "Entry", "free"), st("Entry will not be free.", "Entry", "free"),
  st("Entry is going to be free.", "Entry", "free"), st("Entry is not going to be free.", "Entry", "free"),
  st("Registration may be open.", "Registration", "open"),
]) test(`inv27-B a valid chain still CLEARs: ${p[0]}`, () => assert.equal(self(p), "CLEAR"));

// ---- fix C: adverb and cannot licensors; the adverb and negation are compared ----
const ADV: Array<[string, string]> = [["certainly", "will"], ["still", "may"], ["definitely", "will"], ["also", "will"]];
for (const [adv, modal] of ADV) test(`inv27-C "${modal} ${adv} be" matches only itself, never the bare fact, both directions`, () => {
  const withAdv = st(`Entry ${modal} ${adv} be free.`, "Entry", "free");
  assert.equal(self(withAdv), "CLEAR");
  both(withAdv, st(`Entry ${modal} be free.`, "Entry", "free"));
  both(withAdv, st("Entry is free.", "Entry", "free"));
});
for (const bad of ["Entry will not certainly be free.", "Entry certainly will be free.", "Entry will certainly still be free.", "Entry cannot still be free."]) {
  test(`inv27-C adverb outside the closed chain position HOLDs: ${bad}`, () => {
    assert.equal(self(st(bad, "Entry", "free")), "HOLD");
  });
}
for (const neg of ["cannot", "can't"]) test(`inv27-C "${neg} be" keeps negation and CAN modality, both directions`, () => {
  const p = st(`Entry ${neg} be free.`, "Entry", "free");
  assert.equal(self(p), "CLEAR");
  both(p, st("Entry is not free.", "Entry", "free"));
  both(p, st("Entry is free.", "Entry", "free"));
  both(p, st("Entry can be free.", "Entry", "free"));
  both(p, st("Entry will not be free.", "Entry", "free"));
});
test("inv27-C cannot and can not type the same claim", () => {
  assert.equal(verdict(st("Entry cannot be free.", "Entry", "free"), st("Entry can not be free.", "Entry", "free")), "CLEAR");
  assert.equal(verdict(st("Entry can not be free.", "Entry", "free"), st("Entry cannot be free.", "Entry", "free")), "CLEAR");
});

// ---- D: mandative "that X be" stays held (ruling: never proves the bare fact) ----
for (const t of ["The policy requires that entry be free.", "It is essential that entry be free."]) {
  test(`inv27-D mandative frame stays held both directions: ${t}`, () => {
    const p = st(t, "entry", "free");
    both(p, st("Entry is free.", "Entry", "free"));
    assert.equal(reason(p), "too_complex");
  });
}

// ---- source scan ----
const PIPE = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
const TABLES = readFileSync(new URL("../src/tables.ts", import.meta.url), "utf8");
const body = (code: string, name: string) => {
  const i = code.indexOf(`function ${name}(`);
  assert.ok(i >= 0, `${name} missing`);
  return code.slice(i, code.indexOf("\n}\n", i));
};
test("inv27 source scan: predicate guard, chain grammar and licensor tables are anchored", () => {
  const ab = body(PIPE, "abbreviationPeriods");
  assert.match(ab, /if \(!last && predicateShaped\(nw\)\) return null;/, "an inner period may join a predicate word");
  const ps = body(PIPE, "predicateShaped");
  for (const t of ["RELATION_FORMS", "CHAIN_WORDS", "CONDITION_VERB_FORMS", "REPORT_VERB_FORMS", "COMMUNICATION_VERB_FORMS"]) assert.match(ps, new RegExp(t), t);
  assert.equal((PIPE.match(/predicateShaped\(/g) ?? []).length, 2, "one definition, one use");
  const lb = body(PIPE, "licensedBe");
  assert.match(lb, /if \(chainConstructions\(r\) > 1\) return false;/, "a second construction is normalised away");
  assert.match(lb, /if \(r\.indexOf\("be"\) !== r\.length - 1 \|\| !auxChainOk\(r\.slice\(0, -1\)\)\) return false;/);
  assert.match(PIPE, /const CHAIN_ADVERBS: ReadonlySet<string> = new Set\(\["certainly", "still", "definitely", "also"\]\);/);
  assert.match(PIPE, /const NEG_BE_LICENSORS: ReadonlySet<string> = new Set\(\["cannot", "can't"\]\);/);
  // the adverb is compared residue (EVENT_VOCAB), never a consumed cue
  assert.match(TABLES, /"certainly", "definitely", "also",/);
  assert.match(TABLES, /cannot: "CAN",\n\s+"can't": "CAN",/);
  assert.doesNotMatch(body(PIPE, "typeClause"), /CHAIN_ADVERBS/, "an adverb is consumed in typeClause");
});
