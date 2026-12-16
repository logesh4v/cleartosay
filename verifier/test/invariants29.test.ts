// Fix round 29 invariants (REDTEAM-29): one shared subject-verb agreement
// check for every finite verb (copula in every frame, do-support, modals,
// relation verbs, "going to"), run from the surface subject (the F7 object),
// before any form is normalised away. A subject whose number the noun table
// does not give is compared by the number its finite verb marks against the
// source. Each rule is tested as the draft and as the source.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";
import { typeClause } from "../src/pipeline.ts";

const E = "E_INV_29";
const ALIASES: Record<string, string[]> = {
  entry: ["entry"], registration: ["registration"], participants: ["participants"], volunteers: ["volunteers"],
  workshop: ["workshop"], badges: ["badges"], "hall a": ["hall-a"], asha: ["asha"], meena: ["meena"],
  kiro: ["kiro"], bedrock: ["bedrock"], "cloud builders": ["cloud-builders"],
};
const PROPER: Record<string, string> = {
  "hall a": "Hall A", asha: "Asha", meena: "Meena", kiro: "Kiro", bedrock: "Bedrock", "cloud builders": "Cloud Builders",
};
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES,
  caseInsensitive: ["entry", "registration", "participants", "volunteers", "workshop", "badges"], properForms: PROPER };

type Post = [string, Frame, Roles];
const clause = (t: string, f: Frame, r: Roles): ExtractedClause => cl(t.replace(/[.!]$/, ""), f, r, null, "s1");
const one = (t: string, f: Frame, r: Roles): Extraction => ex(clause(t, f, r));
const src = (id: string, [t, f, r]: Post): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text: t, ex: one(t, f, r) });
const verdict = ([dt, df, dr]: Post, s: Post) =>
  runCase({ id: dt, group: "named", expect: "HOLD", eventId: E, draftText: dt, draftEx: one(dt, df, dr), sources: [src("s1", s)], policy: POLICY } as Case).verdict;
const self = (p: Post) => verdict(p, p);
const typed = ([t, f, r]: Post) => typeClause(one(t, f, r).clauses[0], E, POLICY);
// bad HOLDs as the draft against good, and as the only source for good
const both = (bad: Post, good: Post) => {
  assert.equal(verdict(bad, good), "HOLD", `draft ${bad[0]}`);
  assert.equal(verdict(good, bad), "HOLD", `source ${bad[0]}`);
  assert.equal(self(good), "CLEAR", `control ${good[0]}`);
};
const st = (t: string, s: string, v: string): Post => [t, "F9", { subject: s, status: v }];
const rep = (t: string, s: string, v: string, o: string): Post => [t, "F6", { subject: s, relationVerb: v, object: o }];
const qty = (t: string, s: string, v: string, n: string): Post => [t, "F1", { subject: s, relationVerb: v, value: n }];
const pas = (t: string, agent: string, v: string, o: string): Post => [t, "F7", { subject: agent, relationVerb: v, object: o }];

// ---- A: known number (noun table, closed name head): disagreement never matches a grammatical post ----
const KNOWN: Array<[Post, Post]> = [
  [st("Participants is confirmed.", "Participants", "confirmed"), st("Participants are confirmed.", "Participants", "confirmed")],
  [st("Registration are open.", "Registration", "open"), st("Registration is open.", "Registration", "open")],
  [st("Volunteers was confirmed.", "Volunteers", "confirmed"), st("Volunteers were confirmed.", "Volunteers", "confirmed")],
  [st("The workshop were confirmed.", "The workshop", "confirmed"), st("The workshop was confirmed.", "The workshop", "confirmed")],
  [st("Participants is going to be confirmed.", "Participants", "confirmed"), st("Participants are going to be confirmed.", "Participants", "confirmed")],
  [qty("Hall A hold 80 seats.", "Hall A", "hold", "80 seats"), qty("Hall A holds 80 seats.", "Hall A", "holds", "80 seats")],
  [rep("Participants requires badges.", "Participants", "requires", "badges"), rep("Participants require badges.", "Participants", "require", "badges")],
  [rep("The workshop include badges.", "The workshop", "include", "badges"), rep("The workshop includes badges.", "The workshop", "includes", "badges")],
];
for (const [bad, good] of KNOWN) test(`inv29-A known-number disagreement HOLDs both directions: ${bad[0]}`, () => both(bad, good));
test("inv29-A a known-number disagreement is kept as written, never normalised", () => {
  const t = typed(st("Participants is confirmed.", "Participants", "confirmed"));
  assert.equal(t.kind, "fact");
  assert.equal(t.slots?.finite, "!is");
  assert.equal(typed(st("Participants are confirmed.", "Participants", "confirmed")).slots?.finite, "=pl");
});

// ---- B: do-support is positive grammar: DO [not] + base verb, agreeing ----
const DO_BAD: Post[] = [
  rep("The workshop do include badges.", "The workshop", "include", "badges"),
  rep("Participants does require badges.", "Participants", "require", "badges"),
  rep("The workshop does includes badges.", "The workshop", "includes", "badges"),
  rep("Asha does replaces Meena.", "Asha", "replaces", "Meena"),
  rep("Participants do requires badges.", "Participants", "requires", "badges"),
  rep("Asha will does replace Meena.", "Asha", "replace", "Meena"),
];
for (const bad of DO_BAD) test(`inv29-B malformed do-support HOLDs, even against an identical source: ${bad[0]}`, () => {
  assert.equal(typed(bad).kind, "hold");
  assert.equal(typed(bad).reason, "subject-verb agreement");
  assert.equal(self(bad), "HOLD");
});
for (const good of [
  rep("The workshop does include badges.", "The workshop", "include", "badges"),
  rep("Participants do require badges.", "Participants", "require", "badges"),
  rep("The workshop does not include badges.", "The workshop", "include", "badges"),
  rep("Asha does replace Meena.", "Asha", "replace", "Meena"),
]) test(`inv29-B grammatical do-support CLEARs against itself: ${good[0]}`, () => assert.equal(self(good), "CLEAR"));

// ---- C: modal, going to: the verb after an auxiliary is never finite ----
for (const bad of [
  rep("Kiro will supports Bedrock.", "Kiro", "supports", "Bedrock"),
  qty("Hall A is going to holds 80 seats.", "Hall A", "holds", "80 seats"),
  rep("Participants should requires badges.", "Participants", "requires", "badges"),
]) test(`inv29-C a finite verb after an auxiliary HOLDs: ${bad[0]}`, () => {
  assert.equal(typed(bad).reason, "subject-verb agreement");
  assert.equal(self(bad), "HOLD");
});

// ---- D: unknown number (no capitalised-singular shortcut): the marked number must match the source ----
const UNKNOWN: Array<[Post, Post]> = [
  [st("Asha are confirmed.", "Asha", "confirmed"), st("Asha is confirmed.", "Asha", "confirmed")],
  [rep("Asha replace Meena.", "Asha", "replace", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")],
  [rep("Kiro do support Bedrock.", "Kiro", "support", "Bedrock"), rep("Kiro supports Bedrock.", "Kiro", "supports", "Bedrock")],
  [st("Cloud Builders is going to be confirmed.", "Cloud Builders", "confirmed"), st("Cloud Builders will be confirmed.", "Cloud Builders", "confirmed")],
  [st("Badges is confirmed.", "Badges", "confirmed"), st("Badges are confirmed.", "Badges", "confirmed")],
];
for (const [a, b] of UNKNOWN) test(`inv29-D unknown number: a different finite marking HOLDs both directions: ${a[0]}`, () => {
  assert.equal(verdict(a, b), "HOLD");
  assert.equal(verdict(b, a), "HOLD");
  assert.equal(self(a), "CLEAR", "the same marking repeats the source");
});
test("inv29-D a plural proper name agrees with are going to when the source says the same", () => {
  const p = st("Cloud Builders are going to be confirmed.", "Cloud Builders", "confirmed");
  assert.equal(typed(p).slots?.finite, "?pl");
  assert.equal(self(p), "CLEAR");
});
test("inv29-D a closed name head keeps its number from the table", () => {
  assert.equal(typed(qty("Hall A holds 80 seats.", "Hall A", "holds", "80 seats")).slots?.finite, "=sg");
  assert.equal(typed(qty("Asha holds 80 seats.", "Asha", "holds", "80 seats")).slots?.finite, "?sg");
});

// ---- E: F7 passive runs agreement and the region from the surface subject ----
test("inv29-E F7 second construction before the passive predicate HOLDs both directions", () => {
  const good = pas("Meena will be replaced by Asha.", "Asha", "replaced", "Meena");
  both(pas("Meena will and shall be replaced by Asha.", "Asha", "replaced", "Meena"), good);
  both(pas("Meena won't and will be replaced by Asha.", "Asha", "replaced", "Meena"), pas("Meena won't be replaced by Asha.", "Asha", "replaced", "Meena"));
});
test("inv29-E F7 copula agrees with the surface subject, never the agent", () => {
  both(pas("Participants was replaced by Asha.", "Asha", "replaced", "Participants"), pas("Participants were replaced by Asha.", "Asha", "replaced", "Participants"));
  assert.equal(typed(pas("Meena was replaced by Participants.", "Participants", "replaced", "Meena")).slots?.finite, "?sg");
  assert.equal(verdict(pas("Asha were replaced by Meena.", "Meena", "replaced", "Asha"), pas("Asha was replaced by Meena.", "Meena", "replaced", "Asha")), "HOLD");
});

// ---- F: an admin-declared number (Policy.entityNumber) is the number of a name ----
const T10_DRAFT: Post = pas("Asha was replaced by Meena.", "Meena", "replaced", "Asha");
const T10_SRC: Post = rep("Meena replaced Asha.", "Meena", "replaced", "Asha");
const withPolicy = ([dt, df, dr]: Post, s: Post, policy: Policy) =>
  runCase({ id: dt, group: "named", expect: "HOLD", eventId: E, draftText: dt, draftEx: one(dt, df, dr), sources: [src("s1", s)], policy } as Case).verdict;
test("inv29-F probe: the T10 passive holds while Asha's number is undeclared and clears once declared", () => {
  assert.equal(verdict(T10_DRAFT, T10_SRC), "HOLD", "undeclared proper-name number");
  const declared: Policy = { ...POLICY, entityNumber: { asha: "sg", meena: "sg" } };
  assert.equal(withPolicy(T10_DRAFT, T10_SRC, declared), "CLEAR", "declared singular");
  const plural: Policy = { ...POLICY, entityNumber: { asha: "pl", meena: "sg" } };
  assert.equal(withPolicy(T10_DRAFT, T10_SRC, plural), "HOLD", "declared plural disagrees with was");
});
test("inv29-F a declared plural name agrees with are/were and never with is", () => {
  const p: Policy = { ...POLICY, entityNumber: { "cloud-builders": "pl" } };
  const bad = st("Cloud Builders is confirmed.", "Cloud Builders", "confirmed");
  const good = st("Cloud Builders are confirmed.", "Cloud Builders", "confirmed");
  assert.equal(withPolicy(bad, good, p), "HOLD");
  assert.equal(withPolicy(good, bad, p), "HOLD");
  assert.equal(withPolicy(st("Cloud Builders are going to be confirmed.", "Cloud Builders", "confirmed"),
    st("Cloud Builders will be confirmed.", "Cloud Builders", "confirmed"), p), "CLEAR");
  assert.equal(withPolicy(st("Cloud Builders is going to be confirmed.", "Cloud Builders", "confirmed"),
    st("Cloud Builders will be confirmed.", "Cloud Builders", "confirmed"), p), "HOLD");
});

// ---- source scan: every finite-verb path calls the one shared check ----
const PIPE = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
const VERIFY = readFileSync(new URL("../src/verify.ts", import.meta.url), "utf8");
const body = (code: string, name: string) => {
  const i = code.indexOf(`function ${name}(`);
  assert.ok(i >= 0, `${name} missing`);
  return code.slice(i, code.indexOf("\n}\n", i));
};
test("inv29 source scan: one agreement check, surface subject, gate before normalisation", () => {
  assert.equal((PIPE.match(/function agrees\(/g) ?? []).length, 1, "one agreement check");
  // the copula before "going to" and every finite verb go through agrees()
  assert.match(body(PIPE, "auxRegionOk"), /return agrees\(cop, num\);/);
  const fa = body(PIPE, "finiteAgreement");
  assert.match(fa, /agrees\(finite, num\)/);
  assert.match(fa, /const num = declaredNumber\(text\.slice\(subject\.start, subject\.end\), policy\) \?\? subjectNumber\(text, subject\);/);
  assert.match(fa, /const subject = sc\.surface;/);
  assert.match(fa, /auxRegion\(text, sc, subject, skip\)/);
  // finiteNumber is read only by the shared check and the grammar that feeds it
  const users = [...PIPE.matchAll(/function (\w+)\([^]*?\n}\n/g)].filter((m) => /finiteNumber\(/.test(m[0])).map((m) => m[1]).sort();
  assert.deepEqual(users, ["agrees", "finiteAgreement", "finiteNumber"].sort());
  // the region and the be gate run from the surface subject (F7: the object)
  const lb = body(PIPE, "licensedBe");
  assert.match(lb, /const subject = sc\.surface;/);
  assert.match(lb, /const region = auxRegion\(text, sc, subject\);/);
  assert.match(body(PIPE, "checkSpans"), /const surface = frame === "F7" \? \(spans\.object as Span \| undefined\)/);
  // no capitalisation shortcut for number
  const sn = body(PIPE, "subjectNumber");
  assert.doesNotMatch(sn, /\\p\{Lu\}|toUpperCase|\[A-Z\]/, "capitalised head read as singular");
  assert.match(sn, /antecedent\(text, subject\)/);
  assert.doesNotMatch(PIPE, /COPULA_NUMBER/, "a second copula-number table");
  // the gate sits right after the be gate, before any relation or leftover normalisation
  const tc = body(PIPE, "typeClause");
  const gate = tc.indexOf("const fa = finiteAgreement(text, sc, exclusions, policy);");
  assert.ok(gate > tc.indexOf("if (!licensedBe(text, sc))"));
  assert.ok(gate < tc.indexOf("const r = resolveRelation(roles.relationVerb);"));
  assert.ok(gate < tc.indexOf("const lo = leftoverCheck("));
  assert.match(tc, /\.\.\.\(fa\.form !== undefined \? \{ finite: fa\.form \} : \{\}\),/);
  assert.equal((PIPE.match(/finiteAgreement\(/g) ?? []).length, 2, "one definition, one use");
  // the slot is compared in support
  assert.match(body(VERIFY, "diffSlots"), /if \(finiteDiffers\(d\.finite, f\.finite\)\) diffs\.push\("finite"\);/);
});
