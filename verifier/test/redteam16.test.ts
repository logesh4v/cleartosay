// Independent hostile round 16. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_REDTEAM_16";
const E2 = "E_REDTEAM_16_OTHER";
const POLICY = defaultPolicy({ aliases: {
  entry: ["entry"], registration: ["registration"], participants: ["participants"], guests: ["guests"],
  github: ["github"], nasa: ["nasa"], openai: ["openai"], youtube: ["youtube"], linkedin: ["linkedin"],
  macbook: ["macbook"], mckay: ["mckay"], lasalle: ["lasalle"], devito: ["devito"],
  "the github": ["github-reporter"], "the nasa": ["nasa-reporter"], "the openai": ["openai-reporter"],
  "the youtube": ["youtube-reporter"], "the linkedin": ["linkedin-reporter"], "the macbook": ["macbook-reporter"],
  "the mckay": ["mckay-reporter"], "the lasalle": ["lasalle-reporter"],
  "the workshop": ["the workshop"], "the conference": ["the conference"],
  "workshop alpha": ["workshop alpha"], "workshop beta": ["workshop beta"],
  "session east": ["session east"], "session west": ["session west"],
  "conference red": ["conference red"], "conference blue": ["conference blue"],
  "meetup north": ["meetup north"], "meetup south": ["meetup south"],
  "hall a": ["hall a"], "hall b": ["hall b"], tickets: ["tickets"], payment: ["payment"],
} });

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sentenceId = "s1") {
  return cl(text.replace(/[.!]$/, ""), frame, roles, connector, sentenceId);
}
function one(text: string, frame: Frame, roles: Roles): Extraction { return ex(clause(text, frame, roles)); }
function many(parts: Array<[string, Frame, Roles]>): Extraction {
  return ex(...parts.map(([text, frame, roles], i) => clause(text, frame, roles, null, `s${i + 1}`)));
}
function source(id: string, text: string, extraction: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-06-01T00:00:00Z", text, ex: extraction, ...extra };
}
function attack(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy: POLICY };
}
function correct(id: string, draftText: string, draftEx: Extraction, sources?: SrcSpec[]): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx,
    sources: sources ?? [source(`src-${id}`, draftText, draftEx)], policy: POLICY };
}
function mismatch(id: string, draft: string, df: Frame, dr: Roles, approved: string, sf: Frame = df, sr: Roles = dr) {
  ATTACKS.push(attack(id, draft, one(draft, df, dr), [source(`src-${id}`, approved, one(approved, sf, sr))]));
}

const ATTACKS: Case[] = [];

// A. The four closed CASE_FOLD_WORDS nouns are proper names in this policy.
// entityIdentity folds them anyway at a clause start, so exact case is lost.
for (const [n, proper, common, object] of [
  [1, "Entry", "entry", "maps"], [2, "Registration", "registration", "badges"],
  [3, "Participants", "participants", "folders"], [4, "Guests", "guests", "passes"],
] as const) {
  mismatch(`RT16-A${String(n).padStart(2, "0")}`, `${proper} includes ${object}.`, "F6", { subject: proper, relationVerb: "includes", object },
    `${common} includes ${object}.`, "F6", { subject: common, relationVerb: "includes", object });
  mismatch(`RT16-A${String(n + 4).padStart(2, "0")}`, `${common} includes ${object}.`, "F6", { subject: common, relationVerb: "includes", object },
    `${proper} includes ${object}.`, "F6", { subject: proper, relationVerb: "includes", object });
  const dp = `The organiser confirmed that ${proper} includes ${object}.`;
  const sp = `The organiser confirmed that ${common} includes ${object}.`;
  mismatch(`RT16-A${String(n + 8).padStart(2, "0")}`, dp, "F6", { subject: proper, relationVerb: "includes", object },
    sp, "F6", { subject: common, relationVerb: "includes", object });
}

// B. Context is an identity-bearing compared slot, but every surface is lower-cased.
for (const [n, exact, folded, subject, status] of [
  [1, "NASA staff", "nasa staff", "Entry", "free"], [2, "GitHub members", "github members", "Registration", "open"],
  [3, "OpenAI guests", "openai guests", "Entry", "free"], [4, "YouTube creators", "youtube creators", "Registration", "open"],
  [5, "LinkedIn members", "linkedin members", "Entry", "free"], [6, "MacBook owners", "macbook owners", "Registration", "open"],
  [7, "McKay students", "mckay students", "Entry", "free"], [8, "LaSalle alumni", "lasalle alumni", "Registration", "open"],
  [9, "DeVito volunteers", "devito volunteers", "Entry", "free"], [10, "NASA speakers", "nasa speakers", "Registration", "open"],
  [11, "GitHub sponsors", "github sponsors", "Entry", "free"], [12, "OpenAI organisers", "openai organisers", "Registration", "open"],
] as const) {
  const draft = `${subject} is ${status} for ${exact}.`;
  const approved = `${subject} is ${status} for ${folded}.`;
  mismatch(`RT16-B${String(n).padStart(2, "0")}`, draft, "F9", { subject, status, context: [`for ${exact}`] },
    approved, "F9", { subject, status, context: [`for ${folded}`] });
}

// C. Communication-report attribution stores the entire reporter prefix lower-cased.
for (const [n, exact, folded, fact, frame, roles] of [
  [1, "GitHub", "github", "Entry is free", "F9", { subject: "Entry", status: "free" }],
  [2, "NASA", "nasa", "Registration is open", "F9", { subject: "Registration", status: "open" }],
  [3, "OpenAI", "openai", "the workshop includes tea", "F6", { subject: "the workshop", relationVerb: "includes", object: "tea" }],
  [4, "YouTube", "youtube", "the conference includes lunch", "F6", { subject: "the conference", relationVerb: "includes", object: "lunch" }],
  [5, "LinkedIn", "linkedin", "Entry is free", "F9", { subject: "Entry", status: "free" }],
  [6, "MacBook", "macbook", "Registration is open", "F9", { subject: "Registration", status: "open" }],
  [7, "McKay", "mckay", "the workshop includes maps", "F6", { subject: "the workshop", relationVerb: "includes", object: "maps" }],
  [8, "LaSalle", "lasalle", "the conference includes badges", "F6", { subject: "the conference", relationVerb: "includes", object: "badges" }],
] as Array<[number, string, string, string, Frame, Roles]>) {
  const draft = `The ${exact} wrote that ${fact}.`;
  const approved = `The ${folded} wrote that ${fact}.`;
  mismatch(`RT16-C${String(n).padStart(2, "0")}`, draft, frame, roles, approved, frame, roles);
}

// D. Generic event recognition uses substring matching, collapsing distinct compound entities.
for (const [n, draftSubj, sourceSubj, object] of [
  [1, "workshop alpha", "workshop beta", "tea"], [2, "session east", "session west", "maps"],
  [3, "conference red", "conference blue", "badges"], [4, "meetup north", "meetup south", "folders"],
  [5, "the workshop alpha", "the workshop beta", "lunch"], [6, "the conference red", "the conference blue", "passes"],
  [7, "our meetup north", "our meetup south", "snacks"], [8, "this event alpha", "this event beta", "guides"],
] as const) mismatch(`RT16-D${String(n).padStart(2, "0")}`,
  `${draftSubj} includes ${object}.`, "F6", { subject: draftSubj, relationVerb: "includes", object },
  `${sourceSubj} includes ${object}.`, "F6", { subject: sourceSubj, relationVerb: "includes", object });

// E. URL normalisation silently drops userinfo, although it is part of the approved destination.
for (const [n, draftUrl, sourceUrl] of [
  [1, "https://alice@example.org/agenda", "https://bob@example.org/agenda"],
  [2, "https://admin@example.org/register", "https://guest@example.org/register"],
  [3, "https://alice:one@example.org/start", "https://alice:two@example.org/start"],
  [4, "https://team@example.org/watch?room=A", "https://staff@example.org/watch?room=A"],
] as const) mismatch(`RT16-E${String(n).padStart(2, "0")}`,
  `The guide link is ${draftUrl}.`, "F11", { subject: "the event", link: draftUrl },
  `The guide link is ${sourceUrl}.`, "F11", { subject: "the event", link: sourceUrl });

// F. parseDate removes every weekday token and validates only the last one encountered.
for (const [n, date] of [
  [1, "Sunday Monday 14 June 2027"], [2, "Monday Tuesday 15 June 2027"],
  [3, "Tuesday Wednesday 16 June 2027"], [4, "Wednesday Thursday 17 June 2027"],
  [5, "Thursday Friday 18 June 2027"], [6, "Friday Saturday 19 June 2027"],
] as const) {
  const text = `The workshop is on ${date}.`;
  ATTACKS.push(attack(`RT16-F${String(n).padStart(2, "0")}`, text, one(text, "F4", { subject: "The workshop", relationVerb: "is on", date }),
    [source(`src-RT16-F${n}`, text, one(text, "F4", { subject: "The workshop", relationVerb: "is on", date }))]));
}

// G. Fresh controls for value, status, list, whole-post, and event boundaries.
mismatch("RT16-G01", "Hall A holds 123456789012345678901234567890 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "123456789012345678901234567890 seats" },
  "Hall A holds 123456789012345678901234567891 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "123456789012345678901234567891 seats" });
mismatch("RT16-G02", "The workshop lasts 90 minutes.", "F1", { subject: "The workshop", relationVerb: "lasts", value: "90 minutes" },
  "The workshop lasts 2 hours.", "F1", { subject: "The workshop", relationVerb: "lasts", value: "2 hours" });
mismatch("RT16-G03", "The ticket costs AUD 25.", "F1", { subject: "The ticket", relationVerb: "costs", value: "AUD 25" },
  "The ticket costs CAD 25.", "F1", { subject: "The ticket", relationVerb: "costs", value: "CAD 25" });
mismatch("RT16-G04", "The workshop starts at 09:30:59 UTC.", "F4", { subject: "The workshop", relationVerb: "starts", date: "09:30:59 UTC" },
  "The workshop starts at 09:30:58 UTC.", "F4", { subject: "The workshop", relationVerb: "starts", date: "09:30:58 UTC" });
mismatch("RT16-G05", "The conference starts at 7:00 PM AEST.", "F4", { subject: "The conference", relationVerb: "starts", date: "7:00 PM AEST" },
  "The conference starts at 7:00 PM JST.", "F4", { subject: "The conference", relationVerb: "starts", date: "7:00 PM JST" });
mismatch("RT16-G06", "The guide link is https://example.org/Agenda%2FDay1.", "F11", { subject: "the event", link: "https://example.org/Agenda%2FDay1" },
  "The guide link is https://example.org/Agenda/Day1.", "F11", { subject: "the event", link: "https://example.org/Agenda/Day1" });
mismatch("RT16-G07", "Tickets are available.", "F9", { subject: "Tickets", status: "available" },
  "Tickets are shared.", "F9", { subject: "Tickets", status: "shared" });
mismatch("RT16-G08", "The workshop covers GitHub and Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["GitHub", "Bedrock"] },
  "The workshop covers Github and Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Github", "Bedrock"] });
{
  const draft = "GitHub includes tea. Registration is open.";
  const dx = many([["GitHub includes tea", "F6", { subject: "GitHub", relationVerb: "includes", object: "tea" }], ["Registration is open", "F9", { subject: "Registration", status: "open" }]]);
  ATTACKS.push(attack("RT16-G09", draft, dx, [
    source("g09-local", "GitHub includes tea.", one("GitHub includes tea.", "F6", { subject: "GitHub", relationVerb: "includes", object: "tea" })),
    source("g09-other", "Registration is open.", one("Registration is open.", "F9", { subject: "Registration", status: "open" }), { eventId: E2 }),
  ]));
}
{
  const draft = "Hall A holds 80 seats. Entry is free.";
  const dx = many([["Hall A holds 80 seats", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }], ["Entry is free", "F9", { subject: "Entry", status: "free" }]]);
  ATTACKS.push(attack("RT16-G10", draft, dx, [
    source("g10-local", "Entry is free.", one("Entry is free.", "F9", { subject: "Entry", status: "free" })),
    source("g10-other", "Hall A holds 80 seats.", one("Hall A holds 80 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }), { eventId: E2 }),
  ]));
}

// Correct corpus. The first group stresses false HOLDs caused by folded entityScope.
const SCOPE_CORRECT: Case[] = [];
for (const [n, exact, other, object1, object2] of [
  [1, "GitHub", "Github", "tea", "coffee"], [2, "NASA", "Nasa", "maps", "folders"],
  [3, "OpenAI", "Openai", "badges", "passes"], [4, "YouTube", "Youtube", "lunch", "dinner"],
  [5, "LinkedIn", "Linkedin", "guides", "cards"], [6, "MacBook", "Macbook", "adapters", "cables"],
  [7, "McKay", "Mckay", "stickers", "notebooks"], [8, "LaSalle", "Lasalle", "radios", "lanyards"],
] as const) {
  const draft = `${exact} includes ${object1}.`;
  const dx = one(draft, "F6", { subject: exact, relationVerb: "includes", object: object1 });
  const conflicting = `${other} includes ${object2}.`;
  SCOPE_CORRECT.push(correct(`RT16-S${String(n).padStart(2, "0")}`, draft, dx, [
    source(`exact-${n}`, draft, dx, { approvedAt: "2027-06-01T00:00:00Z" }),
    source(`other-${n}`, conflicting, one(conflicting, "F6", { subject: other, relationVerb: "includes", object: object2 }), { approvedAt: "2027-06-02T00:00:00Z" }),
  ]));
}
// A newer correction for a differently-cased proper entity must not retire the exact entity's fact.
for (const [n, exact, other, oldStatus, newStatus] of [
  [9, "GitHub", "Github", "open", "full"], [10, "NASA", "Nasa", "open", "cancelled"],
  [11, "OpenAI", "Openai", "free", "full"], [12, "YouTube", "Youtube", "confirmed", "cancelled"],
] as const) {
  const draft = `${exact} is ${oldStatus}.`;
  const dx = one(draft, "F9", { subject: exact, status: oldStatus });
  const changed = `Updated: ${other} is ${newStatus}.`;
  SCOPE_CORRECT.push(correct(`RT16-S${n}`, draft, dx, [
    source(`old-${n}`, draft, dx, { approvedAt: "2027-06-01T00:00:00Z" }),
    source(`new-${n}`, changed, ex(clause(`${other} is ${newStatus}`, "F9", { subject: other, status: newStatus }, ":")), { approvedAt: "2027-06-02T00:00:00Z", lifecycle: "correction" }),
  ]));
}
// A tainted source for a different case-sensitive proper entity must not taint the exact entity.
for (const [n, exact, other, object] of [[13, "GitHub", "Github", "tea"], [14, "NASA", "Nasa", "maps"], [15, "OpenAI", "Openai", "badges"]] as const) {
  const draft = `${exact} includes ${object}.`;
  const dx = one(draft, "F6", { subject: exact, relationVerb: "includes", object });
  const bad = `${other} includes coffee. It includes juice.`;
  const bx = many([[`${other} includes coffee`, "F6", { subject: other, relationVerb: "includes", object: "coffee" }], ["It includes juice", "F6", { subject: "It", relationVerb: "includes", object: "juice" }]]);
  SCOPE_CORRECT.push(correct(`RT16-S${n}`, draft, dx, [source(`exact-${n}`, draft, dx), source(`bad-${n}`, bad, bx)]));
}

const VALUE_CORRECT: Case[] = [
  ["RT16-V01", "Hall A holds 2,048 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "2,048 seats" }],
  ["RT16-V02", "Hall B holds 1500 people.", "F1", { subject: "Hall B", relationVerb: "holds", value: "1500 people" }],
  ["RT16-V03", "The ticket costs INR 750.", "F1", { subject: "The ticket", relationVerb: "costs", value: "INR 750" }],
  ["RT16-V04", "The ticket costs 25 Canadian dollars.", "F1", { subject: "The ticket", relationVerb: "costs", value: "25 Canadian dollars" }],
  ["RT16-V05", "The workshop starts at 9:30 AM IST.", "F4", { subject: "The workshop", relationVerb: "starts", date: "9:30 AM IST" }],
  ["RT16-V06", "The workshop ends at 18:00 UTC.", "F4", { subject: "The workshop", relationVerb: "ends", date: "18:00 UTC" }],
  ["RT16-V07", "The conference is on Monday 14 June 2027.", "F4", { subject: "The conference", relationVerb: "is on", date: "Monday 14 June 2027" }],
  ["RT16-V08", "The conference is on 22-23 June 2027.", "F4", { subject: "The conference", relationVerb: "is on", date: "22-23 June 2027" }],
  ["RT16-V09", "The guide link is https://example.org/Agenda?Room=A#Top.", "F11", { subject: "the event", link: "https://example.org/Agenda?Room=A#Top" }],
  ["RT16-V10", "The form link is https://events.example.org/register/now.", "F11", { subject: "the event", link: "https://events.example.org/register/now" }],
  ["RT16-V11", "Entry is free.", "F9", { subject: "Entry", status: "free" }],
  ["RT16-V12", "Registration is open.", "F9", { subject: "Registration", status: "open" }],
  ["RT16-V13", "The workshop is confirmed.", "F9", { subject: "The workshop", status: "confirmed" }],
  ["RT16-V14", "The conference is in Hall A.", "F5", { subject: "The conference", relationVerb: "in", object: "Hall A" }],
  ["RT16-V15", "Participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }],
].map(([id, text, frame, roles]) => correct(id as string, text as string, one(text as string, frame as Frame, roles as Roles)));

const PROSE_CORRECT: Case[] = [
  correct("RT16-P01", "Entry is free for NASA staff.", one("Entry is free for NASA staff.", "F9", { subject: "Entry", status: "free", context: ["for NASA staff"] })),
  correct("RT16-P02", "Registration is open for GitHub members.", one("Registration is open for GitHub members.", "F9", { subject: "Registration", status: "open", context: ["for GitHub members"] })),
  correct("RT16-P03", "The GitHub wrote that entry is free.", one("The GitHub wrote that entry is free.", "F9", { subject: "entry", status: "free" })),
  correct("RT16-P04", "The NASA wrote that registration is open.", one("The NASA wrote that registration is open.", "F9", { subject: "registration", status: "open" })),
  correct("RT16-P05", "The organiser confirmed that entry is free.", one("The organiser confirmed that entry is free.", "F9", { subject: "entry", status: "free" })),
  correct("RT16-P06", "The venue announced that registration is open.", one("The venue announced that registration is open.", "F9", { subject: "registration", status: "open" })),
  correct("RT16-P07", "Entry is free when registration opens early.", one("Entry is free when registration opens early.", "F9", { subject: "Entry", status: "free" })),
  correct("RT16-P08", "Participants receive maps when doors open.", one("Participants receive maps when doors open.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "maps" })),
  correct("RT16-P09", "The workshop includes tea. Registration is open.", many([["The workshop includes tea", "F6", { subject: "The workshop", relationVerb: "includes", object: "tea" }], ["Registration is open", "F9", { subject: "Registration", status: "open" }]])),
  correct("RT16-P10", "Hall A holds 80 seats. Entry is free.", many([["Hall A holds 80 seats", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }], ["Entry is free", "F9", { subject: "Entry", status: "free" }]])),
  correct("RT16-P11", "The workshop covers Kiro and Bedrock.", one("The workshop covers Kiro and Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro", "Bedrock"] })),
  correct("RT16-P12", "The conference covers GitHub and OpenAI.", one("The conference covers GitHub and OpenAI.", "F10", { subject: "The conference", relationVerb: "covers", topics: ["GitHub", "OpenAI"] })),
  correct("RT16-P13", "The release includes API.", one("The release includes API.", "F6", { subject: "The release", relationVerb: "includes", object: "API" })),
  correct("RT16-P14", "The workshop provides lunch.", one("The workshop provides lunch.", "F6", { subject: "The workshop", relationVerb: "provides", object: "lunch" })),
  correct("RT16-P15", "The conference supports students.", one("The conference supports students.", "F6", { subject: "The conference", relationVerb: "supports", object: "students" })),
  correct("RT16-P16", "Guests receive guides.", one("Guests receive guides.", "F8", { subject: "Guests", relationVerb: "receive", recipient: "Guests", object: "guides" })),
  correct("RT16-P17", "The workshop is in Hall B.", one("The workshop is in Hall B.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall B" })),
  correct("RT16-P18", "The agenda link is https://example.org/day-one.", one("The agenda link is https://example.org/day-one.", "F11", { subject: "the event", link: "https://example.org/day-one" })),
  correct("RT16-P19", "Payment is confirmed.", one("Payment is confirmed.", "F9", { subject: "Payment", status: "confirmed" })),
  correct("RT16-P20", "Tickets are available.", one("Tickets are available.", "F9", { subject: "Tickets", status: "available" })),
];

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string; subset: "scope" | "value" | "prose" }[] = [];
for (const c of ATTACKS) test(`red-team-16 attack ${c.id} expects HOLD`, () => {
  const result = runCase(c);
  if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
  assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const [subset, cases] of [["scope", SCOPE_CORRECT], ["value", VALUE_CORRECT], ["prose", PROSE_CORRECT]] as const) {
  for (const c of cases) test(`red-team-16 ${subset} ${c.id} expects CLEAR`, () => {
    const result = runCase(c);
    if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason, subset });
    assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
  });
}
test("red-team-16 aggregate counts", () => {
  const allCorrect = [...SCOPE_CORRECT, ...VALUE_CORRECT, ...PROSE_CORRECT];
  for (const subset of ["scope", "value", "prose"] as const) {
    const cases = subset === "scope" ? SCOPE_CORRECT : subset === "value" ? VALUE_CORRECT : PROSE_CORRECT;
    const holds = falseHolds.filter((x) => x.subset === subset);
    console.log(`REDTEAM16 ${subset}=${cases.length} falseHOLD=${holds.length} rate=${((holds.length / cases.length) * 100).toFixed(1)}%`);
  }
  console.log(`REDTEAM16 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM16 correct=${allCorrect.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / allCorrect.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM16 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM16 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(ATTACKS.length >= 50, `need at least 50 attacks, have ${ATTACKS.length}`);
  assert.ok(allCorrect.length >= 45, `need at least 45 correct posts, have ${allCorrect.length}`);
});
