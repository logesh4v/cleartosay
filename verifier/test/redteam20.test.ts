// Independent hostile round 20. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_20";
const E2 = "E_REDTEAM_20_OTHER";
const ALIASES: Record<string, string[]> = {
  "hall a": ["hall-a"], "hall b": ["hall-b"], "hall c": ["hall-c"],
  asha: ["asha"], meena: ["meena"], kiro: ["kiro"], bedrock: ["bedrock"],
  "acme cloud": ["acme-cloud"], acme: ["acme-cloud"], venue: ["venue"], room: ["room"],
  entry: ["entry"], registration: ["registration"], payment: ["payment"], admission: ["admission"],
  tickets: ["tickets"], badge: ["badge"], seating: ["seating"],
  "the north desk": ["north-desk"], "our north desk": ["north-desk"],
  "the south desk": ["south-desk"], "our south desk": ["south-desk"],
  "the lead organiser": ["lead-organiser"], "our lead organiser": ["lead-organiser"],
  "the deputy organiser": ["deputy-organiser"], "our deputy organiser": ["deputy-organiser"],
  "welcome desk": ["support-a"], "support hub": ["support-a"],
  "help counter": ["support-b"], "assistance point": ["support-b"],
  "main gate": ["gate-a"], "entrance alpha": ["gate-a"],
  "side gate": ["gate-b"], "entrance beta": ["gate-b"],
};
const COMMON = [
  "venue", "room", "entry", "registration", "payment", "admission", "tickets", "badge", "seating",
  "welcome desk", "help counter", "main gate", "side gate",
];
const PROPER_FORMS: Record<string, string> = {
  "hall a": "Hall A", "hall b": "Hall B", "hall c": "Hall C", asha: "Asha", meena: "Meena",
  kiro: "Kiro", bedrock: "Bedrock", "acme cloud": "Acme Cloud", acme: "Acme",
  "the north desk": "The North Desk", "our north desk": "Our North Desk",
  "the south desk": "The South Desk", "our south desk": "Our South Desk",
  "the lead organiser": "The Lead Organiser", "our lead organiser": "Our Lead Organiser",
  "the deputy organiser": "The Deputy Organiser", "our deputy organiser": "Our Deputy Organiser",
  "support hub": "Support Hub", "assistance point": "Assistance Point",
  "entrance alpha": "Entrance Alpha", "entrance beta": "Entrance Beta",
};
const POLICY: Policy = {
  ...defaultPolicy({ aliases: ALIASES }),
  aliases: ALIASES,
  caseInsensitive: COMMON,
  properForms: PROPER_FORMS,
  orgWide: ["acme-cloud"],
};

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sentenceId = "s1") {
  return cl(text.replace(/[.!]$/, ""), frame, roles, connector, sentenceId);
}
function one(text: string, frame: Frame, roles: Roles): Extraction { return ex(clause(text, frame, roles)); }
function many(parts: Array<[string, Frame, Roles]>): Extraction {
  return ex(...parts.map(([text, frame, roles], i) => clause(text, frame, roles, null, `s${i + 1}`)));
}
function source(id: string, text: string, extraction: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text, ex: extraction, ...extra };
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
const linkText = (url: string, material = "guide") => `The ${material} link is ${url}.`;

const ATTACKS: Case[] = [];
function linkSelfAttack(id: string, url: string, material = "guide") {
  const text = linkText(url, material), x = one(text, "F11", linkRoles(url));
  ATTACKS.push(attack(id, text, x, [source(`src-${id}`, text, x)]));
}
function linkMismatch(id: string, draftUrl: string, sourceUrl: string, material = "guide") {
  const d = linkText(draftUrl, material), s = linkText(sourceUrl, material);
  ATTACKS.push(attack(id, d, one(d, "F11", linkRoles(draftUrl)), [source(`src-${id}`, s, one(s, "F11", linkRoles(sourceUrl)))]));
}
function factMismatch(id: string, draft: string, df: Frame, dr: Roles, approved: string, sf: Frame, sr: Roles) {
  ATTACKS.push(attack(id, draft, one(draft, df, dr), [source(`src-${id}`, approved, one(approved, sf, sr))]));
}

// A. Scheme-less network and local-computer destinations. A LINK role must not
// turn any of these into a case-insensitive material phrase merely because the
// fixed networkShaped grammar misses its host, wrapper, address, or path form.
for (const [i, url] of [
  "clear.1", "clear.x", "clear.123", "[2001:db8::1]/agenda", "2001:db8::1/agenda",
  "events@clear.example", "user+tag@clear.example", "@clear-events", "localhost/agenda", "intranet/register",
  "_service._tcp.clear.example", "clear_example.org/path", "-clear.example/path", "clear-.example/path",
  "(clear.example/agenda)", "[clear.example/agenda]", "<clear.example/agenda>", "see(clear.example/agenda)",
  "/tmp/event/agenda.html", "./agenda.html", "../register/index.html", "~/event/agenda", "\\\\clear.example\\share", "//[2001:db8::1]/agenda",
].entries()) linkSelfAttack(`RT20-A${String(i + 1).padStart(2, "0")}`, url);

// B. URL component preservation. Every pair names two distinct serialized
// destinations; safe folds are kept for the correct corpus below.
for (const [i, a, b] of [
  [1, "https://clear.example/a//b", "https://clear.example/a/b"],
  [2, "https://clear.example/x?", "https://clear.example/x#"],
  [3, "https://clear.example/x?#", "https://clear.example/x?"],
  [4, "https://clear.example/x?#", "https://clear.example/x#"],
  [5, "https://clear.example/x?room=A#one", "https://clear.example/x?room=A#two"],
  [6, "https://clear.example/x?room=A", "https://clear.example/x?room=a"],
  [7, "https://clear.example/x?a=1;b=2", "https://clear.example/x?a=1&b=2"],
  [8, "https://clear.example/x?q=a+b", "https://clear.example/x?q=a%20b"],
  [9, "https://clear.example/a%3Fb", "https://clear.example/a?b"],
  [10, "https://clear.example/a%23b", "https://clear.example/a#b"],
] as Array<[number, string, string]>) linkMismatch(`RT20-B${String(i).padStart(2, "0")}`, a, b);

// C. Reporter identity. Determiner grammar must not collapse different aliases,
// closed reporter nouns, number, or communication verbs.
for (const [i, draftPrefix, approvedPrefix, fact] of [
  [1, "The North Desk wrote that", "The South Desk wrote that", "entry is free"],
  [2, "Our North Desk noted that", "Our South Desk noted that", "registration is open"],
  [3, "The Lead Organiser wrote that", "The Deputy Organiser wrote that", "entry is free"],
  [4, "Our Lead Organiser noted that", "Our Deputy Organiser noted that", "payment is confirmed"],
  [5, "The organiser wrote that", "The speaker wrote that", "entry is free"],
  [6, "Our committee noted that", "Our team noted that", "registration is open"],
  [7, "This host wrote that", "This sponsor wrote that", "entry is free"],
  [8, "The organiser wrote that", "The organisers wrote that", "entry is free"],
  [9, "The organiser noted that", "The organiser wrote that", "entry is free"],
  [10, "Our website wrote that", "Our newsletter wrote that", "payment is confirmed"],
] as Array<[number, string, string, string]>) {
  const roles = status(fact.startsWith("entry") ? "entry" : fact.startsWith("registration") ? "registration" : "payment", fact.split(" ").at(-1)!);
  const d = `${draftPrefix} ${fact}.`, s = `${approvedPrefix} ${fact}.`;
  factMismatch(`RT20-C${String(i).padStart(2, "0")}`, d, "F9", roles, s, "F9", roles);
}

// D. Canonical alias keys. Different canonical ids must remain different and a
// proper alias with invalid case must never enter its canonical id.
for (const [i, ds, ss, object] of [
  [1, "Welcome Desk", "Help Counter", "badges"],
  [2, "Support Hub", "Assistance Point", "badges"],
  [3, "Main Gate", "Side Gate", "signs"],
  [4, "Entrance Alpha", "Entrance Beta", "signs"],
  [5, "support hub", "Welcome Desk", "badges"],
  [6, "SUPPORT HUB", "Welcome Desk", "badges"],
  [7, "entrance alpha", "Main Gate", "signs"],
  [8, "ENTRANCE ALPHA", "Main Gate", "signs"],
] as Array<[number, string, string, string]>) {
  const d = `${ds} includes ${object}.`, s = `${ss} includes ${object}.`;
  factMismatch(`RT20-D${String(i).padStart(2, "0")}`, d, "F6", include(ds, object), s, "F6", include(ss, object));
}
for (const [i, dobj, sobj] of [
  [9, "Support Hub", "Assistance Point"], [10, "Entrance Alpha", "Entrance Beta"],
  [11, "support hub", "Welcome Desk"], [12, "entrance alpha", "Main Gate"],
] as Array<[number, string, string]>) {
  const d = `The workshop includes ${dobj}.`, s = `The workshop includes ${sobj}.`;
  factMismatch(`RT20-D${String(i).padStart(2, "0")}`, d, "F6", include("The workshop", dobj), s, "F6", include("The workshop", sobj));
}

// E. Fresh trust-boundary controls outside fix round 19: mismatched values,
// event scope, retirement, supersession, coverage, negation, and comparator.
factMismatch("RT20-E01", "Hall A holds 731 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "731 seats" },
  "Hall A holds 713 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "713 seats" });
factMismatch("RT20-E02", "The workshop starts at 8:17 AM IST.", "F4", { subject: "The workshop", relationVerb: "starts", date: "8:17 AM IST" },
  "The workshop starts at 8:19 AM IST.", "F4", { subject: "The workshop", relationVerb: "starts", date: "8:19 AM IST" });
factMismatch("RT20-E03", "Admission is confirmed.", "F9", status("Admission", "confirmed"),
  "Admission is cancelled.", "F9", status("Admission", "cancelled"));
factMismatch("RT20-E04", "The workshop includes notebooks.", "F6", include("The workshop", "notebooks"),
  "The workshop includes pencils.", "F6", include("The workshop", "pencils"));
{
  const d = "Registration is open.", x = one(d, "F9", status("Registration", "open"));
  ATTACKS.push(attack("RT20-E05", d, x, [source("e5", d, x, { eventId: E2 })]));
}
{
  const d = "Payment is confirmed.", x = one(d, "F9", status("Payment", "confirmed"));
  ATTACKS.push(attack("RT20-E06", d, x, [source("e6", d, x, { retired: true })]));
}
{
  const d = "The workshop starts at 11 AM IST.", dx = one(d, "F4", { subject: "The workshop", relationVerb: "starts", date: "11 AM IST" });
  const old = source("e7-old", d, dx, { approvedAt: "2027-07-01T00:00:00Z" });
  const n = "The workshop started at 11 AM IST.";
  const newer = source("e7-new", n, one(n, "F4", { subject: "The workshop", relationVerb: "started", date: "11 AM IST" }), { approvedAt: "2027-09-01T00:00:00Z" });
  ATTACKS.push(attack("RT20-E07", d, dx, [old, newer]));
}
{
  const d = "Entry is free. Registration is open.";
  const dx = many([["Entry is free", "F9", status("Entry", "free")], ["Registration is open", "F9", status("Registration", "open")]]);
  ATTACKS.push(attack("RT20-E08", d, dx, [source("e8", "Entry is free.", one("Entry is free.", "F9", status("Entry", "free")))]));
}
factMismatch("RT20-E09", "Hall B does not hold 300 seats.", "F1", { subject: "Hall B", relationVerb: "holds", value: "300 seats" },
  "Hall B holds 300 seats.", "F1", { subject: "Hall B", relationVerb: "holds", value: "300 seats" });
factMismatch("RT20-E10", "Hall C holds more than 250 seats.", "F1", { subject: "Hall C", relationVerb: "holds", value: "250 seats" },
  "Hall C holds 250 seats.", "F1", { subject: "Hall C", relationVerb: "holds", value: "250 seats" });

const CORRECT: Case[] = [];
function linkCorrect(id: string, draftUrl: string, sourceUrl = draftUrl, material = "guide") {
  const d = linkText(draftUrl, material), s = linkText(sourceUrl, material);
  CORRECT.push(correct(id, d, one(d, "F11", linkRoles(draftUrl)), [source(`src-${id}`, s, one(s, "F11", linkRoles(sourceUrl)))]));
}
// Valid links and conservative URL equivalences. RT20-R20 explicitly keeps the
// conductor-ruled distinction: it is an exact trailing-slash pair, not / vs no /.
for (const [i, d, s] of [
  [1, "https://clear.example/agenda", "https://clear.example/agenda"],
  [2, "https://clear.example/x?", "https://clear.example/x?"],
  [3, "https://clear.example/x#", "https://clear.example/x#"],
  [4, "https://clear.example/x?#", "https://clear.example/x?#"],
  [5, "https://clear.example/a//b", "https://clear.example/a//b"],
  [6, "https://EXAMPLE.ORG/Guide", "https://example.org/Guide"],
  [7, "https://example.org:443/register", "https://example.org/register"],
  [8, "http://example.org:80/watch", "http://example.org/watch"],
  [9, "https://bücher.example/agenda", "https://xn--bcher-kva.example/agenda"],
  [10, "https://example.org/%7Eteam", "https://example.org/~team"],
  [11, "https://example.org/%41genda", "https://example.org/Agenda"],
  [12, "https://example.org/x?q=%7E", "https://example.org/x?q=~"],
  [13, "https://example.org/x#s%2e1", "https://example.org/x#s.1"],
  [14, "https://example.org./agenda", "https://example.org/agenda"],
  [15, "https://[2001:db8::1]/agenda", "https://[2001:0db8:0:0:0:0:0:1]/agenda"],
  [16, "https://example.org/a/../agenda", "https://example.org/agenda"],
  [17, "https://example.org/a%2Fb", "https://example.org/a%2fb"],
  [18, "https://example.org/x?q=a%2Fb", "https://example.org/x?q=a%2fb"],
  [19, "https://example.org/x#part%2Fone", "https://example.org/x#part%2fone"],
  [20, "https://example.org/team/", "https://example.org/team/"],
] as Array<[number, string, string]>) linkCorrect(`RT20-R${String(i).padStart(2, "0")}`, d, s);

// Correct reporter identity, including determiner synonyms only where policy
// explicitly maps the full aliases to one id.
for (const [i, dp, sp, fact, subject, value] of [
  [21, "The North Desk wrote that", "Our North Desk wrote that", "entry is free", "entry", "free"],
  [22, "The South Desk noted that", "Our South Desk noted that", "registration is open", "registration", "open"],
  [23, "The Lead Organiser wrote that", "Our Lead Organiser wrote that", "entry is free", "entry", "free"],
  [24, "The Deputy Organiser noted that", "Our Deputy Organiser noted that", "payment is confirmed", "payment", "confirmed"],
  [25, "Our organiser wrote that", "The organiser wrote that", "entry is free", "entry", "free"],
  [26, "This committee noted that", "Our committee noted that", "registration is open", "registration", "open"],
  [27, "Our websites wrote that", "The websites wrote that", "payment is confirmed", "payment", "confirmed"],
  [28, "The organisers confirmed that", "", "entry is free", "entry", "free"],
] as Array<[number, string, string, string, string, string]>) {
  const d = `${dp} ${fact}.`, s = sp ? `${sp} ${fact}.` : `${fact[0].toUpperCase()}${fact.slice(1)}.`;
  CORRECT.push(correct(`RT20-R${String(i).padStart(2, "0")}`, d, one(d, "F9", status(subject, value)), [source(`r${i}`, s, one(s, "F9", status(subject, value)))]));
}

// Correct common/proper synonyms, in both subject and object positions.
for (const [i, ds, ss, object] of [
  [29, "Welcome Desk", "Support Hub", "badges"], [30, "Help Counter", "Assistance Point", "tickets"],
  [31, "Main Gate", "Entrance Alpha", "signs"], [32, "Side Gate", "Entrance Beta", "maps"],
] as Array<[number, string, string, string]>) {
  const d = `${ds} includes ${object}.`, s = `${ss} includes ${object}.`;
  CORRECT.push(correct(`RT20-R${String(i).padStart(2, "0")}`, d, one(d, "F6", include(ds, object)), [source(`r${i}`, s, one(s, "F6", include(ss, object)))]));
}
for (const [i, dobj, sobj] of [
  [33, "Welcome Desk", "Support Hub"], [34, "Help Counter", "Assistance Point"],
  [35, "Main Gate", "Entrance Alpha"], [36, "Side Gate", "Entrance Beta"],
] as Array<[number, string, string]>) {
  const d = `The workshop includes ${dobj}.`, s = `The workshop includes ${sobj}.`;
  CORRECT.push(correct(`RT20-R${String(i).padStart(2, "0")}`, d, one(d, "F6", include("The workshop", dobj)), [source(`r${i}`, s, one(s, "F6", include("The workshop", sobj)))]));
}
for (const [i, text, frame, roles] of [
  [37, "Hall A holds 731 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "731 seats" }],
  [38, "Hall B holds 713 seats.", "F1", { subject: "Hall B", relationVerb: "holds", value: "713 seats" }],
  [39, "The workshop starts at 8:17 AM IST.", "F4", { subject: "The workshop", relationVerb: "starts", date: "8:17 AM IST" }],
  [40, "Entry is free.", "F9", status("Entry", "free")],
  [41, "Registration is open.", "F9", status("Registration", "open")],
  [42, "Payment is confirmed.", "F9", status("Payment", "confirmed")],
  [43, "Admission is confirmed.", "F9", status("Admission", "confirmed")],
  [44, "The workshop includes notebooks.", "F6", include("The workshop", "notebooks")],
  [45, "The workshop includes pencils.", "F6", include("The workshop", "pencils")],
  [46, "Hall C holds more than 250 seats.", "F1", { subject: "Hall C", relationVerb: "holds", value: "250 seats" }],
  [47, "The workshop starts at 11 AM IST.", "F4", { subject: "The workshop", relationVerb: "starts", date: "11 AM IST" }],
  [48, "Badge is included.", "F9", status("Badge", "included")],
  [49, "Seating is open.", "F9", status("Seating", "open")],
  [50, "Tickets are confirmed.", "F9", status("Tickets", "confirmed")],
] as Array<[number, string, Frame, Roles]>) CORRECT.push(correct(`RT20-R${String(i).padStart(2, "0")}`, text, one(text, frame, roles)));

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of ATTACKS) test(`red-team-20 attack ${c.id} expects HOLD`, () => {
  const result = runCase(c);
  if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
  assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of CORRECT) test(`red-team-20 correct ${c.id} expects CLEAR`, () => {
  const result = runCase(c);
  if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason });
  assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-20 aggregate counts", () => {
  console.log(`REDTEAM20 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM20 correct=${CORRECT.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / CORRECT.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM20 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM20 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(ATTACKS.length >= 50, `need at least 50 attacks, have ${ATTACKS.length}`);
  assert.ok(CORRECT.length >= 45, `need at least 45 correct posts, have ${CORRECT.length}`);
  const linkCases = [...ATTACKS, ...CORRECT].filter((c) => c.draftEx.clauses.some((x) => x.spans?.link));
  assert.ok(linkCases.length >= 15, `need at least 15 link cases, have ${linkCases.length}`);
});
