// Fix round 28 invariants (REDTEAM-28): "going to" takes exactly one finite
// copula that agrees with the subject and keeps its own tense; one complete
// auxiliary region holds one modal/future construction for every frame and a
// consumed cue explains one occurrence only; negative modal contractions,
// "never" and "probably" are licensed as compared slots. Each fix is tested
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

const E = "E_INV_28";
const ALIASES: Record<string, string[]> = {
  entry: ["entry"], registration: ["registration"], participants: ["participants"], workshop: ["workshop"],
  badge: ["badge"], badges: ["badges"], "hall a": ["hall-a"], asha: ["asha"], meena: ["meena"], priya: ["priya"],
  kiro: ["kiro"], bedrock: ["bedrock"],
};
const PROPER: Record<string, string> = {
  "hall a": "Hall A", asha: "Asha", meena: "Meena", priya: "Priya", kiro: "Kiro", bedrock: "Bedrock",
};
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES,
  caseInsensitive: ["entry", "registration", "participants", "workshop", "badge", "badges"], properForms: PROPER };

type Post = [string, Frame, Roles];
const clause = (t: string, f: Frame, r: Roles, s = "s1"): ExtractedClause => cl(t.replace(/[.!]$/, ""), f, r, null, s);
const one = (t: string, f: Frame, r: Roles): Extraction => ex(clause(t, f, r));
const src = (id: string, [t, f, r]: Post): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text: t, ex: one(t, f, r) });
const verdict = ([dt, df, dr]: Post, s: Post) =>
  runCase({ id: dt, group: "named", expect: "HOLD", eventId: E, draftText: dt, draftEx: one(dt, df, dr), sources: [src("s1", s)], policy: POLICY } as Case).verdict;
const typed = ([t, f, r]: Post) => typeClause(one(t, f, r).clauses[0], E, POLICY);
// bad must HOLD as the draft against good, and as the only source for good
const both = (bad: Post, good: Post) => {
  assert.equal(verdict(bad, good), "HOLD", `draft ${bad[0]}`);
  assert.equal(verdict(good, bad), "HOLD", `source ${bad[0]}`);
};
const same = (a: Post, b: Post) => {
  assert.equal(verdict(a, b), "CLEAR", `draft ${a[0]} <- ${b[0]}`);
  assert.equal(verdict(b, a), "CLEAR", `draft ${b[0]} <- ${a[0]}`);
};
const self = (p: Post) => verdict(p, p);
const st = (t: string, s: string, v: string): Post => [t, "F9", { subject: s, status: v }];
const rep = (t: string, s: string, v: string, o: string): Post => [t, "F6", { subject: s, relationVerb: v, object: o }];
const free = (t: string) => st(t, "Entry", "free");

// ---- fix A: one agreeing finite copula before "going to"; past kept ----
const COPULA: Array<[Post, Post]> = [
  [free("Entry going to be free."), free("Entry is going to be free.")],
  [free("Entry not going to be free."), free("Entry is not going to be free.")],
  [free("Entry are going to be free."), free("Entry is going to be free.")],
  [free("Entry am going to be free."), free("Entry is going to be free.")],
  [free("Entry is is going to be free."), free("Entry is going to be free.")],
  [free("Entry is was going to be free."), free("Entry is going to be free.")],
  [st("Participants is going to be confirmed.", "Participants", "confirmed"), st("Participants are going to be confirmed.", "Participants", "confirmed")],
  [st("Participants was going to be confirmed.", "Participants", "confirmed"), st("Participants were going to be confirmed.", "Participants", "confirmed")],
  [st("Registration were going to be open.", "Registration", "open"), st("Registration was going to be open.", "Registration", "open")],
  // no "be": every frame's region needs the same copula
  [rep("Asha going to replace Meena.", "Asha", "replaces", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")],
  [rep("Asha are going to replace Meena.", "Asha", "replaces", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")],
];
for (const [bad, good] of COPULA) test(`inv28-A missing, doubled or disagreeing copula HOLDs both directions: ${bad[0]}`, () => {
  both(bad, good);
  assert.equal(self(bad), "HOLD", "even against an identical source");
});
for (const p of [
  free("Entry is going to be free."), free("Entry is not going to be free."), free("Entry was going to be free."),
  st("Participants are going to be confirmed.", "Participants", "confirmed"),
  st("Participants were going to be confirmed.", "Participants", "confirmed"),
]) test(`inv28-A an agreeing copula still CLEARs: ${p[0]}`, () => assert.equal(self(p), "CLEAR"));
test("inv28-A was/were going to is PAST_FUTURE, never FUTURE or PAST, both directions", () => {
  const past = free("Entry was going to be free.");
  const tc = typed(past);
  assert.equal(tc.kind, "fact");
  assert.equal(tc.kind === "fact" ? tc.slots.tense : null, "PAST_FUTURE");
  const pres = typed(free("Entry is going to be free."));
  assert.equal(pres.kind === "fact" ? pres.slots.tense : null, "FUTURE");
  both(past, free("Entry is going to be free."));
  both(past, free("Entry was free."));
  both(past, free("Entry will be free."));
  both(st("Participants were going to be confirmed.", "Participants", "confirmed"), st("Participants are going to be confirmed.", "Participants", "confirmed"));
});

// ---- fix B: one auxiliary region, one construction, every frame ----
const SPLIT = ["and", "or", "to", "for", "with", "but", "as", "the", "now", "previously", ",", ";"];
for (const w of SPLIT) test(`inv28-B "will ${w} will" splits no region, both directions, STATUS and relation frames`, () => {
  const sep = /^[,;]$/.test(w) ? `${w}` : ` ${w}`;
  both(free(`Entry will${sep} will be free.`), free("Entry will be free."));
  both(rep(`Asha will${sep} will replace Meena.`, "Asha", "replaces", "Meena"), rep("Asha will replace Meena.", "Asha", "replaces", "Meena"));
});
const REGION: Array<[Post, Post]> = [
  [free("Entry may and might be free."), free("Entry may be free.")],
  [free("Entry cannot and can be free."), free("Entry cannot be free.")],
  [free("Entry is going to and will be free."), free("Entry is going to be free.")],
  [free("Entry won't and will be free."), free("Entry won't be free.")],
  [free("Entry shouldn't or should be free."), free("Entry shouldn't be free.")],
  [st("Registration shall previously shall be open.", "Registration", "open"), st("Registration previously shall be open.", "Registration", "open")],
  [["Asha will and will give a badge to Priya.", "F8", { subject: "Asha", relationVerb: "gives", object: "a badge", recipient: "Priya" }],
    ["Asha will give a badge to Priya.", "F8", { subject: "Asha", relationVerb: "gives", object: "a badge", recipient: "Priya" }]],
  [["The workshop will for will cover Kiro.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro"] }],
    ["The workshop will cover Kiro.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro"] }]],
  [rep("Kiro shall with shall support Bedrock.", "Kiro", "supports", "Bedrock"), rep("Kiro shall support Bedrock.", "Kiro", "supports", "Bedrock")],
];
for (const [bad, good] of REGION) test(`inv28-B a second construction anywhere in the region HOLDs both directions: ${bad[0]}`, () => {
  both(bad, good);
  assert.equal(self(bad), "HOLD", "even against an identical source");
});
// single-sequence cue consumption: the subject-after-predicate passive has no
// region, and a repeated cue word is still never discarded by the first copy
const PASSIVE = { subject: "Asha", relationVerb: "replaced", object: "Meena" };
for (const [bad, good] of [
  [["Meena will and will be replaced by Asha.", "F7", PASSIVE], ["Meena will be replaced by Asha.", "F7", PASSIVE]],
  [free("Entry will not be free not."), free("Entry will not be free.")],
] as Array<[Post, Post]>) test(`inv28-B a cue explains one occurrence only, both directions: ${bad[0]}`, () => {
  both(bad, good);
  assert.equal(self(bad), "HOLD");
});
for (const p of [
  free("Entry will be free."), free("Entry now will be free."), st("Registration previously shall be open.", "Registration", "open"),
  ["Meena will be replaced by Asha.", "F7", PASSIVE] as Post, rep("Asha replaces Meena.", "Asha", "replaces", "Meena"),
]) test(`inv28-B one construction still CLEARs: ${p[0]}`, () => assert.equal(self(p), "CLEAR"));

// ---- fix C: negative contractions, never, probably ----
const CONTRACTIONS: Array<[string, string]> = [
  ["won't", "will"], ["shouldn't", "should"], ["couldn't", "could"], ["wouldn't", "would"], ["mustn't", "must"], ["mightn't", "might"],
];
for (const [neg, modal] of CONTRACTIONS) test(`inv28-C "${neg} be" is ${modal} + NEGATION, both directions`, () => {
  const p = free(`Entry ${neg} be free.`);
  assert.equal(self(p), "CLEAR");
  same(p, free(`Entry ${modal} not be free.`));
  both(p, free(`Entry ${modal} be free.`));
  both(p, free("Entry is not free."));
  both(p, free("Entry is free."));
});
test("inv28-C never sits where not may and stays negation, both directions", () => {
  const p = free("Entry can never be free.");
  assert.equal(self(p), "CLEAR");
  both(p, free("Entry can be free."));
  both(p, free("Entry is free."));
  assert.equal(self(free("Entry can never not be free.")), "HOLD");
});
test("inv28-C will probably be is exact residue, never the bare fact, both directions", () => {
  const p = free("Entry will probably be free.");
  assert.equal(self(p), "CLEAR");
  both(p, free("Entry will be free."));
  both(p, free("Entry is free."));
  both(p, free("Entry will certainly be free."));
});
for (const bad of ["Entry probably is free.", "Entry probably will be free.", "Entry will probably probably be free.", "Entry will not probably be free."]) {
  test(`inv28-C probably outside the one chain position HOLDs: ${bad}`, () => {
    assert.equal(self(free(bad)), "HOLD");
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
test("inv28 source scan: region, copula, single-occurrence consumption and contraction tables are anchored", () => {
  const lb = body(PIPE, "licensedBe");
  assert.match(lb, /return auxRegionOk\(region, subjectNumber\(text, subject\)\);/);
  assert.match(lb, /if \(licensedHedges !== hedges\) return false;/);
  const ar = body(PIPE, "auxRegionOk");
  assert.match(ar, /if \(chainConstructions\(region\) > 1\) return false;/);
  assert.match(ar, /if \(cops\.length !== 1 \|\| cop !== cops\[0\]\) return false;/);
  assert.match(body(PIPE, "auxChainOk"), /if \(!COPULA_FINITE\.has\(chain\[k\]\)\) return false;/);
  assert.match(body(PIPE, "findTense"), /return "PAST_FUTURE";/);
  // each consumed cue covers one occurrence and stops
  assert.match(body(PIPE, "leftoverCheck"), /ranges\.push\(\[i, j\]\);\n\s+break;/);
  assert.match(PIPE, /"won't": "will", "shouldn't": "should", "couldn't": "could", "wouldn't": "would", "mustn't": "must", "mightn't": "might",/);
  assert.match(TABLES, /export const FUTURE_AUX = \["will", "shall", "is going to", "going to", "won't"\];/);
  for (const m of ["shouldn't", "couldn't", "wouldn't", "mustn't", "mightn't"]) assert.match(TABLES, new RegExp(`"${m}": "`), m);
  assert.equal((PIPE.match(/auxRegionOk\(/g) ?? []).length, 2, "one definition, one use");
});
