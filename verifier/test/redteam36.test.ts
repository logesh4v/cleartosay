// Independent hostile round 36. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_36";
const COMMON = ["entry", "registration", "questions", "guides", "workshop", "session", "summit", "students", "tickets", "organiser", "tea"];
const BASE_ALIASES: Record<string, string[]> = Object.fromEntries(COMMON.map((x) => [x, [x]]));
Object.assign(BASE_ALIASES, {
  "north desk": ["north-bare"],
  "the north desk": ["north-the"],
  "our north desk": ["north-our"],
  "this north desk": ["north-this"],
  "a north desk": ["north-a"],
  "hall c": ["hall-c"],
  asha: ["asha"], priya: ["priya"], kiro: ["kiro"], bedrock: ["bedrock"],
});
const NUMBERS: Record<string, "sg" | "pl"> = {
  "north-bare": "sg", "north-the": "sg", "north-our": "sg", "north-this": "sg", "north-a": "sg",
  "hall-c": "sg", asha: "sg", priya: "sg", kiro: "sg", bedrock: "sg",
};
const PROPER: Record<string, string> = {
  "north desk": "North Desk",
  "the north desk": "The North Desk",
  "our north desk": "Our North Desk",
  "this north desk": "This North Desk",
  "a north desk": "A North Desk",
  asha: "Asha", priya: "Priya", kiro: "Kiro", bedrock: "Bedrock",
};
const REGIME_POLICY: Policy = {
  ...defaultPolicy({ aliases: BASE_ALIASES }), aliases: BASE_ALIASES,
  caseInsensitive: COMMON, properForms: PROPER, entityNumber: NUMBERS,
};
// No properForms property: this is the round-35 regime-gate branch.
const NOREGIME_POLICY: Policy = {
  ...defaultPolicy({ aliases: BASE_ALIASES }), aliases: BASE_ALIASES,
  caseInsensitive: COMMON, entityNumber: NUMBERS,
};
// Hall C has no properForms row, while the policy has a proper-form regime.
const MISSING_ROW_POLICY: Policy = { ...REGIME_POLICY };

type Post = [string, Frame, Roles];
type Scenario = { c: Case; why: string; determinerControl?: boolean; regime?: "with" | "without" };
const post = (t: string, f: Frame, r: Roles): Post => [t, f, r];
function clause(t: string, f: Frame, r: Roles, c: ExtractedClause["connector"] = null, s = "s1") {
  return cl(t.replace(/[.!]$/, ""), f, r, c, s);
}
function one([t, f, r]: Post): Extraction { return ex(clause(t, f, r)); }
function src(id: string, p: Post): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-12-01T00:00:00Z", text: p[0], ex: one(p) };
}
function make(id: string, expect: "HOLD" | "CLEAR", d: Post, s: Post, policy: Policy, why: string): Scenario {
  return { why, c: { id, group: expect === "HOLD" ? "adversarial" : "clear", expect, eventId: E,
    draftText: d[0], draftEx: one(d), sources: [src(`s-${id}`, s)], policy } };
}
function attack(id: string, d: Post, s: Post, why: string, policy = REGIME_POLICY): Scenario {
  return make(id, "HOLD", d, s, policy, why);
}
function correct(id: string, p: Post, why: string, policy = REGIME_POLICY, determinerControl = false,
  regime: "with" | "without" = "with"): Scenario {
  return { ...make(id, "CLEAR", p, p, policy, why), determinerControl, regime };
}
const rep = (s: string, v: string, o: string): Roles => ({ subject: s, relationVerb: v, object: o });
const route = (s: string, v: string, r: string): Roles => ({ subject: s, relationVerb: v, recipient: r });
const topic = (s: string, v: string, ...topics: string[]): Roles => ({ subject: s, relationVerb: v, topics });
const status = (s: string, v: string, context?: string[]): Roles => ({ subject: s, status: v, ...(context ? { context } : {}) });
const date = (s: string, v: string, d: string): Roles => ({ subject: s, relationVerb: v, date: d });

function rolePosts(det: string, fullSpan: boolean): Post[] {
  const full = `${det} North Desk`;
  const role = fullSpan ? full : "North Desk";
  return [
    post(`${full} supports Kiro.`, "F6", rep(role, "supports", "Kiro")),
    post(`Asha supports ${full}.`, "F6", rep("Asha", "supports", role)),
    post(`Questions go to ${full}.`, "F8", route("Questions", "go", role)),
    post(`The summit covers ${full}.`, "F10", topic("The summit", "covers", role)),
  ];
}
function hallPosts(det: string | null): Post[] {
  const full = det ? `${det} Hall C` : "Hall C";
  return [
    post(`${full} supports Kiro.`, "F6", rep(full, "supports", "Kiro")),
    post(`Asha supports ${full}.`, "F6", rep("Asha", "supports", full)),
    post(`Questions go to ${full}.`, "F8", route("Questions", "go", full)),
    post(`The summit covers ${full}.`, "F10", topic("The summit", "covers", full)),
  ];
}

const A: Scenario[] = [];
function pairs(section: "A" | "B", start: number, left: Post[], right: Post[], why: string, policy: Policy) {
  for (let i = 0; i < left.length; i++) {
    const n = String(start + i).padStart(2, "0");
    A.push(attack(`RT36-${section}${n}a`, left[i], right[i], `${why} Draft-to-source direction.`, policy));
    A.push(attack(`RT36-${section}${n}b`, right[i], left[i], `${why} Source-to-draft direction.`, policy));
  }
}

// A01-A24: one third of the attacks directly target both round-35 changes.
// Complete role spans check full determiner-led alias identity under the form
// regime and its no-regime gate; the final group checks a missing form row.
pairs("A", 1, rolePosts("The", true), rolePosts("Our", true),
  "Complete declared determiner-led aliases select different configured entities in a properForms regime.", REGIME_POLICY);
pairs("A", 5, rolePosts("The", true), rolePosts("Our", true),
  "Complete determiner-led aliases remain different configured entities when no properForms regime exists.", NOREGIME_POLICY);
pairs("A", 9, hallPosts("The"), hallPosts(null),
  "A determiner form missing from a form-regime policy cannot equal the bare configured proper name.", MISSING_ROW_POLICY);

// B01-B40: fresh ground not exercised by REDTEAM-1..35. The sentence contains
// a configured determiner-led alias, but the proposed entity role starts at the
// noun and leaves the adjacent determiner to nounRole. The prior round tested
// complete spans only. Every pair uses determiner tags that normalize to DEF,
// so the quantifier slot cannot hide an identity failure.
pairs("B", 1, rolePosts("The", false), rolePosts("Our", false),
  "With properForms, an adjacent determiner excluded from the role span still selects the complete configured alias.", REGIME_POLICY);
pairs("B", 5, rolePosts("The", false), rolePosts("Our", false),
  "Without properForms, an adjacent determiner excluded from the span must not collapse two complete configured aliases.", NOREGIME_POLICY);
pairs("B", 9, rolePosts("This", false), rolePosts("Our", false),
  "Two other DEF determiners outside role spans still select different configured aliases in a form regime.", REGIME_POLICY);
pairs("B", 13, rolePosts("This", false), rolePosts("Our", false),
  "The no-regime grammar path must retain configured alias identity for adjacent this/our determiners.", NOREGIME_POLICY);
pairs("B", 17, rolePosts("The", false), [
  post("North Desk supports Kiro.", "F6", rep("North Desk", "supports", "Kiro")),
  post("Asha supports North Desk.", "F6", rep("Asha", "supports", "North Desk")),
  post("Questions go to North Desk.", "F8", route("Questions", "go", "North Desk")),
  post("The summit covers North Desk.", "F10", topic("The summit", "covers", "North Desk")),
], "A full determiner-led alias and the separately configured bare alias are different entities even when the determiner is outside the role span.", REGIME_POLICY);

const C: Scenario[] = [];
function add(id: string, p: Post, why: string, policy = REGIME_POLICY, det = false,
  regime: "with" | "without" = "with") { C.push(correct(id, p, why, policy, det, regime)); }

// R01-R16: required determiner-before-configured-name controls, split evenly
// between policies with and without properForms. Both full and noun-only spans
// are represented; each exact-source post must remain usable.
for (const [i, p] of [...rolePosts("The", true), ...rolePosts("Our", false)].entries()) {
  add(`RT36-R${String(i + 1).padStart(2, "0")}`, p,
    "An exact configured determiner-led name remains valid under a properForms regime.", REGIME_POLICY, true, "with");
}
for (const [i, p] of [...rolePosts("This", true), ...rolePosts("Our", false)].entries()) {
  add(`RT36-R${String(i + 9).padStart(2, "0")}`, p,
    "An exact configured determiner-led name remains valid with no properForms regime.", NOREGIME_POLICY, true, "without");
}

add("RT36-R17", post("Asha supports Kiro.", "F6", rep("Asha", "supports", "Kiro")), "A plain proper-name relation remains supported.");
add("RT36-R18", post("Asha supports the workshop.", "F6", rep("Asha", "supports", "the workshop")), "A normal common object with an article remains supported.");
add("RT36-R19", post("The workshop includes tea.", "F6", rep("The workshop", "includes", "tea")), "A normal generic event subject remains supported.");
add("RT36-R20", post("Questions go to Priya.", "F8", route("Questions", "go", "Priya")), "A normal recipient remains supported.");
add("RT36-R21", post("The summit covers Kiro and Bedrock.", "F10", topic("The summit", "covers", "Kiro", "Bedrock")), "A normal topic list remains supported.");
add("RT36-R22", post("Entry is free for students.", "F9", status("Entry", "free", ["students"])), "A normal contextual status remains supported.");
add("RT36-R23", post("Registration is open.", "F9", status("Registration", "open")), "A normal status remains supported.");
add("RT36-R24", post("The workshop starts on 13 March 2027.", "F4", date("The workshop", "starts", "13 March 2027")), "A scheduled date remains supported.");
add("RT36-R25", post("The workshop begins at 9:30.", "F4", date("The workshop", "begins", "9:30")), "A scheduled time remains supported.");
add("RT36-R26", post("The session ends at 17:30.", "F4", date("The session", "ends", "17:30")), "A scheduled end remains supported.");
add("RT36-R27", post("Hall C supports Kiro.", "F6", rep("Hall C", "supports", "Kiro")), "A bare configured proper name with no form row remains supported.", MISSING_ROW_POLICY);
add("RT36-R28", post("Asha supports Hall C.", "F6", rep("Asha", "supports", "Hall C")), "A bare configured proper object with no form row remains supported.", MISSING_ROW_POLICY);
add("RT36-R29", post("Questions go to Hall C.", "F8", route("Questions", "go", "Hall C")), "A bare configured recipient with no form row remains supported.", MISSING_ROW_POLICY);
add("RT36-R30", post("The summit covers Hall C.", "F10", topic("The summit", "covers", "Hall C")), "A bare configured topic with no form row remains supported.", MISSING_ROW_POLICY);
add("RT36-R31", post("Asha may replace Priya.", "F6", rep("Asha", "replace", "Priya")), "The settled exact hedge remains supported.");
add("RT36-R32", post("Asha replaced Priya.", "F6", rep("Asha", "replaced", "Priya")), "A normal past relation remains supported.");
add("RT36-R33", post("Asha will replace Priya.", "F6", rep("Asha", "replace", "Priya")), "A normal future relation remains supported.");
add("RT36-R34", post("The workshop requires tickets.", "F6", rep("The workshop", "requires", "tickets")), "A normal requirement remains supported.");
add("RT36-R35", post("Entry costs EUR 20.", "F1", { subject: "Entry", relationVerb: "costs", value: "EUR 20" }), "A normal price remains supported.");
add("RT36-R36", post("Hall C holds 80 seats.", "F1", { subject: "Hall C", relationVerb: "holds", value: "80 seats" }), "A normal capacity remains supported.", MISSING_ROW_POLICY);
add("RT36-R37", post("The session lasts 60 minutes.", "F1", { subject: "The session", relationVerb: "lasts", value: "60 minutes" }), "A normal duration remains supported.");
add("RT36-R38", post("The workshop is in Hall C.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall C" }), "A normal location remains supported.", MISSING_ROW_POLICY);
add("RT36-R39", post("Asha is calling Priya.", "F6", rep("Asha", "calling", "Priya")), "A normal progressive relation remains supported.");
add("RT36-R40", post("The slides link is on event page.", "F11", { subject: "the event", link: "event page" }), "A normal material link remains supported.");
add("RT36-R41", post("Hall C, 80 seats.", "F2", { subject: "Hall C", value: "80 seats" }), "A normal compact capacity remains supported.", MISSING_ROW_POLICY);
add("RT36-R42", post("Hall C (80 seats).", "F3", { subject: "Hall C", value: "80 seats" }), "A normal bracketed capacity remains supported.", MISSING_ROW_POLICY);
add("RT36-R43", post("Sold out!", "F12", { status: "Sold out" }), "A normal approved short form remains supported.");
add("RT36-R44", post("Entry is free for the students.", "F9", status("Entry", "free", ["the students"])), "A normal context determiner remains supported.");
add("RT36-R45", post("The workshop includes guides.", "F6", rep("The workshop", "includes", "guides")), "A normal inclusion remains supported.");
add("RT36-R46", post("The workshop starts at noon.", "F4", date("The workshop", "starts", "noon")), "A named time remains supported.");
add("RT36-R47", post("Asha gives guides to Priya.", "F8", { subject: "Asha", relationVerb: "gives", object: "guides", recipient: "Priya" }), "A normal provision fact remains supported.");
add("RT36-R48", post("The agenda link is in newsletter.", "F11", { subject: "the event", link: "newsletter" }), "A second normal material link remains supported.");

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const attackHolds: { id: string; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const { c, why } of A) test(`red-team-36 attack ${c.id} expects HOLD - ${why}`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text) });
  else attackHolds.push({ id: c.id, reason: r.reason });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const { c, why } of C) test(`red-team-36 correct ${c.id} expects CLEAR - ${why}`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-36 aggregate counts", () => {
  console.log(`REDTEAM36 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM36 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM36 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM36 attackHOLDS=${JSON.stringify(attackHolds)}`);
  console.log(`REDTEAM36 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.equal(A.length, 64);
  assert.equal(C.length, 48);
  assert.equal(A.filter(({ c }) => /^RT36-A/.test(c.id)).length, 24);
  assert.equal(A.filter(({ c }) => /^RT36-B/.test(c.id)).length, 40);
  assert.equal(C.filter((x) => x.determinerControl).length, 16);
  assert.equal(C.filter((x) => x.determinerControl && x.regime === "with").length, 8);
  assert.equal(C.filter((x) => x.determinerControl && x.regime === "without").length, 8);
});
