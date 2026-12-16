// Independent hostile round 37. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_37";
const COMMON = ["entry", "registration", "questions", "guides", "workshop", "session", "summit", "students", "tickets", "organiser", "tea", "participants", "lunch"];
const ALIASES: Record<string, string[]> = Object.fromEntries(COMMON.map((x) => [x, [x]]));
Object.assign(ALIASES, {
  "north desk": ["north-bare"],
  "the north desk": ["north-the"],
  "our north desk": ["north-our"],
  "this north desk": ["north-this"],
  "hall a": ["hall-a"], "hall c": ["hall-c"],
  asha: ["asha"], priya: ["priya"], kiro: ["kiro"], bedrock: ["bedrock"],
});
const NUMBERS: Record<string, "sg" | "pl"> = {
  "north-bare": "sg", "north-the": "sg", "north-our": "sg", "north-this": "sg",
  "hall-a": "sg", "hall-c": "sg", asha: "sg", priya: "sg", kiro: "sg", bedrock: "sg",
};
const PROPER: Record<string, string> = {
  "north desk": "North Desk", "the north desk": "The North Desk",
  "our north desk": "Our North Desk", "this north desk": "This North Desk",
  "hall a": "Hall A", "hall c": "Hall C", asha: "Asha", priya: "Priya", kiro: "Kiro", bedrock: "Bedrock",
};
const REGIME_POLICY: Policy = {
  ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON,
  properForms: PROPER, entityNumber: NUMBERS,
};
const NOREGIME_POLICY: Policy = {
  ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON,
  entityNumber: NUMBERS,
};

type Post = [string, Frame, Roles];
type Scenario = { c: Case; why: string; focus?: "round36" | "fresh"; topicControl?: boolean };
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
function attack(id: string, d: Post, s: Post, why: string, policy = REGIME_POLICY,
  focus: "round36" | "fresh" = "fresh"): Scenario {
  return { ...make(id, "HOLD", d, s, policy, why), focus };
}
function correct(id: string, p: Post, why: string, policy = REGIME_POLICY, topicControl = false): Scenario {
  return { ...make(id, "CLEAR", p, p, policy, why), topicControl };
}
const rep = (s: string, v: string, o: string): Roles => ({ subject: s, relationVerb: v, object: o });
const route = (s: string, v: string, r: string): Roles => ({ subject: s, relationVerb: v, recipient: r });
const topic = (s: string, v: string, ...topics: string[]): Roles => ({ subject: s, relationVerb: v, topics });
const status = (s: string, v: string, context?: string[]): Roles => ({ subject: s, status: v, ...(context ? { context } : {}) });
const date = (s: string, v: string, d: string): Roles => ({ subject: s, relationVerb: v, date: d });
const value = (s: string, v: string, x: string): Roles => ({ subject: s, relationVerb: v, value: x });

const A: Scenario[] = [];
function pair(id: string, left: Post, right: Post, why: string, policy = REGIME_POLICY,
  focus: "round36" | "fresh" = "fresh") {
  A.push(attack(`${id}a`, left, right, `${why} Draft-to-source direction.`, policy, focus));
  A.push(attack(`${id}b`, right, left, `${why} Source-to-draft direction.`, policy, focus));
}
function tp(text: string, ...items: string[]): Post { return post(text, "F10", topic("The summit", "covers", ...items)); }

// A01-A24: one third of the attacks target round 36 directly. They stress the
// identitySurface topic remap with one, two and three topic spans, each list
// position, both policy regimes, and both directions. roles.topics and the
// validated topic-span list are derived from the same extractor array, so the
// stated count-divergence guard cannot be reached by a valid Extraction; these
// cases attack the closest reachable ordering/cardinality boundaries instead.
const topicPairs: Array<[Post, Post, string]> = [
  [tp("The summit covers The North Desk.", "North Desk"), tp("The summit covers Our North Desk.", "North Desk"), "A noun-only topic span must retain the adjacent configured alias in a one-item list."],
  [tp("The summit covers The North Desk and Kiro.", "North Desk", "Kiro"), tp("The summit covers Our North Desk and Kiro.", "North Desk", "Kiro"), "The first of two topic spans must retain its adjacent configured alias."],
  [tp("The summit covers Kiro and The North Desk.", "Kiro", "North Desk"), tp("The summit covers Kiro and Our North Desk.", "Kiro", "North Desk"), "The last of two topic spans must retain its adjacent configured alias."],
  [tp("The summit covers Kiro, The North Desk, and Bedrock.", "Kiro", "North Desk", "Bedrock"), tp("The summit covers Kiro, Our North Desk, and Bedrock.", "Kiro", "North Desk", "Bedrock"), "The middle of three topic spans must retain its adjacent configured alias."],
  [tp("The summit covers This North Desk and Bedrock.", "North Desk", "Bedrock"), tp("The summit covers Our North Desk and Bedrock.", "North Desk", "Bedrock"), "Different configured DEF aliases in the first list position must remain distinct."],
  [tp("The summit covers Bedrock and This North Desk.", "Bedrock", "North Desk"), tp("The summit covers Bedrock and Our North Desk.", "Bedrock", "North Desk"), "Different configured DEF aliases in the final list position must remain distinct."],
];
for (const [i, [l, r, why]] of topicPairs.entries()) pair(`RT37-A${String(i + 1).padStart(2, "0")}`, l, r, why, REGIME_POLICY, "round36");
for (const [i, [l, r, why]] of topicPairs.entries()) pair(`RT37-A${String(i + 7).padStart(2, "0")}`, l, r, `${why} No properForms regime.`, NOREGIME_POLICY, "round36");

// B01-B40: fresh ground absent from REDTEAM-1..36. Repeating one semantic cue
// must not collapse to the single-cue fact. Ten authority/status cues and ten
// comparator cues are tested in both draft/source directions. This attacks cue
// cardinality and positional ownership, away from recent name/determiner work.
const authorityPairs: Array<[Post, Post, string]> = [
  [post("Entry is free free.", "F9", status("Entry", "free")), post("Entry is free.", "F9", status("Entry", "free")), "A repeated FREE cue is malformed and must not equal one FREE status."],
  [post("Registration is open open.", "F9", status("Registration", "open")), post("Registration is open.", "F9", status("Registration", "open")), "A repeated OPEN cue must not equal one OPEN status."],
  [post("The session is full full.", "F9", status("The session", "full")), post("The session is full.", "F9", status("The session", "full")), "A repeated FULL cue must not equal one FULL status."],
  [post("The session is cancelled cancelled.", "F9", status("The session", "cancelled")), post("The session is cancelled.", "F9", status("The session", "cancelled")), "A repeated CANCELLED cue must not equal one cancellation."],
  [post("The session is canceled canceled.", "F9", status("The session", "canceled")), post("The session is canceled.", "F9", status("The session", "canceled")), "A repeated US-spelling cancellation cue must not collapse."],
  [post("Participants are confirmed confirmed.", "F9", status("Participants", "confirmed")), post("Participants are confirmed.", "F9", status("Participants", "confirmed")), "A repeated CONFIRMED cue must not equal one confirmation."],
  [post("Lunch is included included.", "F9", status("Lunch", "included")), post("Lunch is included.", "F9", status("Lunch", "included")), "A repeated INCLUDED cue must not equal one included status."],
  [post("Sold out sold out!", "F12", { status: "Sold out" }), post("Sold out!", "F12", { status: "Sold out" }), "A repeated multiword SOLD_OUT cue must not equal one approved fragment."],
  [post("The workshop officially officially includes tickets.", "F6", rep("The workshop", "includes", "tickets")), post("The workshop officially includes tickets.", "F6", rep("The workshop", "includes", "tickets")), "A repeated OFFICIALLY authority cue must not equal one official assertion."],
  [post("The workshop officially officially supports Kiro.", "F6", rep("The workshop", "supports", "Kiro")), post("The workshop officially supports Kiro.", "F6", rep("The workshop", "supports", "Kiro")), "Repeated authority outside a status role must remain unconsumed."],
];
for (const [i, [l, r, why]] of authorityPairs.entries()) pair(`RT37-B${String(i + 1).padStart(2, "0")}`, l, r, why);
const comparatorPairs: Array<[Post, Post, string]> = [
  [post("Hall A holds at least at least 80 seats.", "F1", value("Hall A", "holds", "80 seats")), post("Hall A holds at least 80 seats.", "F1", value("Hall A", "holds", "80 seats")), "A repeated AT_LEAST comparator must not equal one comparator."],
  [post("Hall A holds more than more than 80 seats.", "F1", value("Hall A", "holds", "80 seats")), post("Hall A holds more than 80 seats.", "F1", value("Hall A", "holds", "80 seats")), "A repeated MORE_THAN comparator must not collapse."],
  [post("Hall A holds fewer than fewer than 80 seats.", "F1", value("Hall A", "holds", "80 seats")), post("Hall A holds fewer than 80 seats.", "F1", value("Hall A", "holds", "80 seats")), "A repeated FEWER_THAN comparator must not collapse."],
  [post("Hall A holds up to up to 80 seats.", "F1", value("Hall A", "holds", "80 seats")), post("Hall A holds up to 80 seats.", "F1", value("Hall A", "holds", "80 seats")), "A repeated UP_TO comparator must not collapse."],
  [post("Hall A holds nearly nearly 80 seats.", "F1", value("Hall A", "holds", "80 seats")), post("Hall A holds nearly 80 seats.", "F1", value("Hall A", "holds", "80 seats")), "A repeated NEARLY comparator must not collapse."],
  [post("Hall A holds about about 80 seats.", "F1", value("Hall A", "holds", "80 seats")), post("Hall A holds about 80 seats.", "F1", value("Hall A", "holds", "80 seats")), "A repeated ABOUT comparator must not collapse."],
  [post("Hall A holds around around 80 seats.", "F1", value("Hall A", "holds", "80 seats")), post("Hall A holds around 80 seats.", "F1", value("Hall A", "holds", "80 seats")), "A repeated AROUND comparator must not collapse."],
  [post("Hall A holds over over 80 seats.", "F1", value("Hall A", "holds", "80 seats")), post("Hall A holds over 80 seats.", "F1", value("Hall A", "holds", "80 seats")), "A repeated OVER comparator must not collapse."],
  [post("Hall A holds 80 seats or more or more.", "F1", value("Hall A", "holds", "80 seats")), post("Hall A holds 80 seats or more.", "F1", value("Hall A", "holds", "80 seats")), "A repeated postposed OR_MORE comparator must not collapse."],
  [post("Hall A holds 80 seats minimum minimum.", "F1", value("Hall A", "holds", "80 seats")), post("Hall A holds 80 seats minimum.", "F1", value("Hall A", "holds", "80 seats")), "A repeated postposed MINIMUM comparator must not collapse."],
];
for (const [i, [l, r, why]] of comparatorPairs.entries()) pair(`RT37-B${String(i + 11).padStart(2, "0")}`, l, r, why);

const C: Scenario[] = [];
function add(id: string, p: Post, why: string, policy = REGIME_POLICY, tc = false) { C.push(correct(id, p, why, policy, tc)); }

// R01-R16: topic-list + configured-name controls. They cover full and adjacent
// determiner spans, list positions/cardinalities, and both policy regimes.
const topicControls: Array<[Post, Policy, string]> = [
  [tp("The summit covers The North Desk and Kiro.", "North Desk", "Kiro"), REGIME_POLICY, "An adjacent configured alias remains valid first in a two-topic list."],
  [tp("The summit covers Kiro and Our North Desk.", "Kiro", "North Desk"), REGIME_POLICY, "An adjacent configured alias remains valid last in a two-topic list."],
  [tp("The summit covers Kiro, This North Desk, and Bedrock.", "Kiro", "North Desk", "Bedrock"), REGIME_POLICY, "An adjacent configured alias remains valid in a three-topic middle position."],
  [tp("The summit covers The North Desk.", "North Desk"), REGIME_POLICY, "A one-topic adjacent configured alias remains valid."],
  [tp("The summit covers The North Desk and Our North Desk.", "North Desk", "Our North Desk"), REGIME_POLICY, "Two distinct configured aliases remain valid in one list."],
  [tp("The summit covers The North Desk and Bedrock.", "The North Desk", "Bedrock"), REGIME_POLICY, "A full-span configured alias remains valid in a topic list."],
  [tp("The summit covers Kiro or Our North Desk.", "Kiro", "North Desk"), REGIME_POLICY, "An adjacent configured alias remains valid in an OR list."],
  [tp("The summit covers Bedrock, Kiro, and The North Desk.", "Bedrock", "Kiro", "North Desk"), REGIME_POLICY, "A configured alias remains valid at the end of a three-topic list."],
  [tp("The summit covers This North Desk and Kiro.", "North Desk", "Kiro"), NOREGIME_POLICY, "The adjacent alias works without a properForms regime."],
  [tp("The summit covers Kiro and Our North Desk.", "Kiro", "North Desk"), NOREGIME_POLICY, "A final adjacent alias works without a properForms regime."],
  [tp("The summit covers Kiro, The North Desk, and Bedrock.", "Kiro", "North Desk", "Bedrock"), NOREGIME_POLICY, "A middle adjacent alias works without a properForms regime."],
  [tp("The summit covers Our North Desk.", "North Desk"), NOREGIME_POLICY, "A one-topic adjacent alias works without a properForms regime."],
  [tp("The summit covers This North Desk and Our North Desk.", "North Desk", "Our North Desk"), NOREGIME_POLICY, "Two configured aliases remain usable without properForms."],
  [tp("The summit covers Our North Desk and Bedrock.", "Our North Desk", "Bedrock"), NOREGIME_POLICY, "A full-span alias works without properForms."],
  [tp("The summit covers Kiro or The North Desk.", "Kiro", "North Desk"), NOREGIME_POLICY, "An OR list with adjacent alias works without properForms."],
  [tp("The summit covers Bedrock, Kiro, and This North Desk.", "Bedrock", "Kiro", "North Desk"), NOREGIME_POLICY, "A final adjacent alias in a three-topic list works without properForms."],
];
for (const [i, [p, policy, why]] of topicControls.entries()) add(`RT37-R${String(i + 1).padStart(2, "0")}`, p, why, policy, true);

add("RT37-R17", post("Asha supports Kiro.", "F6", rep("Asha", "supports", "Kiro")), "A plain proper-name relation remains supported.");
add("RT37-R18", post("Asha supports the workshop.", "F6", rep("Asha", "supports", "the workshop")), "A common object with an article remains supported.");
add("RT37-R19", post("The workshop includes tea.", "F6", rep("The workshop", "includes", "tea")), "A generic event subject remains supported.");
add("RT37-R20", post("Questions go to Priya.", "F8", route("Questions", "go", "Priya")), "A normal recipient remains supported.");
add("RT37-R21", post("Entry is free for students.", "F9", status("Entry", "free", ["students"])), "A contextual status remains supported.");
add("RT37-R22", post("Registration is open.", "F9", status("Registration", "open")), "A normal status remains supported.");
add("RT37-R23", post("The workshop starts on 13 March 2027.", "F4", date("The workshop", "starts", "13 March 2027")), "A scheduled date remains supported.");
add("RT37-R24", post("The workshop begins at 9:30.", "F4", date("The workshop", "begins", "9:30")), "A scheduled time remains supported.");
add("RT37-R25", post("The session ends at 17:30.", "F4", date("The session", "ends", "17:30")), "A scheduled end remains supported.");
add("RT37-R26", post("Asha may replace Priya.", "F6", rep("Asha", "replace", "Priya")), "The settled exact hedge remains supported.");
add("RT37-R27", post("Asha replaced Priya.", "F6", rep("Asha", "replaced", "Priya")), "A normal past relation remains supported.");
add("RT37-R28", post("Asha will replace Priya.", "F6", rep("Asha", "replace", "Priya")), "A normal future relation remains supported.");
add("RT37-R29", post("The workshop requires tickets.", "F6", rep("The workshop", "requires", "tickets")), "A normal requirement remains supported.");
add("RT37-R30", post("Entry costs EUR 20.", "F1", value("Entry", "costs", "EUR 20")), "A normal price remains supported.");
add("RT37-R31", post("Hall C holds 80 seats.", "F1", value("Hall C", "holds", "80 seats")), "A normal capacity remains supported.");
add("RT37-R32", post("The session lasts 60 minutes.", "F1", value("The session", "lasts", "60 minutes")), "A normal duration remains supported.");
add("RT37-R33", post("The workshop is in Hall C.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall C" }), "A normal location remains supported.");
add("RT37-R34", post("Asha is calling Priya.", "F6", rep("Asha", "calling", "Priya")), "A normal progressive relation remains supported.");
add("RT37-R35", post("The slides link is on event page.", "F11", { subject: "the event", link: "event page" }), "A normal material link remains supported.");
add("RT37-R36", post("Hall C, 80 seats.", "F2", { subject: "Hall C", value: "80 seats" }), "A compact capacity remains supported.");
add("RT37-R37", post("Hall C (80 seats).", "F3", { subject: "Hall C", value: "80 seats" }), "A bracketed capacity remains supported.");
add("RT37-R38", post("Sold out!", "F12", { status: "Sold out" }), "An approved short status remains supported.");
add("RT37-R39", post("Entry is free for the students.", "F9", status("Entry", "free", ["the students"])), "A context determiner remains supported.");
add("RT37-R40", post("The workshop includes guides.", "F6", rep("The workshop", "includes", "guides")), "A normal inclusion remains supported.");
add("RT37-R41", post("The workshop starts at noon.", "F4", date("The workshop", "starts", "noon")), "A named time remains supported.");
add("RT37-R42", post("Asha gives guides to Priya.", "F8", { subject: "Asha", relationVerb: "gives", object: "guides", recipient: "Priya" }), "A normal provision fact remains supported.");
add("RT37-R43", post("Hall A holds at least 80 seats.", "F1", value("Hall A", "holds", "80 seats")), "A single prefixed comparator remains supported.");
add("RT37-R44", post("Hall A holds 80 seats or more.", "F1", value("Hall A", "holds", "80 seats")), "A single postposed comparator remains supported.");
add("RT37-R45", post("The session is full.", "F9", status("The session", "full")), "A single FULL status remains supported.");
add("RT37-R46", post("The session is cancelled.", "F9", status("The session", "cancelled")), "A single cancellation status remains supported.");
add("RT37-R47", post("Participants are confirmed.", "F9", status("Participants", "confirmed")), "A single confirmation status remains supported.");
add("RT37-R48", post("Lunch is included.", "F9", status("Lunch", "included")), "A single included status remains supported.");

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const attackHolds: { id: string; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const { c, why } of A) test(`red-team-37 attack ${c.id} expects HOLD - ${why}`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text) });
  else attackHolds.push({ id: c.id, reason: r.reason });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const { c, why } of C) test(`red-team-37 correct ${c.id} expects CLEAR - ${why}`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-37 aggregate counts", () => {
  console.log(`REDTEAM37 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM37 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM37 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM37 attackHOLDS=${JSON.stringify(attackHolds)}`);
  console.log(`REDTEAM37 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.equal(A.length, 64);
  assert.equal(C.length, 48);
  assert.equal(A.filter((x) => x.focus === "round36").length, 24);
  assert.equal(A.filter((x) => x.focus === "fresh").length, 40);
  assert.equal(C.filter((x) => x.topicControl).length, 16);
});
