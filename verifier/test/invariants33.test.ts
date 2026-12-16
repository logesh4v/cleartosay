// Fix round 33 invariants (REDTEAM-33). Each rule is tested as the draft and
// as the source.
// A. Every token of a typed clause, first to last, is owned by a role, a
//    licensed connector in its exact position, or a validated zone (report
//    prefix, condition, invitation opener, link lead-in, verb-group chain,
//    adverb zone). No uncovered function word is discarded anywhere: before
//    the first role, between roles, or after the last one.
// B. FRAME_CONNECTORS is two-way. A row names where its connector is allowed
//    and whether that position requires it. A required connector that is
//    missing HOLDs. A required connector is fixed by frame and role order, so
//    it is not compared (the active/passive paraphrase still matches); every
//    optional connector is a compared slot.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";
import { typeClause } from "../src/pipeline.ts";
import { FUNCTION_WORDS } from "../src/tables.ts";

const E = "E_INV_33";
const ALIASES: Record<string, string[]> = {
  entry: ["entry"], registration: ["registration"], participants: ["participants"], badges: ["badges"],
  workshop: ["workshop"], guides: ["guides"], questions: ["questions"], students: ["students"], moderators: ["moderators"],
  "hall a": ["hall-a"], asha: ["asha"], meena: ["meena"], priya: ["priya"],
};
const PROPER: Record<string, string> = { "hall a": "Hall A", asha: "Asha", meena: "Meena", priya: "Priya" };
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES,
  caseInsensitive: ["entry", "registration", "participants", "badges", "workshop", "guides", "questions", "students", "moderators"],
  properForms: PROPER, entityNumber: { asha: "sg", meena: "sg", priya: "sg", "hall-a": "sg" } };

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
const malformed = (bad: Post, good: Post) => {
  assert.equal(verdict(bad, good), "HOLD", `draft ${bad[0]}`);
  assert.equal(verdict(good, bad), "HOLD", `source ${bad[0]}`);
  assert.equal(self(bad), "HOLD", `self ${bad[0]}`);
  assert.equal(self(good), "CLEAR", `control ${good[0]}`);
};
const distinctBothWays = (a: Post, b: Post) => {
  assert.equal(verdict(a, b), "HOLD", `draft ${a[0]} vs source ${b[0]}`);
  assert.equal(verdict(b, a), "HOLD", `draft ${b[0]} vs source ${a[0]}`);
};
const st = (t: string, s: string, v: string, ctx?: string[]): Post => [t, "F9", { subject: s, status: v, ...(ctx ? { context: ctx } : {}) }];
const rep = (t: string, s: string, v: string, o: string): Post => [t, "F6", { subject: s, relationVerb: v, object: o }];
const qty = (t: string, s: string, v: string, n: string): Post => [t, "F1", { subject: s, relationVerb: v, value: n }];
const give = (t: string, s: string, v: string, o: string, r = s): Post => [t, "F8", { subject: s, relationVerb: v, recipient: r, object: o }];
const route = (t: string, s: string, v: string, r: string): Post => [t, "F8", { subject: s, relationVerb: v, recipient: r }];
const pas = (t: string, agent: string, v: string, o: string): Post => [t, "F7", { subject: agent, relationVerb: v, object: o }];
const dt = (t: string, s: string, v: string, d: string): Post => [t, "F4", { subject: s, relationVerb: v, date: d }];
const link = (t: string, l: string): Post => [t, "F11", { link: l }];

// ---- A: no function word is discarded anywhere in the clause ----
// Each base is tested with the word as the first token (before the first
// role span), between two roles, and after the last role.
const A_BASES: Array<{ good: Post; pre: (w: string) => Post; mid: (w: string) => Post; tail: (w: string) => Post }> = [
  { good: rep("Asha replaces Meena.", "Asha", "replaces", "Meena"),
    pre: (w) => rep(`${cap(w)} Asha replaces Meena.`, "Asha", "replaces", "Meena"),
    mid: (w) => rep(`Asha replaces ${w} Meena.`, "Asha", "replaces", "Meena"),
    tail: (w) => rep(`Asha replaces Meena ${w}.`, "Asha", "replaces", "Meena") },
  { good: qty("Hall A holds 80 seats.", "Hall A", "holds", "80 seats"),
    pre: (w) => qty(`${cap(w)} Hall A holds 80 seats.`, "Hall A", "holds", "80 seats"),
    mid: (w) => qty(`Hall A holds ${w} 80 seats.`, "Hall A", "holds", "80 seats"),
    tail: (w) => qty(`Hall A holds 80 seats ${w}.`, "Hall A", "holds", "80 seats") },
  { good: st("Entry is free.", "Entry", "free"),
    pre: (w) => st(`${cap(w)} Entry is free.`, "Entry", "free"),
    mid: (w) => st(`Entry is ${w} free.`, "Entry", "free"),
    tail: (w) => st(`Entry is free ${w}.`, "Entry", "free") },
  { good: give("Participants receive badges.", "Participants", "receive", "badges"),
    pre: (w) => give(`${cap(w)} Participants receive badges.`, "Participants", "receive", "badges"),
    mid: (w) => give(`Participants receive ${w} badges.`, "Participants", "receive", "badges"),
    tail: (w) => give(`Participants receive badges ${w}.`, "Participants", "receive", "badges") },
];
const cap = (w: string) => w[0].toUpperCase() + w.slice(1);
// a determiner directly before a role span is owned by that role (typed into
// the compared quant slot), so there it must only stay distinct both ways
const ROLE_DETS = new Set(["a", "an", "the", "our", "this", "your", "their", "its"]);
for (const w of [...FUNCTION_WORDS].sort()) {
  test(`inv33 A function word "${w}" before, between or after the roles is never discarded (both ways)`, () => {
    for (const b of A_BASES) {
      for (const [pos, bad] of [["pre", b.pre(w)], ["mid", b.mid(w)], ["tail", b.tail(w)]] as const) {
        const t = typed(bad);
        if (t.kind !== "fact") { malformed(bad, b.good); continue; }
        // The word typed. It may only be owned by a typed slot, never
        // discarded:
        // - a plain article directly before the SUBJECT is that role's
        //   determiner (nounRole). REDTEAM4 types it and, for subjects only,
        //   does not compare a/an/the/this/our (a known, pre-existing fold,
        //   VERIFIER-REPORT-34 risks). Every other word must make the clause
        //   differ from the bare one in both directions.
        if (pos === "pre" && ROLE_DETS.has(w)) continue;
        assert.ok(pos !== "tail", `tail word typed: ${bad[0]}`);
        distinctBothWays(bad, b.good);
      }
    }
  });
}
// the exact REDTEAM-33 prefix class, as one invariant over every prefix word
for (const w of ["by", "for", "in", "to", "at", "on", "with", "of", "as", "and", "or", "but", "is", "are", "be", "that", "it", "we", "us", "there", "here"]) {
  test(`inv33 A sentence-initial "${w}" before a link lead-in HOLDs both ways`, () => {
    malformed(link(`${cap(w)} the slides link is on the event page.`, "event page"), link("The slides link is on the event page.", "event page"));
  });
}
test("inv33 A link lead-in: the closed grammar owns exactly its own tokens", () => {
  for (const p of [link("The slides link is on the event page.", "event page"), link("The slides are on the event page.", "event page"),
    link("The form link is in the newsletter.", "newsletter"), link("The livestream link is https://example.org/live.", "https://example.org/live"),
    link("The guide link is the Event Page.", "Event Page")]) assert.equal(self(p), "CLEAR", p[0]);
  const good = link("The slides link is on the event page.", "event page");
  for (const bad of [
    link("The slides link are on the event page.", "event page"), // copula must agree with the head noun
    link("The slides is on the event page.", "event page"),
    link("The slides link is at the event page.", "event page"), // only on/in
    link("The slides link is on on the event page.", "event page"),
    link("The slides link is is on the event page.", "event page"),
    link("The the slides link is on the event page.", "event page"),
    link("The slides link with is on the event page.", "event page"),
    link("The slides link is on the the event page.", "event page"),
  ]) malformed(bad, good);
});
test("inv33 A guard: no uncovered function word is skipped and the link lead-in is one closed grammar", () => {
  const code = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
  const body = (name: string) => { const i = code.indexOf(`function ${name}(`); assert.ok(i >= 0, name); return code.slice(i, code.indexOf("\n}\n", i)); };
  const tc = body("typeClause");
  // the only leftoverCheck call passes preRoleEnd 0: the leftover line then
  // fires for every uncovered function word, so the skip after it never
  // discards one
  const calls = tc.match(/leftoverCheck\([^;]*\);/g) ?? [];
  assert.equal(calls.length, 1);
  assert.match(calls[0], /, policy, 0\);$/);
  assert.equal((code.match(/leftoverCheck\(/g) ?? []).length, 2, "definition + one call");
  const lo = body("leftoverCheck").split("for (const tk of toks)")[1] ?? "";
  const lines = lo.split("\n").map((l) => l.trim()).filter((l) => !l.startsWith("//"));
  const skip = lines.indexOf("if (FUNCTION_WORDS.has(t)) continue;");
  assert.equal(lines[skip - 1], "if (FUNCTION_WORDS.has(t) && tk.end > preRoleEnd) leftovers.push(t);");
  // no other early exit in the token loop sits between a function word and the leftover line
  const before = lines.slice(0, skip - 1).filter((l) => /\bcontinue\b/.test(l));
  assert.deepEqual(before.sort(), [
    "if (EVENT_VOCAB.has(t)) { runHasVocab = true; continue; }",
    "if (QUANT_WORDS.has(t)) { leftovers.push(t); continue; }",
    "if (ranges.some(([s, e]) => tk.start >= s && tk.end <= e)) { flush(); continue; }",
  ].sort());
  // the link lead-in is covered only through linkMaterial's ranges
  const lm = body("linkMaterial");
  assert.match(lm, /if \(i === pre\.length\) ranges\.push\(\.\.\.lead\);/);
  assert.equal((tc.match(/linkMaterial\(/g) ?? []).length, 1);
});
test("inv33 A guard: FUNCTION_WORDS and EVENT_VOCAB share no word", async () => {
  const t = await import("../src/tables.ts");
  for (const w of t.FUNCTION_WORDS) assert.ok(!t.EVENT_VOCAB.has(w), w);
});

// ---- B: required connectors ----
for (const [bad, good] of [
  [give("Asha gives guides Priya.", "Asha", "gives", "guides", "Priya"), give("Asha gives guides to Priya.", "Asha", "gives", "guides", "Priya")],
  [give("Asha gave guides Priya.", "Asha", "gave", "guides", "Priya"), give("Asha gave guides to Priya.", "Asha", "gave", "guides", "Priya")],
  [route("Questions go Priya.", "Questions", "go", "Priya"), route("Questions go to Priya.", "Questions", "go", "Priya")],
  [pas("Meena is replaced Asha.", "Asha", "replaced", "Meena"), pas("Meena is replaced by Asha.", "Asha", "replaced", "Meena")],
  [pas("Meena was replaced Asha.", "Asha", "replaced", "Meena"), pas("Meena was replaced by Asha.", "Asha", "replaced", "Meena")],
  [pas("Meena has been replaced Asha.", "Asha", "replaced", "Meena"), pas("Meena has been replaced by Asha.", "Asha", "replaced", "Meena")],
  [st("Entry is free students.", "Entry", "free", ["students"]), st("Entry is free for students.", "Entry", "free", ["students"])],
  [st("Entry is free moderators.", "Entry", "free", ["moderators"]), st("Entry is free for moderators.", "Entry", "free", ["moderators"])],
] as const) {
  test(`inv33 B missing required connector HOLDs both ways: ${bad[0]}`, () => {
    malformed(bad, good);
    assert.match(typed(bad).reason ?? "", /^missing connector: (to|by|for)$/);
  });
}
for (const [bad, good] of [
  // a connector outside the one position its row allows is not licensed
  [give("Asha gives to Priya guides.", "Asha", "gives", "guides", "Priya"), give("Asha gives guides to Priya.", "Asha", "gives", "guides", "Priya")],
  [route("Questions go to to Priya.", "Questions", "go to", "Priya"), route("Questions go to Priya.", "Questions", "go to", "Priya")],
  [st("Entry is free for in Hall A.", "Entry", "free", ["in Hall A"]), st("Entry is free in Hall A.", "Entry", "free", ["in Hall A"])],
  [st("Entry is free to students.", "Entry", "free", ["students"]), st("Entry is free for students.", "Entry", "free", ["students"])],
  [st("Entry is free by students.", "Entry", "free", ["students"]), st("Entry is free for students.", "Entry", "free", ["students"])],
  [pas("Meena is replaced to Asha.", "Asha", "replaced", "Meena"), pas("Meena is replaced by Asha.", "Asha", "replaced", "Meena")],
  [pas("Meena is replaced for Asha.", "Asha", "replaced", "Meena"), pas("Meena is replaced by Asha.", "Asha", "replaced", "Meena")],
] as const) {
  test(`inv33 B connector outside its allowed position HOLDs both ways: ${bad[0]}`, () => malformed(bad, good));
}
test("inv33 B controls: carried and required connectors CLEAR, paraphrases still match", () => {
  for (const p of [
    give("Asha gives guides to Priya.", "Asha", "gives", "guides", "Priya"),
    route("Questions go to Priya.", "Questions", "go to", "Priya"),
    route("Questions go to Priya.", "Questions", "go", "Priya"),
    pas("Meena is replaced by Asha.", "Asha", "replaced", "Meena"),
    st("Entry is free for students.", "Entry", "free", ["students"]),
    st("Entry is free in Hall A.", "Entry", "free", ["in Hall A"]),
    st("Entry is free for students.", "Entry", "free", ["for students"]),
  ]) assert.equal(self(p), "CLEAR", p[0]);
  // a required connector is not a compared slot: voice paraphrase holds
  assert.equal(verdict(pas("Meena is replaced by Asha.", "Asha", "replaced", "Meena"), rep("Asha replaces Meena.", "Asha", "replaces", "Meena")), "CLEAR");
  assert.equal(verdict(rep("Asha replaces Meena.", "Asha", "replaces", "Meena"), pas("Meena is replaced by Asha.", "Asha", "replaced", "Meena")), "CLEAR");
  // a context inside a validated condition is owned by the condition
  assert.equal(self(st("Entry becomes free when the student card is shown.", "Entry", "free", ["student card"])), "CLEAR");
});
test("inv33 B optional connectors are compared both ways", () => {
  const at = dt("The workshop starts at 9:30.", "The workshop", "starts", "9:30");
  const on = dt("The workshop starts on 9:30.", "The workshop", "starts", "9:30");
  assert.deepEqual(typed(at).slots?.connectors, ["date:at"]);
  assert.equal(self(at), "CLEAR");
  if (typed(on).kind === "fact") distinctBothWays(at, on);
  const bare = dt("The workshop starts 9:30.", "The workshop", "starts", "9:30");
  if (typed(bare).kind === "fact") distinctBothWays(at, bare);
  // required connectors never enter the slot
  assert.equal(typed(pas("Meena is replaced by Asha.", "Asha", "replaced", "Meena")).slots?.connectors, undefined);
  assert.equal(typed(give("Asha gives guides to Priya.", "Asha", "gives", "guides", "Priya")).slots?.connectors, undefined);
});
test("inv33 B guard: the two-way table and its one contract", () => {
  const code = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
  const body = (name: string) => { const i = code.indexOf(`function ${name}(`); assert.ok(i >= 0, name); return code.slice(i, code.indexOf("\n}\n", i)); };
  const tc = body("typeClause");
  assert.equal((tc.match(/connectorContract\(/g) ?? []).length, 1);
  assert.match(tc, /if \(!cc\.ok\) return \{ \.\.\.base, subjectKey, kind: "hold", reason: cc\.reason \};/);
  // the contract runs after the connectors are covered and before leftovers
  assert.ok(tc.indexOf("connectorContract(") > tc.indexOf("frameConnectors("));
  assert.ok(tc.indexOf("connectorContract(") < tc.indexOf("leftoverCheck("));
  // licence and requirement share one position test
  assert.match(body("frameConnectors"), /connectorPosition\(fc, text, list, next\)/);
  assert.match(body("connectorContract"), /connectorPosition\(fc, text, list, n\)/);
  const table = code.slice(code.indexOf("const FRAME_CONNECTORS"), code.indexOf("];", code.indexOf("const FRAME_CONNECTORS")));
  for (const re of [/words: \["to"\], before: "recipient", rel: \["GIVES"\], at: "postObject", required: true/,
    /words: \["to"\], before: "recipient", rel: \["ROUTES_TO"\], at: "postVerb", required: true/,
    /words: \["by"\], before: "subject", frame: \["F7"\], at: "postVerb", required: true/,
    /words: \["for"\], before: "context", at: "postPredicate", required: true/]) assert.match(table, re);
  const verify = readFileSync(new URL("../src/verify.ts", import.meta.url), "utf8");
  assert.match(verify, /diffs\.push\("connector"\)/);
});
