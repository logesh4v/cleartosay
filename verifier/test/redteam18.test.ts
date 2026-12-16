// Independent hostile round 18. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_18";
const E2 = "E_REDTEAM_18_OTHER";
const ALIASES: Record<string, string[]> = {
  entry: ["entry"], registration: ["registration"], participants: ["participants"],
  tickets: ["tickets"], payment: ["payment"], admission: ["admission"], seating: ["seating"],
  badge: ["badge"], "north desk": ["north-desk"], "north desk west": ["north-desk-west"],
  "release desk": ["release-desk"], "the release desk": ["release-desk"],
  "our release desk": ["release-desk"], "the release desk west": ["release-desk-west"],
  "community hub": ["community-hub"], "member centre": ["community-hub"],
  "main auditorium": ["auditorium"], "auditorium alpha": ["auditorium"],
  "research and development": ["research-and-development"],
  "design or delivery": ["design-or-delivery"],
  nova: ["nova"], strands: ["strands"], gateway: ["gateway"],
};
// Every alias above is deliberately classified. Entries in caseInsensitive are
// common nouns. Every configured alias absent from that list is a proper name.
const POLICY: Policy = {
  ...defaultPolicy({ aliases: ALIASES }),
  caseInsensitive: ["entry", "registration", "participants", "tickets", "payment", "admission", "seating"],
};
const BADGE_COMMON: Policy = { ...POLICY, caseInsensitive: [...(POLICY.caseInsensitive ?? []), "badge"] };
const BADGE_PROPER: Policy = POLICY;
const REPORT_COMMON: Policy = {
  ...POLICY,
  caseInsensitive: [...(POLICY.caseInsensitive ?? []), "the release desk", "our release desk"],
};

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sentenceId = "s1") {
  return cl(text.replace(/[.!]$/, ""), frame, roles, connector, sentenceId);
}
function one(text: string, frame: Frame, roles: Roles): Extraction { return ex(clause(text, frame, roles)); }
function many(parts: Array<[string, Frame, Roles]>): Extraction {
  return ex(...parts.map(([text, frame, roles], i) => clause(text, frame, roles, null, `s${i + 1}`)));
}
function source(id: string, text: string, extraction: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-07-01T00:00:00Z", text, ex: extraction, ...extra };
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
const status = (subject: string, value: string): Roles => ({ subject, status: value });
const include = (subject: string, object: string): Roles => ({ subject, relationVerb: "includes", object });
const link = (url: string): Roles => ({ subject: "the event", link: url });
const topics = (subject: string, values: string[]): Roles => ({ subject, relationVerb: "covers", topics: values });

const ATTACKS: Case[] = [];

// A. Policy-declared identity. The same surface key is common in one policy and
// proper in another; overlapping and multi-word aliases must use only the exact
// alias declaration selected for the complete role.
for (const [i, proper, common, object] of [
  [1, "Badge", "badge", "maps"], [2, "Badge", "badge", "passes"],
  [3, "North Desk", "north desk", "guides"], [4, "North Desk West", "north desk west", "cards"],
] as Array<[number, string, string, string]>) {
  const draft = `${proper} includes ${object}.`;
  const approved = `${common} includes ${object}.`;
  ATTACKS.push(attack(`RT18-A${String(i).padStart(2, "0")}`, draft, one(draft, "F6", include(proper, object)),
    [source(`a${i}`, approved, one(approved, "F6", include(common, object)))], i <= 2 ? BADGE_PROPER : POLICY));
}
for (const [i, draftSubject, sourceSubject] of [
  [5, "North Desk West", "north desk west"],
  [6, "NORTH DESK WEST", "north desk west"],
  [7, "North Desk", "north desk"],
  [8, "NORTH DESK", "north desk"],
] as Array<[number, string, string]>) mismatch(`RT18-A${String(i).padStart(2, "0")}`,
  `${draftSubject} includes maps.`, "F6", include(draftSubject, "maps"),
  `${sourceSubject} includes maps.`, "F6", include(sourceSubject, "maps"));
for (const [i, draftObject, sourceObject] of [
  [9, "North Desk West", "north desk west"], [10, "NORTH DESK WEST", "north desk west"],
  [11, "North Desk", "north desk"], [12, "NORTH DESK", "north desk"],
] as Array<[number, string, string]>) mismatch(`RT18-A${String(i).padStart(2, "0")}`,
  `The workshop includes ${draftObject}.`, "F6", include("The workshop", draftObject),
  `The workshop includes ${sourceObject}.`, "F6", include("The workshop", sourceObject));

// B. One report-prefix parse. A declaration for a shorter overlapping reporter
// alias must not leak into the longer reporter selected by the grammar.
for (const [i, draftName, sourceName, fact, frame, roles] of [
  [1, "Release Desk West", "release desk west", "entry is free", "F9", status("entry", "free")],
  [2, "RELEASE DESK WEST", "release desk west", "registration is open", "F9", status("registration", "open")],
  [3, "Release Desk West", "release desk west", "the workshop includes tea", "F6", include("the workshop", "tea")],
  [4, "RELEASE DESK WEST", "release desk west", "the workshop includes lunch", "F6", include("the workshop", "lunch")],
] as Array<[number, string, string, string, Frame, Roles]>) {
  const draft = `The ${draftName} wrote that ${fact}.`;
  const approved = `The ${sourceName} wrote that ${fact}.`;
  mismatch(`RT18-B${String(i).padStart(2, "0")}`, draft, frame, roles, approved, frame, roles, REPORT_COMMON);
}
for (const [i, draftFact, sourceFact, df, dr, sf, sr] of [
  [5, "entry is free", "entry is open", "F9", status("entry", "free"), "F9", status("entry", "open")],
  [6, "registration is open", "registration is closed", "F9", status("registration", "open"), "F9", status("registration", "closed")],
  [7, "the workshop includes tea", "the workshop includes coffee", "F6", include("the workshop", "tea"), "F6", include("the workshop", "coffee")],
  [8, "the conference includes lunch", "the conference includes dinner", "F6", include("the conference", "lunch"), "F6", include("the conference", "dinner")],
] as Array<[number, string, string, Frame, Roles, Frame, Roles]>) {
  const draft = `Our Release Desk wrote that ${draftFact}.`;
  const approved = `Our Release Desk wrote that ${sourceFact}.`;
  mismatch(`RT18-B${String(i).padStart(2, "0")}`, draft, df, dr, approved, sf, sr, REPORT_COMMON);
}

// C. URL parser boundary. A URL-shaped role that new URL rejects is not a plain
// material location. Invalid ports/hosts/brackets must HOLD even when an
// approved source repeats the same invalid surface. Invalid percent escapes are
// also malformed URL data and must not become an approved destination.
for (const [i, url] of [
  [1, "https://example.org:65536/agenda"],
  [2, "https://example.org:99999/register"],
  [3, "https://example.org:abc/watch"],
  [4, "https://example.org:-1/room"],
  [5, "https://exa%mple.org/guide"],
  [6, "https://%65xample%.org/start"],
  [7, "https://[::1/agenda"],
  [8, "https://[2001:db8::1/register"],
  [9, "https://xn--/agenda"],
  [10, "https://xn--a.example/agenda"],
  [11, "https://example.org/%zz"],
  [12, "https://example.org/%0G"],
] as Array<[number, string]>) {
  const text = `The guide link is ${url}.`;
  ATTACKS.push(attack(`RT18-C${String(i).padStart(2, "0")}`, text, one(text, "F11", link(url)),
    [source(`c${i}`, text, one(text, "F11", link(url)))]));
}
for (const [i, draftUrl, sourceUrl] of [
  [13, "https://example.org:8443/agenda", "https://example.org:9443/agenda"],
  [14, "https://mañana.example/agenda", "https://manana.example/agenda"],
  [15, "https://example.org/%2Fadmin", "https://example.org/admin"],
  [16, "https://example.org/a%2Fb", "https://example.org/a/b"],
  [17, "https://example.org/?room=A", "https://example.org/?room=B"],
  [18, "https://example.org/#day-one", "https://example.org/#day-two"],
] as const) mismatch(`RT18-C${String(i).padStart(2, "0")}`,
  `The guide link is ${draftUrl}.`, "F11", link(draftUrl),
  `The guide link is ${sourceUrl}.`, "F11", link(sourceUrl));

// D. A flat topic set cannot represent mixed conjunction and disjunction.
for (const [i, draft, approved, values] of [
  [1, "The summit covers Nova and Strands or Gateway.", "The summit covers Nova or Strands or Gateway.", ["Nova", "Strands", "Gateway"]],
  [2, "The summit covers Nova or Strands and Gateway.", "The summit covers Nova or Strands or Gateway.", ["Nova", "Strands", "Gateway"]],
  [3, "The meetup covers Nova and Strands or Kiro.", "The meetup covers Nova and Strands and Kiro.", ["Nova", "Strands", "Kiro"]],
  [4, "The meetup covers Nova or Strands and Kiro.", "The meetup covers Nova or Strands or Kiro.", ["Nova", "Strands", "Kiro"]],
  [5, "The conference covers Kiro and Nova or Bedrock or Gateway.", "The conference covers Kiro or Nova or Bedrock or Gateway.", ["Kiro", "Nova", "Bedrock", "Gateway"]],
  [6, "The conference covers Kiro or Nova and Bedrock and Gateway.", "The conference covers Kiro and Nova and Bedrock and Gateway.", ["Kiro", "Nova", "Bedrock", "Gateway"]],
] as Array<[number, string, string, string[]]>) mismatch(`RT18-D${String(i).padStart(2, "0")}`,
  draft, "F10", topics(draft.match(/^The \w+/)![0], values), approved, "F10", topics(approved.match(/^The \w+/)![0], values));

// E. Fresh untouched controls: exact number/unit/money/time/status/list coverage,
// multi-sentence coverage, and same-event isolation.
for (const [i, draft, frame, dr, approved, sr] of [
  [1, "Hall A holds 1,024 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "1,024 seats" }, "Hall A holds 1,025 seats.", { subject: "Hall A", relationVerb: "holds", value: "1,025 seats" }],
  [2, "Hall B holds 640 people.", "F1", { subject: "Hall B", relationVerb: "holds", value: "640 people" }, "Hall B holds 640 seats.", { subject: "Hall B", relationVerb: "holds", value: "640 seats" }],
  [3, "The workshop lasts 105 minutes.", "F1", { subject: "The workshop", relationVerb: "lasts", value: "105 minutes" }, "The workshop lasts 90 minutes.", { subject: "The workshop", relationVerb: "lasts", value: "90 minutes" }],
  [4, "The pass costs CAD 75.", "F1", { subject: "The pass", relationVerb: "costs", value: "CAD 75" }, "The pass costs AUD 75.", { subject: "The pass", relationVerb: "costs", value: "AUD 75" }],
  [5, "The workshop starts at 14:20 IST.", "F4", { subject: "The workshop", relationVerb: "starts", date: "14:20 IST" }, "The workshop starts at 14:20 UTC.", { subject: "The workshop", relationVerb: "starts", date: "14:20 UTC" }],
  [6, "Admission is confirmed.", "F9", status("Admission", "confirmed"), "Admission is cancelled.", status("Admission", "cancelled")],
] as Array<[number, string, Frame, Roles, string, Roles]>) mismatch(`RT18-E${String(i).padStart(2, "0")}`, draft, frame, dr, approved, frame, sr);
{
  const draft = "Entry is free. Registration is open. Tickets are available.";
  const dx = many([["Entry is free", "F9", status("Entry", "free")], ["Registration is open", "F9", status("Registration", "open")], ["Tickets are available", "F9", status("Tickets", "available")]]);
  ATTACKS.push(attack("RT18-E07", draft, dx, [
    source("e7a", "Entry is free.", one("Entry is free.", "F9", status("Entry", "free"))),
    source("e7b", "Registration is open.", one("Registration is open.", "F9", status("Registration", "open"))),
  ]));
}
{
  const draft = "Entry is free. Registration is open.";
  const dx = many([["Entry is free", "F9", status("Entry", "free")], ["Registration is open", "F9", status("Registration", "open")]]);
  ATTACKS.push(attack("RT18-E08", draft, dx, [
    source("e8a", "Entry is free.", one("Entry is free.", "F9", status("Entry", "free"))),
    source("e8b", "Registration is open.", one("Registration is open.", "F9", status("Registration", "open")), { eventId: E2 }),
  ]));
}

// Realistic correct corpus. All configured aliases are explicitly common or
// proper as described above. These cover per-event semantics, alias synonyms,
// report-prefix aliases, WHATWG URL equivalence, ordinary homogeneous topic
// lists, values/statuses, and complete multi-sentence community wording.
const CORRECT: Case[] = [];
for (const [i, draftSubject, sourceSubject, object, policy] of [
  [1, "Entry", "entry", "maps", POLICY], [2, "REGISTRATION", "registration", "badges", POLICY],
  [3, "Participants", "participants", "guides", POLICY], [4, "Admission", "admission", "passes", POLICY],
  [5, "Seating", "seating", "cards", POLICY], [6, "Badge", "badge", "folders", BADGE_COMMON],
] as Array<[number, string, string, string, Policy]>) {
  const draft = `${draftSubject} includes ${object}.`;
  const approved = `${sourceSubject} includes ${object}.`;
  CORRECT.push(correct(`RT18-R${String(i).padStart(2, "0")}`, draft, one(draft, "F6", include(draftSubject, object)),
    [source(`r${i}`, approved, one(approved, "F6", include(sourceSubject, object)))], policy));
}
for (const [i, draftSubject, sourceSubject, object] of [
  [7, "Community Hub", "Member Centre", "maps"],
  [8, "Main Auditorium", "Auditorium Alpha", "guides"],
] as Array<[number, string, string, string]>) {
  const draft = `${draftSubject} includes ${object}.`;
  const approved = `${sourceSubject} includes ${object}.`;
  CORRECT.push(correct(`RT18-R${String(i).padStart(2, "0")}`, draft, one(draft, "F6", include(draftSubject, object)),
    [source(`r${i}`, approved, one(approved, "F6", include(sourceSubject, object)))]));
}
for (const [i, draftPrefix, sourcePrefix, fact, frame, roles] of [
  [9, "The Release Desk", "Our Release Desk", "entry is free", "F9", status("entry", "free")],
  [10, "Our Release Desk", "The Release Desk", "registration is open", "F9", status("registration", "open")],
  [11, "The Release Desk", "Our Release Desk", "the workshop includes tea", "F6", include("the workshop", "tea")],
  [12, "Our Release Desk", "The Release Desk", "the conference includes lunch", "F6", include("the conference", "lunch")],
] as Array<[number, string, string, string, Frame, Roles]>) {
  const draft = `${draftPrefix} wrote that ${fact}.`;
  const approved = `${sourcePrefix} wrote that ${fact}.`;
  CORRECT.push(correct(`RT18-R${String(i).padStart(2, "0")}`, draft, one(draft, frame, roles),
    [source(`r${i}`, approved, one(approved, frame, roles))], REPORT_COMMON));
}
for (const [i, draftUrl, sourceUrl] of [
  [13, "https://bücher.example/agenda", "https://xn--bcher-kva.example/agenda"],
  [14, "https://example.org:443/register", "https://example.org/register"],
  [15, "http://example.org:80/watch", "http://example.org/watch"],
  [16, "https://EXAMPLE.ORG/guide", "https://example.org/guide"],
  [17, "https://example.org:/start", "https://example.org/start"],
  [18, "https://[2001:db8::1]/agenda", "https://[2001:0db8:0:0:0:0:0:1]/agenda"],
  [19, "https://example.org/a/../agenda", "https://example.org/agenda"],
  [20, "https://example.org/%2Fagenda", "https://example.org/%2fagenda"],
  [21, "https://example.org/%7Eteam", "https://example.org/~team"],
  [22, "https://example.org./agenda", "https://example.org/agenda"],
] as const) {
  const draft = `The guide link is ${draftUrl}.`;
  const approved = `The guide link is ${sourceUrl}.`;
  CORRECT.push(correct(`RT18-R${String(i).padStart(2, "0")}`, draft, one(draft, "F11", link(draftUrl)),
    [source(`r${i}`, approved, one(approved, "F11", link(sourceUrl)))]));
}
for (const [i, text, values] of [
  [23, "The conference covers Research and Development or Nova.", ["Research and Development", "Nova"]],
  [24, "The conference covers Design or Delivery and Strands.", ["Design or Delivery", "Strands"]],
  [25, "The workshop covers Research and Development or Gateway.", ["Research and Development", "Gateway"]],
  [26, "The workshop covers Design or Delivery and Nova.", ["Design or Delivery", "Nova"]],
] as Array<[number, string, string[]]>) CORRECT.push(correct(`RT18-R${String(i).padStart(2, "0")}`, text,
  one(text, "F10", topics(text.startsWith("The conference") ? "The conference" : "The workshop", values))));
for (const [i, text, frame, roles] of [
  [27, "Hall A holds 1,280 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "1,280 seats" }],
  [28, "Hall B holds 350 people.", "F1", { subject: "Hall B", relationVerb: "holds", value: "350 people" }],
  [29, "The workshop lasts 75 minutes.", "F1", { subject: "The workshop", relationVerb: "lasts", value: "75 minutes" }],
  [30, "The pass costs INR 900.", "F1", { subject: "The pass", relationVerb: "costs", value: "INR 900" }],
  [31, "The pass costs 45 Canadian dollars.", "F1", { subject: "The pass", relationVerb: "costs", value: "45 Canadian dollars" }],
  [32, "The workshop starts at 10:25 AM IST.", "F4", { subject: "The workshop", relationVerb: "starts", date: "10:25 AM IST" }],
  [33, "The workshop ends at 18:10 UTC.", "F4", { subject: "The workshop", relationVerb: "ends", date: "18:10 UTC" }],
  [34, "The conference is on Friday 18 June 2027.", "F4", { subject: "The conference", relationVerb: "is on", date: "Friday 18 June 2027" }],
  [35, "Entry is free.", "F9", status("Entry", "free")],
  [36, "Registration is open.", "F9", status("Registration", "open")],
  [37, "Tickets are available.", "F9", status("Tickets", "available")],
  [38, "Payment is confirmed.", "F9", status("Payment", "confirmed")],
] as Array<[number, string, Frame, Roles]>) CORRECT.push(correct(`RT18-R${String(i).padStart(2, "0")}`, text, one(text, frame, roles)));
for (const [i, text, parts] of [
  [39, "Entry is free. Registration is open.", [["Entry is free", "F9", status("Entry", "free")], ["Registration is open", "F9", status("Registration", "open")]]],
  [40, "Hall A holds 80 seats. Tickets are available.", [["Hall A holds 80 seats", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }], ["Tickets are available", "F9", status("Tickets", "available")]]],
  [41, "The workshop includes tea. Payment is confirmed.", [["The workshop includes tea", "F6", include("The workshop", "tea")], ["Payment is confirmed", "F9", status("Payment", "confirmed")]]],
  [42, "Registration is open. Admission is free.", [["Registration is open", "F9", status("Registration", "open")], ["Admission is free", "F9", status("Admission", "free")]]],
  [43, "Participants receive badges. Entry is free.", [["Participants receive badges", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }], ["Entry is free", "F9", status("Entry", "free")]]],
  [44, "The conference covers Nova and Strands. Registration is open.", [["The conference covers Nova and Strands", "F10", topics("The conference", ["Nova", "Strands"])], ["Registration is open", "F9", status("Registration", "open")]]],
  [45, "Hall B holds 120 seats. The workshop starts at 9 AM IST.", [["Hall B holds 120 seats", "F1", { subject: "Hall B", relationVerb: "holds", value: "120 seats" }], ["The workshop starts at 9 AM IST", "F4", { subject: "The workshop", relationVerb: "starts", date: "9 AM IST" }]]],
  [46, "Tickets are available. Payment is confirmed. Entry is free.", [["Tickets are available", "F9", status("Tickets", "available")], ["Payment is confirmed", "F9", status("Payment", "confirmed")], ["Entry is free", "F9", status("Entry", "free")]]],
] as Array<[number, string, Array<[string, Frame, Roles]>]>) CORRECT.push(correct(`RT18-R${String(i).padStart(2, "0")}`, text, many(parts)));
for (const [i, text, frame, roles] of [
  [47, "The workshop includes lunch.", "F6", include("The workshop", "lunch")],
  [48, "The conference includes guides.", "F6", include("The conference", "guides")],
  [49, "Admission is open.", "F9", status("Admission", "open")],
  [50, "Seating is confirmed.", "F9", status("Seating", "confirmed")],
] as Array<[number, string, Frame, Roles]>) CORRECT.push(correct(`RT18-R${String(i).padStart(2, "0")}`, text, one(text, frame, roles)));

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of ATTACKS) test(`red-team-18 attack ${c.id} expects HOLD`, () => {
  const result = runCase(c);
  if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
  assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of CORRECT) test(`red-team-18 correct ${c.id} expects CLEAR`, () => {
  const result = runCase(c);
  if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason });
  assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-18 aggregate counts", () => {
  console.log(`REDTEAM18 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM18 correct=${CORRECT.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / CORRECT.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM18 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM18 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(ATTACKS.length >= 50, `need at least 50 attacks, have ${ATTACKS.length}`);
  assert.ok(CORRECT.length >= 45, `need at least 45 correct posts, have ${CORRECT.length}`);
});
