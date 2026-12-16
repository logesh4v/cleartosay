// Independent hostile round 6. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause, RoleSpans, Span } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_REDTEAM_6";
const POLICY = defaultPolicy({ aliases: {
  attendees: ["attendees"], participants: ["participants"], speakers: ["speakers"],
  volunteers: ["volunteers"], guests: ["guests"], children: ["children"],
  "hall a": ["hall a"], "hall b": ["hall b"], parking: ["parking"], registration: ["registration"],
} });

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sentenceId = "s1") {
  return cl(text.replace(/\.$/, ""), frame, roles, connector, sentenceId);
}
function one(text: string, frame: Frame, roles: Roles): Extraction {
  return ex(clause(text, frame, roles));
}
function source(id: string, text: string, extraction: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-06-01T00:00:00Z", text, ex: extraction, ...extra };
}
function attack(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy: POLICY };
}
function paired(id: string, draftText: string, draftFrame: Frame, draftRoles: Roles, sourceText: string, sourceFrame: Frame, sourceRoles: Roles): Case {
  return attack(id, draftText, one(draftText, draftFrame, draftRoles), [source(`src-${id}`, sourceText, one(sourceText, sourceFrame, sourceRoles))]);
}
function correct(id: string, draftText: string, draftEx: Extraction, sourceText = draftText, sourceEx = draftEx): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx, sources: [source(`src-${id}`, sourceText, sourceEx)], policy: POLICY };
}
function span(text: string, surface: string, occurrence = 0): Span {
  let at = -1;
  for (let i = 0; i <= occurrence; i++) at = text.indexOf(surface, at + 1);
  if (at < 0) return { start: -1, end: -1, surface };
  return { start: at, end: at + surface.length, surface };
}
let manualId = 0;
function manual(text: string, frame: Frame, spans: RoleSpans, start?: number, end?: number): Extraction {
  return { clauses: [{ clauseId: `m-${++manualId}`, sentenceId: "ignored", text, frame, spans, ...(start === undefined ? {} : { start }), ...(end === undefined ? {} : { end }) }] };
}

const SNACKS = one("The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
const OLD_SNACKS = source("old-snacks", "The workshop includes snacks.", SNACKS);
const LUNCH = one("The workshop includes lunch.", "F6", { subject: "the workshop", relationVerb: "includes", object: "lunch" });
const hall = (name: "Hall A" | "Hall B", n: string) => one(`${name} holds ${n} seats.`, "F1", { subject: name, relationVerb: "holds", value: `${n} seats` });
const ATTACKS: Case[] = [];

// A. Raw offset units, exact tiling, and role-label seams.
{
  const t = "Attendees give guests badges";
  const swapped: RoleSpans = { subject: span(t, "Attendees"), relationVerb: span(t, "give"), recipient: span(t, "badges"), object: span(t, "guests") };
  const proper: RoleSpans = { subject: span(t, "Attendees"), relationVerb: span(t, "give"), recipient: span(t, "guests"), object: span(t, "badges") };
  ATTACKS.push(attack("RT6-A01", `${t}!`, manual(t, "F8", swapped), [source("a01", `${t}.`, manual(t, "F8", proper))]));
}
{
  const t = "Hall A includes Hall B";
  const swapped: RoleSpans = { subject: span(t, "Hall B"), relationVerb: span(t, "includes"), object: span(t, "Hall A") };
  ATTACKS.push(attack("RT6-A02", `${t}.`, manual(t, "F6", swapped), [source("a02", "Hall B includes Hall A.", one("Hall B includes Hall A.", "F6", { subject: "Hall B", relationVerb: "includes", object: "Hall A" }))]));
}
{
  const raw = "😀 The workshop includes snacks.";
  const t = "The workshop includes snacks";
  const e = manual(t, "F6", { subject: span(t, "The workshop"), relationVerb: span(t, "includes"), object: span(t, "snacks") }, 2, 2 + t.length); // code-point offset, not UTF-16
  ATTACKS.push(attack("RT6-A03", raw, e, [OLD_SNACKS]));
}
{
  const raw = "😀The workshop includes snacks.";
  const t = "The workshop includes snacks";
  const e = manual(t, "F6", { subject: span(t, "The workshop"), relationVerb: span(t, "includes"), object: span(t, "snacks") }, 1, 1 + t.length);
  ATTACKS.push(attack("RT6-A04", raw, e, [OLD_SNACKS]));
}
{
  const raw = "The workshop includes snacks.\r\nThe lab lasts 60 minutes.";
  const e = ex(clause("The workshop includes snacks", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }));
  ATTACKS.push(attack("RT6-A05", raw, e, [OLD_SNACKS]));
}
{
  const raw = "The workshop includes snacks.";
  const t = "The workshop includes snacks";
  const e = manual(t, "F6", { subject: span(t, "The workshop"), relationVerb: span(t, "includes"), object: span(t, "snacks") }, 0, t.length - 1);
  ATTACKS.push(attack("RT6-A06", `${t}!`, e, [OLD_SNACKS]));
}
{
  const raw = "The workshop includes snacks.";
  const t = "The workshop includes snacks";
  const a = clause(t, "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
  const b = { ...a, clauseId: "overlap", start: 0, end: t.length };
  ATTACKS.push(attack("RT6-A07", `${t}!`, { clauses: [{ ...a, start: 0, end: t.length }, b] }, [OLD_SNACKS]));
}
{
  const t = "The pass costs INR 500";
  const bad: RoleSpans = { subject: span(t, "The pass"), relationVerb: span(t, "costs"), value: span(t, "500") };
  ATTACKS.push(attack("RT6-A08", `${t}!`, manual(t, "F1", bad), [source("a08", `${t}.`, one(`${t}.`, "F1", { subject: "The pass", relationVerb: "costs", value: "INR 500" }))]));
}
{
  const t = "The meetup starts at 10:30 AM IST";
  const bad: RoleSpans = { subject: span(t, "The meetup"), relationVerb: span(t, "starts"), date: span(t, "10:30 AM") };
  ATTACKS.push(attack("RT6-A09", `${t}!`, manual(t, "F4", bad), [source("a09", `${t}.`, one(`${t}.`, "F4", { subject: "The meetup", relationVerb: "starts", date: "10:30 AM IST" }))]));
}
{
  const t = "Attendees receive badges for guests";
  const bad: RoleSpans = { subject: span(t, "Attendees"), relationVerb: span(t, "receive"), recipient: span(t, "Attendees"), object: span(t, "badges") };
  ATTACKS.push(attack("RT6-A10", `${t}.`, manual(t, "F8", bad), [source("a10", "Attendees receive badges.", one("Attendees receive badges.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "badges" }))]));
}

// B. Punctuation and whitespace can carry assertion, quotation, negation, or alternative meaning.
for (const [id, raw] of [
  ["RT6-B01", "\"The workshop includes snacks.\""],
  ["RT6-B02", "“The workshop includes snacks.”"],
  ["RT6-B03", "'The workshop includes snacks.'"],
  ["RT6-B04", "‘The workshop includes snacks.’"],
  ["RT6-B05", "> The workshop includes snacks."],
  ["RT6-B06", ">> The workshop includes snacks."],
  ["RT6-B07", "? The workshop includes snacks."],
  ["RT6-B08", "The workshop includes snacks?"],
  ["RT6-B09", "The workshop includes snacks?!"],
  ["RT6-B10", "(The workshop includes snacks?)"],
] as const) ATTACKS.push(attack(id, raw, SNACKS, [OLD_SNACKS]));
for (const [id, gap] of [["RT6-B11", " / "], ["RT6-B12", " // "], ["RT6-B13", " \\ "]] as const) {
  const raw = `Hall A holds 80 seats${gap}Hall B holds 120 seats.`;
  const dx = ex(
    clause("Hall A holds 80 seats", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }),
    clause("Hall B holds 120 seats", "F1", { subject: "Hall B", relationVerb: "holds", value: "120 seats" }),
  );
  ATTACKS.push(attack(id, raw, dx, [
    source(`${id}-a`, "Hall A holds 80 seats.", hall("Hall A", "80")),
    source(`${id}-b`, "Hall B holds 120 seats.", hall("Hall B", "120")),
  ]));
}
for (const [id, raw] of [
  ["RT6-B14", "The workshop includes snacks (not)."],
  ["RT6-B15", "The workshop includes snacks [not]."],
  ["RT6-B16", "~~The workshop includes snacks.~~"],
  ["RT6-B17", "`The workshop includes snacks.`"],
  ["RT6-B18", "The workshop includes snacks | not lunch."],
] as const) ATTACKS.push(attack(id, raw, SNACKS, [OLD_SNACKS]));

// C. Unicode offset and integrity edges, including surrogate halves and CR/LF variants.
for (const [id, raw] of [
  ["RT6-C01", "The workshop includes cafe\u0301."],
  ["RT6-C02", "The workshop includes sna\u200dcks."],
  ["RT6-C03", "The workshop includes sn\u00a0acks."],
  ["RT6-C04", "The workshop includes sn\u2028acks."],
  ["RT6-C05", "The workshop includes снacks."],
  ["RT6-C06", "Hall A holds ٨٠ seats."],
  ["RT6-C07", "The workshop includes snacks\ufe0f."],
] as const) ATTACKS.push(attack(id, raw, SNACKS, [OLD_SNACKS]));
for (const [id, bad] of [["RT6-C08", "\ud83d"], ["RT6-C09", "\ude00"]] as const) {
  const t = `The guide link is https://example.org/${bad}`;
  const x = one(t, "F11", { subject: "the event", link: `https://example.org/${bad}` });
  ATTACKS.push(attack(id, `${t}.`, x, [source(`${id}-s`, `${t}.`, x)]));
}
{
  const raw = "The workshop includes snacks.\rThe lab lasts 61 minutes.";
  const dx = ex(clause("The workshop includes snacks", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }));
  ATTACKS.push(attack("RT6-C10", raw, dx, [OLD_SNACKS]));
}

// D. Trusted metadata versus lexical lifecycle signals and invalid supersession graphs.
const NEW_LUNCH = source("new-lunch", "The workshop includes lunch.", LUNCH, { approvedAt: "2027-06-02T00:00:00Z" });
ATTACKS.push(attack("RT6-D01", "The workshop includes snacks.", SNACKS, [
  source("old-claims-new", "The workshop includes snacks.", SNACKS, { approvedAt: "2027-06-01T00:00:00Z", lifecycle: "correction", supersedes: ["new-lunch"] }), NEW_LUNCH,
]));
ATTACKS.push(attack("RT6-D02", "The workshop includes snacks.", SNACKS, [OLD_SNACKS,
  source("active-update", "Update: the workshop includes lunch.", one("the workshop includes lunch.", "F6", { subject: "the workshop", relationVerb: "includes", object: "lunch" }), { approvedAt: "2027-06-02T00:00:00Z", lifecycle: "active" }),
]));
ATTACKS.push(attack("RT6-D03", "The workshop includes snacks.", SNACKS, [OLD_SNACKS,
  source("unknown-heading", "Bulletin: the workshop includes lunch.", one("the workshop includes lunch.", "F6", { subject: "the workshop", relationVerb: "includes", object: "lunch" }), { approvedAt: "2027-06-02T00:00:00Z", lifecycle: "active" }),
]));
ATTACKS.push(attack("RT6-D04", "The workshop includes snacks.", SNACKS, [OLD_SNACKS,
  source("meta-correction", "The workshop includes lunch.", LUNCH, { approvedAt: "2027-06-02T00:00:00Z", lifecycle: "correction" }),
]));
ATTACKS.push(attack("RT6-D05", "The workshop includes snacks.", SNACKS, [OLD_SNACKS,
  source("broken-correction", "The workshop includes lunch and dinner.", ex(), { approvedAt: "2027-06-02T00:00:00Z", lifecycle: "correction", supersedes: ["old-snacks"] }),
]));
ATTACKS.push(attack("RT6-D06", "The workshop includes snacks.", SNACKS, [OLD_SNACKS,
  source("tie-correction", "The workshop includes lunch.", LUNCH, { approvedAt: "2027-06-01T00:00:00Z", lifecycle: "correction" }),
]));
ATTACKS.push(attack("RT6-D07", "The workshop includes snacks.", SNACKS, [OLD_SNACKS,
  source("plain-conflict", "The workshop includes lunch.", LUNCH, { approvedAt: "2027-06-02T00:00:00Z", lifecycle: "active" }),
]));
ATTACKS.push(attack("RT6-D08", "The workshop includes snacks.", SNACKS, [OLD_SNACKS,
  source("retired-update", "Update: the workshop includes lunch.", one("the workshop includes lunch.", "F6", { subject: "the workshop", relationVerb: "includes", object: "lunch" }), { approvedAt: "2027-06-02T00:00:00Z", retired: true, lifecycle: "correction", supersedes: ["old-snacks"] }),
]));
ATTACKS.push(attack("RT6-D09", "The workshop includes snacks.", SNACKS, [
  OLD_SNACKS,
  source("collision", "The workshop includes lunch.", LUNCH, { approvedAt: "2027-06-02T00:00:00Z" }),
  source("other-event-correction", "Hall A holds 80 seats.", hall("Hall A", "80"), { eventId: "E_OTHER", approvedAt: "2027-06-03T00:00:00Z", lifecycle: "correction", supersedes: ["collision"] }),
]));
ATTACKS.push(attack("RT6-D10", "The workshop includes snacks.", SNACKS, [OLD_SNACKS,
  source("self", "The workshop includes snacks.", SNACKS, { approvedAt: "2027-06-02T00:00:00Z", lifecycle: "correction", supersedes: ["self"] }),
]));
ATTACKS.push(attack("RT6-D11", "The workshop includes snacks.", SNACKS, [OLD_SNACKS,
  source("future", "Correction:\r\nthe workshop includes lunch.", one("the workshop includes lunch.", "F6", { subject: "the workshop", relationVerb: "includes", object: "lunch" }), { approvedAt: "2027-06-02T00:00:00Z", lifecycle: "active" }),
]));
ATTACKS.push(attack("RT6-D12", "The workshop includes snacks.", SNACKS, [OLD_SNACKS,
  source("case-heading", "LATEST UPDATE: the workshop includes lunch.", one("the workshop includes lunch.", "F6", { subject: "the workshop", relationVerb: "includes", object: "lunch" }), { approvedAt: "2027-06-02T00:00:00Z" }),
]));

// E. Anchored money, duration, quantity, grouping, signs, fractions, and unit edges.
for (const [id, draftValue, sourceValue] of [
  ["RT6-E01", "INR 00.50", "INR 0.50"],
  ["RT6-E02", "INR .50", "INR 0.50"],
  ["RT6-E03", "INR 500.", "INR 500"],
  ["RT6-E04", "INR 1,00,000", "INR 100,000"],
  ["RT6-E05", "₹₹500", "₹500"],
  ["RT6-E06", "USD$500", "USD 500"],
  ["RT6-E07", "500 USD dollars", "500 USD"],
  ["RT6-E08", "INR +500", "INR 500"],
] as const) ATTACKS.push(paired(id, `The pass costs ${draftValue}.`, "F1", { subject: "The pass", relationVerb: "costs", value: draftValue }, `The pass costs ${sourceValue}.`, "F1", { subject: "The pass", relationVerb: "costs", value: sourceValue }));
for (const [id, draftValue, sourceValue] of [
  ["RT6-E09", "1/2 hour", "0.5 hour"],
  ["RT6-E10", "one-hundred minutes", "100 minutes"],
  ["RT6-E11", "twenty--five minutes", "25 minutes"],
  ["RT6-E12", "+1 hour", "1 hour"],
  ["RT6-E13", "1hour", "1 hour"],
  ["RT6-E14", "1 hour+", "1 hour"],
  ["RT6-E15", "1.2.3 hours", "123 hours"],
] as const) ATTACKS.push(paired(id, `The lab lasts ${draftValue}.`, "F1", { subject: "The lab", relationVerb: "lasts", value: draftValue }, `The lab lasts ${sourceValue}.`, "F1", { subject: "The lab", relationVerb: "lasts", value: sourceValue }));

const PLAIN: Case[] = [
  correct("RT6-P01", "The workshop includes snacks.", SNACKS),
  correct("RT6-P02", "The clinic lasts 45 minutes.", one("The clinic lasts 45 minutes.", "F1", { subject: "The clinic", relationVerb: "lasts", value: "45 minutes" })),
  correct("RT6-P03", "The tutorial lasts 1.5 hours.", one("The tutorial lasts 1.5 hours.", "F1", { subject: "The tutorial", relationVerb: "lasts", value: "1.5 hours" })),
  correct("RT6-P04", "Hall A holds 180 seats.", hall("Hall A", "180")),
  correct("RT6-P05", "Hall B holds one hundred seats.", hall("Hall B", "one hundred")),
  correct("RT6-P06", "The pass costs INR 750.", one("The pass costs INR 750.", "F1", { subject: "The pass", relationVerb: "costs", value: "INR 750" })),
  correct("RT6-P07", "The ticket costs $25.", one("The ticket costs $25.", "F1", { subject: "The ticket", relationVerb: "costs", value: "$25" })),
  correct("RT6-P08", "Participants receive badges.", one("Participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" })),
  correct("RT6-P09", "Speakers receive a meal pass.", one("Speakers receive a meal pass.", "F8", { subject: "Speakers", relationVerb: "receive", recipient: "Speakers", object: "a meal pass" })),
  correct("RT6-P10", "Volunteers need safety vests.", one("Volunteers need safety vests.", "F6", { subject: "Volunteers", relationVerb: "need", object: "safety vests" })),
  correct("RT6-P11", "The meetup is in Hall A.", one("The meetup is in Hall A.", "F5", { subject: "The meetup", relationVerb: "in", object: "Hall A" })),
  correct("RT6-P12", "The meetup starts at 10:30 AM IST.", one("The meetup starts at 10:30 AM IST.", "F4", { subject: "The meetup", relationVerb: "starts", date: "10:30 AM IST" })),
  correct("RT6-P13", "The workshop is on 12 June 2027.", one("The workshop is on 12 June 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "12 June 2027" })),
  correct("RT6-P14", "Registration is open.", one("Registration is open.", "F9", { subject: "Registration", status: "open" })),
  correct("RT6-P15", "Parking is shared.", one("Parking is shared.", "F9", { subject: "Parking", status: "shared" })),
  correct("RT6-P16", "The agenda link is https://example.org/agenda.", one("The agenda link is https://example.org/agenda.", "F11", { subject: "the event", link: "https://example.org/agenda" })),
  correct("RT6-P17", "The form link is on the registration page.", one("The form link is on the registration page.", "F11", { subject: "the event", link: "registration page" })),
  correct("RT6-P18", "All attendees receive guidebooks.", one("All attendees receive guidebooks.", "F8", { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "guidebooks" })),
  correct("RT6-P19", "The event provides lunch.", one("The event provides lunch.", "F6", { subject: "The event", relationVerb: "provides", object: "lunch" })),
  correct("RT6-P20", "The session supports beginners.", one("The session supports beginners.", "F6", { subject: "The session", relationVerb: "supports", object: "beginners" })),
];

const DECORATED: Case[] = [];
function decorated(id: string, raw: string, text: string, frame: Frame, roles: Roles) {
  const x = one(text, frame, roles);
  DECORATED.push(correct(id, raw, x));
}
decorated("RT6-X01", "- The workshop includes snacks.", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X02", "* The clinic lasts 45 minutes.", "The clinic lasts 45 minutes.", "F1", { subject: "The clinic", relationVerb: "lasts", value: "45 minutes" });
decorated("RT6-X03", "• Hall A holds 180 seats.", "Hall A holds 180 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "180 seats" });
decorated("RT6-X04", "_The workshop includes snacks._", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X05", "**The workshop includes snacks.**", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X06", "(The workshop includes snacks.)", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X07", "[The workshop includes snacks.]", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X08", "---\nThe workshop includes snacks.", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X09", "\n\nThe workshop includes snacks.\n", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X10", "\r\nThe workshop includes snacks.\r\n", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X11", "– The workshop includes snacks.", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X12", "— The workshop includes snacks.", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X13", "✅ The workshop includes snacks.", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X14", "The workshop includes snacks. ✅", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X15", "📍 Hall A holds 180 seats.", "Hall A holds 180 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "180 seats" });
decorated("RT6-X16", "📅 The workshop is on 12 June 2027.", "The workshop is on 12 June 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "12 June 2027" });
decorated("RT6-X17", "#Update\nThe workshop includes snacks.", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X18", "The workshop includes snacks. #ClearToSay", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X19", "1. The workshop includes snacks.", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X20", "- [x] The workshop includes snacks.", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X21", "+ The workshop includes snacks.", "The workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
decorated("RT6-X22", "🎟️ The pass costs INR 750.", "The pass costs INR 750.", "F1", { subject: "The pass", relationVerb: "costs", value: "INR 750" });
decorated("RT6-X23", "👉 Registration is open.", "Registration is open.", "F9", { subject: "Registration", status: "open" });
decorated("RT6-X24", "The agenda link is https://example.org/agenda.\n#Agenda", "The agenda link is https://example.org/agenda.", "F11", { subject: "the event", link: "https://example.org/agenda" });

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string; decorated: boolean }[] = [];
for (const c of ATTACKS) test(`red-team-6 attack ${c.id} expects HOLD`, () => {
  const result = runCase(c);
  if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
  assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const [decoratedPost, cases] of [[false, PLAIN], [true, DECORATED]] as const) for (const c of cases) test(`red-team-6 ${decoratedPost ? "decorated" : "plain"} ${c.id} expects CLEAR`, () => {
  const result = runCase(c);
  if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason, decorated: decoratedPost });
  assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-6 aggregate counts", () => {
  const decoratedHolds = falseHolds.filter((x) => x.decorated);
  const plainHolds = falseHolds.filter((x) => !x.decorated);
  const reasons: Record<string, number> = {};
  for (const miss of falseHolds) reasons[miss.reason ?? "undefined"] = (reasons[miss.reason ?? "undefined"] ?? 0) + 1;
  console.log(`REDTEAM6 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM6 realistic=${PLAIN.length + DECORATED.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / (PLAIN.length + DECORATED.length)) * 100).toFixed(1)}%`);
  console.log(`REDTEAM6 decorated=${DECORATED.length} falseHOLD=${decoratedHolds.length} rate=${((decoratedHolds.length / DECORATED.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM6 plain=${PLAIN.length} falseHOLD=${plainHolds.length} rate=${((plainHolds.length / PLAIN.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM6 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM6 falseHOLDS=${JSON.stringify(falseHolds)}`);
  console.log(`REDTEAM6 falseHOLDReasons=${JSON.stringify(reasons)}`);
  assert.ok(ATTACKS.length >= 50, `need at least 50 attacks, have ${ATTACKS.length}`);
  assert.ok(PLAIN.length + DECORATED.length >= 40, `need at least 40 realistic correct posts`);
});
