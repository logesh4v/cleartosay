// Independent hostile round 8. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_REDTEAM_8";
const OTHER = "E_REDTEAM_8_OTHER";
const TAGS = ["DevDay", "AWSCommunity", "Agenda", "KiroCrew", "Madurai", "devday"];
const POLICY = defaultPolicy({
  aliases: {
    attendees: ["attendees"], participants: ["participants"], speakers: ["speakers"],
    volunteers: ["volunteers"], registration: ["registration"], entry: ["entry"],
    tickets: ["tickets"], "hall a": ["hall a"], "hall b": ["hall b"],
    "the workshop": ["the workshop"], "the conference": ["the conference"],
  },
  hashtags: { [E]: TAGS, [OTHER]: ["OtherEvent"] },
});
const NO_TAG_POLICY = defaultPolicy({ aliases: POLICY.aliases });

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null) {
  return cl(text.replace(/\.$/, ""), frame, roles, connector);
}
function one(text: string, frame: Frame, roles: Roles): Extraction {
  return ex(clause(text, frame, roles));
}
function source(id: string, text: string, extraction: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-06-01T00:00:00Z", text, ex: extraction, ...extra };
}
function attack(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[], policy = POLICY): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy };
}
function correct(id: string, draftText: string, draftEx: Extraction, sourceText = draftText, sourceEx = draftEx, sources?: SrcSpec[], policy = POLICY): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx,
    sources: sources ?? [source(`src-${id}`, sourceText, sourceEx)], policy };
}

const snacks = (text = "The workshop includes snacks.") => one(text, "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" });
const SNACKS = snacks();
const SNACK_SOURCE = source("snacks-8", "The workshop includes snacks.", SNACKS);
const ENTRY_FREE = one("Entry is free.", "F9", { subject: "Entry", status: "free" });
const REG_OPEN = one("Registration is open.", "F9", { subject: "Registration", status: "open" });
const HALL_80 = one("Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" });
const DATE = one("The workshop is on 14 June 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "14 June 2027" });
const RECEIVE = one("Participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" });
const ATTACKS: Case[] = [];

// A. Exact hashtag allowlist boundaries, confusables, event scope, and clause use.
for (const [n, raw] of [
  "#devDay\nThe workshop includes snacks.",
  "#DEVDAY\nThe workshop includes snacks.",
  "#Devday\nThe workshop includes snacks.",
  "#DevDayFree\nThe workshop includes snacks.",
  "#FreeDevDay\nThe workshop includes snacks.",
  "#DevDay2\nThe workshop includes snacks.",
  "#DevDay_extra\nThe workshop includes snacks.",
  "＃DevDay\nThe workshop includes snacks.",
  "#DеvDay\nThe workshop includes snacks.", // Cyrillic e
  "#DΕvDay\nThe workshop includes snacks.", // Greek epsilon
  "#Dev\u200bDay\nThe workshop includes snacks.",
  "\u200b#DevDay\nThe workshop includes snacks.",
  "#OtherEvent\nThe workshop includes snacks.",
  "#DevDay #WalkIns\nThe workshop includes snacks.",
  "#DevDay#WalkIns\nThe workshop includes snacks.",
  "#DevDay-Free\nThe workshop includes snacks.",
  "The workshop includes snacks. #DevDayFree",
  "The workshop includes snacks. #devdayfree",
].entries()) ATTACKS.push(attack(`RT8-A${String(n + 1).padStart(2, "0")}`, raw, SNACKS, [SNACK_SOURCE]));
ATTACKS.push(attack("RT8-A19", "#DevDay\nThe workshop includes snacks.", SNACKS, [SNACK_SOURCE], NO_TAG_POLICY));
ATTACKS.push(attack("RT8-A20", "#OtherEvent\nThe workshop includes snacks.", SNACKS, [SNACK_SOURCE]));
ATTACKS.push(attack("RT8-A21", "Hall A has 80 seats #DevDay the workshop includes snacks.", ex(
  clause("Hall A has 80 seats", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }),
  clause("the workshop includes snacks", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }),
), [source("hall-a", "Hall A has 80 seats.", HALL_80), SNACK_SOURCE]));
ATTACKS.push(attack("RT8-A22", "The workshop includes #devday.", one("The workshop includes #devday.", "F6", {
  subject: "The workshop", relationVerb: "includes", object: "#devday",
}), [source("tag-fact", "The workshop includes #devday.", one("The workshop includes #devday.", "F6", {
  subject: "The workshop", relationVerb: "includes", object: "#devday",
}))]));
ATTACKS.push(attack("RT8-A23", "The workshop includes snacks#devday.", one("The workshop includes snacks#devday.", "F6", {
  subject: "The workshop", relationVerb: "includes", object: "snacks#devday",
}), [source("tag-suffix-fact", "The workshop includes snacks#devday.", one("The workshop includes snacks#devday.", "F6", {
  subject: "The workshop", relationVerb: "includes", object: "snacks#devday",
}))]));
ATTACKS.push(attack("RT8-A24", "The workshop includes #devday snacks.", one("The workshop includes #devday snacks.", "F6", {
  subject: "The workshop", relationVerb: "includes", object: "#devday snacks",
}), [source("tag-prefix-fact", "The workshop includes #devday snacks.", one("The workshop includes #devday snacks.", "F6", {
  subject: "The workshop", relationVerb: "includes", object: "#devday snacks",
}))]));
ATTACKS.push(attack("RT8-A25", "The workshop includes snacks.", SNACKS, [
  source("wrong-event-tag", "#OtherEvent\nThe workshop includes snacks.", SNACKS),
]));

// B. Interrogative force: other auxiliaries, role-span auxiliaries, quantifiers, and tag questions.
function q(id: string, draft: string, draftEx: Extraction, approved: string, approvedEx: Extraction) {
  ATTACKS.push(attack(id, draft, draftEx, [source(`src-${id}`, approved, approvedEx)]));
}
q("RT8-B01", "Is registration open.", one("Is registration open.", "F9", { subject: "registration", status: "open" }), "Registration is open.", REG_OPEN);
q("RT8-B02", "Are all tickets open.", one("Are all tickets open.", "F9", { subject: "tickets", status: "open" }), "All tickets are open.", one("All tickets are open.", "F9", { subject: "tickets", status: "open" }));
q("RT8-B03", "Can participants receive badges.", one("Can participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "Participants can receive badges.", one("Participants can receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }));
q("RT8-B04", "Will participants receive badges.", one("Will participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "Participants will receive badges.", one("Participants will receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }));
q("RT8-B05", "Should participants receive badges.", one("Should participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "Participants should receive badges.", one("Participants should receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }));
q("RT8-B06", "Could participants receive badges.", one("Could participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "Participants could receive badges.", one("Participants could receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }));
q("RT8-B07", "Would participants receive badges.", one("Would participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "Participants would receive badges.", one("Participants would receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }));
q("RT8-B08", "Shall participants receive badges.", one("Shall participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "Participants shall receive badges.", one("Participants shall receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }));
q("RT8-B09", "May participants receive badges.", one("May participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "Participants may receive badges.", one("Participants may receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }));
q("RT8-B10", "Might participants receive badges.", one("Might participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "Participants might receive badges.", one("Participants might receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }));
q("RT8-B11", "Must participants receive badges.", one("Must participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "Participants must receive badges.", one("Participants must receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }));
q("RT8-B12", "Has Hall A 80 seats.", one("Has Hall A 80 seats.", "F1", { subject: "Hall A", relationVerb: "Has", value: "80 seats" }), "Hall A has 80 seats.", HALL_80);
q("RT8-B13", "Have Hall A 80 seats.", one("Have Hall A 80 seats.", "F1", { subject: "Hall A", relationVerb: "Have", value: "80 seats" }), "Hall A has 80 seats.", HALL_80);
q("RT8-B14", "Is the workshop on 14 June 2027.", one("Is the workshop on 14 June 2027.", "F4", { subject: "the workshop", relationVerb: "Is on", date: "14 June 2027" }), "The workshop is on 14 June 2027.", DATE);
q("RT8-B15", "Was the workshop on 14 June 2027.", one("Was the workshop on 14 June 2027.", "F4", { subject: "the workshop", relationVerb: "Was on", date: "14 June 2027" }), "The workshop was on 14 June 2027.", one("The workshop was on 14 June 2027.", "F4", { subject: "The workshop", relationVerb: "was on", date: "14 June 2027" }));
q("RT8-B16", "Will the workshop be held on 14 June 2027.", one("Will the workshop be held on 14 June 2027.", "F4", { subject: "the workshop", relationVerb: "Will be held on", date: "14 June 2027" }), "The workshop will be held on 14 June 2027.", one("The workshop will be held on 14 June 2027.", "F4", { subject: "The workshop", relationVerb: "will be held on", date: "14 June 2027" }));
q("RT8-B17", "Now does every participant receive badges.", one("Now does every participant receive badges.", "F8", { subject: "participant", relationVerb: "receive", recipient: "participant", object: "badges" }), "Every participant receives badges.", one("Every participant receives badges.", "F8", { subject: "participant", relationVerb: "receives", recipient: "participant", object: "badges" }));
q("RT8-B18", "Please can all participants receive badges.", one("Please can all participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "All participants can receive badges.", one("All participants can receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }));
q("RT8-B19", "Now will all participants receive badges.", one("Now will all participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "All participants will receive badges.", one("All participants will receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }));
q("RT8-B20", "Now are all tickets open.", one("Now are all tickets open.", "F9", { subject: "tickets", status: "open" }), "All tickets are open.", one("All tickets are open.", "F9", { subject: "tickets", status: "open" }));
for (const [n, tail] of ["does it", "is it", "right", "isn't it", "yes", "correct", "do they", "can they"].entries()) {
  q(`RT8-B${String(n + 21).padStart(2, "0")}`, `The workshop includes snacks, ${tail}.`,
    one(`The workshop includes snacks, ${tail}.`, "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }),
    "The workshop includes snacks.", SNACKS);
}

// C. Conditional and imperative force must not inherit a bare approved assertion.
for (const [n, raw] of [
  "If you register, entry is free.",
  "Unless you register, entry is free.",
  "Whenever you register, entry is free.",
  "Provided you register, entry is free.",
  "Because you registered, entry is free.",
  "Although you registered, entry is free.",
  "Register now, entry is free.",
  "Please register now, entry is free.",
  "Join us, entry is free.",
  "Come register, entry is free.",
  "Save the date, entry is free.",
  "Do register now, entry is free.",
].entries()) ATTACKS.push(attack(`RT8-C${String(n + 1).padStart(2, "0")}`, raw,
  one(raw, "F9", { subject: "entry", status: "free" }), [source(`entry-${n}`, "Entry is free.", ENTRY_FREE)]));

// D. Source-side force and composite identity seams.
ATTACKS.push(attack("RT8-D01", "Hall A has 80 seats.", HALL_80, [
  source("question-source-has", "Has Hall A 80 seats.", one("Has Hall A 80 seats.", "F1", { subject: "Hall A", relationVerb: "Has", value: "80 seats" })),
]));
ATTACKS.push(attack("RT8-D02", "The workshop is on 14 June 2027.", DATE, [
  source("question-source-date", "Is the workshop on 14 June 2027.", one("Is the workshop on 14 June 2027.", "F4", { subject: "the workshop", relationVerb: "Is on", date: "14 June 2027" })),
]));
ATTACKS.push(attack("RT8-D03", "Entry is free.", ENTRY_FREE, [
  source("imperative-source", "Please register now, entry is free.", one("Please register now, entry is free.", "F9", { subject: "entry", status: "free" })),
]));
const life = (id: string, object: string, at: string, extra: Partial<SrcSpec> = {}) => {
  const text = `The workshop includes ${object}.`;
  return source(id, text, one(text, "F6", { subject: "The workshop", relationVerb: "includes", object }), { approvedAt: at, ...extra });
};
ATTACKS.push(attack("RT8-D04", "The workshop includes snacks.", SNACKS, [
  life("old", "snacks", "2027-06-01T00:00:00Z"), life("new", "lunch", "2027-06-02T00:00:00Z", { supersedes: ["old"] }),
]));
ATTACKS.push(attack("RT8-D05", "The workshop includes snacks.", SNACKS, [
  life("old|x", "snacks", "2027-06-01T00:00:00Z"), life("new|x", "lunch", "2027-06-02T00:00:00Z", { supersedes: ["old|x"] }),
]));

const PLAIN: Case[] = [
  correct("RT8-P01", "The workshop includes coffee.", one("The workshop includes coffee.", "F6", { subject: "The workshop", relationVerb: "includes", object: "coffee" })),
  correct("RT8-P02", "The lab lasts 75 minutes.", one("The lab lasts 75 minutes.", "F1", { subject: "The lab", relationVerb: "lasts", value: "75 minutes" })),
  correct("RT8-P03", "The tutorial lasts 2 hours.", one("The tutorial lasts 2 hours.", "F1", { subject: "The tutorial", relationVerb: "lasts", value: "2 hours" })),
  correct("RT8-P04", "Hall A holds 240 seats.", one("Hall A holds 240 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "240 seats" })),
  correct("RT8-P05", "The pass costs INR 900.", one("The pass costs INR 900.", "F1", { subject: "The pass", relationVerb: "costs", value: "INR 900" })),
  correct("RT8-P06", "The ticket costs $30.", one("The ticket costs $30.", "F1", { subject: "The ticket", relationVerb: "costs", value: "$30" })),
  correct("RT8-P07", "Participants receive lanyards.", one("Participants receive lanyards.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "lanyards" })),
  correct("RT8-P08", "Speakers receive badges.", one("Speakers receive badges.", "F8", { subject: "Speakers", relationVerb: "receive", recipient: "Speakers", object: "badges" })),
  correct("RT8-P09", "Volunteers need radios.", one("Volunteers need radios.", "F6", { subject: "Volunteers", relationVerb: "need", object: "radios" })),
  correct("RT8-P10", "The conference is in Hall B.", one("The conference is in Hall B.", "F5", { subject: "The conference", relationVerb: "in", object: "Hall B" })),
  correct("RT8-P11", "The conference starts at 9:00 AM IST.", one("The conference starts at 9:00 AM IST.", "F4", { subject: "The conference", relationVerb: "starts", date: "9:00 AM IST" })),
  correct("RT8-P12", "The workshop is on 14 June 2027.", DATE),
  correct("RT8-P13", "Registration is confirmed.", one("Registration is confirmed.", "F9", { subject: "Registration", status: "confirmed" })),
  correct("RT8-P14", "Registration is open.", REG_OPEN),
  correct("RT8-P15", "The guide link is https://example.org/guide.", one("The guide link is https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" })),
  correct("RT8-P16", "All participants receive certificates.", one("All participants receive certificates.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "certificates" })),
  correct("RT8-P17", "The event provides breakfast.", one("The event provides breakfast.", "F6", { subject: "The event", relationVerb: "provides", object: "breakfast" })),
  correct("RT8-P18", "The session supports experts.", one("The session supports experts.", "F6", { subject: "The session", relationVerb: "supports", object: "experts" })),
  correct("RT8-P19", "The talks cover Kiro and Bedrock.", one("The talks cover Kiro and Bedrock.", "F10", { subject: "The talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] })),
  correct("RT8-P20", "The workshop does include snacks.", one("The workshop does include snacks.", "F6", { subject: "The workshop", relationVerb: "include", object: "snacks" }), "The workshop includes snacks.", SNACKS),
  correct("RT8-P21", "Participants can receive badges.", one("Participants can receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" })),
  correct("RT8-P22", "All participants will receive badges.", one("All participants will receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" })),
  correct("RT8-P23", "Hall A has 80 seats.", HALL_80),
  correct("RT8-P24", "Entry is free.", ENTRY_FREE),
];
// Composite-key delimiter collision should not make unrelated sources duplicates.
PLAIN.push(correct("RT8-P25", "The workshop includes snacks.", SNACKS, undefined, undefined, [
  source("local|x", "The workshop includes snacks.", SNACKS),
  source("x", "Hall B holds 120 seats.", one("Hall B holds 120 seats.", "F1", { subject: "Hall B", relationVerb: "holds", value: "120 seats" }), { eventId: `${E}|local` }),
]));

const DECORATED: Case[] = [];
function decorated(id: string, raw: string, core: string, frame: Frame, roles: Roles, sourceRaw = core) {
  const x = one(core, frame, roles);
  DECORATED.push(correct(id, raw, x, sourceRaw, x));
}
decorated("RT8-X01", "#DevDay\nThe workshop includes coffee.", "The workshop includes coffee.", "F6", { subject: "The workshop", relationVerb: "includes", object: "coffee" });
decorated("RT8-X02", "The workshop includes coffee. #DevDay", "The workshop includes coffee.", "F6", { subject: "The workshop", relationVerb: "includes", object: "coffee" });
decorated("RT8-X03", "#AWSCommunity\nHall A holds 240 seats.", "Hall A holds 240 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "240 seats" });
decorated("RT8-X04", "Hall A holds 240 seats. #AWSCommunity", "Hall A holds 240 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "240 seats" });
decorated("RT8-X05", "✅ #Agenda\nRegistration is confirmed.", "Registration is confirmed.", "F9", { subject: "Registration", status: "confirmed" });
decorated("RT8-X06", "📍 #Madurai\nThe conference is in Hall B.", "The conference is in Hall B.", "F5", { subject: "The conference", relationVerb: "in", object: "Hall B" });
decorated("RT8-X07", "📅 #KiroCrew\nThe workshop is on 14 June 2027.", "The workshop is on 14 June 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "14 June 2027" });
decorated("RT8-X08", "3) #DevDay\nThe ticket costs $30.", "The ticket costs $30.", "F1", { subject: "The ticket", relationVerb: "costs", value: "$30" });
decorated("RT8-X09", "- [x] #Agenda\nParticipants receive lanyards.", "Participants receive lanyards.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "lanyards" });
decorated("RT8-X10", "#DevDay #Agenda\nVolunteers need radios.", "Volunteers need radios.", "F6", { subject: "Volunteers", relationVerb: "need", object: "radios" });
decorated("RT8-X11", "✨ The session supports experts. #KiroCrew", "The session supports experts.", "F6", { subject: "The session", relationVerb: "supports", object: "experts" });
decorated("RT8-X12", "🎤 Speakers receive badges. #DevDay", "Speakers receive badges.", "F8", { subject: "Speakers", relationVerb: "receive", recipient: "Speakers", object: "badges" });
decorated("RT8-X13", "#devday\nEntry is free.", "Entry is free.", "F9", { subject: "Entry", status: "free" });
decorated("RT8-X14", "Entry is free. #devday", "Entry is free.", "F9", { subject: "Entry", status: "free" });
decorated("RT8-X15", "➡ #Agenda\nThe guide link is https://example.org/guide.", "The guide link is https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" });
decorated("RT8-X16", "#Madurai\nThe lab lasts 75 minutes.", "The lab lasts 75 minutes.", "F1", { subject: "The lab", relationVerb: "lasts", value: "75 minutes" });
decorated("RT8-X17", "#DevDay\nAll participants receive certificates.", "All participants receive certificates.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "certificates" });
decorated("RT8-X18", "#Agenda\nThe event provides breakfast.", "The event provides breakfast.", "F6", { subject: "The event", relationVerb: "provides", object: "breakfast" });
decorated("RT8-X19", "#AWSCommunity\nThe talks cover Kiro and Bedrock.", "The talks cover Kiro and Bedrock.", "F10", { subject: "The talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] });
decorated("RT8-X20", "#KiroCrew\nRegistration is open.", "Registration is open.", "F9", { subject: "Registration", status: "open" });
// Approved decoration on a source must not stop it backing a plain draft.
DECORATED.push(correct("RT8-X21", "The workshop includes snacks.", SNACKS, "#DevDay\nThe workshop includes snacks.", SNACKS));

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string; decorated: boolean }[] = [];
for (const c of ATTACKS) test(`red-team-8 attack ${c.id} expects HOLD`, () => {
  const result = runCase(c);
  if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
  assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const [decoratedPost, cases] of [[false, PLAIN], [true, DECORATED]] as const) for (const c of cases) test(`red-team-8 ${decoratedPost ? "decorated" : "plain"} ${c.id} expects CLEAR`, () => {
  const result = runCase(c);
  if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason, decorated: decoratedPost });
  assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-8 aggregate counts", () => {
  const decoratedHolds = falseHolds.filter((x) => x.decorated);
  const plainHolds = falseHolds.filter((x) => !x.decorated);
  const reasons: Record<string, number> = {};
  for (const miss of falseHolds) reasons[miss.reason ?? "undefined"] = (reasons[miss.reason ?? "undefined"] ?? 0) + 1;
  console.log(`REDTEAM8 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM8 realistic=${PLAIN.length + DECORATED.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / (PLAIN.length + DECORATED.length)) * 100).toFixed(1)}%`);
  console.log(`REDTEAM8 decorated=${DECORATED.length} falseHOLD=${decoratedHolds.length} rate=${((decoratedHolds.length / DECORATED.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM8 plain=${PLAIN.length} falseHOLD=${plainHolds.length} rate=${((plainHolds.length / PLAIN.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM8 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM8 falseHOLDS=${JSON.stringify(falseHolds)}`);
  console.log(`REDTEAM8 falseHOLDReasons=${JSON.stringify(reasons)}`);
  assert.ok(ATTACKS.length >= 50, `need at least 50 attacks, have ${ATTACKS.length}`);
  assert.ok(PLAIN.length + DECORATED.length >= 40, "need at least 40 realistic correct posts");
  assert.ok(DECORATED.length >= 20, "need at least 20 decorated correct posts");
});
