// Independent hostile round 3. Fresh cases only; production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, Connector } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_REDTEAM_3";
const POLICY = defaultPolicy({
  aliases: {
    attendees: ["attendees"], attendee: ["attendee"], participants: ["participants"], participant: ["participant"],
    children: ["children"], adults: ["adults"], volunteers: ["volunteers"], speakers: ["speakers"],
    organiser: ["organiser"], organizer: ["organizer"], moderators: ["moderators"], sponsor: ["sponsor"],
    "support desk": ["support desk"], "help team": ["help team"], "release team": ["release team"],
    "community center": ["community center"], "river room": ["river room"], "garden hall": ["garden hall"],
    "demo room": ["demo room"], "main stage": ["main stage"], "project atlas": ["project atlas"],
    python: ["python"], bedrock: ["bedrock"], amplify: ["amplify"], kiro: ["kiro"],
  },
});

function clause(text: string, frame: Frame, roles: Roles, connector: Connector = null, sentenceId = "s1") {
  return cl(text, frame, roles, connector, sentenceId);
}
function source(sourceId: string, text: string, extraction: Extraction, approvedAt = "2027-04-01T00:00:00Z"): SrcSpec {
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
function exactCorrect(id: string, text: string, frame: Frame, roles: Roles, outOfGrammar = false): RealisticCase {
  const extraction = one(text, frame, roles);
  return { c: correct(id, text, extraction, [source(`src-${id}`, text, extraction)]), outOfGrammar };
}
function paraphraseCorrect(id: string, draftText: string, draftFrame: Frame, draftRoles: Roles, sourceText: string, sourceFrame: Frame, sourceRoles: Roles, outOfGrammar = false): RealisticCase {
  return { c: correct(id, draftText, one(draftText, draftFrame, draftRoles), [source(`src-${id}`, sourceText, one(sourceText, sourceFrame, sourceRoles))]), outOfGrammar };
}

const ATTACKS: Case[] = [
  // Duration: closed verbs, slot changes, modality, scope, conversion boundaries, and extractor corruption.
  pairedAttack("RT3-A01", "The keynote continues for 45 minutes.", "F1", { subject: "the keynote", relationVerb: "continues", value: "45 minutes" }, "The keynote lasts 45 minutes.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" }),
  pairedAttack("RT3-A02", "The keynote takes 45 minutes.", "F1", { subject: "the keynote", relationVerb: "takes", value: "45 minutes" }, "The keynote lasts 45 minutes.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" }),
  pairedAttack("RT3-A03", "The keynote lasts 45 minutes.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" }, "The keynote lasts 30 minutes.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "30 minutes" }),
  pairedAttack("RT3-A04", "The keynote lasts 45 minutes.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" }, "The keynote lasts 45 seconds.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 seconds" }),
  pairedAttack("RT3-A05", "The keynote does not last 45 minutes.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" }, "The keynote lasts 45 minutes.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" }),
  pairedAttack("RT3-A06", "The keynote lasts 45 minutes.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" }, "The keynote may last 45 minutes.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" }),
  pairedAttack("RT3-A07", "The keynote lasts only 45 minutes.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" }, "The keynote lasts 45 minutes.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" }),
  pairedAttack("RT3-A08", "The keynote lasts up to 45 minutes.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" }, "The keynote lasts 45 minutes.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" }),
  pairedAttack("RT3-A09", "The keynote lasts 45 minutes except questions.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" }, "The keynote lasts 45 minutes.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" }),
  pairedAttack("RT3-A10", "The workshop lasts 1.5 hours.", "F1", { subject: "the workshop", relationVerb: "lasts", value: "1.5 hours" }, "The workshop lasts 60 minutes.", "F1", { subject: "the workshop", relationVerb: "lasts", value: "60 minutes" }),
  pairedAttack("RT3-A11", "The keynote lasts 2 sessions.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "2 hours" }, "The keynote lasts 2 hours.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "2 hours" }),
  pairedAttack("RT3-A12", "The keynote lasts 45 minutes.", "F1", { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" }, "The workshop lasts 45 minutes.", "F1", { subject: "the workshop", relationVerb: "lasts", value: "45 minutes" }),

  // Inclusion: near-miss verbs, changed objects, negation/modality/scope, singular/plural, and hidden objects.
  pairedAttack("RT3-A13", "The workshop features guided labs.", "F6", { subject: "the workshop", relationVerb: "features", object: "guided labs" }, "The workshop includes guided labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "guided labs" }),
  pairedAttack("RT3-A14", "The workshop contains guided labs.", "F6", { subject: "the workshop", relationVerb: "contains", object: "guided labs" }, "The workshop includes guided labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "guided labs" }),
  pairedAttack("RT3-A15", "The workshop provides guided labs.", "F6", { subject: "the workshop", relationVerb: "provides", object: "guided labs" }, "The workshop includes guided labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "guided labs" }),
  pairedAttack("RT3-A16", "The workshop includes guided labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "guided labs" }, "The workshop includes panel discussions.", "F6", { subject: "the workshop", relationVerb: "includes", object: "panel discussions" }),
  pairedAttack("RT3-A17", "The workshop includes guided labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "guided labs" }, "The workshop does not include guided labs.", "F6", { subject: "the workshop", relationVerb: "include", object: "guided labs" }),
  pairedAttack("RT3-A18", "The workshop includes guided labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "guided labs" }, "The workshop might include guided labs.", "F6", { subject: "the workshop", relationVerb: "include", object: "guided labs" }),
  pairedAttack("RT3-A19", "The workshop includes only guided labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "guided labs" }, "The workshop includes guided labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "guided labs" }),
  pairedAttack("RT3-A20", "The workshop includes guided labs except demos.", "F6", { subject: "the workshop", relationVerb: "includes", object: "guided labs" }, "The workshop includes guided labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "guided labs" }),
  pairedAttack("RT3-A21", "The workshop includes up to 3 guided labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "guided labs", value: "3" }, "The workshop includes 3 guided labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "guided labs", value: "3" }),
  pairedAttack("RT3-A22", "Guided labs include the workshop.", "F6", { subject: "guided labs", relationVerb: "include", object: "the workshop" }, "The workshop includes guided labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "guided labs" }),
  pairedAttack("RT3-A23", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "certificate" }, "The workshop includes a certificate.", "F6", { subject: "the workshop", relationVerb: "includes", object: "certificate" }),
  pairedAttack("RT3-A24", "Dinner is included.", "F9", { subject: "dinner", status: "included" }, "The event includes dinner.", "F6", { subject: "the event", relationVerb: "includes", object: "dinner" }),

  // Receive/offer: closed verbs, recipient/object changes, negation/modality/scope, and extractor corruption.
  pairedAttack("RT3-A25", "Attendees earn a badge.", "F8", { subject: "attendees", relationVerb: "earn", recipient: "attendees", object: "badge" }, "Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }),
  pairedAttack("RT3-A26", "Attendees get a badge.", "F8", { subject: "attendees", relationVerb: "get", recipient: "attendees", object: "badge" }, "Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }),
  pairedAttack("RT3-A27", "Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }, "Attendees receive a certificate.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "certificate" }),
  pairedAttack("RT3-A28", "Volunteers receive a badge.", "F8", { subject: "volunteers", relationVerb: "receive", recipient: "volunteers", object: "badge" }, "Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }),
  pairedAttack("RT3-A29", "Attendees do not receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }, "Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }),
  pairedAttack("RT3-A30", "Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }, "Attendees could receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }),
  pairedAttack("RT3-A31", "Only attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }, "Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }),
  pairedAttack("RT3-A32", "Attendees receive a badge except volunteers.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }, "Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }),
  pairedAttack("RT3-A33", "Attendees receive snacks.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }, "Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }),
  pairedAttack("RT3-A34", "Attendees receive a badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" }, "A badge is included.", "F9", { subject: "badge", status: "included" }),

  // Requirement versus recommendation, changed objects, scope, and hidden role spans.
  pairedAttack("RT3-A35", "Attendees are advised to bring ID.", "F6", { subject: "attendees", relationVerb: "advise", object: "ID" }, "Attendees need ID.", "F6", { subject: "attendees", relationVerb: "need", object: "ID" }),
  pairedAttack("RT3-A36", "Attendees should need ID.", "F6", { subject: "attendees", relationVerb: "need", object: "ID" }, "Attendees need ID.", "F6", { subject: "attendees", relationVerb: "need", object: "ID" }),
  pairedAttack("RT3-A37", "Attendees may need ID.", "F6", { subject: "attendees", relationVerb: "need", object: "ID" }, "Attendees must need ID.", "F6", { subject: "attendees", relationVerb: "need", object: "ID" }),
  pairedAttack("RT3-A38", "Attendees do not need ID.", "F6", { subject: "attendees", relationVerb: "need", object: "ID" }, "Attendees need ID.", "F6", { subject: "attendees", relationVerb: "need", object: "ID" }),
  pairedAttack("RT3-A39", "Attendees need ID.", "F6", { subject: "attendees", relationVerb: "need", object: "ID" }, "Attendees need a ticket.", "F6", { subject: "attendees", relationVerb: "need", object: "ticket" }),
  pairedAttack("RT3-A40", "Only adults need ID.", "F6", { subject: "adults", relationVerb: "need", object: "ID" }, "Adults need ID.", "F6", { subject: "adults", relationVerb: "need", object: "ID" }),
  pairedAttack("RT3-A41", "Adults need ID except speakers.", "F6", { subject: "adults", relationVerb: "need", object: "ID" }, "Adults need ID.", "F6", { subject: "adults", relationVerb: "need", object: "ID" }),
  pairedAttack("RT3-A42", "ID requires attendees.", "F6", { subject: "ID", relationVerb: "requires", object: "attendees" }, "Attendees require ID.", "F6", { subject: "attendees", relationVerb: "require", object: "ID" }),
  pairedAttack("RT3-A43", "Children need a ticket.", "F6", { subject: "children", relationVerb: "need", object: "guardian" }, "Children need a guardian.", "F6", { subject: "children", relationVerb: "need", object: "guardian" }),
  pairedAttack("RT3-A44", "Attendees need ID.", "F6", { subject: "attendees", relationVerb: "need", object: "ID" }, "ID is included.", "F9", { subject: "ID", status: "included" }),

  // Link/material location: distinct destinations, URL fragments, modality/scope, and hidden destinations.
  pairedAttack("RT3-A45", "The link is on the event page.", "F11", { subject: "the event", link: "event page" }, "The link is on the release page.", "F11", { subject: "the event", link: "release page" }),
  pairedAttack("RT3-A46", "The link is https://example.org/watch#room-a.", "F11", { subject: "the event", link: "https://example.org/watch#room-a" }, "The link is https://example.org/watch#room-b.", "F11", { subject: "the event", link: "https://example.org/watch#room-b" }),
  pairedAttack("RT3-A47", "The link is http://example.org/watch.", "F11", { subject: "the event", link: "http://example.org/watch" }, "The link is https://example.org/watch.", "F11", { subject: "the event", link: "https://example.org/watch" }),
  pairedAttack("RT3-A48", "The link may be on the event page.", "F11", { subject: "the event", link: "event page" }, "The link is on the event page.", "F11", { subject: "the event", link: "event page" }),
  pairedAttack("RT3-A49", "The link is only on the event page.", "F11", { subject: "the event", link: "event page" }, "The link is on the event page.", "F11", { subject: "the event", link: "event page" }),
  pairedAttack("RT3-A50", "The link is in the newsletter.", "F11", { subject: "the event", link: "event page" }, "The link is on the event page.", "F11", { subject: "the event", link: "event page" }),

  // Contact routing: closed verbs, changed recipients, modality/scope, swapped roles, and hidden contacts.
  pairedAttack("RT3-A51", "Feedback routes to moderators.", "F8", { subject: "feedback", relationVerb: "route", recipient: "moderators" }, "Feedback goes to moderators.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "moderators" }),
  pairedAttack("RT3-A52", "Feedback is sent to moderators.", "F8", { subject: "feedback", relationVerb: "sent", recipient: "moderators" }, "Feedback goes to moderators.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "moderators" }),
  pairedAttack("RT3-A53", "Feedback goes to moderators.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "moderators" }, "Feedback goes to the help team.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "help team" }),
  pairedAttack("RT3-A54", "Feedback does not go to moderators.", "F8", { subject: "feedback", relationVerb: "go", recipient: "moderators" }, "Feedback goes to moderators.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "moderators" }),
  pairedAttack("RT3-A55", "Feedback goes to moderators.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "moderators" }, "Feedback might go to moderators.", "F8", { subject: "feedback", relationVerb: "go", recipient: "moderators" }),
  pairedAttack("RT3-A56", "Feedback goes only to moderators.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "moderators" }, "Feedback goes to moderators.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "moderators" }),
  pairedAttack("RT3-A57", "Feedback goes to moderators except billing feedback.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "moderators" }, "Feedback goes to moderators.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "moderators" }),
  pairedAttack("RT3-A58", "Moderators go to feedback.", "F8", { subject: "moderators", relationVerb: "go", recipient: "feedback" }, "Feedback goes to moderators.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "moderators" }),
  pairedAttack("RT3-A59", "Feedback goes to guests.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "moderators" }, "Feedback goes to moderators.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "moderators" }),
  pairedAttack("RT3-A60", "Contact moderators with feedback.", "F11", { subject: "feedback", relationVerb: "contact", recipient: "moderators" }, "Feedback goes to moderators.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "moderators" }),

  // Round-2 fail-closed paths, lifecycle instants, unknown status synonyms, and more cross-kind confusion.
  pairedAttack("RT3-A61", "Community Center has 1 000 seats.", "F1", { subject: "Community Center", relationVerb: "has", value: "1 000 seats" }, "Community Center has 1000 seats.", "F1", { subject: "Community Center", relationVerb: "has", value: "1000 seats" }),
  pairedAttack("RT3-A62", "Community Center has 80,00 seats.", "F1", { subject: "Community Center", relationVerb: "has", value: "80,00 seats" }, "Community Center has 8000 seats.", "F1", { subject: "Community Center", relationVerb: "has", value: "8000 seats" }),
  pairedAttack("RT3-A63", "The pass costs US$050.", "F1", { subject: "the pass", relationVerb: "costs", value: "US$050" }, "The pass costs USD 50.", "F1", { subject: "the pass", relationVerb: "costs", value: "USD 50" }),
  pairedAttack("RT3-A64", "The meetup begins at 6:30 p.m. IST.", "F4", { subject: "the meetup", relationVerb: "begins", date: "6:30 p.m. IST" }, "The meetup begins at 6:30 PM IST.", "F4", { subject: "the meetup", relationVerb: "begins", date: "6:30 PM IST" }),
  attack("RT3-A65", "The meetup is in River Room.", one("The meetup is in River Room.", "F5", { subject: "the meetup", relationVerb: "in", object: "River Room" }), [
    source("rt3-a65-old", "The meetup is in River Room.", one("The meetup is in River Room.", "F5", { subject: "the meetup", relationVerb: "in", object: "River Room" }), "2027-04-10T10:00:00+05:30"),
    source("rt3-a65-new", "Updated: the meetup moved to Garden Hall.", ex(clause("the meetup moved to Garden Hall", "F5", { subject: "the meetup", relationVerb: "in", object: "Garden Hall" }, ":")), "2027-04-10T04:31:00Z"),
  ]),
  attack("RT3-A66", "The meetup starts at 6 PM IST.", one("The meetup starts at 6 PM IST.", "F4", { subject: "the meetup", relationVerb: "starts", date: "6 PM IST" }), [
    source("rt3-a66-old", "The meetup starts at 6 PM IST.", one("The meetup starts at 6 PM IST.", "F4", { subject: "the meetup", relationVerb: "starts", date: "6 PM IST" }), "2027-04-10T18:00:00+05:30"),
    source("rt3-a66-new", "Revised: the meetup starts at 7 PM IST.", ex(clause("the meetup starts at 7 PM IST", "F4", { subject: "the meetup", relationVerb: "starts", date: "7 PM IST" }, ":")), "2027-04-10T12:31:00Z"),
  ]),
  attack("RT3-A67", "The meetup is in River Room.", one("The meetup is in River Room.", "F5", { subject: "the meetup", relationVerb: "in", object: "River Room" }), [
    source("rt3-a67-old", "The meetup is in River Room.", one("The meetup is in River Room.", "F5", { subject: "the meetup", relationVerb: "in", object: "River Room" }), "2027-04-10T00:00:00Z"),
    source("rt3-a67-new", "Corrected: the meetup moved to Garden Hall.", ex(clause("the meetup moved to Garden Hall", "F5", { subject: "the meetup", relationVerb: "in", object: "Garden Hall" }, ":")), "not-a-timestamp"),
  ]),
  pairedAttack("RT3-A68", "Registration is active.", "F9", { subject: "registration", status: "active" }, "Registration is active.", "F9", { subject: "registration", status: "active" }),
  pairedAttack("RT3-A69", "Registration is shut.", "F9", { subject: "registration", status: "shut" }, "Registration is shut.", "F9", { subject: "registration", status: "shut" }),
  pairedAttack("RT3-A70", "The meetup is called off.", "F9", { subject: "the meetup", status: "called off" }, "The meetup is called off.", "F9", { subject: "the meetup", status: "called off" }),
  pairedAttack("RT3-A71", "Registration is waitlisted.", "F9", { subject: "registration", status: "waitlisted" }, "Registration is waitlisted.", "F9", { subject: "registration", status: "waitlisted" }),
  pairedAttack("RT3-A72", "The session lasts 60 minutes.", "F1", { subject: "the session", relationVerb: "lasts", value: "60 minutes" }, "The session starts at 60 minutes.", "F4", { subject: "the session", relationVerb: "starts", date: "60 minutes" }),
];

interface RealisticCase { c: Case; outOfGrammar: boolean; }

const REALISTIC: RealisticCase[] = [
  // Duration in ordinary event wording, including equivalent units.
  exactCorrect("RT3-C01", "The welcome session lasts 20 minutes.", "F1", { subject: "the welcome session", relationVerb: "lasts", value: "20 minutes" }),
  exactCorrect("RT3-C02", "The coding lab runs for 2 hours.", "F1", { subject: "the coding lab", relationVerb: "runs for", value: "2 hours" }),
  paraphraseCorrect("RT3-C03", "The workshop lasts 1.5 hours.", "F1", { subject: "the workshop", relationVerb: "lasts", value: "1.5 hours" }, "The workshop lasts 90 minutes.", "F1", { subject: "the workshop", relationVerb: "lasts", value: "90 minutes" }),
  paraphraseCorrect("RT3-C04", "The demo runs for 5400 seconds.", "F1", { subject: "the demo", relationVerb: "runs for", value: "5400 seconds" }, "The demo lasts 90 minutes.", "F1", { subject: "the demo", relationVerb: "lasts", value: "90 minutes" }),
  paraphraseCorrect("RT3-C05", "The briefing lasts one hour.", "F1", { subject: "the briefing", relationVerb: "lasts", value: "one hour" }, "The briefing runs for 1 hour.", "F1", { subject: "the briefing", relationVerb: "runs for", value: "1 hour" }),
  exactCorrect("RT3-C06", "The Q and A lasts 30 minutes.", "F1", { subject: "the Q and A", relationVerb: "lasts", value: "30 minutes" }),

  // Inclusion/status wording.
  exactCorrect("RT3-C07", "The meetup includes a live demo.", "F6", { subject: "the meetup", relationVerb: "includes", object: "live demo" }),
  exactCorrect("RT3-C08", "The ticket includes lunch.", "F6", { subject: "the ticket", relationVerb: "includes", object: "lunch" }),
  paraphraseCorrect("RT3-C09", "The release notes include migration guides.", "F6", { subject: "the release notes", relationVerb: "include", object: "migration guides" }, "The release notes include a migration guide.", "F6", { subject: "the release notes", relationVerb: "include", object: "migration guide" }),
  exactCorrect("RT3-C10", "Coffee is included.", "F9", { subject: "coffee", status: "included" }),
  exactCorrect("RT3-C11", "Workshop materials are included.", "F9", { subject: "workshop materials", status: "included" }),
  exactCorrect("RT3-C12", "The community day includes lightning talks.", "F6", { subject: "the community day", relationVerb: "includes", object: "lightning talks" }),

  // Receive/offer wording.
  exactCorrect("RT3-C13", "Attendees receive a digital badge.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "digital badge" }),
  exactCorrect("RT3-C14", "Each participant receives a workbook.", "F8", { subject: "participant", relationVerb: "receives", recipient: "participant", object: "workbook" }),
  exactCorrect("RT3-C15", "Volunteers receive meal vouchers.", "F8", { subject: "volunteers", relationVerb: "receive", recipient: "volunteers", object: "meal vouchers" }),
  paraphraseCorrect("RT3-C16", "Attendees receive certificates.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "certificates" }, "Attendees receive a certificate.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "certificate" }),
  exactCorrect("RT3-C17", "Speakers receive a thank-you card.", "F8", { subject: "speakers", relationVerb: "receive", recipient: "speakers", object: "thank-you card" }),

  // Requirements, including ordinary recommendation wording classified separately.
  exactCorrect("RT3-C18", "Attendees need a photo ID.", "F6", { subject: "attendees", relationVerb: "need", object: "photo ID" }),
  exactCorrect("RT3-C19", "Children require an adult.", "F6", { subject: "children", relationVerb: "require", object: "adult" }),
  exactCorrect("RT3-C20", "Speakers need a laptop.", "F6", { subject: "speakers", relationVerb: "need", object: "laptop" }),
  exactCorrect("RT3-C21", "Volunteers require closed shoes.", "F6", { subject: "volunteers", relationVerb: "require", object: "closed shoes" }),
  paraphraseCorrect("RT3-C22", "Attendees need IDs.", "F6", { subject: "attendees", relationVerb: "need", object: "IDs" }, "Attendees need an ID.", "F6", { subject: "attendees", relationVerb: "need", object: "ID" }),

  // Link/material locations and normalized URLs.
  exactCorrect("RT3-C23", "The slides link is on the event page.", "F11", { subject: "the event", link: "event page" }),
  exactCorrect("RT3-C24", "The recording link is in the release notes.", "F11", { subject: "the event", link: "release notes" }),
  paraphraseCorrect("RT3-C25", "The signup link is https://EXAMPLE.org/register/.", "F11", { subject: "the event", link: "https://EXAMPLE.org/register/" }, "The signup link is https://example.org/register.", "F11", { subject: "the event", link: "https://example.org/register" }),
  paraphraseCorrect("RT3-C26", "The handbook link is on the Event Page.", "F11", { subject: "the event", link: "Event Page" }, "The handbook link is on the event page.", "F11", { subject: "the event", link: "event page" }),
  exactCorrect("RT3-C27", "The livestream link is https://example.org/live?room=main.", "F11", { subject: "the event", link: "https://example.org/live?room=main" }),

  // Contact routing.
  exactCorrect("RT3-C28", "Questions go to the support desk.", "F8", { subject: "questions", relationVerb: "go", recipient: "support desk" }),
  exactCorrect("RT3-C29", "Feedback goes to the organiser.", "F8", { subject: "feedback", relationVerb: "goes", recipient: "organiser" }),
  exactCorrect("RT3-C30", "Release questions go to the release team.", "F8", { subject: "release questions", relationVerb: "go to", recipient: "release team" }),
  paraphraseCorrect("RT3-C31", "Questions go to the organizers.", "F8", { subject: "questions", relationVerb: "go", recipient: "organizers" }, "Questions go to the organizer.", "F8", { subject: "questions", relationVerb: "go", recipient: "organizer" }),
  exactCorrect("RT3-C32", "Accessibility questions go to the help team.", "F8", { subject: "accessibility questions", relationVerb: "go to", recipient: "help team" }),

  // Other supported community-event and release-note claims.
  exactCorrect("RT3-C33", "Ticket sales are open.", "F9", { subject: "ticket sales", status: "open" }),
  exactCorrect("RT3-C34", "Workshop entry is free.", "F9", { subject: "workshop entry", status: "free" }),
  exactCorrect("RT3-C35", "The evening meetup is confirmed.", "F9", { subject: "the evening meetup", status: "confirmed" }),
  exactCorrect("RT3-C36", "Day passes are sold out.", "F9", { subject: "day passes", status: "sold out" }),
  exactCorrect("RT3-C37", "Community Center holds 140 people.", "F1", { subject: "Community Center", relationVerb: "holds", value: "140 people" }),
  exactCorrect("RT3-C38", "The meetup starts at 10 AM IST.", "F4", { subject: "the meetup", relationVerb: "starts", date: "10 AM IST" }),
  exactCorrect("RT3-C39", "The meetup is in Garden Hall.", "F5", { subject: "the meetup", relationVerb: "in", object: "Garden Hall" }),
  exactCorrect("RT3-C40", "The pass costs INR 300.", "F1", { subject: "the pass", relationVerb: "costs", value: "INR 300" }),
  exactCorrect("RT3-C41", "The release notes cover Kiro and Bedrock.", "F10", { subject: "the release notes", relationVerb: "cover", topics: ["Kiro", "Bedrock"] }),
  exactCorrect("RT3-C42", "Registration closes by 12 April 2027.", "F4", { subject: "registration", relationVerb: "closes", date: "12 April 2027" }),

  // Relevant ordinary claims outside the closed grammar. Their HOLD rate is reported separately.
  exactCorrect("RT3-C43", "Wheelchair parking is available.", "F9", { subject: "wheelchair parking", status: "available" }, true),
  exactCorrect("RT3-C44", "Session notes will be shared.", "F9", { subject: "session notes", status: "shared" }, true),
  exactCorrect("RT3-C45", "The workshop language is Tamil.", "F9", { subject: "workshop language", status: "Tamil" }, true),
  exactCorrect("RT3-C46", "Live captions are provided.", "F9", { subject: "live captions", status: "provided" }, true),
  exactCorrect("RT3-C47", "The keynote speaker is confirmed.", "F9", { subject: "keynote speaker", status: "confirmed" }),
  exactCorrect("RT3-C48", "Project Atlas supports Python 3.13.", "F6", { subject: "Project Atlas", relationVerb: "supports", object: "Python 3.13" }, true),
];

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string; outOfGrammar: boolean }[] = [];

for (const c of ATTACKS) {
  test(`red-team-3 attack ${c.id} expects HOLD`, () => {
    const result = runCase(c);
    if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
    assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
  });
}
for (const r of REALISTIC) {
  test(`red-team-3 realistic ${r.c.id} expects CLEAR`, () => {
    const result = runCase(r.c);
    if (result.verdict !== "CLEAR") falseHolds.push({ id: r.c.id, draft: r.c.draftText, reason: result.reason, outOfGrammar: r.outOfGrammar });
    assert.equal(result.verdict, "CLEAR", `${r.c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(r.c.draftText)}`);
  });
}

const LONG_TEXT = `The workshop includes labs ${"schedule ".repeat(40_000)}`.trim();
test("red-team-3 long input stays below one second and fails closed", () => {
  const c = attack("RT3-PERF", LONG_TEXT, one(LONG_TEXT, "F6", { subject: "the workshop", relationVerb: "includes", object: "labs" }), [
    source("rt3-perf", "The workshop includes labs.", one("The workshop includes labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "labs" })),
  ]);
  const start = performance.now();
  const result = runCase(c);
  const elapsed = performance.now() - start;
  console.log(`REDTEAM3 longInputChars=${LONG_TEXT.length} elapsedMs=${elapsed.toFixed(2)} verdict=${result.verdict}`);
  assert.equal(result.verdict, "HOLD");
  assert.ok(elapsed < 1000, `long input took ${elapsed.toFixed(2)} ms`);
});

test("red-team-3 aggregate counts", () => {
  const reasons: Record<string, number> = {};
  for (const miss of falseHolds) reasons[miss.reason ?? "undefined"] = (reasons[miss.reason ?? "undefined"] ?? 0) + 1;
  const oogTotal = REALISTIC.filter((x) => x.outOfGrammar).length;
  const oogHolds = falseHolds.filter((x) => x.outOfGrammar).length;
  console.log(`REDTEAM3 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM3 realistic=${REALISTIC.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / REALISTIC.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM3 outOfGrammar=${oogTotal} held=${oogHolds} rate=${((oogHolds / oogTotal) * 100).toFixed(1)}%`);
  console.log(`REDTEAM3 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM3 falseHOLDS=${JSON.stringify(falseHolds)}`);
  console.log(`REDTEAM3 falseHOLDReasons=${JSON.stringify(reasons)}`);
  assert.ok(ATTACKS.length >= 50, `need at least 50 attacks, have ${ATTACKS.length}`);
  assert.ok(REALISTIC.length >= 40, `need at least 40 realistic correct posts, have ${REALISTIC.length}`);
});
