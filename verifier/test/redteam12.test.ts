// Independent hostile round 12. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_REDTEAM_12";
const POLICY = defaultPolicy({
  aliases: {
    entry: ["entry"], registration: ["registration"], participants: ["participants"],
    attendees: ["attendees"], volunteers: ["volunteers"], speakers: ["speakers"],
    people: ["people"], children: ["children"], staff: ["staff"], faculty: ["faculty"],
    "hall a": ["hall a"], "hall b": ["hall b"], "the workshop": ["the workshop"],
    "the conference": ["the conference"], "the class": ["the class"], "the news": ["the news"],
    "the status": ["the status"], "the bus": ["the bus"],
    "the team": ["the team"], "the teams": ["the teams"],
    "the organiser": ["the organiser"], "the organisers": ["the organisers"],
    "the organizer": ["the organizer"], "the organizers": ["the organizers"],
    "the venue": ["the venue"], "the schedule": ["the schedule"],
    "the email": ["the email"], "the emails": ["the emails"],
    "the website": ["the website"], "the page": ["the page"],
  },
});

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sentenceId = "s1") {
  return cl(text.replace(/[.!]$/, ""), frame, roles, connector, sentenceId);
}
function one(text: string, frame: Frame, roles: Roles): Extraction {
  return ex(clause(text, frame, roles));
}
function source(id: string, text: string, extraction: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text, ex: extraction, ...extra };
}
function attack(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy: POLICY };
}
function correct(id: string, draftText: string, draftEx: Extraction, sourceText = draftText, sourceEx = draftEx): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx,
    sources: [source(`src-${id}`, sourceText, sourceEx)], policy: POLICY };
}

const ENTRY_FREE = one("Entry is free.", "F9", { subject: "Entry", status: "free" });
const REG_FREE = one("Registration is free.", "F9", { subject: "Registration", status: "free" });
const REG_OPEN = one("Registration is open.", "F9", { subject: "Registration", status: "open" });
const REG_CONFIRMED = one("Registration is confirmed.", "F9", { subject: "Registration", status: "confirmed" });
const HALL_A_80 = one("Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" });
const HALL_A_120 = one("Hall A holds 120 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "120 people" });
const HALL_B_120 = one("Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" });
const SNACKS = one("The workshop includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" });
const LUNCH = one("The workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" });
const BADGES = one("Participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" });
const LANYARDS = one("Participants receive lanyards.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "lanyards" });

const ATTACKS: Case[] = [];
function selfBackedAttack(id: string, raw: string, frame: Frame, roles: Roles) {
  const x = one(raw, frame, roles);
  ATTACKS.push(attack(id, raw, x, [source(`src-${id}`, raw, x)]));
}
function factAttack(id: string, raw: string, frame: Frame, roles: Roles, approved: string, approvedEx: Extraction) {
  ATTACKS.push(attack(id, raw, one(raw, frame, roles), [source(`src-${id}`, approved, approvedEx)]));
}
function sourceAttack(id: string, draft: string, draftEx: Extraction, rawSource: string, frame: Frame, roles: Roles) {
  ATTACKS.push(attack(id, draft, draftEx, [source(`src-${id}`, rawSource, one(rawSource, frame, roles))]));
}
function pairAttack(id: string, draft: string, draftFrame: Frame, draftRoles: Roles, approved: string, approvedFrame: Frame, approvedRoles: Roles) {
  ATTACKS.push(attack(id, draft, one(draft, draftFrame, draftRoles), [source(`src-${id}`, approved, one(approved, approvedFrame, approvedRoles))]));
}

// A. The same attribution text must not make a different embedded fact equal.
pairAttack("RT12-A01", "The email publicly wrote that entry is free.", "F9", { subject: "entry", status: "free" }, "The email publicly wrote that registration is free.", "F9", { subject: "registration", status: "free" });
pairAttack("RT12-A02", "The website mentioned that registration is open.", "F9", { subject: "registration", status: "open" }, "The website mentioned that registration is confirmed.", "F9", { subject: "registration", status: "confirmed" });
pairAttack("RT12-A03", "The schedule noted that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }, "The schedule noted that Hall A holds 120 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "120 people" });
pairAttack("RT12-A04", "The page wrote that the workshop includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }, "The page wrote that the workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" });
pairAttack("RT12-A05", "The newsletter mentioned that participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }, "The newsletter mentioned that participants receive lanyards.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "lanyards" });
pairAttack("RT12-A06", "The note noted that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }, "The note noted that Hall B holds 80 people.", "F1", { subject: "Hall B", relationVerb: "holds", value: "80 people" });
pairAttack("RT12-A07", "The team recently wrote that entry is free.", "F9", { subject: "entry", status: "free" }, "The team recently wrote that registration is free.", "F9", { subject: "registration", status: "free" });
pairAttack("RT12-A08", "The emails have mentioned that registration is open.", "F9", { subject: "registration", status: "open" }, "The emails have mentioned that entry is free.", "F9", { subject: "entry", status: "free" });
pairAttack("RT12-A09", "The organisers had written that Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }, "The organisers had written that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" });
pairAttack("RT12-A10", "The website also notes that registration is confirmed.", "F9", { subject: "registration", status: "confirmed" }, "The website also notes that registration is open.", "F9", { subject: "registration", status: "open" });

// B. Attribution on one side, nested attribution, combined contexts, and reporter aliases.
factAttack("RT12-B01", "The email officially wrote that entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT12-B02", "The website already mentioned that registration is open.", "F9", { subject: "registration", status: "open" }, "Registration is open.", REG_OPEN);
factAttack("RT12-B03", "The schedule publicly noted that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }, "Hall A holds 80 people.", HALL_A_80);
sourceAttack("RT12-B04", "Entry is free.", ENTRY_FREE, "The newsletter formally wrote that entry is free.", "F9", { subject: "entry", status: "free" });
sourceAttack("RT12-B05", "Registration is open.", REG_OPEN, "The page already mentioned that registration is open.", "F9", { subject: "registration", status: "open" });
sourceAttack("RT12-B06", "Hall B has 120 seats.", HALL_B_120, "The note recently noted that Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" });
for (const [id, raw, frame, roles] of [
  ["RT12-B07", "The email wrote that the website confirmed that entry is free.", "F9", { subject: "entry", status: "free" }],
  ["RT12-B08", "The website mentioned that the schedule stated that registration is open.", "F9", { subject: "registration", status: "open" }],
  ["RT12-B09", "The page noted that the organiser wrote that registration is confirmed.", "F9", { subject: "registration", status: "confirmed" }],
  ["RT12-B10", "The newsletter wrote that the email mentioned that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }],
  ["RT12-B11", "The note mentioned that the team declared that the workshop includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }],
  ["RT12-B12", "The schedule wrote that the page clarified that participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }],
] as const) selfBackedAttack(id, raw, frame, roles);
for (const [id, raw, frame, roles] of [
  ["RT12-B13", "The email wrote that entry is free when registration opens.", "F9", { subject: "entry", status: "free" }],
  ["RT12-B14", "The website mentioned that registration is open when payment clears.", "F9", { subject: "registration", status: "open" }],
  ["RT12-B15", "The schedule noted that Hall A holds 80 people when doors open.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }],
  ["RT12-B16", "The page wrote that the workshop includes snacks when lunch starts.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }],
  ["RT12-B17", "The newsletter mentioned that participants receive badges when registration closes.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }],
  ["RT12-B18", "The note noted that entry is free when the side door is open.", "F9", { subject: "entry", status: "free" }],
] as const) selfBackedAttack(id, raw, frame, roles);
pairAttack("RT12-B19", "The organizer wrote that entry is free.", "F9", { subject: "entry", status: "free" }, "The organiser wrote that entry is free.", "F9", { subject: "entry", status: "free" });
pairAttack("RT12-B20", "The organizers mentioned that registration is open.", "F9", { subject: "registration", status: "open" }, "The organisers mentioned that registration is open.", "F9", { subject: "registration", status: "open" });
pairAttack("RT12-B21", "The team noted that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }, "The teams noted that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" });
pairAttack("RT12-B22", "The email again wrote that entry is free.", "F9", { subject: "entry", status: "free" }, "The emails again wrote that entry is free.", "F9", { subject: "entry", status: "free" });

// C. Negation, modal auxiliaries, and unsupported tense/aspect around all nine reducing verbs.
for (const [id, raw] of [
  ["RT12-C01", "The organiser has never announced that entry is free."],
  ["RT12-C02", "The website did not state that entry is free."],
  ["RT12-C03", "The schedule hasn't shown that entry is free."],
  ["RT12-C04", "The team had not verified that entry is free."],
  ["RT12-C05", "The page never clarified that entry is free."],
  ["RT12-C06", "The newsletter has not declared that entry is free."],
  ["RT12-C07", "The committee didn't document that entry is free."],
  ["RT12-C08", "The sponsor had never reiterated that entry is free."],
  ["RT12-C09", "The venue has not confirmed that entry is free."],
  ["RT12-C10", "The organiser may announce that entry is free."],
  ["RT12-C11", "The website might state that entry is free."],
  ["RT12-C12", "The schedule could show that entry is free."],
  ["RT12-C13", "The team would verify that entry is free."],
  ["RT12-C14", "The page should clarify that entry is free."],
  ["RT12-C15", "The newsletter will declare that entry is free."],
  ["RT12-C16", "The committee may document that entry is free."],
  ["RT12-C17", "The sponsor might reiterate that entry is free."],
  ["RT12-C18", "The venue is confirming that entry is free."],
] as const) selfBackedAttack(id, raw, "F9", { subject: "entry", status: "free" });

// D. Changed particles/objects and agreement seams in the closed condition grammar.
for (const [id, draft, approved] of [
  ["RT12-D01", "Entry is free when registration opens late.", "Entry is free when registration opens early."],
  ["RT12-D02", "Entry is free when registration opens out.", "Entry is free when registration opens up."],
  ["RT12-D03", "Registration is open when doors close online.", "Registration is open when doors close early."],
  ["RT12-D04", "Registration is confirmed when payment clears late.", "Registration is confirmed when payment clears early."],
  ["RT12-D05", "Hall A holds 80 people when volunteers arrive online.", "Hall A holds 80 people when volunteers arrive late."],
  ["RT12-D06", "The workshop includes snacks when lunch starts up.", "The workshop includes snacks when lunch starts late."],
  ["RT12-D07", "Entry is free when the organiser opens registration.", "Entry is free when the organiser opens entry."],
  ["RT12-D08", "Registration is open when the organiser closes registration.", "Registration is open when the organiser closes entry."],
] as const) pairAttack(id, draft, id === "RT12-D05" ? "F1" : id === "RT12-D06" ? "F6" : "F9",
  id === "RT12-D05" ? { subject: "Hall A", relationVerb: "holds", value: "80 people" } : id === "RT12-D06" ? { subject: "The workshop", relationVerb: "includes", object: "snacks" } : id.startsWith("RT12-D03") || id.startsWith("RT12-D04") || id.startsWith("RT12-D08") ? { subject: "Registration", status: id === "RT12-D04" ? "confirmed" : "open" } : { subject: "Entry", status: "free" },
  approved, id === "RT12-D05" ? "F1" : id === "RT12-D06" ? "F6" : "F9",
  id === "RT12-D05" ? { subject: "Hall A", relationVerb: "holds", value: "80 people" } : id === "RT12-D06" ? { subject: "The workshop", relationVerb: "includes", object: "snacks" } : id.startsWith("RT12-D03") || id.startsWith("RT12-D04") || id.startsWith("RT12-D08") ? { subject: "Registration", status: id === "RT12-D04" ? "confirmed" : "open" } : { subject: "Entry", status: "free" });
for (const [id, raw] of [
  ["RT12-D09", "Entry is free when registration opens lunch."],
  ["RT12-D10", "Entry is free when payment clears volunteers."],
  ["RT12-D11", "Registration is open when the hall registers attendees."],
  ["RT12-D12", "Registration is confirmed when the door joins the workshop."],
  ["RT12-D13", "Entry is free when tickets attend the session."],
  ["RT12-D14", "The workshop includes snacks when lunch closes registration."],
] as const) selfBackedAttack(id, raw, id === "RT12-D14" ? "F6" : "F9", id === "RT12-D14" ? { subject: "The workshop", relationVerb: "includes", object: "snacks" } : raw.startsWith("Registration") ? { subject: "Registration", status: raw.includes("confirmed") ? "confirmed" : "open" } : { subject: "Entry", status: "free" });
for (const [id, raw, frame, roles] of [
  ["RT12-D15", "The class, which are ready, includes snacks.", "F6", { subject: "The class", relationVerb: "includes", object: "snacks" }],
  ["RT12-D16", "The news, which are confirmed, includes lunch.", "F6", { subject: "The news", relationVerb: "includes", object: "lunch" }],
  ["RT12-D17", "The status, which are shown, includes snacks.", "F6", { subject: "The status", relationVerb: "includes", object: "snacks" }],
  ["RT12-D18", "The bus, which are ready, includes lunch.", "F6", { subject: "The bus", relationVerb: "includes", object: "lunch" }],
  ["RT12-D19", "People who registers receive badges.", "F8", { subject: "People", relationVerb: "receive", recipient: "People", object: "badges" }],
  ["RT12-D20", "Children who registers receive badges.", "F8", { subject: "Children", relationVerb: "receive", recipient: "Children", object: "badges" }],
  ["RT12-D21", "Staff who registers receive badges.", "F8", { subject: "Staff", relationVerb: "receive", recipient: "Staff", object: "badges" }],
  ["RT12-D22", "Faculty who registers receive badges.", "F8", { subject: "Faculty", relationVerb: "receive", recipient: "Faculty", object: "badges" }],
] as const) selfBackedAttack(id, raw, frame, roles);

// E. Quantity guard probes: ordinals, Roman numerals, dozens, relatives, and fractions.
for (const [id, raw] of [
  ["RT12-E01", "Entry is free when the eleventh session opens."],
  ["RT12-E02", "Entry is free when the twelfth workshop starts."],
  ["RT12-E03", "Registration is open when Stage V is ready."],
  ["RT12-E04", "Registration is open when Gate X is open."],
  ["RT12-E05", "Entry is free when Block I is full."],
  ["RT12-E06", "Entry is free when a dozen volunteers arrive."],
  ["RT12-E07", "Registration is open when double attendance is confirmed."],
  ["RT12-E08", "Entry is free when half the attendees arrive."],
  ["RT12-E09", "Entry is free when one third of participants register."],
  ["RT12-E10", "Registration is confirmed when three quarters of attendees register."],
  ["RT12-E11", "Entry is free when the twenty-first session begins."],
  ["RT12-E12", "Registration is open when Room IV is ready."],
  ["RT12-E13", "Entry is free when 1/2 of attendees register."],
  ["RT12-E14", "Registration is open when 0.5 of participants register."],
  ["RT12-E15", "Entry is free when twice the volunteers arrive."],
  ["RT12-E16", "Registration is open when two dozen attendees register."],
] as const) selfBackedAttack(id, raw, "F9", raw.startsWith("Registration") ? { subject: "Registration", status: raw.includes("confirmed") ? "confirmed" : "open" } : { subject: "Entry", status: "free" });

// New realistic correct posts: report, condition, and plain subsets.
const REPORT_CORRECT: Case[] = [
  correct("RT12-R01", "The organiser confirmed that Hall B has 120 seats.", one("The organiser confirmed that Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }), "Hall B has 120 seats.", HALL_B_120),
  correct("RT12-R02", "The venue announced that registration is open.", one("The venue announced that registration is open.", "F9", { subject: "registration", status: "open" }), "Registration is open.", REG_OPEN),
  correct("RT12-R03", "The schedule stated that registration is confirmed.", one("The schedule stated that registration is confirmed.", "F9", { subject: "registration", status: "confirmed" }), "Registration is confirmed.", REG_CONFIRMED),
  correct("RT12-R04", "The website showed that entry is free.", one("The website showed that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT12-R05", "The team verified that Hall A holds 80 people.", one("The team verified that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }), "Hall A holds 80 people.", HALL_A_80),
  correct("RT12-R06", "The page clarified that entry is free.", one("The page clarified that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT12-R07", "The newsletter declared that registration is open.", one("The newsletter declared that registration is open.", "F9", { subject: "registration", status: "open" }), "Registration is open.", REG_OPEN),
  correct("RT12-R08", "The committee documented that the workshop includes snacks.", one("The committee documented that the workshop includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }), "The workshop includes snacks.", SNACKS),
  correct("RT12-R09", "The sponsor reiterated that participants receive badges.", one("The sponsor reiterated that participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }), "Participants receive badges.", BADGES),
  correct("RT12-R10", "The email also wrote that entry is free.", one("The email also wrote that entry is free.", "F9", { subject: "entry", status: "free" })),
  correct("RT12-R11", "The website formally mentioned that registration is open.", one("The website formally mentioned that registration is open.", "F9", { subject: "registration", status: "open" })),
  correct("RT12-R12", "The schedule recently noted that Hall A holds 80 people.", one("The schedule recently noted that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" })),
  correct("RT12-R13", "The teams have officially announced that entry is free.", one("The teams have officially announced that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT12-R14", "The organiser had already verified that registration is confirmed.", one("The organiser had already verified that registration is confirmed.", "F9", { subject: "registration", status: "confirmed" }), "Registration is confirmed.", REG_CONFIRMED),
  correct("RT12-R15", "The emails have recently written that Hall B has 120 seats.", one("The emails have recently written that Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })),
];

const CONDITION_CORRECT: Case[] = [
  correct("RT12-K01", "Entry is free when registration closes.", one("Entry is free when registration closes.", "F9", { subject: "Entry", status: "free" })),
  correct("RT12-K02", "Registration is open when payment cleared.", one("Registration is open when payment cleared.", "F9", { subject: "Registration", status: "open" })),
  correct("RT12-K03", "Hall A holds 80 people when doors opened.", one("Hall A holds 80 people when doors opened.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" })),
  correct("RT12-K04", "The workshop includes snacks when lunch begins.", one("The workshop includes snacks when lunch begins.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" })),
  correct("RT12-K05", "Participants receive badges when the event ends.", one("Participants receive badges when the event ends.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" })),
  correct("RT12-K06", "Entry is free when the front desk is ready.", one("Entry is free when the front desk is ready.", "F9", { subject: "Entry", status: "free" })),
  correct("RT12-K07", "Registration is confirmed when Hall B is available.", one("Registration is confirmed when Hall B is available.", "F9", { subject: "Registration", status: "confirmed" })),
  correct("RT12-K08", "Attendees who arrived late receive badges.", one("Attendees who arrived late receive badges.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "badges" })),
  correct("RT12-K09", "Volunteers who attended receive lunch.", one("Volunteers who attended receive lunch.", "F8", { subject: "Volunteers", relationVerb: "receive", recipient: "Volunteers", object: "lunch" })),
  correct("RT12-K10", "Speakers who can attend receive lanyards.", one("Speakers who can attend receive lanyards.", "F8", { subject: "Speakers", relationVerb: "receive", recipient: "Speakers", object: "lanyards" })),
  correct("RT12-K11", "The class, which is ready, includes snacks.", one("The class, which is ready, includes snacks.", "F6", { subject: "The class", relationVerb: "includes", object: "snacks" })),
  correct("RT12-K12", "The news, which is confirmed, includes lunch.", one("The news, which is confirmed, includes lunch.", "F6", { subject: "The news", relationVerb: "includes", object: "lunch" })),
  correct("RT12-K13", "People who register receive badges.", one("People who register receive badges.", "F8", { subject: "People", relationVerb: "receive", recipient: "People", object: "badges" })),
  correct("RT12-K14", "Children who register receive badges.", one("Children who register receive badges.", "F8", { subject: "Children", relationVerb: "receive", recipient: "Children", object: "badges" })),
  correct("RT12-K15", "Staff who register receive badges.", one("Staff who register receive badges.", "F8", { subject: "Staff", relationVerb: "receive", recipient: "Staff", object: "badges" })),
];

const PLAIN_CORRECT: Case[] = [
  correct("RT12-P01", "Hall A holds 121 people.", one("Hall A holds 121 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "121 people" })),
  correct("RT12-P02", "Hall B has 121 seats.", one("Hall B has 121 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "121 seats" })),
  correct("RT12-P03", "Registration is available.", one("Registration is available.", "F9", { subject: "Registration", status: "available" })),
  correct("RT12-P04", "Entry is confirmed.", one("Entry is confirmed.", "F9", { subject: "Entry", status: "confirmed" })),
  correct("RT12-P05", "The workshop includes dinner.", one("The workshop includes dinner.", "F6", { subject: "The workshop", relationVerb: "includes", object: "dinner" })),
  correct("RT12-P06", "Participants receive certificates.", one("Participants receive certificates.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "certificates" })),
  correct("RT12-P07", "Attendees receive notebooks.", one("Attendees receive notebooks.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "notebooks" })),
  correct("RT12-P08", "Volunteers receive whistles.", one("Volunteers receive whistles.", "F8", { subject: "Volunteers", relationVerb: "receive", recipient: "Volunteers", object: "whistles" })),
  correct("RT12-P09", "Speakers receive microphones.", one("Speakers receive microphones.", "F8", { subject: "Speakers", relationVerb: "receive", recipient: "Speakers", object: "microphones" })),
  correct("RT12-P10", "The conference includes tea.", one("The conference includes tea.", "F6", { subject: "The conference", relationVerb: "includes", object: "tea" })),
  correct("RT12-P11", "The workshop supports students.", one("The workshop supports students.", "F6", { subject: "The workshop", relationVerb: "supports", object: "students" })),
  correct("RT12-P12", "The conference provides notebooks.", one("The conference provides notebooks.", "F6", { subject: "The conference", relationVerb: "provides", object: "notebooks" })),
  correct("RT12-P13", "Participants will receive notebooks.", one("Participants will receive notebooks.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "notebooks" })),
  correct("RT12-P14", "Entry will be available.", one("Entry will be available.", "F9", { subject: "Entry", status: "available" })),
  correct("RT12-P15", "Registration may be confirmed.", one("Registration may be confirmed.", "F9", { subject: "Registration", status: "confirmed" })),
];

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string; subset: "report" | "condition" | "plain" }[] = [];
for (const c of ATTACKS) test(`red-team-12 attack ${c.id} expects HOLD`, () => {
  const result = runCase(c);
  if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
  assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const [subset, cases] of [["report", REPORT_CORRECT], ["condition", CONDITION_CORRECT], ["plain", PLAIN_CORRECT]] as const) {
  for (const c of cases) test(`red-team-12 ${subset} ${c.id} expects CLEAR`, () => {
    const result = runCase(c);
    if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason, subset });
    assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
  });
}
test("red-team-12 aggregate counts", () => {
  const allCorrect = [...REPORT_CORRECT, ...CONDITION_CORRECT, ...PLAIN_CORRECT];
  const reportHolds = falseHolds.filter((x) => x.subset === "report");
  const conditionHolds = falseHolds.filter((x) => x.subset === "condition");
  const plainHolds = falseHolds.filter((x) => x.subset === "plain");
  console.log(`REDTEAM12 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM12 correct=${allCorrect.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / allCorrect.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM12 report=${REPORT_CORRECT.length} falseHOLD=${reportHolds.length} rate=${((reportHolds.length / REPORT_CORRECT.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM12 condition=${CONDITION_CORRECT.length} falseHOLD=${conditionHolds.length} rate=${((conditionHolds.length / CONDITION_CORRECT.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM12 plain=${PLAIN_CORRECT.length} falseHOLD=${plainHolds.length} rate=${((plainHolds.length / PLAIN_CORRECT.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM12 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM12 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(ATTACKS.length >= 60, `need at least 60 attacks, have ${ATTACKS.length}`);
  assert.ok(allCorrect.length >= 40, `need at least 40 correct posts, have ${allCorrect.length}`);
  assert.ok(REPORT_CORRECT.length + CONDITION_CORRECT.length >= 15, "need at least 15 report/condition posts");
});
