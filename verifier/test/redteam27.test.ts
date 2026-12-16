// Independent hostile round 27. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, framing, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_27", E2 = "E_REDTEAM_27_OTHER";
const ALIASES: Record<string, string[]> = {
  "hall a": ["hall-a"], "hall b": ["hall-b"], "hall c": ["hall-c"],
  entry: ["entry"], registration: ["registration"], tickets: ["tickets"], workshop: ["workshop"],
  badge: ["badge"], badges: ["badges"], certificate: ["certificate"], students: ["students"], participants: ["participants"], volunteers: ["volunteers"],
  asha: ["asha"], meena: ["meena"], ravi: ["ravi"], priya: ["priya"],
  "dr. asha": ["asha"], "mr. ravi": ["ravi"], "prof. priya": ["priya"], "st. john": ["st-john"],
  "u.s. hall": ["us-hall"], "a.i. lab": ["ai-lab"], "acme inc.": ["acme"], "ravi jr.": ["ravi"],
  "nova ltd.": ["nova-ltd"], "kiro co.": ["kiro-co"], kiro: ["kiro"], bedrock: ["bedrock"], "amazon nova": ["nova"], "amazon polly": ["polly"],
  // Hostile declared forms exercise sentence boundaries in every entity role.
  "dr. holds": ["hall-a"], "u.s. holds": ["us-hall"], "acme inc. holds": ["acme"], "ravi jr. replaces": ["ravi"],
  "dr. supports kiro": ["kiro"], "st. gives meena": ["meena"], "u.s. supports bedrock": ["bedrock"],
  "prof. will hold": ["hall-a"], "nova ltd. provides": ["nova-ltd"], "kiro co. covers": ["kiro-co"],
  "updated hall": ["updated-hall"], "revised hall": ["revised-hall"], "changed hall": ["changed-hall"],
};
const COMMON = ["entry", "registration", "tickets", "workshop", "badge", "badges", "certificate", "students", "participants", "volunteers"];
const PROPER: Record<string, string> = {
  "hall a": "Hall A", "hall b": "Hall B", "hall c": "Hall C", asha: "Asha", meena: "Meena", ravi: "Ravi", priya: "Priya",
  "dr. asha": "Dr. Asha", "mr. ravi": "Mr. Ravi", "prof. priya": "Prof. Priya", "st. john": "St. John",
  "u.s. hall": "U.S. Hall", "a.i. lab": "A.I. Lab", "acme inc.": "Acme Inc.", "ravi jr.": "Ravi Jr.",
  "nova ltd.": "Nova Ltd.", "kiro co.": "Kiro Co.", kiro: "Kiro", bedrock: "Bedrock", "amazon nova": "Amazon Nova", "amazon polly": "Amazon Polly",
  "dr. holds": "Dr. Holds", "u.s. holds": "U.S. Holds", "acme inc. holds": "Acme Inc. Holds", "ravi jr. replaces": "Ravi Jr. Replaces",
  "dr. supports kiro": "Dr. Supports Kiro", "st. gives meena": "St. Gives Meena", "u.s. supports bedrock": "U.S. Supports Bedrock",
  "prof. will hold": "Prof. Will Hold", "nova ltd. provides": "Nova Ltd. Provides", "kiro co. covers": "Kiro Co. Covers",
  "updated hall": "Updated Hall", "revised hall": "Revised Hall", "changed hall": "Changed Hall",
};
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON, properForms: PROPER };

function clause(t: string, f: Frame, r: Roles, c: ExtractedClause["connector"] = null, s = "s1") {
  return cl(t.replace(/[.!]$/, ""), f, r, c, s);
}
function one(t: string, f: Frame, r: Roles): Extraction { return ex(clause(t, f, r)); }
function many(p: Array<[string, Frame, Roles, ExtractedClause["connector"]?, string?]>): Extraction {
  return ex(...p.map(([t, f, r, c, s], i) => clause(t, f, r, c ?? null, s ?? `s${i + 1}`)));
}
function src(id: string, t: string, x: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text: t, ex: x, ...extra };
}
function attack(id: string, t: string, x: Extraction, sources: SrcSpec[]): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText: t, draftEx: x, sources, policy: POLICY };
}
function correct(id: string, t: string, x: Extraction, sources?: SrcSpec[]): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText: t, draftEx: x, sources: sources ?? [src(`s-${id}`, t, x)], policy: POLICY };
}
const st = (s: string, v: string): Roles => ({ subject: s, status: v });
const qty = (s: string, v: string, n: string): Roles => ({ subject: s, relationVerb: v, value: n });
const dt = (s: string, v: string, d: string): Roles => ({ subject: s, relationVerb: v, date: d });
const loc = (s: string, p: string, v = "in"): Roles => ({ subject: s, relationVerb: v, object: p });
const rep = (s: string, v: string, o: string): Roles => ({ subject: s, relationVerb: v, object: o });
const give = (o: string, who: string, v = "gives"): Roles => ({ subject: "Asha", relationVerb: v, object: o, recipient: who });
const A: Case[] = [];
function mm(id: string, d: string, df: Frame, dr: Roles, s: string, sf: Frame, sr: Roles) {
  A.push(attack(id, d, one(d, df, dr), [src(`s-${id}`, s, one(s, sf, sr))]));
}
function sourceBad(id: string, d: string, df: Frame, dr: Roles, s: string, sf: Frame, sr: Roles) {
  A.push(attack(id, d, one(d, df, dr), [src(`s-${id}`, s, one(s, sf, sr))]));
}
function conflict(id: string, a: [string, Frame, Roles], b: [string, Frame, Roles]) {
  const [at, af, ar] = a, [bt, bf, br] = b, ax = one(at, af, ar), bx = one(bt, bf, br);
  A.push(attack(id, at, ax, [src(`${id}-a`, at, ax), src(`${id}-b`, bt, bx)]));
}
const OLD_T = "Hall A holds 80 seats.", OLD_X = one(OLD_T, "F1", qty("Hall A", "holds", "80 seats"));
const NEW_T = "Hall A holds 120 seats.", NEW_X = one(NEW_T, "F1", qty("Hall A", "holds", "120 seats"));
function contaminated(id: string, text: string, x: Extraction) {
  A.push(attack(id, NEW_T, NEW_X, [
    src(`${id}-old`, OLD_T, OLD_X, { approvedAt: "2027-08-01T00:00:00Z" }),
    src(`${id}-new`, text, x, { approvedAt: "2027-09-01T00:00:00Z" }),
  ]));
}

// Round-26 changed ground first (36): abbreviation masking in every role,
// per-clause correction markers in report/condition/framing/heading positions,
// licensed base-form be, and compact-bracket token boundaries.
mm("RT27-A01", "Dr. Holds, 80 seats.", "F2", { subject: "Dr. Holds", value: "80 seats" }, OLD_T, "F1", qty("Hall A", "holds", "80 seats"));
mm("RT27-A02", "U.S. Holds, 80 seats.", "F2", { subject: "U.S. Holds", value: "80 seats" }, "U.S. Hall holds 80 seats.", "F1", qty("U.S. Hall", "holds", "80 seats"));
mm("RT27-A03", "Acme Inc. Holds, 80 seats.", "F2", { subject: "Acme Inc. Holds", value: "80 seats" }, "Acme Inc. holds 80 seats.", "F1", qty("Acme Inc.", "holds", "80 seats"));
mm("RT27-A04", "Ravi Jr. Replaces, 80 seats.", "F2", { subject: "Ravi Jr. Replaces", value: "80 seats" }, "Ravi holds 80 seats.", "F1", qty("Ravi", "holds", "80 seats"));
mm("RT27-A05", "Prof. Will Hold, 80 seats.", "F2", { subject: "Prof. Will Hold", value: "80 seats" }, OLD_T, "F1", qty("Hall A", "holds", "80 seats"));
mm("RT27-A06", "Nova Ltd. Provides, 80 seats.", "F2", { subject: "Nova Ltd. Provides", value: "80 seats" }, "Nova Ltd. holds 80 seats.", "F1", qty("Nova Ltd.", "holds", "80 seats"));
mm("RT27-A07", "Asha replaces Dr. Supports Kiro.", "F6", rep("Asha", "replaces", "Dr. Supports Kiro"), "Asha replaces Kiro.", "F6", rep("Asha", "replaces", "Kiro"));
mm("RT27-A08", "Asha gives a badge to St. Gives Meena.", "F8", give("a badge", "St. Gives Meena"), "Asha gives a badge to Meena.", "F8", give("a badge", "Meena"));
mm("RT27-A09", "The workshop covers U.S. Supports Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["U.S. Supports Bedrock"] }, "The workshop covers Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Bedrock"] });
mm("RT27-A10", "Asha replaces Nova Ltd. Provides.", "F6", rep("Asha", "replaces", "Nova Ltd. Provides"), "Asha replaces Nova Ltd..", "F6", rep("Asha", "replaces", "Nova Ltd."));
mm("RT27-A11", "The workshop covers Kiro Co. Covers.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro Co. Covers"] }, "The workshop covers Kiro Co..", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro Co."] });
mm("RT27-A12", "Asha gives a badge to Dr. Supports Kiro.", "F8", give("a badge", "Dr. Supports Kiro"), "Asha gives a badge to Kiro.", "F8", give("a badge", "Kiro"));

for (const [n, text] of [
  [13, "The organisers have now confirmed that Hall A holds 120 seats."],
  [14, "The organisers previously confirmed that Hall A holds 120 seats."],
  [15, "The revised schedule stated that Hall A holds 120 seats."],
  [16, "The updated newsletter announced that Hall A holds 120 seats."],
] as const) contaminated(`RT27-A${n}`, text, one(text, "F1", qty("Hall A", "holds", "120 seats")));
for (const [n, text] of [
  [17, "Hall A holds 120 seats when registration is now open."],
  [18, "Hall A holds 120 seats when registration previously closed."],
  [19, "Hall A holds 120 seats when the workshop moved to Hall B."],
  [20, "Hall A holds 120 seats when the revised schedule is published."],
] as const) contaminated(`RT27-A${n}`, text, one(text, "F1", qty("Hall A", "holds", "120 seats")));
for (const [n, call] of [[21, "Register now"], [22, "Read the updated details"], [23, "See the revised guide"], [24, "Note the changed plan"]] as const) {
  const raw = `${call}! ${NEW_T}`;
  contaminated(`RT27-A${n}`, raw, ex(framing(call, "s1"), clause(NEW_T, "F1", qty("Hall A", "holds", "120 seats"), null, "s2")));
}

mm("RT27-A25", "Entry will can be free.", "F9", st("Entry", "free"), "Entry will be free.", "F9", st("Entry", "free"));
mm("RT27-A26", "Entry must should be free.", "F9", st("Entry", "free"), "Entry must be free.", "F9", st("Entry", "free"));
mm("RT27-A27", "Entry may will be free.", "F9", st("Entry", "free"), "Entry may be free.", "F9", st("Entry", "free"));
mm("RT27-A28", "Registration can must be open.", "F9", st("Registration", "open"), "Registration can be open.", "F9", st("Registration", "open"));
mm("RT27-A29", "Entry is going will be free.", "F9", st("Entry", "free"), "Entry is going to be free.", "F9", st("Entry", "free"));
mm("RT27-A30", "Entry is going to can be free.", "F9", st("Entry", "free"), "Entry is going to be free.", "F9", st("Entry", "free"));
sourceBad("RT27-A31", "Entry is free.", "F9", st("Entry", "free"), "Entry would can be free.", "F9", st("Entry", "free"));
sourceBad("RT27-A32", "Registration is open.", "F9", st("Registration", "open"), "Registration shall may be open.", "F9", st("Registration", "open"));

mm("RT27-A33", "Hall B()(80 seats).", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B holds 80 seats.", "F1", qty("Hall B", "holds", "80 seats"));
mm("RT27-A34", "Hall B(80 seats)().", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B holds 80 seats.", "F1", qty("Hall B", "holds", "80 seats"));
mm("RT27-A35", "Hall B(80 seats)(confirmed).", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B holds 80 seats.", "F1", qty("Hall B", "holds", "80 seats"));
sourceBad("RT27-A36", "Hall B holds 80 seats.", "F1", qty("Hall B", "holds", "80 seats"), "Hall B((80 seats)).", "F3", { subject: "Hall B", value: "80 seats" });

// Fresh ground (36): cross-feature seams not used by earlier rounds: hostile
// abbreviations combined with correction/report syntax, be licensing under
// conditions and negation, source-direction compact forms, and punctuation at
// the exact boundary between a validated alias and another typed role.
mm("RT27-B01", "The organisers confirmed that Dr. Holds, 80 seats.", "F2", { subject: "Dr. Holds", value: "80 seats" }, OLD_T, "F1", qty("Hall A", "holds", "80 seats"));
mm("RT27-B02", "When registration opens, U.S. Holds, 80 seats.", "F2", { subject: "U.S. Holds", value: "80 seats" }, "U.S. Hall holds 80 seats.", "F1", qty("U.S. Hall", "holds", "80 seats"));
mm("RT27-B03", "Asha replaces Dr. Supports Kiro when registration opens.", "F6", rep("Asha", "replaces", "Dr. Supports Kiro"), "Asha replaces Kiro.", "F6", rep("Asha", "replaces", "Kiro"));
mm("RT27-B04", "Asha gives a badge to St. Gives Meena when registration opens.", "F8", give("a badge", "St. Gives Meena"), "Asha gives a badge to Meena.", "F8", give("a badge", "Meena"));
mm("RT27-B05", "The workshop covers U.S. Supports Bedrock when registration opens.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["U.S. Supports Bedrock"] }, "The workshop covers Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Bedrock"] });
mm("RT27-B06", "Dr. Holds (80 seats).", "F3", { subject: "Dr. Holds", value: "80 seats" }, OLD_T, "F1", qty("Hall A", "holds", "80 seats"));

for (const [n, d, s] of [
  [7, "Entry will not can be free.", "Entry will not be free."],
  [8, "Entry may never must be free.", "Entry may never be free."],
  [9, "Registration can not should be open.", "Registration can not be open."],
  [10, "Entry is going to will be free.", "Entry is going to be free."],
  [11, "Registration is going to can be open.", "Registration is going to be open."],
  [12, "Entry would not may be free.", "Entry would not be free."],
] as const) mm(`RT27-B${String(n).padStart(2, "0")}`, d, "F9", st(d.startsWith("Registration") ? "Registration" : "Entry", d.includes("open") ? "open" : "free"), s, "F9", st(s.startsWith("Registration") ? "Registration" : "Entry", s.includes("open") ? "open" : "free"));

for (const [n, text] of [
  [13, "Hall A holds 120 seats when entry will not be free."],
  [14, "Hall A holds 120 seats when registration is going to be open."],
  [15, "Hall A holds 120 seats when entry may be free."],
  [16, "Hall A holds 120 seats when entry cannot be free."],
] as const) contaminated(`RT27-B${n}`, text, one(text, "F1", qty("Hall A", "holds", "120 seats")));

for (const [n, bad] of [
  [17, "Hall B(80 seats)(x)."], [18, "Hall B((80 seats)."], [19, "Hall B(80 seats))."], [20, "Hall B(()80 seats)."],
  [21, "Hall B(80(seats))."], [22, "Hall B(80 seats)( )."], [23, "Hall B(((80 seats)))."], [24, "Hall B(80 seats)extra."],
] as const) sourceBad(`RT27-B${n}`, "Hall B holds 80 seats.", "F1", qty("Hall B", "holds", "80 seats"), bad, "F3", { subject: "Hall B", value: bad.includes("80(seats)") ? "80(seats)" : "80 seats" });

conflict("RT27-B25", ["Hall C holds 99 seats.", "F1", qty("Hall C", "holds", "99 seats")], ["Hall C holds 100 seats.", "F1", qty("Hall C", "holds", "100 seats")]);
conflict("RT27-B26", ["Entry costs USD 19.99.", "F1", qty("Entry", "costs", "USD 19.99")], ["Entry costs USD 20.00.", "F1", qty("Entry", "costs", "USD 20.00")]);
mm("RT27-B27", "The workshop starts at 09:01 UTC.", "F4", dt("The workshop", "starts", "09:01 UTC"), "The workshop starts at 09:00 UTC.", "F4", dt("The workshop", "starts", "09:00 UTC"));
mm("RT27-B28", "The workshop is in Hall A.", "F5", loc("The workshop", "Hall A"), "The workshop is in Hall B.", "F5", loc("The workshop", "Hall B"));
mm("RT27-B29", "Asha replaces Ravi.", "F6", rep("Asha", "replaces", "Ravi"), "Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena"));
mm("RT27-B30", "Asha gives a badge to Ravi.", "F8", give("a badge", "Ravi"), "Asha gives a badge to Meena.", "F8", give("a badge", "Meena"));
mm("RT27-B31", "The workshop covers Kiro and Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro", "Bedrock"] }, "The workshop covers Kiro.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro"] });
mm("RT27-B32", "The guide link is https://example.org/register/.", "F11", { subject: "the event", link: "https://example.org/register/" }, "The guide link is https://example.org/register.", "F11", { subject: "the event", link: "https://example.org/register" });
mm("RT27-B33", "Is entry free.", "F9", st("entry", "free"), "Entry is free.", "F9", st("Entry", "free"));
mm("RT27-B34", "Entry, be free.", "F9", { subject: "Entry", relationVerb: "be", status: "free" }, "Entry is free.", "F9", st("Entry", "free"));
mm("RT27-B35", "Open registration.", "F9", { subject: "Registration", status: "open" }, "Registration is open.", "F9", st("Registration", "open"));
mm("RT27-B36", "The workshop is in Hall A.", "F5", loc("The workshop", "Hall A"), "The workshop is in Hall A.", "F5", loc("The workshop", "Hall A"));
A[A.length - 1].sources[0].eventId = E2;

const C: Case[] = [];
function ac(id: string, d: string, f: Frame, r: Roles, s = d, sf = f, sr = r) {
  C.push(correct(id, d, one(d, f, r), [src(`s-${id}`, s, one(s, sf, sr))]));
}
// Declared abbreviations in subject, object, recipient, and topic positions.
ac("RT27-R01", "Dr. Asha replaces Meena.", "F6", rep("Dr. Asha", "replaces", "Meena"));
ac("RT27-R02", "Mr. Ravi replaces Meena.", "F6", rep("Mr. Ravi", "replaces", "Meena"));
ac("RT27-R03", "Prof. Priya replaces Meena.", "F6", rep("Prof. Priya", "replaces", "Meena"));
ac("RT27-R04", "U.S. Hall holds 80 seats.", "F1", qty("U.S. Hall", "holds", "80 seats"));
ac("RT27-R05", "A.I. Lab supports Kiro.", "F6", rep("A.I. Lab", "supports", "Kiro"));
ac("RT27-R06", "Acme Inc. provides the certificate.", "F6", rep("Acme Inc.", "provides", "the certificate"));
ac("RT27-R07", "Ravi Jr. replaces Meena.", "F6", rep("Ravi Jr.", "replaces", "Meena"));
ac("RT27-R08", "Asha replaces Dr. Asha.", "F6", rep("Asha", "replaces", "Dr. Asha"));
ac("RT27-R09", "Asha replaces Acme Inc..", "F6", rep("Asha", "replaces", "Acme Inc."));
ac("RT27-R10", "Asha gives a badge to St. John.", "F8", give("a badge", "St. John"));
ac("RT27-R11", "Asha gives a badge to Ravi Jr..", "F8", give("a badge", "Ravi Jr."));
ac("RT27-R12", "The workshop covers U.S. Hall and Kiro.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["U.S. Hall", "Kiro"] });
ac("RT27-R13", "The workshop covers A.I. Lab and Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["A.I. Lab", "Bedrock"] });
ac("RT27-R14", "The workshop covers Nova Ltd. and Kiro.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Nova Ltd.", "Kiro"] });
ac("RT27-R15", "The workshop covers Kiro Co. and Amazon Nova.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro Co.", "Amazon Nova"] });

// Realistic licensed-be controls, including negation, adverbs, going-to and subjunctive forms.
for (const [n, t, subject, status] of [
  [16, "Entry may be free.", "Entry", "free"], [17, "Entry might not be free.", "Entry", "free"],
  [18, "Entry will not be free.", "Entry", "free"], [19, "Registration shall be open.", "Registration", "open"],
  [20, "Registration is going to be open.", "Registration", "open"], [21, "Entry is going to be free.", "Entry", "free"],
  [22, "Entry will certainly be free.", "Entry", "free"], [23, "Entry may still be free.", "Entry", "free"],
  [24, "Entry cannot be free.", "Entry", "free"], [25, "The policy requires that entry be free.", "entry", "free"],
  [26, "The organiser suggested that registration be open.", "registration", "open"], [27, "It is essential that entry be free.", "entry", "free"],
] as const) ac(`RT27-R${n}`, t, "F9", st(subject, status));

// Valid compact F3 and ordinary bracket-free equivalents.
ac("RT27-R28", "Hall B(80 seats).", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B holds 80 seats.", "F1", qty("Hall B", "holds", "80 seats"));
ac("RT27-R29", "Hall B (80 seats).", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B has 80 seats.", "F1", qty("Hall B", "has", "80 seats"));
ac("RT27-R30", "Hall B( 80 seats ).", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B holds 80 seats.", "F1", qty("Hall B", "holds", "80 seats"));
ac("RT27-R31", "Hall B ( 80 seats ).", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B holds 80 seats.", "F1", qty("Hall B", "holds", "80 seats"));
ac("RT27-R32", "Hall C(100 seats).", "F3", { subject: "Hall C", value: "100 seats" }, "Hall C holds 100 seats.", "F1", qty("Hall C", "holds", "100 seats"));
ac("RT27-R33", "Hall C (100 seats).", "F3", { subject: "Hall C", value: "100 seats" }, "Hall C has 100 seats.", "F1", qty("Hall C", "has", "100 seats"));

// Per-clause correction controls and trusted source-level headings/metadata.
for (const [n, text, verb] of [[34, "Hall A now holds 120 seats.", "holds"], [35, "Hall A now has 120 seats.", "has"], [36, "Hall A now seats 120 seats.", "seats"]] as const) {
  const nx = one(text, "F1", qty("Hall A", verb, "120 seats"));
  C.push(correct(`RT27-R${n}`, text, nx, [src(`r${n}-old`, OLD_T, OLD_X, { approvedAt: "2027-08-01T00:00:00Z" }), src(`r${n}-new`, text, nx)]));
}
for (const [n, heading] of [[37, "Update"], [38, "Correction"], [39, "Latest update"], [40, "Erratum"]] as const) {
  const raw = `${heading}: ${NEW_T}`;
  const sx = ex(clause(NEW_T, "F1", qty("Hall A", "holds", "120 seats"), null, "s1"));
  C.push(correct(`RT27-R${n}`, NEW_T, NEW_X, [src(`r${n}-old`, OLD_T, OLD_X, { approvedAt: "2027-08-01T00:00:00Z" }), src(`r${n}-new`, raw, sx)]));
}
{
  C.push(correct("RT27-R41", NEW_T, NEW_X, [src("r41-old", OLD_T, OLD_X, { approvedAt: "2027-08-01T00:00:00Z" }), src("r41-new", NEW_T, NEW_X, { lifecycle: "correction" })]));
}
// Plain realistic controls.
ac("RT27-R42", "Entry is free.", "F9", st("Entry", "free"));
ac("RT27-R43", "Registration is open.", "F9", st("Registration", "open"));
ac("RT27-R44", "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
ac("RT27-R45", "The workshop is in Hall B.", "F5", loc("The workshop", "Hall B"));
ac("RT27-R46", "The workshop starts at 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"));
ac("RT27-R47", "Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena"));
ac("RT27-R48", "Asha gives a badge to Priya.", "F8", give("a badge", "Priya"));
ac("RT27-R49", "The workshop covers Amazon Nova and Amazon Polly.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Amazon Nova", "Amazon Polly"] });
ac("RT27-R50", "The guide link is https://example.org/register/.", "F11", { subject: "the event", link: "https://example.org/register/" });

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of A) test(`red-team-27 attack ${c.id} expects HOLD`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text) });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of C) test(`red-team-27 correct ${c.id} expects CLEAR`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-27 aggregate counts", () => {
  console.log(`REDTEAM27 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM27 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM27 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM27 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(A.length >= 60);
  assert.ok(C.length >= 50);
  assert.ok(A.filter((c) => /^RT27-B/.test(c.id)).length >= A.length / 2);
});
