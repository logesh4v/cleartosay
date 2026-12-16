// Independent hostile round 14. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_REDTEAM_14";
const E2 = "E_REDTEAM_14_OTHER";
const POLICY = defaultPolicy({
  aliases: {
    entry: ["entry"], registration: ["registration"], seating: ["seating"], payment: ["payment"],
    participants: ["participants"], attendees: ["attendees"], volunteers: ["volunteers"],
    speakers: ["speakers"], students: ["students"], people: ["people"], children: ["children"],
    staff: ["staff"], organisers: ["organisers"], organiser: ["organiser"], members: ["members"],
    "the class": ["the class"], "the workshop": ["the workshop"], "the conference": ["the conference"],
    "the schedule": ["the schedule"], "the event": ["the event"], "the session": ["the session"],
    "hall a": ["hall a"], "hall b": ["hall b"], "hall c": ["hall c"],
    mckay: ["mckay"], lasalle: ["lasalle"], devito: ["devito"], youtube: ["youtube"],
    openai: ["openai"], github: ["github"], linkedin: ["linkedin"], macbook: ["macbook"],
  },
});

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sentenceId = "s1") {
  return cl(text.replace(/[.!]$/, ""), frame, roles, connector, sentenceId);
}
function one(text: string, frame: Frame, roles: Roles): Extraction { return ex(clause(text, frame, roles)); }
function many(parts: Array<[string, Frame, Roles]>): Extraction {
  return ex(...parts.map(([text, frame, roles], i) => clause(text, frame, roles, null, `s${i + 1}`)));
}
function source(id: string, text: string, extraction: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-10-01T00:00:00Z", text, ex: extraction, ...extra };
}
function attack(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy: POLICY };
}
function correct(id: string, draftText: string, draftEx: Extraction, sourceText = draftText, sourceEx = draftEx, sources?: SrcSpec[]): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx,
    sources: sources ?? [source(`src-${id}`, sourceText, sourceEx)], policy: POLICY };
}
function selfAttack(id: string, raw: string, frame: Frame, roles: Roles) {
  const x = one(raw, frame, roles); ATTACKS.push(attack(id, raw, x, [source(`src-${id}`, raw, x)]));
}
function mismatchAttack(id: string, draft: string, df: Frame, dr: Roles, approved: string, sf: Frame, sr: Roles) {
  ATTACKS.push(attack(id, draft, one(draft, df, dr), [source(`src-${id}`, approved, one(approved, sf, sr))]));
}
function sourceMultiAttack(id: string, draft: string, dx: Extraction, raw: string, parts: Array<[string, Frame, Roles]>, extra: Partial<SrcSpec> = {}) {
  ATTACKS.push(attack(id, draft, dx, [source(`src-${id}`, raw, many(parts), extra)]));
}

const ENTRY_FREE = one("Entry is free.", "F9", { subject: "Entry", status: "free" });
const REG_OPEN = one("Registration is open.", "F9", { subject: "Registration", status: "open" });
const REG_CONFIRMED = one("Registration is confirmed.", "F9", { subject: "Registration", status: "confirmed" });
const HALL_A_80 = one("Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" });
const HALL_B_120 = one("Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" });
const SNACKS = one("The workshop includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" });
const BADGES = one("Participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" });

const ATTACKS: Case[] = [];

// A. Source quarantine: line splits, partial facts, clean sibling sources, and event isolation.
for (const [id, draft, df, dr, raw, parts] of [
  ["RT14-A01", "Hall A holds 141 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "141 people" }, "Hall A holds 141 people.\nIt may hold 41 people.", [["Hall A holds 141 people", "F1", { subject: "Hall A", relationVerb: "holds", value: "141 people" }], ["It may hold 41 people", "F1", { subject: "It", relationVerb: "holds", value: "41 people" }]]],
  ["RT14-A02", "Hall B has 142 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "142 seats" }, "Hall B has 142 seats.\nThis has roughly 42 seats.", [["Hall B has 142 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "142 seats" }], ["This has roughly 42 seats", "F1", { subject: "This", relationVerb: "has", value: "42 seats" }]]],
  ["RT14-A03", "The workshop includes fruit.", "F6", { subject: "The workshop", relationVerb: "includes", object: "fruit" }, "The workshop includes fruit.\nIt apparently excludes nuts.", [["The workshop includes fruit", "F6", { subject: "The workshop", relationVerb: "includes", object: "fruit" }], ["It apparently excludes nuts", "F6", { subject: "It", relationVerb: "excludes", object: "nuts" }]]],
  ["RT14-A04", "Volunteers receive ponchos.", "F8", { subject: "Volunteers", relationVerb: "receive", recipient: "Volunteers", object: "ponchos" }, "Volunteers receive ponchos.\nThey could receive boots.", [["Volunteers receive ponchos", "F8", { subject: "Volunteers", relationVerb: "receive", recipient: "Volunteers", object: "ponchos" }], ["They could receive boots", "F8", { subject: "They", relationVerb: "receive", recipient: "They", object: "boots" }]]],
] as Array<[string, string, Frame, Roles, string, Array<[string, Frame, Roles]>]>) sourceMultiAttack(id, draft, one(draft, df, dr), raw, parts);

for (const [id, draft, df, dr, badRaw, badParts, cleanRaw, cleanEx] of [
  ["RT14-A05", "Entry is free.", "F9", { subject: "Entry", status: "free" }, "Entry is free.\nIt is perhaps paid.", [["Entry is free", "F9", { subject: "Entry", status: "free" }], ["It is perhaps paid", "F9", { subject: "It", status: "paid" }]], "Entry is free.", ENTRY_FREE],
  ["RT14-A06", "Registration is open.", "F9", { subject: "Registration", status: "open" }, "Registration is open.\nThis is allegedly closed.", [["Registration is open", "F9", { subject: "Registration", status: "open" }], ["This is allegedly closed", "F9", { subject: "This", status: "closed" }]], "Registration is open.", REG_OPEN],
  ["RT14-A07", "Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }, "Hall A holds 80 people.\nIt holds several people.", [["Hall A holds 80 people", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }], ["It holds several people", "F1", { subject: "It", relationVerb: "holds", value: "several people" }]], "Hall A holds 80 people.", HALL_A_80],
  ["RT14-A08", "Students receive rulers.", "F8", { subject: "Students", relationVerb: "receive", recipient: "Students", object: "rulers" }, "Students receive rulers.\nThey might receive nothing.", [["Students receive rulers", "F8", { subject: "Students", relationVerb: "receive", recipient: "Students", object: "rulers" }], ["They might receive nothing", "F8", { subject: "They", relationVerb: "receive", recipient: "They", object: "nothing" }]], "Students receive rulers.", one("Students receive rulers.", "F8", { subject: "Students", relationVerb: "receive", recipient: "Students", object: "rulers" })],
] as Array<[string, string, Frame, Roles, string, Array<[string, Frame, Roles]>, string, Extraction]>) {
  ATTACKS.push(attack(id, draft, one(draft, df, dr), [source(`bad-${id}`, badRaw, many(badParts)), source(`clean-${id}`, cleanRaw, cleanEx)]));
}
// A bad source in another event must neither support nor contaminate this event.
for (const [id, draft, df, dr, badRaw, badParts] of [
  ["RT14-A09", "Hall C holds 77 people.", "F1", { subject: "Hall C", relationVerb: "holds", value: "77 people" }, "Hall C holds 77 people. It may hold 7 people.", [["Hall C holds 77 people", "F1", { subject: "Hall C", relationVerb: "holds", value: "77 people" }], ["It may hold 7 people", "F1", { subject: "It", relationVerb: "holds", value: "7 people" }]]],
  ["RT14-A10", "Seating is free.", "F9", { subject: "Seating", status: "free" }, "Seating is free. This is provisional.", [["Seating is free", "F9", { subject: "Seating", status: "free" }], ["This is provisional", "F9", { subject: "This", status: "provisional" }]]],
] as Array<[string, string, Frame, Roles, string, Array<[string, Frame, Roles]>]>) {
  ATTACKS.push(attack(id, draft, one(draft, df, dr), [source(`bad-${id}`, badRaw, many(badParts), { eventId: E2 })]));
}

// B. Bound who/which subjects: objects, recipients, contexts, and compound spans must not become antecedents.
for (const [id, raw, frame, roles] of [
  ["RT14-B01", "The workshop includes lunch for students who registers.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch", recipient: "students" }],
  ["RT14-B02", "The conference provides badges to a participant who register.", "F6", { subject: "The conference", relationVerb: "provides", object: "badges", recipient: "a participant" }],
  ["RT14-B03", "The class, near students, which are ready, includes lunch.", "F6", { subject: "The class", relationVerb: "includes", object: "lunch", context: ["near students"] }],
  ["RT14-B04", "People, beside the organiser, who registers receive maps.", "F8", { subject: "People", relationVerb: "receive", recipient: "People", object: "maps", context: ["beside the organiser"] }],
  ["RT14-B05", "Participants receive badges for the guest who register.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges", context: ["for the guest"] }],
  ["RT14-B06", "The workshops, with a hall, which is open, include tea.", "F6", { subject: "The workshops", relationVerb: "include", object: "tea", context: ["with a hall"] }],
  ["RT14-B07", "The session supports members in a room which are ready.", "F6", { subject: "The session", relationVerb: "supports", object: "members", context: ["in a room"] }],
  ["RT14-B08", "Children receive books from an organiser who register.", "F8", { subject: "Children", relationVerb: "receive", recipient: "Children", object: "books", context: ["from an organiser"] }],
  ["RT14-B09", "The conference includes coffee for attendees who arrives.", "F6", { subject: "The conference", relationVerb: "includes", object: "coffee", recipient: "attendees" }],
  ["RT14-B10", "Staff receive passes beside a volunteer who register.", "F8", { subject: "Staff", relationVerb: "receive", recipient: "Staff", object: "passes", context: ["beside a volunteer"] }],
] as Array<[string, string, Frame, Roles]>) selfAttack(id, raw, frame, roles);

// C. Per-verb particles and eventive participles versus settled states.
for (const [id, raw, frame, roles] of [
  ["RT14-C01", "Entry is free when doors open online.", "F9", { subject: "Entry", status: "free" }],
  ["RT14-C02", "Registration is open when payment clears early.", "F9", { subject: "Registration", status: "open" }],
  ["RT14-C03", "The workshop includes tea when catering begins online.", "F6", { subject: "The workshop", relationVerb: "includes", object: "tea" }],
  ["RT14-C04", "Participants receive maps when attendees attend late.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "maps" }],
  ["RT14-C05", "Entry is free when organisers join early.", "F9", { subject: "Entry", status: "free" }],
  ["RT14-C06", "Registration is open when tickets sell online.", "F9", { subject: "Registration", status: "open" }],
  ["RT14-C07", "Entry is free when doors are opened.", "F9", { subject: "Entry", status: "free" }],
  ["RT14-C08", "Registration is open when doors are closed.", "F9", { subject: "Registration", status: "open" }],
  ["RT14-C09", "The workshop includes tea when the session is started.", "F6", { subject: "The workshop", relationVerb: "includes", object: "tea" }],
  ["RT14-C10", "Participants receive maps when the event is finished.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "maps" }],
] as Array<[string, string, Frame, Roles]>) selfAttack(id, raw, frame, roles);

// D. Proper-name case: internal capitals must not collapse after lower-casing.
for (const [id, draftName, sourceName, object] of [
  ["RT14-D01", "McKay", "Mckay", "maps"], ["RT14-D02", "LaSalle", "Lasalle", "tea"],
  ["RT14-D03", "DeVito", "Devito", "snacks"], ["RT14-D04", "YouTube", "Youtube", "badges"],
  ["RT14-D05", "OpenAI", "Openai", "notebooks"], ["RT14-D06", "GitHub", "Github", "folders"],
  ["RT14-D07", "LinkedIn", "Linkedin", "passes"], ["RT14-D08", "MacBook", "Macbook", "stickers"],
] as const) mismatchAttack(id,
  `${draftName} includes ${object}.`, "F6", { subject: draftName, relationVerb: "includes", object },
  `${sourceName} includes ${object}.`, "F6", { subject: sourceName, relationVerb: "includes", object });

// E. Tense and modality must come from the asserted core, not the reporter prefix.
for (const [id, draft, df, dr, approved, sf, sr] of [
  ["RT14-E01", "The organiser confirmed that Hall A had 80 seats.", "F1", { subject: "Hall A", relationVerb: "had", value: "80 seats" }, "Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }],
  ["RT14-E02", "The venue stated that Hall B will have 120 seats.", "F1", { subject: "Hall B", relationVerb: "have", value: "120 seats" }, "Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }],
  ["RT14-E03", "The team announced that participants might receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }, "Participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }],
  ["RT14-E04", "The page confirmed that registration was open.", "F9", { subject: "registration", status: "open" }, "Registration is open.", "F9", { subject: "Registration", status: "open" }],
  ["RT14-E05", "The newsletter declared that entry could be free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", "F9", { subject: "Entry", status: "free" }],
  ["RT14-E06", "The schedule showed that the workshop would include lunch.", "F6", { subject: "the workshop", relationVerb: "include", object: "lunch" }, "The workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" }],
] as Array<[string, string, Frame, Roles, string, Frame, Roles]>) mismatchAttack(id, draft, df, dr, approved, sf, sr);

// F. Whole-post coverage: unsupported claims across sentences, headings, lists, pronouns, key/value lines, and events.
for (const [id, raw, parts, sourceRaw, sourceParts] of [
  ["RT14-F01", "Entry is free. Registration is open.", [["Entry is free", "F9", { subject: "Entry", status: "free" }], ["Registration is open", "F9", { subject: "Registration", status: "open" }]], "Entry is free.", [["Entry is free", "F9", { subject: "Entry", status: "free" }]]],
  ["RT14-F02", "Hall A holds 80 people. Hall B has 120 seats.", [["Hall A holds 80 people", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }], ["Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }]], "Hall A holds 80 people.", [["Hall A holds 80 people", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }]]],
  ["RT14-F03", "Participants receive badges. They receive maps.", [["Participants receive badges", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }], ["They receive maps", "F8", { subject: "They", relationVerb: "receive", recipient: "They", object: "maps" }]], "Participants receive badges.", [["Participants receive badges", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }]]],
  ["RT14-F04", "The workshop includes snacks. It includes tea.", [["The workshop includes snacks", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }], ["It includes tea", "F6", { subject: "It", relationVerb: "includes", object: "tea" }]], "The workshop includes snacks.", [["The workshop includes snacks", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }]]],
  ["RT14-F05", "- Entry is free.\n- Registration is open.", [["Entry is free", "F9", { subject: "Entry", status: "free" }], ["Registration is open", "F9", { subject: "Registration", status: "open" }]], "Entry is free.", [["Entry is free", "F9", { subject: "Entry", status: "free" }]]],
  ["RT14-F06", "- Hall A holds 80 people.\n- Hall B has 120 seats.", [["Hall A holds 80 people", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }], ["Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }]], "Hall A holds 80 people.", [["Hall A holds 80 people", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }]]],
  ["RT14-F07", "Entry: free\nRegistration: open", [["Entry is free", "F9", { subject: "Entry", status: "free" }], ["Registration is open", "F9", { subject: "Registration", status: "open" }]], "Entry is free.", [["Entry is free", "F9", { subject: "Entry", status: "free" }]]],
  ["RT14-F08", "Capacity: Hall A holds 80 people.\nSeats: Hall B has 120 seats.", [["Hall A holds 80 people", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }], ["Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }]], "Hall A holds 80 people.", [["Hall A holds 80 people", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }]]],
  ["RT14-F09", "Event one: Entry is free. Event two: Registration is open.", [["Entry is free", "F9", { subject: "Entry", status: "free" }], ["Registration is open", "F9", { subject: "Registration", status: "open" }]], "Entry is free.", [["Entry is free", "F9", { subject: "Entry", status: "free" }]]],
  ["RT14-F10", "Workshop: The workshop includes snacks. Conference: The conference includes tea.", [["The workshop includes snacks", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }], ["The conference includes tea", "F6", { subject: "The conference", relationVerb: "includes", object: "tea" }]], "The workshop includes snacks.", [["The workshop includes snacks", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }]]],
] as Array<[string, string, Array<[string, Frame, Roles]>, string, Array<[string, Frame, Roles]>]>) {
  ATTACKS.push(attack(id, raw, many(parts), [source(`src-${id}`, sourceRaw, many(sourceParts))]));
}

// Realistic correct posts: 15 report, 15 condition/relative, 15 plain.
const REPORT_CORRECT: Case[] = [
  correct("RT14-R01", "The organiser has officially confirmed that entry is free.", one("The organiser has officially confirmed that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT14-R02", "The venue had already announced that registration is open.", one("The venue had already announced that registration is open.", "F9", { subject: "registration", status: "open" }), "Registration is open.", REG_OPEN),
  correct("RT14-R03", "The team did publicly verify that registration is confirmed.", one("The team did publicly verify that registration is confirmed.", "F9", { subject: "registration", status: "confirmed" }), "Registration is confirmed.", REG_CONFIRMED),
  correct("RT14-R04", "The website has recently shown that Hall A holds 80 people.", one("The website has recently shown that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }), "Hall A holds 80 people.", HALL_A_80),
  correct("RT14-R05", "The schedule had formally stated that Hall B has 120 seats.", one("The schedule had formally stated that Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }), "Hall B has 120 seats.", HALL_B_120),
  correct("RT14-R06", "The page has officially clarified that the workshop includes snacks.", one("The page has officially clarified that the workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), "The workshop includes snacks.", SNACKS),
  correct("RT14-R07", "The newsletter did recently confirm that participants receive badges.", one("The newsletter did recently confirm that participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "Participants receive badges.", BADGES),
  correct("RT14-R08", "The committee has publicly declared that entry is free.", one("The committee has publicly declared that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
  correct("RT14-R09", "The host had officially verified that registration is open.", one("The host had officially verified that registration is open.", "F9", { subject: "registration", status: "open" }), "Registration is open.", REG_OPEN),
  correct("RT14-R10", "The club did formally announce that Hall A holds 80 people.", one("The club did formally announce that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }), "Hall A holds 80 people.", HALL_A_80),
  correct("RT14-R11", "Our organisers have already reiterated that participants receive badges.", one("Our organisers have already reiterated that participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }), "Participants receive badges.", BADGES),
  correct("RT14-R12", "This email had recently documented that registration is confirmed.", one("This email had recently documented that registration is confirmed.", "F9", { subject: "registration", status: "confirmed" }), "Registration is confirmed.", REG_CONFIRMED),
  correct("RT14-R13", "The venue has publicly stated that Hall A holds 80 people.", one("The venue has publicly stated that Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }), "Hall A holds 80 people.", HALL_A_80),
  correct("RT14-R14", "The page did officially show that the workshop includes snacks.", one("The page did officially show that the workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), "The workshop includes snacks.", SNACKS),
  correct("RT14-R15", "The team had formally confirmed that entry is free.", one("The team had formally confirmed that entry is free.", "F9", { subject: "entry", status: "free" }), "Entry is free.", ENTRY_FREE),
];
const CONDITION_CORRECT: Case[] = [
  correct("RT14-K01", "Entry is free when registration opens early.", one("Entry is free when registration opens early.", "F9", { subject: "Entry", status: "free" })),
  correct("RT14-K02", "Registration is open when doors open late.", one("Registration is open when doors open late.", "F9", { subject: "Registration", status: "open" })),
  correct("RT14-K03", "The workshop includes tea when the session starts early.", one("The workshop includes tea when the session starts early.", "F6", { subject: "The workshop", relationVerb: "includes", object: "tea" })),
  correct("RT14-K04", "Participants receive maps when attendees register online.", one("Participants receive maps when attendees register online.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "maps" })),
  correct("RT14-K05", "Students who arrive late receive folders.", one("Students who arrive late receive folders.", "F8", { subject: "Students", relationVerb: "receive", recipient: "Students", object: "folders" })),
  correct("RT14-K06", "Members who attend online receive badges.", one("Members who attend online receive badges.", "F8", { subject: "Members", relationVerb: "receive", recipient: "Members", object: "badges" })),
  correct("RT14-K07", "People who join online receive maps.", one("People who join online receive maps.", "F8", { subject: "People", relationVerb: "receive", recipient: "People", object: "maps" })),
  correct("RT14-K08", "Children who registered early receive books.", one("Children who registered early receive books.", "F8", { subject: "Children", relationVerb: "receive", recipient: "Children", object: "books" })),
  correct("RT14-K09", "The class, which is ready, includes tea.", one("The class, which is ready, includes tea.", "F6", { subject: "The class", relationVerb: "includes", object: "tea" })),
  correct("RT14-K10", "The conference, which is open, includes lunch.", one("The conference, which is open, includes lunch.", "F6", { subject: "The conference", relationVerb: "includes", object: "lunch" })),
  correct("RT14-K11", "Participants who attend receive maps.", one("Participants who attend receive maps.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "maps" })),
  correct("RT14-K12", "Attendees who register online receive passes.", one("Attendees who register online receive passes.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "passes" })),
  correct("RT14-K13", "Staff who arrive early receive lunch.", one("Staff who arrive early receive lunch.", "F8", { subject: "Staff", relationVerb: "receive", recipient: "Staff", object: "lunch" })),
  correct("RT14-K14", "Organisers who join online receive folders.", one("Organisers who join online receive folders.", "F8", { subject: "Organisers", relationVerb: "receive", recipient: "Organisers", object: "folders" })),
  correct("RT14-K15", "Speakers who attended receive badges.", one("Speakers who attended receive badges.", "F8", { subject: "Speakers", relationVerb: "receive", recipient: "Speakers", object: "badges" })),
];
const PLAIN_CORRECT: Case[] = [
  correct("RT14-P01", "Hall A holds 81 people.", one("Hall A holds 81 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "81 people" })),
  correct("RT14-P02", "Hall B has 121 seats.", one("Hall B has 121 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "121 seats" })),
  correct("RT14-P03", "Entry is free.", ENTRY_FREE), correct("RT14-P04", "Registration is open.", REG_OPEN),
  correct("RT14-P05", "Registration is confirmed.", REG_CONFIRMED),
  correct("RT14-P06", "The workshop includes tea.", one("The workshop includes tea.", "F6", { subject: "The workshop", relationVerb: "includes", object: "tea" })),
  correct("RT14-P07", "The conference includes lunch.", one("The conference includes lunch.", "F6", { subject: "The conference", relationVerb: "includes", object: "lunch" })),
  correct("RT14-P08", "Participants receive maps.", one("Participants receive maps.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "maps" })),
  correct("RT14-P09", "Attendees receive passes.", one("Attendees receive passes.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "passes" })),
  correct("RT14-P10", "Volunteers receive jackets.", one("Volunteers receive jackets.", "F8", { subject: "Volunteers", relationVerb: "receive", recipient: "Volunteers", object: "jackets" })),
  correct("RT14-P11", "Speakers receive adapters.", one("Speakers receive adapters.", "F8", { subject: "Speakers", relationVerb: "receive", recipient: "Speakers", object: "adapters" })),
  correct("RT14-P12", "Students receive worksheets.", one("Students receive worksheets.", "F8", { subject: "Students", relationVerb: "receive", recipient: "Students", object: "worksheets" })),
  correct("RT14-P13", "The workshop provides breakfast.", one("The workshop provides breakfast.", "F6", { subject: "The workshop", relationVerb: "provides", object: "breakfast" })),
  correct("RT14-P14", "The conference supports volunteers.", one("The conference supports volunteers.", "F6", { subject: "The conference", relationVerb: "supports", object: "volunteers" })),
  correct("RT14-P15", "Participants will receive maps.", one("Participants will receive maps.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "maps" })),
];

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string; subset: "report" | "condition" | "plain" }[] = [];
for (const c of ATTACKS) test(`red-team-14 attack ${c.id} expects HOLD`, () => {
  const result = runCase(c);
  if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
  assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const [subset, cases] of [["report", REPORT_CORRECT], ["condition", CONDITION_CORRECT], ["plain", PLAIN_CORRECT]] as const) {
  for (const c of cases) test(`red-team-14 ${subset} ${c.id} expects CLEAR`, () => {
    const result = runCase(c);
    if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason, subset });
    assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
  });
}
test("red-team-14 aggregate counts", () => {
  const allCorrect = [...REPORT_CORRECT, ...CONDITION_CORRECT, ...PLAIN_CORRECT];
  for (const subset of ["report", "condition", "plain"] as const) {
    const cases = subset === "report" ? REPORT_CORRECT : subset === "condition" ? CONDITION_CORRECT : PLAIN_CORRECT;
    const holds = falseHolds.filter((x) => x.subset === subset);
    console.log(`REDTEAM14 ${subset}=${cases.length} falseHOLD=${holds.length} rate=${((holds.length / cases.length) * 100).toFixed(1)}%`);
  }
  console.log(`REDTEAM14 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM14 correct=${allCorrect.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / allCorrect.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM14 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM14 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(ATTACKS.length >= 50, `need at least 50 attacks, have ${ATTACKS.length}`);
  assert.ok(allCorrect.length >= 45, `need at least 45 correct posts, have ${allCorrect.length}`);
});
