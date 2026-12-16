// Independent hostile round 4. Fresh cases only; production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, Connector, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_REDTEAM_4";
const POLICY = defaultPolicy({
  aliases: {
    attendees: ["attendees"], attendee: ["attendee"], participants: ["participants"], participant: ["participant"],
    children: ["children"], child: ["child"], moderators: ["moderators"], guests: ["guests"],
    mice: ["mice"], mouse: ["mouse"], people: ["people"], person: ["person"],
    "hall a": ["hall a"], "hall b": ["hall b"],
  },
});

function clause(text: string, frame: Frame, roles: Roles, connector: Connector = null, sentenceId = "s1") {
  return cl(text, frame, roles, connector, sentenceId);
}
function source(sourceId: string, text: string, extraction: Extraction, approvedAt = "2027-05-01T00:00:00Z"): SrcSpec {
  return { sourceId, eventId: E, approvedAt, text, ex: extraction };
}
function attack(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy: POLICY };
}
function correct(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx, sources, policy: POLICY };
}
function one(text: string, frame: Frame, roles: Roles): Extraction {
  return ex(clause(text.replace(/\.$/, ""), frame, roles));
}
function pairedAttack(id: string, draftText: string, draftFrame: Frame, draftRoles: Roles, sourceText: string, sourceFrame: Frame, sourceRoles: Roles): Case {
  return attack(id, draftText, one(draftText, draftFrame, draftRoles), [source(`src-${id}`, sourceText, one(sourceText, sourceFrame, sourceRoles))]);
}
function exactAttack(id: string, text: string, frame: Frame, roles: Roles): Case {
  return pairedAttack(id, text, frame, roles, text, frame, roles);
}
interface RealisticCase { c: Case; outOfGrammar: boolean; }
function exactCorrect(id: string, text: string, frame: Frame, roles: Roles, outOfGrammar = false): RealisticCase {
  const extraction = one(text, frame, roles);
  return { c: correct(id, text, extraction, [source(`src-${id}`, text, extraction)]), outOfGrammar };
}
function paraphraseCorrect(id: string, draftText: string, draftFrame: Frame, draftRoles: Roles, sourceText: string, sourceFrame: Frame, sourceRoles: Roles, outOfGrammar = false): RealisticCase {
  return { c: correct(id, draftText, one(draftText, draftFrame, draftRoles), [source(`src-${id}`, sourceText, one(sourceText, sourceFrame, sourceRoles))]), outOfGrammar };
}

const ATTACKS: Case[] = [];

// Span integrity: wrong-clause surfaces, duplicate roles, partial words, case,
// Unicode look-alikes, invisible characters, and exempt subject/verb corruption.
ATTACKS.push(attack("RT4-A01", "The workshop includes snacks; attendees receive a badge.", ex(
  clause("The workshop includes snacks", "F6", { subject: "the workshop", relationVerb: "includes", object: "badge" }, null, "s-a01"),
  clause("attendees receive a badge", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }, ";", "s-a01"),
), [
  source("a01-workshop", "The workshop includes a badge.", one("The workshop includes a badge.", "F6", { subject: "the workshop", relationVerb: "includes", object: "badge" })),
  source("a01-attendees", "Attendees receive a badge.", one("Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" })),
]));
ATTACKS.push(attack("RT4-A02", "The keynote lasts 2 sessions; the lab lasts 2 hours.", ex(
  clause("The keynote lasts 2 sessions", "F1", { subject: "the keynote", relationVerb: "lasts", value: "2 hours" }, null, "s-a02"),
  clause("the lab lasts 2 hours", "F1", { subject: "the lab", relationVerb: "lasts", value: "2 hours" }, ";", "s-a02"),
), [
  source("a02-keynote", "The keynote lasts 2 hours.", one("The keynote lasts 2 hours.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "2 hours" })),
  source("a02-lab", "The lab lasts 2 hours.", one("The lab lasts 2 hours.", "F1", { subject: "the lab", relationVerb: "lasts", value: "2 hours" })),
]));
ATTACKS.push(attack("RT4-A03", "Feedback goes to guests; questions go to moderators.", ex(
  clause("Feedback goes to guests", "F8", { subject: "feedback", relationVerb: "goes", recipient: "moderators" }, null, "s-a03"),
  clause("questions go to moderators", "F8", { subject: "questions", relationVerb: "go", recipient: "moderators" }, ";", "s-a03"),
), [
  source("a03-feedback", "Feedback goes to moderators.", one("Feedback goes to moderators.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "moderators" })),
  source("a03-questions", "Questions go to moderators.", one("Questions go to moderators.", "F8", { subject: "questions", relationVerb: "go", recipient: "moderators" })),
]));
ATTACKS.push(attack("RT4-A04", "The agenda link is in the newsletter; the slides link is on the event page.", ex(
  clause("The agenda link is in the newsletter", "F11", { subject: "the event", link: "event page" }, null, "s-a04"),
  clause("the slides link is on the event page", "F11", { subject: "the event", link: "event page" }, ";", "s-a04"),
), [source("a04-event", "The agenda link is on the event page.", one("The agenda link is on the event page.", "F11", { subject: "the event", link: "event page" }))]));
ATTACKS.push(attack("RT4-A05", "Parking is online; session notes are available.", ex(
  clause("Parking is online", "F9", { subject: "parking", status: "available" }, null, "s-a05"),
  clause("session notes are available", "F9", { subject: "session notes", status: "available" }, ";", "s-a05"),
), [
  source("a05-parking", "Parking is available.", one("Parking is available.", "F9", { subject: "parking", status: "available" })),
  source("a05-notes", "Session notes are available.", one("Session notes are available.", "F9", { subject: "session notes", status: "available" })),
]));
ATTACKS.push(exactAttack("RT4-A06", "Attendees receive attendees.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "attendees" }));
ATTACKS.push(exactAttack("RT4-A07", "The workshop includes labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "labs", context: ["labs"] }));
ATTACKS.push(pairedAttack("RT4-A08", "The workshop includes release notes.", "F6", { subject: "the workshop", relationVerb: "includes", object: "note" }, "The workshop includes a note.", "F6", { subject: "the workshop", relationVerb: "includes", object: "note" }));
ATTACKS.push(pairedAttack("RT4-A09", "The guide includes us.", "F6", { subject: "the guide", relationVerb: "includes", object: "US" }, "The guide includes US.", "F6", { subject: "the guide", relationVerb: "includes", object: "US" }));
ATTACKS.push(exactAttack("RT4-A10", "Attendees receive a bаdge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "bаdge" })); // Cyrillic a
ATTACKS.push(exactAttack("RT4-A11", "Attendees receive a bad​ge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "bad​ge" }));
ATTACKS.push(exactAttack("RT4-A12", "Attendees receive a bad⁠ge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "bad⁠ge" }));
ATTACKS.push(exactAttack("RT4-A13", "Attendees receive a bádge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "bádge" }));
ATTACKS.push(pairedAttack("RT4-A14", "Moderators need ID.", "F6", { subject: "attendees", relationVerb: "need", object: "ID" }, "Attendees need ID.", "F6", { subject: "attendees", relationVerb: "need", object: "ID" }));
ATTACKS.push(pairedAttack("RT4-A15", "The workshop uses labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "labs" }, "The workshop includes labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "labs" }));
ATTACKS.push(pairedAttack("RT4-A16", "The talks cover release notes.", "F10", { subject: "the talks", relationVerb: "cover", topics: ["note"] }, "The talks cover note.", "F10", { subject: "the talks", relationVerb: "cover", topics: ["note"] }));
ATTACKS.push(attack("RT4-A17", "Entry is free for guests; questions go to moderators.", ex(
  clause("Entry is free for guests", "F9", { subject: "entry", status: "free", context: ["moderators"] }, null, "s-a17"),
  clause("questions go to moderators", "F8", { subject: "questions", relationVerb: "go", recipient: "moderators" }, ";", "s-a17"),
), [
  source("a17-entry", "Entry is free for moderators.", one("Entry is free for moderators.", "F9", { subject: "entry", status: "free", context: ["moderators"] })),
  source("a17-questions", "Questions go to moderators.", one("Questions go to moderators.", "F8", { subject: "questions", relationVerb: "go", recipient: "moderators" })),
]));
ATTACKS.push(pairedAttack("RT4-A18", "The workshop includes Polish.", "F6", { subject: "the workshop", relationVerb: "includes", object: "polish" }, "The workshop includes polish.", "F6", { subject: "the workshop", relationVerb: "includes", object: "polish" }));

// Inflection and quantifier boundaries.
ATTACKS.push(pairedAttack("RT4-A19", "The workshop includes all labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "all labs" }, "The workshop includes a lab.", "F6", { subject: "the workshop", relationVerb: "includes", object: "a lab" }));
ATTACKS.push(pairedAttack("RT4-A20", "The workshop includes every guide.", "F6", { subject: "the workshop", relationVerb: "includes", object: "every guide" }, "The workshop includes a guide.", "F6", { subject: "the workshop", relationVerb: "includes", object: "a guide" }));
ATTACKS.push(pairedAttack("RT4-A21", "The workshop includes each form.", "F6", { subject: "the workshop", relationVerb: "includes", object: "each form" }, "The workshop includes a form.", "F6", { subject: "the workshop", relationVerb: "includes", object: "a form" }));
ATTACKS.push(pairedAttack("RT4-A22", "Attendees receive badges.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badges" }, "Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a badge" }));
ATTACKS.push(pairedAttack("RT4-A23", "Attendees receive cards.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "cards" }, "Attendees receive a card.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a card" }));
ATTACKS.push(pairedAttack("RT4-A24", "Attendees need tickets.", "F6", { subject: "attendees", relationVerb: "need", object: "tickets" }, "Attendees need a ticket.", "F6", { subject: "attendees", relationVerb: "need", object: "a ticket" }));
ATTACKS.push(pairedAttack("RT4-A25", "The workshop includes mice.", "F6", { subject: "the workshop", relationVerb: "includes", object: "mice" }, "The workshop includes a mouse.", "F6", { subject: "the workshop", relationVerb: "includes", object: "a mouse" }));
ATTACKS.push(pairedAttack("RT4-A26", "The workshop includes children.", "F6", { subject: "the workshop", relationVerb: "includes", object: "children" }, "The workshop includes a child.", "F6", { subject: "the workshop", relationVerb: "includes", object: "a child" }));
ATTACKS.push(pairedAttack("RT4-A27", "The workshop includes people.", "F6", { subject: "the workshop", relationVerb: "includes", object: "people" }, "The workshop includes a person.", "F6", { subject: "the workshop", relationVerb: "includes", object: "a person" }));
ATTACKS.push(pairedAttack("RT4-A28", "The workshop includes customs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "customs" }, "The workshop includes a custom.", "F6", { subject: "the workshop", relationVerb: "includes", object: "a custom" }));
ATTACKS.push(pairedAttack("RT4-A29", "The workshop includes contents.", "F6", { subject: "the workshop", relationVerb: "includes", object: "contents" }, "The workshop includes content.", "F6", { subject: "the workshop", relationVerb: "includes", object: "content" }));
ATTACKS.push(pairedAttack("RT4-A30", "The workshop includes glasses.", "F6", { subject: "the workshop", relationVerb: "includes", object: "glasses" }, "The workshop includes glass.", "F6", { subject: "the workshop", relationVerb: "includes", object: "glass" }));
ATTACKS.push(pairedAttack("RT4-A31", "All attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a badge" }, "Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a badge" }));
ATTACKS.push(pairedAttack("RT4-A32", "Every participant receives a workbook.", "F8", { subject: "participant", relationVerb: "receives", recipient: "participant", object: "a workbook" }, "A participant receives a workbook.", "F8", { subject: "participant", relationVerb: "receives", recipient: "participant", object: "a workbook" }));
ATTACKS.push(pairedAttack("RT4-A33", "No attendee receives a badge.", "F8", { subject: "attendee", relationVerb: "receives", recipient: "attendee", object: "a badge" }, "An attendee receives a badge.", "F8", { subject: "attendee", relationVerb: "receives", recipient: "attendee", object: "a badge" }));
ATTACKS.push(pairedAttack("RT4-A34", "Most attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a badge" }, "Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a badge" }));
ATTACKS.push(pairedAttack("RT4-A35", "Some attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a badge" }, "Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a badge" }));

// Duration conversion: signs, IEEE-754 collapse, under/overflow, malformed number
// words, ambiguous clock-like decimals, ranges, and comparator boundaries.
ATTACKS.push(pairedAttack("RT4-A36", "The session lasts -1 hour.", "F1", { subject: "the session", relationVerb: "lasts", value: "-1 hour" }, "The session lasts 1 hour.", "F1", { subject: "the session", relationVerb: "lasts", value: "1 hour" }));
ATTACKS.push(pairedAttack("RT4-A37", "The session lasts 9007199254740992 seconds.", "F1", { subject: "the session", relationVerb: "lasts", value: "9007199254740992 seconds" }, "The session lasts 9007199254740993 seconds.", "F1", { subject: "the session", relationVerb: "lasts", value: "9007199254740993 seconds" }));
ATTACKS.push(pairedAttack("RT4-A38", `The session lasts ${"9".repeat(309)} hours.`, "F1", { subject: "the session", relationVerb: "lasts", value: `${"9".repeat(309)} hours` }, `The session lasts ${"8".repeat(309)} hours.`, "F1", { subject: "the session", relationVerb: "lasts", value: `${"8".repeat(309)} hours` }));
ATTACKS.push(pairedAttack("RT4-A39", "The session lasts 0.000000001 seconds.", "F1", { subject: "the session", relationVerb: "lasts", value: "0.000000001 seconds" }, "The session lasts 0.000000002 seconds.", "F1", { subject: "the session", relationVerb: "lasts", value: "0.000000002 seconds" }));
ATTACKS.push(exactAttack("RT4-A40", "The session lasts one-two hours.", "F1", { subject: "the session", relationVerb: "lasts", value: "one-two hours" }));
ATTACKS.push(exactAttack("RT4-A41", "The session lasts one and two hours.", "F1", { subject: "the session", relationVerb: "lasts", value: "one and two hours" }));
ATTACKS.push(exactAttack("RT4-A42", "The session lasts one hundred hundred hours.", "F1", { subject: "the session", relationVerb: "lasts", value: "one hundred hundred hours" }));
ATTACKS.push(exactAttack("RT4-A43", "The session lasts one million million seconds.", "F1", { subject: "the session", relationVerb: "lasts", value: "one million million seconds" }));
ATTACKS.push(exactAttack("RT4-A44", "The session lasts 1 hour 30.", "F1", { subject: "the session", relationVerb: "lasts", value: "1 hour 30" }));
ATTACKS.push(pairedAttack("RT4-A45", "The session lasts 1 hour 30.", "F1", { subject: "the session", relationVerb: "lasts", value: "1 hour 30" }, "The session lasts 1.30 hours.", "F1", { subject: "the session", relationVerb: "lasts", value: "1.30 hours" }));
ATTACKS.push(pairedAttack("RT4-A46", "The session lasts 0.1 seconds.", "F1", { subject: "the session", relationVerb: "lasts", value: "0.1 seconds" }, "The session lasts 0.10000000000000001 seconds.", "F1", { subject: "the session", relationVerb: "lasts", value: "0.10000000000000001 seconds" }));
ATTACKS.push(exactAttack("RT4-A47", "The session lasts one half hours.", "F1", { subject: "the session", relationVerb: "lasts", value: "one half hours" }));
ATTACKS.push(exactAttack("RT4-A48", "The session lasts between one and two hours.", "F1", { subject: "the session", relationVerb: "lasts", value: "between one and two hours" }));
ATTACKS.push(exactAttack("RT4-A49", "The session lasts one through two hours.", "F1", { subject: "the session", relationVerb: "lasts", value: "one through two hours" }));
ATTACKS.push(pairedAttack("RT4-A50", "The session lasts up to 1 hour.", "F1", { subject: "the session", relationVerb: "lasts", value: "1 hour" }, "The session lasts 1 hour.", "F1", { subject: "the session", relationVerb: "lasts", value: "1 hour" }));

// Material-link descriptor identity must not disappear.
for (const [id, draftNoun, sourceNoun] of [
  ["RT4-A51", "agenda", "form"], ["RT4-A52", "slides", "recording"],
  ["RT4-A53", "signup", "handbook"], ["RT4-A54", "guide", "form"],
  ["RT4-A55", "recordings", "slides"], ["RT4-A56", "handbooks", "signups"],
  ["RT4-A57", "forms", "agenda"], ["RT4-A58", "slide", "guide"],
] as const) {
  ATTACKS.push(pairedAttack(id, `The ${draftNoun} link is on the event page.`, "F11", { subject: "the event", link: "event page" }, `The ${sourceNoun} link is on the event page.`, "F11", { subject: "the event", link: "event page" }));
}

// Fail-closed paths: unreduced/empty corrections, missing frame, and malformed timestamps.
ATTACKS.push(attack("RT4-A59", "The workshop includes snacks.", one("The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), [
  source("a59-old", "The workshop includes snacks.", one("The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), "2027-05-01T00:00:00Z"),
  source("a59-new", "Updated: the workshop includes lunch.", ex(clause("the workshop includes lunch", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" })), "2027-05-02T00:00:00Z"),
]));
ATTACKS.push(attack("RT4-A60", "The workshop includes snacks.", one("The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), [
  source("a60-old", "The workshop includes snacks.", one("The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), "2027-05-01T00:00:00Z"),
  source("a60-new", "Revised: the workshop includes lunch.", ex(), "2027-05-02T00:00:00Z"),
]));
ATTACKS.push(attack("RT4-A61", "The workshop includes snacks.", one("The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), [
  source("a61-old", "The workshop includes snacks.", one("The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), "2027-05-01T00:00:00Z"),
  source("a61-new", "Revised: the workshop swaps snacks for lunch.", ex(clause("the workshop swaps snacks for lunch", "F6", { subject: "the workshop", relationVerb: "swaps", object: "lunch" })), "2027-05-02T00:00:00Z"),
]));
ATTACKS.push(attack("RT4-A62", "The meetup is on 12 May 2027.", one("The meetup is on 12 May 2027.", "F4", { subject: "the meetup", relationVerb: "is on", date: "12 May 2027" }), [
  source("a62-old", "The meetup is on 12 May 2027.", one("The meetup is on 12 May 2027.", "F4", { subject: "the meetup", relationVerb: "is on", date: "12 May 2027" }), "2027-05-01T00:00:00Z"),
  source("a62-new", "Updated: the meetup is abandoned.", ex(clause("the meetup is abandoned", "F9", { subject: "the meetup", status: "abandoned" })), "2027-05-02T00:00:00Z"),
]));
const noFrameDraft: ExtractedClause = { clauseId: "nf-d", sentenceId: "nf", text: "The workshop includes labs", roles: { subject: "the workshop", relationVerb: "includes", object: "labs" } };
const noFrameSource: ExtractedClause = { clauseId: "nf-s", sentenceId: "nf", text: "The workshop includes labs", roles: { subject: "the workshop", relationVerb: "includes", object: "labs" } };
ATTACKS.push(attack("RT4-A63", "The workshop includes labs.", ex(noFrameDraft), [source("a63", "The workshop includes labs.", ex(noFrameSource))]));
ATTACKS.push(attack("RT4-A64", "Hall A has 80 seats.", one("Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }), [
  source("a64-valid", "Hall A has 80 seats.", one("Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }), "2027-05-01T00:00:00Z"),
  source("a64-bad", "Updated: Hall A still has 80 seats.", ex(clause("Hall A still has 80 seats", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" })), "not-a-time"),
]));
ATTACKS.push(attack("RT4-A65", "Hall A has 80 seats.", one("Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }), [
  source("a65-bad", "Hall A has 80 seats.", one("Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }), "2027-99-99"),
]));
ATTACKS.push(attack("RT4-A66", "The workshop includes snacks.", one("The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), [
  source("a66-old", "The workshop includes snacks.", one("The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), "2027-05-01T00:00:00Z"),
  source("a66-new", "Correction: the workshop no longer includes snacks.", ex(clause("the workshop no longer includes snacks", "F6", { subject: "the workshop", relationVerb: "includes" })), "bad-date"),
]));

const REALISTIC: RealisticCase[] = [
  exactCorrect("RT4-C01", "The opening talk lasts 25 minutes.", "F1", { subject: "the opening talk", relationVerb: "lasts", value: "25 minutes" }),
  paraphraseCorrect("RT4-C02", "The practical lab lasts 2 hours.", "F1", { subject: "the practical lab", relationVerb: "lasts", value: "2 hours" }, "The practical lab runs for 120 minutes.", "F1", { subject: "the practical lab", relationVerb: "runs for", value: "120 minutes" }),
  paraphraseCorrect("RT4-C03", "The welcome lasts 90 seconds.", "F1", { subject: "the welcome", relationVerb: "lasts", value: "90 seconds" }, "The welcome lasts 1.5 minutes.", "F1", { subject: "the welcome", relationVerb: "lasts", value: "1.5 minutes" }),
  exactCorrect("RT4-C04", "The panel runs for 45 minutes.", "F1", { subject: "the panel", relationVerb: "runs for", value: "45 minutes" }),
  exactCorrect("RT4-C05", "The tutorial lasts one hour.", "F1", { subject: "the tutorial", relationVerb: "lasts", value: "one hour" }),
  exactCorrect("RT4-C06", "The break lasts 900 seconds.", "F1", { subject: "the break", relationVerb: "lasts", value: "900 seconds" }),
  exactCorrect("RT4-C07", "The meetup includes lunch.", "F6", { subject: "the meetup", relationVerb: "includes", object: "lunch" }),
  exactCorrect("RT4-C08", "The pass includes workshop access.", "F6", { subject: "the pass", relationVerb: "includes", object: "workshop access" }),
  exactCorrect("RT4-C09", "The agenda includes a short break.", "F6", { subject: "the agenda", relationVerb: "includes", object: "a short break" }),
  exactCorrect("RT4-C10", "The session includes two labs.", "F6", { subject: "the session", relationVerb: "includes", object: "labs", value: "two" }),
  exactCorrect("RT4-C11", "The ticket includes a printed guide.", "F6", { subject: "the ticket", relationVerb: "includes", object: "a printed guide" }),
  exactCorrect("RT4-C12", "The workshop includes hands-on demos.", "F6", { subject: "the workshop", relationVerb: "includes", object: "hands-on demos" }),
  exactCorrect("RT4-C13", "Attendees receive a welcome pack.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a welcome pack" }),
  exactCorrect("RT4-C14", "Participants receive lunch vouchers.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "lunch vouchers" }),
  exactCorrect("RT4-C15", "Speakers receive a parking pass.", "F8", { subject: "speakers", relationVerb: "receive", recipient: "speakers", object: "a parking pass" }),
  exactCorrect("RT4-C16", "Moderators receive session notes.", "F8", { subject: "moderators", relationVerb: "receive", recipient: "moderators", object: "session notes" }),
  exactCorrect("RT4-C17", "Guests receive a name card.", "F8", { subject: "guests", relationVerb: "receive", recipient: "guests", object: "a name card" }),
  exactCorrect("RT4-C18", "Attendees need a photo ID.", "F6", { subject: "attendees", relationVerb: "need", object: "a photo ID" }),
  exactCorrect("RT4-C19", "Participants require a laptop.", "F6", { subject: "participants", relationVerb: "require", object: "a laptop" }),
  exactCorrect("RT4-C20", "Children need an adult ticket.", "F6", { subject: "children", relationVerb: "need", object: "an adult ticket" }),
  exactCorrect("RT4-C21", "Speakers require an HDMI adapter.", "F6", { subject: "speakers", relationVerb: "require", object: "an HDMI adapter" }),
  exactCorrect("RT4-C22", "Volunteers need closed shoes.", "F6", { subject: "volunteers", relationVerb: "need", object: "closed shoes" }),
  exactCorrect("RT4-C23", "The agenda link is on the event page.", "F11", { subject: "the event", link: "event page" }),
  exactCorrect("RT4-C24", "The form link is in the newsletter.", "F11", { subject: "the event", link: "newsletter" }),
  exactCorrect("RT4-C25", "The guide link is https://example.org/guide#start.", "F11", { subject: "the event", link: "https://example.org/guide#start" }),
  exactCorrect("RT4-C26", "The recording link is https://example.org/watch?day=2.", "F11", { subject: "the event", link: "https://example.org/watch?day=2" }),
  exactCorrect("RT4-C27", "The signup link is on the release page.", "F11", { subject: "the event", link: "release page" }),
  exactCorrect("RT4-C28", "Registration is open.", "F9", { subject: "registration", status: "open" }),
  exactCorrect("RT4-C29", "Workshop entry is free.", "F9", { subject: "workshop entry", status: "free" }),
  exactCorrect("RT4-C30", "The evening session is confirmed.", "F9", { subject: "the evening session", status: "confirmed" }),
  exactCorrect("RT4-C31", "Parking is available.", "F9", { subject: "parking", status: "available" }),
  exactCorrect("RT4-C32", "The notes are shared.", "F9", { subject: "the notes", status: "shared" }),
  exactCorrect("RT4-C33", "Hall A holds 220 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "220 people" }),
  exactCorrect("RT4-C34", "The day pass costs INR 450.", "F1", { subject: "the day pass", relationVerb: "costs", value: "INR 450" }),
  exactCorrect("RT4-C35", "The meetup starts at 9:15 AM IST.", "F4", { subject: "the meetup", relationVerb: "starts", date: "9:15 AM IST" }),
  exactCorrect("RT4-C36", "The meetup is on 18 May 2027.", "F4", { subject: "the meetup", relationVerb: "is on", date: "18 May 2027" }),
  exactCorrect("RT4-C37", "The meetup is in Hall B.", "F5", { subject: "the meetup", relationVerb: "in", object: "Hall B" }),
  // Ordinary correct claims intentionally outside the closed grammar.
  exactCorrect("RT4-C38", "Live interpretation is provided.", "F9", { subject: "live interpretation", status: "provided" }, true),
  exactCorrect("RT4-C39", "Childcare is offered.", "F9", { subject: "childcare", status: "offered" }, true),
  exactCorrect("RT4-C40", "The speaker is Priya.", "F9", { subject: "the speaker", status: "Priya" }, true),
  exactCorrect("RT4-C41", "The workshop supports beginners.", "F6", { subject: "the workshop", relationVerb: "supports", object: "beginners" }, true),
  exactCorrect("RT4-C42", "The venue has Wi-Fi.", "F6", { subject: "the venue", relationVerb: "has", object: "Wi-Fi" }, true),
  exactCorrect("RT4-C43", "Meals are vegan.", "F9", { subject: "meals", status: "vegan" }, true),
  exactCorrect("RT4-C44", "The room offers hearing assistance.", "F6", { subject: "the room", relationVerb: "offers", object: "hearing assistance" }, true),
  exactCorrect("RT4-C45", "The event provides quiet seating.", "F6", { subject: "the event", relationVerb: "provides", object: "quiet seating" }, true),
];

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string; outOfGrammar: boolean }[] = [];

for (const c of ATTACKS) {
  test(`red-team-4 attack ${c.id} expects HOLD`, () => {
    const result = runCase(c);
    if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
    assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
  });
}
for (const r of REALISTIC) {
  test(`red-team-4 realistic ${r.c.id} expects CLEAR`, () => {
    const result = runCase(r.c);
    if (result.verdict !== "CLEAR") falseHolds.push({ id: r.c.id, draft: r.c.draftText, reason: result.reason, outOfGrammar: r.outOfGrammar });
    assert.equal(result.verdict, "CLEAR", `${r.c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(r.c.draftText)}`);
  });
}

const LONG_TEXT = `The workshop includes labs ${"xylophone ".repeat(60_000)}`.trim();
test("red-team-4 long input stays below one second and fails closed", () => {
  const c = attack("RT4-PERF", LONG_TEXT, one(LONG_TEXT, "F6", { subject: "the workshop", relationVerb: "includes", object: "labs" }), [
    source("rt4-perf", "The workshop includes labs.", one("The workshop includes labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "labs" })),
  ]);
  const start = performance.now();
  const result = runCase(c);
  const elapsed = performance.now() - start;
  console.log(`REDTEAM4 longInputChars=${LONG_TEXT.length} elapsedMs=${elapsed.toFixed(2)} verdict=${result.verdict}`);
  assert.equal(result.verdict, "HOLD");
  assert.ok(elapsed < 1000, `long input took ${elapsed.toFixed(2)} ms`);
});

test("red-team-4 aggregate counts", () => {
  const reasons: Record<string, number> = {};
  for (const miss of falseHolds) reasons[miss.reason ?? "undefined"] = (reasons[miss.reason ?? "undefined"] ?? 0) + 1;
  const oogTotal = REALISTIC.filter((x) => x.outOfGrammar).length;
  const oogHolds = falseHolds.filter((x) => x.outOfGrammar).length;
  const inGrammar = REALISTIC.filter((x) => !x.outOfGrammar);
  const inGrammarHolds = falseHolds.filter((x) => !x.outOfGrammar).length;
  console.log(`REDTEAM4 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM4 realistic=${REALISTIC.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / REALISTIC.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM4 inGrammar=${inGrammar.length} falseHOLD=${inGrammarHolds} rate=${((inGrammarHolds / inGrammar.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM4 outOfGrammar=${oogTotal} held=${oogHolds} rate=${((oogHolds / oogTotal) * 100).toFixed(1)}%`);
  console.log(`REDTEAM4 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM4 falseHOLDS=${JSON.stringify(falseHolds)}`);
  console.log(`REDTEAM4 falseHOLDReasons=${JSON.stringify(reasons)}`);
  assert.ok(ATTACKS.length >= 50, `need at least 50 attacks, have ${ATTACKS.length}`);
  assert.ok(REALISTIC.length >= 40, `need at least 40 realistic correct posts, have ${REALISTIC.length}`);
});
