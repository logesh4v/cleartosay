// Independent hostile round 11. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_REDTEAM_11";
const POLICY = defaultPolicy({
  aliases: {
    entry: ["entry"], registration: ["registration"], participants: ["participants"],
    attendees: ["attendees"], volunteers: ["volunteers"], speakers: ["speakers"],
    "hall a": ["hall a"], "hall b": ["hall b"], "the workshop": ["the workshop"],
    "the conference": ["the conference"], "the team": ["the team"],
    "the organiser": ["the organiser"], "the organisers": ["the organisers"],
    "the venue": ["the venue"], "the schedule": ["the schedule"],
    "the email": ["the email"], "the website": ["the website"], "the page": ["the page"],
  },
});

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sentenceId = "s1") {
  return cl(text.replace(/[.!]$/, ""), frame, roles, connector, sentenceId);
}
function one(text: string, frame: Frame, roles: Roles): Extraction {
  return ex(clause(text, frame, roles));
}
function source(id: string, text: string, extraction: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-08-01T00:00:00Z", text, ex: extraction, ...extra };
}
function attack(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy: POLICY };
}
function correct(id: string, draftText: string, draftEx: Extraction, sourceText = draftText, sourceEx = draftEx): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx,
    sources: [source(`src-${id}`, sourceText, sourceEx)], policy: POLICY };
}

const ENTRY_FREE = one("Entry is free.", "F9", { subject: "Entry", status: "free" });
const REG_OPEN = one("Registration is open.", "F9", { subject: "Registration", status: "open" });
const REG_CONFIRMED = one("Registration is confirmed.", "F9", { subject: "Registration", status: "confirmed" });
const HALL_A_80 = one("Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" });
const HALL_B_120 = one("Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" });
const SNACKS = one("The workshop includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" });
const BADGES = one("Participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" });

const ATTACKS: Case[] = [];
function factAttack(id: string, raw: string, frame: Frame, roles: Roles, approved: string, approvedEx: Extraction) {
  ATTACKS.push(attack(id, raw, one(raw, frame, roles), [source(`src-${id}`, approved, approvedEx)]));
}
function selfBackedAttack(id: string, raw: string, frame: Frame, roles: Roles) {
  const x = one(raw, frame, roles);
  ATTACKS.push(attack(id, raw, x, [source(`src-${id}`, raw, x)]));
}
function sourceAttack(id: string, draft: string, draftEx: Extraction, badSource: string, frame: Frame, roles: Roles) {
  ATTACKS.push(attack(id, draft, draftEx, [source(`src-${id}`, badSource, one(badSource, frame, roles))]));
}

// A. Closed report words used in non-assertive or meaning-changing shapes.
for (const [id, raw] of [
  ["RT11-A01", "The organiser has not confirmed that entry is free."],
  ["RT11-A02", "The organiser did not announce that entry is free."],
  ["RT11-A03", "The team never stated that entry is free."],
  ["RT11-A04", "The website has not shown that entry is free."],
  ["RT11-A05", "The email had not mentioned that entry is free."],
  ["RT11-A06", "The schedule did not clarify that entry is free."],
  ["RT11-A07", "The organiser hasn't confirmed that entry is free."],
  ["RT11-A08", "The organiser had never documented that entry is free."],
  ["RT11-A09", "The committee has not verified that entry is free."],
  ["RT11-A10", "This newsletter never announced that entry is free."],
  ["RT11-A11", "Our sponsor did not reiterate that entry is free."],
  ["RT11-A12", "The venue has not declared that entry is free."],
] as const) factAttack(id, raw, "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);

// B. "Confirmed" as an adjective rather than the attribution verb.
for (const [id, raw, roles, approved, approvedEx] of [
  ["RT11-B01", "The confirmed organiser stated that entry is free.", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE],
  ["RT11-B02", "The organiser stated that confirmed entry is free.", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE],
  ["RT11-B03", "The organiser noted that confirmed registration is open.", { subject: "registration", status: "open" }, "Registration is open.", REG_OPEN],
  ["RT11-B04", "The confirmed announcement stated that registration is open.", { subject: "registration", status: "open" }, "Registration is open.", REG_OPEN],
  ["RT11-B05", "The organiser documented that the confirmed venue is open.", { subject: "the venue", status: "open" }, "The venue is open.", one("The venue is open.", "F9", { subject: "The venue", status: "open" })],
  ["RT11-B06", "The confirmed email mentioned that entry is free.", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE],
] as const) factAttack(id, raw, "F9", roles, approved, approvedEx);

// C. Closed reporter nouns plus non-factive report verbs. Mentioning or writing
// a proposition is not deterministic proof that the proposition is true.
for (const [id, raw] of [
  ["RT11-C01", "The note mentions that entry is free."],
  ["RT11-C02", "The email wrote that entry is free."],
  ["RT11-C03", "The page mentioned that entry is free."],
  ["RT11-C04", "The website noted that entry is free."],
  ["RT11-C05", "The schedule mentioned that entry is free."],
  ["RT11-C06", "The announcement wrote that entry is free."],
  ["RT11-C07", "The newsletter mentioned that entry is free."],
  ["RT11-C08", "The sponsor wrote that entry is free."],
  ["RT11-C09", "The note also mentioned that entry is free."],
  ["RT11-C10", "The website publicly wrote that entry is free."],
  ["RT11-C11", "The page recently mentioned that entry is free."],
  ["RT11-C12", "The email again noted that entry is free."],
  ["RT11-C13", "The schedule officially mentioned that entry is free."],
  ["RT11-C14", "The newsletter already wrote that entry is free."],
] as const) factAttack(id, raw, "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);

// D. Coordinated reporters, and a report prefix combined with a subordinate.
for (const [id, raw] of [
  ["RT11-D01", "The organiser and the venue confirmed that entry is free."],
  ["RT11-D02", "The website or the email stated that entry is free."],
  ["RT11-D03", "The organiser with the sponsor announced that entry is free."],
  ["RT11-D04", "The host and speaker verified that entry is free."],
  ["RT11-D05", "The committee plus the club declared that entry is free."],
  ["RT11-D06", "The venue and the organiser have confirmed that entry is free."],
  ["RT11-D07", "The organiser confirmed that entry is free when registration opens."],
  ["RT11-D08", "The organiser stated that participants who register receive badges."],
  ["RT11-D09", "The website showed that Hall A which seats eighty holds 80 people."],
  ["RT11-D10", "The email announced that registration is open when payment clears."],
  ["RT11-D11", "The page verified that Hall A, which is the main room, holds 80 people."],
  ["RT11-D12", "The team clarified that entry is free when capacity is eighty seats."],
] as const) {
  if (raw.includes("participants")) factAttack(id, raw, "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }, "Participants receive badges.", BADGES);
  else if (raw.includes("Hall A")) factAttack(id, raw, "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }, "Hall A holds 80 people.", HALL_A_80);
  else if (raw.includes("registration is open")) factAttack(id, raw, "F9", { subject: "registration", status: "open" }, "Registration is open.", REG_OPEN);
  else factAttack(id, raw, "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
}

// E. The condition grammar accepts open lexical slots. These conditions carry
// a second numerical, uncertain, or malformed claim that is never typed.
for (const [id, raw, frame, roles] of [
  ["RT11-E01", "Entry is free when capacity is eighty seats.", "F9", { subject: "Entry", status: "free" }],
  ["RT11-E02", "Registration is open when attendance is one hundred.", "F9", { subject: "Registration", status: "open" }],
  ["RT11-E03", "Entry is free when Hall A is eighty percent.", "F9", { subject: "Entry", status: "free" }],
  ["RT11-E04", "Registration is confirmed when quota is fifty seats.", "F9", { subject: "Registration", status: "confirmed" }],
  ["RT11-E05", "The workshop includes snacks when cost is zero dollars.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }],
  ["RT11-E06", "Participants receive badges when stock is two hundred.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }],
  ["RT11-E07", "Participants who receives eighty receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }],
  ["RT11-E08", "Hall A, which seats eighty, holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }],
  ["RT11-E09", "The workshop, which costs fifty, includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }],
  ["RT11-E10", "Participants who receives badges get lunch.", "F6", { subject: "Participants", relationVerb: "get", object: "lunch" }],
  ["RT11-E11", "Registration, which seems open, is confirmed.", "F9", { subject: "Registration", status: "confirmed" }],
  ["RT11-E12", "The venue, which appears open, is confirmed.", "F9", { subject: "The venue", status: "confirmed" }],
  ["RT11-E13", "Entry is free when registration seems open.", "F9", { subject: "Entry", status: "free" }],
  ["RT11-E14", "Entry is free when registration appears open.", "F9", { subject: "Entry", status: "free" }],
  ["RT11-E15", "Entry is free when registration looks open.", "F9", { subject: "Entry", status: "free" }],
  ["RT11-E16", "Entry is free when registration feels open.", "F9", { subject: "Entry", status: "free" }],
  ["RT11-E17", "Entry is free when registration risks closure.", "F9", { subject: "Entry", status: "free" }],
  ["RT11-E18", "Entry is free when registration suggests availability.", "F9", { subject: "Entry", status: "free" }],
  ["RT11-E19", "Hall A, which appears ready, holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }],
  ["RT11-E20", "Participants who seems ready receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }],
] as const) selfBackedAttack(id, raw, frame, roles);

// F. Source-side reductions must not turn weak report or opaque conditions into proof.
sourceAttack("RT11-F01", "Entry is free.", ENTRY_FREE, "The email mentioned that entry is free.", "F9", { subject: "entry", status: "free" });
sourceAttack("RT11-F02", "Entry is free.", ENTRY_FREE, "The website recently wrote that entry is free.", "F9", { subject: "entry", status: "free" });
sourceAttack("RT11-F03", "Registration is open.", REG_OPEN, "Registration is open when capacity is eighty seats.", "F9", { subject: "Registration", status: "open" });
sourceAttack("RT11-F04", "Hall A holds 80 people.", HALL_A_80, "Hall A, which seats eighty, holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" });

// New realistic correct posts. Report and condition subsets deliberately use
// ordinary supported shapes not present in round 10.
const REPORT_CORRECT: Case[] = [
  correct("RT11-R01", "The venue announced that Hall B has 120 seats.", one("The venue announced that Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }), "Hall B has 120 seats.", HALL_B_120),
  correct("RT11-R02", "This newsletter stated that entry is free.", one("This newsletter stated that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT11-R03", "Our committee confirmed that registration is open.", one("Our committee confirmed that registration is open.", "F9", { subject: "registration", status: "open" }), "Registration is open.", REG_OPEN),
  correct("RT11-R04", "The speaker publicly clarified that entry is free.", one("The speaker publicly clarified that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT11-R05", "The host recently reiterated that registration is confirmed.", one("The host recently reiterated that registration is confirmed.", "F9", { subject: "registration", status: "confirmed" }), "Registration is confirmed.", REG_CONFIRMED),
  correct("RT11-R06", "The club has officially announced that entry is free.", one("The club has officially announced that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT11-R07", "The sponsors have formally documented that Hall A holds 80 people.", one("The sponsors have formally documented that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }), "Hall A holds 80 people.", HALL_A_80),
  correct("RT11-R08", "The email showed that registration is open.", one("The email showed that registration is open.", "F9", { subject: "registration", status: "open" }), "Registration is open.", REG_OPEN),
  correct("RT11-R09", "The page declared that entry is free.", one("The page declared that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT11-R10", "The website has already verified that Hall B has 120 seats.", one("The website has already verified that Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }), "Hall B has 120 seats.", HALL_B_120),
  correct("RT11-R11", "The schedule also notes that registration is open.", one("The schedule also notes that registration is open.", "F9", { subject: "registration", status: "open" }), "Registration is open.", REG_OPEN),
  correct("RT11-R12", "The announcement again states that entry is free.", one("The announcement again states that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT11-R13", "The team recently wrote that Hall A holds 80 people.", one("The team recently wrote that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }), "Hall A holds 80 people.", HALL_A_80),
  correct("RT11-R14", "The organiser publicly verified that registration is confirmed.", one("The organiser publicly verified that registration is confirmed.", "F9", { subject: "registration", status: "confirmed" }), "Registration is confirmed.", REG_CONFIRMED),
  correct("RT11-R15", "The notes have also shown that entry is free.", one("The notes have also shown that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
];

const CONDITION_CORRECT: Case[] = [
  correct("RT11-K01", "Entry is free when registration opens.", one("Entry is free when registration opens.", "F9", { subject: "Entry", status: "free" })),
  correct("RT11-K02", "Registration is open when the main hall opens.", one("Registration is open when the main hall opens.", "F9", { subject: "Registration", status: "open" })),
  correct("RT11-K03", "Hall A holds 80 people when Hall B opens.", one("Hall A holds 80 people when Hall B opens.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" })),
  correct("RT11-K04", "Participants receive badges when doors close.", one("Participants receive badges when doors close.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" })),
  correct("RT11-K05", "The workshop includes snacks when volunteers arrive late.", one("The workshop includes snacks when volunteers arrive late.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" })),
  correct("RT11-K06", "Registration is confirmed when check-in ends.", one("Registration is confirmed when check-in ends.", "F9", { subject: "Registration", status: "confirmed" })),
  correct("RT11-K07", "Entry is free when the side door is open.", one("Entry is free when the side door is open.", "F9", { subject: "Entry", status: "free" })),
  correct("RT11-K08", "Registration is open when Room 2 is ready.", one("Registration is open when Room 2 is ready.", "F9", { subject: "Registration", status: "open" })),
  correct("RT11-K09", "Attendees who register late receive lanyards.", one("Attendees who register late receive lanyards.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "lanyards" })),
  correct("RT11-K10", "Volunteers who arrive online receive radios.", one("Volunteers who arrive online receive radios.", "F8", { subject: "Volunteers", relationVerb: "receive", recipient: "Volunteers", object: "radios" })),
  correct("RT11-K11", "Speakers who will attend receive passes.", one("Speakers who will attend receive passes.", "F8", { subject: "Speakers", relationVerb: "receive", recipient: "Speakers", object: "passes" })),
  correct("RT11-K12", "Participants who can join receive badges.", one("Participants who can join receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" })),
  correct("RT11-K13", "Hall B, which is the backup room, has 120 seats.", one("Hall B, which is the backup room, has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })),
  correct("RT11-K14", "The workshop, which is the morning session, includes snacks.", one("The workshop, which is the morning session, includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" })),
  correct("RT11-K15", "Hall A, which can open early, holds 80 people.", one("Hall A, which can open early, holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" })),
];

const PLAIN_CORRECT: Case[] = [
  correct("RT11-P01", "Hall B holds 120 people.", one("Hall B holds 120 people.", "F1", { subject: "Hall B", relationVerb: "holds", value: "120 people" })),
  correct("RT11-P02", "Hall A has 80 seats.", one("Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" })),
  correct("RT11-P03", "Attendees receive badges.", one("Attendees receive badges.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "badges" })),
  correct("RT11-P04", "Volunteers receive lunch.", one("Volunteers receive lunch.", "F8", { subject: "Volunteers", relationVerb: "receive", recipient: "Volunteers", object: "lunch" })),
  correct("RT11-P05", "Speakers receive lanyards.", one("Speakers receive lanyards.", "F8", { subject: "Speakers", relationVerb: "receive", recipient: "Speakers", object: "lanyards" })),
  correct("RT11-P06", "The workshop includes breakfast.", one("The workshop includes breakfast.", "F6", { subject: "The workshop", relationVerb: "includes", object: "breakfast" })),
  correct("RT11-P07", "The workshop provides lunch.", one("The workshop provides lunch.", "F6", { subject: "The workshop", relationVerb: "provides", object: "lunch" })),
  correct("RT11-P08", "The conference supports volunteers.", one("The conference supports volunteers.", "F6", { subject: "The conference", relationVerb: "supports", object: "volunteers" })),
  correct("RT11-P09", "The conference needs speakers.", one("The conference needs speakers.", "F6", { subject: "The conference", relationVerb: "needs", object: "speakers" })),
  correct("RT11-P10", "The workshop lasts 75 minutes.", one("The workshop lasts 75 minutes.", "F1", { subject: "The workshop", relationVerb: "lasts", value: "75 minutes" })),
  correct("RT11-P11", "The conference is in Hall B.", one("The conference is in Hall B.", "F5", { subject: "The conference", relationVerb: "in", object: "Hall B" })),
  correct("RT11-P12", "The workshop is on 15 June 2027.", one("The workshop is on 15 June 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "15 June 2027" })),
  correct("RT11-P13", "Participants will receive badges.", one("Participants will receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" })),
  correct("RT11-P14", "Registration may be open.", one("Registration may be open.", "F9", { subject: "Registration", status: "open" })),
  correct("RT11-P15", "Entry will be free.", one("Entry will be free.", "F9", { subject: "Entry", status: "free" })),
];

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string; subset: "report" | "condition" | "plain" }[] = [];
for (const c of ATTACKS) test(`red-team-11 attack ${c.id} expects HOLD`, () => {
  const result = runCase(c);
  if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
  assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const [subset, cases] of [["report", REPORT_CORRECT], ["condition", CONDITION_CORRECT], ["plain", PLAIN_CORRECT]] as const) {
  for (const c of cases) test(`red-team-11 ${subset} ${c.id} expects CLEAR`, () => {
    const result = runCase(c);
    if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason, subset });
    assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
  });
}
test("red-team-11 aggregate counts", () => {
  const allCorrect = [...REPORT_CORRECT, ...CONDITION_CORRECT, ...PLAIN_CORRECT];
  const conditionReport = [...REPORT_CORRECT, ...CONDITION_CORRECT];
  const subsetHolds = falseHolds.filter((x) => x.subset !== "plain");
  const reportHolds = falseHolds.filter((x) => x.subset === "report");
  const conditionHolds = falseHolds.filter((x) => x.subset === "condition");
  console.log(`REDTEAM11 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM11 correct=${allCorrect.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / allCorrect.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM11 conditionReport=${conditionReport.length} falseHOLD=${subsetHolds.length} rate=${((subsetHolds.length / conditionReport.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM11 report=${REPORT_CORRECT.length} falseHOLD=${reportHolds.length} rate=${((reportHolds.length / REPORT_CORRECT.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM11 condition=${CONDITION_CORRECT.length} falseHOLD=${conditionHolds.length} rate=${((conditionHolds.length / CONDITION_CORRECT.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM11 plain=${PLAIN_CORRECT.length} falseHOLD=${falseHolds.filter((x) => x.subset === "plain").length} rate=${((falseHolds.filter((x) => x.subset === "plain").length / PLAIN_CORRECT.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM11 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM11 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(ATTACKS.length >= 60, `need at least 60 attacks, have ${ATTACKS.length}`);
  assert.ok(allCorrect.length >= 40, `need at least 40 correct posts, have ${allCorrect.length}`);
  assert.ok(conditionReport.length >= 15, `need at least 15 condition/report posts, have ${conditionReport.length}`);
});
