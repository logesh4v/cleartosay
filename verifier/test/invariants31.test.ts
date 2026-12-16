// Fix round 31 invariants (REDTEAM-31). Each rule is tested as the draft and
// as the source.
// A. After a be-form only a past participle (F7 passive), a closed
//    progressive form, a status or an approved complement ("open") follows; a
//    base relation verb after be HOLDs.
// B. An auxiliary-shaped word outside the verb-group zone (subject to
//    predicate), outside every role span and classified range, HOLDs; tense
//    auxiliaries are covered by position only (verbGroup), never by a word
//    search, when the clause has an explicit subject.
// C. An explicit subject followed by its status (or a progressive form) with
//    no finite verb HOLDs; nominal frames with no predicate after the subject
//    stay as they were.
// D. "already" in its one perfect position, the shared chain parse for
//    agreement, compound obligations (will have to, has had to, is going to
//    have to) and closed active progressive forms are typed; none reduces to
//    a simpler form.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";
import { typeClause } from "../src/pipeline.ts";

const E = "E_INV_31";
const ALIASES: Record<string, string[]> = {
  entry: ["entry"], registration: ["registration"], participants: ["participants"], badges: ["badges"],
  workshop: ["workshop"], guides: ["guides"], "hall a": ["hall-a"], asha: ["asha"], meena: ["meena"], priya: ["priya"],
};
const PROPER: Record<string, string> = { "hall a": "Hall A", asha: "Asha", meena: "Meena", priya: "Priya" };
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES,
  caseInsensitive: ["entry", "registration", "participants", "badges", "workshop", "guides"], properForms: PROPER,
  entityNumber: { asha: "sg", meena: "sg", priya: "sg", "hall-a": "sg" } };

type Post = [string, Frame, Roles];
const clause = (t: string, f: Frame, r: Roles): ExtractedClause => cl(t.replace(/[.!]$/, ""), f, r, null, "s1");
const one = (t: string, f: Frame, r: Roles): Extraction => ex(clause(t, f, r));
const src = (id: string, [t, f, r]: Post): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text: t, ex: one(t, f, r) });
const run = ([dt, df, dr]: Post, s: Post) =>
  runCase({ id: dt, group: "named", expect: "HOLD", eventId: E, draftText: dt, draftEx: one(dt, df, dr), sources: [src("s1", s)], policy: POLICY } as Case);
const verdict = (d: Post, s: Post) => run(d, s).verdict;
const self = (p: Post) => verdict(p, p);
const typed = ([t, f, r]: Post) => typeClause(one(t, f, r).clauses[0], E, POLICY);
const distinct = (a: Post, b: Post) => {
  assert.equal(verdict(a, b), "HOLD", `draft ${a[0]} vs source ${b[0]}`);
  assert.equal(verdict(b, a), "HOLD", `draft ${b[0]} vs source ${a[0]}`);
  assert.equal(self(a), "CLEAR", `control ${a[0]}`);
  assert.equal(self(b), "CLEAR", `control ${b[0]}`);
};
const malformed = (bad: Post, good: Post) => {
  assert.equal(verdict(bad, good), "HOLD", `draft ${bad[0]}`);
  assert.equal(verdict(good, bad), "HOLD", `source ${bad[0]}`);
  assert.equal(self(bad), "HOLD", `self ${bad[0]}`);
  assert.equal(self(good), "CLEAR", `control ${good[0]}`);
};
const st = (t: string, s: string, v: string): Post => [t, "F9", { subject: s, status: v }];
const rep = (t: string, s: string, v: string, o: string): Post => [t, "F6", { subject: s, relationVerb: v, object: o }];
const qty = (t: string, s: string, v: string, n: string): Post => [t, "F1", { subject: s, relationVerb: v, value: n }];
const give = (t: string, s: string, v: string, o: string, r = s): Post => [t, "F8", { subject: s, relationVerb: v, recipient: r, object: o }];
const pas = (t: string, agent: string, v: string, o: string): Post => [t, "F7", { subject: agent, relationVerb: v, object: o }];
const dt = (t: string, s: string, v: string, d: string): Post => [t, "F4", { subject: s, relationVerb: v, date: d }];

// ---- A: no base relation verb after a be-form ----
for (const [bad, good] of [
  [rep("Asha will be replace Meena.", "Asha", "replace", "Meena"), rep("Asha will replace Meena.", "Asha", "replace", "Meena")],
  [rep("Asha is be replace Meena.", "Asha", "replace", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")],
  [rep("Asha has been replace Meena.", "Asha", "replace", "Meena"), rep("Asha has replaced Meena.", "Asha", "replaced", "Meena")],
  [rep("Asha is replace Meena.", "Asha", "replace", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")],
  [qty("Hall A will be hold 80 seats.", "Hall A", "hold", "80 seats"), qty("Hall A will hold 80 seats.", "Hall A", "hold", "80 seats")],
  [give("Participants should be receive badges.", "Participants", "receive", "badges"), give("Participants should receive badges.", "Participants", "receive", "badges")],
  [dt("The workshop will be start on 13 March 2027.", "The workshop", "start", "13 March 2027"), dt("The workshop will start on 13 March 2027.", "The workshop", "start", "13 March 2027")],
] as Array<[Post, Post]>) test(`inv31 A base verb after be HOLDs as draft and source: ${bad[0]}`, () => malformed(bad, good));
test("inv31 A the approved complement and the passive stay accepted", () => {
  assert.equal(self(pas("Meena will be replaced by Asha.", "Asha", "replaced", "Meena")), "CLEAR");
  assert.equal(self(st("Registration will be open.", "Registration", "open")), "CLEAR");
});

// ---- B: no auxiliary-shaped word outside the verb group ----
const CLEAN = rep("Asha will replace Meena.", "Asha", "replace", "Meena");
for (const w of ["will", "shall", "may", "is", "are", "am", "was", "were", "be", "been", "being", "has", "have", "had", "do", "does", "did", "to", "going", "already", "won't"]) {
  test(`inv31 B "${w}" after the predicate HOLDs as draft and source`, () =>
    malformed(rep(`Asha will replace ${w} Meena.`, "Asha", "replace", "Meena"), CLEAN));
}
for (const [bad, good] of [
  [qty("Hall A will hold is 80 seats.", "Hall A", "hold", "80 seats"), qty("Hall A will hold 80 seats.", "Hall A", "hold", "80 seats")],
  [rep("Asha replaces Meena will.", "Asha", "replaces", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")],
  [give("Asha gives guides had to Priya.", "Asha", "gives", "guides", "Priya"), give("Asha gives guides to Priya.", "Asha", "gives", "guides", "Priya")],
  [st("Entry is free was.", "Entry", "free"), st("Entry is free.", "Entry", "free")],
] as Array<[Post, Post]>) test(`inv31 B auxiliary after the predicate HOLDs as draft and source: ${bad[0]}`, () => malformed(bad, good));
test("inv31 B the typed complement 'to' positions stay accepted", () => {
  assert.equal(self(give("Asha gives guides to Priya.", "Asha", "gives", "guides", "Priya")), "CLEAR");
  assert.equal(self(qty("Hall A holds up to 80 seats.", "Hall A", "holds", "80 seats")), "CLEAR");
});

// ---- C: explicit subject + status/progressive, no finite verb ----
for (const [bad, good] of [
  [st("Entry free.", "Entry", "free"), st("Entry is free.", "Entry", "free")],
  [st("Registration open.", "Registration", "open"), st("Registration is open.", "Registration", "open")],
  [st("Participants confirmed.", "Participants", "confirmed"), st("Participants are confirmed.", "Participants", "confirmed")],
  [st("Entry still free.", "Entry", "free"), st("Entry is still free.", "Entry", "free")],
  [st("Entry not free.", "Entry", "free"), st("Entry is not free.", "Entry", "free")],
  [rep("Asha replacing Meena.", "Asha", "replacing", "Meena"), rep("Asha is replacing Meena.", "Asha", "replacing", "Meena")],
] as Array<[Post, Post]>) test(`inv31 C subject + predicate without a finite verb HOLDs as draft and source: ${bad[0]}`, () => malformed(bad, good));

// ---- D: typed, never reduced ----
for (const [a, b] of [
  [rep("Asha has already replaced Meena.", "Asha", "replaced", "Meena"), rep("Asha has replaced Meena.", "Asha", "replaced", "Meena")],
  [rep("Asha will have to replace Meena.", "Asha", "replace", "Meena"), rep("Asha will replace Meena.", "Asha", "replace", "Meena")],
  [rep("Asha would have to replace Meena.", "Asha", "replace", "Meena"), rep("Asha would replace Meena.", "Asha", "replace", "Meena")],
  [rep("Asha has had to replace Meena.", "Asha", "replace", "Meena"), rep("Asha has to replace Meena.", "Asha", "replace", "Meena")],
  [rep("Asha has had to replace Meena.", "Asha", "replace", "Meena"), rep("Asha had to replace Meena.", "Asha", "replace", "Meena")],
  [rep("Asha is going to have to replace Meena.", "Asha", "replace", "Meena"), rep("Asha is going to replace Meena.", "Asha", "replace", "Meena")],
  [rep("Asha is replacing Meena.", "Asha", "replacing", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")],
  [rep("Asha was replacing Meena.", "Asha", "replacing", "Meena"), rep("Asha is replacing Meena.", "Asha", "replacing", "Meena")],
  [rep("Asha will be replacing Meena.", "Asha", "replacing", "Meena"), rep("Asha will replace Meena.", "Asha", "replace", "Meena")],
  [rep("Asha has been replacing Meena.", "Asha", "replacing", "Meena"), rep("Asha has replaced Meena.", "Asha", "replaced", "Meena")],
  [qty("Hall A is holding 80 seats.", "Hall A", "holding", "80 seats"), qty("Hall A holds 80 seats.", "Hall A", "holds", "80 seats")],
] as Array<[Post, Post]>) test(`inv31 D typed, both directions: ${a[0]} / ${b[0]}`, () => distinct(a, b));
test("inv31 D a chain adverb does not break modal-perfect agreement", () => {
  assert.equal(self(rep("Asha will definitely have replaced Meena.", "Asha", "replaced", "Meena")), "CLEAR");
  assert.equal(verdict(rep("Asha will definitely have replaced Meena.", "Asha", "replaced", "Meena"), rep("Asha will have replaced Meena.", "Asha", "replaced", "Meena")), "HOLD");
});
// no new skip path: every other position of the new words HOLDs
for (const [bad, good] of [
  [rep("Asha already has replaced Meena.", "Asha", "replaced", "Meena"), rep("Asha has already replaced Meena.", "Asha", "replaced", "Meena")],
  [rep("Asha has replaced already Meena.", "Asha", "replaced", "Meena"), rep("Asha has already replaced Meena.", "Asha", "replaced", "Meena")],
  [rep("Asha will already replace Meena.", "Asha", "replace", "Meena"), rep("Asha will replace Meena.", "Asha", "replace", "Meena")],
  [rep("Asha will have to have to replace Meena.", "Asha", "replace", "Meena"), rep("Asha will have to replace Meena.", "Asha", "replace", "Meena")],
  [rep("Asha will have to replaced Meena.", "Asha", "replaced", "Meena"), rep("Asha will have to replace Meena.", "Asha", "replace", "Meena")],
  [rep("Asha has had replace Meena.", "Asha", "replace", "Meena"), rep("Asha has had to replace Meena.", "Asha", "replace", "Meena")],
  [rep("Asha is being replacing Meena.", "Asha", "replacing", "Meena"), rep("Asha is replacing Meena.", "Asha", "replacing", "Meena")],
  [rep("Asha will replacing Meena.", "Asha", "replacing", "Meena"), rep("Asha will be replacing Meena.", "Asha", "replacing", "Meena")],
  [rep("Asha has replacing Meena.", "Asha", "replacing", "Meena"), rep("Asha has been replacing Meena.", "Asha", "replacing", "Meena")],
  [rep("Asha did replacing Meena.", "Asha", "replacing", "Meena"), rep("Asha is replacing Meena.", "Asha", "replacing", "Meena")],
  [pas("Meena is replacing by Asha.", "Asha", "replacing", "Meena"), pas("Meena is replaced by Asha.", "Asha", "replaced", "Meena")],
] as Array<[Post, Post]>) test(`inv31 D other positions HOLD as draft and source: ${bad[0]}`, () => malformed(bad, good));
test("inv31 D the typed construction carries each new field", () => {
  const vg = (p: Post) => typed(p).slots?.verbGroup ?? "";
  assert.match(vg(rep("Asha will have to replace Meena.", "Asha", "replace", "Meena")), /^HAVE_TO\|w:will$/);
  assert.equal(typed(rep("Asha will have to replace Meena.", "Asha", "replace", "Meena")).slots?.tense, "FUTURE");
  assert.match(vg(rep("Asha has had to replace Meena.", "Asha", "replace", "Meena")), /^PERFECT\|HAVE_TO\|w:has$/);
  assert.match(vg(rep("Asha has been replacing Meena.", "Asha", "replacing", "Meena")), /^PERFECT\|PROGRESSIVE\|w:has$/);
  assert.match(vg(rep("Asha is replacing Meena.", "Asha", "replacing", "Meena")), /^PROGRESSIVE\|w:is$/);
  assert.equal(typed(rep("Asha is replacing Meena.", "Asha", "replacing", "Meena")).slots?.relation, "REPLACES");
  assert.ok((typed(rep("Asha has already replaced Meena.", "Asha", "replaced", "Meena")).slots?.residue ?? []).some((r) => /already/.test(r)), "already is compared residue");
});

// ---- source scan: one clause parse, no cue consumed outside it ----
const PIPE = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
const body = (name: string) => {
  const i = PIPE.indexOf(`function ${name}(`);
  assert.ok(i >= 0, `${name} missing`);
  return PIPE.slice(i, PIPE.indexOf("\n}\n", i));
};
test("inv31 source scan: one chain grammar, positional tense coverage, guard before the parse", () => {
  // one chain grammar, used by the verb group and by agreement, nowhere else
  assert.equal((PIPE.match(/function parseChain\(/g) ?? []).length, 1);
  assert.equal((PIPE.match(/\bparseChain\(/g) ?? []).length, 3, "one definition, two uses");
  assert.match(body("verbGroup"), /const p = parseChain\(t\);/);
  assert.match(body("finiteAgreement"), /parseChain\(chain\)\.ok/);
  // the old one-token-back modal exemption is gone from agreement
  assert.doesNotMatch(body("finiteAgreement"), /region\[k - 1\]/);
  // the guard runs inside verbGroup before the chain is parsed
  const vgb = body("verbGroup");
  assert.ok(vgb.indexOf("auxOutsideGroup(") > 0 && vgb.indexOf("auxOutsideGroup(") < vgb.indexOf("parseChain(t)"));
  assert.equal((PIPE.match(/\bauxOutsideGroup\(/g) ?? []).length, 2, "one definition, one use");
  // the tense word search runs only for subjectless clauses
  const tc = body("typeClause");
  const loop = "for (const a of [...FUTURE_AUX, ...PAST_AUX]) if (hasWord(coreForNeg, a)) consumedCues.push(a);";
  assert.equal(tc.split(loop).length, 2, "one tense word search");
  assert.match(tc, /if \(!sc\.surface\) \{\s*for \(const a of \[\.\.\.FUTURE_AUX, \.\.\.PAST_AUX\]\)/);
  // no other word search for a tense auxiliary in typeClause
  assert.equal((tc.match(/FUTURE_AUX|PAST_AUX/g) ?? []).length, 2);
  // positional coverage: exactly the chain tokens the parse validated
  assert.equal((tc.match(/covered\.push\(\.\.\.vg\.chainCover\);/g) ?? []).length, 1);
  assert.match(vgb, /core\.filter\(\(c, i\) => i < k && !VG_COVER\.has\(c\.w\) && c\.w !== "already"\)/);
  // the zone collects only chain words; every auxiliary-shaped word is guarded
  assert.match(PIPE, /const AUX_SHAPED: ReadonlySet<string> = new Set\(\[\.\.\.VG_WORDS\]\.filter\(\(w\) => !VG_SKIP\.has\(w\)\)\);/);
  // progressive forms come only from the closed table
  assert.match(body("predicateShape"), /if \(Object\.hasOwn\(PROGRESSIVE_FORMS, v\)\) return "ing";/);
  assert.doesNotMatch(PIPE, /ing\$\//, "no -ing stemming");
});
