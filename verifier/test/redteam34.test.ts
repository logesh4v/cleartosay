// Independent hostile round 34. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_34";
const COMMON = ["entry", "registration", "participants", "students", "volunteers", "questions", "guides", "tickets",
  "workshop", "session", "summit", "speaker", "moderators", "organiser", "lunch", "access", "feedback"];
const ALIASES: Record<string, string[]> = Object.fromEntries(COMMON.map((x) => [x, [x]]));
Object.assign(ALIASES, { "hall a": ["hall-a"], "hall b": ["hall-b"], asha: ["asha"], meena: ["meena"],
  priya: ["priya"], kiro: ["kiro"], bedrock: ["bedrock"], "amazon nova": ["amazon-nova"], "amazon polly": ["amazon-polly"] });
const PROPER: Record<string, string> = { "hall a": "Hall A", "hall b": "Hall B", asha: "Asha", meena: "Meena",
  priya: "Priya", kiro: "Kiro", bedrock: "Bedrock", "amazon nova": "Amazon Nova", "amazon polly": "Amazon Polly" };
const NUMBERS: Record<string, "sg" | "pl"> = { "hall-a": "sg", "hall-b": "sg", asha: "sg", meena: "sg",
  priya: "sg", kiro: "sg", bedrock: "sg", "amazon-nova": "sg", "amazon-polly": "sg" };
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON,
  properForms: PROPER, entityNumber: NUMBERS };

type Post = [string, Frame, Roles];
const post = (t: string, f: Frame, r: Roles): Post => [t, f, r];
function clause(t: string, f: Frame, r: Roles, c: ExtractedClause["connector"] = null, s = "s1") {
  return cl(t.replace(/[.!]$/, ""), f, r, c, s);
}
function one([t, f, r]: Post): Extraction { return ex(clause(t, f, r)); }
function src(id: string, p: Post, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-12-01T00:00:00Z", text: p[0], ex: one(p), ...extra };
}
function attack(id: string, d: Post, s: Post): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText: d[0], draftEx: one(d),
    sources: [src(`s-${id}`, s)], policy: POLICY };
}
function attackSources(id: string, d: Post, sources: SrcSpec[]): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText: d[0], draftEx: one(d), sources, policy: POLICY };
}
function correct(id: string, d: Post, s = d, sources?: SrcSpec[]): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText: d[0], draftEx: one(d),
    sources: sources ?? [src(`s-${id}`, s)], policy: POLICY };
}
const st = (s: string, v: string, context?: string[]): Roles => ({ subject: s, status: v, ...(context ? { context } : {}) });
const qty = (s: string, v: string, n: string): Roles => ({ subject: s, relationVerb: v, value: n });
const rep = (s: string, v: string, o: string, context?: string[]): Roles =>
  ({ subject: s, relationVerb: v, object: o, ...(context ? { context } : {}) });
const give = (s: string, v: string, o: string, r = s, context?: string[]): Roles =>
  ({ subject: s, relationVerb: v, object: o, recipient: r, ...(context ? { context } : {}) });
const dt = (s: string, v: string, d: string): Roles => ({ subject: s, relationVerb: v, date: d });
const passive = (agent: string, v: string, object: string): Roles => ({ subject: agent, relationVerb: v, object });
const topic = (s: string, v: string, ...topics: string[]): Roles => ({ subject: s, relationVerb: v, topics });

const A: Case[] = [];
function pair(a: string, b: string, left: Post, right: Post) {
  A.push(attack(a, left, right), attack(b, right, left));
}

// A01-A28 target round-33 seams. They cover optional connector comparison,
// required connectors with new role shapes, all four newly exempt context
// lead words, the closed link lead-in grammar, and connector-only correction
// retirement. Paired cases exercise both draft and sole-source directions.
pair("RT34-A01", "RT34-A02",
  post("The workshop starts at 9:30.", "F4", dt("The workshop", "starts", "9:30")),
  post("The workshop starts 9:30.", "F4", dt("The workshop", "starts", "9:30")));
pair("RT34-A03", "RT34-A04",
  post("The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027")),
  post("The workshop starts 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027")));
pair("RT34-A05", "RT34-A06",
  post("The session is in English.", "F9", st("The session", "English")),
  post("The session is English.", "F9", st("The session", "English")));
pair("RT34-A07", "RT34-A08",
  post("The summit covers Kiro and Bedrock.", "F10", topic("The summit", "covers", "Kiro", "Bedrock")),
  post("The summit covers Kiro or Bedrock.", "F10", topic("The summit", "covers", "Kiro", "Bedrock")));
pair("RT34-A09", "RT34-A10",
  post("Entry is free as students.", "F9", st("Entry", "free", ["as students"])),
  post("Entry is free to students.", "F9", st("Entry", "free", ["to students"])));
pair("RT34-A11", "RT34-A12",
  post("Entry is free near Hall A.", "F9", st("Entry", "free", ["near Hall A"])),
  post("Entry is free beside Hall A.", "F9", st("Entry", "free", ["beside Hall A"])));
pair("RT34-A13", "RT34-A14",
  post("Asha gives all guides Priya.", "F8", give("Asha", "gives", "all guides", "Priya")),
  post("Asha gives all guides to Priya.", "F8", give("Asha", "gives", "all guides", "Priya")));
pair("RT34-A15", "RT34-A16",
  post("Questions have to go Priya.", "F8", { subject: "Questions", relationVerb: "go", recipient: "Priya" }),
  post("Questions have to go to Priya.", "F8", { subject: "Questions", relationVerb: "go", recipient: "Priya" }));
pair("RT34-A17", "RT34-A18",
  post("Meena will have been replaced Asha.", "F7", passive("Asha", "replaced", "Meena")),
  post("Meena will have been replaced by Asha.", "F7", passive("Asha", "replaced", "Meena")));
pair("RT34-A19", "RT34-A20",
  post("Entry remains free all students.", "F9", st("Entry", "free", ["all students"])),
  post("Entry remains free for all students.", "F9", st("Entry", "free", ["all students"])));
pair("RT34-A21", "RT34-A22",
  post("A slides link is on the event page.", "F11", { subject: "the event", link: "event page" }),
  post("The slides link is on the event page.", "F11", { subject: "the event", link: "event page" }));
pair("RT34-A23", "RT34-A24",
  post("A agenda link is in the newsletter.", "F11", { subject: "the event", link: "newsletter" }),
  post("The agenda link is in the newsletter.", "F11", { subject: "the event", link: "newsletter" }));

const OLD = "2027-10-01T00:00:00Z", NEW = "2027-11-01T00:00:00Z";
function correctionAttack(id: string, older: Post, newer: Post) {
  A.push(attackSources(id, older, [src(`${id}-old`, older, { approvedAt: OLD }),
    src(`${id}-new`, newer, { approvedAt: NEW, lifecycle: "correction" })]));
}
correctionAttack("RT34-A25",
  post("The workshop starts at 9:30.", "F4", dt("The workshop", "starts", "9:30")),
  post("The workshop starts 9:30.", "F4", dt("The workshop", "starts", "9:30")));
correctionAttack("RT34-A26",
  post("The workshop starts 9:30.", "F4", dt("The workshop", "starts", "9:30")),
  post("The workshop starts at 9:30.", "F4", dt("The workshop", "starts", "9:30")));
correctionAttack("RT34-A27",
  post("The session is in English.", "F9", st("The session", "English")),
  post("The session is English.", "F9", st("The session", "English")));
correctionAttack("RT34-A28",
  post("The workshop starts at 9:30.", "F4", dt("The workshop", "starts", "9:30")),
  post("The workshop starts on 9:30.", "F4", dt("The workshop", "starts", "9:30")));

// B01-B40 use cross-feature sentence shapes absent from prior red-team rounds:
// plain articles attached to declared proper subjects, link-lead article
// agreement, and semantic mismatches across scheduled, value, provision,
// recipient, tense, modality, status-context and progressive fact kinds.
pair("RT34-B01", "RT34-B02",
  post("The Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena")),
  post("Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena")));
pair("RT34-B03", "RT34-B04",
  post("This Asha supports Kiro.", "F6", rep("Asha", "supports", "Kiro")),
  post("Asha supports Kiro.", "F6", rep("Asha", "supports", "Kiro")));
pair("RT34-B05", "RT34-B06",
  post("Our Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")),
  post("Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")));
pair("RT34-B07", "RT34-B08",
  post("A Meena hires Priya.", "F6", rep("Meena", "hires", "Priya")),
  post("Meena hires Priya.", "F6", rep("Meena", "hires", "Priya")));
pair("RT34-B09", "RT34-B10",
  post("The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027")),
  post("The workshop ends on 13 March 2027.", "F4", dt("The workshop", "ends", "13 March 2027")));
pair("RT34-B11", "RT34-B12",
  post("Registration closes by 13 March 2027.", "F4", dt("Registration", "closes", "13 March 2027")),
  post("Registration closes before 13 March 2027.", "F4", dt("Registration", "closes", "13 March 2027")));
pair("RT34-B13", "RT34-B14",
  post("Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")),
  post("Entry costs about EUR 20.", "F1", qty("Entry", "costs", "EUR 20")));
pair("RT34-B15", "RT34-B16",
  post("The session lasts 60 minutes.", "F1", qty("The session", "lasts", "60 minutes")),
  post("The session lasts 90 minutes.", "F1", qty("The session", "lasts", "90 minutes")));
pair("RT34-B17", "RT34-B18",
  post("The workshop is in Hall A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }),
  post("The workshop is in Hall B.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall B" }));
pair("RT34-B19", "RT34-B20",
  post("The workshop requires tickets.", "F6", rep("The workshop", "requires", "tickets")),
  post("The workshop requires guides.", "F6", rep("The workshop", "requires", "guides")));
pair("RT34-B21", "RT34-B22",
  post("The workshop offers lunch.", "F6", rep("The workshop", "offers", "lunch")),
  post("The workshop offers guides.", "F6", rep("The workshop", "offers", "guides")));
pair("RT34-B23", "RT34-B24",
  post("Kiro supports Bedrock.", "F6", rep("Kiro", "supports", "Bedrock")),
  post("Kiro supports Amazon Nova.", "F6", rep("Kiro", "supports", "Amazon Nova")));
pair("RT34-B25", "RT34-B26",
  post("The workshop includes guides.", "F6", rep("The workshop", "includes", "guides")),
  post("The workshop includes tickets.", "F6", rep("The workshop", "includes", "tickets")));
pair("RT34-B27", "RT34-B28",
  post("Asha gives guides to Priya.", "F8", give("Asha", "gives", "guides", "Priya")),
  post("Asha gives guides to Meena.", "F8", give("Asha", "gives", "guides", "Meena")));
pair("RT34-B29", "RT34-B30",
  post("Questions go to Priya.", "F8", { subject: "Questions", relationVerb: "go", recipient: "Priya" }),
  post("Questions go to Meena.", "F8", { subject: "Questions", relationVerb: "go", recipient: "Meena" }));
pair("RT34-B31", "RT34-B32",
  post("Asha replaced Meena.", "F6", rep("Asha", "replaced", "Meena")),
  post("Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena")));
pair("RT34-B33", "RT34-B34",
  post("Asha may replace Meena.", "F6", rep("Asha", "replace", "Meena")),
  post("Asha will replace Meena.", "F6", rep("Asha", "replace", "Meena")));
pair("RT34-B35", "RT34-B36",
  post("Entry is free near Hall A.", "F9", st("Entry", "free", ["near Hall A"])),
  post("Entry is free near Hall B.", "F9", st("Entry", "free", ["near Hall B"])));
pair("RT34-B37", "RT34-B38",
  post("Participants are receiving guides.", "F8", give("Participants", "receiving", "guides")),
  post("Participants are receiving tickets.", "F8", give("Participants", "receiving", "tickets")));
pair("RT34-B39", "RT34-B40",
  post("Asha is calling Priya.", "F6", rep("Asha", "calling", "Priya")),
  post("Asha is calling Meena.", "F6", rep("Asha", "calling", "Meena")));

const C: Case[] = [];
const addCorrect = (id: string, p: Post, s = p, sources?: SrcSpec[]) => C.push(correct(id, p, s, sources));

// R01-R20 are ordinary connector controls. R21-R44 span the same fresh fact
// families as B. R45-R48 prove the connector-only correction's newer fact.
addCorrect("RT34-R01", post("The workshop starts at 9:30.", "F4", dt("The workshop", "starts", "9:30")));
addCorrect("RT34-R02", post("The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027")));
addCorrect("RT34-R03", post("Hall A hosts 80 people on 13 March 2027.", "F1", { subject: "Hall A", relationVerb: "hosts", value: "80 people", date: "13 March 2027" }));
addCorrect("RT34-R04", post("The session is in English.", "F9", st("The session", "English")));
addCorrect("RT34-R05", post("The summit covers Kiro and Bedrock.", "F10", topic("The summit", "covers", "Kiro", "Bedrock")));
addCorrect("RT34-R06", post("The summit covers Kiro or Bedrock.", "F10", topic("The summit", "covers", "Kiro", "Bedrock")));
addCorrect("RT34-R07", post("Asha gives all guides to Priya.", "F8", give("Asha", "gives", "all guides", "Priya")));
addCorrect("RT34-R08", post("Asha gave guides to Priya.", "F8", give("Asha", "gave", "guides", "Priya")));
addCorrect("RT34-R09", post("Questions have to go to Priya.", "F8", { subject: "Questions", relationVerb: "go", recipient: "Priya" }));
addCorrect("RT34-R10", post("Meena will have been replaced by Asha.", "F7", passive("Asha", "replaced", "Meena")));
addCorrect("RT34-R11", post("Priya was hired by Meena.", "F7", passive("Meena", "hired", "Priya")));
addCorrect("RT34-R12", post("Entry remains free for all students.", "F9", st("Entry", "free", ["all students"])));
addCorrect("RT34-R13", post("Entry is free near Hall A.", "F9", st("Entry", "free", ["near Hall A"])));
addCorrect("RT34-R14", post("Registration is open beside Hall B.", "F9", st("Registration", "open", ["beside Hall B"])));
addCorrect("RT34-R15", post("Asha replaces Meena as speaker.", "F6", rep("Asha", "replaces", "Meena", ["as speaker"])));
addCorrect("RT34-R16", post("Questions go to the organiser.", "F8", { subject: "Questions", relationVerb: "go", recipient: "the organiser" }));
addCorrect("RT34-R17", post("The workshop ends at 17:30.", "F4", dt("The workshop", "ends", "17:30")));
addCorrect("RT34-R18", post("Registration closes by 13 March 2027.", "F4", dt("Registration", "closes", "13 March 2027")));
addCorrect("RT34-R19", post("The workshop is in Hall A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }));
addCorrect("RT34-R20", post("The session runs for 60 minutes.", "F1", qty("The session", "runs for", "60 minutes")));
addCorrect("RT34-R21", post("Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena")));
addCorrect("RT34-R22", post("Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")));
addCorrect("RT34-R23", post("Meena hires Priya.", "F6", rep("Meena", "hires", "Priya")));
addCorrect("RT34-R24", post("Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")));
addCorrect("RT34-R25", post("The session lasts 90 minutes.", "F1", qty("The session", "lasts", "90 minutes")));
addCorrect("RT34-R26", post("The workshop requires tickets.", "F6", rep("The workshop", "requires", "tickets")));
addCorrect("RT34-R27", post("The workshop offers lunch.", "F6", rep("The workshop", "offers", "lunch")));
addCorrect("RT34-R28", post("Kiro supports Amazon Nova.", "F6", rep("Kiro", "supports", "Amazon Nova")));
addCorrect("RT34-R29", post("The workshop includes guides.", "F6", rep("The workshop", "includes", "guides")));
addCorrect("RT34-R30", post("Asha gives guides to Meena.", "F8", give("Asha", "gives", "guides", "Meena")));
addCorrect("RT34-R31", post("Questions go to Meena.", "F8", { subject: "Questions", relationVerb: "go", recipient: "Meena" }));
addCorrect("RT34-R32", post("Asha replaced Meena.", "F6", rep("Asha", "replaced", "Meena")));
addCorrect("RT34-R33", post("Asha may replace Meena.", "F6", rep("Asha", "replace", "Meena")));
addCorrect("RT34-R34", post("Entry is free to students.", "F9", st("Entry", "free", ["to students"])));
addCorrect("RT34-R35", post("Participants are receiving guides.", "F8", give("Participants", "receiving", "guides")));
addCorrect("RT34-R36", post("Asha is calling Priya.", "F6", rep("Asha", "calling", "Priya")));
addCorrect("RT34-R37", post("The slides link is on the event page.", "F11", { subject: "the event", link: "event page" }));
addCorrect("RT34-R38", post("The form link is in the newsletter.", "F11", { subject: "the event", link: "newsletter" }));
addCorrect("RT34-R39", post("The guide link is https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" }));
addCorrect("RT34-R40", post("Hall B, 80 seats.", "F2", { subject: "Hall B", value: "80 seats" }));
addCorrect("RT34-R41", post("Hall B (80 seats).", "F3", { subject: "Hall B", value: "80 seats" }));
addCorrect("RT34-R42", post("Sold out!", "F12", { status: "Sold out" }));
addCorrect("RT34-R43", post("The workshop begins at noon.", "F4", dt("The workshop", "begins", "noon")));
addCorrect("RT34-R44", post("The summit covers Kiro, Amazon Nova, and Amazon Polly.", "F10", topic("The summit", "covers", "Kiro", "Amazon Nova", "Amazon Polly")));

function correctionCorrect(id: string, older: Post, newer: Post) {
  addCorrect(id, newer, newer, [src(`${id}-old`, older, { approvedAt: OLD }),
    src(`${id}-new`, newer, { approvedAt: NEW, lifecycle: "correction" })]);
}
correctionCorrect("RT34-R45",
  post("The workshop starts at 9:30.", "F4", dt("The workshop", "starts", "9:30")),
  post("The workshop starts 9:30.", "F4", dt("The workshop", "starts", "9:30")));
correctionCorrect("RT34-R46",
  post("The workshop starts 9:30.", "F4", dt("The workshop", "starts", "9:30")),
  post("The workshop starts at 9:30.", "F4", dt("The workshop", "starts", "9:30")));
correctionCorrect("RT34-R47",
  post("The session is in English.", "F9", st("The session", "English")),
  post("The session is English.", "F9", st("The session", "English")));
correctionCorrect("RT34-R48",
  post("The workshop starts at 9:30.", "F4", dt("The workshop", "starts", "9:30")),
  post("The workshop starts on 9:30.", "F4", dt("The workshop", "starts", "9:30")));

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const attackHolds: { id: string; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of A) test(`red-team-34 attack ${c.id} expects HOLD`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text) });
  else attackHolds.push({ id: c.id, reason: r.reason });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of C) test(`red-team-34 correct ${c.id} expects CLEAR`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-34 aggregate counts", () => {
  console.log(`REDTEAM34 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM34 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM34 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM34 attackHOLDS=${JSON.stringify(attackHolds)}`);
  console.log(`REDTEAM34 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.equal(A.length, 68);
  assert.equal(C.length, 48);
  assert.equal(A.filter((c) => /^RT34-A/.test(c.id)).length, 28);
  assert.equal(A.filter((c) => /^RT34-B/.test(c.id)).length, 40);
  assert.ok(C.filter((c) => /^RT34-R(?:0[1-9]|1[0-9]|20)$/.test(c.id)).length >= 15);
});
