// Fix round 34 invariants (REDTEAM-34). Each rule is tested as the draft and
// as the only source.
// A. Link lead-in article agreement. One closed table (LINK_HEAD_TABLE) gives
//    every material/link head its number and, when singular, its a/an form.
//    "the" takes either number; "a"/"an" needs singular material nouns and
//    the exact table form of the word right after it; the copula agrees with
//    the head's number. An unknown word after "a"/"an" or any mismatch HOLDs.
// B. A determiner before a declared proper entity (configured alias, not
//    declared common, with a declared form) HOLDs unless the admin declared
//    the determiner-led form itself. Subject, object, recipient and topic
//    items; determiner inside the span or directly before it.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";
import { LINK_HEAD_TABLE, MATERIAL_NOUNS } from "../src/pipeline.ts";
import { ROLE_DETERMINERS, POSSESSIVE_DETERMINERS } from "../src/tables.ts";

const E = "E_INV_34";
const COMMON = ["entry", "workshop", "guides", "badges", "students", "summit"];
const ALIASES: Record<string, string[]> = Object.fromEntries(COMMON.map((x) => [x, [x]]));
Object.assign(ALIASES, { asha: ["asha"], meena: ["meena"], priya: ["priya"], kiro: ["kiro"], bedrock: ["bedrock"],
  "hall a": ["hall-a"] });
const PROPER: Record<string, string> = { asha: "Asha", meena: "Meena", priya: "Priya", kiro: "Kiro", bedrock: "Bedrock",
  "hall a": "Hall A" };
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON,
  properForms: PROPER, entityNumber: { asha: "sg", meena: "sg", priya: "sg", kiro: "sg", bedrock: "sg", "hall-a": "sg" } };

type Post = [string, Frame, Roles];
const clause = (t: string, f: Frame, r: Roles): ExtractedClause => cl(t.replace(/[.!]$/, ""), f, r, null, "s1");
const one = (t: string, f: Frame, r: Roles): Extraction => ex(clause(t, f, r));
const src = (id: string, [t, f, r]: Post): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text: t, ex: one(t, f, r) });
const run = ([t, f, r]: Post, s: Post, policy = POLICY) =>
  runCase({ id: t, group: "clear", expect: "CLEAR", eventId: E, draftText: t, draftEx: one(t, f, r),
    sources: [src("s", s)], policy } as Case);
function verdict(d: Post, s: Post, v: "CLEAR" | "HOLD", policy = POLICY, reason?: RegExp) {
  const r = run(d, s, policy);
  assert.equal(r.verdict, v, `${d[0]} vs source ${s[0]} (${r.reason})`);
  if (reason) assert.match(String(r.reason), reason, `${d[0]} vs source ${s[0]}`);
}
// malformed m: HOLD against itself, as the draft against good g, and as the only source for g
function holdsBothWays(m: Post, g: Post, reason?: RegExp) {
  verdict(m, m, "HOLD", POLICY, reason);
  verdict(m, g, "HOLD", POLICY, reason);
  verdict(g, m, "HOLD");
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

// ---------------------------------------------------------------- A
const link = (lead: string): Post => [`${lead} on the event page.`, "F11", { subject: "the event", link: "event page" }];
const SG = Object.keys(LINK_HEAD_TABLE).filter((h) => LINK_HEAD_TABLE[h].num === "sg");
const PL = Object.keys(LINK_HEAD_TABLE).filter((h) => LINK_HEAD_TABLE[h].num === "pl");

test("inv34 A table: one closed table; every singular head has a/an, plurals have none; MATERIAL_NOUNS derives from it", () => {
  for (const h of SG) assert.ok(LINK_HEAD_TABLE[h].art === "a" || LINK_HEAD_TABLE[h].art === "an", h);
  for (const h of PL) assert.equal(LINK_HEAD_TABLE[h].art, undefined, h);
  assert.deepEqual([...MATERIAL_NOUNS].sort(), Object.keys(LINK_HEAD_TABLE).filter((h) => h !== "link" && h !== "links").sort());
  assert.equal(LINK_HEAD_TABLE.agenda.art, "an");
});

test("inv34 A controls: 'the' before any material head, singular or plural, CLEARs", () => {
  for (const m of [...MATERIAL_NOUNS]) {
    const p = link(`The ${m} link is`);
    verdict(p, p, "CLEAR");
  }
  verdict(link("The link is"), link("The link is"), "CLEAR");
  verdict(link("The links are"), link("The links are"), "CLEAR");
});

// The implied-subject F11 fragment grammar admits only "the"/"a" and the heads
// link(s), slide(s), recording(s) (pre-existing). Inside it, the table's own
// "a" form CLEARs.
test("inv34 A controls: the table's own a-form before a singular head CLEARs", () => {
  for (const lead of ["A slide link is", "A recording link is", "A link is", "A slide is", "A recording is"]) {
    assert.equal(LINK_HEAD_TABLE[lead.split(" ")[1]].art, "a");
    verdict(link(lead), link(lead), "CLEAR");
  }
});

test("inv34 A: the wrong a/an before a singular head HOLDs both ways", () => {
  for (const m of SG.filter((h) => h !== "link")) {
    const wrong = LINK_HEAD_TABLE[m].art === "a" ? "An" : "A";
    holdsBothWays(link(`${wrong} ${m} link is`), link(`The ${m} link is`));
  }
  holdsBothWays(link("An link is"), link("The link is"));
});

test("inv34 A: a/an before a plural material noun or plural head HOLDs both ways", () => {
  for (const m of PL.filter((h) => h !== "links")) {
    for (const art of ["A", "An"]) holdsBothWays(link(`${art} ${m} link is`), link(`The ${m} link is`));
  }
  for (const art of ["A", "An"]) holdsBothWays(link(`${art} links are`), link("The links are"));
});

test("inv34 A: a word outside the table right after a/an HOLDs (no pronunciation guess)", () => {
  holdsBothWays(link("A livestream link is"), link("The livestream link is"));
  holdsBothWays(link("An livestream link is"), link("The livestream link is"));
  verdict(link("The livestream link is"), link("The livestream link is"), "CLEAR");
});

test("inv34 A: the copula agrees with the head number from the table", () => {
  holdsBothWays(link("The slides link are"), link("The slides link is"));
  holdsBothWays(link("The links is"), link("The links are"));
  holdsBothWays(link("The agenda are"), link("The agenda is"));
  verdict(link("The slides are"), link("The slides are"), "CLEAR");
  verdict(link("The recordings are"), link("The recordings are"), "CLEAR");
});

// ---------------------------------------------------------------- B
// every determiner word the fix types, the role-determiner list included
const DETS = [...new Set([...ROLE_DETERMINERS, ...POSSESSIVE_DETERMINERS,
  "each", "every", "all", "some", "most", "no", "any", "both", "that", "these", "those"])];

const subj = (d: string, inSpan: boolean): Post => [`${cap(d)} Asha replaces Meena.`, "F6",
  { subject: inSpan ? `${cap(d)} Asha` : "Asha", relationVerb: "replaces", object: "Meena" }];
const BARE_S: Post = ["Asha replaces Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" }];
const obj = (d: string, inSpan: boolean): Post => [`Asha replaces ${d} Meena.`, "F6",
  { subject: "Asha", relationVerb: "replaces", object: inSpan ? `${d} Meena` : "Meena" }];
const rec = (d: string, inSpan: boolean): Post => [`Asha gives badges to ${d} Priya.`, "F8",
  { subject: "Asha", relationVerb: "gives", object: "badges", recipient: inSpan ? `${d} Priya` : "Priya" }];
const BARE_R: Post = ["Asha gives badges to Priya.", "F8", { subject: "Asha", relationVerb: "gives", object: "badges", recipient: "Priya" }];
const top = (d: string, inSpan: boolean): Post => [`The summit covers ${d} Kiro and Bedrock.`, "F10",
  { subject: "The summit", relationVerb: "covers", topics: [inSpan ? `${d} Kiro` : "Kiro", "Bedrock"] }];
const BARE_T: Post = ["The summit covers Kiro and Bedrock.", "F10", { subject: "The summit", relationVerb: "covers", topics: ["Kiro", "Bedrock"] }];

test("inv34 B controls: the bare declared proper forms CLEAR in every role", () => {
  for (const p of [BARE_S, BARE_R, BARE_T]) verdict(p, p, "CLEAR");
  const hall: Post = ["Hall A holds 80 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }];
  verdict(hall, hall, "CLEAR");
});

for (const d of DETS) {
  test(`inv34 B subject: '${d}' before a declared proper subject HOLDs (draft, source, self; in and before the span)`, () => {
    for (const inSpan of [false, true]) holdsBothWays(subj(d, inSpan), BARE_S);
  });
  test(`inv34 B object: '${d}' before a declared proper object HOLDs both ways`, () => {
    for (const inSpan of [false, true]) holdsBothWays(obj(d, inSpan), BARE_S);
  });
  test(`inv34 B recipient: '${d}' before a declared proper recipient HOLDs both ways`, () => {
    for (const inSpan of [false, true]) holdsBothWays(rec(d, inSpan), BARE_R);
  });
  test(`inv34 B topic: '${d}' before a declared proper topic item HOLDs both ways`, () => {
    for (const inSpan of [false, true]) holdsBothWays(top(d, inSpan), BARE_T);
  });
}

test("inv34 B reason: a plain article before a proper name names the determiner", () => {
  for (const d of ROLE_DETERMINERS) {
    verdict(subj(d, false), BARE_S, "HOLD", POLICY, new RegExp(`^determiner before proper name: ${d}$`));
    verdict(obj(d, true), BARE_S, "HOLD", POLICY, new RegExp(`^determiner before proper name: ${d}$`));
  }
});

// control for every role determiner: a proper form the admin declared WITH
// that determiner CLEARs, in subject and object roles, in and before the span
test("inv34 B controls: a declared determiner-led proper form CLEARs for every role determiner", () => {
  for (const d of ROLE_DETERMINERS) {
    const key = `${d} north desk`;
    const policy: Policy = { ...POLICY, aliases: { ...ALIASES, [key]: ["north-desk"] },
      properForms: { ...PROPER, [key]: `${cap(d)} North Desk` } };
    for (const inSpan of [false, true]) {
      const s: Post = [`${cap(d)} North Desk replaces Meena.`, "F6",
        { subject: inSpan ? `${cap(d)} North Desk` : "North Desk", relationVerb: "replaces", object: "Meena" }];
      verdict(s, s, "CLEAR", policy);
      const o: Post = [`Asha replaces ${cap(d)} North Desk.`, "F6",
        { subject: "Asha", relationVerb: "replaces", object: inSpan ? `${cap(d)} North Desk` : "North Desk" }];
      verdict(o, o, "CLEAR", policy);
    }
    // a different determiner than the declared one still HOLDs
    const other = d === "the" ? "our" : "the";
    const wrong: Post = [`${cap(other)} North Desk replaces Meena.`, "F6", { subject: "North Desk", relationVerb: "replaces", object: "Meena" }];
    const right: Post = [`${cap(d)} North Desk replaces Meena.`, "F6", { subject: "North Desk", relationVerb: "replaces", object: "Meena" }];
    verdict(wrong, right, "HOLD", policy);
    verdict(right, wrong, "HOLD", policy);
    // the mirror: the declared determiner left out HOLDs both ways
    const bare: Post = ["North Desk replaces Meena.", "F6", { subject: "North Desk", relationVerb: "replaces", object: "Meena" }];
    verdict(bare, bare, "HOLD", policy, /^determiner missing before proper name$/);
    verdict(bare, right, "HOLD", policy);
    verdict(right, bare, "HOLD", policy);
  }
});

// control for every role determiner: generic/common nouns keep their path
test("inv34 B controls: role determiners before common nouns are unchanged", () => {
  for (const d of ROLE_DETERMINERS) {
    const o: Post = [`Asha gives ${d} badges to Priya.`, "F8", { subject: "Asha", relationVerb: "gives", object: `${d} badges`, recipient: "Priya" }];
    verdict(o, o, "CLEAR");
    verdict(o, BARE_R, "HOLD");
  }
  const w: Post = ["The workshop starts at 9:30.", "F4", { subject: "The workshop", relationVerb: "starts", date: "9:30" }];
  verdict(w, w, "CLEAR");
  const e: Post = ["Entry is free for the students.", "F9", { subject: "Entry", status: "free", context: ["for the students"] }];
  verdict(e, e, "CLEAR");
});

// ---------------------------------------------------------------- guards
const PIPE = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
test("inv34 guard: properDeterminer runs once in typeClause, before coverage and identity", () => {
  const calls = [...PIPE.matchAll(/properDeterminer\(text, sc\.list, toks, policy\)/g)];
  assert.equal(calls.length, 1);
  const at = PIPE.indexOf("const pd = properDeterminer(");
  assert.ok(at > 0 && at < PIPE.indexOf("const covered: Array<[number, number]> = sc.list.map"));
  assert.ok(at < PIPE.indexOf("const objId = objNoun ? entityIdentity("));
  assert.match(PIPE, /if \(pd\) return \{ \.\.\.base, subjectKey, kind: "hold", reason: pd \};/);
});
test("inv34 guard: the link lead-in reads number and article only from LINK_HEAD_TABLE", () => {
  const lm = PIPE.slice(PIPE.indexOf("function linkMaterial("), PIPE.indexOf("export function typeClause("));
  assert.ok(!/\/s\$\//.test(lm), "no spelling-based plural guess in linkMaterial");
  assert.match(lm, /LINK_HEAD_TABLE\[next\.low\]\.art === art/);
  assert.match(lm, /headInfo\.num === "pl" \? "are" : "is"/);
});
