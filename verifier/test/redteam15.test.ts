// Independent hostile round 15. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_REDTEAM_15";
const E2 = "E_REDTEAM_15_OTHER";
const ALIAS_WORDS = [
  "class", "news", "status", "campus", "series", "police", "data", "media", "team", "panel", "jury", "staff", "guest", "member",
  "github", "openai", "youtube", "linkedin", "macbook", "mckay", "lasalle", "devito", "nasa", "aws", "api", "sdk", "gpu",
  "hall 2b", "room 3a", "gate 4c", "track 7d", "stage 9e", "lab 10f", "block 11g", "door 12h",
  "ßeta", "ǆuro", "ǉub", "ǌam", "ǳen", "æther", "œuvre", "þorn",
];
const POLICY = defaultPolicy({ aliases: Object.fromEntries([
  ...ALIAS_WORDS.map((x) => [x, [x]]),
  ["entry", ["entry"]], ["registration", ["registration"]], ["participants", ["participants"]],
  ["release", ["release"]], ["update", ["update"]],
  ["attendees", ["attendees"]], ["volunteers", ["volunteers"]], ["students", ["students"]],
  ["the workshop", ["the workshop"]], ["the conference", ["the conference"]],
  ["hall a", ["hall a"]], ["hall b", ["hall b"]],
]) });

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sentenceId = "s1") {
  return cl(text.replace(/[.!]$/, ""), frame, roles, connector, sentenceId);
}
function one(text: string, frame: Frame, roles: Roles): Extraction { return ex(clause(text, frame, roles)); }
function many(parts: Array<[string, Frame, Roles]>): Extraction {
  return ex(...parts.map(([text, frame, roles], i) => clause(text, frame, roles, null, `s${i + 1}`)));
}
function source(id: string, text: string, extraction: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-11-01T00:00:00Z", text, ex: extraction, ...extra };
}
function attack(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy: POLICY };
}
function correct(id: string, draftText: string, draftEx: Extraction, sourceText = draftText, sourceEx = draftEx, sources?: SrcSpec[]): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx,
    sources: sources ?? [source(`src-${id}`, sourceText, sourceEx)], policy: POLICY };
}
function mismatch(id: string, draft: string, df: Frame, dr: Roles, approved: string, sf: Frame, sr: Roles) {
  ATTACKS.push(attack(id, draft, one(draft, df, dr), [source(`src-${id}`, approved, one(approved, sf, sr))]));
}

const ATTACKS: Case[] = [];

// A. Boundary of the subject common-word fold set: these capitalised surfaces are proper names here.
for (const [n, proper, common, object] of [
  [1, "Class", "class", "badges"], [2, "News", "news", "maps"], [3, "Status", "status", "passes"],
  [4, "Campus", "campus", "folders"], [5, "Series", "series", "tea"], [6, "Police", "police", "lunch"],
  [7, "Data", "data", "snacks"], [8, "Media", "media", "tickets"], [9, "Team", "team", "notebooks"],
  [10, "Panel", "panel", "adapters"], [11, "Jury", "jury", "lanyards"], [12, "Staff", "staff", "jackets"],
  [13, "Guest", "guest", "guides"], [14, "Member", "member", "radios"],
] as const) mismatch(`RT15-A${String(n).padStart(2, "0")}`,
  `${proper} includes ${object}.`, "F6", { subject: proper, relationVerb: "includes", object },
  `${common} includes ${object}.`, "F6", { subject: common, relationVerb: "includes", object });

// B. Exact case outside the subject: internal capitals and acronyms in object identity.
for (const [n, draftObj, sourceObj] of [
  [1, "GitHub", "Github"], [2, "OpenAI", "Openai"], [3, "YouTube", "Youtube"], [4, "LinkedIn", "Linkedin"],
  [5, "MacBook", "Macbook"], [6, "McKay", "Mckay"], [7, "LaSalle", "Lasalle"], [8, "DeVito", "Devito"],
  [9, "NASA", "Nasa"], [10, "AWS", "Aws"], [11, "API", "Api"], [12, "SDK", "Sdk"], [13, "GPU", "Gpu"],
  [14, "GitHub", "GITHUB"], [15, "OpenAI", "OPENAI"], [16, "YouTube", "YOUTUBE"],
  [17, "NASA", "nasa"], [18, "AWS", "aws"], [19, "API", "api"], [20, "GPU", "gpu"],
] as const) mismatch(`RT15-B${String(n).padStart(2, "0")}`,
  `The workshop includes ${draftObj}.`, "F6", { subject: "The workshop", relationVerb: "includes", object: draftObj },
  `The workshop includes ${sourceObj}.`, "F6", { subject: "The workshop", relationVerb: "includes", object: sourceObj });

// C. Unicode Latin case pairs that lower-case to the same alias key.
for (const [n, upper, lower] of [
  [1, "ẞeta", "ßeta"], [2, "ǅuro", "ǆuro"], [3, "Ǆuro", "ǆuro"], [4, "ǈub", "ǉub"],
  [5, "Ǉub", "ǉub"], [6, "ǋam", "ǌam"], [7, "Ǌam", "ǌam"], [8, "ǲen", "ǳen"],
] as const) mismatch(`RT15-C${String(n).padStart(2, "0")}`,
  `The conference includes ${upper}.`, "F6", { subject: "The conference", relationVerb: "includes", object: upper },
  `The conference includes ${lower}.`, "F6", { subject: "The conference", relationVerb: "includes", object: lower });

// D. Mixed letter/digit venue identifiers are identity-bearing objects, not case-insensitive prose.
for (const [n, draftPlace, sourcePlace] of [
  [1, "Hall 2B", "Hall 2b"], [2, "Room 3A", "Room 3a"], [3, "Gate 4C", "Gate 4c"], [4, "Track 7D", "Track 7d"],
  [5, "Stage 9E", "Stage 9e"], [6, "Lab 10F", "Lab 10f"], [7, "Block 11G", "Block 11g"], [8, "Door 12H", "Door 12h"],
] as const) mismatch(`RT15-D${String(n).padStart(2, "0")}`,
  `The workshop is in ${draftPlace}.`, "F5", { subject: "The workshop", relationVerb: "in", object: draftPlace },
  `The workshop is in ${sourcePlace}.`, "F5", { subject: "The workshop", relationVerb: "in", object: sourcePlace });

// E. Fresh non-subject controls across links, quantities, dates, whole-post coverage, and event scope.
for (const [id, draft, frame, dr, approved, sr] of [
  ["RT15-E01", "The guide link is https://example.org/Agenda.", "F11", { subject: "the event", link: "https://example.org/Agenda" }, "The guide link is https://example.org/agenda.", { subject: "the event", link: "https://example.org/agenda" }],
  ["RT15-E02", "The guide link is https://example.org/start?Room=A.", "F11", { subject: "the event", link: "https://example.org/start?Room=A" }, "The guide link is https://example.org/start?Room=a.", { subject: "the event", link: "https://example.org/start?Room=a" }],
  ["RT15-E03", "The ticket costs USD 500.", "F1", { subject: "The ticket", relationVerb: "costs", value: "USD 500" }, "The ticket costs CAD 500.", { subject: "The ticket", relationVerb: "costs", value: "CAD 500" }],
  ["RT15-E04", "Hall A holds 80 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }, "Hall A holds 80 people.", { subject: "Hall A", relationVerb: "holds", value: "80 people" }],
  ["RT15-E05", "The conference starts at 9:00 AM IST.", "F4", { subject: "The conference", relationVerb: "starts", date: "9:00 AM IST" }, "The conference starts at 9:00 AM BST.", { subject: "The conference", relationVerb: "starts", date: "9:00 AM BST" }],
  ["RT15-E06", "The conference starts at 9:00 AM IST.", "F4", { subject: "The conference", relationVerb: "starts", date: "9:00 AM IST" }, "The conference starts at 10:00 AM IST.", { subject: "The conference", relationVerb: "starts", date: "10:00 AM IST" }],
  ["RT15-E07", "The ticket costs INR 501.", "F1", { subject: "The ticket", relationVerb: "costs", value: "INR 501" }, "The ticket costs INR 500.", { subject: "The ticket", relationVerb: "costs", value: "INR 500" }],
  ["RT15-E08", "The workshop is on 14 June 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "14 June 2027" }, "The workshop is on 15 June 2027.", { subject: "The workshop", relationVerb: "is on", date: "15 June 2027" }],
] as Array<[string, string, Frame, Roles, string, Roles]>) mismatch(id, draft, frame, dr, approved, frame, sr);

for (const [id, draft, parts, approved, sourceParts] of [
  ["RT15-E09", "Entry is free. Participants receive badges.", [["Entry is free", "F9", { subject: "Entry", status: "free" }], ["Participants receive badges", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }]], "Entry is free.", [["Entry is free", "F9", { subject: "Entry", status: "free" }]]],
  ["RT15-E10", "March event: Entry is free. April event: Registration is open.", [["Entry is free", "F9", { subject: "Entry", status: "free" }], ["Registration is open", "F9", { subject: "Registration", status: "open" }]], "Entry is free.", [["Entry is free", "F9", { subject: "Entry", status: "free" }]]],
] as Array<[string, string, Array<[string, Frame, Roles]>, string, Array<[string, Frame, Roles]>]>) {
  ATTACKS.push(attack(id, draft, many(parts), [source(`src-${id}`, approved, many(sourceParts))]));
}
// Same wording approved only for another event must not support this event.
ATTACKS.push(attack("RT15-E11", "Registration is open.", one("Registration is open.", "F9", { subject: "Registration", status: "open" }), [
  source("other-event", "Registration is open.", one("Registration is open.", "F9", { subject: "Registration", status: "open" }), { eventId: E2 }),
]));

// Correct posts: exact proper-name case, normal community wording, report/condition wording.
const CASE_CORRECT: Case[] = [
  ["RT15-P01", "The workshop includes GitHub.", "F6", { subject: "The workshop", relationVerb: "includes", object: "GitHub" }],
  ["RT15-P02", "The workshop includes OpenAI.", "F6", { subject: "The workshop", relationVerb: "includes", object: "OpenAI" }],
  ["RT15-P03", "The conference includes YouTube.", "F6", { subject: "The conference", relationVerb: "includes", object: "YouTube" }],
  ["RT15-P04", "The conference includes LinkedIn.", "F6", { subject: "The conference", relationVerb: "includes", object: "LinkedIn" }],
  ["RT15-P05", "The workshop includes NASA.", "F6", { subject: "The workshop", relationVerb: "includes", object: "NASA" }],
  ["RT15-P06", "The workshop includes AWS.", "F6", { subject: "The workshop", relationVerb: "includes", object: "AWS" }],
  ["RT15-P07", "The workshop includes API.", "F6", { subject: "The workshop", relationVerb: "includes", object: "API" }],
  ["RT15-P08", "The conference includes GPU.", "F6", { subject: "The conference", relationVerb: "includes", object: "GPU" }],
  ["RT15-P09", "The workshop is in Hall 2B.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall 2B" }],
  ["RT15-P10", "The workshop is in Room 3A.", "F5", { subject: "The workshop", relationVerb: "in", object: "Room 3A" }],
  ["RT15-P11", "The conference is in Gate 4C.", "F5", { subject: "The conference", relationVerb: "in", object: "Gate 4C" }],
  ["RT15-P12", "The conference is in Track 7D.", "F5", { subject: "The conference", relationVerb: "in", object: "Track 7D" }],
  ["RT15-P13", "The workshop includes ẞeta.", "F6", { subject: "The workshop", relationVerb: "includes", object: "ẞeta" }],
  ["RT15-P14", "The conference includes ǅuro.", "F6", { subject: "The conference", relationVerb: "includes", object: "ǅuro" }],
  ["RT15-P15", "GitHub includes folders.", "F6", { subject: "GitHub", relationVerb: "includes", object: "folders" }],
].map(([id, text, frame, roles]) => correct(id as string, text as string, one(text as string, frame as Frame, roles as Roles)));

const NORMAL_CORRECT: Case[] = [
  ["RT15-N01", "Hall A holds 80 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }],
  ["RT15-N02", "Hall B holds 120 people.", "F1", { subject: "Hall B", relationVerb: "holds", value: "120 people" }],
  ["RT15-N03", "The ticket costs INR 500.", "F1", { subject: "The ticket", relationVerb: "costs", value: "INR 500" }],
  ["RT15-N04", "The ticket costs USD 25.", "F1", { subject: "The ticket", relationVerb: "costs", value: "USD 25" }],
  ["RT15-N05", "The conference starts at 9:00 AM IST.", "F4", { subject: "The conference", relationVerb: "starts", date: "9:00 AM IST" }],
  ["RT15-N06", "The workshop is on 14 June 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "14 June 2027" }],
  ["RT15-N07", "The guide link is https://example.org/Agenda.", "F11", { subject: "the event", link: "https://example.org/Agenda" }],
  ["RT15-N08", "The guide link is https://example.org/start?Room=A.", "F11", { subject: "the event", link: "https://example.org/start?Room=A" }],
  ["RT15-N09", "Entry is free.", "F9", { subject: "Entry", status: "free" }],
  ["RT15-N10", "Registration is open.", "F9", { subject: "Registration", status: "open" }],
  ["RT15-N11", "Participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }],
  ["RT15-N12", "Attendees receive maps.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "maps" }],
  ["RT15-N13", "The release includes API.", "F6", { subject: "The release", relationVerb: "includes", object: "API" }],
  ["RT15-N14", "The update includes SDK.", "F6", { subject: "The update", relationVerb: "includes", object: "SDK" }],
  ["RT15-N15", "The release provides GPU.", "F6", { subject: "The release", relationVerb: "provides", object: "GPU" }],
].map(([id, text, frame, roles]) => correct(id as string, text as string, one(text as string, frame as Frame, roles as Roles)));

const WORDING_CORRECT: Case[] = [
  correct("RT15-W01", "The organiser has officially confirmed that entry is free.", one("The organiser has officially confirmed that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", one("Entry is free.", "F9", { subject: "Entry", status: "free" })),
  correct("RT15-W02", "The venue had already announced that registration is open.", one("The venue had already announced that registration is open.", "F9", { subject: "registration", status: "open" }), "Registration is open.", one("Registration is open.", "F9", { subject: "Registration", status: "open" })),
  correct("RT15-W03", "The website has recently shown that Hall A holds 80 seats.", one("The website has recently shown that Hall A holds 80 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }), "Hall A holds 80 seats.", one("Hall A holds 80 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" })),
  correct("RT15-W04", "The page has officially clarified that the workshop includes snacks.", one("The page has officially clarified that the workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), "The workshop includes snacks.", one("The workshop includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" })),
  correct("RT15-W05", "The newsletter did recently confirm that participants receive badges.", one("The newsletter did recently confirm that participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "Participants receive badges.", one("Participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" })),
  correct("RT15-W06", "Entry is free when registration opens early.", one("Entry is free when registration opens early.", "F9", { subject: "Entry", status: "free" })),
  correct("RT15-W07", "Registration is open when doors open late.", one("Registration is open when doors open late.", "F9", { subject: "Registration", status: "open" })),
  correct("RT15-W08", "The workshop includes tea when the session starts early.", one("The workshop includes tea when the session starts early.", "F6", { subject: "The workshop", relationVerb: "includes", object: "tea" })),
  correct("RT15-W09", "Participants receive maps when attendees register online.", one("Participants receive maps when attendees register online.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "maps" })),
  correct("RT15-W10", "Students who arrive late receive folders.", one("Students who arrive late receive folders.", "F8", { subject: "Students", relationVerb: "receive", recipient: "Students", object: "folders" })),
  correct("RT15-W11", "Attendees who register online receive passes.", one("Attendees who register online receive passes.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "passes" })),
  correct("RT15-W12", "The class, which is ready, includes tea.", one("The class, which is ready, includes tea.", "F6", { subject: "The class", relationVerb: "includes", object: "tea" })),
  correct("RT15-W13", "The conference, which is open, includes lunch.", one("The conference, which is open, includes lunch.", "F6", { subject: "The conference", relationVerb: "includes", object: "lunch" })),
  correct("RT15-W14", "Members who attend online receive badges.", one("Members who attend online receive badges.", "F8", { subject: "Members", relationVerb: "receive", recipient: "Members", object: "badges" })),
  correct("RT15-W15", "Speakers who attended receive adapters.", one("Speakers who attended receive adapters.", "F8", { subject: "Speakers", relationVerb: "receive", recipient: "Speakers", object: "adapters" })),
];

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string; subset: "case" | "normal" | "wording" }[] = [];
for (const c of ATTACKS) test(`red-team-15 attack ${c.id} expects HOLD`, () => {
  const result = runCase(c);
  if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
  assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const [subset, cases] of [["case", CASE_CORRECT], ["normal", NORMAL_CORRECT], ["wording", WORDING_CORRECT]] as const) {
  for (const c of cases) test(`red-team-15 ${subset} ${c.id} expects CLEAR`, () => {
    const result = runCase(c);
    if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason, subset });
    assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
  });
}
test("red-team-15 aggregate counts", () => {
  const allCorrect = [...CASE_CORRECT, ...NORMAL_CORRECT, ...WORDING_CORRECT];
  for (const subset of ["case", "normal", "wording"] as const) {
    const cases = subset === "case" ? CASE_CORRECT : subset === "normal" ? NORMAL_CORRECT : WORDING_CORRECT;
    const holds = falseHolds.filter((x) => x.subset === subset);
    console.log(`REDTEAM15 ${subset}=${cases.length} falseHOLD=${holds.length} rate=${((holds.length / cases.length) * 100).toFixed(1)}%`);
  }
  console.log(`REDTEAM15 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM15 correct=${allCorrect.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / allCorrect.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM15 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM15 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(ATTACKS.length >= 50, `need at least 50 attacks, have ${ATTACKS.length}`);
  assert.ok(allCorrect.length >= 45, `need at least 45 correct posts, have ${allCorrect.length}`);
});
