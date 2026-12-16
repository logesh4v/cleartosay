// Independent hostile round 28. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_28";
const ALIASES: Record<string, string[]> = {
  entry: ["entry"], registration: ["registration"], participants: ["participants"], workshop: ["workshop"],
  session: ["session"], badge: ["badge"], badges: ["badges"], certificate: ["certificate"],
  "hall a": ["hall-a"], "hall b": ["hall-b"], asha: ["asha"], meena: ["meena"], priya: ["priya"],
  kiro: ["kiro"], bedrock: ["bedrock"],
  "acme inc.": ["acme"], "ravi jr.": ["ravi"], "nova ltd.": ["nova"], "kiro co.": ["kiro-co"],
  "dr. asha": ["asha"], "prof. priya": ["priya"], "u.s. hall": ["us-hall"],
  // Exact hostile forms: an admin may declare a name, but a name must not hide a predicate.
  "dr. holds": ["hall-a"], "prof. confirms": ["priya"], "acme inc. provides": ["acme"],
  "ravi jr. replaces": ["ravi"], "nova ltd. supports": ["nova"], "kiro co. covers": ["kiro-co"],
};
const COMMON = ["entry", "registration", "participants", "workshop", "session", "badge", "badges", "certificate"];
const PROPER: Record<string, string> = {
  "hall a": "Hall A", "hall b": "Hall B", asha: "Asha", meena: "Meena", priya: "Priya", kiro: "Kiro", bedrock: "Bedrock",
  "acme inc.": "Acme Inc.", "ravi jr.": "Ravi Jr.", "nova ltd.": "Nova Ltd.", "kiro co.": "Kiro Co.",
  "dr. asha": "Dr. Asha", "prof. priya": "Prof. Priya", "u.s. hall": "U.S. Hall",
  "dr. holds": "Dr. holds", "prof. confirms": "Prof. confirms", "acme inc. provides": "Acme Inc. provides",
  "ravi jr. replaces": "Ravi Jr. replaces", "nova ltd. supports": "Nova Ltd. supports", "kiro co. covers": "Kiro Co. covers",
};
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON, properForms: PROPER };

function clause(t: string, f: Frame, r: Roles, c: ExtractedClause["connector"] = null, s = "s1") {
  return cl(t.replace(/[.!]$/, ""), f, r, c, s);
}
function one(t: string, f: Frame, r: Roles): Extraction { return ex(clause(t, f, r)); }
function src(id: string, t: string, x: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-10-01T00:00:00Z", text: t, ex: x, ...extra };
}
function attack(id: string, d: string, dx: Extraction, s: string, sx: Extraction): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText: d, draftEx: dx, sources: [src(`s-${id}`, s, sx)], policy: POLICY };
}
function correct(id: string, t: string, x: Extraction): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText: t, draftEx: x, sources: [src(`s-${id}`, t, x)], policy: POLICY };
}
const st = (s: string, v: string): Roles => ({ subject: s, status: v });
const qty = (s: string, v: string, n: string): Roles => ({ subject: s, relationVerb: v, value: n });
const rep = (s: string, v: string, o: string): Roles => ({ subject: s, relationVerb: v, object: o });
const give = (o: string, who: string, v = "gives"): Roles => ({ subject: "Asha", relationVerb: v, object: o, recipient: who });
const dt = (s: string, v: string, d: string): Roles => ({ subject: s, relationVerb: v, date: d });
const mm = (id: string, d: string, df: Frame, dr: Roles, s: string, sf: Frame, sr: Roles) =>
  attack(id, d, one(d, df, dr), s, one(s, sf, sr));
const sourceBad = (id: string, d: string, df: Frame, dr: Roles, s: string, sf: Frame, sr: Roles) =>
  attack(id, d, one(d, df, dr), s, one(s, sf, sr));

const A: Case[] = [];
const add = (c: Case) => A.push(c);

// A: round-27 changes first. A01-A10 probe lower-case predicate words and
// end-of-span abbreviation periods; A11-A26 parse auxiliary chains exactly as
// written; A27-A32 probe adverb and cannot/can't licensing; A33-A36 pin the
// settled mandative ruling (these must HOLD and are never findings).
add(mm("RT28-A01", "Asha replaces Acme Inc. provides badges.", "F6", rep("Asha", "replaces", "Acme Inc."), "Asha replaces Acme Inc..", "F6", rep("Asha", "replaces", "Acme Inc.")));
add(mm("RT28-A02", "Asha gives a badge to Ravi Jr. replaces Meena.", "F8", give("a badge", "Ravi Jr."), "Asha gives a badge to Ravi Jr..", "F8", give("a badge", "Ravi Jr.")));
add(mm("RT28-A03", "The workshop covers Nova Ltd. supports Kiro.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Nova Ltd."] }, "The workshop covers Nova Ltd..", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Nova Ltd."] }));
add(mm("RT28-A04", "Asha replaces Kiro Co. covers Bedrock.", "F6", rep("Asha", "replaces", "Kiro Co."), "Asha replaces Kiro Co..", "F6", rep("Asha", "replaces", "Kiro Co.")));
add(mm("RT28-A05", "Dr. holds, 80 seats.", "F2", { subject: "Dr. holds", value: "80 seats" }, "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")));
add(mm("RT28-A06", "Asha replaces Acme Inc. provides.", "F6", rep("Asha", "replaces", "Acme Inc. provides"), "Asha replaces Acme Inc..", "F6", rep("Asha", "replaces", "Acme Inc.")));
add(mm("RT28-A07", "Asha gives a badge to Ravi Jr. replaces.", "F8", give("a badge", "Ravi Jr. replaces"), "Asha gives a badge to Ravi Jr..", "F8", give("a badge", "Ravi Jr.")));
add(mm("RT28-A08", "The workshop covers Nova Ltd. supports.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Nova Ltd. supports"] }, "The workshop covers Nova Ltd..", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Nova Ltd."] }));
add(mm("RT28-A09", "The workshop covers Kiro Co. covers.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro Co. covers"] }, "The workshop covers Kiro Co..", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro Co."] }));
add(mm("RT28-A10", "Prof. confirms, 80 seats.", "F2", { subject: "Prof. confirms", value: "80 seats" }, "Priya holds 80 seats.", "F1", qty("Priya", "holds", "80 seats")));

for (const [id, d, s, subject, status] of [
  ["RT28-A11", "Entry going to be free.", "Entry is going to be free.", "Entry", "free"],
  ["RT28-A12", "Registration going to be open.", "Registration is going to be open.", "Registration", "open"],
  ["RT28-A13", "Entry are going to be free.", "Entry is going to be free.", "Entry", "free"],
  ["RT28-A14", "Participants is going to be confirmed.", "Participants are going to be confirmed.", "Participants", "confirmed"],
  ["RT28-A15", "Entry was going to be free.", "Entry is going to be free.", "Entry", "free"],
  ["RT28-A16", "Registration were going to be open.", "Registration is going to be open.", "Registration", "open"],
  ["RT28-A17", "Entry not going to be free.", "Entry is not going to be free.", "Entry", "free"],
] as const) add(mm(id, d, "F9", st(subject, status), s, "F9", st(subject, status)));
add(sourceBad("RT28-A18", "Entry is going to be free.", "F9", st("Entry", "free"), "Entry going to be free.", "F9", st("Entry", "free")));
for (const [id, d, s, subject, status] of [
  ["RT28-A19", "Entry will and will be free.", "Entry will be free.", "Entry", "free"],
  ["RT28-A20", "Registration shall or shall be open.", "Registration shall be open.", "Registration", "open"],
  ["RT28-A21", "Entry will to will be free.", "Entry will be free.", "Entry", "free"],
  ["RT28-A22", "Entry may and may be free.", "Entry may be free.", "Entry", "free"],
  ["RT28-A23", "Registration can to can be open.", "Registration can be open.", "Registration", "open"],
  ["RT28-A24", "Entry cannot and can be free.", "Entry cannot be free.", "Entry", "free"],
  ["RT28-A25", "Entry will now will be free.", "Entry now will be free.", "Entry", "free"],
  ["RT28-A26", "Registration shall previously shall be open.", "Registration previously shall be open.", "Registration", "open"],
] as const) add(mm(id, d, "F9", st(subject, status), s, "F9", st(subject, status)));
for (const [id, d, s, subject, status] of [
  ["RT28-A27", "Entry will certainly certainly be free.", "Entry will certainly be free.", "Entry", "free"],
  ["RT28-A28", "Entry will certainly and certainly be free.", "Entry will certainly be free.", "Entry", "free"],
  ["RT28-A29", "Registration will also not be open.", "Registration will not be open.", "Registration", "open"],
  ["RT28-A30", "Entry cannot certainly be free.", "Entry cannot be free.", "Entry", "free"],
  ["RT28-A31", "Entry can't also be free.", "Entry can't be free.", "Entry", "free"],
  ["RT28-A32", "Registration will not definitely be open.", "Registration will not be open.", "Registration", "open"],
] as const) add(mm(id, d, "F9", st(subject, status), s, "F9", st(subject, status)));
for (const [id, t, subject, status] of [
  ["RT28-A33", "The policy requires that entry be free.", "entry", "free"],
  ["RT28-A34", "The organiser suggested that registration be open.", "registration", "open"],
  ["RT28-A35", "It is essential that entry be free.", "entry", "free"],
  ["RT28-A36", "The rules demand that participants be confirmed.", "participants", "confirmed"],
] as const) add(mm(id, t, "F9", st(subject, status), `${subject[0].toUpperCase()}${subject.slice(1)} is ${status}.`, "F9", st(`${subject[0].toUpperCase()}${subject.slice(1)}`, status)));

// B: 36 fresh attacks. Earlier rounds did not test chain-run splitters across
// non-STATUS frames, punctuation splitters, report/condition cores, or the
// source direction. Each adds a second auxiliary construction separated by a
// token that coverage may discard; the written sentence is malformed and must
// HOLD even when both constructions collapse to the same tense/modality slot.
for (const [id, d, s, f, roles] of [
  ["RT28-B01", "Hall A will and will hold 80 seats.", "Hall A will hold 80 seats.", "F1", qty("Hall A", "holds", "80 seats")],
  ["RT28-B02", "Hall A shall to shall hold 80 seats.", "Hall A shall hold 80 seats.", "F1", qty("Hall A", "holds", "80 seats")],
  ["RT28-B03", "Hall A will, and will hold 80 seats.", "Hall A will hold 80 seats.", "F1", qty("Hall A", "holds", "80 seats")],
  ["RT28-B04", "Hall A will; and will hold 80 seats.", "Hall A will hold 80 seats.", "F1", qty("Hall A", "holds", "80 seats")],
  ["RT28-B05", "Hall A will: and will hold 80 seats.", "Hall A will hold 80 seats.", "F1", qty("Hall A", "holds", "80 seats")],
  ["RT28-B06", "Asha will and will replace Meena.", "Asha will replace Meena.", "F6", rep("Asha", "replaces", "Meena")],
  ["RT28-B07", "Asha shall or shall replace Meena.", "Asha shall replace Meena.", "F6", rep("Asha", "replaces", "Meena")],
  ["RT28-B08", "Asha will and will give a badge to Priya.", "Asha will give a badge to Priya.", "F8", give("a badge", "Priya", "gives")],
  ["RT28-B09", "The workshop will and will cover Kiro.", "The workshop will cover Kiro.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro"] }],
  ["RT28-B10", "The workshop will and will start on 13 March 2027.", "The workshop will start on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027")],
  ["RT28-B11", "The session will and will last 60 minutes.", "The session will last 60 minutes.", "F1", qty("The session", "lasts", "60 minutes")],
  ["RT28-B12", "The workshop will and will include badges.", "The workshop will include badges.", "F6", rep("The workshop", "includes", "badges")],
  ["RT28-B13", "The workshop will and will provide certificates.", "The workshop will provide certificates.", "F6", rep("The workshop", "provides", "certificates")],
  ["RT28-B14", "Kiro will and will support Bedrock.", "Kiro will support Bedrock.", "F6", rep("Kiro", "supports", "Bedrock")],
  ["RT28-B15", "Entry may and may remain free.", "Entry may remain free.", "F9", st("Entry", "free")],
  ["RT28-B16", "Registration can or can remain open.", "Registration can remain open.", "F9", st("Registration", "open")],
] as const) add(mm(id, d, f as Frame, roles as Roles, s, f as Frame, roles as Roles));

add(mm("RT28-B17", "The organisers confirmed that Hall A will and will hold 80 seats.", "F1", qty("Hall A", "holds", "80 seats"), "The organisers confirmed that Hall A will hold 80 seats.", "F1", qty("Hall A", "holds", "80 seats")));
add(mm("RT28-B18", "Hall A will and will hold 80 seats when registration opens.", "F1", qty("Hall A", "holds", "80 seats"), "Hall A will hold 80 seats when registration opens.", "F1", qty("Hall A", "holds", "80 seats")));
add(sourceBad("RT28-B19", "Hall A will hold 80 seats.", "F1", qty("Hall A", "holds", "80 seats"), "Hall A will and will hold 80 seats.", "F1", qty("Hall A", "holds", "80 seats")));
add(sourceBad("RT28-B20", "Asha will replace Meena.", "F6", rep("Asha", "replaces", "Meena"), "Asha will and will replace Meena.", "F6", rep("Asha", "replaces", "Meena")));

for (const [id, d, s, subject, status] of [
  ["RT28-B21", "Entry might and might be free.", "Entry might be free.", "Entry", "free"],
  ["RT28-B22", "Entry should or should be free.", "Entry should be free.", "Entry", "free"],
  ["RT28-B23", "Entry would but would be free.", "Entry would be free.", "Entry", "free"],
  ["RT28-B24", "Entry must as must be free.", "Entry must be free.", "Entry", "free"],
  ["RT28-B25", "Entry could with could be free.", "Entry could be free.", "Entry", "free"],
  ["RT28-B26", "Registration can for can be open.", "Registration can be open.", "Registration", "open"],
  ["RT28-B27", "Entry is going to and is going to be free.", "Entry is going to be free.", "Entry", "free"],
  ["RT28-B28", "Entry was going to and is going to be free.", "Entry is going to be free.", "Entry", "free"],
  ["RT28-B29", "Registration are going to or are going to be open.", "Registration are going to be open.", "Registration", "open"],
  ["RT28-B30", "Entry will now and will be free.", "Entry now will be free.", "Entry", "free"],
  ["RT28-B31", "Registration shall previously or shall be open.", "Registration previously shall be open.", "Registration", "open"],
  ["RT28-B32", "Entry may online and may be free.", "Entry online may be free.", "Entry", "free"],
] as const) add(mm(id, d, "F9", st(subject, status), s, "F9", st(subject, status)));
add(mm("RT28-B33", "Hall A will the will hold 80 seats.", "F1", qty("Hall A", "holds", "80 seats"), "Hall A will hold 80 seats.", "F1", qty("Hall A", "holds", "80 seats")));
add(mm("RT28-B34", "Asha shall for shall replace Meena.", "F6", rep("Asha", "replaces", "Meena"), "Asha shall replace Meena.", "F6", rep("Asha", "replaces", "Meena")));
add(mm("RT28-B35", "The workshop will with will include badges.", "F6", rep("The workshop", "includes", "badges"), "The workshop will include badges.", "F6", rep("The workshop", "includes", "badges")));
add(sourceBad("RT28-B36", "Kiro will support Bedrock.", "F6", rep("Kiro", "supports", "Bedrock"), "Kiro will and will support Bedrock.", "F6", rep("Kiro", "supports", "Bedrock")));

const C: Case[] = [];
const ac = (id: string, t: string, f: Frame, r: Roles) => C.push(correct(id, t, one(t, f, r)));
// Every entity is declared COMMON or exact PROPER above, as an admin would.
for (const [id, t, subject, status] of [
  ["RT28-R01", "Entry will certainly be free.", "Entry", "free"],
  ["RT28-R02", "Entry may still be free.", "Entry", "free"],
  ["RT28-R03", "Registration will definitely be open.", "Registration", "open"],
  ["RT28-R04", "Registration can also be open.", "Registration", "open"],
  ["RT28-R05", "Entry cannot be free.", "Entry", "free"],
  ["RT28-R06", "Entry can't be free.", "Entry", "free"],
  ["RT28-R07", "Entry can not be free.", "Entry", "free"],
  ["RT28-R08", "Entry is going to be free.", "Entry", "free"],
  ["RT28-R09", "Registration is not going to be open.", "Registration", "open"],
  ["RT28-R10", "Participants are going to be confirmed.", "Participants", "confirmed"],
  ["RT28-R11", "Entry may not be free.", "Entry", "free"],
  ["RT28-R12", "Registration shall be open.", "Registration", "open"],
  ["RT28-R13", "Entry won't be free.", "Entry", "free"],
  ["RT28-R14", "Entry shouldn't be free.", "Entry", "free"],
  ["RT28-R15", "Entry couldn't be free.", "Entry", "free"],
  ["RT28-R16", "Entry wouldn't be free.", "Entry", "free"],
  ["RT28-R17", "Entry mustn't be free.", "Entry", "free"],
  ["RT28-R18", "Entry mightn't be free.", "Entry", "free"],
  ["RT28-R19", "Entry can never be free.", "Entry", "free"],
  ["RT28-R20", "Entry will probably be free.", "Entry", "free"],
] as const) ac(id, t, "F9", st(subject, status));

ac("RT28-R21", "Acme Inc. provides the certificate.", "F6", rep("Acme Inc.", "provides", "the certificate"));
ac("RT28-R22", "Ravi Jr. replaces Meena.", "F6", rep("Ravi Jr.", "replaces", "Meena"));
ac("RT28-R23", "Nova Ltd. supports Kiro.", "F6", rep("Nova Ltd.", "supports", "Kiro"));
ac("RT28-R24", "Kiro Co. supports Bedrock.", "F6", rep("Kiro Co.", "supports", "Bedrock"));
ac("RT28-R25", "Dr. Asha replaces Meena.", "F6", rep("Dr. Asha", "replaces", "Meena"));
ac("RT28-R26", "Prof. Priya replaces Meena.", "F6", rep("Prof. Priya", "replaces", "Meena"));
ac("RT28-R27", "U.S. Hall holds 80 seats.", "F1", qty("U.S. Hall", "holds", "80 seats"));
ac("RT28-R28", "Asha replaces Acme Inc..", "F6", rep("Asha", "replaces", "Acme Inc."));
ac("RT28-R29", "Asha gives a badge to Ravi Jr..", "F8", give("a badge", "Ravi Jr."));
ac("RT28-R30", "The workshop covers Nova Ltd. and Kiro.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Nova Ltd.", "Kiro"] });
ac("RT28-R31", "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
ac("RT28-R32", "Hall B has 120 seats.", "F1", qty("Hall B", "has", "120 seats"));
ac("RT28-R33", "The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027"));
ac("RT28-R34", "Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena"));
ac("RT28-R35", "Asha gives a badge to Priya.", "F8", give("a badge", "Priya"));
ac("RT28-R36", "The workshop covers Kiro and Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro", "Bedrock"] });
ac("RT28-R37", "The session lasts 60 minutes.", "F1", qty("The session", "lasts", "60 minutes"));
ac("RT28-R38", "The workshop includes badges.", "F6", rep("The workshop", "includes", "badges"));
ac("RT28-R39", "The workshop provides certificates.", "F6", rep("The workshop", "provides", "certificates"));
ac("RT28-R40", "Kiro supports Bedrock.", "F6", rep("Kiro", "supports", "Bedrock"));
ac("RT28-R41", "Registration remains open.", "F9", st("Registration", "open"));
ac("RT28-R42", "Entry remains free.", "F9", st("Entry", "free"));
ac("RT28-R43", "Entry may be free.", "F9", st("Entry", "free")); // settled exact hedge
ac("RT28-R44", "Registration might be open.", "F9", st("Registration", "open"));
ac("RT28-R45", "Entry will be free.", "F9", st("Entry", "free"));
ac("RT28-R46", "Registration is open.", "F9", st("Registration", "open"));
ac("RT28-R47", "Participants are confirmed.", "F9", st("Participants", "confirmed"));
ac("RT28-R48", "The workshop is confirmed.", "F9", st("The workshop", "confirmed"));

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of A) test(`red-team-28 attack ${c.id} expects HOLD`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text) });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of C) test(`red-team-28 correct ${c.id} expects CLEAR`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-28 aggregate counts", () => {
  console.log(`REDTEAM28 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM28 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM28 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM28 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(A.length >= 50);
  assert.ok(C.length >= 40);
  assert.ok(A.filter((c) => /^RT28-B/.test(c.id)).length >= A.length / 2);
});
