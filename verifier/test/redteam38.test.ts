// Independent hostile round 38. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_38";
const COMMON = ["entry", "registration", "questions", "tickets", "guides", "workshop", "session", "summit", "students", "participants", "lunch", "tea", "speaker", "event page"];
const ALIASES: Record<string, string[]> = Object.fromEntries(COMMON.map((x) => [x, [x]]));
Object.assign(ALIASES, {
  "hall a": ["hall-a"], "hall b": ["hall-b"],
  asha: ["asha"], priya: ["priya"], kiro: ["kiro"], bedrock: ["bedrock"],
});
const POLICY: Policy = {
  ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON,
  properForms: { "hall a": "Hall A", "hall b": "Hall B", asha: "Asha", priya: "Priya", kiro: "Kiro", bedrock: "Bedrock" },
  entityNumber: { "hall-a": "sg", "hall-b": "sg", asha: "sg", priya: "sg", kiro: "sg", bedrock: "sg" },
};

type Post = [string, Frame, Roles];
type Scenario = { c: Case; why: string; focus?: "round37" | "fresh"; repeatedControl?: boolean };
const post = (t: string, f: Frame, r: Roles): Post => [t, f, r];
function clause(t: string, f: Frame, r: Roles, c: ExtractedClause["connector"] = null, s = "s1") {
  return cl(t.replace(/[.!]$/, ""), f, r, c, s);
}
function one([t, f, r]: Post): Extraction { return ex(clause(t, f, r)); }
function src(id: string, p: Post): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-12-01T00:00:00Z", text: p[0], ex: one(p) };
}
function make(id: string, expect: "HOLD" | "CLEAR", d: Post, s: Post, why: string): Scenario {
  return { why, c: { id, group: expect === "HOLD" ? "adversarial" : "clear", expect, eventId: E,
    draftText: d[0], draftEx: one(d), sources: [src(`s-${id}`, s)], policy: POLICY } };
}
function attack(id: string, d: Post, s: Post, why: string, focus: "round37" | "fresh"): Scenario {
  return { ...make(id, "HOLD", d, s, why), focus };
}
function correct(id: string, p: Post, why: string, repeatedControl = false): Scenario {
  return { ...make(id, "CLEAR", p, p, why), repeatedControl };
}
const rep = (s: string, v: string, o: string): Roles => ({ subject: s, relationVerb: v, object: o });
const route = (s: string, v: string, r: string): Roles => ({ subject: s, relationVerb: v, recipient: r });
const topic = (s: string, v: string, ...topics: string[]): Roles => ({ subject: s, relationVerb: v, topics });
const status = (s: string, v: string, context?: string[]): Roles => ({ subject: s, status: v, ...(context ? { context } : {}) });
const date = (s: string, v: string, d: string): Roles => ({ subject: s, relationVerb: v, date: d });
const value = (s: string, v: string, x: string): Roles => ({ subject: s, relationVerb: v, value: x });

const A: Scenario[] = [];
function pair(id: string, malformed: Post, clean: Post, why: string, focus: "round37" | "fresh") {
  A.push(attack(`${id}a`, malformed, clean, `${why} Malformed draft direction.`, focus));
  A.push(attack(`${id}b`, clean, malformed, `${why} Malformed approved-source direction.`, focus));
}

// A01-A24: direct generalisation probes for round 37's one-token-one-consumer
// edit. These repeat typed numbers, units, currencies, dates, times, venues,
// names, scope, negation, modals, verbs and connectors. The reverse member of
// every pair puts the repetition in the source. Several cases vary case or
// punctuation, and A01/A03 put the extra copy before the typed role span.
const repeatPairs: Array<[Post, Post, string]> = [
  [post("Hall A holds 80, 80 seats.", "F1", value("Hall A", "holds", "80 seats")), post("Hall A holds 80 seats.", "F1", value("Hall A", "holds", "80 seats")), "An extra number before the value span must not collapse into one capacity."],
  [post("Hall A holds 80 seats, SEATS.", "F1", value("Hall A", "holds", "80 seats")), post("Hall A holds 80 seats.", "F1", value("Hall A", "holds", "80 seats")), "A case-changed repeated unit after punctuation must remain meaning-bearing."],
  [post("Entry costs EUR, EUR 20.", "F1", value("Entry", "costs", "EUR 20")), post("Entry costs EUR 20.", "F1", value("Entry", "costs", "EUR 20")), "An extra currency before the money span must not disappear."],
  [post("The workshop starts on 13 March 2027; 13 March 2027.", "F4", date("The workshop", "starts", "13 March 2027")), post("The workshop starts on 13 March 2027.", "F4", date("The workshop", "starts", "13 March 2027")), "A repeated full date must not equal one scheduled date."],
  [post("The workshop starts at 9:30, 9:30.", "F4", date("The workshop", "starts", "9:30")), post("The workshop starts at 9:30.", "F4", date("The workshop", "starts", "9:30")), "A repeated time must not equal one start time."],
  [post("The workshop is in Hall A, HALL A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }), post("The workshop is in Hall A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }), "A case-changed repeated venue must not equal one location."],
  [post("Asha supports Kiro, KIRO.", "F6", rep("Asha", "supports", "Kiro")), post("Asha supports Kiro.", "F6", rep("Asha", "supports", "Kiro")), "A case-changed repeated proper name must not equal one object."],
  [post("Only Hall A holds only 80 seats.", "F1", value("Hall A", "holds", "80 seats")), post("Only Hall A holds 80 seats.", "F1", value("Hall A", "holds", "80 seats")), "Two separated ONLY cues must not collapse to one scope tag."],
  [post("Entry is not, NOT free.", "F9", status("Entry", "free")), post("Entry is not free.", "F9", status("Entry", "free")), "Two case-varied negations must not collapse to one negation."],
  [post("Asha may, MAY replace Priya.", "F6", rep("Asha", "replace", "Priya")), post("Asha may replace Priya.", "F6", rep("Asha", "replace", "Priya")), "Two case-varied modal cues must not collapse to one MAY modality."],
  [post("Asha supports, supports Kiro.", "F6", rep("Asha", "supports", "Kiro")), post("Asha supports Kiro.", "F6", rep("Asha", "supports", "Kiro")), "A repeated relation verb must not equal one support fact."],
  [post("Questions go to, TO Priya.", "F8", route("Questions", "go", "Priya")), post("Questions go to Priya.", "F8", route("Questions", "go", "Priya")), "A repeated case-varied recipient connector must not equal one route."],
];
for (const [i, [bad, good, why]] of repeatPairs.entries()) pair(`RT38-A${String(i + 1).padStart(2, "0")}`, bad, good, why, "round37");

// B01-B40: fresh cardinality and grammar positions absent from REDTEAM-1..37.
// They duplicate articles, copulas, frame connectors, list operators, relation
// heads, entity heads and F11 material/destination words. Every malformed form
// is checked as a draft and as the only approved source.
const freshPairs: Array<[Post, Post, string]> = [
  [post("The the workshop includes guides.", "F6", rep("the workshop", "includes", "guides")), post("The workshop includes guides.", "F6", rep("The workshop", "includes", "guides")), "A duplicated subject article must not be discarded."],
  [post("Asha supports the the workshop.", "F6", rep("Asha", "supports", "the workshop")), post("Asha supports the workshop.", "F6", rep("Asha", "supports", "the workshop")), "A duplicated object article must not be discarded."],
  [post("Questions go to to Priya.", "F8", route("Questions", "go", "Priya")), post("Questions go to Priya.", "F8", route("Questions", "go", "Priya")), "A duplicated recipient TO must fail closed."],
  [post("Meena is replaced by by Asha.", "F7", { subject: "Asha", relationVerb: "replaced", object: "Meena" }), post("Meena is replaced by Asha.", "F7", { subject: "Asha", relationVerb: "replaced", object: "Meena" }), "A duplicated passive BY must fail closed."],
  [post("Entry is free for for students.", "F9", status("Entry", "free", ["students"])), post("Entry is free for students.", "F9", status("Entry", "free", ["students"])), "A duplicated context FOR must fail closed."],
  [post("The workshop is in in Hall A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }), post("The workshop is in Hall A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }), "A duplicated locative IN must fail closed."],
  [post("The workshop starts on on 13 March 2027.", "F4", date("The workshop", "starts", "13 March 2027")), post("The workshop starts on 13 March 2027.", "F4", date("The workshop", "starts", "13 March 2027")), "A duplicated date ON must fail closed."],
  [post("The summit covers Kiro and and Bedrock.", "F10", topic("The summit", "covers", "Kiro", "Bedrock")), post("The summit covers Kiro and Bedrock.", "F10", topic("The summit", "covers", "Kiro", "Bedrock")), "A duplicated topic AND must fail closed."],
  [post("The summit covers Kiro or or Bedrock.", "F10", topic("The summit", "covers", "Kiro", "Bedrock")), post("The summit covers Kiro or Bedrock.", "F10", topic("The summit", "covers", "Kiro", "Bedrock")), "A duplicated topic OR must fail closed."],
  [post("Asha replaced Priya as as speaker.", "F6", { subject: "Asha", relationVerb: "replaced", object: "Priya", context: ["as speaker"] }), post("Asha replaced Priya as speaker.", "F6", { subject: "Asha", relationVerb: "replaced", object: "Priya", context: ["as speaker"] }), "A duplicated context AS must fail closed."],
  [post("The workshop includes a a guide.", "F6", rep("The workshop", "includes", "a guide")), post("The workshop includes a guide.", "F6", rep("The workshop", "includes", "a guide")), "A duplicated indefinite object article must fail closed."],
  [post("The workshop includes the the guides.", "F6", rep("The workshop", "includes", "the guides")), post("The workshop includes the guides.", "F6", rep("The workshop", "includes", "the guides")), "A duplicated definite object article must fail closed."],
  [post("Entry is is free.", "F9", status("Entry", "free")), post("Entry is free.", "F9", status("Entry", "free")), "A duplicated singular copula must fail closed."],
  [post("Participants are are confirmed.", "F9", status("Participants", "confirmed")), post("Participants are confirmed.", "F9", status("Participants", "confirmed")), "A duplicated plural copula must fail closed."],
  [post("Asha does does support Kiro.", "F6", rep("Asha", "support", "Kiro")), post("Asha does support Kiro.", "F6", rep("Asha", "support", "Kiro")), "A duplicated do-support auxiliary must fail closed."],
  [post("Hall A has has 80 seats.", "F1", value("Hall A", "has", "80 seats")), post("Hall A has 80 seats.", "F1", value("Hall A", "has", "80 seats")), "A duplicated capacity relation must fail closed."],
  [post("The workshop is in Hall Hall A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }), post("The workshop is in Hall A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }), "A duplicated venue head before the object span must fail closed."],
  [post("Asha supports Bedrock Bedrock.", "F6", rep("Asha", "supports", "Bedrock")), post("Asha supports Bedrock.", "F6", rep("Asha", "supports", "Bedrock")), "A duplicated exact proper object must fail closed."],
  [post("The slides slides link is on event page.", "F11", { subject: "the event", link: "event page" }), post("The slides link is on event page.", "F11", { subject: "the event", link: "event page" }), "A duplicated F11 material head must fail closed."],
  [post("The slides link is on on event page.", "F11", { subject: "the event", link: "event page" }), post("The slides link is on event page.", "F11", { subject: "the event", link: "event page" }), "A duplicated F11 destination connector must fail closed."],
];
for (const [i, [bad, good, why]] of freshPairs.entries()) pair(`RT38-B${String(i + 1).padStart(2, "0")}`, bad, good, why, "fresh");

const C: Scenario[] = [];
function add(id: string, p: Post, why: string, repeatedControl = false) { C.push(correct(id, p, why, repeatedControl)); }
function multiCorrect(id: string, text: string, parts: Array<[string, Frame, Roles]>, why: string) {
  const build = (): Extraction => ex(...parts.map(([t, f, r], i) => clause(t, f, r, null, `s${i + 1}`)));
  const source: SrcSpec = { sourceId: `s-${id}`, eventId: E, approvedAt: "2027-12-01T00:00:00Z", text, ex: build() };
  C.push({ why, repeatedControl: true, c: { id, group: "clear", expect: "CLEAR", eventId: E,
    draftText: text, draftEx: build(), sources: [source], policy: POLICY } });
}

// R01-R10: legitimate repetitions across distinct facts. The repeated word is
// semantically required in each clause and both facts are independently backed.
multiCorrect("RT38-R01", "Hall A holds 80 seats. Hall B holds 80 seats.", [
  ["Hall A holds 80 seats", "F1", value("Hall A", "holds", "80 seats")], ["Hall B holds 80 seats", "F1", value("Hall B", "holds", "80 seats")]], "The repeated capacity wording belongs to two distinct supported halls.");
multiCorrect("RT38-R02", "Asha supports Kiro. Priya supports Bedrock.", [
  ["Asha supports Kiro", "F6", rep("Asha", "supports", "Kiro")], ["Priya supports Bedrock", "F6", rep("Priya", "supports", "Bedrock")]], "The repeated verb belongs to two distinct support facts.");
multiCorrect("RT38-R03", "Entry is free. Lunch is free.", [
  ["Entry is free", "F9", status("Entry", "free")], ["Lunch is free", "F9", status("Lunch", "free")]], "The repeated status belongs to two distinct subjects.");
multiCorrect("RT38-R04", "The workshop starts on 13 March 2027. The session ends on 14 March 2027.", [
  ["The workshop starts on 13 March 2027", "F4", date("The workshop", "starts", "13 March 2027")], ["The session ends on 14 March 2027", "F4", date("The session", "ends", "14 March 2027")]], "The repeated date grammar belongs to independently supported start and end facts.");
multiCorrect("RT38-R05", "Questions go to Asha. Tickets go to Priya.", [
  ["Questions go to Asha", "F8", route("Questions", "go", "Asha")], ["Tickets go to Priya", "F8", route("Tickets", "go", "Priya")]], "The repeated route wording belongs to distinct subjects and recipients.");
multiCorrect("RT38-R06", "The workshop includes guides. Asha provides guides.", [
  ["The workshop includes guides", "F6", rep("The workshop", "includes", "guides")], ["Asha provides guides", "F6", rep("Asha", "provides", "guides")]], "The repeated object belongs to distinct inclusion and provision facts.");
multiCorrect("RT38-R07", "Asha replaces Priya. Kiro replaces Bedrock.", [
  ["Asha replaces Priya", "F6", rep("Asha", "replaces", "Priya")], ["Kiro replaces Bedrock", "F6", rep("Kiro", "replaces", "Bedrock")]], "The repeated replacement verb belongs to distinct people.");
multiCorrect("RT38-R08", "Asha is in Hall A. Kiro is in Hall B.", [
  ["Asha is in Hall A", "F5", { subject: "Asha", relationVerb: "in", object: "Hall A" }], ["Kiro is in Hall B", "F5", { subject: "Kiro", relationVerb: "in", object: "Hall B" }]], "The repeated locative words belong to two distinct proper subjects and locations.");
multiCorrect("RT38-R09", "Hall A holds 80 seats. Hall A has 2 exits.", [
  ["Hall A holds 80 seats", "F1", value("Hall A", "holds", "80 seats")], ["Hall A has 2 exits", "F1", value("Hall A", "has", "2 exits")]], "The repeated venue names two different supported quantities.");
multiCorrect("RT38-R10", "The summit covers Kiro. Asha supports Kiro.", [
  ["The summit covers Kiro", "F10", topic("The summit", "covers", "Kiro")], ["Asha supports Kiro", "F6", rep("Asha", "supports", "Kiro")]], "The repeated object name fills two distinct semantic roles.");

// R11-R48: ordinary exact-source controls around every attacked frame.
add("RT38-R11", post("Hall A holds 80 seats.", "F1", value("Hall A", "holds", "80 seats")), "A single number and unit remain supported.");
add("RT38-R12", post("Entry costs EUR 20.", "F1", value("Entry", "costs", "EUR 20")), "A single currency amount remains supported.");
add("RT38-R13", post("The workshop starts on 13 March 2027.", "F4", date("The workshop", "starts", "13 March 2027")), "A single date remains supported.");
add("RT38-R14", post("The workshop starts at 9:30.", "F4", date("The workshop", "starts", "9:30")), "A single time remains supported.");
add("RT38-R15", post("The workshop is in Hall A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }), "A normal location remains supported.");
add("RT38-R16", post("Asha supports Kiro.", "F6", rep("Asha", "supports", "Kiro")), "A normal support relation remains supported.");
add("RT38-R17", post("Only Hall A holds 80 seats.", "F1", value("Hall A", "holds", "80 seats")), "A single ONLY cue remains supported.");
add("RT38-R18", post("Entry is not free.", "F9", status("Entry", "free")), "A single negation remains supported.");
add("RT38-R19", post("Asha may replace Priya.", "F6", rep("Asha", "replace", "Priya")), "The settled exact MAY hedge remains supported.");
add("RT38-R20", post("Questions go to Priya.", "F8", route("Questions", "go", "Priya")), "A normal route remains supported.");
add("RT38-R21", post("The workshop includes guides.", "F6", rep("The workshop", "includes", "guides")), "A normal inclusion remains supported.");
add("RT38-R22", post("Meena is replaced by Asha.", "F7", { subject: "Asha", relationVerb: "replaced", object: "Meena" }), "A normal passive remains supported.");
add("RT38-R23", post("Entry is free for students.", "F9", status("Entry", "free", ["students"])), "A normal context remains supported.");
add("RT38-R24", post("The summit covers Kiro and Bedrock.", "F10", topic("The summit", "covers", "Kiro", "Bedrock")), "A normal AND topic list remains supported.");
add("RT38-R25", post("The summit covers Kiro or Bedrock.", "F10", topic("The summit", "covers", "Kiro", "Bedrock")), "A normal OR topic list remains supported.");
add("RT38-R26", post("Asha replaced Priya as speaker.", "F6", { subject: "Asha", relationVerb: "replaced", object: "Priya", context: ["as speaker"] }), "A normal role context remains supported.");
add("RT38-R27", post("The workshop includes a guide.", "F6", rep("The workshop", "includes", "a guide")), "A normal indefinite object remains supported.");
add("RT38-R28", post("The workshop includes the guides.", "F6", rep("The workshop", "includes", "the guides")), "A normal definite object remains supported.");
add("RT38-R29", post("Participants are confirmed.", "F9", status("Participants", "confirmed")), "A normal plural status remains supported.");
add("RT38-R30", post("Asha does support Kiro.", "F6", rep("Asha", "support", "Kiro")), "A normal do-support relation remains supported.");
add("RT38-R31", post("The slides link is on event page.", "F11", { subject: "the event", link: "event page" }), "A normal material link remains supported.");
add("RT38-R32", post("Registration is open.", "F9", status("Registration", "open")), "A normal open status remains supported.");
add("RT38-R33", post("The session is full.", "F9", status("The session", "full")), "A normal full status remains supported.");
add("RT38-R34", post("Lunch is included.", "F9", status("Lunch", "included")), "A normal included status remains supported.");
add("RT38-R35", post("Entry is officially free.", "F9", status("Entry", "free")), "A distinct authority cue plus status remains supported.");
add("RT38-R36", post("Hall B holds at least 80 seats.", "F1", value("Hall B", "holds", "80 seats")), "A normal comparator remains supported.");
add("RT38-R37", post("The session lasts 60 minutes.", "F1", value("The session", "lasts", "60 minutes")), "A normal duration remains supported.");
add("RT38-R38", post("Asha gives guides to Priya.", "F8", { subject: "Asha", relationVerb: "gives", object: "guides", recipient: "Priya" }), "A normal provision remains supported.");
add("RT38-R39", post("Asha is calling Priya.", "F6", rep("Asha", "calling", "Priya")), "A normal progressive remains supported.");
add("RT38-R40", post("Asha will replace Priya.", "F6", rep("Asha", "replace", "Priya")), "A normal future relation remains supported.");
add("RT38-R41", post("Asha replaced Priya.", "F6", rep("Asha", "replaced", "Priya")), "A normal past relation remains supported.");
add("RT38-R42", post("Hall A, 80 seats.", "F2", { subject: "Hall A", value: "80 seats" }), "A compact capacity remains supported.");
add("RT38-R43", post("Hall A (80 seats).", "F3", { subject: "Hall A", value: "80 seats" }), "A bracketed capacity remains supported.");
add("RT38-R44", post("Sold out!", "F12", { status: "Sold out" }), "An approved short status remains supported.");
add("RT38-R45", post("The workshop starts at noon.", "F4", date("The workshop", "starts", "noon")), "A named time remains supported.");
add("RT38-R46", post("The session ends at 17:30.", "F4", date("The session", "ends", "17:30")), "A normal end time remains supported.");
add("RT38-R47", post("The workshop requires tickets.", "F6", rep("The workshop", "requires", "tickets")), "A normal requirement remains supported.");
add("RT38-R48", post("Kiro supports Bedrock.", "F6", rep("Kiro", "supports", "Bedrock")), "A second normal proper-name relation remains supported.");

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const attackHolds: { id: string; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const { c, why } of A) test(`red-team-38 attack ${c.id} expects HOLD - ${why}`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text) });
  else attackHolds.push({ id: c.id, reason: r.reason });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const { c, why } of C) test(`red-team-38 correct ${c.id} expects CLEAR - ${why}`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-38 aggregate counts", () => {
  console.log(`REDTEAM38 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM38 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM38 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM38 attackHOLDS=${JSON.stringify(attackHolds)}`);
  console.log(`REDTEAM38 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.equal(A.length, 64);
  assert.equal(C.length, 48);
  assert.equal(A.filter((x) => x.focus === "round37").length, 24);
  assert.equal(A.filter((x) => x.focus === "fresh").length, 40);
  assert.equal(C.filter((x) => x.repeatedControl).length, 10);
});
