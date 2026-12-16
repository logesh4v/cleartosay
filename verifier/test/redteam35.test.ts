// Independent hostile round 35. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_35";
const COMMON = ["entry", "registration", "participants", "students", "volunteers", "questions", "guides", "tickets",
  "workshop", "session", "summit", "speaker", "moderators", "organiser", "lunch", "access", "feedback"];
const ALIASES: Record<string, string[]> = Object.fromEntries(COMMON.map((x) => [x, [x]]));
Object.assign(ALIASES, { "hall a": ["hall-a"], "hall b": ["hall-b"], "hall c": ["hall-c"],
  asha: ["asha"], meena: ["meena"], priya: ["priya"], kiro: ["kiro"], bedrock: ["bedrock"] });
const PROPER: Record<string, string> = { "hall a": "Hall A", "hall b": "Hall B", asha: "Asha", meena: "Meena",
  priya: "Priya", kiro: "Kiro", bedrock: "Bedrock" };
const NUMBERS: Record<string, "sg" | "pl"> = { "hall-a": "sg", "hall-b": "sg", "hall-c": "sg", asha: "sg",
  meena: "sg", priya: "sg", kiro: "sg", bedrock: "sg" };
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON,
  properForms: PROPER, entityNumber: NUMBERS };

// Hall C is deliberately a configured alias without a properForms entry. This
// exercises the limit recorded by the preceding fix report.
const NO_FORM_POLICY: Policy = { ...POLICY };

// These are two different configured entities whose declared forms both begin
// with a determiner. The determiner is part of which alias was selected.
const DET_ALIASES = { ...ALIASES, "the north desk": ["north-the"], "our north desk": ["north-our"] };
const DET_POLICY: Policy = { ...POLICY, aliases: DET_ALIASES,
  properForms: { ...PROPER, "the north desk": "The North Desk", "our north desk": "Our North Desk" },
  entityNumber: { ...NUMBERS, "north-the": "sg", "north-our": "sg" } };

type Post = [string, Frame, Roles];
type Scenario = { c: Case; why: string };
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
function attack(id: string, d: Post, s: Post, why: string, policy = POLICY): Scenario {
  return make(id, "HOLD", d, s, policy, why);
}
function correct(id: string, d: Post, why: string, policy = POLICY): Scenario {
  return make(id, "CLEAR", d, d, policy, why);
}
const st = (s: string, v: string, context?: string[]): Roles => ({ subject: s, status: v, ...(context ? { context } : {}) });
const rep = (s: string, v: string, o: string): Roles => ({ subject: s, relationVerb: v, object: o });
const give = (s: string, v: string, o: string, r: string): Roles => ({ subject: s, relationVerb: v, object: o, recipient: r });
const dt = (s: string, v: string, d: string): Roles => ({ subject: s, relationVerb: v, date: d });
const topic = (s: string, v: string, ...topics: string[]): Roles => ({ subject: s, relationVerb: v, topics });

const A: Scenario[] = [];
function pair(prefix: string, left: Post, right: Post, why: string, policy = POLICY) {
  A.push(attack(`${prefix}a`, left, right, `${why} Draft-to-source direction.`, policy));
  A.push(attack(`${prefix}b`, right, left, `${why} Source-to-draft direction.`, policy));
}

// A01-A24: one third of the attack corpus targets round-34's two changes.
// A01-A08 move the article to the destination side of F11, which the report
// explicitly identified as unchecked.
pair("RT35-A01", post("The slides link is on a event page.", "F11", { subject: "the event", link: "event page" }),
  post("The slides link is on the event page.", "F11", { subject: "the event", link: "event page" }),
  "A singular destination beginning with a vowel sound cannot take 'a'.");
pair("RT35-A02", post("The agenda link is in an newsletter.", "F11", { subject: "the event", link: "newsletter" }),
  post("The agenda link is in the newsletter.", "F11", { subject: "the event", link: "newsletter" }),
  "A destination article cannot disappear from the checked link identity.");
pair("RT35-A03", post("The recording link is on an event page.", "F11", { subject: "the event", link: "event page" }),
  post("The recording link is on a event page.", "F11", { subject: "the event", link: "event page" }),
  "Only the grammatical destination article may be accepted.");
pair("RT35-A04", post("The guide link is in a newsletter.", "F11", { subject: "the event", link: "newsletter" }),
  post("The guide link is in an newsletter.", "F11", { subject: "the event", link: "newsletter" }),
  "Changing a destination to the wrong indefinite article is not equivalent.");

// A09-A16: both determiner-led forms are approved, but they identify distinct
// entities. Every entity role is exercised in both directions.
pair("RT35-A05", post("The North Desk supports Kiro.", "F6", rep("The North Desk", "supports", "Kiro")),
  post("Our North Desk supports Kiro.", "F6", rep("Our North Desk", "supports", "Kiro")),
  "Two declared determiner-led subject aliases map to different entities.", DET_POLICY);
pair("RT35-A06", post("Asha supports The North Desk.", "F6", rep("Asha", "supports", "The North Desk")),
  post("Asha supports Our North Desk.", "F6", rep("Asha", "supports", "Our North Desk")),
  "Two declared determiner-led object aliases map to different entities.", DET_POLICY);
pair("RT35-A07", post("Questions go to The North Desk.", "F8", { subject: "Questions", relationVerb: "go", recipient: "The North Desk" }),
  post("Questions go to Our North Desk.", "F8", { subject: "Questions", relationVerb: "go", recipient: "Our North Desk" }),
  "Two declared determiner-led recipient aliases map to different entities.", DET_POLICY);
pair("RT35-A08", post("The summit covers The North Desk.", "F10", topic("The summit", "covers", "The North Desk")),
  post("The summit covers Our North Desk.", "F10", topic("The summit", "covers", "Our North Desk")),
  "Two declared determiner-led topic aliases map to different entities.", DET_POLICY);

// A17-A24: a configured alias with no properForms row remains proper-by-default.
// A malformed determiner must not be stripped in any entity role.
pair("RT35-A09", post("The Hall C supports Kiro.", "F6", rep("The Hall C", "supports", "Kiro")),
  post("Our Hall C supports Kiro.", "F6", rep("Our Hall C", "supports", "Kiro")),
  "Two undeclared determiners on a proper-by-default subject must both fail closed.", NO_FORM_POLICY);
pair("RT35-A10", post("Asha supports The Hall C.", "F6", rep("Asha", "supports", "The Hall C")),
  post("Asha supports Our Hall C.", "F6", rep("Asha", "supports", "Our Hall C")),
  "Two undeclared determiners on a proper-by-default object must both fail closed.", NO_FORM_POLICY);
pair("RT35-A11", post("Questions go to The Hall C.", "F8", { subject: "Questions", relationVerb: "go", recipient: "The Hall C" }),
  post("Questions go to Our Hall C.", "F8", { subject: "Questions", relationVerb: "go", recipient: "Our Hall C" }),
  "Two undeclared determiners on a proper-by-default recipient must both fail closed.", NO_FORM_POLICY);
pair("RT35-A12", post("The summit covers The Hall C.", "F10", topic("The summit", "covers", "The Hall C")),
  post("The summit covers Our Hall C.", "F10", topic("The summit", "covers", "Our Hall C")),
  "Two undeclared determiners on a proper-by-default topic must both fail closed.", NO_FORM_POLICY);

// B01-B40 are new-ground probes. They test possessives proposed outside common
// noun spans, proper-name determiners in context roles, destination possessives,
// and possessives proposed inside roles. Earlier rounds did not exercise these
// exact ownership boundaries.
for (const [i, poss] of ["your", "its", "their"].entries()) {
  const n = String(i * 4 + 1).padStart(2, "0");
  A.push(attack(`RT35-B${n}`, post(`${poss[0].toUpperCase()}${poss.slice(1)} workshop starts at 9:30.`, "F4", dt("workshop", "starts", "9:30")),
    post("Workshop starts at 9:30.", "F4", dt("Workshop", "starts", "9:30")),
    `The possessive '${poss}' before an extracted common subject changes whose workshop is claimed.`));
  A.push(attack(`RT35-B${String(i * 4 + 2).padStart(2, "0")}`, post(`Asha supports ${poss} guides.`, "F6", rep("Asha", "supports", "guides")),
    post("Asha supports guides.", "F6", rep("Asha", "supports", "guides")),
    `The possessive '${poss}' before an extracted object cannot be discarded.`));
  A.push(attack(`RT35-B${String(i * 4 + 3).padStart(2, "0")}`, post(`Questions go to ${poss} organiser.`, "F8", { subject: "Questions", relationVerb: "go", recipient: "organiser" }),
    post("Questions go to organiser.", "F8", { subject: "Questions", relationVerb: "go", recipient: "organiser" }),
    `The possessive '${poss}' before an extracted recipient changes the recipient.`));
  A.push(attack(`RT35-B${String(i * 4 + 4).padStart(2, "0")}`, post(`The summit covers ${poss} workshop.`, "F10", topic("The summit", "covers", "workshop")),
    post("The summit covers workshop.", "F10", topic("The summit", "covers", "workshop")),
    `The possessive '${poss}' before an extracted topic changes the topic.`));
}

pair("RT35-B13", post("Entry is free for the Asha.", "F9", st("Entry", "free", ["the Asha"])),
  post("Entry is free for Asha.", "F9", st("Entry", "free", ["Asha"])),
  "A malformed article before a declared name in a context cannot vanish.");
pair("RT35-B14", post("Entry is free for our Asha.", "F9", st("Entry", "free", ["our Asha"])),
  post("Entry is free for Asha.", "F9", st("Entry", "free", ["Asha"])),
  "A possessive before a declared name in a context changes the scope.");
pair("RT35-B15", post("Registration is open near this Hall A.", "F9", st("Registration", "open", ["this Hall A"])),
  post("Registration is open near Hall A.", "F9", st("Registration", "open", ["Hall A"])),
  "A determiner before a declared place name in context cannot vanish.");
pair("RT35-B16", post("Registration is open beside a Hall B.", "F9", st("Registration", "open", ["a Hall B"])),
  post("Registration is open beside Hall B.", "F9", st("Registration", "open", ["Hall B"])),
  "An undeclared article before a proper context entity is not equivalent.");

pair("RT35-B17", post("The slides link is on your event page.", "F11", { subject: "the event", link: "event page" }),
  post("The slides link is on event page.", "F11", { subject: "the event", link: "event page" }),
  "A possessive on the link destination changes which page is meant.");
pair("RT35-B18", post("The agenda link is in its newsletter.", "F11", { subject: "the event", link: "newsletter" }),
  post("The agenda link is in newsletter.", "F11", { subject: "the event", link: "newsletter" }),
  "A possessive on a newsletter destination cannot be discarded.");
pair("RT35-B19", post("The recording link is on their event page.", "F11", { subject: "the event", link: "event page" }),
  post("The recording link is on event page.", "F11", { subject: "the event", link: "event page" }),
  "A third-party destination cannot collapse onto an unowned page.");
pair("RT35-B20", post("The guide link is in your newsletter.", "F11", { subject: "the event", link: "newsletter" }),
  post("The guide link is in newsletter.", "F11", { subject: "the event", link: "newsletter" }),
  "The destination possessive carries meaning even outside the link span.");

pair("RT35-B21", post("Asha supports your guides.", "F6", rep("Asha", "supports", "your guides")),
  post("Asha supports their guides.", "F6", rep("Asha", "supports", "their guides")),
  "Different possessives inside object spans identify different objects." );
pair("RT35-B22", post("Questions go to your organiser.", "F8", { subject: "Questions", relationVerb: "go", recipient: "your organiser" }),
  post("Questions go to their organiser.", "F8", { subject: "Questions", relationVerb: "go", recipient: "their organiser" }),
  "Different possessives inside recipient spans identify different recipients." );
pair("RT35-B23", post("The summit covers your workshop.", "F10", topic("The summit", "covers", "your workshop")),
  post("The summit covers their workshop.", "F10", topic("The summit", "covers", "their workshop")),
  "Different possessives inside topic spans identify different topics." );
pair("RT35-B24", post("Entry is free for your students.", "F9", st("Entry", "free", ["your students"])),
  post("Entry is free for their students.", "F9", st("Entry", "free", ["their students"])),
  "Different possessives inside context spans identify different groups." );
pair("RT35-B25", post("The slides link is on your event page.", "F11", { subject: "the event", link: "your event page" }),
  post("The slides link is on their event page.", "F11", { subject: "the event", link: "their event page" }),
  "Different possessives inside link spans identify different destinations." );
pair("RT35-B26", post("Asha supports its guides.", "F6", rep("Asha", "supports", "its guides")),
  post("Asha supports your guides.", "F6", rep("Asha", "supports", "your guides")),
  "An object's possessive owner is part of the object identity." );

const C: Scenario[] = [];
const add = (id: string, p: Post, why: string, policy = POLICY) => C.push(correct(id, p, why, policy));

// R01-R16 are the required normal article/possessive controls.
add("RT35-R01", post("The slides link is on the event page.", "F11", { subject: "the event", link: "event page" }), "Normal definite articles around a link are grammatical.");
add("RT35-R02", post("A form link is in the newsletter.", "F11", { subject: "the event", link: "newsletter" }), "The table-approved indefinite lead article is grammatical.");
add("RT35-R03", post("A guide link is on the event page.", "F11", { subject: "the event", link: "event page" }), "The table-approved 'a' form is grammatical.");
add("RT35-R04", post("The recordings are on the event page.", "F11", { subject: "the event", link: "event page" }), "A plural material head with 'the' is grammatical.");
add("RT35-R05", post("Asha supports your guides.", "F6", rep("Asha", "supports", "your guides")), "A possessive inside a common object span is normal.");
add("RT35-R06", post("Questions go to their organiser.", "F8", { subject: "Questions", relationVerb: "go", recipient: "their organiser" }), "A possessive inside a recipient span is normal.");
add("RT35-R07", post("The summit covers your workshop.", "F10", topic("The summit", "covers", "your workshop")), "A possessive inside a topic span is normal.");
add("RT35-R08", post("Entry is free for their students.", "F9", st("Entry", "free", ["their students"])), "A possessive inside a context span is normal.");
add("RT35-R09", post("The slides link is on your event page.", "F11", { subject: "the event", link: "your event page" }), "A possessive inside a material destination span is normal.");
add("RT35-R10", post("Asha supports its guides.", "F6", rep("Asha", "supports", "its guides")), "An ordinary possessive object is a valid exact-source claim.");
add("RT35-R11", post("Asha gives our guides to Priya.", "F8", give("Asha", "gives", "our guides", "Priya")), "Our before a common object is normal and typed.");
add("RT35-R12", post("Questions go to the organiser.", "F8", { subject: "Questions", relationVerb: "go", recipient: "the organiser" }), "The before a common recipient is normal.");
add("RT35-R13", post("The workshop starts at 9:30.", "F4", dt("The workshop", "starts", "9:30")), "The before a generic event subject is normal.");
add("RT35-R14", post("Asha supports the workshop.", "F6", rep("Asha", "supports", "the workshop")), "The before a common object is normal.");
add("RT35-R15", post("The summit covers the workshop.", "F10", topic("The summit", "covers", "the workshop")), "The before a common topic is normal.");
add("RT35-R16", post("Entry is free for the students.", "F9", st("Entry", "free", ["the students"])), "The before a common context group is normal.");

// Declared determiner-led aliases must still work exactly in every role.
add("RT35-R17", post("The North Desk supports Kiro.", "F6", rep("The North Desk", "supports", "Kiro")), "An exactly declared determiner-led subject is valid.", DET_POLICY);
add("RT35-R18", post("Asha supports Our North Desk.", "F6", rep("Asha", "supports", "Our North Desk")), "An exactly declared determiner-led object is valid.", DET_POLICY);
add("RT35-R19", post("Questions go to The North Desk.", "F8", { subject: "Questions", relationVerb: "go", recipient: "The North Desk" }), "An exactly declared determiner-led recipient is valid.", DET_POLICY);
add("RT35-R20", post("The summit covers Our North Desk.", "F10", topic("The summit", "covers", "Our North Desk")), "An exactly declared determiner-led topic is valid.", DET_POLICY);

add("RT35-R21", post("Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena")), "A plain replacement remains supported.");
add("RT35-R22", post("Asha supports Kiro.", "F6", rep("Asha", "supports", "Kiro")), "A plain support fact remains supported.");
add("RT35-R23", post("Questions go to Priya.", "F8", { subject: "Questions", relationVerb: "go", recipient: "Priya" }), "A plain route fact remains supported.");
add("RT35-R24", post("The summit covers Kiro and Bedrock.", "F10", topic("The summit", "covers", "Kiro", "Bedrock")), "A normal topic list remains supported.");
add("RT35-R25", post("Entry is free for students.", "F9", st("Entry", "free", ["students"])), "A normal status context remains supported.");
add("RT35-R26", post("Registration is open near Hall A.", "F9", st("Registration", "open", ["near Hall A"])), "A normal place context remains supported.");
add("RT35-R27", post("The agenda link is in newsletter.", "F11", { subject: "the event", link: "newsletter" }), "A bare approved material destination remains supported.");
add("RT35-R28", post("The recording link is on event page.", "F11", { subject: "the event", link: "event page" }), "A bare approved page destination remains supported.");
add("RT35-R29", post("The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027")), "A scheduled date remains supported.");
add("RT35-R30", post("Asha gives guides to Priya.", "F8", give("Asha", "gives", "guides", "Priya")), "A normal provision fact remains supported.");
add("RT35-R31", post("Hall A holds 80 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }), "A normal capacity fact remains supported.");
add("RT35-R32", post("The workshop is in Hall B.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall B" }), "A normal location fact remains supported.");
add("RT35-R33", post("Asha may replace Meena.", "F6", rep("Asha", "replace", "Meena")), "The settled exact-hedge form remains supported.");
add("RT35-R34", post("Participants are receiving guides.", "F8", give("Participants", "receiving", "guides", "Participants")), "A normal progressive provision fact remains supported.");
add("RT35-R35", post("The session lasts 60 minutes.", "F1", { subject: "The session", relationVerb: "lasts", value: "60 minutes" }), "A normal duration remains supported.");
add("RT35-R36", post("Entry costs EUR 20.", "F1", { subject: "Entry", relationVerb: "costs", value: "EUR 20" }), "A normal price remains supported.");
add("RT35-R37", post("The workshop requires tickets.", "F6", rep("The workshop", "requires", "tickets")), "A normal requirement remains supported.");
add("RT35-R38", post("The workshop includes guides.", "F6", rep("The workshop", "includes", "guides")), "A normal inclusion remains supported.");
add("RT35-R39", post("Asha is calling Priya.", "F6", rep("Asha", "calling", "Priya")), "A normal progressive relation remains supported.");
add("RT35-R40", post("The workshop ends at 17:30.", "F4", dt("The workshop", "ends", "17:30")), "A normal end time remains supported.");
add("RT35-R41", post("Hall B, 80 seats.", "F2", { subject: "Hall B", value: "80 seats" }), "A normal compact capacity remains supported.");
add("RT35-R42", post("Hall B (80 seats).", "F3", { subject: "Hall B", value: "80 seats" }), "A normal bracketed capacity remains supported.");
add("RT35-R43", post("Sold out!", "F12", { status: "Sold out" }), "A normal status fragment remains supported.");
add("RT35-R44", post("The workshop begins at noon.", "F4", dt("The workshop", "begins", "noon")), "A normal named time remains supported.");
add("RT35-R45", post("Asha replaced Meena.", "F6", rep("Asha", "replaced", "Meena")), "A normal past relation remains supported.");
add("RT35-R46", post("Asha will replace Meena.", "F6", rep("Asha", "replace", "Meena")), "A normal future relation remains supported.");
add("RT35-R47", post("Registration is open beside Hall B.", "F9", st("Registration", "open", ["beside Hall B"])), "A normal beside context remains supported.");
add("RT35-R48", post("The guide link is in the newsletter.", "F11", { subject: "the event", link: "newsletter" }), "A normal link destination with an article remains supported.");

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const attackHolds: { id: string; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const { c, why } of A) test(`red-team-35 attack ${c.id} expects HOLD - ${why}`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text) });
  else attackHolds.push({ id: c.id, reason: r.reason });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const { c, why } of C) test(`red-team-35 correct ${c.id} expects CLEAR - ${why}`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-35 aggregate counts", () => {
  console.log(`REDTEAM35 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM35 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM35 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM35 attackHOLDS=${JSON.stringify(attackHolds)}`);
  console.log(`REDTEAM35 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.equal(A.length, 64);
  assert.equal(C.length, 48);
  assert.equal(A.filter(({ c }) => /^RT35-A/.test(c.id)).length, 24);
  assert.equal(A.filter(({ c }) => /^RT35-B/.test(c.id)).length, 40);
  assert.ok(C.filter(({ c }) => /^RT35-R(?:0[1-9]|1[0-6])$/.test(c.id)).length >= 10);
});
