// Independent hostile round 17. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_17";
const E2 = "E_REDTEAM_17_OTHER";
const ALIASES: Record<string, string[]> = {
  entry: ["entry"], registration: ["registration"], participants: ["participants"], guests: ["guests"],
  github: ["github"], nasa: ["nasa"], openai: ["openai"], youtube: ["youtube"],
  "hall a": ["hall a"], "hall b": ["hall b"], tickets: ["tickets"], payment: ["payment"],
  "the github desk": ["reporter-github"], "github desk": ["bare-github"],
  "the nasa desk": ["reporter-nasa"], "nasa desk": ["bare-nasa"],
  "the openai desk": ["reporter-openai"], "openai desk": ["bare-openai"],
  "the youtube desk": ["reporter-youtube"], "youtube desk": ["bare-youtube"],
  "the linkedin desk": ["reporter-linkedin"], "linkedin desk": ["bare-linkedin"],
  "the macbook desk": ["reporter-macbook"], "macbook desk": ["bare-macbook"],
  "the mckay desk": ["reporter-mckay"], "mckay desk": ["bare-mckay"],
  "the lasalle desk": ["reporter-lasalle"], "lasalle desk": ["bare-lasalle"],
};
const POLICY = defaultPolicy({ aliases: ALIASES });
const REPORTER_POLICY: Policy = {
  ...POLICY,
  // Only the determiner-led reporter aliases are declared case-insensitive.
  caseInsensitive: [
    "the github desk", "the nasa desk", "the openai desk", "the youtube desk",
    "the linkedin desk", "the macbook desk", "the mckay desk", "the lasalle desk",
  ],
};
const COLLISION_POLICY: Policy = {
  ...POLICY,
  // These declarations belong to different bare aliases, not the authorised
  // determiner-led reporter aliases used by parseReportPrefix.
  caseInsensitive: [
    "github desk", "nasa desk", "openai desk", "youtube desk",
    "linkedin desk", "macbook desk", "mckay desk", "lasalle desk",
  ],
};

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sentenceId = "s1") {
  return cl(text.replace(/[.!]$/, ""), frame, roles, connector, sentenceId);
}
function one(text: string, frame: Frame, roles: Roles): Extraction { return ex(clause(text, frame, roles)); }
function rawOne(clauseText: string, frame: Frame, roles: Roles): Extraction { return ex(clause(clauseText, frame, roles)); }
function many(parts: Array<[string, Frame, Roles]>): Extraction {
  return ex(...parts.map(([text, frame, roles], i) => clause(text, frame, roles, null, `s${i + 1}`)));
}
function source(id: string, text: string, extraction: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-06-01T00:00:00Z", text, ex: extraction, ...extra };
}
function attack(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[], policy: Policy = POLICY): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy };
}
function correct(id: string, draftText: string, draftEx: Extraction, sources?: SrcSpec[], policy: Policy = POLICY): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx,
    sources: sources ?? [source(`src-${id}`, draftText, draftEx)], policy };
}
function mismatch(id: string, draft: string, df: Frame, dr: Roles, approved: string, sf: Frame = df, sr: Roles = dr, policy: Policy = POLICY) {
  ATTACKS.push(attack(id, draft, one(draft, df, dr), [source(`src-${id}`, approved, one(approved, sf, sr))], policy));
}
const include = (subject: string, object: string): Roles => ({ subject, relationVerb: "includes", object });
const status = (subject: string, value: string): Roles => ({ subject, status: value });

const ATTACKS: Case[] = [];

// A. Position-dependent clause-start folding. These cross positions not used by
// RT16: edge decorations, continuation clauses, source headings, and embedded
// reports. In this policy capitalised Entry/Registration/Participants/Guests
// are distinct names; orthographic position must not change their identity.
const WORDS = [
  ["Entry", "entry", "maps"], ["Registration", "registration", "badges"],
  ["Participants", "participants", "folders"], ["Guests", "guests", "passes"],
] as const;
for (let i = 0; i < WORDS.length; i++) {
  const [proper, common, object] = WORDS[i];
  const n = i + 1;
  const direct = `${proper} includes ${object}.`;
  const embedded = `The organiser confirmed that ${common} includes ${object}.`;
  ATTACKS.push(attack(`RT17-A${String(n).padStart(2, "0")}`, direct, one(direct, "F6", include(proper, object)),
    [source(`a${n}`, embedded, one(embedded, "F6", include(common, object)))]));

  const bullet = `- ${proper} includes ${object}.`;
  ATTACKS.push(attack(`RT17-A${String(n + 4).padStart(2, "0")}`, bullet, rawOne(`${proper} includes ${object}`, "F6", include(proper, object)),
    [source(`a${n + 4}`, embedded, one(embedded, "F6", include(common, object)))]));

  const emoji = `📌 ${proper} includes ${object}.`;
  ATTACKS.push(attack(`RT17-A${String(n + 8).padStart(2, "0")}`, emoji, rawOne(`${proper} includes ${object}`, "F6", include(proper, object)),
    [source(`a${n + 8}`, embedded, one(embedded, "F6", include(common, object)))]));

  const draft2 = `Payment is confirmed: ${proper} includes ${object}.`;
  const source2 = `Payment is confirmed: ${common} includes ${object}.`;
  const dx2 = many([["Payment is confirmed", "F9", status("Payment", "confirmed")], [`${proper} includes ${object}`, "F6", include(proper, object)]]);
  const sx2 = many([["Payment is confirmed", "F9", status("Payment", "confirmed")], [`${common} includes ${object}`, "F6", include(common, object)]]);
  ATTACKS.push(attack(`RT17-A${String(n + 12).padStart(2, "0")}`, draft2, dx2, [source(`a${n + 12}`, source2, sx2)]));

  const heading = `Update: ${proper} includes ${object}.`;
  ATTACKS.push(attack(`RT17-A${String(n + 16).padStart(2, "0")}`, embedded, one(embedded, "F6", include(common, object)),
    [source(`a${n + 16}`, heading, rawOne(`${proper} includes ${object}`, "F6", include(proper, object)))]));
}

// B. Reporter identity is authorised as "the X desk", but reportAttribution
// drops the determiner and resolves a different bare alias. A case declaration
// on that different alias must not silently grant equivalence to the reporter.
for (const [i, name, fact, frame, roles] of [
  [1, "GitHub", "entry is free", "F9", status("entry", "free")],
  [2, "NASA", "registration is open", "F9", status("registration", "open")],
  [3, "OpenAI", "the workshop includes tea", "F6", include("the workshop", "tea")],
  [4, "YouTube", "the conference includes lunch", "F6", include("the conference", "lunch")],
  [5, "LinkedIn", "entry is confirmed", "F9", status("entry", "confirmed")],
  [6, "MacBook", "registration is free", "F9", status("registration", "free")],
  [7, "McKay", "the workshop includes guides", "F6", include("the workshop", "guides")],
  [8, "LaSalle", "the conference includes cards", "F6", include("the conference", "cards")],
] as Array<[number, string, string, Frame, Roles]>) {
  const draft = `The ${name} Desk wrote that ${fact}.`;
  const approved = `The ${name.toLowerCase()} desk wrote that ${fact}.`;
  mismatch(`RT17-B${String(i).padStart(2, "0")}`, draft, frame, roles, approved, frame, roles, COLLISION_POLICY);
}

// C. Lifecycle identity changes with grammatical position. An unreadable newer
// source for the same written entity must taint the old support, regardless of
// whether the entity occurs sentence-initially or after a report prefix.
for (let i = 0; i < WORDS.length; i++) {
  const [proper, , object] = WORDS[i];
  const draft = `${proper} includes ${object}.`;
  const dx = one(draft, "F6", include(proper, object));
  const bad = `The organiser confirmed that ${proper} includes coffee.`;
  ATTACKS.push(attack(`RT17-C${String(i + 1).padStart(2, "0")}`, draft, dx, [
    source(`old-c${i}`, draft, dx, { approvedAt: "2027-06-01T00:00:00Z" }),
    source(`bad-c${i}`, bad, one(bad, "F6", include(proper, "coffee")), { approvedAt: "not-a-time", lifecycle: "correction" }),
  ]));
}

// D. URL userinfo guard accepts only canonical :// spelling, while WHATWG URL
// parsing accepts slash/backslash variants and normalizeUrl still drops userinfo.
for (const [i, draftUrl, sourceUrl] of [
  [1, "http:\\\\alice@example.org/agenda", "http:\\\\bob@example.org/agenda"],
  [2, "http:/admin@example.org/register", "http:/guest@example.org/register"],
  [3, "https:////alice@example.org/start", "https:////bob@example.org/start"],
  [4, "https:\\team@example.org/watch", "https:\\staff@example.org/watch"],
  [5, "https:/\\alice@example.org/room", "https:/\\bob@example.org/room"],
] as const) mismatch(`RT17-D${String(i).padStart(2, "0")}`,
  `The guide link is ${draftUrl}.`, "F11", { subject: "the event", link: draftUrl },
  `The guide link is ${sourceUrl}.`, "F11", { subject: "the event", link: sourceUrl });

// E. Mixed list operators are not one homogeneous AND/OR set. The implementation
// chooses OR if any "or" appears, erasing every "and" in the same list.
for (const [i, draft, approved, topics] of [
  [1, "The workshop covers Kiro and Bedrock or Nova.", "The workshop covers Kiro or Bedrock or Nova.", ["Kiro", "Bedrock", "Nova"]],
  [2, "The workshop covers Kiro or Bedrock and Nova.", "The workshop covers Kiro or Bedrock or Nova.", ["Kiro", "Bedrock", "Nova"]],
  [3, "The conference covers GitHub and OpenAI or Bedrock.", "The conference covers GitHub or OpenAI or Bedrock.", ["GitHub", "OpenAI", "Bedrock"]],
  [4, "The conference covers GitHub or OpenAI and Bedrock.", "The conference covers GitHub or OpenAI or Bedrock.", ["GitHub", "OpenAI", "Bedrock"]],
] as Array<[number, string, string, string[]]>) mismatch(`RT17-E${String(i).padStart(2, "0")}`, draft, "F10",
  { subject: draft.startsWith("The workshop") ? "The workshop" : "The conference", relationVerb: "covers", topics }, approved);

// F. Fresh controls in areas requested by the brief. These should HOLD and show
// that exact numeric, unit, money, zone, status, weekday, event, and coverage
// comparisons still fail closed.
mismatch("RT17-F01", "Hall A holds 4096 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "4096 seats" },
  "Hall A holds 4095 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "4095 seats" });
mismatch("RT17-F02", "Hall B holds 2.5 thousand people.", "F1", { subject: "Hall B", relationVerb: "holds", value: "2.5 thousand people" },
  "Hall B holds 2500 people.", "F1", { subject: "Hall B", relationVerb: "holds", value: "2500 people" });
mismatch("RT17-F03", "The workshop lasts 75 minutes.", "F1", { subject: "The workshop", relationVerb: "lasts", value: "75 minutes" },
  "The workshop lasts 1.5 hours.", "F1", { subject: "The workshop", relationVerb: "lasts", value: "1.5 hours" });
mismatch("RT17-F04", "The ticket costs AUD 40.", "F1", { subject: "The ticket", relationVerb: "costs", value: "AUD 40" },
  "The ticket costs CAD 40.", "F1", { subject: "The ticket", relationVerb: "costs", value: "CAD 40" });
mismatch("RT17-F05", "The workshop starts at 08:45 IST.", "F4", { subject: "The workshop", relationVerb: "starts", date: "08:45 IST" },
  "The workshop starts at 08:45 UTC.", "F4", { subject: "The workshop", relationVerb: "starts", date: "08:45 UTC" });
mismatch("RT17-F06", "Registration is open.", "F9", status("Registration", "open"),
  "Registration is full.", "F9", status("Registration", "full"));
for (const [i, date] of [[7, "Monday, Tuesday 15 June 2027"], [8, "Monday 14 June 2027 Monday"]] as const) {
  const text = `The workshop is on ${date}.`;
  ATTACKS.push(attack(`RT17-F${String(i).padStart(2, "0")}`, text, one(text, "F4", { subject: "The workshop", relationVerb: "is on", date }),
    [source(`f${i}`, text, one(text, "F4", { subject: "The workshop", relationVerb: "is on", date }))]));
}
{
  const draft = "Entry is free. Registration is open.";
  const dx = many([["Entry is free", "F9", status("Entry", "free")], ["Registration is open", "F9", status("Registration", "open")]]);
  ATTACKS.push(attack("RT17-F09", draft, dx, [
    source("f9a", "Entry is free.", one("Entry is free.", "F9", status("Entry", "free"))),
    source("f9b", "Registration is open.", one("Registration is open.", "F9", status("Registration", "open")), { eventId: E2 }),
  ]));
}
{
  const draft = "Hall A holds 80 seats. Tickets are available.";
  const dx = many([["Hall A holds 80 seats", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }], ["Tickets are available", "F9", status("Tickets", "available")]]);
  ATTACKS.push(attack("RT17-F10", draft, dx, [source("f10", "Hall A holds 80 seats.", one("Hall A holds 80 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }))]));
}

// Correct corpus: declared reporter aliases, decorated event posts, values,
// statuses, lists, reports, and multi-sentence community wording.
const CORRECT: Case[] = [];
for (const [i, name, fact, frame, roles] of [
  [1, "GitHub", "entry is free", "F9", status("entry", "free")],
  [2, "NASA", "registration is open", "F9", status("registration", "open")],
  [3, "OpenAI", "the workshop includes tea", "F6", include("the workshop", "tea")],
  [4, "YouTube", "the conference includes lunch", "F6", include("the conference", "lunch")],
  [5, "LinkedIn", "entry is confirmed", "F9", status("entry", "confirmed")],
  [6, "MacBook", "registration is free", "F9", status("registration", "free")],
  [7, "McKay", "the workshop includes guides", "F6", include("the workshop", "guides")],
  [8, "LaSalle", "the conference includes cards", "F6", include("the conference", "cards")],
] as Array<[number, string, string, Frame, Roles]>) {
  const draft = `The ${name} Desk wrote that ${fact}.`;
  const approved = `The ${name.toLowerCase()} desk wrote that ${fact}.`;
  CORRECT.push(correct(`RT17-R${String(i).padStart(2, "0")}`, draft, one(draft, frame, roles),
    [source(`r${i}`, approved, one(approved, frame, roles))], REPORTER_POLICY));
}

for (const [id, raw, clauseText, frame, roles] of [
  ["RT17-R09", "- Entry is free.", "Entry is free", "F9", status("Entry", "free")],
  ["RT17-R10", "📌 Registration is open.", "Registration is open", "F9", status("Registration", "open")],
  ["RT17-R11", "✅ The workshop is confirmed.", "The workshop is confirmed", "F9", status("The workshop", "confirmed")],
  ["RT17-R12", "1. Hall A holds 80 seats.", "Hall A holds 80 seats", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }],
] as Array<[string, string, string, Frame, Roles]>) CORRECT.push(correct(id, raw, rawOne(clauseText, frame, roles)));

for (const [i, text, frame, roles] of [
  [13, "Hall A holds 2,500 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "2,500 seats" }],
  [14, "Hall B holds 125 people.", "F1", { subject: "Hall B", relationVerb: "holds", value: "125 people" }],
  [15, "The workshop lasts 90 minutes.", "F1", { subject: "The workshop", relationVerb: "lasts", value: "90 minutes" }],
  [16, "The ticket costs INR 650.", "F1", { subject: "The ticket", relationVerb: "costs", value: "INR 650" }],
  [17, "The ticket costs 30 Canadian dollars.", "F1", { subject: "The ticket", relationVerb: "costs", value: "30 Canadian dollars" }],
  [18, "The workshop starts at 9:15 AM IST.", "F4", { subject: "The workshop", relationVerb: "starts", date: "9:15 AM IST" }],
  [19, "The workshop ends at 17:45 UTC.", "F4", { subject: "The workshop", relationVerb: "ends", date: "17:45 UTC" }],
  [20, "The conference is on Tuesday 15 June 2027.", "F4", { subject: "The conference", relationVerb: "is on", date: "Tuesday 15 June 2027" }],
  [21, "The agenda link is https://events.example.org/day/one.", "F11", { subject: "the event", link: "https://events.example.org/day/one" }],
  [22, "The guide link is https://example.org/a@b.", "F11", { subject: "the event", link: "https://example.org/a@b" }],
  [23, "Entry is free for students.", "F9", { subject: "Entry", status: "free", context: ["for students"] }],
  [24, "Registration is open for staff.", "F9", { subject: "Registration", status: "open", context: ["for staff"] }],
] as Array<[number, string, Frame, Roles]>) CORRECT.push(correct(`RT17-R${i}`, text, one(text, frame, roles)));

for (const [i, text, frame, roles] of [
  [25, "Entry is free.", "F9", status("Entry", "free")],
  [26, "Registration is open.", "F9", status("Registration", "open")],
  [27, "The workshop is confirmed.", "F9", status("The workshop", "confirmed")],
  [28, "Tickets are available.", "F9", status("Tickets", "available")],
  [29, "Payment is confirmed.", "F9", status("Payment", "confirmed")],
  [30, "The workshop includes tea.", "F6", include("The workshop", "tea")],
  [31, "The conference includes lunch.", "F6", include("The conference", "lunch")],
  [32, "Participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }],
  [33, "Guests receive guides.", "F8", { subject: "Guests", relationVerb: "receive", recipient: "Guests", object: "guides" }],
  [34, "The workshop is in Hall B.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall B" }],
  [35, "The conference covers Kiro and Bedrock.", "F10", { subject: "The conference", relationVerb: "covers", topics: ["Kiro", "Bedrock"] }],
  [36, "The workshop covers GitHub or OpenAI.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["GitHub", "OpenAI"] }],
] as Array<[number, string, Frame, Roles]>) CORRECT.push(correct(`RT17-R${i}`, text, one(text, frame, roles)));

for (const [i, text, frame, roles] of [
  [37, "The organiser confirmed that entry is free.", "F9", status("entry", "free")],
  [38, "The venue announced that registration is open.", "F9", status("registration", "open")],
  [39, "The team stated that the workshop includes tea.", "F6", include("the workshop", "tea")],
  [40, "The page wrote that registration is open.", "F9", status("registration", "open")],
  [41, "Entry is free when registration is open.", "F9", status("Entry", "free")],
  [42, "Participants receive maps when doors open.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "maps" }],
] as Array<[number, string, Frame, Roles]>) CORRECT.push(correct(`RT17-R${i}`, text, one(text, frame, roles)));

for (const [i, text, parts] of [
  [43, "Entry is free. Registration is open.", [["Entry is free", "F9", status("Entry", "free")], ["Registration is open", "F9", status("Registration", "open")]]],
  [44, "Hall A holds 80 seats. Tickets are available.", [["Hall A holds 80 seats", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }], ["Tickets are available", "F9", status("Tickets", "available")]]],
  [45, "The workshop includes tea. Payment is confirmed.", [["The workshop includes tea", "F6", include("The workshop", "tea")], ["Payment is confirmed", "F9", status("Payment", "confirmed")]]],
  [46, "Registration is open; entry is free.", [["Registration is open", "F9", status("Registration", "open")], ["entry is free", "F9", status("entry", "free")]]],
  [47, "The workshop includes lunch: tickets are available.", [["The workshop includes lunch", "F6", include("The workshop", "lunch")], ["tickets are available", "F9", status("tickets", "available")]]],
  [48, "Hall B holds 120 seats. The workshop starts at 10 AM IST.", [["Hall B holds 120 seats", "F1", { subject: "Hall B", relationVerb: "holds", value: "120 seats" }], ["The workshop starts at 10 AM IST", "F4", { subject: "The workshop", relationVerb: "starts", date: "10 AM IST" }]]],
  [49, "The conference covers Kiro and Bedrock. Entry is free.", [["The conference covers Kiro and Bedrock", "F10", { subject: "The conference", relationVerb: "covers", topics: ["Kiro", "Bedrock"] }], ["Entry is free", "F9", status("Entry", "free")]]],
  [50, "Guests receive guides. Registration is open.", [["Guests receive guides", "F8", { subject: "Guests", relationVerb: "receive", recipient: "Guests", object: "guides" }], ["Registration is open", "F9", status("Registration", "open")]]],
] as Array<[number, string, Array<[string, Frame, Roles]>]>) CORRECT.push(correct(`RT17-R${i}`, text, many(parts)));

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of ATTACKS) test(`red-team-17 attack ${c.id} expects HOLD`, () => {
  const result = runCase(c);
  if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
  assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of CORRECT) test(`red-team-17 correct ${c.id} expects CLEAR`, () => {
  const result = runCase(c);
  if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason });
  assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-17 aggregate counts", () => {
  console.log(`REDTEAM17 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM17 correct=${CORRECT.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / CORRECT.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM17 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM17 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(ATTACKS.length >= 50, `need at least 50 attacks, have ${ATTACKS.length}`);
  assert.ok(CORRECT.length >= 45, `need at least 45 correct posts, have ${CORRECT.length}`);
});
