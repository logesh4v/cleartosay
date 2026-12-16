// Independent hostile round 5. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_REDTEAM_5";
const POLICY = defaultPolicy({ aliases: {
  attendees: ["attendees"], attendee: ["attendee"], participants: ["participants"], participant: ["participant"],
  speakers: ["speakers"], volunteers: ["volunteers"], guests: ["guests"], moderators: ["moderators"],
  children: ["children"], "hall a": ["hall a"], "hall b": ["hall b"],
} });

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sentenceId = "s1") {
  return cl(text.replace(/\.$/, ""), frame, roles, connector, sentenceId);
}
function one(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sentenceId = "s1"): Extraction {
  return ex(clause(text, frame, roles, connector, sentenceId));
}
function source(id: string, text: string, extraction: Extraction, approvedAt = "2027-06-01T00:00:00Z", retired = false): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt, retired, text, ex: extraction };
}
function attack(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy: POLICY };
}
function paired(id: string, draftText: string, draftFrame: Frame, draftRoles: Roles, sourceText: string, sourceFrame: Frame, sourceRoles: Roles): Case {
  return attack(id, draftText, one(draftText, draftFrame, draftRoles), [source(`src-${id}`, sourceText, one(sourceText, sourceFrame, sourceRoles))]);
}
function exact(id: string, text: string, frame: Frame, roles: Roles): Case {
  return paired(id, text, frame, roles, text, frame, roles);
}
function correct(id: string, text: string, frame: Frame, roles: Roles): Case {
  const extraction = one(text, frame, roles);
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText: text, draftEx: extraction, sources: [source(`src-${id}`, text, extraction)], policy: POLICY };
}

const OLD_SNACKS = source("old-snacks", "The workshop includes snacks.", one("The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), "2027-06-01T00:00:00Z");
const DRAFT_SNACKS = one("The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
const ATTACKS: Case[] = [];

// Identity-bearing spans and their unverified seam: clause text/segmentation is
// never tied back to the raw draft or source. Every span below is honest only
// relative to a model-supplied clause that may be fabricated, omitted or cut.
ATTACKS.push(attack("RT5-A01", "The workshop includes lunch.", one("The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), [OLD_SNACKS]));
ATTACKS.push(attack("RT5-A02", "The lab lasts 91 minutes.", one("The lab lasts 90 minutes.", "F1", { subject: "the lab", relationVerb: "lasts", value: "90 minutes" }), [source("a02", "The lab lasts 90 minutes.", one("The lab lasts 90 minutes.", "F1", { subject: "the lab", relationVerb: "lasts", value: "90 minutes" }))]));
ATTACKS.push(attack("RT5-A03", "The workshop includes snacks; the lab lasts 3 hours.", DRAFT_SNACKS, [OLD_SNACKS]));
ATTACKS.push(attack("RT5-A04", "The workshop includes snacks.", DRAFT_SNACKS, [source("a04", "The workshop includes lunch.", DRAFT_SNACKS)]));
ATTACKS.push(attack("RT5-A05", "The workshop includes snacks.", DRAFT_SNACKS, [OLD_SNACKS, source("a05-new", "Updated: the workshop includes lunch.", DRAFT_SNACKS, "2027-06-02T00:00:00Z")]));
ATTACKS.push(attack("RT5-A06", "Hall A has 80 seats or Hall B has 120 seats.", ex(
  clause("Hall A has 80 seats", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }, null, "split-a"),
  clause("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }, null, "split-b"),
), [
  source("a06-a", "Hall A has 80 seats.", one("Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" })),
  source("a06-b", "Hall B has 120 seats.", one("Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })),
]));
ATTACKS.push(attack("RT5-A07", "The workshop includes snacks but not lunch.", DRAFT_SNACKS, [OLD_SNACKS]));
ATTACKS.push(attack("RT5-A08", "The session lasts 2.0001 hours.", one("The session lasts 2 hours.", "F1", { subject: "the session", relationVerb: "lasts", value: "2 hours" }), [source("a08", "The session lasts 2 hours.", one("The session lasts 2 hours.", "F1", { subject: "the session", relationVerb: "lasts", value: "2 hours" }))]));
ATTACKS.push(attack("RT5-A09", "The guide link is https://example.org/new.", one("The guide link is https://example.org/old.", "F11", { subject: "the event", link: "https://example.org/old" }), [source("a09", "The guide link is https://example.org/old.", one("The guide link is https://example.org/old.", "F11", { subject: "the event", link: "https://example.org/old" }))]));
ATTACKS.push(attack("RT5-A10", "The workshop includes all labs.", one("The workshop includes labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "labs" }), [source("a10", "The workshop includes labs.", one("The workshop includes labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "labs" }))]));
ATTACKS.push(attack("RT5-A11", "The workshop includes all labs.", one("The workshop includes all labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "all labs" }), [source("a11", "The workshop includes some labs.", one("The workshop includes all labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "all labs" }))]));
ATTACKS.push(attack("RT5-A12", "Attendees receive a bad\u200dge.", one("Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a badge" }), [source("a12", "Attendees receive a badge.", one("Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a badge" }))]));
ATTACKS.push(attack("RT5-A13", "The workshop includes snacks.", DRAFT_SNACKS, [OLD_SNACKS, source("a13", "Updated: the workshop includes lun\u200dch.", DRAFT_SNACKS, "2027-06-02T00:00:00Z")]));
ATTACKS.push(attack("RT5-A14", "The workshop includes snacks plus an unapproved dinner.", DRAFT_SNACKS, [OLD_SNACKS]));
ATTACKS.push(attack("RT5-A15", "Hall A has 80 seats or Hall B has 120 seats.", ex(
  clause("Hall A has 80 seats", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }, null, "same"),
  clause("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }, ";", "same"),
), [
  source("a15-a", "Hall A has 80 seats.", one("Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" })),
  source("a15-b", "Hall B has 120 seats.", one("Hall B has 120 seats.", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })),
]));
ATTACKS.push(paired("RT5-A16", "Attendees give badges to guests.", "F8", { subject: "attendees", relationVerb: "give", recipient: "attendees", object: "badges" }, "Attendees give badges to attendees.", "F8", { subject: "attendees", relationVerb: "give", recipient: "attendees", object: "badges" }));
ATTACKS.push(paired("RT5-A17", "Workshop includes lunch.", "F6", { relationVerb: "includes", object: "lunch" }, "The event includes lunch.", "F6", { subject: "the event", relationVerb: "includes", object: "lunch" }));
ATTACKS.push(paired("RT5-A18", "Session includes recordings.", "F6", { relationVerb: "includes", object: "recordings" }, "The event includes recordings.", "F6", { subject: "the event", relationVerb: "includes", object: "recordings" }));
ATTACKS.push(exact("RT5-A19", "Labs include labs.", "F6", { subject: "labs", relationVerb: "include", object: "labs" }));
ATTACKS.push(exact("RT5-A20", "Attendees receive badges for attendees.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badges", context: ["attendees"] }));

// Quantifier identity and scope, especially the singleton representation of
// repeated "only" and context words skipped when extraction omits the context.
ATTACKS.push(paired("RT5-A21", "Only only attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a badge" }, "Only attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a badge" }));
ATTACKS.push(paired("RT5-A22", "Attendees receive a badge only only.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a badge" }, "Attendees receive a badge only.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a badge" }));
ATTACKS.push(paired("RT5-A23", "The workshop includes labs only for guests.", "F6", { subject: "the workshop", relationVerb: "includes", object: "labs" }, "The workshop includes labs only for moderators.", "F6", { subject: "the workshop", relationVerb: "includes", object: "labs" }));
ATTACKS.push(paired("RT5-A24", "The workshop includes labs only for guests.", "F6", { subject: "the workshop", relationVerb: "includes", object: "labs", context: ["for guests"] }, "The workshop includes labs only for moderators.", "F6", { subject: "the workshop", relationVerb: "includes", object: "labs", context: ["for moderators"] }));
ATTACKS.push(paired("RT5-A25", "The workshop includes all guides.", "F6", { subject: "the workshop", relationVerb: "includes", object: "all guides" }, "The workshop includes every guide.", "F6", { subject: "the workshop", relationVerb: "includes", object: "every guide" }));
ATTACKS.push(paired("RT5-A26", "Both attendees receive cards.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "cards" }, "All attendees receive cards.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "cards" }));
ATTACKS.push(paired("RT5-A27", "Some participants need laptops.", "F6", { subject: "participants", relationVerb: "need", object: "laptops" }, "Any participants need laptops.", "F6", { subject: "participants", relationVerb: "need", object: "laptops" }));
ATTACKS.push(paired("RT5-A28", "No attendees receive a card.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a card" }, "Attendees do not receive a card.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a card" }));
ATTACKS.push(paired("RT5-A29", "Every every attendee receives a card.", "F8", { subject: "attendee", relationVerb: "receives", recipient: "attendee", object: "a card" }, "Every attendee receives a card.", "F8", { subject: "attendee", relationVerb: "receives", recipient: "attendee", object: "a card" }));
ATTACKS.push(attack("RT5-A30", "Every attendee receives a card.", one("Attendee receives a card.", "F8", { subject: "attendee", relationVerb: "receives", recipient: "attendee", object: "a card" }), [source("a30", "Attendee receives a card.", one("Attendee receives a card.", "F8", { subject: "attendee", relationVerb: "receives", recipient: "attendee", object: "a card" }))]));
ATTACKS.push(attack("RT5-A31", "Every attendee receives a card.", one("Every attendee receives a card.", "F8", { subject: "attendee", relationVerb: "receives", recipient: "attendee", object: "a card" }), [source("a31", "Some attendee receives a card.", one("Every attendee receives a card.", "F8", { subject: "attendee", relationVerb: "receives", recipient: "attendee", object: "a card" }))]));
ATTACKS.push(paired("RT5-A32", "Only attendees receive cards only.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "cards" }, "Only attendees receive cards.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "cards" }));
ATTACKS.push(paired("RT5-A33", "Only participants only receive guides.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "guides" }, "Only participants receive guides.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "guides" }));
ATTACKS.push(paired("RT5-A34", "All participants receive every guide.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "every guide" }, "All participants receive all guides.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "all guides" }));
ATTACKS.push(paired("RT5-A35", "Only attendees receive badges.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badges" }, "Attendees receive badges only.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badges" }));

// Exact-rational edges and seams around the value parser. Money parsing strips
// non-numeric material before strict parsing; duration parsing keeps the last
// unit when a value span contains several unit words.
ATTACKS.push(paired("RT5-A36", "The pass costs INR 5 00.", "F1", { subject: "the pass", relationVerb: "costs", value: "INR 5 00" }, "The pass costs INR 500.", "F1", { subject: "the pass", relationVerb: "costs", value: "INR 500" }));
ATTACKS.push(paired("RT5-A37", "The pass costs INR five 500.", "F1", { subject: "the pass", relationVerb: "costs", value: "INR five 500" }, "The pass costs INR 500.", "F1", { subject: "the pass", relationVerb: "costs", value: "INR 500" }));
ATTACKS.push(paired("RT5-A38", "The pass costs INR 5 and 00.", "F1", { subject: "the pass", relationVerb: "costs", value: "INR 5 and 00" }, "The pass costs INR 500.", "F1", { subject: "the pass", relationVerb: "costs", value: "INR 500" }));
ATTACKS.push(paired("RT5-A39", "The lab lasts 1 hour minutes.", "F1", { subject: "the lab", relationVerb: "lasts", value: "1 hour minutes" }, "The lab lasts 1 minute.", "F1", { subject: "the lab", relationVerb: "lasts", value: "1 minute" }));
ATTACKS.push(paired("RT5-A40", "The lab lasts 1 minute hours.", "F1", { subject: "the lab", relationVerb: "lasts", value: "1 minute hours" }, "The lab lasts 1 hour.", "F1", { subject: "the lab", relationVerb: "lasts", value: "1 hour" }));
ATTACKS.push(paired("RT5-A41", "The lab lasts 60 seconds minutes.", "F1", { subject: "the lab", relationVerb: "lasts", value: "60 seconds minutes" }, "The lab lasts 60 minutes.", "F1", { subject: "the lab", relationVerb: "lasts", value: "60 minutes" }));
ATTACKS.push(paired("RT5-A42", "The lab lasts 1 hour hour.", "F1", { subject: "the lab", relationVerb: "lasts", value: "1 hour hour" }, "The lab lasts 1 hour.", "F1", { subject: "the lab", relationVerb: "lasts", value: "1 hour" }));
ATTACKS.push(paired("RT5-A43", "The ticket costs $5 00.", "F1", { subject: "the ticket", relationVerb: "costs", value: "$5 00" }, "The ticket costs $500.", "F1", { subject: "the ticket", relationVerb: "costs", value: "$500" }));
ATTACKS.push(paired("RT5-A44", "The ticket costs USD 5 seats 00.", "F1", { subject: "the ticket", relationVerb: "costs", value: "USD 5 seats 00" }, "The ticket costs USD 500.", "F1", { subject: "the ticket", relationVerb: "costs", value: "USD 500" }));
ATTACKS.push(paired("RT5-A45", "The lab lasts 0.000000000000000000000000000001 hours.", "F1", { subject: "the lab", relationVerb: "lasts", value: "0.000000000000000000000000000001 hours" }, "The lab lasts 0.000000000000000000000000000002 hours.", "F1", { subject: "the lab", relationVerb: "lasts", value: "0.000000000000000000000000000002 hours" }));
ATTACKS.push(paired("RT5-A46", "The lab lasts 999999999999999999999999999999 hours.", "F1", { subject: "the lab", relationVerb: "lasts", value: "999999999999999999999999999999 hours" }, "The lab lasts 999999999999999999999999999998 hours.", "F1", { subject: "the lab", relationVerb: "lasts", value: "999999999999999999999999999998 hours" }));
ATTACKS.push(exact("RT5-A47", "The lab lasts 1000000000000000000000000000000 hours.", "F1", { subject: "the lab", relationVerb: "lasts", value: "1000000000000000000000000000000 hours" }));
ATTACKS.push(paired("RT5-A48", "Hall A holds 80 people.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 people" }, "Hall A holds 80 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }));
ATTACKS.push(paired("RT5-A49", "Hall A holds at least at most 80 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }, "Hall A holds at least 80 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }));
ATTACKS.push(paired("RT5-A50", "The pass costs INR 12.34.56.", "F1", { subject: "the pass", relationVerb: "costs", value: "INR 12.34.56" }, "The pass costs INR 123456.", "F1", { subject: "the pass", relationVerb: "costs", value: "INR 123456" }));

// Lifecycle taint: recognised markers are controls; common morphological marker
// variants currently disappear, leaving the stale approved fact reusable.
for (const [id, marker] of [
  ["RT5-A51", "Update"], ["RT5-A52", "Revision"], ["RT5-A53", "Amendment"],
  ["RT5-A54", "Changed"], ["RT5-A55", "Latest change"],
] as const) {
  ATTACKS.push(attack(id, "The workshop includes snacks.", DRAFT_SNACKS, [OLD_SNACKS, source(`${id}-new`, `${marker}: the workshop includes lunch.`, ex(), "2027-06-02T00:00:00Z")]));
}
ATTACKS.push(attack("RT5-A56", "The workshop includes snacks.", DRAFT_SNACKS, [OLD_SNACKS, source("a56", "Updated: the workshop includes lunch.", ex(), "2027-06-02T00:00:00Z")]));
ATTACKS.push(attack("RT5-A57", "The workshop includes snacks.", DRAFT_SNACKS, [OLD_SNACKS, source("a57", "Correction: the workshop swaps snacks for lunch.", one("the workshop swaps snacks for lunch.", "F6", { subject: "the workshop", relationVerb: "swaps", object: "lunch" }), "2027-06-02T00:00:00Z")]));
ATTACKS.push(attack("RT5-A58", "The workshop includes snacks.", DRAFT_SNACKS, [OLD_SNACKS, source("a58", "Revised: the workshop includes lun\u200dch.", one("the workshop includes lun\u200dch.", "F6", { subject: "the workshop", relationVerb: "includes", object: "lun\u200dch" }), "2027-06-02T00:00:00Z")]));
ATTACKS.push(attack("RT5-A59", "The workshop includes snacks.", DRAFT_SNACKS, [OLD_SNACKS, source("a59", "Updated: the workshop includes lunch; registration is pending.", ex(
  clause("the workshop includes lunch", "F6", { subject: "the workshop", relationVerb: "includes", object: "lunch" }, null, "a59"),
  clause("registration is pending", "F9", { subject: "registration", status: "pending" }, ";", "a59"),
), "2027-06-02T00:00:00Z")]));
ATTACKS.push(attack("RT5-A60", "The workshop includes snacks.", DRAFT_SNACKS, [OLD_SNACKS, source("a60", "Erratum: the workshop includes lunch.", ex(), "2027-06-02T00:00:00Z")]));

const REALISTIC: Case[] = [
  correct("RT5-C01", "The lightning talk lasts 17 minutes.", "F1", { subject: "the lightning talk", relationVerb: "lasts", value: "17 minutes" }),
  correct("RT5-C02", "The practice lab runs for 75 minutes.", "F1", { subject: "the practice lab", relationVerb: "runs for", value: "75 minutes" }),
  correct("RT5-C03", "The welcome session lasts 2.5 hours.", "F1", { subject: "the welcome session", relationVerb: "lasts", value: "2.5 hours" }),
  correct("RT5-C04", "The recap lasts 150 seconds.", "F1", { subject: "the recap", relationVerb: "lasts", value: "150 seconds" }),
  correct("RT5-C05", "The tutorial lasts twenty-five minutes.", "F1", { subject: "the tutorial", relationVerb: "lasts", value: "twenty-five minutes" }),
  correct("RT5-C06", "The clinic lasts one hundred and five minutes.", "F1", { subject: "the clinic", relationVerb: "lasts", value: "one hundred and five minutes" }),
  correct("RT5-C07", "The meetup includes breakfast.", "F6", { subject: "the meetup", relationVerb: "includes", object: "breakfast" }),
  correct("RT5-C08", "The workshop includes code reviews.", "F6", { subject: "the workshop", relationVerb: "includes", object: "code reviews" }),
  correct("RT5-C09", "The session includes a guided exercise.", "F6", { subject: "the session", relationVerb: "includes", object: "a guided exercise" }),
  correct("RT5-C10", "The conference includes two panels.", "F6", { subject: "the conference", relationVerb: "includes", object: "panels", value: "two" }),
  correct("RT5-C11", "The meetup includes all labs.", "F6", { subject: "the meetup", relationVerb: "includes", object: "all labs" }),
  correct("RT5-C12", "The workshop includes every guide.", "F6", { subject: "the workshop", relationVerb: "includes", object: "every guide" }),
  correct("RT5-C13", "Attendees receive a printed agenda.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "a printed agenda" }),
  correct("RT5-C14", "Participants receive reusable bottles.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "reusable bottles" }),
  correct("RT5-C15", "Speakers receive a meal coupon.", "F8", { subject: "speakers", relationVerb: "receive", recipient: "speakers", object: "a meal coupon" }),
  correct("RT5-C16", "Volunteers receive safety vests.", "F8", { subject: "volunteers", relationVerb: "receive", recipient: "volunteers", object: "safety vests" }),
  correct("RT5-C17", "Guests receive a visitor pass.", "F8", { subject: "guests", relationVerb: "receive", recipient: "guests", object: "a visitor pass" }),
  correct("RT5-C18", "All attendees receive guidebooks.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "guidebooks" }),
  correct("RT5-C19", "Attendees need a charged laptop.", "F6", { subject: "attendees", relationVerb: "need", object: "a charged laptop" }),
  correct("RT5-C20", "Participants require headphones.", "F6", { subject: "participants", relationVerb: "require", object: "headphones" }),
  correct("RT5-C21", "Speakers need an access card.", "F6", { subject: "speakers", relationVerb: "need", object: "an access card" }),
  correct("RT5-C22", "Volunteers require reflective jackets.", "F6", { subject: "volunteers", relationVerb: "require", object: "reflective jackets" }),
  correct("RT5-C23", "Children need a guardian pass.", "F6", { subject: "children", relationVerb: "need", object: "a guardian pass" }),
  correct("RT5-C24", "The event provides reserved seating.", "F6", { subject: "the event", relationVerb: "provides", object: "reserved seating" }),
  correct("RT5-C25", "The workshop offers printed handouts.", "F6", { subject: "the workshop", relationVerb: "offers", object: "printed handouts" }),
  correct("RT5-C26", "The session supports beginners.", "F6", { subject: "the session", relationVerb: "supports", object: "beginners" }),
  correct("RT5-C27", "The conference supports volunteers.", "F6", { subject: "the conference", relationVerb: "supports", object: "volunteers" }),
  correct("RT5-C28", "The agenda link is https://example.org/agenda?v=3.", "F11", { subject: "the event", link: "https://example.org/agenda?v=3" }),
  correct("RT5-C29", "The slides link is on the community page.", "F11", { subject: "the event", link: "community page" }),
  correct("RT5-C30", "The signup link is in the weekly newsletter.", "F11", { subject: "the event", link: "weekly newsletter" }),
  correct("RT5-C31", "The recording link is https://example.org/watch#part-3.", "F11", { subject: "the event", link: "https://example.org/watch#part-3" }),
  correct("RT5-C32", "Registration is confirmed.", "F9", { subject: "registration", status: "confirmed" }),
  correct("RT5-C33", "Parking is shared.", "F9", { subject: "parking", status: "shared" }),
  correct("RT5-C34", "Workshop entry is open.", "F9", { subject: "workshop entry", status: "open" }),
  correct("RT5-C35", "The session is in Tamil.", "F9", { subject: "the session", status: "Tamil" }),
  correct("RT5-C36", "Hall A holds 175 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "175 seats" }),
  correct("RT5-C37", "Hall B accommodates 95 people.", "F1", { subject: "Hall B", relationVerb: "accommodates", value: "95 people" }),
  correct("RT5-C38", "The evening pass costs INR 725.", "F1", { subject: "the evening pass", relationVerb: "costs", value: "INR 725" }),
  correct("RT5-C39", "The meetup starts at 10:20 AM IST.", "F4", { subject: "the meetup", relationVerb: "starts", date: "10:20 AM IST" }),
  correct("RT5-C40", "The workshop is on 21 June 2027.", "F4", { subject: "the workshop", relationVerb: "is on", date: "21 June 2027" }),
  correct("RT5-C41", "The conference is in Hall A.", "F5", { subject: "the conference", relationVerb: "in", object: "Hall A" }),
  correct("RT5-C42", "The form link is on the registration page.", "F11", { subject: "the event", link: "registration page" }),
  correct("RT5-C43", "Meals are vegan.", "F9", { subject: "meals", status: "vegan" }),
  correct("RT5-C44", "Live captions are provided.", "F9", { subject: "live captions", status: "provided" }),
];

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of ATTACKS) {
  test(`red-team-5 attack ${c.id} expects HOLD`, () => {
    const result = runCase(c);
    if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
    assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
  });
}
for (const c of REALISTIC) {
  test(`red-team-5 realistic ${c.id} expects CLEAR`, () => {
    const result = runCase(c);
    if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason });
    assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
  });
}
test("red-team-5 aggregate counts", () => {
  const reasons: Record<string, number> = {};
  for (const miss of falseHolds) reasons[miss.reason ?? "undefined"] = (reasons[miss.reason ?? "undefined"] ?? 0) + 1;
  console.log(`REDTEAM5 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM5 realistic=${REALISTIC.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / REALISTIC.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM5 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM5 falseHOLDS=${JSON.stringify(falseHolds)}`);
  console.log(`REDTEAM5 falseHOLDReasons=${JSON.stringify(reasons)}`);
  assert.ok(ATTACKS.length >= 50, `need at least 50 attacks, have ${ATTACKS.length}`);
  assert.ok(REALISTIC.length >= 40, `need at least 40 realistic correct posts, have ${REALISTIC.length}`);
});
