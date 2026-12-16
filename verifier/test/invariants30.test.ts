// Fix round 30 invariants (REDTEAM-30): the verb group of every typed clause
// is parsed once, positively, into one typed construction (pipeline.ts
// verbGroup): tense, perfect, progressive, voice, arrangement (be to / has
// to), and the written finite form when the subject's number is unknown.
// Draft and source must match on every compared field; nothing is reduced to
// a simpler form; a group the grammar does not accept HOLDs. Each rule is
// tested as the draft and as the source.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";
import { typeClause } from "../src/pipeline.ts";

const E = "E_INV_30";
const ALIASES: Record<string, string[]> = {
  entry: ["entry"], registration: ["registration"], participants: ["participants"], badges: ["badges"],
  workshop: ["workshop"], "hall a": ["hall-a"], asha: ["asha"], meena: ["meena"], orion: ["orion"],
};
const PROPER: Record<string, string> = { "hall a": "Hall A", asha: "Asha", meena: "Meena", orion: "Orion" };
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES,
  caseInsensitive: ["entry", "registration", "participants", "badges", "workshop"], properForms: PROPER,
  entityNumber: { asha: "sg", meena: "sg", "hall-a": "sg" } }; // orion: number left unknown

type Post = [string, Frame, Roles];
const clause = (t: string, f: Frame, r: Roles): ExtractedClause => cl(t.replace(/[.!]$/, ""), f, r, null, "s1");
const one = (t: string, f: Frame, r: Roles): Extraction => ex(clause(t, f, r));
const src = (id: string, [t, f, r]: Post): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text: t, ex: one(t, f, r) });
const verdict = ([dt, df, dr]: Post, s: Post) =>
  runCase({ id: dt, group: "named", expect: "HOLD", eventId: E, draftText: dt, draftEx: one(dt, df, dr), sources: [src("s1", s)], policy: POLICY } as Case).verdict;
const self = (p: Post) => verdict(p, p);
const typed = ([t, f, r]: Post) => typeClause(one(t, f, r).clauses[0], E, POLICY);
// two grammatical posts that assert different verb groups: neither backs the other
const distinct = (a: Post, b: Post) => {
  assert.equal(verdict(a, b), "HOLD", `draft ${a[0]} vs source ${b[0]}`);
  assert.equal(verdict(b, a), "HOLD", `draft ${b[0]} vs source ${a[0]}`);
  assert.equal(self(a), "CLEAR", `control ${a[0]}`);
  assert.equal(self(b), "CLEAR", `control ${b[0]}`);
};
// a malformed group HOLDs as the draft, as the only source, and against itself
const malformed = (bad: Post, good: Post) => {
  assert.equal(verdict(bad, good), "HOLD", `draft ${bad[0]}`);
  assert.equal(verdict(good, bad), "HOLD", `source ${bad[0]}`);
  assert.equal(self(bad), "HOLD", `self ${bad[0]}`);
  assert.equal(self(good), "CLEAR", `control ${good[0]}`);
};
const st = (t: string, s: string, v: string): Post => [t, "F9", { subject: s, status: v }];
const rep = (t: string, s: string, v: string, o: string): Post => [t, "F6", { subject: s, relationVerb: v, object: o }];
const qty = (t: string, s: string, v: string, n: string): Post => [t, "F1", { subject: s, relationVerb: v, value: n }];
const give = (t: string, s: string, v: string, o: string): Post => [t, "F8", { subject: s, relationVerb: v, recipient: s, object: o }];
const pas = (t: string, agent: string, v: string, o: string): Post => [t, "F7", { subject: agent, relationVerb: v, object: o }];

// ---- perfect aspect is its own field; it never reduces to the simple form ----
const PERFECT: Array<[Post, Post]> = [
  [rep("Asha had replaced Meena.", "Asha", "replaced", "Meena"), rep("Asha replaced Meena.", "Asha", "replaced", "Meena")],
  [rep("Asha has replaced Meena.", "Asha", "replaced", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")],
  [rep("Asha has replaced Meena.", "Asha", "replaced", "Meena"), rep("Asha replaced Meena.", "Asha", "replaced", "Meena")],
  [rep("Asha will have replaced Meena.", "Asha", "replaced", "Meena"), rep("Asha will replace Meena.", "Asha", "replace", "Meena")],
  [rep("Asha may have replaced Meena.", "Asha", "replaced", "Meena"), rep("Asha may replace Meena.", "Asha", "replace", "Meena")],
  [st("Entry had been open.", "Entry", "open"), st("Entry was open.", "Entry", "open")],
  [st("Entry has been free.", "Entry", "free"), st("Entry is free.", "Entry", "free")],
  [st("Entry will have been free.", "Entry", "free"), st("Entry will be free.", "Entry", "free")],
  [pas("Meena has been replaced by Asha.", "Asha", "replaced", "Meena"), pas("Meena was replaced by Asha.", "Asha", "replaced", "Meena")],
];
for (const [a, b] of PERFECT) test(`inv30 perfect is typed, both directions: ${a[0]} / ${b[0]}`, () => distinct(a, b));

// ---- arrangement and obligation: "be to" and "has to" are their own field ----
const ARRANGED: Array<[Post, Post]> = [
  [rep("Asha is to replace Meena.", "Asha", "replace", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")],
  [rep("Asha is to replace Meena.", "Asha", "replace", "Meena"), rep("Asha is going to replace Meena.", "Asha", "replace", "Meena")],
  [rep("Asha has to replace Meena.", "Asha", "replace", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")],
  [rep("Asha has to replace Meena.", "Asha", "replace", "Meena"), rep("Asha is to replace Meena.", "Asha", "replace", "Meena")],
  [give("Participants are to receive badges.", "Participants", "receive", "badges"), give("Participants receive badges.", "Participants", "receive", "badges")],
  [give("Participants have to receive badges.", "Participants", "receive", "badges"), give("Participants receive badges.", "Participants", "receive", "badges")],
];
for (const [a, b] of ARRANGED) test(`inv30 arrangement is typed, both directions: ${a[0]} / ${b[0]}`, () => distinct(a, b));

// ---- passive: positive grammar; progressive passive typed separately ----
test("inv30 progressive passive is typed, both directions", () => {
  distinct(pas("Meena is being replaced by Asha.", "Asha", "replaced", "Meena"), pas("Meena is replaced by Asha.", "Asha", "replaced", "Meena"));
});
const GOOD_PASSIVE = pas("Meena will be replaced by Asha.", "Asha", "replaced", "Meena");
for (const bad of [
  pas("Meena will replace by Asha.", "Asha", "replace", "Meena"),
  pas("Meena will replaced by Asha.", "Asha", "replaced", "Meena"),
  pas("Meena replaced by Asha.", "Asha", "replaced", "Meena"),
  pas("Meena is replace by Asha.", "Asha", "replace", "Meena"),
  pas("Meena was replaces by Asha.", "Asha", "replaces", "Meena"),
  pas("Meena has replaced by Asha.", "Asha", "replaced", "Meena"),
]) test(`inv30 malformed passive HOLDs as draft and source: ${bad[0]}`, () => malformed(bad, GOOD_PASSIVE));

// ---- any other group the grammar does not accept HOLDs ----
for (const [bad, good] of [
  [rep("Asha has replace Meena.", "Asha", "replace", "Meena"), rep("Asha has replaced Meena.", "Asha", "replaced", "Meena")],
  [rep("Asha has has replaced Meena.", "Asha", "replaced", "Meena"), rep("Asha has replaced Meena.", "Asha", "replaced", "Meena")],
  [rep("Asha did did replace Meena.", "Asha", "replace", "Meena"), rep("Asha did replace Meena.", "Asha", "replace", "Meena")],
  [rep("Asha is replaced Meena.", "Asha", "replaced", "Meena"), rep("Asha replaced Meena.", "Asha", "replaced", "Meena")],
  [st("Entry has free.", "Entry", "free"), st("Entry has been free.", "Entry", "free")],
  [st("Entry been free.", "Entry", "free"), st("Entry is free.", "Entry", "free")],
] as Array<[Post, Post]>) test(`inv30 unaccepted verb group HOLDs as draft and source: ${bad[0]}`, () => malformed(bad, good));

// ---- unknown number: the exact written finite form, not only its marking ----
for (const [a, b] of [
  [qty("Orion has 80 seats.", "Orion", "has", "80 seats"), qty("Orion holds 80 seats.", "Orion", "holds", "80 seats")],
  [rep("Orion offers badges.", "Orion", "offers", "badges"), rep("Orion provides badges.", "Orion", "provides", "badges")],
  [rep("Orion will replace Meena.", "Orion", "replace", "Meena"), rep("Orion shall replace Meena.", "Orion", "replace", "Meena")],
] as Array<[Post, Post]>) test(`inv30 unknown number needs the same written finite form, both directions: ${a[0]} / ${b[0]}`, () => distinct(a, b));
test("inv30 a declared number still lets relation synonyms match", () => {
  assert.equal(verdict(qty("Hall A has 80 seats.", "Hall A", "has", "80 seats"), qty("Hall A holds 80 seats.", "Hall A", "holds", "80 seats")), "CLEAR");
  assert.equal(verdict(rep("Asha will replace Meena.", "Asha", "replace", "Meena"), rep("Asha shall replace Meena.", "Asha", "replace", "Meena")), "CLEAR");
});

// ---- coverage consumes exactly the auxiliaries the grammar validated ----
for (const p of [
  rep("Asha did replace Meena.", "Asha", "replace", "Meena"),
  rep("Asha has replaced Meena.", "Asha", "replaced", "Meena"),
  rep("Asha will have replaced Meena.", "Asha", "replaced", "Meena"),
  rep("Asha has to replace Meena.", "Asha", "replace", "Meena"),
  st("Participants have been confirmed.", "Participants", "confirmed"),
  pas("Meena has been replaced by Asha.", "Asha", "replaced", "Meena"),
]) test(`inv30 a validated auxiliary is covered: ${p[0]}`, () => assert.equal(self(p), "CLEAR"));

// ---- voice is validated, not compared: F7 is the passive paraphrase ----
test("inv30 active/passive paraphrase keeps every other field", () => {
  assert.equal(verdict(pas("Meena is replaced by Asha.", "Asha", "replaced", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")), "CLEAR");
  assert.equal(verdict(pas("Meena has been replaced by Asha.", "Asha", "replaced", "Meena"), rep("Asha has replaced Meena.", "Asha", "replaced", "Meena")), "CLEAR");
  assert.equal(verdict(pas("Meena has been replaced by Asha.", "Asha", "replaced", "Meena"), rep("Asha replaced Meena.", "Asha", "replaced", "Meena")), "HOLD");
  assert.equal(verdict(pas("Meena is being replaced by Asha.", "Asha", "replaced", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")), "HOLD");
});

// ---- the typed slot itself ----
test("inv30 the typed construction carries each field", () => {
  const vg = (p: Post) => typed(p).slots?.verbGroup ?? "";
  assert.match(vg(rep("Asha had replaced Meena.", "Asha", "replaced", "Meena")), /^PERFECT\|w:had$/);
  assert.equal(typed(rep("Asha had replaced Meena.", "Asha", "replaced", "Meena")).slots?.tense, "PAST");
  assert.equal(typed(rep("Asha has replaced Meena.", "Asha", "replaced", "Meena")).slots?.tense, "PRESENT");
  assert.equal(typed(rep("Asha did replace Meena.", "Asha", "replace", "Meena")).slots?.tense, "PAST");
  assert.match(vg(pas("Meena is being replaced by Asha.", "Asha", "replaced", "Meena")), /^PROGRESSIVE\|w:is$/);
  assert.match(vg(rep("Asha is to replace Meena.", "Asha", "replace", "Meena")), /^BE_TO\|w:is$/);
  assert.match(vg(rep("Asha has to replace Meena.", "Asha", "replace", "Meena")), /^HAVE_TO\|w:has$/);
  assert.equal(vg(qty("Orion holds 80 seats.", "Orion", "holds", "80 seats")), "w:holds");
  assert.equal(typed(qty("Orion holds 80 seats.", "Orion", "holds", "80 seats")).slots?.finite, "?sg");
});

// ---- source scan: every verb path goes through the one typed construction ----
const PIPE = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
const VERIFY = readFileSync(new URL("../src/verify.ts", import.meta.url), "utf8");
const body = (code: string, name: string) => {
  const i = code.indexOf(`function ${name}(`);
  assert.ok(i >= 0, `${name} missing`);
  return code.slice(i, code.indexOf("\n}\n", i));
};
test("inv30 source scan: one verb-group construction, gated before coverage, compared in support", () => {
  assert.equal((PIPE.match(/function verbGroup\(/g) ?? []).length, 1, "one construction");
  assert.equal((PIPE.match(/\bverbGroup\(/g) ?? []).length, 2, "one definition, one use");
  const tc = body(PIPE, "typeClause");
  const use = tc.indexOf("const vg = verbGroup(text, sc, exclusions, c.frame, fa, coreForNeg, relVerb);");
  assert.ok(use > tc.indexOf("const fa = finiteAgreement(text, sc, exclusions, policy);"), "after the agreement check");
  assert.ok(use < tc.indexOf("const lo = leftoverCheck("), "before coverage");
  assert.match(tc, /if \(!vg\.ok\) return \{ \.\.\.base, subjectKey, kind: "hold", reason: vg\.reason \};/);
  // tense comes only from the construction; findTense is its fallback, nowhere else
  assert.match(tc, /let tense: Tense = vg\.tense;/);
  assert.equal((PIPE.match(/findTense\(/g) ?? []).length, 2, "findTense: one definition, one use");
  assert.match(body(PIPE, "verbGroup"), /tense \?\? findTense\(coreForNeg, relVerb\)/);
  // the one coverage site takes only the validated has/have/did tokens
  assert.equal((tc.match(/covered\.push\(\.\.\.vg\.cover\);/g) ?? []).length, 1);
  assert.match(PIPE, /const VG_COVER: ReadonlySet<string> = new Set\(\["has", "have", "did"\]\);/);
  assert.match(body(PIPE, "verbGroup"), /core\.filter\(\(c, i\) => i < k && VG_COVER\.has\(c\.w\)\)/);
  // the zone runs from the surface subject (F7: the object)
  assert.match(body(PIPE, "verbGroup"), /const subject = sc\.surface;/);
  // the written finite form comes from the one agreement check
  assert.match(body(PIPE, "finiteAgreement"), /const word = auxAt >= 0 \? finite : verb;/);
  // the slot is written once and compared in support
  assert.match(tc, /\.\.\.\(vg\.key \? \{ verbGroup: vg\.key \} : \{\}\),/);
  assert.match(body(VERIFY, "diffSlots"), /if \(verbGroupDiffers\(d, f\)\) diffs\.push\("verb group"\);/);
});
