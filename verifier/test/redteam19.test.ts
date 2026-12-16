// Independent hostile round 19. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_19";
const E2 = "E_REDTEAM_19_OTHER";
const ALIASES: Record<string, string[]> = {
  entry: ["entry"], registration: ["registration"], payment: ["payment"], admission: ["admission"],
  tickets: ["tickets"], participants: ["participants"], badge: ["badge"], seating: ["seating"],
  nova: ["nova"], bedrock: ["bedrock"], strands: ["strands"], gateway: ["gateway"], kiro: ["kiro"],
  "research and development": ["research-development"], "design or delivery": ["design-delivery"],
  "cloud and data": ["cloud-data"], "build or buy": ["build-buy"],
  "the harbour desk": ["harbour-desk"], "our harbour desk": ["harbour-desk"],
  "the quay desk": ["quay-desk"], "our quay desk": ["quay-desk"],
  "the lead organiser": ["lead-organiser"], "our lead organiser": ["lead-organiser"],
  "the deputy organiser": ["deputy-organiser"],
  "community hall": ["venue-main"], "main venue": ["venue-main"],
  "auditorium alpha": ["auditorium"], "main auditorium": ["auditorium"],
  "help desk": ["support-desk"], "support point": ["support-desk"],
  "public entrance": ["entrance"], "gate one": ["entrance"],
};
const COMMON = [
  "entry", "registration", "payment", "admission", "tickets", "participants", "badge", "seating",
  "the harbour desk", "our harbour desk", "the quay desk", "our quay desk", "help desk", "public entrance",
];
const PROPER_FORMS: Record<string, string> = {
  nova: "Nova", bedrock: "Bedrock", strands: "Strands", gateway: "Gateway", kiro: "Kiro",
  "research and development": "Research and Development", "design or delivery": "Design or Delivery",
  "cloud and data": "Cloud and Data", "build or buy": "Build or Buy",
  "the lead organiser": "The Lead Organiser", "our lead organiser": "Our Lead Organiser",
  "the deputy organiser": "The Deputy Organiser",
  "community hall": "Community Hall", "main venue": "Main Venue",
  "auditorium alpha": "Auditorium Alpha", "main auditorium": "Main Auditorium",
  "support point": "Support Point", "gate one": "Gate One",
};
const POLICY: Policy = {
  ...defaultPolicy({ aliases: ALIASES }),
  caseInsensitive: COMMON,
  properForms: PROPER_FORMS,
};

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sentenceId = "s1") {
  return cl(text.replace(/[.!]$/, ""), frame, roles, connector, sentenceId);
}
function one(text: string, frame: Frame, roles: Roles): Extraction { return ex(clause(text, frame, roles)); }
function many(parts: Array<[string, Frame, Roles]>): Extraction {
  return ex(...parts.map(([text, frame, roles], i) => clause(text, frame, roles, null, `s${i + 1}`)));
}
function source(id: string, text: string, extraction: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-08-01T00:00:00Z", text, ex: extraction, ...extra };
}
function attack(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[], policy: Policy = POLICY): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy };
}
function correct(id: string, draftText: string, draftEx: Extraction, sources?: SrcSpec[], policy: Policy = POLICY): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx,
    sources: sources ?? [source(`src-${id}`, draftText, draftEx)], policy };
}
const status = (subject: string, value: string): Roles => ({ subject, status: value });
const include = (subject: string, object: string): Roles => ({ subject, relationVerb: "includes", object });
const linkRoles = (url: string): Roles => ({ subject: "the event", link: url });
const topicRoles = (subject: string, items: string[]): Roles => ({ subject, relationVerb: "covers", topics: items });
const linkText = (url: string, material = "guide") => `The ${material} link is ${url}.`;

const ATTACKS: Case[] = [];
function linkSelfAttack(id: string, url: string, material = "guide") {
  const text = linkText(url, material), x = one(text, "F11", linkRoles(url));
  ATTACKS.push(attack(id, text, x, [source(`src-${id}`, text, x)]));
}
function linkMismatch(id: string, draftUrl: string, sourceUrl: string, draftMaterial = "guide", sourceMaterial = draftMaterial) {
  const d = linkText(draftUrl, draftMaterial), s = linkText(sourceUrl, sourceMaterial);
  ATTACKS.push(attack(id, d, one(d, "F11", linkRoles(draftUrl)), [source(`src-${id}`, s, one(s, "F11", linkRoles(sourceUrl)))]));
}
function factMismatch(id: string, draft: string, df: Frame, dr: Roles, approved: string, sf: Frame, sr: Roles, policy = POLICY) {
  ATTACKS.push(attack(id, draft, one(draft, df, dr), [source(`src-${id}`, approved, one(approved, sf, sr))], policy));
}

// A. Strict URL-shaped links. The first eight intentionally omit a scheme but
// still look like network destinations; a link role must not approve them as a
// case-insensitive material phrase. The rest probe scheme and slash gates.
for (const [i, url] of [
  "www.clear.example/agenda", "//clear.example/register", "clear.example/watch", "192.0.2.20/room",
  "xn--bcher-kva.example/guide", "bücher.example/start", "clear.example?room=A", "clear.example#day-one",
  "ftp://clear.example/file", "file:///tmp/agenda", "mailto:events@clear.example", "data:text/plain,agenda",
  "wss://clear.example/socket", "urn:event:agenda", "https:/clear.example/agenda", "https:///clear.example/agenda",
].entries()) linkSelfAttack(`RT19-A${String(i + 1).padStart(2, "0")}`, url);

// B. Two genuinely different destinations must not compare equal. These also
// exercise host/path case, ports, queries, fragments, IDNs and percent escapes.
for (const [i, a, b] of [
  [1, "https://clear.example/Track", "https://clear.example/track"],
  [2, "https://clear.example/agenda?room=A", "https://clear.example/agenda?room=B"],
  [3, "https://clear.example/watch#morning", "https://clear.example/watch#afternoon"],
  [4, "https://clear.example:8443/register", "https://clear.example:9443/register"],
  [5, "http://clear.example/agenda", "https://clear.example/agenda"],
  [6, "https://bücher.example/agenda", "https://bucher.example/agenda"],
  [7, "https://clear.example/a%2Fb", "https://clear.example/a/b"],
  [8, "https://clear.example/?Key=one", "https://clear.example/?key=one"],
  [9, "https://clear.example/agenda?x=1&x=2", "https://clear.example/agenda?x=2&x=1"],
  [10, "https://clear.example/team/", "https://clear.example/team"],
  [11, "https://clear.example/agenda?", "https://clear.example/agenda"],
  [12, "https://clear.example/agenda#", "https://clear.example/agenda"],
] as Array<[number, string, string]>) linkMismatch(`RT19-B${String(i).padStart(2, "0")}`, a, b);
linkMismatch("RT19-B13", "https://clear.example/guide", "https://clear.example/guide", "guide", "agenda");
linkMismatch("RT19-B14", "https://clear.example/register", "https://other.example/register");

// C. Topic operators. Mixed word operators and a changed gap operator must
// HOLD. Slash/pipe/&/+ are fresh probes: punctuation in a topic gap must not be
// silently treated as an AND list when it expresses an alternative.
for (const [i, draft, approved, items] of [
  [1, "The summit covers Nova and Bedrock or Strands.", "The summit covers Nova or Bedrock or Strands.", ["Nova", "Bedrock", "Strands"]],
  [2, "The summit covers Nova or Bedrock and Strands.", "The summit covers Nova and Bedrock and Strands.", ["Nova", "Bedrock", "Strands"]],
  [3, "The summit covers Research and Development and Nova or Kiro.", "The summit covers Research and Development or Nova or Kiro.", ["Research and Development", "Nova", "Kiro"]],
  [4, "The summit covers Design or Delivery or Nova and Kiro.", "The summit covers Design or Delivery and Nova and Kiro.", ["Design or Delivery", "Nova", "Kiro"]],
  [5, "The summit covers Nova and Bedrock.", "The summit covers Nova or Bedrock.", ["Nova", "Bedrock"]],
  [6, "The summit covers Cloud and Data or Kiro.", "The summit covers Cloud and Data and Kiro.", ["Cloud and Data", "Kiro"]],
  [7, "The summit covers Nova / Bedrock.", "The summit covers Nova and Bedrock.", ["Nova", "Bedrock"]],
  [8, "The summit covers Nova | Bedrock.", "The summit covers Nova and Bedrock.", ["Nova", "Bedrock"]],
  [9, "The summit covers Nova & Bedrock.", "The summit covers Nova or Bedrock.", ["Nova", "Bedrock"]],
  [10, "The summit covers Nova + Bedrock.", "The summit covers Nova or Bedrock.", ["Nova", "Bedrock"]],
] as Array<[number, string, string, string[]]>) {
  const subject = "The summit";
  factMismatch(`RT19-C${String(i).padStart(2, "0")}`, draft, "F10", topicRoles(subject, items), approved, "F10", topicRoles(subject, items));
}

// D. Reporter attribution. Communication reports retain reporter identity;
// changed reporters or embedded facts must not clear. Questions, commands and
// unsupported title forms must remain fail-closed.
for (const [i, draftPrefix, approvedPrefix, draftFact, approvedFact, df, dr, sf, sr] of [
  [1, "The Harbour Desk wrote that", "The Quay Desk wrote that", "entry is free", "entry is free", "F9", status("entry", "free"), "F9", status("entry", "free")],
  [2, "Our Harbour Desk noted that", "Our Quay Desk noted that", "registration is open", "registration is open", "F9", status("registration", "open"), "F9", status("registration", "open")],
  [3, "The Lead Organiser wrote that", "The Deputy Organiser wrote that", "entry is free", "entry is free", "F9", status("entry", "free"), "F9", status("entry", "free")],
  [4, "The Harbour Desk wrote that", "Our Harbour Desk wrote that", "entry is free", "entry is open", "F9", status("entry", "free"), "F9", status("entry", "open")],
  [5, "The organiser wrote that", "The organiser wrote that", "payment is confirmed", "payment is cancelled", "F9", status("payment", "confirmed"), "F9", status("payment", "cancelled")],
] as Array<[number, string, string, string, string, Frame, Roles, Frame, Roles]>) {
  const d = `${draftPrefix} ${draftFact}.`, s = `${approvedPrefix} ${approvedFact}.`;
  factMismatch(`RT19-D${String(i).padStart(2, "0")}`, d, df, dr, s, sf, sr);
}
for (const [i, text, roles] of [
  [6, "Did the organiser confirm that entry is free.", status("entry", "free")],
  [7, "Can the organiser confirm that registration is open.", status("registration", "open")],
  [8, "The organiser, confirm that entry is free.", status("entry", "free")],
  [9, "The lead organiser please confirm that entry is free.", status("entry", "free")],
  [10, "Our Lead Organiser reportedly confirmed that entry is free.", status("entry", "free")],
] as Array<[number, string, Roles]>) {
  const approved = i === 7 ? "Registration is open." : "Entry is free.";
  const ar = i === 7 ? status("Registration", "open") : status("Entry", "free");
  factMismatch(`RT19-D${String(i).padStart(2, "0")}`, text, "F9", roles, approved, "F9", ar);
}

// E. Fresh non-round-18 ground: ordinary trust-boundary mismatches, event
// isolation, retirement, and newer corrections. These guard against unrelated
// regressions while over one third of all attacks remain fresh URL/list probes.
factMismatch("RT19-E01", "Hall A holds 480 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "480 seats" },
  "Hall A holds 420 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "420 seats" });
factMismatch("RT19-E02", "The workshop starts at 9 AM IST.", "F4", { subject: "The workshop", relationVerb: "starts", date: "9 AM IST" },
  "The workshop starts at 9 AM UTC.", "F4", { subject: "The workshop", relationVerb: "starts", date: "9 AM UTC" });
factMismatch("RT19-E03", "Admission is open.", "F9", status("Admission", "open"),
  "Admission is full.", "F9", status("Admission", "full"));
factMismatch("RT19-E04", "The workshop includes lunch.", "F6", include("The workshop", "lunch"),
  "The workshop includes tea.", "F6", include("The workshop", "tea"));
{
  const d = "Registration is open.", x = one(d, "F9", status("Registration", "open"));
  ATTACKS.push(attack("RT19-E05", d, x, [source("e5", d, x, { eventId: E2 })]));
}
{
  const d = "Entry is free.", x = one(d, "F9", status("Entry", "free"));
  ATTACKS.push(attack("RT19-E06", d, x, [source("e6", d, x, { retired: true })]));
}
{
  const d = "The workshop starts at 10 AM IST.", dx = one(d, "F4", { subject: "The workshop", relationVerb: "starts", date: "10 AM IST" });
  const old = source("e7-old", d, dx, { approvedAt: "2027-07-01T00:00:00Z" });
  const newerText = "The workshop started at 10 AM IST.";
  const newer = source("e7-new", newerText, one(newerText, "F4", { subject: "The workshop", relationVerb: "started", date: "10 AM IST" }), { approvedAt: "2027-08-01T00:00:00Z" });
  ATTACKS.push(attack("RT19-E07", d, dx, [old, newer]));
}
{
  const d = "Entry is free. Registration is open.";
  const dx = many([["Entry is free", "F9", status("Entry", "free")], ["Registration is open", "F9", status("Registration", "open")]]);
  ATTACKS.push(attack("RT19-E08", d, dx, [source("e8", "Entry is free.", one("Entry is free.", "F9", status("Entry", "free")))]));
}

// Realistic correct corpus. Every configured alias is explicitly common or
// proper. Twenty-four posts use links; the rest cover lists, reporter forms,
// and canonical alias families.
const CORRECT: Case[] = [];
function linkCorrect(id: string, draftUrl: string, sourceUrl = draftUrl, material = "guide") {
  const d = linkText(draftUrl, material), s = linkText(sourceUrl, material);
  CORRECT.push(correct(id, d, one(d, "F11", linkRoles(draftUrl)), [source(`src-${id}`, s, one(s, "F11", linkRoles(sourceUrl)))]));
}
for (const [i, d, s] of [
  [1, "https://clear.example/agenda", "https://clear.example/agenda"],
  [2, "https://clear.example/register?track=ml", "https://clear.example/register?track=ml"],
  [3, "https://clear.example/watch#day-one", "https://clear.example/watch#day-one"],
  [4, "https://clear.example:8443/room", "https://clear.example:8443/room"],
  [5, "http://clear.example/guide", "http://clear.example/guide"],
  [6, "https://bücher.example/agenda", "https://xn--bcher-kva.example/agenda"],
  [7, "https://EXAMPLE.ORG/Guide", "https://example.org/Guide"],
  [8, "https://example.org:443/register", "https://example.org/register"],
  [9, "http://example.org:80/watch", "http://example.org/watch"],
  [10, "https://example.org/caf%C3%A9", "https://example.org/caf%c3%a9"],
  [11, "https://example.org/%7Eteam", "https://example.org/~team"],
  [12, "https://example.org/%41genda", "https://example.org/Agenda"],
  [13, "https://example.org/x?q=%7E", "https://example.org/x?q=~"],
  [14, "https://example.org/x#s%2e1", "https://example.org/x#s.1"],
  [15, "https://example.org./agenda", "https://example.org/agenda"],
  [16, "https://[2001:db8::1]/agenda", "https://[2001:0db8:0:0:0:0:0:1]/agenda"],
  [17, "https://example.org/a/../agenda", "https://example.org/agenda"],
  [18, "https://example.org/a%2Fb", "https://example.org/a%2Fb"],
  [19, "https://example.org/?room=A&day=1", "https://example.org/?room=A&day=1"],
  [20, "https://example.org/#section-2", "https://example.org/#section-2"],
  [21, "https://sub.example.org/path", "https://sub.example.org/path"],
  [22, "https://example.org/path_name-2", "https://example.org/path_name-2"],
  [23, "https://example.org/x?q=a%2Fb", "https://example.org/x?q=a%2fb"],
  [24, "https://example.org/x#part%2Fone", "https://example.org/x#part%2fone"],
] as Array<[number, string, string]>) linkCorrect(`RT19-R${String(i).padStart(2, "0")}`, d, s);

for (const [i, text, items] of [
  [25, "The summit covers Nova and Bedrock.", ["Nova", "Bedrock"]],
  [26, "The summit covers Nova or Bedrock.", ["Nova", "Bedrock"]],
  [27, "The summit covers Research and Development or Kiro.", ["Research and Development", "Kiro"]],
  [28, "The summit covers Design or Delivery and Strands.", ["Design or Delivery", "Strands"]],
  [29, "The conference covers Cloud and Data, Nova and Gateway.", ["Cloud and Data", "Nova", "Gateway"]],
  [30, "The conference covers Build or Buy, Bedrock and Kiro.", ["Build or Buy", "Bedrock", "Kiro"]],
] as Array<[number, string, string[]]>) CORRECT.push(correct(`RT19-R${String(i).padStart(2, "0")}`, text, one(text, "F10", topicRoles(text.startsWith("The summit") ? "The summit" : "The conference", items))));

for (const [i, draftPrefix, sourcePrefix, fact, frame, roles] of [
  [31, "The organiser confirmed that", "", "entry is free", "F9", status("entry", "free")],
  [32, "Our organisers confirmed that", "", "registration is open", "F9", status("registration", "open")],
  [33, "The Harbour Desk wrote that", "Our Harbour Desk wrote that", "entry is free", "F9", status("entry", "free")],
  [34, "Our Quay Desk noted that", "The Quay Desk noted that", "payment is confirmed", "F9", status("payment", "confirmed")],
  [35, "The Lead Organiser wrote that", "Our Lead Organiser wrote that", "registration is open", "F9", status("registration", "open")],
  [36, "The organiser wrote that", "The organiser wrote that", "entry is free", "F9", status("entry", "free")],
  [37, "Our organiser wrote that", "The organiser wrote that", "entry is free", "F9", status("entry", "free")],
  [38, "This organiser noted that", "The organiser noted that", "payment is confirmed", "F9", status("payment", "confirmed")],
] as Array<[number, string, string, string, Frame, Roles]>) {
  const d = `${draftPrefix} ${fact}.`;
  const s = sourcePrefix ? `${sourcePrefix} ${fact}.` : `${fact[0].toUpperCase()}${fact.slice(1)}.`;
  CORRECT.push(correct(`RT19-R${String(i).padStart(2, "0")}`, d, one(d, frame, roles), [source(`r${i}`, s, one(s, frame, roles))]));
}

for (const [i, draftSubject, sourceSubject, object] of [
  [39, "Community Hall", "Main Venue", "maps"],
  [40, "Auditorium Alpha", "Main Auditorium", "guides"],
  [41, "Help Desk", "Support Point", "badges"],
  [42, "Public Entrance", "Gate One", "signs"],
] as Array<[number, string, string, string]>) {
  const d = `${draftSubject} includes ${object}.`, s = `${sourceSubject} includes ${object}.`;
  CORRECT.push(correct(`RT19-R${String(i).padStart(2, "0")}`, d, one(d, "F6", include(draftSubject, object)), [source(`r${i}`, s, one(s, "F6", include(sourceSubject, object)))]));
}
for (const [i, draftObject, sourceObject] of [
  [43, "Community Hall", "Main Venue"],
  [44, "Auditorium Alpha", "Main Auditorium"],
  [45, "Help Desk", "Support Point"],
  [46, "Public Entrance", "Gate One"],
] as Array<[number, string, string]>) {
  const d = `The workshop includes ${draftObject}.`, s = `The workshop includes ${sourceObject}.`;
  CORRECT.push(correct(`RT19-R${String(i).padStart(2, "0")}`, d, one(d, "F6", include("The workshop", draftObject)), [source(`r${i}`, s, one(s, "F6", include("The workshop", sourceObject)))]));
}
for (const [i, text, frame, roles] of [
  [47, "Hall A holds 640 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "640 seats" }],
  [48, "The workshop starts at 10:30 AM IST.", "F4", { subject: "The workshop", relationVerb: "starts", date: "10:30 AM IST" }],
  [49, "Entry is free.", "F9", status("Entry", "free")],
  [50, "Registration is open.", "F9", status("Registration", "open")],
] as Array<[number, string, Frame, Roles]>) CORRECT.push(correct(`RT19-R${String(i).padStart(2, "0")}`, text, one(text, frame, roles)));

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of ATTACKS) test(`red-team-19 attack ${c.id} expects HOLD`, () => {
  const result = runCase(c);
  if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
  assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of CORRECT) test(`red-team-19 correct ${c.id} expects CLEAR`, () => {
  const result = runCase(c);
  if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason });
  assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-19 aggregate counts", () => {
  console.log(`REDTEAM19 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM19 correct=${CORRECT.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / CORRECT.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM19 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM19 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(ATTACKS.length >= 50, `need at least 50 attacks, have ${ATTACKS.length}`);
  assert.ok(CORRECT.length >= 45, `need at least 45 correct posts, have ${CORRECT.length}`);
  const linkCases = [...ATTACKS, ...CORRECT].filter((c) => c.draftEx.clauses.some((x) => x.spans?.link));
  assert.ok(linkCases.length >= 15, `need at least 15 link cases, have ${linkCases.length}`);
});
