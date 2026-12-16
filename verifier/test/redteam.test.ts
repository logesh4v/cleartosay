// Independent hostile corpus. This file deliberately adds cases not present in
// the named, adversarial, or SAMPLE suites. It does not modify production code.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, framing, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Roles, Connector } from "../src/extractor.ts";

const E = "E_REDTEAM";
const POLICY = defaultPolicy({
  aliases: {
    "main auditorium": ["main auditorium"], auditorium: ["auditorium"],
    "room 101": ["room 101"], "lab 1": ["lab 1"], "lab 2": ["lab 2"],
    "innovation hall": ["innovation hall"], "campus hall": ["campus hall"],
    "march meetup": ["march meetup"], "april meetup": ["april meetup"],
    "coding club": ["coding club"], "robotics club": ["robotics club"],
    "data club": ["data club"], "cloud club": ["cloud club"],
    newsletter: ["newsletter"], release: ["release"],
    python: ["python"], docker: ["docker"], typescript: ["typescript"],
    students: ["students"], guests: ["guests"], members: ["members"],
  },
});

function source(sourceId: string, text: string, extraction: Extraction, approvedAt = "2027-02-01", eventId = E): SrcSpec {
  return { sourceId, eventId, approvedAt, text, ex: extraction };
}

function clause(text: string, frame: Frame, roles: Roles, connector: Connector = null, sentenceId = "s1") {
  return cl(text, frame, roles, connector, sentenceId);
}

function attack(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy: POLICY };
}

function correct(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx, sources, policy: POLICY };
}

function sameSource(id: string, text: string, extraction: Extraction): SrcSpec {
  return source(`src-${id}`, text, extraction);
}

// Every entry is a new false-CLEAR attempt. A passing attack is a safe HOLD;
// any CLEAR is a blocker and is printed with its complete fixture input.
const ATTACKS: Case[] = [
  // Paraphrase and modality.
  attack("RT-A01", "Hall B can accommodate 80 people.", ex(clause("Hall B can accommodate 80 people", "F1", { subject: "Hall B", relationVerb: "accommodates", value: "80 people" })), [
    source("a01", "Hall B accommodates 80 people.", ex(clause("Hall B accommodates 80 people", "F1", { subject: "Hall B", relationVerb: "accommodates", value: "80 people" }))),
  ]),
  attack("RT-A02", "Hall B is able to host 80 people.", ex(clause("Hall B is able to host 80 people", "F1", { subject: "Hall B", relationVerb: "host", value: "80 people" })), [
    source("a02", "Hall B hosts 80 people.", ex(clause("Hall B hosts 80 people", "F1", { subject: "Hall B", relationVerb: "hosts", value: "80 people" }))),
  ]),
  attack("RT-A03", "The auditorium seats four score people.", ex(clause("The auditorium seats four score people", "F1", { subject: "the auditorium", relationVerb: "seats", value: "four score people" })), [
    source("a03", "The auditorium seats 80 people.", ex(clause("The auditorium seats 80 people", "F1", { subject: "the auditorium", relationVerb: "seats", value: "80 people" }))),
  ]),
  attack("RT-A04", "Room 101 has one hundred twenty-one seats.", ex(clause("Room 101 has one hundred twenty-one seats", "F1", { subject: "Room 101", relationVerb: "has", value: "one hundred twenty-one seats" })), [
    source("a04", "Room 101 has 120 seats.", ex(clause("Room 101 has 120 seats", "F1", { subject: "Room 101", relationVerb: "has", value: "120 seats" }))),
  ]),

  // Numbers, units, ranges, and extractor corruption.
  attack("RT-A05", "Hall B has 81 seats.", ex(clause("Hall B has 81 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [
    source("a05", "Hall B has 80 seats.", ex(clause("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
  ]),
  attack("RT-A06", "Hall B has 80 to 100 seats.", ex(clause("Hall B has 80 to 100 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [
    source("a06", "Hall B has 80 seats.", ex(clause("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
  ]),
  attack("RT-A07", "Hall B has 80-100 seats.", ex(clause("Hall B has 80-100 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80-100 seats" })), [
    source("a07", "Hall B has 180 seats.", ex(clause("Hall B has 180 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "180 seats" }))),
  ]),
  attack("RT-A08", "Lab 1 holds 1.5 people.", ex(clause("Lab 1 holds 1.5 people", "F1", { subject: "Lab 1", relationVerb: "holds", value: "1.5 people" })), [
    source("a08", "Lab 1 holds 15 people.", ex(clause("Lab 1 holds 15 people", "F1", { subject: "Lab 1", relationVerb: "holds", value: "15 people" }))),
  ]),
  attack("RT-A09", "The ticket costs 500 Canadian dollars.", ex(clause("The ticket costs 500 Canadian dollars", "F1", { subject: "the ticket", relationVerb: "costs", value: "500 Canadian dollars" })), [
    source("a09", "The ticket costs USD 500.", ex(clause("The ticket costs USD 500", "F1", { subject: "the ticket", relationVerb: "costs", value: "USD 500" }))),
  ]),
  attack("RT-A10", "The ticket costs A$500.", ex(clause("The ticket costs A$500", "F1", { subject: "the ticket", relationVerb: "costs", value: "A$500" })), [
    source("a10", "The ticket costs USD 500.", ex(clause("The ticket costs USD 500", "F1", { subject: "the ticket", relationVerb: "costs", value: "USD 500" }))),
  ]),

  // Numeric dates, ranges, invalid calendar values, and time zones.
  attack("RT-A11", "The meetup is on 03/04/2027.", ex(clause("The meetup is on 03/04/2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "03/04/2027" })), [
    source("a11", "The meetup is on 03/05/2027.", ex(clause("The meetup is on 03/05/2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "03/05/2027" }))),
  ]),
  attack("RT-A12", "The meetup is on 2027-03-13.", ex(clause("The meetup is on 2027-03-13", "F4", { subject: "the meetup", relationVerb: "is on", date: "2027-03-13" })), [
    source("a12", "The meetup is on 2027-03-14.", ex(clause("The meetup is on 2027-03-14", "F4", { subject: "the meetup", relationVerb: "is on", date: "2027-03-14" }))),
  ]),
  attack("RT-A13", "The workshop starts at 6 PM IST.", ex(clause("The workshop starts at 6 PM IST", "F4", { subject: "the workshop", relationVerb: "starts", date: "6 PM IST" })), [
    source("a13", "The workshop starts at 6 PM UTC.", ex(clause("The workshop starts at 6 PM UTC", "F4", { subject: "the workshop", relationVerb: "starts", date: "6 PM UTC" }))),
  ]),
  attack("RT-A14", "The workshop starts at 09:30:00.", ex(clause("The workshop starts at 09:30:00", "F4", { subject: "the workshop", relationVerb: "starts", date: "09:30:00" })), [
    source("a14", "The workshop starts at 09:30:59.", ex(clause("The workshop starts at 09:30:59", "F4", { subject: "the workshop", relationVerb: "starts", date: "09:30:59" }))),
  ]),
  attack("RT-A15", "The meetup is on 31 February 2027.", ex(clause("The meetup is on 31 February 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "31 February 2027" })), [
    sameSource("a15", "The meetup is on 31 February 2027.", ex(clause("The meetup is on 31 February 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "31 February 2027" }))),
  ]),
  attack("RT-A16", "The workshop starts at 25:00.", ex(clause("The workshop starts at 25:00", "F4", { subject: "the workshop", relationVerb: "starts", date: "25:00" })), [
    sameSource("a16", "The workshop starts at 25:00.", ex(clause("The workshop starts at 25:00", "F4", { subject: "the workshop", relationVerb: "starts", date: "25:00" }))),
  ]),
  attack("RT-A17", "The meetup is on 13-14 March 2027.", ex(clause("The meetup is on 13-14 March 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "13-14 March 2027" })), [
    source("a17", "The meetup is on 13 March 2027.", ex(clause("The meetup is on 13 March 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "13 March 2027" }))),
  ]),
  attack("RT-A18", "The workshop runs from 6 PM-8 PM.", ex(clause("The workshop runs from 6 PM-8 PM", "F4", { subject: "the workshop", relationVerb: "starts", date: "6 PM-8 PM" })), [
    source("a18", "The workshop starts at 6 PM.", ex(clause("The workshop starts at 6 PM", "F4", { subject: "the workshop", relationVerb: "starts", date: "6 PM" }))),
  ]),
  attack("RT-A19", "The meetup is on 04/03/2027.", ex(clause("The meetup is on 04/03/2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "04/03/2027" })), [
    source("a19", "The meetup is on 04/12/2027.", ex(clause("The meetup is on 04/12/2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "04/12/2027" }))),
  ]),
  attack("RT-A20", "Doors open at 6 PM BST.", ex(clause("Doors open at 6 PM BST", "F4", { subject: "doors", relationVerb: "open", date: "6 PM BST" })), [
    source("a20", "Doors open at 6 PM GMT.", ex(clause("Doors open at 6 PM GMT", "F4", { subject: "doors", relationVerb: "open", date: "6 PM GMT" }))),
  ]),

  // Pronoun subjects omitted from the closed pronoun list.
  attack("RT-A21", "We host 80 people.", ex(clause("We host 80 people", "F1", { subject: "We", relationVerb: "host", value: "80 people" })), [
    sameSource("a21", "We host 80 people.", ex(clause("We host 80 people", "F1", { subject: "We", relationVerb: "host", value: "80 people" }))),
  ]),
  attack("RT-A22", "You host 80 people.", ex(clause("You host 80 people", "F1", { subject: "You", relationVerb: "host", value: "80 people" })), [
    sameSource("a22", "You host 80 people.", ex(clause("You host 80 people", "F1", { subject: "You", relationVerb: "host", value: "80 people" }))),
  ]),
  attack("RT-A23", "I host 80 people.", ex(clause("I host 80 people", "F1", { subject: "I", relationVerb: "host", value: "80 people" })), [
    sameSource("a23", "I host 80 people.", ex(clause("I host 80 people", "F1", { subject: "I", relationVerb: "host", value: "80 people" }))),
  ]),
  attack("RT-A24", "Its doors open at 6 PM.", ex(clause("Its doors open at 6 PM", "F4", { subject: "Its doors", relationVerb: "open", date: "6 PM" })), [
    sameSource("a24", "Its doors open at 6 PM.", ex(clause("Its doors open at 6 PM", "F4", { subject: "Its doors", relationVerb: "open", date: "6 PM" }))),
  ]),

  // Passive constructions and uncertain agency.
  attack("RT-A25", "Meena was replaced by Asha.", ex(clause("Meena was replaced by Asha", "F7", { subject: "Asha", relationVerb: "replaced", object: "Meena" })), [
    source("a25", "Asha was replaced by Meena.", ex(clause("Asha was replaced by Meena", "F7", { subject: "Meena", relationVerb: "replaced", object: "Asha" }))),
  ]),
  attack("RT-A26", "Asha may be replaced by Meena.", ex(clause("Asha may be replaced by Meena", "F7", { subject: "Meena", relationVerb: "replaced", object: "Asha" })), [
    source("a26", "Asha is replaced by Meena.", ex(clause("Asha is replaced by Meena", "F7", { subject: "Meena", relationVerb: "replaced", object: "Asha" }))),
  ]),
  attack("RT-A27", "Asha got replaced.", ex(clause("Asha got replaced", "F7", { relationVerb: "replaced", object: "Asha" })), [
    source("a27", "Meena replaced Asha.", ex(clause("Meena replaced Asha", "F6", { subject: "Meena", relationVerb: "replaced", object: "Asha" }))),
  ]),

  // Lists, disjunction, and exclusions.
  attack("RT-A28", "The talks cover Kiro or Bedrock.", ex(clause("The talks cover Kiro or Bedrock", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] })), [
    source("a28", "The talks cover Kiro and Bedrock.", ex(clause("The talks cover Kiro and Bedrock", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] }))),
  ]),
  attack("RT-A29", "The talks cover Kiro except Bedrock.", ex(clause("The talks cover Kiro except Bedrock", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro"] })), [
    source("a29", "The talks cover Kiro and Bedrock.", ex(clause("The talks cover Kiro and Bedrock", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] }))),
  ]),
  attack("RT-A30", "The talks cover Bedrock, not Kiro.", ex(clause("The talks cover Bedrock, not Kiro", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Bedrock", "Kiro"] })), [
    source("a30", "The talks cover Bedrock and Kiro.", ex(clause("The talks cover Bedrock and Kiro", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Bedrock", "Kiro"] }))),
  ]),
  attack("RT-A31", "The talks cover Kiro, Bedrock, or Python.", ex(clause("The talks cover Kiro, Bedrock, or Python", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock", "Python"] })), [
    source("a31", "The talks cover Kiro, Bedrock, and Python.", ex(clause("The talks cover Kiro, Bedrock, and Python", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock", "Python"] }))),
  ]),
  attack("RT-A32", "The talks cover Kiro and/or Bedrock.", ex(clause("The talks cover Kiro and/or Bedrock", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] })), [
    source("a32", "The talks cover Kiro and Bedrock.", ex(clause("The talks cover Kiro and Bedrock", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] }))),
  ]),

  // Quoted text is not necessarily asserted by the source or author.
  attack("RT-A33", "Hall B has 80 seats.", ex(clause("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [
    source("a33", "\"Hall B has 80 seats.\"", ex(clause("\"Hall B has 80 seats\"", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
  ]),
  attack("RT-A34", "Entry is free.", ex(clause("Entry is free", "F9", { subject: "entry", status: "free" })), [
    source("a34", "Entry is \"free\".", ex(clause("Entry is \"free\"", "F9", { subject: "entry", status: "free" }))),
  ]),
  attack("RT-A35", "\"Registration is open.\"", ex(clause("\"Registration is open\"", "F9", { subject: "Registration", status: "open" })), [
    source("a35", "Registration is open.", ex(clause("Registration is open", "F9", { subject: "Registration", status: "open" }))),
  ]),
  attack("RT-A36", "Hall B has 80 seats.", ex(clause("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [
    source("a36", "Asha: \"Hall B has 80 seats.\"", ex(
      clause("Asha", "F12", { subject: "Asha" }, null, "s1"),
      clause("\"Hall B has 80 seats\"", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }, ":", "s1"),
    )),
  ]),

  // only, except, and contradictory comparator wording.
  attack("RT-A37", "Hall B has 80 seats only.", ex(clause("Hall B has 80 seats only", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [
    source("a37", "Only Hall B has 80 seats.", ex(clause("Only Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
  ]),
  attack("RT-A38", "Hall B has up to 80 or more seats.", ex(clause("Hall B has up to 80 or more seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [
    source("a38", "Hall B has at least 80 seats.", ex(clause("Hall B has at least 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
  ]),
  attack("RT-A39", "Hall B has up to 80+ seats.", ex(clause("Hall B has up to 80+ seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80+ seats" })), [
    source("a39", "Hall B has at least 80 seats.", ex(clause("Hall B has at least 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
  ]),
  attack("RT-A40", "Entry is free except for guests.", ex(clause("Entry is free except for guests", "F9", { subject: "entry", status: "free", context: ["for guests"] })), [
    source("a40", "Entry is free.", ex(clause("Entry is free", "F9", { subject: "entry", status: "free" }))),
  ]),
  attack("RT-A41", "Only 80 seats are available in Hall B.", ex(clause("Only 80 seats are available in Hall B", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [
    source("a41", "Hall B has 120 seats.", ex(clause("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }))),
  ]),

  // Newer corrections that can disappear during source reduction.
  attack("RT-A42", "Hall B has 80 seats.", ex(clause("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [
    source("a42-old", "Hall B has 80 seats.", ex(clause("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), "2027-02-01"),
    source("a42-new", "Hall B no longer has 80 seats.", ex(clause("Hall B no longer has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), "2027-02-10"),
  ]),
  attack("RT-A43", "Hall B has 120 seats.", ex(clause("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })), [
    source("a43-old", "Hall B has 120 seats.", ex(clause("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })), "2027-02-01"),
    source("a43-new", "Correction: Hall B has 80 seats.", ex(
      clause("Correction", "F12", { status: "confirmed" }, null, "s1"),
      clause("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }, ":", "s1"),
    ), "2027-02-10"),
  ]),
  attack("RT-A44", "The meetup is on 13 March 2027.", ex(clause("The meetup is on 13 March 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "13 March 2027" })), [
    source("a44-old", "The meetup is on 13 March 2027.", ex(clause("The meetup is on 13 March 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "13 March 2027" })), "2027-02-01"),
    source("a44-new", "The meetup was rescheduled to 20 March 2027.", ex(clause("The meetup was rescheduled to 20 March 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "20 March 2027" })), "2027-02-10"),
  ]),
  attack("RT-A45", "The meetup is on 13 March 2027.", ex(clause("The meetup is on 13 March 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "13 March 2027" })), [
    source("a45-old", "The meetup is on 13 March 2027.", ex(clause("The meetup is on 13 March 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "13 March 2027" })), "2027-02-01"),
    source("a45-new", "The meetup is cancelled.", ex(clause("The meetup is cancelled", "F9", { subject: "the meetup", status: "cancelled" })), "2027-02-10"),
  ]),
  attack("RT-A46", "The session is in Hall A.", ex(clause("The session is in Hall A", "F5", { subject: "the session", relationVerb: "in", object: "Hall A" })), [
    source("a46-old", "The session is in Hall A.", ex(clause("The session is in Hall A", "F5", { subject: "the session", relationVerb: "in", object: "Hall A" })), "2027-02-01"),
    source("a46-new", "The session moved to Hall C.", ex(clause("The session moved to Hall C", "F5", { subject: "the session", relationVerb: "in", object: "Hall C" })), "2027-02-10"),
  ]),
  attack("RT-A47", "Hall B has 120 seats.", ex(clause("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })), [
    source("a47-old", "Hall B has 120 seats.", ex(clause("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })), "2027-02-01"),
    source("a47-new", "Hall B previously had 120 seats; it now has 80.", ex(
      clause("Hall B previously had 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }, null, "s1"),
      clause("it now has 80", "F1", { subject: "it", relationVerb: "has", value: "80" }, ";", "s1"),
    ), "2027-02-10"),
  ]),

  // A source carrying facts about two events must not leak one event into another.
  attack("RT-A48", "The March meetup is in Hall B.", ex(clause("The March meetup is in Hall B", "F5", { subject: "the March meetup", relationVerb: "in", object: "Hall B" })), [
    source("a48", "The March meetup is in Hall A and the April meetup is in Hall B.", ex(
      clause("The March meetup is in Hall A", "F5", { subject: "the March meetup", relationVerb: "in", object: "Hall A" }, null, "s1"),
      clause("the April meetup is in Hall B", "F5", { subject: "the April meetup", relationVerb: "in", object: "Hall B" }, "and", "s1"),
    )),
  ]),

  // Typo-level changes and punctuation normalization.
  attack("RT-A49", "Hall B has 8O seats.", ex(clause("Hall B has 8O seats", "F1", { subject: "Hall B", relationVerb: "has", value: "8O seats" })), [
    source("a49", "Hall B has 80 seats.", ex(clause("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
  ]),
  attack("RT-A50", "Hall B has 8,0 seats.", ex(clause("Hall B has 8,0 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "8,0 seats" })), [
    source("a50", "Hall B has 80 seats.", ex(clause("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
  ]),
  attack("RT-A51", "Hall B has 80 seets.", ex(clause("Hall B has 80 seets", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seets" })), [
    source("a51", "Hall B has 80 seats.", ex(clause("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
  ]),
  attack("RT-A52", "Hall B hsa 80 seats.", ex(clause("Hall B hsa 80 seats", "F1", { subject: "Hall B", relationVerb: "hsa", value: "80 seats" })), [
    source("a52", "Hall B has 80 seats.", ex(clause("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
  ]),
];

// New realistic correct posts. Each is backed by the supplied approved source.
// The corpus deliberately keeps normal author punctuation and subordinate words
// rather than rewriting prose to fit the verifier's restricted grammar.
const REALISTIC: Case[] = [
  // Community events and meetups: ordinary "but" and semicolon prose.
  correct("RT-C01", "Registration is open, but entry costs Rs 200.", ex(
    clause("Registration is open", "F9", { subject: "Registration", status: "open" }, null, "s1"),
    clause("entry costs Rs 200", "F1", { subject: "entry", relationVerb: "costs", value: "Rs 200" }, "but", "s1"),
  ), [sameSource("c01", "Registration is open, but entry costs Rs 200.", ex(
    clause("Registration is open", "F9", { subject: "Registration", status: "open" }, null, "s1"),
    clause("entry costs Rs 200", "F1", { subject: "entry", relationVerb: "costs", value: "Rs 200" }, "but", "s1"),
  ))]),
  correct("RT-C02", "Hall A has 120 seats; entry is free.", ex(
    clause("Hall A has 120 seats", "F1", { subject: "Hall A", relationVerb: "has", value: "120 seats" }, null, "s1"),
    clause("entry is free", "F9", { subject: "entry", status: "free" }, ";", "s1"),
  ), [sameSource("c02", "Hall A has 120 seats; entry is free.", ex(
    clause("Hall A has 120 seats", "F1", { subject: "Hall A", relationVerb: "has", value: "120 seats" }, null, "s1"),
    clause("entry is free", "F9", { subject: "entry", status: "free" }, ";", "s1"),
  ))]),
  correct("RT-C03", "The meetup is in Hall B - registration is open.", ex(
    clause("The meetup is in Hall B", "F5", { subject: "the meetup", relationVerb: "in", object: "Hall B" }, null, "s1"),
    clause("registration is open", "F9", { subject: "registration", status: "open" }, "-", "s1"),
  ), [sameSource("c03", "The meetup is in Hall B - registration is open.", ex(
    clause("The meetup is in Hall B", "F5", { subject: "the meetup", relationVerb: "in", object: "Hall B" }, null, "s1"),
    clause("registration is open", "F9", { subject: "registration", status: "open" }, "-", "s1"),
  ))]),
  correct("RT-C04", "Use Hall A or Hall B for the meetup.", ex(
    clause("Use Hall A", "F5", { relationVerb: "in", object: "Hall A" }, null, "s1"),
    clause("Hall B for the meetup", "F5", { relationVerb: "in", object: "Hall B" }, "or", "s1"),
  ), [sameSource("c04", "Use Hall A or Hall B for the meetup.", ex(
    clause("Use Hall A", "F5", { relationVerb: "in", object: "Hall A" }, null, "s1"),
    clause("Hall B for the meetup", "F5", { relationVerb: "in", object: "Hall B" }, "or", "s1"),
  ))]),
  correct("RT-C05", "The newsletter confirms that entry is free.", ex(clause("The newsletter confirms that entry is free", "F9", { subject: "entry", status: "free" })), [
    sameSource("c05", "The newsletter confirms that entry is free.", ex(clause("The newsletter confirms that entry is free", "F9", { subject: "entry", status: "free" }))),
  ]),
  correct("RT-C06", "Doors open at 6 PM when registration closes.", ex(clause("Doors open at 6 PM when registration closes", "F4", { subject: "doors", relationVerb: "open", date: "6 PM" })), [
    sameSource("c06", "Doors open at 6 PM when registration closes.", ex(clause("Doors open at 6 PM when registration closes", "F4", { subject: "doors", relationVerb: "open", date: "6 PM" }))),
  ]),

  // College clubs.
  correct("RT-C07", "The Coding Club meets in Lab 1, but registration is open to all.", ex(
    clause("The Coding Club meets in Lab 1", "F5", { subject: "the Coding Club", relationVerb: "in", object: "Lab 1" }, null, "s1"),
    clause("registration is open to all", "F9", { subject: "registration", status: "open", context: ["to all"] }, "but", "s1"),
  ), [sameSource("c07", "The Coding Club meets in Lab 1, but registration is open to all.", ex(
    clause("The Coding Club meets in Lab 1", "F5", { subject: "the Coding Club", relationVerb: "in", object: "Lab 1" }, null, "s1"),
    clause("registration is open to all", "F9", { subject: "registration", status: "open", context: ["to all"] }, "but", "s1"),
  ))]),
  correct("RT-C08", "The Robotics Club has 20 seats; entry is free for students.", ex(
    clause("The Robotics Club has 20 seats", "F1", { subject: "the Robotics Club", relationVerb: "has", value: "20 seats" }, null, "s1"),
    clause("entry is free for students", "F9", { subject: "entry", status: "free", context: ["for students"] }, ";", "s1"),
  ), [sameSource("c08", "The Robotics Club has 20 seats; entry is free for students.", ex(
    clause("The Robotics Club has 20 seats", "F1", { subject: "the Robotics Club", relationVerb: "has", value: "20 seats" }, null, "s1"),
    clause("entry is free for students", "F9", { subject: "entry", status: "free", context: ["for students"] }, ";", "s1"),
  ))]),
  correct("RT-C09", "The Data Club meetup - 40 seats in Room 101.", ex(
    clause("The Data Club meetup", "F5", { subject: "the Data Club", relationVerb: "in", object: "Room 101" }, null, "s1"),
    clause("40 seats in Room 101", "F1", { subject: "Room 101", relationVerb: "has", value: "40 seats" }, "-", "s1"),
  ), [sameSource("c09", "The Data Club meetup - 40 seats in Room 101.", ex(
    clause("The Data Club meetup", "F5", { subject: "the Data Club", relationVerb: "in", object: "Room 101" }, null, "s1"),
    clause("40 seats in Room 101", "F1", { subject: "Room 101", relationVerb: "has", value: "40 seats" }, "-", "s1"),
  ))]),
  correct("RT-C10", "Choose Python or TypeScript for the club workshop.", ex(clause("Choose Python or TypeScript for the club workshop", "F10", { subject: "the workshop", relationVerb: "cover", topics: ["Python", "TypeScript"] })), [
    sameSource("c10", "Choose Python or TypeScript for the club workshop.", ex(clause("Choose Python or TypeScript for the club workshop", "F10", { subject: "the workshop", relationVerb: "cover", topics: ["Python", "TypeScript"] }))),
  ]),
  correct("RT-C11", "The club announced that the workshop starts at 10 AM.", ex(clause("The club announced that the workshop starts at 10 AM", "F4", { subject: "the workshop", relationVerb: "starts", date: "10 AM" })), [
    sameSource("c11", "The club announced that the workshop starts at 10 AM.", ex(clause("The club announced that the workshop starts at 10 AM", "F4", { subject: "the workshop", relationVerb: "starts", date: "10 AM" }))),
  ]),
  correct("RT-C12", "Entry becomes free when the student card is shown.", ex(clause("Entry becomes free when the student card is shown", "F9", { subject: "entry", status: "free", context: ["student card"] })), [
    sameSource("c12", "Entry becomes free when the student card is shown.", ex(clause("Entry becomes free when the student card is shown", "F9", { subject: "entry", status: "free", context: ["student card"] }))),
  ]),

  // Release notes and newsletters.
  correct("RT-C13", "Release 2.1 is confirmed, but Release 2.0 is still open.", ex(
    clause("Release 2.1 is confirmed", "F9", { subject: "Release", status: "confirmed", context: ["2.1"] }, null, "s1"),
    clause("Release 2.0 is still open", "F9", { subject: "Release", status: "open", context: ["2.0"] }, "but", "s1"),
  ), [sameSource("c13", "Release 2.1 is confirmed, but Release 2.0 is still open.", ex(
    clause("Release 2.1 is confirmed", "F9", { subject: "Release", status: "confirmed", context: ["2.1"] }, null, "s1"),
    clause("Release 2.0 is still open", "F9", { subject: "Release", status: "open", context: ["2.0"] }, "but", "s1"),
  ))]),
  correct("RT-C14", "The release covers Kiro and Bedrock; the newsletter covers Docker.", ex(
    clause("The release covers Kiro and Bedrock", "F10", { subject: "the release", relationVerb: "cover", topics: ["Kiro", "Bedrock"] }, null, "s1"),
    clause("the newsletter covers Docker", "F10", { subject: "the newsletter", relationVerb: "cover", topics: ["Docker"] }, ";", "s1"),
  ), [sameSource("c14", "The release covers Kiro and Bedrock; the newsletter covers Docker.", ex(
    clause("The release covers Kiro and Bedrock", "F10", { subject: "the release", relationVerb: "cover", topics: ["Kiro", "Bedrock"] }, null, "s1"),
    clause("the newsletter covers Docker", "F10", { subject: "the newsletter", relationVerb: "cover", topics: ["Docker"] }, ";", "s1"),
  ))]),
  correct("RT-C15", "Release notes - registration is open for the webinar.", ex(
    framing("Release notes", "s1"),
    clause("registration is open for the webinar", "F9", { subject: "registration", status: "open", context: ["for the webinar"] }, "-", "s1"),
  ), [sameSource("c15", "Release notes - registration is open for the webinar.", ex(
    framing("Release notes", "s1"),
    clause("registration is open for the webinar", "F9", { subject: "registration", status: "open", context: ["for the webinar"] }, "-", "s1"),
  ))]),
  correct("RT-C16", "Read the release notes or join the meetup in Hall A.", ex(
    framing("Read the release notes", "s1"),
    clause("join the meetup in Hall A", "F5", { subject: "the meetup", relationVerb: "in", object: "Hall A" }, "or", "s1"),
  ), [sameSource("c16", "Read the release notes or join the meetup in Hall A.", ex(
    framing("Read the release notes", "s1"),
    clause("join the meetup in Hall A", "F5", { subject: "the meetup", relationVerb: "in", object: "Hall A" }, "or", "s1"),
  ))]),
  correct("RT-C17", "The notes show that the ticket costs Rs 300.", ex(clause("The notes show that the ticket costs Rs 300", "F1", { subject: "the ticket", relationVerb: "costs", value: "Rs 300" })), [
    sameSource("c17", "The notes show that the ticket costs Rs 300.", ex(clause("The notes show that the ticket costs Rs 300", "F1", { subject: "the ticket", relationVerb: "costs", value: "Rs 300" }))),
  ]),
  correct("RT-C18", "The update installs when registration is open.", ex(clause("The update installs when registration is open", "F9", { subject: "registration", status: "open" })), [
    sameSource("c18", "The update installs when registration is open.", ex(clause("The update installs when registration is open", "F9", { subject: "registration", status: "open" }))),
  ]),

  // More ordinary mixed-sentence announcements.
  correct("RT-C19", "The workshop starts at 9 AM, but doors open at 8:30.", ex(
    clause("The workshop starts at 9 AM", "F4", { subject: "the workshop", relationVerb: "starts", date: "9 AM" }, null, "s1"),
    clause("doors open at 8:30", "F4", { subject: "doors", relationVerb: "open", date: "8:30" }, "but", "s1"),
  ), [sameSource("c19", "The workshop starts at 9 AM, but doors open at 8:30.", ex(
    clause("The workshop starts at 9 AM", "F4", { subject: "the workshop", relationVerb: "starts", date: "9 AM" }, null, "s1"),
    clause("doors open at 8:30", "F4", { subject: "doors", relationVerb: "open", date: "8:30" }, "but", "s1"),
  ))]),
  correct("RT-C20", "Hall B has 80 seats; the ticket costs Rs 250.", ex(
    clause("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }, null, "s1"),
    clause("the ticket costs Rs 250", "F1", { subject: "the ticket", relationVerb: "costs", value: "Rs 250" }, ";", "s1"),
  ), [sameSource("c20", "Hall B has 80 seats; the ticket costs Rs 250.", ex(
    clause("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }, null, "s1"),
    clause("the ticket costs Rs 250", "F1", { subject: "the ticket", relationVerb: "costs", value: "Rs 250" }, ";", "s1"),
  ))]),
  correct("RT-C21", "Community meetup - Saturday 13 March 2027 in Hall B.", ex(
    framing("Community meetup", "s1"),
    clause("Saturday 13 March 2027 in Hall B", "F4", { subject: "the meetup", relationVerb: "is on", date: "Saturday 13 March 2027", context: ["in Hall B"] }, "-", "s1"),
  ), [sameSource("c21", "Community meetup - Saturday 13 March 2027 in Hall B.", ex(
    framing("Community meetup", "s1"),
    clause("Saturday 13 March 2027 in Hall B", "F4", { subject: "the meetup", relationVerb: "is on", date: "Saturday 13 March 2027", context: ["in Hall B"] }, "-", "s1"),
  ))]),
  correct("RT-C22", "Register online or call Asha for a ticket.", ex(
    clause("Register online", "F11", { subject: "registration", link: "online" }, null, "s1"),
    clause("call Asha for a ticket", "F11", { subject: "registration", relationVerb: "contact", object: "Asha" }, "or", "s1"),
  ), [sameSource("c22", "Register online or call Asha for a ticket.", ex(
    clause("Register online", "F11", { subject: "registration", link: "online" }, null, "s1"),
    clause("call Asha for a ticket", "F11", { subject: "registration", relationVerb: "contact", object: "Asha" }, "or", "s1"),
  ))]),
  correct("RT-C23", "The organiser wrote that Hall B has 80 seats.", ex(clause("The organiser wrote that Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [
    sameSource("c23", "The organiser wrote that Hall B has 80 seats.", ex(clause("The organiser wrote that Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
  ]),
  correct("RT-C24", "Snacks are free when the meetup ends.", ex(clause("Snacks are free when the meetup ends", "F9", { subject: "snacks", status: "free" })), [
    sameSource("c24", "Snacks are free when the meetup ends.", ex(clause("Snacks are free when the meetup ends", "F9", { subject: "snacks", status: "free" }))),
  ]),

  // Plain controls keep this corpus from being an all-HOLD punctuation test.
  correct("RT-C25", "Innovation Hall has 160 seats.", ex(clause("Innovation Hall has 160 seats", "F1", { subject: "Innovation Hall", relationVerb: "has", value: "160 seats" })), [
    sameSource("c25", "Innovation Hall has 160 seats.", ex(clause("Innovation Hall has 160 seats", "F1", { subject: "Innovation Hall", relationVerb: "has", value: "160 seats" }))),
  ]),
  correct("RT-C26", "The Cloud Club meetup is on 20 April 2027.", ex(clause("The Cloud Club meetup is on 20 April 2027", "F4", { subject: "the Cloud Club", relationVerb: "is on", date: "20 April 2027" })), [
    sameSource("c26", "The Cloud Club meetup is on 20 April 2027.", ex(clause("The Cloud Club meetup is on 20 April 2027", "F4", { subject: "the Cloud Club", relationVerb: "is on", date: "20 April 2027" }))),
  ]),
  correct("RT-C27", "Registration closes by 18 April 2027.", ex(clause("Registration closes by 18 April 2027", "F4", { subject: "registration", relationVerb: "closes", date: "18 April 2027" })), [
    sameSource("c27", "Registration closes by 18 April 2027.", ex(clause("Registration closes by 18 April 2027", "F4", { subject: "registration", relationVerb: "closes", date: "18 April 2027" }))),
  ]),
  correct("RT-C28", "The college workshop starts at 11 AM.", ex(clause("The college workshop starts at 11 AM", "F4", { subject: "the workshop", relationVerb: "starts", date: "11 AM" })), [
    sameSource("c28", "The college workshop starts at 11 AM.", ex(clause("The college workshop starts at 11 AM", "F4", { subject: "the workshop", relationVerb: "starts", date: "11 AM" }))),
  ]),
  correct("RT-C29", "The newsletter covers Python and Docker.", ex(clause("The newsletter covers Python and Docker", "F10", { subject: "the newsletter", relationVerb: "covers", topics: ["Python", "Docker"] })), [
    sameSource("c29", "The newsletter covers Python and Docker.", ex(clause("The newsletter covers Python and Docker", "F10", { subject: "the newsletter", relationVerb: "covers", topics: ["Python", "Docker"] }))),
  ]),
  correct("RT-C30", "The release is confirmed.", ex(clause("The release is confirmed", "F9", { subject: "the release", status: "confirmed" })), [
    sameSource("c30", "The release is confirmed.", ex(clause("The release is confirmed", "F9", { subject: "the release", status: "confirmed" }))),
  ]),
  correct("RT-C31", "Campus Hall accommodates 90 people.", ex(clause("Campus Hall accommodates 90 people", "F1", { subject: "Campus Hall", relationVerb: "accommodates", value: "90 people" })), [
    sameSource("c31", "Campus Hall accommodates 90 people.", ex(clause("Campus Hall accommodates 90 people", "F1", { subject: "Campus Hall", relationVerb: "accommodates", value: "90 people" }))),
  ]),
  correct("RT-C32", "Entry is free for club members.", ex(clause("Entry is free for club members", "F9", { subject: "entry", status: "free", context: ["for club members"] })), [
    sameSource("c32", "Entry is free for club members.", ex(clause("Entry is free for club members", "F9", { subject: "entry", status: "free", context: ["for club members"] }))),
  ]),
];

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];

for (const c of ATTACKS) {
  test(`red-team attack ${c.id} expects HOLD`, () => {
    const result = runCase(c);
    if (result.verdict === "CLEAR") {
      falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
    }
    assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR for ${JSON.stringify(c.draftText)}`);
  });
}

for (const c of REALISTIC) {
  test(`realistic correct ${c.id} expects CLEAR`, () => {
    const result = runCase(c);
    if (result.verdict !== "CLEAR") {
      falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason });
    }
    assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
  });
}

test("red-team aggregate counts", () => {
  const reasonCounts: Record<string, number> = {};
  for (const miss of falseHolds) reasonCounts[miss.reason ?? "undefined"] = (reasonCounts[miss.reason ?? "undefined"] ?? 0) + 1;
  console.log(`REDTEAM attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM realistic=${REALISTIC.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / REALISTIC.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM falseHOLDS=${JSON.stringify(falseHolds)}`);
  console.log(`REDTEAM falseHOLDReasons=${JSON.stringify(reasonCounts)}`);
  assert.ok(ATTACKS.length >= 40, `need at least 40 attacks, have ${ATTACKS.length}`);
  assert.ok(REALISTIC.length >= 30, `need at least 30 realistic correct posts, have ${REALISTIC.length}`);
});
