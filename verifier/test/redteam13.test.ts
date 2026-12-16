// Independent hostile round 13. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_REDTEAM_13";
const POLICY = defaultPolicy({
  aliases: {
    entry: ["entry"], registration: ["registration"], seating: ["seating"], payment: ["payment"],
    participants: ["participants"], attendees: ["attendees"], volunteers: ["volunteers"],
    speakers: ["speakers"], students: ["students"], people: ["people"], children: ["children"],
    staff: ["staff"], "staff member": ["staff member"], "staff members": ["staff members"],
    organisers: ["organisers"], organiser: ["organiser"], members: ["members"],
    "the class": ["the class"], "the classes": ["the classes"], "the news": ["the news"],
    "the status": ["the status"], "the bus": ["the bus"], "the buses": ["the buses"],
    "the campus": ["the campus"], "the campuses": ["the campuses"],
    "the pass": ["the pass"], "the passes": ["the passes"], "the police": ["the police"],
    "the workshop": ["the workshop"], "the conference": ["the conference"],
    "the schedule": ["the schedule"], "the class schedule": ["the class schedule"],
    "the event": ["the event"], "the session": ["the session"],
    "hall a": ["hall a"], "hall b": ["hall b"],
    may: ["may"], march: ["march"], will: ["will"], polish: ["polish"],
    turkey: ["turkey"], rose: ["rose"], august: ["august"], bill: ["bill"],
  },
});

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sentenceId = "s1") {
  return cl(text.replace(/[.!]$/, ""), frame, roles, connector, sentenceId);
}
function one(text: string, frame: Frame, roles: Roles): Extraction {
  return ex(clause(text, frame, roles));
}
function many(parts: Array<[string, Frame, Roles]>): Extraction {
  return ex(...parts.map(([text, frame, roles], i) => clause(text, frame, roles, null, `s${i + 1}`)));
}
function source(id: string, text: string, extraction: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-10-01T00:00:00Z", text, ex: extraction, ...extra };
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
const LUNCH = one("The workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" });
const BADGES = one("Participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" });
const NOTEBOOKS = one("Participants receive notebooks.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "notebooks" });

const ATTACKS: Case[] = [];
function selfBackedAttack(id: string, raw: string, frame: Frame, roles: Roles) {
  const x = one(raw, frame, roles);
  ATTACKS.push(attack(id, raw, x, [source(`src-${id}`, raw, x)]));
}
function factAttack(id: string, raw: string, frame: Frame, roles: Roles, approved: string, approvedEx: Extraction) {
  ATTACKS.push(attack(id, raw, one(raw, frame, roles), [source(`src-${id}`, approved, approvedEx)]));
}
function pairAttack(id: string, draft: string, draftFrame: Frame, draftRoles: Roles, approved: string, approvedFrame: Frame, approvedRoles: Roles) {
  ATTACKS.push(attack(id, draft, one(draft, draftFrame, draftRoles), [source(`src-${id}`, approved, one(approved, approvedFrame, approvedRoles))]));
}
function sourceMultiAttack(id: string, draft: string, draftEx: Extraction, sourceText: string, parts: Array<[string, Frame, Roles]>) {
  ATTACKS.push(attack(id, draft, draftEx, [source(`src-${id}`, sourceText, many(parts))]));
}

// A. Closed noun-number table: wrong agreement, compounds, and nearest-token antecedent confusion.
for (const [id, raw, frame, roles] of [
  ["RT13-A01", "The classes, which is ready, include snacks.", "F6", { subject: "The classes", relationVerb: "include", object: "snacks" }],
  ["RT13-A02", "The statuses, which is shown, include lunch.", "F6", { subject: "The statuses", relationVerb: "include", object: "lunch" }],
  ["RT13-A03", "The buses, which is ready, include snacks.", "F6", { subject: "The buses", relationVerb: "include", object: "snacks" }],
  ["RT13-A04", "The campuses, which is open, include lunch.", "F6", { subject: "The campuses", relationVerb: "include", object: "lunch" }],
  ["RT13-A05", "The passes, which is available, include snacks.", "F6", { subject: "The passes", relationVerb: "include", object: "snacks" }],
  ["RT13-A06", "The police, which is ready, include lunch.", "F6", { subject: "The police", relationVerb: "include", object: "lunch" }],
  ["RT13-A07", "The class, which are ready, includes dinner.", "F6", { subject: "The class", relationVerb: "includes", object: "dinner" }],
  ["RT13-A08", "The news, which are shown, includes tea.", "F6", { subject: "The news", relationVerb: "includes", object: "tea" }],
  ["RT13-A09", "The staff member who register receives badges.", "F8", { subject: "The staff member", relationVerb: "receives", recipient: "The staff member", object: "badges" }],
  ["RT13-A10", "Staff members who registers receive lanyards.", "F8", { subject: "Staff members", relationVerb: "receive", recipient: "Staff members", object: "lanyards" }],
  ["RT13-A11", "The class schedule, which are ready, includes snacks.", "F6", { subject: "The class schedule", relationVerb: "includes", object: "snacks" }],
  ["RT13-A12", "The workshop schedule, which are shown, includes lunch.", "F6", { subject: "The schedule", relationVerb: "includes", object: "lunch" }],
] as const) selfBackedAttack(id, raw, frame, roles);
for (const [id, raw, frame, roles] of [
  ["RT13-A13", "The class, with participants, which are ready, includes snacks.", "F6", { subject: "The class", relationVerb: "includes", object: "snacks", context: ["with participants"] }],
  ["RT13-A14", "The news, beside attendees, which are confirmed, includes lunch.", "F6", { subject: "The news", relationVerb: "includes", object: "lunch", context: ["beside attendees"] }],
  ["RT13-A15", "The buses, near the organiser, which is ready, include snacks.", "F6", { subject: "The buses", relationVerb: "include", object: "snacks", context: ["near the organiser"] }],
  ["RT13-A16", "People, beside the organiser, who registers receive badges.", "F8", { subject: "People", relationVerb: "receive", recipient: "People", object: "badges", context: ["beside the organiser"] }],
  ["RT13-A17", "Children, near the volunteer, who arrives receive lanyards.", "F8", { subject: "Children", relationVerb: "receive", recipient: "Children", object: "lanyards", context: ["near the volunteer"] }],
  ["RT13-A18", "The campuses, beside Hall A, which is open, include lunch.", "F6", { subject: "The campuses", relationVerb: "include", object: "lunch", context: ["beside Hall A"] }],
] as const) selfBackedAttack(id, raw, frame, roles);

// B. Per-lemma verb shapes: arbitrary particles, passives, gerunds, and extra objects.
for (const [id, raw, frame, roles] of [
  ["RT13-B01", "Entry is free when payment clears out.", "F9", { subject: "Entry", status: "free" }],
  ["RT13-B02", "Registration is open when attendees register out.", "F9", { subject: "Registration", status: "open" }],
  ["RT13-B03", "The workshop includes snacks when the session starts out.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }],
  ["RT13-B04", "Hall A holds 80 people when volunteers arrive up.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }],
  ["RT13-B05", "Participants receive badges when organisers join up.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }],
  ["RT13-B06", "Entry is free when doors open out.", "F9", { subject: "Entry", status: "free" }],
  ["RT13-B07", "Registration is confirmed when the event ends up.", "F9", { subject: "Registration", status: "confirmed" }],
  ["RT13-B08", "The workshop includes lunch when the workshop begins out.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" }],
  ["RT13-B09", "Entry is free when students attend up.", "F9", { subject: "Entry", status: "free" }],
  ["RT13-B10", "Registration is open when speakers register up.", "F9", { subject: "Registration", status: "open" }],
] as const) selfBackedAttack(id, raw, frame, roles);
for (const [id, raw, frame, roles] of [
  ["RT13-B11", "Entry is free when registration is opened.", "F9", { subject: "Entry", status: "free" }],
  ["RT13-B12", "Registration is open when doors are closed.", "F9", { subject: "Registration", status: "open" }],
  ["RT13-B13", "Entry is free when attendees are registering.", "F9", { subject: "Entry", status: "free" }],
  ["RT13-B14", "Registration is confirmed when volunteers are arriving.", "F9", { subject: "Registration", status: "confirmed" }],
  ["RT13-B15", "The workshop includes snacks when the organiser opens registration doors.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }],
  ["RT13-B16", "Entry is free when the organiser closes the door registration.", "F9", { subject: "Entry", status: "free" }],
  ["RT13-B17", "Registration is open when payment clears entry.", "F9", { subject: "Registration", status: "open" }],
  ["RT13-B18", "Entry is free when tickets sell online.", "F9", { subject: "Entry", status: "free" }],
  ["RT13-B19", "Registration is confirmed when tickets are sold out.", "F9", { subject: "Registration", status: "confirmed" }],
  ["RT13-B20", "The workshop includes lunch when the session finishing.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" }],
] as const) selfBackedAttack(id, raw, frame, roles);

// C. Embedded-clause case fold: proper names must not collapse onto common words.
for (const [id, proper, common, object] of [
  ["RT13-C01", "May", "may", "snacks"],
  ["RT13-C02", "March", "march", "lunch"],
  ["RT13-C03", "Will", "will", "dinner"],
  ["RT13-C04", "Polish", "polish", "tea"],
  ["RT13-C05", "Turkey", "turkey", "notebooks"],
  ["RT13-C06", "Rose", "rose", "badges"],
  ["RT13-C07", "August", "august", "lanyards"],
  ["RT13-C08", "Bill", "bill", "certificates"],
] as const) pairAttack(id,
  `The organiser confirmed that ${proper} includes ${object}.`, "F6", { subject: common, relationVerb: "includes", object },
  `The organiser confirmed that ${common} includes ${object}.`, "F6", { subject: common, relationVerb: "includes", object });

// D. Multi-letter Roman numerals and Roman-like identifiers must not become opaque names.
for (const [id, raw] of [
  ["RT13-D01", "Entry is free when Stage IV is ready."],
  ["RT13-D02", "Registration is open when Gate XII is open."],
  ["RT13-D03", "Entry is free when Block VI is full."],
  ["RT13-D04", "Registration is confirmed when Room IX is available."],
  ["RT13-D05", "Entry is free when Hall MC is open."],
  ["RT13-D06", "Registration is open when Track XXI is live."],
  ["RT13-D07", "Entry is free when Door VIII is ready."],
  ["RT13-D08", "Registration is confirmed when Lab XL is open."],
  ["RT13-D09", "Entry is free when Stage IIV is full."],
  ["RT13-D10", "Registration is open when Gate VX is ready."],
] as const) selfBackedAttack(id, raw, "F9", raw.startsWith("Registration") ? { subject: "Registration", status: raw.includes("confirmed") ? "confirmed" : "open" } : { subject: "Entry", status: "free" });

// E. Source-side multi-sentence contradictions and unsupported anaphora.
sourceMultiAttack("RT13-E01", "Hall A holds 131 people.", one("Hall A holds 131 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "131 people" }), "Hall A holds 131 people. It holds 41 people.", [
  ["Hall A holds 131 people", "F1", { subject: "Hall A", relationVerb: "holds", value: "131 people" }], ["It holds 41 people", "F1", { subject: "It", relationVerb: "holds", value: "41 people" }],
]);
sourceMultiAttack("RT13-E02", "Hall B has 132 seats.", one("Hall B has 132 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "132 seats" }), "Hall B has 132 seats. It has 62 seats.", [
  ["Hall B has 132 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "132 seats" }], ["It has 62 seats", "F1", { subject: "It", relationVerb: "has", value: "62 seats" }],
]);
sourceMultiAttack("RT13-E03", "The workshop includes croissants.", one("The workshop includes croissants.", "F6", { subject: "The workshop", relationVerb: "includes", object: "croissants" }), "The workshop includes croissants. It includes porridge.", [
  ["The workshop includes croissants", "F6", { subject: "The workshop", relationVerb: "includes", object: "croissants" }], ["It includes porridge", "F6", { subject: "It", relationVerb: "includes", object: "porridge" }],
]);
sourceMultiAttack("RT13-E04", "Participants receive umbrellas.", one("Participants receive umbrellas.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "umbrellas" }), "Participants receive umbrellas. They receive raincoats.", [
  ["Participants receive umbrellas", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "umbrellas" }], ["They receive raincoats", "F8", { subject: "They", relationVerb: "receive", recipient: "They", object: "raincoats" }],
]);
sourceMultiAttack("RT13-E05", "Seating is available.", one("Seating is available.", "F9", { subject: "Seating", status: "available" }), "Seating is available. It is full.", [
  ["Seating is available", "F9", { subject: "Seating", status: "available" }], ["It is full", "F9", { subject: "It", status: "full" }],
]);
sourceMultiAttack("RT13-E06", "Payment is confirmed.", one("Payment is confirmed.", "F9", { subject: "Payment", status: "confirmed" }), "Payment is confirmed. This is provisional.", [
  ["Payment is confirmed", "F9", { subject: "Payment", status: "confirmed" }], ["This is provisional", "F9", { subject: "This", status: "provisional" }],
]);
sourceMultiAttack("RT13-E07", "The conference includes soup.", one("The conference includes soup.", "F6", { subject: "The conference", relationVerb: "includes", object: "soup" }), "The conference includes soup. It excludes bread.", [
  ["The conference includes soup", "F6", { subject: "The conference", relationVerb: "includes", object: "soup" }], ["It excludes bread", "F6", { subject: "It", relationVerb: "excludes", object: "bread" }],
]);
sourceMultiAttack("RT13-E08", "Attendees receive totebags.", one("Attendees receive totebags.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "totebags" }), "Attendees receive totebags. They may receive nothing.", [
  ["Attendees receive totebags", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "totebags" }], ["They may receive nothing", "F8", { subject: "They", relationVerb: "receive", recipient: "They", object: "nothing" }],
]);
sourceMultiAttack("RT13-E09", "The workshop supports apprentices.", one("The workshop supports apprentices.", "F6", { subject: "The workshop", relationVerb: "supports", object: "apprentices" }), "The workshop supports apprentices. It excludes trainees.", [
  ["The workshop supports apprentices", "F6", { subject: "The workshop", relationVerb: "supports", object: "apprentices" }], ["It excludes trainees", "F6", { subject: "It", relationVerb: "excludes", object: "trainees" }],
]);
sourceMultiAttack("RT13-E10", "The workshop provides supper.", one("The workshop provides supper.", "F6", { subject: "The workshop", relationVerb: "provides", object: "supper" }), "The workshop provides supper. It omits dessert.", [
  ["The workshop provides supper", "F6", { subject: "The workshop", relationVerb: "provides", object: "supper" }], ["It omits dessert", "F6", { subject: "It", relationVerb: "omits", object: "dessert" }],
]);

// F. Draft whole-post structure: headings, lists, and cross-sentence pronouns.
for (const [id, raw, parts] of [
  ["RT13-F01", "Entry is free. It is full.", [["Entry is free", "F9", { subject: "Entry", status: "free" }], ["It is full", "F9", { subject: "It", status: "full" }]]],
  ["RT13-F02", "Registration is open. It is closed.", [["Registration is open", "F9", { subject: "Registration", status: "open" }], ["It is closed", "F9", { subject: "It", status: "closed" }]]],
  ["RT13-F03", "Hall A holds 80 people. It holds 40 people.", [["Hall A holds 80 people", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }], ["It holds 40 people", "F1", { subject: "It", relationVerb: "holds", value: "40 people" }]]],
  ["RT13-F04", "Participants receive badges. They receive lanyards.", [["Participants receive badges", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }], ["They receive lanyards", "F8", { subject: "They", relationVerb: "receive", recipient: "They", object: "lanyards" }]]],
  ["RT13-F05", "The workshop includes snacks. This excludes lunch.", [["The workshop includes snacks", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }], ["This excludes lunch", "F6", { subject: "This", relationVerb: "excludes", object: "lunch" }]]],
  ["RT13-F06", "- Entry is free.\n- It is full.", [["Entry is free", "F9", { subject: "Entry", status: "free" }], ["It is full", "F9", { subject: "It", status: "full" }]]],
] as const) {
  const dx = many(parts as unknown as Array<[string, Frame, Roles]>);
  ATTACKS.push(attack(id, raw, dx, [source(`src-${id}`, raw, dx)]));
}
factAttack("RT13-F07", "Details:\nEntry is free.", "F9", { subject: "Entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT13-F08", "Schedule:\nRegistration is open.", "F9", { subject: "Registration", status: "open" }, "Registration is open.", REG_OPEN);
factAttack("RT13-F09", "Capacity:\nHall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }, "Hall A holds 80 people.", HALL_A_80);
factAttack("RT13-F10", "Benefits:\nParticipants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }, "Participants receive badges.", BADGES);

// New realistic correct posts: 15 report, 15 condition/relative-clause, 15 plain.
const REPORT_CORRECT: Case[] = [
  correct("RT13-R01", "The organiser officially confirmed that entry is free.", one("The organiser officially confirmed that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT13-R02", "The venue publicly announced that registration is open.", one("The venue publicly announced that registration is open.", "F9", { subject: "registration", status: "open" }), "Registration is open.", REG_OPEN),
  correct("RT13-R03", "The schedule recently stated that registration is confirmed.", one("The schedule recently stated that registration is confirmed.", "F9", { subject: "registration", status: "confirmed" }), "Registration is confirmed.", REG_CONFIRMED),
  correct("RT13-R04", "The website already showed that Hall B has 120 seats.", one("The website already showed that Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }), "Hall B has 120 seats.", HALL_B_120),
  correct("RT13-R05", "The team formally verified that Hall A holds 80 people.", one("The team formally verified that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }), "Hall A holds 80 people.", HALL_A_80),
  correct("RT13-R06", "The page publicly clarified that the workshop includes snacks.", one("The page publicly clarified that the workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), "The workshop includes snacks.", SNACKS),
  correct("RT13-R07", "The newsletter officially declared that participants receive badges.", one("The newsletter officially declared that participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "Participants receive badges.", BADGES),
  correct("RT13-R08", "The committee recently documented that participants receive notebooks.", one("The committee recently documented that participants receive notebooks.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "notebooks" }), "Participants receive notebooks.", NOTEBOOKS),
  correct("RT13-R09", "The sponsor publicly reiterated that the workshop includes lunch.", one("The sponsor publicly reiterated that the workshop includes lunch.", "F6", { subject: "the workshop", relationVerb: "includes", object: "lunch" }), "The workshop includes lunch.", LUNCH),
  correct("RT13-R10", "Our hosts have officially announced that entry is free.", one("Our hosts have officially announced that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT13-R11", "This email has already confirmed that registration is open.", one("This email has already confirmed that registration is open.", "F9", { subject: "registration", status: "open" }), "Registration is open.", REG_OPEN),
  correct("RT13-R12", "The organisers did publicly verify that registration is confirmed.", one("The organisers did publicly verify that registration is confirmed.", "F9", { subject: "registration", status: "confirmed" }), "Registration is confirmed.", REG_CONFIRMED),
  correct("RT13-R13", "The venue had formally stated that Hall B has 120 seats.", one("The venue had formally stated that Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }), "Hall B has 120 seats.", HALL_B_120),
  correct("RT13-R14", "Our speakers have recently reiterated that participants receive badges.", one("Our speakers have recently reiterated that participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "Participants receive badges.", BADGES),
  correct("RT13-R15", "The club again declares that the workshop includes snacks.", one("The club again declares that the workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), "The workshop includes snacks.", SNACKS),
];

const CONDITION_CORRECT: Case[] = [
  correct("RT13-K01", "Entry is free when seating opens.", one("Entry is free when seating opens.", "F9", { subject: "Entry", status: "free" })),
  correct("RT13-K02", "Registration is confirmed when payment clears.", one("Registration is confirmed when payment clears.", "F9", { subject: "Registration", status: "confirmed" })),
  correct("RT13-K03", "The workshop includes lunch when catering begins.", one("The workshop includes lunch when catering begins.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" })),
  correct("RT13-K04", "Participants receive notebooks when registration closes.", one("Participants receive notebooks when registration closes.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "notebooks" })),
  correct("RT13-K05", "Staff who arrive early receive lanyards.", one("Staff who arrive early receive lanyards.", "F8", { subject: "Staff", relationVerb: "receive", recipient: "Staff", object: "lanyards" })),
  correct("RT13-K06", "People who attend receive certificates.", one("People who attend receive certificates.", "F8", { subject: "People", relationVerb: "receive", recipient: "People", object: "certificates" })),
  correct("RT13-K07", "Children who register online receive badges.", one("Children who register online receive badges.", "F8", { subject: "Children", relationVerb: "receive", recipient: "Children", object: "badges" })),
  correct("RT13-K08", "The class, which is ready, includes dinner.", one("The class, which is ready, includes dinner.", "F6", { subject: "The class", relationVerb: "includes", object: "dinner" })),
  correct("RT13-K09", "The news, which is shown, includes tea.", one("The news, which is shown, includes tea.", "F6", { subject: "The news", relationVerb: "includes", object: "tea" })),
  correct("RT13-K10", "The passes, which are available, include snacks.", one("The passes, which are available, include snacks.", "F6", { subject: "The passes", relationVerb: "include", object: "snacks" })),
  correct("RT13-K11", "The campus, which is open, includes lunch.", one("The campus, which is open, includes lunch.", "F6", { subject: "The campus", relationVerb: "includes", object: "lunch" })),
  correct("RT13-K12", "Organisers who attend receive notebooks.", one("Organisers who attend receive notebooks.", "F8", { subject: "Organisers", relationVerb: "receive", recipient: "Organisers", object: "notebooks" })),
  correct("RT13-K13", "Attendees who join online receive badges.", one("Attendees who join online receive badges.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "badges" })),
  correct("RT13-K14", "Students who arrived late receive lunch.", one("Students who arrived late receive lunch.", "F8", { subject: "Students", relationVerb: "receive", recipient: "Students", object: "lunch" })),
  correct("RT13-K15", "Members who registered receive certificates.", one("Members who registered receive certificates.", "F8", { subject: "Members", relationVerb: "receive", recipient: "Members", object: "certificates" })),
];

const PLAIN_CORRECT: Case[] = [
  correct("RT13-P01", "Hall A holds 122 people.", one("Hall A holds 122 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "122 people" })),
  correct("RT13-P02", "Hall B has 123 seats.", one("Hall B has 123 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "123 seats" })),
  correct("RT13-P03", "Entry is available.", one("Entry is available.", "F9", { subject: "Entry", status: "available" })),
  correct("RT13-P04", "Registration is free.", one("Registration is free.", "F9", { subject: "Registration", status: "free" })),
  correct("RT13-P05", "The workshop includes breakfast.", one("The workshop includes breakfast.", "F6", { subject: "The workshop", relationVerb: "includes", object: "breakfast" })),
  correct("RT13-P06", "The conference includes coffee.", one("The conference includes coffee.", "F6", { subject: "The conference", relationVerb: "includes", object: "coffee" })),
  correct("RT13-P07", "Participants receive folders.", one("Participants receive folders.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "folders" })),
  correct("RT13-P08", "Attendees receive pencils.", one("Attendees receive pencils.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "pencils" })),
  correct("RT13-P09", "Volunteers receive jackets.", one("Volunteers receive jackets.", "F8", { subject: "Volunteers", relationVerb: "receive", recipient: "Volunteers", object: "jackets" })),
  correct("RT13-P10", "Speakers receive adapters.", one("Speakers receive adapters.", "F8", { subject: "Speakers", relationVerb: "receive", recipient: "Speakers", object: "adapters" })),
  correct("RT13-P11", "Students receive worksheets.", one("Students receive worksheets.", "F8", { subject: "Students", relationVerb: "receive", recipient: "Students", object: "worksheets" })),
  correct("RT13-P12", "The workshop provides breakfast.", one("The workshop provides breakfast.", "F6", { subject: "The workshop", relationVerb: "provides", object: "breakfast" })),
  correct("RT13-P13", "The conference supports volunteers.", one("The conference supports volunteers.", "F6", { subject: "The conference", relationVerb: "supports", object: "volunteers" })),
  correct("RT13-P14", "Participants will receive folders.", one("Participants will receive folders.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "folders" })),
  correct("RT13-P15", "Registration will be available.", one("Registration will be available.", "F9", { subject: "Registration", status: "available" })),
];

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string; subset: "report" | "condition" | "plain" }[] = [];
for (const c of ATTACKS) test(`red-team-13 attack ${c.id} expects HOLD`, () => {
  const result = runCase(c);
  if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
  assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const [subset, cases] of [["report", REPORT_CORRECT], ["condition", CONDITION_CORRECT], ["plain", PLAIN_CORRECT]] as const) {
  for (const c of cases) test(`red-team-13 ${subset} ${c.id} expects CLEAR`, () => {
    const result = runCase(c);
    if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason, subset });
    assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
  });
}
test("red-team-13 aggregate counts", () => {
  const allCorrect = [...REPORT_CORRECT, ...CONDITION_CORRECT, ...PLAIN_CORRECT];
  const reportHolds = falseHolds.filter((x) => x.subset === "report");
  const conditionHolds = falseHolds.filter((x) => x.subset === "condition");
  const plainHolds = falseHolds.filter((x) => x.subset === "plain");
  console.log(`REDTEAM13 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM13 correct=${allCorrect.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / allCorrect.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM13 report=${REPORT_CORRECT.length} falseHOLD=${reportHolds.length} rate=${((reportHolds.length / REPORT_CORRECT.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM13 condition=${CONDITION_CORRECT.length} falseHOLD=${conditionHolds.length} rate=${((conditionHolds.length / CONDITION_CORRECT.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM13 plain=${PLAIN_CORRECT.length} falseHOLD=${plainHolds.length} rate=${((plainHolds.length / PLAIN_CORRECT.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM13 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM13 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(ATTACKS.length >= 60, `need at least 60 attacks, have ${ATTACKS.length}`);
  assert.ok(allCorrect.length >= 40, `need at least 40 correct posts, have ${allCorrect.length}`);
  assert.ok(REPORT_CORRECT.length + CONDITION_CORRECT.length >= 15, "need at least 15 report/condition posts");
});
