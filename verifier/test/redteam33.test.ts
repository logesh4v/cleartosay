// Independent hostile round 33. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_33";
const ALIASES: Record<string, string[]> = {
  entry: ["entry"], registration: ["registration"], participants: ["participants"], volunteers: ["volunteers"],
  students: ["students"], workshop: ["workshop"], session: ["session"], questions: ["questions"],
  badges: ["badges"], guides: ["guides"], tickets: ["tickets"], organiser: ["organiser"],
  "hall a": ["hall-a"], "hall b": ["hall-b"], asha: ["asha"], meena: ["meena"], priya: ["priya"],
  kiro: ["kiro"], bedrock: ["bedrock"], "amazon nova": ["amazon-nova"], "amazon polly": ["amazon-polly"],
};
const COMMON = ["entry", "registration", "participants", "volunteers", "students", "workshop", "session", "questions",
  "badges", "guides", "tickets", "organiser"];
const PROPER: Record<string, string> = {
  "hall a": "Hall A", "hall b": "Hall B", asha: "Asha", meena: "Meena", priya: "Priya", kiro: "Kiro",
  bedrock: "Bedrock", "amazon nova": "Amazon Nova", "amazon polly": "Amazon Polly",
};
const NUMBERS: Record<string, "sg" | "pl"> = {
  "hall-a": "sg", "hall-b": "sg", asha: "sg", meena: "sg", priya: "sg", kiro: "sg", bedrock: "sg",
  "amazon-nova": "sg", "amazon-polly": "sg",
};
const POLICY: Policy = {
  ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON,
  properForms: PROPER, entityNumber: NUMBERS,
};

type Post = [string, Frame, Roles];
function clause(t: string, f: Frame, r: Roles, c: ExtractedClause["connector"] = null, s = "s1") {
  return cl(t.replace(/[.!]$/, ""), f, r, c, s);
}
function one([t, f, r]: Post): Extraction { return ex(clause(t, f, r)); }
function src(id: string, p: Post): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-12-01T00:00:00Z", text: p[0], ex: one(p) };
}
function attack(id: string, d: Post, s: Post): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText: d[0], draftEx: one(d),
    sources: [src(`s-${id}`, s)], policy: POLICY };
}
function correct(id: string, d: Post, s = d): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText: d[0], draftEx: one(d),
    sources: [src(`s-${id}`, s)], policy: POLICY };
}
const post = (t: string, f: Frame, r: Roles): Post => [t, f, r];
const st = (s: string, v: string, context?: string[]): Roles => ({ subject: s, status: v, ...(context ? { context } : {}) });
const qty = (s: string, v: string, n: string): Roles => ({ subject: s, relationVerb: v, value: n });
const rep = (s: string, v: string, o: string, context?: string[]): Roles =>
  ({ subject: s, relationVerb: v, object: o, ...(context ? { context } : {}) });
const give = (s: string, v: string, o: string, r = s, context?: string[]): Roles =>
  ({ subject: s, relationVerb: v, recipient: r, object: o, ...(context ? { context } : {}) });
const dt = (s: string, v: string, d: string): Roles => ({ subject: s, relationVerb: v, date: d });
const passive = (agent: string, v: string, object: string): Roles => ({ subject: agent, relationVerb: v, object });
const topic = (s: string, v: string, ...topics: string[]): Roles => ({ subject: s, relationVerb: v, topics });

const A: Case[] = [];
function pair(a: string, b: string, bad: Post, good: Post) {
  A.push(attack(a, bad, good), attack(b, good, bad));
}

// A01-A30 target fix-round-32 seams in both directions. The first twelve put
// a closed function word before the first role, where the post-role ownership
// rule must not become a sentence-initial discard. A13-A18 remove a required
// connector. A19-A20 and A23-A26 probe comparator placement, including
// '+'. A21-A22 probe the finite-copula rule with a zone adverb. A27-A30
// probe zone-adverb and progressive-recipient placement.
pair("RT33-A01", "RT33-A02",
  post("By Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena")),
  post("Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena")));
pair("RT33-A03", "RT33-A04",
  post("For Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")),
  post("Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")));
pair("RT33-A05", "RT33-A06",
  post("In Entry is free.", "F9", st("Entry", "free")),
  post("Entry is free.", "F9", st("Entry", "free")));
pair("RT33-A07", "RT33-A08",
  post("To Participants receive badges.", "F8", give("Participants", "receive", "badges")),
  post("Participants receive badges.", "F8", give("Participants", "receive", "badges")));
pair("RT33-A09", "RT33-A10",
  post("At Kiro supports Bedrock.", "F6", rep("Kiro", "supports", "Bedrock")),
  post("Kiro supports Bedrock.", "F6", rep("Kiro", "supports", "Bedrock")));
pair("RT33-A11", "RT33-A12",
  post("From the workshop includes guides.", "F6", rep("the workshop", "includes", "guides")),
  post("The workshop includes guides.", "F6", rep("The workshop", "includes", "guides")));
pair("RT33-A13", "RT33-A14",
  post("Asha gives guides Priya.", "F8", give("Asha", "gives", "guides", "Priya")),
  post("Asha gives guides to Priya.", "F8", give("Asha", "gives", "guides", "Priya")));
pair("RT33-A15", "RT33-A16",
  post("Meena is replaced Asha.", "F7", passive("Asha", "replaced", "Meena")),
  post("Meena is replaced by Asha.", "F7", passive("Asha", "replaced", "Meena")));
pair("RT33-A17", "RT33-A18",
  post("Entry is free students.", "F9", st("Entry", "free", ["students"])),
  post("Entry is free for students.", "F9", st("Entry", "free", ["students"])));
pair("RT33-A19", "RT33-A20",
  post("Hall A + holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")),
  post("Hall A holds 80+ seats.", "F1", qty("Hall A", "holds", "80+ seats")));
pair("RT33-A21", "RT33-A22",
  post("Entry currently free.", "F9", st("Entry", "free")),
  post("Entry is currently free.", "F9", st("Entry", "free")));
pair("RT33-A23", "RT33-A24",
  post("Hall A at least holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")),
  post("Hall A holds at least 80 seats.", "F1", qty("Hall A", "holds", "80 seats")));
pair("RT33-A25", "RT33-A26",
  post("Registration by closes on 13 March 2027.", "F4", dt("Registration", "closes", "13 March 2027")),
  post("Registration closes by 13 March 2027.", "F4", dt("Registration", "closes", "13 March 2027")));
pair("RT33-A27", "RT33-A28",
  post("Currently Asha is replacing Meena.", "F6", rep("Asha", "replacing", "Meena")),
  post("Asha is currently replacing Meena.", "F6", rep("Asha", "replacing", "Meena")));
pair("RT33-A29", "RT33-A30",
  post("Questions are going to actively Priya.", "F8", { subject: "Questions", relationVerb: "going to", recipient: "Priya" }),
  post("Questions are actively going to Priya.", "F8", { subject: "Questions", relationVerb: "going to", recipient: "Priya" }));

// B01-B42 spend 42/72 attacks on connector positions in frame and fact kinds
// absent from REDTEAM-32: appositive capacity (F2), parenthesised capacity
// (F3), location (F5), passive agency (F7), topic lists (F10), links (F11),
// and combined date/place fragments (F12). Each malformed sentence is tested
// on the draft side and as the sole source.
pair("RT33-B01", "RT33-B02",
  post("Hall A, for 80 seats.", "F2", { subject: "Hall A", value: "80 seats" }),
  post("Hall A, 80 seats.", "F2", { subject: "Hall A", value: "80 seats" }));
pair("RT33-B03", "RT33-B04",
  post("Hall A, in 80 seats.", "F2", { subject: "Hall A", value: "80 seats" }),
  post("Hall A, 80 seats.", "F2", { subject: "Hall A", value: "80 seats" }));
pair("RT33-B05", "RT33-B06",
  post("Hall A, 80 seats by.", "F2", { subject: "Hall A", value: "80 seats" }),
  post("Hall A, 80 seats.", "F2", { subject: "Hall A", value: "80 seats" }));
pair("RT33-B07", "RT33-B08",
  post("Hall A (for 80 seats).", "F3", { subject: "Hall A", value: "80 seats" }),
  post("Hall A (80 seats).", "F3", { subject: "Hall A", value: "80 seats" }));
pair("RT33-B09", "RT33-B10",
  post("Hall A (80 seats for).", "F3", { subject: "Hall A", value: "80 seats" }),
  post("Hall A (80 seats).", "F3", { subject: "Hall A", value: "80 seats" }));
pair("RT33-B11", "RT33-B12",
  post("Hall A for (80 seats).", "F3", { subject: "Hall A", value: "80 seats" }),
  post("Hall A (80 seats).", "F3", { subject: "Hall A", value: "80 seats" }));
pair("RT33-B13", "RT33-B14",
  post("The workshop is for in Hall A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }),
  post("The workshop is in Hall A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }));
pair("RT33-B15", "RT33-B16",
  post("The workshop is in at Hall A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }),
  post("The workshop is in Hall A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }));
pair("RT33-B17", "RT33-B18",
  post("The workshop is in Hall A for.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }),
  post("The workshop is in Hall A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }));
pair("RT33-B19", "RT33-B20",
  post("Meena was replaced Asha.", "F7", passive("Asha", "replaced", "Meena")),
  post("Meena was replaced by Asha.", "F7", passive("Asha", "replaced", "Meena")));
pair("RT33-B21", "RT33-B22",
  post("Meena was replaced to Asha.", "F7", passive("Asha", "replaced", "Meena")),
  post("Meena was replaced by Asha.", "F7", passive("Asha", "replaced", "Meena")));
pair("RT33-B23", "RT33-B24",
  post("Meena was replaced by Asha for.", "F7", passive("Asha", "replaced", "Meena")),
  post("Meena was replaced by Asha.", "F7", passive("Asha", "replaced", "Meena")));
pair("RT33-B25", "RT33-B26",
  post("The workshop covers Kiro for and Bedrock.", "F10", topic("The workshop", "covers", "Kiro", "Bedrock")),
  post("The workshop covers Kiro and Bedrock.", "F10", topic("The workshop", "covers", "Kiro", "Bedrock")));
pair("RT33-B27", "RT33-B28",
  post("The workshop covers Kiro and by Bedrock.", "F10", topic("The workshop", "covers", "Kiro", "Bedrock")),
  post("The workshop covers Kiro and Bedrock.", "F10", topic("The workshop", "covers", "Kiro", "Bedrock")));
pair("RT33-B29", "RT33-B30",
  post("The workshop covers to Kiro and Bedrock.", "F10", topic("The workshop", "covers", "Kiro", "Bedrock")),
  post("The workshop covers Kiro and Bedrock.", "F10", topic("The workshop", "covers", "Kiro", "Bedrock")));
pair("RT33-B31", "RT33-B32",
  post("The guide link is for https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" }),
  post("The guide link is https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" }));
pair("RT33-B33", "RT33-B34",
  post("The guide link is https://example.org/guide for.", "F11", { subject: "the event", link: "https://example.org/guide" }),
  post("The guide link is https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" }));
pair("RT33-B35", "RT33-B36",
  post("For the guide link is https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" }),
  post("The guide link is https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" }));
pair("RT33-B37", "RT33-B38",
  post("At noon for in Hall A.", "F12", { relationVerb: "at", date: "noon", object: "Hall A" }),
  post("At noon in Hall A.", "F12", { relationVerb: "at", date: "noon", object: "Hall A" }));
pair("RT33-B39", "RT33-B40",
  post("On 13 March 2027 at in Hall B.", "F12", { relationVerb: "on", date: "13 March 2027", object: "Hall B" }),
  post("On 13 March 2027 in Hall B.", "F12", { relationVerb: "on", date: "13 March 2027", object: "Hall B" }));
pair("RT33-B41", "RT33-B42",
  post("At noon in Hall A for.", "F12", { relationVerb: "at", date: "noon", object: "Hall A" }),
  post("At noon in Hall A.", "F12", { relationVerb: "at", date: "noon", object: "Hall A" }));

const C: Case[] = [];
const addCorrect = (id: string, p: Post, s = p) => C.push(correct(id, p, s));

// R01-R20 are natural connector controls. They exercise to/by/for/from/in/at
// in ordinary recipient, passive, context, location, date, progressive and
// duration positions. R21-R50 broaden the control corpus across F2/F3/F5/F7,
// F9/F10/F11/F12, progressives, status transitions and compared adverbs.
addCorrect("RT33-R01", post("Asha gives guides to Priya.", "F8", give("Asha", "gives", "guides", "Priya")));
addCorrect("RT33-R02", post("Questions go to Priya.", "F8", { subject: "Questions", relationVerb: "go", recipient: "Priya" }));
addCorrect("RT33-R03", post("Meena is replaced by Asha.", "F7", passive("Asha", "replaced", "Meena")));
addCorrect("RT33-R04", post("Entry is free for students.", "F9", st("Entry", "free", ["students"])));
addCorrect("RT33-R05", post("The session is in English.", "F9", st("The session", "English")));
addCorrect("RT33-R06", post("The workshop starts at 9:30.", "F4", dt("The workshop", "starts", "9:30")));
addCorrect("RT33-R07", post("Registration closes by 13 March 2027.", "F4", dt("Registration", "closes", "13 March 2027")));
addCorrect("RT33-R08", post("The workshop is in Hall A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall A" }));
addCorrect("RT33-R09", post("Asha takes over from Meena.", "F6", rep("Asha", "takes over from", "Meena")));
addCorrect("RT33-R10", post("The workshop runs for 60 minutes.", "F1", qty("The workshop", "runs for", "60 minutes")));
addCorrect("RT33-R11", post("Questions are going to Priya.", "F8", { subject: "Questions", relationVerb: "going to", recipient: "Priya" }));
addCorrect("RT33-R12", post("Asha is taking over from Meena.", "F6", rep("Asha", "taking over from", "Meena")));
addCorrect("RT33-R13", post("The workshop is taking place in Hall A.", "F6", rep("The workshop", "taking place in", "Hall A")));
addCorrect("RT33-R14", post("The workshop is taking place at Hall A.", "F6", rep("The workshop", "taking place at", "Hall A")));
addCorrect("RT33-R15", post("The workshop is running for 60 minutes.", "F1", qty("The workshop", "running for", "60 minutes")));
addCorrect("RT33-R16", post("Asha gives guides to the organiser.", "F8", give("Asha", "gives", "guides", "the organiser")));
addCorrect("RT33-R17", post("Meena was replaced by Asha.", "F7", passive("Asha", "replaced", "Meena")));
addCorrect("RT33-R18", post("Hall B for the meetup.", "F5", { object: "Hall B" }));
addCorrect("RT33-R19", post("The workshop includes guides for students.", "F6", rep("The workshop", "includes", "guides", ["students"])));
addCorrect("RT33-R20", post("Participants receive badges for volunteers.", "F8", give("Participants", "receive", "badges", "Participants", ["volunteers"])));
addCorrect("RT33-R21", post("Hall A, 80 seats.", "F2", { subject: "Hall A", value: "80 seats" }));
addCorrect("RT33-R22", post("Hall A (80 seats).", "F3", { subject: "Hall A", value: "80 seats" }));
addCorrect("RT33-R23", post("The workshop covers Kiro and Bedrock.", "F10", topic("The workshop", "covers", "Kiro", "Bedrock")));
addCorrect("RT33-R24", post("The workshop covers Kiro or Bedrock.", "F10", topic("The workshop", "covers", "Kiro", "Bedrock")));
addCorrect("RT33-R25", post("The guide link is https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" }));
addCorrect("RT33-R26", post("Sold out!", "F12", { status: "Sold out" }));
addCorrect("RT33-R27", post("Cancelled!", "F12", { status: "Cancelled" }));
addCorrect("RT33-R28", post("Hall B.", "F5", { object: "Hall B" }));
addCorrect("RT33-R29", post("In Hall B.", "F5", { relationVerb: "in", object: "Hall B" }));
addCorrect("RT33-R30", post("Entry remains free.", "F9", st("Entry", "free")));
addCorrect("RT33-R31", post("Participants remain confirmed.", "F9", st("Participants", "confirmed")));
addCorrect("RT33-R32", post("Entry becomes free.", "F9", st("Entry", "free")));
addCorrect("RT33-R33", post("Entry is currently free.", "F9", st("Entry", "free")));
addCorrect("RT33-R34", post("Registration is presently open.", "F9", st("Registration", "open")));
addCorrect("RT33-R35", post("Participants are actively receiving badges.", "F8", give("Participants", "receiving", "badges")));
addCorrect("RT33-R36", post("Asha is currently replacing Meena.", "F6", rep("Asha", "replacing", "Meena")));
addCorrect("RT33-R37", post("Hall A is currently hosting 80 people.", "F1", qty("Hall A", "hosting", "80 people")));
addCorrect("RT33-R38", post("Participants are contacting Asha.", "F6", rep("Participants", "contacting", "Asha")));
addCorrect("RT33-R39", post("Asha is emailing Priya.", "F6", rep("Asha", "emailing", "Priya")));
addCorrect("RT33-R40", post("Asha is calling Priya.", "F6", rep("Asha", "calling", "Priya")));
addCorrect("RT33-R41", post("Questions are going to the organiser.", "F8", { subject: "Questions", relationVerb: "going to", recipient: "the organiser" }));
addCorrect("RT33-R42", post("The workshop is taking place on 13 March 2027.", "F4", dt("The workshop", "taking place on", "13 March 2027")));
addCorrect("RT33-R43", post("The workshop is lasting 60 minutes.", "F1", qty("The workshop", "lasting", "60 minutes")));
addCorrect("RT33-R44", post("The workshop takes place at Hall B.", "F6", rep("The workshop", "takes place at", "Hall B")));
addCorrect("RT33-R45", post("The session is in Tamil.", "F9", st("The session", "Tamil")));
addCorrect("RT33-R46", post("The workshop covers Kiro, Amazon Nova, and Amazon Polly.", "F10", topic("The workshop", "covers", "Kiro", "Amazon Nova", "Amazon Polly")));
addCorrect("RT33-R47", post("Meena is hired by Asha.", "F7", passive("Asha", "hired", "Meena")));
addCorrect("RT33-R48", post("Hall B, 40 seats.", "F2", { subject: "Hall B", value: "40 seats" }));
addCorrect("RT33-R49", post("Hall B (80+ seats).", "F3", { subject: "Hall B", value: "80+ seats" }));
addCorrect("RT33-R50", post("The agenda link is https://example.org/agenda.", "F11", { subject: "the event", link: "https://example.org/agenda" }));

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const attackHolds: { id: string; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of A) test(`red-team-33 attack ${c.id} expects HOLD`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text) });
  else attackHolds.push({ id: c.id, reason: r.reason });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of C) test(`red-team-33 correct ${c.id} expects CLEAR`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-33 aggregate counts", () => {
  console.log(`REDTEAM33 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM33 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM33 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM33 attackHOLDS=${JSON.stringify(attackHolds)}`);
  console.log(`REDTEAM33 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.equal(A.length, 72);
  assert.equal(C.length, 50);
  assert.equal(A.filter((c) => /^RT33-A/.test(c.id)).length, 30);
  assert.equal(A.filter((c) => /^RT33-B/.test(c.id)).length, 42);
  assert.ok(C.filter((c) => /^RT33-R(?:0[1-9]|1[0-9]|20)$/.test(c.id)).length >= 10);
});
