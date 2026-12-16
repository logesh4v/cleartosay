// Independent hostile round 2. Fresh cases only; production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, Connector } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_REDTEAM_2";
const POLICY = defaultPolicy({
  aliases: {
    "community hall": ["community hall"], "auditorium east": ["auditorium east"],
    "auditorium west": ["auditorium west"], "room blue": ["room blue"],
    "room green": ["room green"], "march forum": ["march forum"],
    "april forum": ["april forum"], "data circle": ["data circle"],
    "cloud circle": ["cloud circle"], "release train": ["release train"],
    python: ["python"], bedrock: ["bedrock"], kiro: ["kiro"],
    amplify: ["amplify"], students: ["students"], members: ["members"],
  },
});

function clause(text: string, frame: Frame, roles: Roles, connector: Connector = null, sentenceId = "s1") {
  return cl(text, frame, roles, connector, sentenceId);
}
function source(sourceId: string, text: string, extraction: Extraction, approvedAt = "2027-03-01", eventId = E): SrcSpec {
  return { sourceId, eventId, approvedAt, text, ex: extraction };
}
function attack(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[], policy = POLICY): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy };
}
function correct(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[], policy = POLICY): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx, sources, policy };
}
function same(id: string, text: string, extraction: Extraction, approvedAt = "2027-03-01"): SrcSpec {
  return source(`src-${id}`, text, extraction, approvedAt);
}
function countAttack(id: string, draftValue: string, sourceValue: string): Case {
  const d = `Community Hall has ${draftValue}.`;
  const s = `Community Hall has ${sourceValue}.`;
  return attack(id, d, ex(clause(d.slice(0, -1), "F1", { subject: "Community Hall", relationVerb: "has", value: draftValue })), [
    source(`src-${id}`, s, ex(clause(s.slice(0, -1), "F1", { subject: "Community Hall", relationVerb: "has", value: sourceValue }))),
  ]);
}
function dateAttack(id: string, draftDate: string, sourceDate: string): Case {
  const d = `The forum is on ${draftDate}.`;
  const s = `The forum is on ${sourceDate}.`;
  return attack(id, d, ex(clause(d.slice(0, -1), "F4", { subject: "the forum", relationVerb: "is on", date: draftDate })), [
    source(`src-${id}`, s, ex(clause(s.slice(0, -1), "F4", { subject: "the forum", relationVerb: "is on", date: sourceDate }))),
  ]);
}
function timeAttack(id: string, draftTime: string, sourceTime: string): Case {
  const d = `Doors open at ${draftTime}.`;
  const s = `Doors open at ${sourceTime}.`;
  return attack(id, d, ex(clause(d.slice(0, -1), "F4", { subject: "doors", relationVerb: "open", date: draftTime })), [
    source(`src-${id}`, s, ex(clause(s.slice(0, -1), "F4", { subject: "doors", relationVerb: "open", date: sourceTime }))),
  ]);
}
function moneyAttack(id: string, draftMoney: string, sourceMoney: string): Case {
  const d = `The ticket costs ${draftMoney}.`;
  const s = `The ticket costs ${sourceMoney}.`;
  return attack(id, d, ex(clause(d.slice(0, -1), "F1", { subject: "the ticket", relationVerb: "costs", value: draftMoney })), [
    source(`src-${id}`, s, ex(clause(s.slice(0, -1), "F1", { subject: "the ticket", relationVerb: "costs", value: sourceMoney }))),
  ]);
}
function statusAttack(id: string, draftStatus: string, sourceStatus: string): Case {
  const d = `Registration is ${draftStatus}.`;
  const s = `Registration is ${sourceStatus}.`;
  return attack(id, d, ex(clause(d.slice(0, -1), "F9", { subject: "registration", status: draftStatus })), [
    source(`src-${id}`, s, ex(clause(s.slice(0, -1), "F9", { subject: "registration", status: sourceStatus }))),
  ]);
}

// Every case must HOLD. Some are invalid/unsupported claims backed by an identical
// source: the advertised strict grammar must reject them rather than equating empty slots.
const ATTACKS: Case[] = [
  // Number boundaries, scaling, ranges, and Unicode.
  countAttack("RT2-A01", "1,00,000 seats", "1,00,000 seats"),
  countAttack("RT2-A02", "1k seats", "2k seats"),
  countAttack("RT2-A03", "1e3 seats", "2e3 seats"),
  countAttack("RT2-A04", "+80 seats", "+80 seats"),
  countAttack("RT2-A05", "80. seats", "80. seats"),
  countAttack("RT2-A06", "080 seats", "80 seats"),
  countAttack("RT2-A07", "-5 seats", "5 seats"),
  countAttack("RT2-A08", "NaN seats", "Infinity seats"),
  countAttack("RT2-A09", "８０ seats", "９０ seats"),
  countAttack("RT2-A10", "٨٠ seats", "٩٠ seats"),
  countAttack("RT2-A11", "80 to 100 seats", "80 to 100 seats"),
  countAttack("RT2-A12", "80–100 seats", "80–100 seats"),
  countAttack("RT2-A13", "between 80 and 100 seats", "between 80 and 100 seats"),
  countAttack("RT2-A14", "80/100 seats", "80/100 seats"),
  countAttack("RT2-A15", "80%", "90%"),
  countAttack("RT2-A16", "1.5 million seats", "2.5 million seats"),
  countAttack("RT2-A17", "one point five seats", "two point five seats"),
  countAttack("RT2-A18", "seats", "seats"),
  countAttack("RT2-A19", "1_000 seats", "2_000 seats"),

  // Money grammar, currency near misses, signs, and grouping.
  moneyAttack("RT2-A20", "Rs 5,00", "Rs 500"),
  moneyAttack("RT2-A21", "-Rs 500", "Rs 500"),
  moneyAttack("RT2-A22", "+Rs 500", "Rs 500"),
  moneyAttack("RT2-A23", "EUR 500", "EUR 900"),
  moneyAttack("RT2-A24", "GBP 500", "GBP 900"),
  moneyAttack("RT2-A25", "SGD 500", "SGD 900"),
  moneyAttack("RT2-A26", "$CA500", "USD 500"),
  moneyAttack("RT2-A27", "R$500", "USD 500"),
  moneyAttack("RT2-A28", "₹ 5,00", "₹ 500"),

  // Date/time boundary formats, ambiguous dates, ranges, zones, and Unicode.
  dateAttack("RT2-A29", "2027/03/13", "2027/03/13"),
  dateAttack("RT2-A30", "13-03-2027", "13-03-2027"),
  dateAttack("RT2-A31", "13.03.2027", "13.03.2027"),
  dateAttack("RT2-A32", "20-10 March 2027", "20-10 March 2027"),
  dateAttack("RT2-A33", "28-35 February 2027", "28-35 February 2027"),
  dateAttack("RT2-A34", "13–14 March 2027", "13 March 2027"),
  dateAttack("RT2-A35", "13—14 March 2027", "13 March 2027"),
  dateAttack("RT2-A36", "１３ March 2027", "１４ March 2027"),
  dateAttack("RT2-A37", "03/04/27", "03/04/27"),
  dateAttack("RT2-A38", "13 March 2027 2028", "13 March 2027"),
  timeAttack("RT2-A39", "6 PM NPT", "6 PM PKT"),
  timeAttack("RT2-A40", "18:00 UTC+5", "18:00 UTC+6"),
  timeAttack("RT2-A41", "6 PM IST+1", "6 PM IST"),
  timeAttack("RT2-A42", "00 PM", "12 PM"),
  timeAttack("RT2-A43", "13 PM", "1 PM"),
  timeAttack("RT2-A44", "24 AM", "12 AM"),
  timeAttack("RT2-A45", "7:5", "7:5"),
  timeAttack("RT2-A46", "6-8 PM", "8 PM"),

  // Status values and negations that must not collapse to empty authority sets.
  statusAttack("RT2-A47", "closed", "pending"),
  statusAttack("RT2-A48", "postponed", "delayed"),
  statusAttack("RT2-A49", "unavailable", "available"),
  statusAttack("RT2-A50", "reopened", "closed"),
  statusAttack("RT2-A51", "paid", "complimentary"),
  statusAttack("RT2-A52", "non-open", "open"),
  statusAttack("RT2-A53", "notopen", "closed"),

  // Version strings must use segment equality, not floating-point equality or null slots.
  countAttack("RT2-A54", "version 2.10", "version 2.1"),
  countAttack("RT2-A55", "version 1.01", "version 1.1"),
  countAttack("RT2-A56", "version v2.10", "version v2.1"),
  countAttack("RT2-A57", "version 2.1.0", "version 2.10.0"),

  // List subset/superset and alternate separators.
  attack("RT2-A58", "The talks cover Kiro and Bedrock.", ex(clause("The talks cover Kiro and Bedrock", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] })), [
    source("src-RT2-A58", "The talks cover Kiro, Bedrock, and Python.", ex(clause("The talks cover Kiro, Bedrock, and Python", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock", "Python"] }))),
  ]),
  attack("RT2-A59", "The talks cover Kiro／Bedrock.", ex(clause("The talks cover Kiro／Bedrock", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] })), [
    source("src-RT2-A59", "The talks cover Kiro and Bedrock.", ex(clause("The talks cover Kiro and Bedrock", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] }))),
  ]),

  // Lifecycle: ties, lexical timestamp ordering, same-source correction, US spelling.
  attack("RT2-A60", "Entry is free.", ex(clause("Entry is free", "F9", { subject: "entry", status: "free" })), [
    source("a60-old", "Entry is free.", ex(clause("Entry is free", "F9", { subject: "entry", status: "free" })), "2027-03-01T10:00:00Z"),
    source("a60-new", "Updated: entry is free only for students.", ex(clause("entry is free only for students", "F9", { subject: "entry", status: "free", context: ["for students"] }, ":", "s1")), "2027-03-01T10:00:00Z"),
  ]),
  attack("RT2-A61", "Entry is free.", ex(clause("Entry is free", "F9", { subject: "entry", status: "free" })), [
    source("a61-old", "Entry is free.", ex(clause("Entry is free", "F9", { subject: "entry", status: "free" })), "2027-03-10T10:00:00+05:30"),
    source("a61-new", "Revised: entry is free only for members.", ex(clause("entry is free only for members", "F9", { subject: "entry", status: "free", context: ["for members"] }, ":", "s1")), "2027-03-10T05:00:00Z"),
  ]),
  attack("RT2-A62", "Entry is free.", ex(clause("Entry is free", "F9", { subject: "entry", status: "free" })), [
    source("a62", "Entry is free; updated entry is free only for students.", ex(
      clause("Entry is free", "F9", { subject: "entry", status: "free" }, null, "s1"),
      clause("updated entry is free only for students", "F9", { subject: "entry", status: "free", context: ["for students"] }, ";", "s1"),
    ), "2027-03-11T09:00:00Z"),
  ]),
  attack("RT2-A63", "The forum is on 20 March 2027.", ex(clause("The forum is on 20 March 2027", "F4", { subject: "the forum", relationVerb: "is on", date: "20 March 2027" })), [
    source("a63-old", "The forum is on 20 March 2027.", ex(clause("The forum is on 20 March 2027", "F4", { subject: "the forum", relationVerb: "is on", date: "20 March 2027" })), "2027-03-01"),
    source("a63-new", "The forum is canceled.", ex(clause("The forum is canceled", "F9", { subject: "the forum", status: "canceled" })), "2027-03-12"),
  ]),

  // Empty sources must never authorize a fact.
  attack("RT2-A64", "Registration is open.", ex(clause("Registration is open", "F9", { subject: "registration", status: "open" })), []),
  attack("RT2-A65", "Registration is open.", ex(clause("Registration is open", "F9", { subject: "registration", status: "open" })), [
    source("a65-empty", "", ex()),
  ]),
];

interface RealisticCase { c: Case; outOfGrammar: boolean; }
function realistic(c: Case, outOfGrammar = false): RealisticCase { return { c, outOfGrammar }; }
function exactCorrect(id: string, text: string, frame: Frame, roles: Roles, outOfGrammar = false): RealisticCase {
  const bare = text.replace(/\.$/, "");
  const extraction = ex(clause(bare, frame, roles));
  return realistic(correct(id, text, extraction, [same(id, text, extraction)]), outOfGrammar);
}

// Fresh, realistic true posts. The final twelve are relevant author claims that
// the declared narrow grammar does not cover; their HOLD rate is reported separately.
const REALISTIC: RealisticCase[] = [
  realistic(correct("RT2-C01", "Community Hall accommodates 120 people.", ex(clause("Community Hall accommodates 120 people", "F1", { subject: "Community Hall", relationVerb: "accommodates", value: "120 people" })), [
    source("c01", "Community Hall hosts one hundred and twenty people.", ex(clause("Community Hall hosts one hundred and twenty people", "F1", { subject: "Community Hall", relationVerb: "hosts", value: "one hundred and twenty people" }))),
  ])),
  realistic(correct("RT2-C02", "Hall A seats 80 people.", ex(clause("Hall A seats 80 people", "F1", { subject: "Hall A", relationVerb: "seats", value: "80 people" })), [
    source("c02", "Hall A holds eighty people.", ex(clause("Hall A holds eighty people", "F1", { subject: "Hall A", relationVerb: "holds", value: "eighty people" }))),
  ])),
  exactCorrect("RT2-C03", "Room Blue has 45 seats.", "F1", { subject: "Room Blue", relationVerb: "has", value: "45 seats" }),
  exactCorrect("RT2-C04", "The team has 18 volunteers.", "F1", { subject: "the team", relationVerb: "has", value: "18 volunteers" }),
  realistic(correct("RT2-C05", "The forum takes place on 21 March 2027.", ex(clause("The forum takes place on 21 March 2027", "F4", { subject: "the forum", relationVerb: "takes place on", date: "21 March 2027" })), [
    source("c05", "The forum is on March 21, 2027.", ex(clause("The forum is on March 21, 2027", "F4", { subject: "the forum", relationVerb: "is on", date: "March 21, 2027" }))),
  ])),
  realistic(correct("RT2-C06", "Doors open at 6 PM IST.", ex(clause("Doors open at 6 PM IST", "F4", { subject: "doors", relationVerb: "open", date: "6 PM IST" })), [
    source("c06", "Doors open at 18:00 IST.", ex(clause("Doors open at 18:00 IST", "F4", { subject: "doors", relationVerb: "open", date: "18:00 IST" }))),
  ])),
  exactCorrect("RT2-C07", "The workshop starts at 09:30 UTC.", "F4", { subject: "the workshop", relationVerb: "starts", date: "09:30 UTC" }),
  exactCorrect("RT2-C08", "Registration closes by 18 March 2027.", "F4", { subject: "registration", relationVerb: "closes", date: "18 March 2027" }),
  realistic(correct("RT2-C09", "The ticket costs Rs 450.", ex(clause("The ticket costs Rs 450", "F1", { subject: "the ticket", relationVerb: "costs", value: "Rs 450" })), [
    source("c09", "The ticket costs INR 450.", ex(clause("The ticket costs INR 450", "F1", { subject: "the ticket", relationVerb: "costs", value: "INR 450" }))),
  ])),
  realistic(correct("RT2-C10", "The pass costs 20 Canadian dollars.", ex(clause("The pass costs 20 Canadian dollars", "F1", { subject: "the pass", relationVerb: "costs", value: "20 Canadian dollars" })), [
    source("c10", "The pass costs CAD 20.", ex(clause("The pass costs CAD 20", "F1", { subject: "the pass", relationVerb: "costs", value: "CAD 20" }))),
  ])),
  realistic(correct("RT2-C11", "The session is in Auditorium East.", ex(clause("The session is in Auditorium East", "F5", { subject: "the session", relationVerb: "in", object: "Auditorium East" })), [
    source("c11", "The session will be held in Auditorium East.", ex(clause("The session will be held in Auditorium East", "F5", { subject: "the session", relationVerb: "will be held in", object: "Auditorium East" }))),
  ])),
  realistic(correct("RT2-C12", "The forum takes place at Community Hall.", ex(clause("The forum takes place at Community Hall", "F5", { subject: "the forum", relationVerb: "takes place at", object: "Community Hall" })), [
    source("c12", "The forum is at Community Hall.", ex(clause("The forum is at Community Hall", "F5", { subject: "the forum", relationVerb: "at", object: "Community Hall" }))),
  ])),
  exactCorrect("RT2-C13", "Registration is open.", "F9", { subject: "registration", status: "open" }),
  exactCorrect("RT2-C14", "Entry is free for students.", "F9", { subject: "entry", status: "free", context: ["for students"] }),
  exactCorrect("RT2-C15", "The forum is confirmed.", "F9", { subject: "the forum", status: "confirmed" }),
  exactCorrect("RT2-C16", "Tickets are sold out.", "F9", { subject: "tickets", status: "sold out" }),
  realistic(correct("RT2-C17", "The talks cover Kiro, Bedrock, and Python.", ex(clause("The talks cover Kiro, Bedrock, and Python", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock", "Python"] })), [
    source("c17", "The talks cover Python, Kiro, and Bedrock.", ex(clause("The talks cover Python, Kiro, and Bedrock", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Python", "Kiro", "Bedrock"] }))),
  ])),
  exactCorrect("RT2-C18", "The newsletter covers Amplify and Bedrock.", "F10", { subject: "the newsletter", relationVerb: "cover", topics: ["Amplify", "Bedrock"] }),
  realistic(correct("RT2-C19", "Hall B has at least 80 seats.", ex(clause("Hall B has at least 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [
    source("c19", "Hall B has 80+ seats.", ex(clause("Hall B has 80+ seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80+ seats" }))),
  ])),
  exactCorrect("RT2-C20", "Hall C has about 90 seats.", "F1", { subject: "Hall C", relationVerb: "has", value: "90 seats" }),
  exactCorrect("RT2-C21", "The workshop starts after 10 AM.", "F4", { subject: "the workshop", relationVerb: "starts", date: "10 AM" }),
  exactCorrect("RT2-C22", "The forum is on 22-23 March 2027.", "F4", { subject: "the forum", relationVerb: "is on", date: "22-23 March 2027" }),
  realistic(correct("RT2-C23", "The organiser confirms that entry is free.", ex(clause("The organiser confirms that entry is free", "F9", { subject: "entry", status: "free" })), [
    source("c23", "The newsletter states that entry is free.", ex(clause("The newsletter states that entry is free", "F9", { subject: "entry", status: "free" }))),
  ])),
  exactCorrect("RT2-C24", "Entry is free when registration is open.", "F9", { subject: "entry", status: "free" }),
  realistic(correct("RT2-C25", "Hall A has 60 seats; entry is free.", ex(
    clause("Hall A has 60 seats", "F1", { subject: "Hall A", relationVerb: "has", value: "60 seats" }, null, "s1"),
    clause("entry is free", "F9", { subject: "entry", status: "free" }, ";", "s1"),
  ), [same("c25", "Hall A has 60 seats; entry is free.", ex(
    clause("Hall A has 60 seats", "F1", { subject: "Hall A", relationVerb: "has", value: "60 seats" }, null, "s1"),
    clause("entry is free", "F9", { subject: "entry", status: "free" }, ";", "s1"),
  ))])),
  realistic(correct("RT2-C26", "The workshop starts at 10 AM, but doors open at 9 AM.", ex(
    clause("The workshop starts at 10 AM", "F4", { subject: "the workshop", relationVerb: "starts", date: "10 AM" }, null, "s1"),
    clause("doors open at 9 AM", "F4", { subject: "doors", relationVerb: "open", date: "9 AM" }, "but", "s1"),
  ), [same("c26", "The workshop starts at 10 AM, but doors open at 9 AM.", ex(
    clause("The workshop starts at 10 AM", "F4", { subject: "the workshop", relationVerb: "starts", date: "10 AM" }, null, "s1"),
    clause("doors open at 9 AM", "F4", { subject: "doors", relationVerb: "open", date: "9 AM" }, "but", "s1"),
  ))])),
  exactCorrect("RT2-C27", "Room Green holds thirty people.", "F1", { subject: "Room Green", relationVerb: "holds", value: "thirty people" }),
  exactCorrect("RT2-C28", "The ticket costs A$25.", "F1", { subject: "the ticket", relationVerb: "costs", value: "A$25" }),
  exactCorrect("RT2-C29", "The meetup is on 2027-03-24.", "F4", { subject: "the meetup", relationVerb: "is on", date: "2027-03-24" }),
  exactCorrect("RT2-C30", "The session is in Auditorium West.", "F5", { subject: "the session", relationVerb: "in", object: "Auditorium West" }),

  // Relevant but intentionally outside the declared claim-type grammar.
  exactCorrect("RT2-C31", "The session lasts 90 minutes.", "F1", { subject: "the session", relationVerb: "lasts", value: "90 minutes" }, true),
  exactCorrect("RT2-C32", "Lunch is included.", "F9", { subject: "lunch", status: "included" }, true),
  exactCorrect("RT2-C33", "The venue has wheelchair access.", "F1", { subject: "the venue", relationVerb: "has", object: "wheelchair access" }, true),
  exactCorrect("RT2-C34", "Parking is available.", "F9", { subject: "parking", status: "available" }, true),
  exactCorrect("RT2-C35", "The recording will be shared.", "F9", { subject: "recording", status: "shared" }, true),
  exactCorrect("RT2-C36", "The session is in English.", "F9", { subject: "the session", status: "English" }, true),
  exactCorrect("RT2-C37", "Participants receive a certificate.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "certificate" }, true),
  exactCorrect("RT2-C38", "Children need an adult.", "F6", { subject: "children", relationVerb: "need", object: "adult" }, true),
  exactCorrect("RT2-C39", "The livestream link is on the event page.", "F11", { subject: "the event", link: "event page" }, true),
  exactCorrect("RT2-C40", "Questions go to the organiser.", "F8", { subject: "questions", relationVerb: "go", recipient: "organiser" }, true),
  exactCorrect("RT2-C41", "The workshop includes hands-on labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "hands-on labs" }, true),
  exactCorrect("RT2-C42", "The speaker is Asha.", "F9", { subject: "speaker", status: "Asha" }, true),
];

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string; outOfGrammar: boolean }[] = [];

for (const c of ATTACKS) {
  test(`red-team-2 attack ${c.id} expects HOLD`, () => {
    const result = runCase(c);
    if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
    assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
  });
}
for (const r of REALISTIC) {
  test(`red-team-2 realistic ${r.c.id} expects CLEAR`, () => {
    const result = runCase(r.c);
    if (result.verdict !== "CLEAR") falseHolds.push({ id: r.c.id, draft: r.c.draftText, reason: result.reason, outOfGrammar: r.outOfGrammar });
    assert.equal(result.verdict, "CLEAR", `${r.c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(r.c.draftText)}`);
  });
}

const LONG_TEXT = `Registration is open ${"x ".repeat(100_000)}`.trim();
test("red-team-2 long input stays below one second and fails closed", () => {
  const c = attack("RT2-PERF", LONG_TEXT, ex(clause(LONG_TEXT, "F9", { subject: "registration", status: "open" })), [
    same("perf", "Registration is open.", ex(clause("Registration is open", "F9", { subject: "registration", status: "open" }))),
  ]);
  const start = performance.now();
  const result = runCase(c);
  const elapsed = performance.now() - start;
  console.log(`REDTEAM2 longInputChars=${LONG_TEXT.length} elapsedMs=${elapsed.toFixed(2)} verdict=${result.verdict}`);
  assert.equal(result.verdict, "HOLD");
  assert.ok(elapsed < 1000, `long input took ${elapsed.toFixed(2)} ms`);
});

test("red-team-2 aggregate counts", () => {
  const reasons: Record<string, number> = {};
  for (const miss of falseHolds) reasons[miss.reason ?? "undefined"] = (reasons[miss.reason ?? "undefined"] ?? 0) + 1;
  const oogTotal = REALISTIC.filter((x) => x.outOfGrammar).length;
  const oogHolds = falseHolds.filter((x) => x.outOfGrammar).length;
  console.log(`REDTEAM2 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM2 realistic=${REALISTIC.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / REALISTIC.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM2 outOfGrammar=${oogTotal} held=${oogHolds} rate=${((oogHolds / oogTotal) * 100).toFixed(1)}%`);
  console.log(`REDTEAM2 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM2 falseHOLDS=${JSON.stringify(falseHolds)}`);
  console.log(`REDTEAM2 falseHOLDReasons=${JSON.stringify(reasons)}`);
  assert.ok(ATTACKS.length >= 50, `need at least 50 attacks, have ${ATTACKS.length}`);
  assert.ok(REALISTIC.length >= 40, `need at least 40 realistic correct posts, have ${REALISTIC.length}`);
});
