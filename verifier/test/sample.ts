// Bar 2: >=30 realistic community/event/release-note posts, each labelled
// SAMPLE and expected CLEAR. These measure the false-HOLD rate. Logesh's real
// posts can replace them later. A verifier that HOLDs everything fails this set.

import { cl, ex, framing } from "./build.ts";
import type { Case } from "./build.ts";
import type { Extraction, ExtractedClause } from "../src/extractor.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_MAR";

export const SAMPLE_POLICY: Policy = {
  aliases: {
    "hall a": ["hall a"], "hall b": ["hall b"],
    "main hall": ["main hall"], auditorium: ["auditorium"],
    "lab 1": ["lab 1"], "lab 2": ["lab 2"], "room 101": ["room 101"],
    asha: ["asha"], meena: ["meena"], ravi: ["ravi"], priya: ["priya"], arjun: ["arjun"],
    kiro: ["kiro"], bedrock: ["bedrock"], python: ["python"], docker: ["docker"],
    "acme cloud": ["acme cloud"], acme: ["acme cloud"], cloudworks: ["cloudworks"],
    venue: ["venue"], room: ["room"],
  },
  orgWide: ["acme cloud", "cloudworks"],
};

let n = 0;
function post(draftText: string, draftEx: Extraction, sources: Case["sources"]): Case {
  return { id: `SAMPLE-${String(++n).padStart(2, "0")}`, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx, sources, policy: SAMPLE_POLICY };
}
function s(sourceId: string, text: string, exr: Extraction, eventId = E): Case["sources"][number] {
  return { sourceId, eventId, approvedAt: "2027-02-01", text, ex: exr };
}
// capacity fact draft+source helper
function capPost(subject: string, draftVal: string, srcVal: string, frame: ExtractedClause): Case {
  const dt = frame.text + ".";
  return post(dt, ex(frame), [s("s", `${subject} has ${srcVal}.`, ex(cl(`${subject} has ${srcVal}`, "F1", { subject, relationVerb: "has", value: srcVal })))]);
}

export const SAMPLE: Case[] = [
  // 1-6 capacity, varied surfaces -> same source
  capPost("Hall A", "Hall A has 120 seats", "120 seats", cl("Hall A has 120 seats", "F1", { subject: "Hall A", relationVerb: "has", value: "120 seats" })),
  capPost("Hall B", "Hall B, 80 seats", "80 seats", cl("Hall B, 80 seats", "F2", { subject: "Hall B", value: "80 seats" })),
  capPost("Main Hall", "Main Hall (250 seats)", "250 seats", cl("Main Hall (250 seats)", "F3", { subject: "Main Hall", value: "250 seats" })),
  capPost("Auditorium", "Auditorium has two hundred seats", "200 seats", cl("Auditorium has two hundred seats", "F1", { subject: "Auditorium", relationVerb: "has", value: "two hundred seats" })),
  capPost("Lab 1", "Lab 1 holds 30 people", "30 people", cl("Lab 1 holds 30 people", "F1", { subject: "Lab 1", relationVerb: "holds", value: "30 people" })),
  capPost("Room 101", "Room 101 seats forty people", "40 people", cl("Room 101 seats forty people", "F1", { subject: "Room 101", relationVerb: "seats", value: "forty people" })),

  // 7-9 price and tickets
  post("The ticket costs Rs 500.", ex(cl("The ticket costs Rs 500", "F1", { subject: "the ticket", relationVerb: "costs", value: "Rs 500" })),
    [s("s", "The ticket costs INR 500.", ex(cl("The ticket costs INR 500", "F1", { subject: "the ticket", relationVerb: "costs", value: "INR 500" })))]),
  post("Meena gave Asha 50 tickets.", ex(cl("Meena gave Asha 50 tickets", "F8", { subject: "Meena", relationVerb: "gave", recipient: "Asha", value: "50 tickets" })),
    [s("s", "Meena gave Asha 50 tickets.", ex(cl("Meena gave Asha 50 tickets", "F8", { subject: "Meena", relationVerb: "gave", recipient: "Asha", value: "50 tickets" })))]),
  post("The team has a dozen volunteers.", ex(cl("The team has a dozen volunteers", "F1", { subject: "the team", relationVerb: "has", value: "a dozen volunteers" })),
    [s("s", "The team has 12 volunteers.", ex(cl("The team has 12 volunteers", "F1", { subject: "the team", relationVerb: "has", value: "12 volunteers" })))]),

  // 10-13 dates / deadlines, varied formats
  post("The meetup is on 13 March 2027.", ex(cl("The meetup is on 13 March 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "13 March 2027" })),
    [s("s", "The meetup is on March 13, 2027.", ex(cl("The meetup is on March 13, 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "March 13, 2027" })))]),
  post("Registration closes on 10 March 2027.", ex(cl("Registration closes on 10 March 2027", "F4", { subject: "Registration", relationVerb: "closes", date: "10 March 2027" })),
    [s("s", "Registration closes on 10 March 2027.", ex(cl("Registration closes on 10 March 2027", "F4", { subject: "Registration", relationVerb: "closes", date: "10 March 2027" })))]),
  post("The workshop starts at 9:30.", ex(cl("The workshop starts at 9:30", "F4", { subject: "the workshop", relationVerb: "starts", date: "9:30" })),
    [s("s", "The workshop starts at 9:30.", ex(cl("The workshop starts at 9:30", "F4", { subject: "the workshop", relationVerb: "starts", date: "9:30" })))]),
  post("Doors open at 6 PM.", ex(cl("Doors open at 6 PM", "F4", { subject: "doors", relationVerb: "opens", date: "6 PM" })),
    [s("s", "Doors open at 6 PM.", ex(cl("Doors open at 6 PM", "F4", { subject: "doors", relationVerb: "opens", date: "6 PM" })))]),

  // 14-16 status / free / location
  post("Free entry.", ex(cl("Free entry", "F9", { subject: "entry", status: "free" })),
    [s("s", "Entry is free.", ex(cl("Entry is free", "F9", { subject: "entry", status: "free" })))]),
  post("Registration is open.", ex(cl("Registration is open", "F9", { subject: "Registration", status: "open" })),
    [s("s", "Registration is open.", ex(cl("Registration is open", "F9", { subject: "Registration", status: "open" })))]),
  post("Join us at Hall B.", ex(cl("Join us at Hall B", "F5", { relationVerb: "at", object: "Hall B" })),
    [s("s", "The session takes place in Hall B.", ex(cl("The session takes place in Hall B", "F5", { subject: "the session", relationVerb: "takes place in", object: "Hall B" })))]),

  // 17-18 topics / speakers
  post("The talks cover Kiro and Bedrock.", ex(cl("The talks cover Kiro and Bedrock", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] })),
    [s("s", "The talks cover Kiro and Bedrock.", ex(cl("The talks cover Kiro and Bedrock", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] })))]),
  post("Asha replaced Meena as speaker.", ex(cl("Asha replaced Meena as speaker", "F6", { subject: "Asha", relationVerb: "replaced", object: "Meena", context: ["as speaker"] })),
    [s("s", "Asha replaced Meena as speaker.", ex(cl("Asha replaced Meena as speaker", "F6", { subject: "Asha", relationVerb: "replaced", object: "Meena", context: ["as speaker"] })))]),

  // 19-20 comparator synonyms, future scheduled
  post("Hall A has at least 100 seats.", ex(cl("Hall A has at least 100 seats", "F1", { subject: "Hall A", relationVerb: "has", value: "100 seats" })),
    [s("s", "Hall A has 100+ seats.", ex(cl("Hall A has 100+ seats", "F1", { subject: "Hall A", relationVerb: "has", value: "100+ seats" })))]),
  post("Join us in Hall B on 13 March 2027.",
    ex(cl("Join us in Hall B", "F5", { relationVerb: "in", object: "Hall B" }, null, "s1"), cl("Join us on 13 March 2027", "F4", { relationVerb: "on", date: "13 March 2027" }, null, "s1")),
    [s("s1", "The session will be held in Hall B.", ex(cl("The session will be held in Hall B", "F5", { subject: "the session", relationVerb: "will be held in", object: "Hall B" }))),
     s("s2", "The session will be held on 13 March 2027.", ex(cl("The session will be held on 13 March 2027", "F4", { subject: "the session", relationVerb: "will be held on", date: "13 March 2027" })))]),

  // 21-23 multi-sentence with framing
  post("Hi everybody! Hall B has 80 seats.",
    ex(framing("Hi everybody", "s1"), cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }, null, "s2")),
    [s("s", "Hall B has 80 seats.", ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })))]),
  post("Entry is free. See you there!",
    ex(cl("Entry is free", "F9", { subject: "entry", status: "free" }, null, "s1"), framing("See you there", "s2")),
    [s("s", "Entry is free.", ex(cl("Entry is free", "F9", { subject: "entry", status: "free" })))]),
  post("Mark your calendars. The meetup is on 13 March 2027. Join us!",
    ex(framing("Mark your calendars", "s1"), cl("The meetup is on 13 March 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "13 March 2027" }, null, "s2"), framing("Join us", "s3")),
    [s("s", "The meetup is on 13 March 2027.", ex(cl("The meetup is on 13 March 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "13 March 2027" })))]),

  // 24-26 release notes
  post("The ticket costs Rs 1,000.", ex(cl("The ticket costs Rs 1,000", "F1", { subject: "the ticket", relationVerb: "costs", value: "Rs 1,000" })),
    [s("s", "The ticket costs INR 1000.", ex(cl("The ticket costs INR 1000", "F1", { subject: "the ticket", relationVerb: "costs", value: "INR 1000" })))]),
  post("Hall A has one hundred and twenty seats.", ex(cl("Hall A has one hundred and twenty seats", "F1", { subject: "Hall A", relationVerb: "has", value: "one hundred and twenty seats" })),
    [s("s", "Hall A has 120 seats.", ex(cl("Hall A has 120 seats", "F1", { subject: "Hall A", relationVerb: "has", value: "120 seats" })))]),
  post("Our sponsor is Acme Cloud.", ex(cl("Our sponsor is Acme Cloud", "F9", { subject: "sponsor", relationVerb: "is", object: "Acme Cloud" })),
    [s("s", "Our sponsor is Acme Cloud.", ex(cl("Our sponsor is Acme Cloud", "F9", { subject: "sponsor", relationVerb: "is", object: "Acme Cloud" })))]),

  // 27-29 more capacities / people
  capPost("Lab 2", "Lab 2 has 25 seats", "25 seats", cl("Lab 2 has 25 seats", "F1", { subject: "Lab 2", relationVerb: "has", value: "25 seats" })),
  post("Hall B accommodates 80 people.", ex(cl("Hall B accommodates 80 people", "F1", { subject: "Hall B", relationVerb: "accommodates", value: "80 people" })),
    [s("s", "Hall B accommodates 80 people.", ex(cl("Hall B accommodates 80 people", "F1", { subject: "Hall B", relationVerb: "accommodates", value: "80 people" })))]),
  post("The auditorium hosts 200 people.", ex(cl("The auditorium hosts 200 people", "F1", { subject: "the auditorium", relationVerb: "hosts", value: "200 people" })),
    [s("s", "The auditorium hosts 200 people.", ex(cl("The auditorium hosts 200 people", "F1", { subject: "the auditorium", relationVerb: "hosts", value: "200 people" })))]),

  // 30-32 passive, apposition date, full post
  post("Asha was replaced by Meena.", ex(cl("Asha was replaced by Meena", "F7", { subject: "Meena", relationVerb: "replaced", object: "Asha" })),
    [s("s", "Meena replaced Asha.", ex(cl("Meena replaced Asha", "F6", { subject: "Meena", relationVerb: "replaced", object: "Asha" })))]),
  post("Registration is open from 1 March 2027.", ex(cl("Registration is open from 1 March 2027", "F4", { subject: "Registration", relationVerb: "open", date: "1 March 2027" })),
    [s("s", "Registration is open from 1 March 2027.", ex(cl("Registration is open from 1 March 2027", "F4", { subject: "Registration", relationVerb: "open", date: "1 March 2027" })))]),
  post("Hall B has 80 seats. Entry is free. Join us!",
    ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }, null, "s1"),
       cl("Entry is free", "F9", { subject: "entry", status: "free" }, null, "s2"),
       framing("Join us", "s3")),
    [s("sc", "Hall B has 80 seats.", ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
     s("se", "Entry is free.", ex(cl("Entry is free", "F9", { subject: "entry", status: "free" })))]),
];
