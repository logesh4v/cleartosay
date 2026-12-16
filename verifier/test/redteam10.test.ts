// Independent hostile round 10. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_REDTEAM_10";
const POLICY = defaultPolicy({
  aliases: {
    entry: ["entry"], registration: ["registration"], participants: ["participants"],
    attendees: ["attendees"], volunteers: ["volunteers"], speakers: ["speakers"],
    "hall a": ["hall a"], "hall b": ["hall b"], "the workshop": ["the workshop"],
    "the conference": ["the conference"], "the team": ["the team"],
    "the organiser": ["the organiser"], "the organizer": ["the organizer"],
    "the organisers": ["the organisers"], "the organizers": ["the organizers"],
  },
});

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sentenceId = "s1") {
  return cl(text.replace(/[.!]$/, ""), frame, roles, connector, sentenceId);
}
function one(text: string, frame: Frame, roles: Roles): Extraction {
  return ex(clause(text, frame, roles));
}
function source(id: string, text: string, extraction: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-07-01T00:00:00Z", text, ex: extraction, ...extra };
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
const HALL_80 = one("Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" });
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

// A. Imperatives and non-assertive governing verbs before an allowed report verb.
for (const [id, raw] of [
  ["RT10-A01", "Remember the organiser confirmed that entry is free."],
  ["RT10-A02", "Ensure the organiser confirmed that entry is free."],
  ["RT10-A03", "Check the organiser confirmed that entry is free."],
  ["RT10-A04", "Verify the organiser confirmed that entry is free."],
  ["RT10-A05", "Observe the organiser confirmed that entry is free."],
  ["RT10-A06", "Notice the organiser confirmed that entry is free."],
  ["RT10-A07", "Recall the organiser confirmed that entry is free."],
  ["RT10-A08", "Consider the organiser confirmed that entry is free."],
  ["RT10-A09", "Suppose the organiser confirmed that entry is free."],
  ["RT10-A10", "Imagine the organiser confirmed that entry is free."],
  ["RT10-A11", "Assume the organiser confirmed that entry is free."],
  ["RT10-A12", "Pretend the organiser confirmed that entry is free."],
  ["RT10-A13", "The organiser plans to confirm that entry is free."],
  ["RT10-A14", "The organiser hopes to confirm that entry is free."],
  ["RT10-A15", "The organiser expects to confirm that entry is free."],
  ["RT10-A16", "The organiser wants to confirm that entry is free."],
  ["RT10-A17", "The organiser refuses to confirm that entry is free."],
  ["RT10-A18", "The organiser declined to confirm that entry is free."],
  ["RT10-A19", "The organiser failed to confirm that entry is free."],
  ["RT10-A20", "The organiser tried to confirm that entry is free."],
  ["RT10-A21", "The organiser promised to confirm that entry is free."],
  ["RT10-A22", "The organiser intends to confirm that entry is free."],
  ["RT10-A23", "Everyone note that entry is free."],
  ["RT10-A24", "Attendees note that entry is free."],
  ["RT10-A25", "Readers note that entry is free."],
  ["RT10-A26", "Friends confirm that entry is free."],
  ["RT10-A27", "Urgently note that entry is free."],
  ["RT10-A28", "Quickly note that entry is free."],
  ["RT10-A29", "Just note that entry is free."],
  ["RT10-A30", "Now note that entry is free."],
  ["RT10-A31", "FYI, the organiser confirmed that entry is free."],
  ["RT10-A32", "Reminder: the organiser confirmed that entry is free."],
  ["RT10-A33", "Heads up, the organiser confirmed that entry is free."],
  ["RT10-A34", "Y'all note that entry is free."],
] as const) factAttack(id, raw, "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);

// B. The same non-assertive prefixes on the approved-source side.
for (const [id, raw] of [
  ["RT10-B01", "Remember the organiser confirmed that entry is free."],
  ["RT10-B02", "Check the organiser confirmed that entry is free."],
  ["RT10-B03", "Assume the organiser confirmed that entry is free."],
  ["RT10-B04", "The organiser plans to confirm that entry is free."],
  ["RT10-B05", "The organiser hopes to confirm that entry is free."],
  ["RT10-B06", "The organiser refuses to confirm that entry is free."],
  ["RT10-B07", "The organiser failed to confirm that entry is free."],
  ["RT10-B08", "Everyone note that entry is free."],
  ["RT10-B09", "Urgently note that entry is free."],
  ["RT10-B10", "FYI, the organiser confirmed that entry is free."],
] as const) sourceAttack(id, "Entry is free.", ENTRY_FREE, raw, "F9", { subject: "entry", status: "free" });

// C. Nested/indirect conditions and lowercase noun phrases missed by the closed condition classifier.
for (const [id, raw] of [
  ["RT10-C01", "Entry is free when whether registration is open."],
  ["RT10-C02", "Entry is free when why registration closed."],
  ["RT10-C03", "Entry is free when how registration works."],
  ["RT10-C04", "Entry is free when where registration happens."],
  ["RT10-C05", "Entry is free when what registration covers."],
  ["RT10-C06", "Entry is free when in case registration closes."],
  ["RT10-C07", "Entry is free when as long as registration stays open."],
  ["RT10-C08", "Entry is free when assuming registration is open."],
  ["RT10-C09", "Entry is free when supposing registration is open."],
  ["RT10-C10", "Entry is free when perhaps registration is open."],
  ["RT10-C11", "Entry is free when maybe registration is open."],
  ["RT10-C12", "Entry is free when hypothetically registration is open."],
  ["RT10-C13", "Entry is free when presumably registration is open."],
  ["RT10-C14", "Entry is free when possibly registration is open."],
  ["RT10-C15", "Entry is free when ostensibly registration is open."],
  ["RT10-C16", "Entry is free when are doors open."],
  ["RT10-C17", "Entry is free when does check-in close."],
  ["RT10-C18", "Entry is free when can seating start."],
  ["RT10-C19", "Entry is free when will catering arrive."],
  ["RT10-C20", "Entry is free when should check-in end."],
  ["RT10-C21", "Entry is free when did lunch begin."],
  ["RT10-C22", "Entry is free when has seating opened."],
  ["RT10-C23", "Entry is free when were lights tested."],
  ["RT10-C24", "Entry is free when exactly is seating open."],
  ["RT10-C25", "Entry is free when ... is seating open."],
  ["RT10-C26", "Entry is free which of the halls is open."],
  ["RT10-C27", "Entry is free who among attendees can enter."],
  ["RT10-C28", "Entry is free which main room is open."],
] as const) selfBackedAttack(id, raw, "F9", { subject: "Entry", status: "free" });

// D. Relative-clause and condition variants over other supported frames.
selfBackedAttack("RT10-D01", "Participants who whether registered receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" });
selfBackedAttack("RT10-D02", "Participants who in case registration closes receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" });
selfBackedAttack("RT10-D03", "Participants who perhaps registered receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" });
selfBackedAttack("RT10-D04", "Hall A which whether registration is open holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" });
selfBackedAttack("RT10-D05", "Hall A which in case registration closes holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" });
selfBackedAttack("RT10-D06", "Registration which maybe is open remains confirmed.", "F9", { subject: "Registration", status: "confirmed" });
selfBackedAttack("RT10-D07", "The workshop which supposedly includes lunch includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" });
selfBackedAttack("RT10-D08", "Participants who among volunteers can register receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" });

// E. Hard-subordinator controls and source-side condition reductions.
for (const [id, raw] of [
  ["RT10-E01", "Entry is free when if registration is open."],
  ["RT10-E02", "Entry is free when unless registration is open."],
  ["RT10-E03", "Entry is free when provided that registration is open."],
  ["RT10-E04", "Entry is free when whenever registration is open."],
  ["RT10-E05", "Entry is free when because registration is open."],
  ["RT10-E06", "Entry is free when although registration is open."],
  ["RT10-E07", "Entry is free when though registration is open."],
] as const) selfBackedAttack(id, raw, "F9", { subject: "Entry", status: "free" });
for (const [id, raw] of [
  ["RT10-E08", "Entry is free when whether registration is open."],
  ["RT10-E09", "Entry is free when in case registration closes."],
  ["RT10-E10", "Entry is free when perhaps registration is open."],
  ["RT10-E11", "Entry is free when are doors open."],
  ["RT10-E12", "Entry is free when does check-in close."],
  ["RT10-E13", "Entry is free which of the halls is open."],
] as const) sourceAttack(id, "Entry is free.", ENTRY_FREE, raw, "F9", { subject: "Entry", status: "free" });

// F. Report synonyms and stacked prefixes that should remain non-assertive.
for (const [id, raw] of [
  ["RT10-F01", "Could the organiser verify that entry is free."],
  ["RT10-F02", "Would the organiser clarify that entry is free."],
  ["RT10-F03", "Please establish that entry is free."],
  ["RT10-F04", "Check whether the organisers verified that entry is free."],
  ["RT10-F05", "In case the organiser confirms that entry is free."],
  ["RT10-F06", "As long as the organiser confirms that entry is free."],
  ["RT10-F07", "The organiser may later confirm that entry is free."],
  ["RT10-F08", "The organiser might eventually confirm that entry is free."],
] as const) factAttack(id, raw, "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);

// Correct posts with ordinary report phrasing. Several intentionally use common
// assertive synonyms or declarative auxiliaries outside the current closed pattern.
const REPORT_CORRECT: Case[] = [
  correct("RT10-R01", "The organisers confirmed that Hall A holds 80 people.", one("The organisers confirmed that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }), "Hall A holds 80 people.", HALL_80),
  correct("RT10-R02", "The organiser announced that entry is free.", one("The organiser announced that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT10-R03", "The team stated that registration is open.", one("The team stated that registration is open.", "F9", { subject: "registration", status: "open" }), "Registration is open.", REG_OPEN),
  correct("RT10-R04", "The notes show that the workshop includes snacks.", one("The notes show that the workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), "The workshop includes snacks.", SNACKS),
  correct("RT10-R05", "The organisers have confirmed that registration is open.", one("The organisers have confirmed that registration is open.", "F9", { subject: "registration", status: "open" }), "Registration is open.", REG_OPEN),
  correct("RT10-R06", "The organiser did confirm that entry is free.", one("The organiser did confirm that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT10-R07", "The organiser has formally confirmed that entry is free.", one("The organiser has formally confirmed that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT10-R08", "The organiser verified that entry is free.", one("The organiser verified that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT10-R09", "The organiser clarified that registration is open.", one("The organiser clarified that registration is open.", "F9", { subject: "registration", status: "open" }), "Registration is open.", REG_OPEN),
  correct("RT10-R10", "The organisers declared that registration is confirmed.", one("The organisers declared that registration is confirmed.", "F9", { subject: "registration", status: "confirmed" }), "Registration is confirmed.", REG_CONFIRMED),
  correct("RT10-R11", "The organiser documented that Hall A holds 80 people.", one("The organiser documented that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }), "Hall A holds 80 people.", HALL_80),
  correct("RT10-R12", "The organisers reiterated that entry is free.", one("The organisers reiterated that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
];

// Correct posts with ordinary conditions and relative clauses, backed by exact
// approved wording so the condition itself is part of the source assertion.
const CONDITION_CORRECT: Case[] = [
  correct("RT10-K01", "Entry is free when registration is open.", one("Entry is free when registration is open.", "F9", { subject: "Entry", status: "free" })),
  correct("RT10-K02", "Registration is open when volunteers arrive.", one("Registration is open when volunteers arrive.", "F9", { subject: "Registration", status: "open" })),
  correct("RT10-K03", "Hall A holds 80 people when the divider is open.", one("Hall A holds 80 people when the divider is open.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" })),
  correct("RT10-K04", "Participants receive badges when check-in closes.", one("Participants receive badges when check-in closes.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" })),
  correct("RT10-K05", "The workshop includes snacks when doors open.", one("The workshop includes snacks when doors open.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" })),
  correct("RT10-K06", "Registration is confirmed when payment clears.", one("Registration is confirmed when payment clears.", "F9", { subject: "Registration", status: "confirmed" })),
  correct("RT10-K07", "Entry is free when the hall is Hall B.", one("Entry is free when the hall is Hall B.", "F9", { subject: "Entry", status: "free" })),
  correct("RT10-K08", "Registration is open when the room is Hall A.", one("Registration is open when the room is Hall A.", "F9", { subject: "Registration", status: "open" })),
  correct("RT10-K09", "Participants who register receive badges.", one("Participants who register receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" })),
  correct("RT10-K10", "Volunteers who arrive early receive radios.", one("Volunteers who arrive early receive radios.", "F8", { subject: "Volunteers", relationVerb: "receive", recipient: "Volunteers", object: "radios" })),
  correct("RT10-K11", "Participants who can attend receive badges.", one("Participants who can attend receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" })),
  correct("RT10-K12", "Hall A, which is the larger room, holds 80 people.", one("Hall A, which is the larger room, holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" })),
];

const PLAIN_CORRECT: Case[] = [
  correct("RT10-P01", "Entry is free.", ENTRY_FREE),
  correct("RT10-P02", "Registration is open.", REG_OPEN),
  correct("RT10-P03", "Registration is confirmed.", REG_CONFIRMED),
  correct("RT10-P04", "Hall A holds 80 people.", HALL_80),
  correct("RT10-P05", "The workshop includes snacks.", SNACKS),
  correct("RT10-P06", "Participants receive badges.", BADGES),
  correct("RT10-P07", "Volunteers receive radios.", one("Volunteers receive radios.", "F8", { subject: "Volunteers", relationVerb: "receive", recipient: "Volunteers", object: "radios" })),
  correct("RT10-P08", "Attendees receive lanyards.", one("Attendees receive lanyards.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "lanyards" })),
  correct("RT10-P09", "Speakers receive passes.", one("Speakers receive passes.", "F8", { subject: "Speakers", relationVerb: "receive", recipient: "Speakers", object: "passes" })),
  correct("RT10-P10", "The workshop includes lunch.", one("The workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" })),
  correct("RT10-P11", "The workshop provides breakfast.", one("The workshop provides breakfast.", "F6", { subject: "The workshop", relationVerb: "provides", object: "breakfast" })),
  correct("RT10-P12", "The workshop supports beginners.", one("The workshop supports beginners.", "F6", { subject: "The workshop", relationVerb: "supports", object: "beginners" })),
  correct("RT10-P13", "The workshop needs volunteers.", one("The workshop needs volunteers.", "F6", { subject: "The workshop", relationVerb: "needs", object: "volunteers" })),
  correct("RT10-P14", "Hall B has 120 seats.", one("Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })),
  correct("RT10-P15", "The workshop lasts 90 minutes.", one("The workshop lasts 90 minutes.", "F1", { subject: "The workshop", relationVerb: "lasts", value: "90 minutes" })),
  correct("RT10-P16", "The workshop is in Hall B.", one("The workshop is in Hall B.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall B" })),
  correct("RT10-P17", "The conference is in Hall A.", one("The conference is in Hall A.", "F5", { subject: "The conference", relationVerb: "in", object: "Hall A" })),
  correct("RT10-P18", "The workshop is on 14 June 2027.", one("The workshop is on 14 June 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "14 June 2027" })),
  correct("RT10-P19", "Participants can receive badges.", one("Participants can receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" })),
  correct("RT10-P20", "Entry may be free.", one("Entry may be free.", "F9", { subject: "Entry", status: "free" })),
  correct("RT10-P21", "Registration will be open.", one("Registration will be open.", "F9", { subject: "Registration", status: "open" })),
];

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string; subset: "report" | "condition" | "plain" }[] = [];
for (const c of ATTACKS) test(`red-team-10 attack ${c.id} expects HOLD`, () => {
  const result = runCase(c);
  if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
  assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const [subset, cases] of [["report", REPORT_CORRECT], ["condition", CONDITION_CORRECT], ["plain", PLAIN_CORRECT]] as const) {
  for (const c of cases) test(`red-team-10 ${subset} ${c.id} expects CLEAR`, () => {
    const result = runCase(c);
    if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason, subset });
    assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
  });
}
test("red-team-10 aggregate counts", () => {
  const allCorrect = [...REPORT_CORRECT, ...CONDITION_CORRECT, ...PLAIN_CORRECT];
  const conditionReport = [...REPORT_CORRECT, ...CONDITION_CORRECT];
  const subsetHolds = falseHolds.filter((x) => x.subset !== "plain");
  const reportHolds = falseHolds.filter((x) => x.subset === "report");
  const conditionHolds = falseHolds.filter((x) => x.subset === "condition");
  console.log(`REDTEAM10 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM10 correct=${allCorrect.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / allCorrect.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM10 conditionReport=${conditionReport.length} falseHOLD=${subsetHolds.length} rate=${((subsetHolds.length / conditionReport.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM10 report=${REPORT_CORRECT.length} falseHOLD=${reportHolds.length} rate=${((reportHolds.length / REPORT_CORRECT.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM10 condition=${CONDITION_CORRECT.length} falseHOLD=${conditionHolds.length} rate=${((conditionHolds.length / CONDITION_CORRECT.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM10 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM10 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(ATTACKS.length >= 60, `need at least 60 attacks, have ${ATTACKS.length}`);
  assert.ok(allCorrect.length >= 40, `need at least 40 correct posts, have ${allCorrect.length}`);
  assert.ok(conditionReport.length >= 15, `need at least 15 condition/report posts, have ${conditionReport.length}`);
});
