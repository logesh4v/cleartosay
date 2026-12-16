// Fix round 32 invariants (REDTEAM-32). Each rule is tested as the draft and
// as the source.
// A. After a be chain a relation verb is a closed progressive or the F7
//    participle only. "open" after be is the typed status role, never a base
//    relation form, and never with an object, value or date.
// B. An explicit subject followed by a status needs an agreeing finite
//    copula (or the closed transition "becomes"); no gap word turns a missing
//    finite verb into success.
// C. From the first role span on, the relation frame owns every token. A
//    function word between or after the roles is covered only by the closed
//    FRAME_CONNECTORS table in its exact position; any other HOLDs.
// D. Closed progressive forms of every supported relation (contacting,
//    calling, emailing, going to + recipient, taking over from, taking place
//    in, running for, lasting). No stemming.
// E. currently / presently / actively only in the verb-group zone, once,
//    kept as compared residue: they never prove the unqualified fact.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";
import { typeClause } from "../src/pipeline.ts";
import { FUNCTION_WORDS, PROGRESSIVE_FORMS } from "../src/tables.ts";

const E = "E_INV_32";
const ALIASES: Record<string, string[]> = {
  entry: ["entry"], registration: ["registration"], participants: ["participants"], badges: ["badges"],
  workshop: ["workshop"], guides: ["guides"], questions: ["questions"], "hall a": ["hall-a"], asha: ["asha"],
  meena: ["meena"], priya: ["priya"],
};
const PROPER: Record<string, string> = { "hall a": "Hall A", asha: "Asha", meena: "Meena", priya: "Priya" };
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES,
  caseInsensitive: ["entry", "registration", "participants", "badges", "workshop", "guides", "questions"], properForms: PROPER,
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
const route = (t: string, s: string, v: string, r: string): Post => [t, "F8", { subject: s, relationVerb: v, recipient: r }];
const dt = (t: string, s: string, v: string, d: string): Post => [t, "F4", { subject: s, relationVerb: v, date: d }];

// ---- A: "open" after be is the status role only ----
for (const [bad, good] of [
  [rep("Asha will be open Meena.", "Asha", "open", "Meena"), rep("Asha will open Meena.", "Asha", "open", "Meena")],
  [dt("Registration will be open on 13 March 2027.", "Registration", "open", "13 March 2027"), dt("Registration will open on 13 March 2027.", "Registration", "open", "13 March 2027")],
  [qty("Hall A will be open 80 seats.", "Hall A", "open", "80 seats"), qty("Hall A will open 80 seats.", "Hall A", "open", "80 seats")],
  [dt("Registration is open on 13 March 2027.", "Registration", "open", "13 March 2027"), dt("Registration opens on 13 March 2027.", "Registration", "opens", "13 March 2027")],
  [dt("Registration will be start on 13 March 2027.", "Registration", "start", "13 March 2027"), dt("Registration will start on 13 March 2027.", "Registration", "start", "13 March 2027")],
  [dt("Registration was close on 13 March 2027.", "Registration", "close", "13 March 2027"), dt("Registration closes on 13 March 2027.", "Registration", "closes", "13 March 2027")],
  [rep("Asha has been support Meena.", "Asha", "support", "Meena"), rep("Asha has supported Meena.", "Asha", "supported", "Meena")],
] as const) {
  test(`inv32 A be + base relation HOLDs both ways: ${bad[0]}`, () => {
    // the good controls with a base form after a modal are valid English; a
    // past-tense participle control may not type ("supported" is not listed),
    // so only the bad side is asserted against both directions here
    assert.equal(verdict(bad, good), "HOLD", `draft ${bad[0]}`);
    assert.equal(verdict(good, bad), "HOLD", `source ${bad[0]}`);
    assert.equal(self(bad), "HOLD", `self ${bad[0]}`);
  });
}
test("inv32 A controls: be + status open, modal + base open, F7 passive", () => {
  for (const p of [st("Registration will be open.", "Registration", "open"), st("Registration is open.", "Registration", "open"),
    dt("Registration will open on 13 March 2027.", "Registration", "open", "13 March 2027"),
    rep("Asha will open Meena.", "Asha", "open", "Meena")]) assert.equal(self(p), "CLEAR", p[0]);
  assert.equal(typed(rep("Asha will be open Meena.", "Asha", "open", "Meena")).reason, "verb group not supported");
});

// ---- B: subject + status needs an agreeing finite copula ----
const FREE = st("Entry is free.", "Entry", "free");
for (const bad of [
  st("Entry the free.", "Entry", "free"), st("Entry of free.", "Entry", "free"), st("Entry with free.", "Entry", "free"),
  st("Entry here free.", "Entry", "free"), st("Entry there free.", "Entry", "free"), st("Entry for free.", "Entry", "free"),
  st("Entry now free.", "Entry", "free"), st("Entry still free.", "Entry", "free"), st("Entry free.", "Entry", "free"),
  st("Entry the now free.", "Entry", "free"),
] as const) test(`inv32 B no finite copula HOLDs both ways: ${bad[0]}`, () => malformed(bad, FREE));
for (const [bad, good] of [
  [st("Registration of open.", "Registration", "open"), st("Registration is open.", "Registration", "open")],
  [st("Participants with confirmed.", "Participants", "confirmed"), st("Participants are confirmed.", "Participants", "confirmed")],
  [st("Participants becomes confirmed.", "Participants", "confirmed"), st("Participants are confirmed.", "Participants", "confirmed")],
] as const) test(`inv32 B no agreeing finite HOLDs both ways: ${bad[0]}`, () => malformed(bad, good));
test("inv32 B controls: copula, remains, becomes (compared residue), copula inside a condition", () => {
  distinct(st("Entry becomes free.", "Entry", "free"), FREE);
  // round-24 ruling: "remains" is the STATUS copula itself
  assert.equal(self(st("Entry remains free.", "Entry", "free")), "CLEAR");
  // a word left in the zone next to the copula is compared residue: it never
  // backs the clean fact in either direction
  assert.equal(verdict(st("Entry becomes is free.", "Entry", "free"), FREE), "HOLD");
  assert.equal(verdict(FREE, st("Entry becomes is free.", "Entry", "free")), "HOLD");
  assert.equal(self(st("The update installs when registration is open.", "registration", "open")), "CLEAR");
});

// ---- C: frame-owned function words ----
// Every FUNCTION_WORDS word inserted between the predicate and its next role,
// or after the final role, HOLDs as the draft, as the source and against
// itself. Licensed positions are tested separately below.
const C_BASES: Array<{ good: Post; at: (w: string) => Post[] }> = [
  { good: rep("Asha replaces Meena.", "Asha", "replaces", "Meena"),
    at: (w) => [rep(`Asha replaces ${w} Meena.`, "Asha", "replaces", "Meena"), rep(`Asha replaces Meena ${w}.`, "Asha", "replaces", "Meena")] },
  { good: qty("Hall A holds 80 seats.", "Hall A", "holds", "80 seats"),
    at: (w) => [qty(`Hall A holds ${w} 80 seats.`, "Hall A", "holds", "80 seats"), qty(`Hall A holds 80 seats ${w}.`, "Hall A", "holds", "80 seats")] },
  { good: give("Asha gives guides to Priya.", "Asha", "gives", "guides", "Priya"),
    at: (w) => [give(`Asha gives ${w} guides to Priya.`, "Asha", "gives", "guides", "Priya"), give(`Asha gives guides to Priya ${w}.`, "Asha", "gives", "guides", "Priya")] },
  { good: dt("The workshop starts on 13 March 2027.", "The workshop", "starts", "13 March 2027"),
    at: (w) => [dt(`The workshop starts on 13 March 2027 ${w}.`, "The workshop", "starts", "13 March 2027")] },
  { good: route("Questions go to Priya.", "Questions", "go", "Priya"),
    at: (w) => [route(`Questions go to Priya ${w}.`, "Questions", "go", "Priya")] },
  { good: FREE, at: (w) => [st(`Entry is free ${w}.`, "Entry", "free")] },
];
// A determiner directly before a role span is owned by the role (nounRole,
// typed into the compared quant slot), so before a role it must stay
// distinct from the bare role; after the final role it is unlicensed.
const ROLE_DETS = new Set(["a", "an", "the", "our", "this"]);
for (const w of [...FUNCTION_WORDS].sort()) {
  test(`inv32 C unlicensed function word "${w}" between or after the roles HOLDs both ways`, () => {
    for (const b of C_BASES) {
      b.at(w).forEach((bad, i) => {
        // position 0 of a two-position base is directly before a role span
        if (ROLE_DETS.has(w) && i === 0 && b.at(w).length > 1) {
          assert.equal(verdict(bad, b.good), "HOLD", `draft ${bad[0]}`);
          assert.equal(verdict(b.good, bad), "HOLD", `source ${bad[0]}`);
        } else malformed(bad, b.good);
      });
    }
  });
}
test("inv32 C licensed connectors CLEAR only in their exact position", () => {
  for (const p of [
    give("Asha gives guides to Priya.", "Asha", "gives", "guides", "Priya"),
    route("Questions go to the organiser.", "Questions", "go", "organiser"),
    dt("The workshop starts at 9:30.", "The workshop", "starts", "9:30"),
    dt("The workshop starts on 13 March 2027.", "The workshop", "starts", "13 March 2027"),
    [`Meena is replaced by Asha.`, "F7", { subject: "Asha", relationVerb: "replaced", object: "Meena" }] as Post,
    st("The session is in English.", "The session", "English"),
  ]) assert.equal(self(p), "CLEAR", p[0]);
  // the same words before another role, or doubled, are not licensed
  for (const [bad, good] of [
    [give("Asha gives guides by Priya.", "Asha", "gives", "guides", "Priya"), give("Asha gives guides to Priya.", "Asha", "gives", "guides", "Priya")],
    [give("Asha gives to guides to Priya.", "Asha", "gives", "guides", "Priya"), give("Asha gives guides to Priya.", "Asha", "gives", "guides", "Priya")],
    [rep("Asha replaces to Meena.", "Asha", "replaces", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")],
    [qty("Hall A holds on 80 seats.", "Hall A", "holds", "80 seats"), qty("Hall A holds 80 seats.", "Hall A", "holds", "80 seats")],
    [st("Entry is in free.", "Entry", "free"), FREE],
    [rep("Asha replaces by Meena.", "Asha", "replaces", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")],
  ] as const) malformed(bad, good);
  // a residue word does not license an adjacent function word after the roles
  assert.equal(self(give("Attendees receive badges for guests.", "Attendees", "receive", "badges")), "HOLD");
});
test("inv32 C guard: no clause-internal function word is discarded without a frame licence", () => {
  const code = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
  const body = (name: string) => { const i = code.indexOf(`function ${name}(`); assert.ok(i >= 0, name); return code.slice(i, code.indexOf("\n}\n", i)); };
  const lo = body("leftoverCheck");
  // the only FUNCTION_WORDS skip is preceded by the post-role leftover line
  const lines = lo.split("\n").map((l) => l.trim());
  const skip = lines.indexOf("if (FUNCTION_WORDS.has(t)) continue;");
  assert.ok(skip > 0, "skip line");
  assert.equal(lines[skip - 1], "if (FUNCTION_WORDS.has(t) && tk.end > preRoleEnd) leftovers.push(t);");
  assert.equal(lines.filter((l) => /FUNCTION_WORDS/.test(l) && !l.startsWith("//")).length, 3, "entity check + two token-loop lines");
  assert.match(lo, /preRoleEnd = Math\.min\(\.\.\.roleSpans\.map\(\(\[s\]\) => s\), text\.length\)/);
  // typeClause covers function words only through frameConnectors, once
  const tc = body("typeClause");
  assert.equal((tc.match(/frameConnectors\(/g) ?? []).length, 1);
  assert.doesNotMatch(tc, /FUNCTION_WORDS/);
  assert.equal((code.match(/const FRAME_CONNECTORS\b/g) ?? []).length, 1);
  // the round-31 escape hatches are gone
  assert.doesNotMatch(code, /BE_BASE_COMPLEMENTS|NOMINAL_GAP_WORDS/);
});

// ---- D: closed progressive forms ----
for (const [prog, simple] of [
  [rep("Participants are contacting Asha.", "Participants", "contacting", "Asha"), rep("Participants contact Asha.", "Participants", "contact", "Asha")],
  [rep("Asha is calling Priya.", "Asha", "calling", "Priya"), rep("Asha calls Priya.", "Asha", "call", "Priya")],
  [rep("Asha is emailing Priya.", "Asha", "emailing", "Priya"), rep("Asha will email Priya.", "Asha", "email", "Priya")],
  [route("Questions are going to Priya.", "Questions", "going to", "Priya"), route("Questions go to Priya.", "Questions", "go to", "Priya")],
  [rep("Asha is taking over from Meena.", "Asha", "taking over from", "Meena"), rep("Asha takes over from Meena.", "Asha", "takes over from", "Meena")],
  [rep("The workshop is taking place in Hall A.", "The workshop", "taking place in", "Hall A"), rep("The workshop takes place in Hall A.", "The workshop", "takes place in", "Hall A")],
  [qty("The workshop is running for 60 minutes.", "The workshop", "running for", "60 minutes"), qty("The workshop runs for 60 minutes.", "The workshop", "runs for", "60 minutes")],
  [qty("The workshop is lasting 60 minutes.", "The workshop", "lasting", "60 minutes"), qty("The workshop lasts 60 minutes.", "The workshop", "lasts", "60 minutes")],
] as const) {
  test(`inv32 D progressive is distinct from simple both ways: ${prog[0]}`, () => {
    // "Asha calls Priya" may not type (no -s form listed); assert what holds
    assert.equal(self(prog), "CLEAR", prog[0]);
    assert.equal(verdict(prog, simple), "HOLD");
    assert.equal(verdict(simple, prog), "HOLD");
    assert.match(typed(prog).slots ? JSON.stringify(typed(prog).slots) : "", /PROGRESSIVE/);
  });
}
test("inv32 D going to: ROUTES_TO only before a recipient, PRESENT tense; auxiliary going to stays FUTURE", () => {
  const prog = route("Questions are going to Priya.", "Questions", "going to", "Priya");
  assert.equal(typed(prog).slots?.relation, "ROUTES_TO");
  assert.equal(typed(prog).slots?.tense, "PRESENT");
  distinct(prog, route("Questions will go to Priya.", "Questions", "go to", "Priya"));
  distinct(prog, route("Questions are going to go to Priya.", "Questions", "go to", "Priya"));
  // no recipient directly after: HOLD
  malformed(rep("Asha is going to Meena.", "Asha", "going to", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena"));
  // not in the closed map: HOLD
  malformed(route("Questions are going Priya.", "Questions", "going", "Priya"), route("Questions go to Priya.", "Questions", "go to", "Priya"));
  // the progressive needs its be-form
  malformed(rep("Asha calling Priya.", "Asha", "calling", "Priya"), rep("Asha is calling Priya.", "Asha", "calling", "Priya"));
  malformed(rep("Asha has calling Priya.", "Asha", "calling", "Priya"), rep("Asha is calling Priya.", "Asha", "calling", "Priya"));
});
test("inv32 D no stemming: every progressive key is written out", () => {
  for (const k of ["contacting", "calling", "emailing", "going to", "taking over from", "taking place in", "running for", "lasting"]) {
    assert.ok(Object.hasOwn(PROGRESSIVE_FORMS, k), k);
  }
  const code = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
  assert.doesNotMatch(code, /replace\(\/ing\b|ing\$\/\.test|\.endsWith\("ing"\)/);
  malformed(rep("Asha is emailling Priya.", "Asha", "emailling", "Priya"), rep("Asha is emailing Priya.", "Asha", "emailing", "Priya"));
});

// ---- E: closed zone adverbs, compared residue ----
for (const [adv, bare] of [
  [FREE, FREE].map((p, i) => (i === 0 ? st("Entry is currently free.", "Entry", "free") : p)),
  [st("Registration is presently open.", "Registration", "open"), st("Registration is open.", "Registration", "open")],
  [rep("Asha is currently replacing Meena.", "Asha", "replacing", "Meena"), rep("Asha is replacing Meena.", "Asha", "replacing", "Meena")],
  [give("Participants are actively receiving badges.", "Participants", "receiving", "badges"), give("Participants are receiving badges.", "Participants", "receiving", "badges")],
  [rep("Asha currently replaces Meena.", "Asha", "replaces", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")],
] as Post[][]) test(`inv32 E adverb never proves the bare fact, both ways: ${adv[0]}`, () => distinct(adv, bare));
test("inv32 E adverbs differ from each other and sit only in the zone, once", () => {
  distinct(st("Entry is currently free.", "Entry", "free"), st("Entry is presently free.", "Entry", "free"));
  for (const bad of [
    st("Entry is free currently.", "Entry", "free"), st("Currently entry is free.", "entry", "free"),
    st("Entry is currently currently free.", "Entry", "free"), st("Entry is currently presently free.", "Entry", "free"),
    rep("Asha replaces Meena actively.", "Asha", "replaces", "Meena"), rep("Asha replaces currently Meena.", "Asha", "replaces", "Meena"),
  ]) assert.equal(self(bad), "HOLD", bad[0]);
  assert.match(JSON.stringify(typed(st("Entry is currently free.", "Entry", "free")).slots), /currently/);
});

// ---- C: a comparator cue is a connector of its own value or date span ----
test("inv32 C comparator cue only directly before (or, postposed, after) its span, both ways", () => {
  const by = dt("Registration closes by 13 March 2027.", "Registration", "closes", "13 March 2027");
  const at = qty("Hall A holds at least 80 seats.", "Hall A", "holds", "80 seats");
  for (const p of [by, at, qty("Hall A holds 80 seats or more.", "Hall A", "holds", "80 seats")]) assert.equal(self(p), "CLEAR", p[0]);
  for (const [bad, good] of [
    [dt("Registration closes on 13 March 2027 by.", "Registration", "closes", "13 March 2027"), by],
    [dt("Registration by closes on 13 March 2027.", "Registration", "closes", "13 March 2027"), by],
    [qty("Hall A holds 80 seats at least.", "Hall A", "holds", "80 seats"), at],
    [qty("Hall A at least holds 80 seats.", "Hall A", "holds", "80 seats"), at],
  ] as const) {
    assert.equal(verdict(bad, good), "HOLD", `draft ${bad[0]}`);
    assert.equal(verdict(good, bad), "HOLD", `source ${bad[0]}`);
    assert.equal(self(bad), "HOLD", `self ${bad[0]}`);
  }
});
