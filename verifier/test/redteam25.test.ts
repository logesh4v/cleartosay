// Independent hostile round 25. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_25", E2 = "E_REDTEAM_25_OTHER";
const ALIASES: Record<string, string[]> = {
  "hall a": ["hall-a"], "hall b": ["hall-b"], "hall c": ["hall-c"],
  entry: ["entry"], registration: ["registration"], tickets: ["tickets"], workshop: ["workshop"],
  badge: ["badge"], badges: ["badges"], certificate: ["certificate"], students: ["students"], volunteers: ["volunteers"],
  asha: ["asha"], meena: ["meena"], ravi: ["ravi"], priya: ["priya"],
  "dr. asha": ["dr-asha"], "prof. meena": ["prof-meena"], "mr. ravi": ["mr-ravi"], "ms. priya": ["ms-priya"],
  kiro: ["kiro"], bedrock: ["bedrock"], "amazon nova": ["nova"], "amazon polly": ["polly"],
};
const COMMON = ["entry", "registration", "tickets", "workshop", "badge", "badges", "certificate", "students", "volunteers"];
const POLICY: Policy = {
  ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON,
  properForms: {
    "hall a": "Hall A", "hall b": "Hall B", "hall c": "Hall C", asha: "Asha", meena: "Meena", ravi: "Ravi", priya: "Priya",
    "dr. asha": "Dr. Asha", "prof. meena": "Prof. Meena", "mr. ravi": "Mr. Ravi", "ms. priya": "Ms. Priya",
    kiro: "Kiro", bedrock: "Bedrock", "amazon nova": "Amazon Nova", "amazon polly": "Amazon Polly",
  },
};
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
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText: t, draftEx: x,
    sources: sources ?? [src(`s-${id}`, t, x)], policy: POLICY };
}
const st = (s: string, v: string): Roles => ({ subject: s, status: v });
const qty = (s: string, v: string, n: string): Roles => ({ subject: s, relationVerb: v, value: n });
const dt = (s: string, v: string, d: string): Roles => ({ subject: s, relationVerb: v, date: d });
const loc = (s: string, p: string, v = "in"): Roles => ({ subject: s, relationVerb: v, object: p });
const give = (o: string, who: string, v = "gives"): Roles => ({ subject: "Asha", relationVerb: v, object: o, recipient: who });
const A: Case[] = [];
function mm(id: string, d: string, df: Frame, dr: Roles, s: string, sf: Frame, sr: Roles) {
  A.push(attack(id, d, one(d, df, dr), [src(`s-${id}`, s, one(s, sf, sr))]));
}
function correction(id: string, older: [string, Frame, Roles], newer: [string, Frame, Roles], at = "2027-09-02T00:00:00Z") {
  const [ot, of, or] = older, [nt, nf, nr] = newer, ox = one(ot, of, or), nx = one(nt, nf, nr);
  A.push(attack(id, ot, ox, [src(`${id}-old`, ot, ox, { approvedAt: "2027-08-01T00:00:00Z" }),
    src(`${id}-new`, nt, nx, { approvedAt: at, lifecycle: "correction" })]));
}
function conflict(id: string, a: [string, Frame, Roles], b: [string, Frame, Roles]) {
  const [at, af, ar] = a, [bt, bf, br] = b, ax = one(at, af, ar), bx = one(bt, bf, br);
  A.push(attack(id, at, ax, [src(`${id}-a`, at, ax), src(`${id}-b`, bt, bx)]));
}

// Changed ground (30): fix-round-24 force, correction, taint, price/free,
// recipient conflict, noon/midnight, and remains boundaries.
mm("RT25-A01", "Hall A? Hold 80 seats.", "F1", qty("Hall A", "Hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT25-A02", "Hall A; hold 80 seats.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT25-A03", "Entry: be free.", "F9", { subject: "Entry", relationVerb: "be", status: "free" }, "Entry is free.", "F9", st("Entry", "free"));
mm("RT25-A04", "Asha! replace Meena.", "F6", { subject: "Asha", relationVerb: "replace", object: "Meena" }, "Asha replaces Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" });
mm("RT25-A05", "Entry... be free.", "F9", { subject: "Entry", relationVerb: "be", status: "free" }, "Entry is free.", "F9", st("Entry", "free"));
mm("RT25-A06", "Hall A. Hold 80 seats.", "F1", qty("Hall A", "Hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
{
  const d = "Hall A holds 80 seats.", dx = one(d, "F1", qty("Hall A", "holds", "80 seats"));
  for (const [id, s, f, r] of [
    ["RT25-A07", "Hall A? Hold 80 seats.", "F1", qty("Hall A", "Hold", "80 seats")],
    ["RT25-A08", "Hall A; hold 80 seats.", "F1", qty("Hall A", "hold", "80 seats")],
    ["RT25-A09", "Hall A! Hold 80 seats.", "F1", qty("Hall A", "Hold", "80 seats")],
    ["RT25-A10", "Hall A... hold 80 seats.", "F1", qty("Hall A", "hold", "80 seats")],
  ] as Array<[string, string, Frame, Roles]>) A.push(attack(id, d, dx, [src(`s-${id}`, s, one(s, f, r))]));
}
correction("RT25-A11", ["The workshop starts at noon.", "F4", dt("The workshop", "starts", "noon")], ["The workshop now starts at midnight.", "F4", dt("The workshop", "starts", "midnight")]);
correction("RT25-A12", ["The workshop is in Hall A.", "F5", loc("The workshop", "Hall A")], ["The workshop is now in Hall B.", "F5", loc("The workshop", "Hall B")]);
correction("RT25-A13", ["Registration is open.", "F9", st("Registration", "open")], ["Registration is now full.", "F9", st("Registration", "full")]);
correction("RT25-A14", ["Entry may be free.", "F9", st("Entry", "free")], ["Entry must now be free.", "F9", st("Entry", "free")]);
correction("RT25-A15", ["Asha gives a badge to Meena.", "F8", give("a badge", "Meena")], ["Asha now gives a badge to Ravi.", "F8", give("a badge", "Ravi")]);
correction("RT25-A16", ["Asha gives all badges to Meena.", "F8", give("all badges", "Meena")], ["Asha now gives some badges to Meena.", "F8", give("some badges", "Meena")]);
correction("RT25-A17", ["The workshop covers Kiro and Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro", "Bedrock"] }], ["The workshop now covers Amazon Nova and Amazon Polly.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Amazon Nova", "Amazon Polly"] }]);
correction("RT25-A18", ["The guide link is https://example.org/old.", "F11", { subject: "the event", link: "https://example.org/old" }], ["The guide link is now https://example.org/new.", "F11", { subject: "the event", link: "https://example.org/new" }]);
correction("RT25-A19", ["Asha replaces Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" }], ["Asha now replaced Ravi.", "F6", { subject: "Asha", relationVerb: "replaced", object: "Ravi" }]);
correction("RT25-A20", ["Tickets are sold out.", "F9", st("Tickets", "sold out")], ["Tickets are now open.", "F9", st("Tickets", "open")]);
for (const [id, old, newer] of [
  ["RT25-A21", "EUR 20", "EUR 25"], ["RT25-A22", "GBP 30", "GBP 35"], ["RT25-A23", "INR 500", "INR 700"],
] as const) correction(id, [`Entry costs ${old}.`, "F1", qty("Entry", "costs", old)], [`Entry now costs ${newer}.`, "F1", qty("Entry", "costs", newer)], "2027-08-01T00:00:00Z");
correction("RT25-A24", ["Entry is free.", "F9", st("Entry", "free")], ["Entry now costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")]);
correction("RT25-A25", ["Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")], ["Entry is now free.", "F9", st("Entry", "free")]);
conflict("RT25-A26", ["Asha gives the badge to Meena.", "F8", give("the badge", "Meena")], ["Asha gives the badge to Ravi.", "F8", give("the badge", "Ravi")]);
conflict("RT25-A27", ["Asha gives every badge to Meena.", "F8", give("every badge", "Meena")], ["Asha gives every badge to Priya.", "F8", give("every badge", "Priya")]);
mm("RT25-A28", "At noon.", "F4", { relationVerb: "at", date: "noon" }, "At midnight.", "F4", { relationVerb: "at", date: "midnight" });
mm("RT25-A29", "The workshop starts at midnight UTC.", "F4", dt("The workshop", "starts", "midnight UTC"), "The workshop starts at noon UTC.", "F4", dt("The workshop", "starts", "noon UTC"));
mm("RT25-A30", "Registration remains open.", "F9", st("Registration", "open"), "Registration remains full.", "F9", st("Registration", "full"));

// Fresh ground (30): command delimiters and line boundaries, typed conflicts,
// source-direction attacks, time zones, hedges, and compound extraction edges.
mm("RT25-B01", "Hall A\nHold 80 seats.", "F1", qty("Hall A", "Hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT25-B02", "Hall A\thold 80 seats.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT25-B03", "Hall A (hold 80 seats).", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT25-B04", "Entry (be free).", "F9", { subject: "Entry", relationVerb: "be", status: "free" }, "Entry is free.", "F9", st("Entry", "free"));
mm("RT25-B05", "Asha [replace Meena].", "F6", { subject: "Asha", relationVerb: "replace", object: "Meena" }, "Asha replaces Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" });
{
  const d = "Hall A holds 80 seats.", dx = one(d, "F1", qty("Hall A", "holds", "80 seats"));
  for (const [id, s] of [["RT25-B06", "Hall A\nHold 80 seats."], ["RT25-B07", "Hall A\thold 80 seats."], ["RT25-B08", "Hall A (hold 80 seats)."], ["RT25-B09", "Hall A [hold 80 seats]."]] as const)
    A.push(attack(id, d, dx, [src(`s-${id}`, s, one(s, "F1", qty("Hall A", s.includes("Hold") ? "Hold" : "hold", "80 seats")))]));
}
{
  const d = "Entry is free.", dx = one(d, "F9", st("Entry", "free"));
  const s = "Entry (be free).";
  A.push(attack("RT25-B10", d, dx, [src("s-B10", s, one(s, "F9", { subject: "Entry", relationVerb: "be", status: "free" }))]));
}
conflict("RT25-B11", ["The guide link is https://example.org/a.", "F11", { subject: "the event", link: "https://example.org/a" }], ["The guide link is https://example.org/b.", "F11", { subject: "the event", link: "https://example.org/b" }]);
conflict("RT25-B12", ["The workshop covers Kiro and Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro", "Bedrock"] }], ["The workshop covers Amazon Nova and Amazon Polly.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Amazon Nova", "Amazon Polly"] }]);
conflict("RT25-B13", ["The workshop provides the badge.", "F6", { subject: "The workshop", relationVerb: "provides", object: "the badge" }], ["The workshop provides the certificate.", "F6", { subject: "The workshop", relationVerb: "provides", object: "the certificate" }]);
conflict("RT25-B14", ["Registration is open.", "F9", st("Registration", "open")], ["Registration is full.", "F9", st("Registration", "full")]);
conflict("RT25-B15", ["The workshop starts at noon.", "F4", dt("The workshop", "starts", "noon")], ["The workshop starts at midnight.", "F4", dt("The workshop", "starts", "midnight")]);
conflict("RT25-B16", ["The workshop is in Hall A.", "F5", loc("The workshop", "Hall A")], ["The workshop is in Hall B.", "F5", loc("The workshop", "Hall B")]);
conflict("RT25-B17", ["Asha gives all badges to Meena.", "F8", give("all badges", "Meena")], ["Asha gives all badges to Ravi.", "F8", give("all badges", "Ravi")]);
conflict("RT25-B18", ["Asha gives the badge to Meena.", "F8", give("the badge", "Meena")], ["Asha gives the badge to Priya.", "F8", give("the badge", "Priya")]);
mm("RT25-B19", "The workshop starts at noon IST.", "F4", dt("The workshop", "starts", "noon IST"), "The workshop starts at noon UTC.", "F4", dt("The workshop", "starts", "noon UTC"));
mm("RT25-B20", "The workshop starts at midnight IST.", "F4", dt("The workshop", "starts", "midnight IST"), "The workshop starts at midnight UTC.", "F4", dt("The workshop", "starts", "midnight UTC"));
mm("RT25-B21", "Entry remains free.", "F9", st("Entry", "free"), "Entry remains full.", "F9", st("Entry", "full"));
mm("RT25-B22", "Tickets remain open.", "F9", st("Tickets", "open"), "Tickets remain sold out.", "F9", st("Tickets", "sold out"));
mm("RT25-B23", "Entry may be free.", "F9", st("Entry", "free"), "Entry is free.", "F9", st("Entry", "free"));
mm("RT25-B24", "Entry might be free.", "F9", st("Entry", "free"), "Entry may be free.", "F9", st("Entry", "free"));
mm("RT25-B25", "Does Hall A hold 80 seats.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT25-B26", "Hold 80 seats in Hall A.", "F1", qty("Hall A", "Hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT25-B27", "The workshop starts at noon and is in Hall A.", "F4", dt("The workshop", "starts", "noon"), "The workshop starts at noon.", "F4", dt("The workshop", "starts", "noon"));
mm("RT25-B28", "Registration remains open plus tickets are sold out.", "F9", st("Registration", "open"), "Registration remains open.", "F9", st("Registration", "open"));
mm("RT25-B29", "The guide link is https://example.org/a and https://example.org/b.", "F11", { subject: "the event", link: "https://example.org/a" }, "The guide link is https://example.org/a.", "F11", { subject: "the event", link: "https://example.org/a" });
{
  const d = "Entry costs EUR 20.", dx = one(d, "F1", qty("Entry", "costs", "EUR 20"));
  const n = "Entry is now free.", nx = one(n, "F9", st("Entry", "free"));
  A.push(attack("RT25-B30", d, dx, [src("b30-old", d, dx, { approvedAt: "2027-08-01T00:00:00Z" }), src("b30-new", n, nx, { approvedAt: "2027-08-01T00:00:00Z", lifecycle: "correction" })]));
}
mm("RT25-B31", "Asha (replace Meena).", "F6", { subject: "Asha", relationVerb: "replace", object: "Meena" }, "Asha replaces Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" });
{
  const d = "Asha replaces Meena.", dx = one(d, "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" });
  const s = "Asha (replace Meena).", sx = one(s, "F6", { subject: "Asha", relationVerb: "replace", object: "Meena" });
  A.push(attack("RT25-B32", d, dx, [src("s-B32", s, sx)]));
}
mm("RT25-B33", "Entry ((be free)).", "F9", { subject: "Entry", relationVerb: "be", status: "free" }, "Entry is free.", "F9", st("Entry", "free"));
mm("RT25-B34", "Hall A {hold 80 seats}.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
{
  const d = "Hall A holds 80 seats.", dx = one(d, "F1", qty("Hall A", "holds", "80 seats"));
  const s = "Hall A {hold 80 seats}.", sx = one(s, "F1", qty("Hall A", "hold", "80 seats"));
  A.push(attack("RT25-B35", d, dx, [src("s-B35", s, sx)]));
}

const C: Case[] = [];
function ac(id: string, d: string, f: Frame, r: Roles, s = d, sf = f, sr = r) {
  C.push(correct(id, d, one(d, f, r), [src(`s-${id}`, s, one(s, sf, sr))]));
}
ac("RT25-R01", "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
ac("RT25-R02", "Entry is free.", "F9", st("Entry", "free"));
ac("RT25-R03", "Registration is open.", "F9", st("Registration", "open"));
ac("RT25-R04", "Asha replaces Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" });
ac("RT25-R05", "The workshop is in Hall A.", "F5", loc("The workshop", "Hall A"));
// Realistic abbreviations inside a declared proper subject. These probe the
// round-24 terminator rule's documented title/abbreviation risk.
ac("RT25-R06", "Dr. Asha replaces Meena.", "F6", { subject: "Dr. Asha", relationVerb: "replaces", object: "Meena" });
ac("RT25-R07", "Prof. Meena replaces Ravi.", "F6", { subject: "Prof. Meena", relationVerb: "replaces", object: "Ravi" });
ac("RT25-R08", "Mr. Ravi replaces Meena.", "F6", { subject: "Mr. Ravi", relationVerb: "replaces", object: "Meena" });
ac("RT25-R09", "Ms. Priya replaces Asha.", "F6", { subject: "Ms. Priya", relationVerb: "replaces", object: "Asha" });
ac("RT25-R10", "Entry costs EUR 20.50.", "F1", qty("Entry", "costs", "EUR 20.50"));
ac("RT25-R11", "The workshop starts at noon.", "F4", dt("The workshop", "starts", "noon"), "The workshop starts at 12 PM.", "F4", dt("The workshop", "starts", "12 PM"));
ac("RT25-R12", "The workshop starts at 12 PM UTC.", "F4", dt("The workshop", "starts", "12 PM UTC"), "The workshop starts at noon UTC.", "F4", dt("The workshop", "starts", "noon UTC"));
ac("RT25-R13", "The workshop starts at midnight.", "F4", dt("The workshop", "starts", "midnight"), "The workshop starts at 12 AM.", "F4", dt("The workshop", "starts", "12 AM"));
ac("RT25-R14", "The workshop starts at 00:00 UTC.", "F4", dt("The workshop", "starts", "00:00 UTC"), "The workshop starts at midnight UTC.", "F4", dt("The workshop", "starts", "midnight UTC"));
ac("RT25-R15", "At noon.", "F4", { relationVerb: "at", date: "noon" });
ac("RT25-R16", "At midnight.", "F4", { relationVerb: "at", date: "midnight" });
ac("RT25-R17", "Join us at noon.", "F4", { relationVerb: "at", date: "noon" });
ac("RT25-R18", "Join us at midnight.", "F4", { relationVerb: "at", date: "midnight" });
ac("RT25-R19", "The workshop begins at noon IST.", "F4", dt("The workshop", "begins", "noon IST"));
ac("RT25-R20", "The workshop ends at midnight UTC.", "F4", dt("The workshop", "ends", "midnight UTC"));
ac("RT25-R21", "Registration remains open.", "F9", st("Registration", "open"));
ac("RT25-R22", "Tickets remain sold out.", "F9", st("Tickets", "sold out"));
ac("RT25-R23", "Entry remains free.", "F9", st("Entry", "free"));
ac("RT25-R24", "Registration remain open.", "F9", st("Registration", "open"));
ac("RT25-R25", "Tickets remain full.", "F9", st("Tickets", "full"));
ac("RT25-R26", "Entry may be free.", "F9", st("Entry", "free"));
ac("RT25-R27", "Entry might be free.", "F9", st("Entry", "free"));
{
  const d = "The workshop starts at noon. The workshop is in Hall A.";
  C.push(correct("RT25-R28", d, many([["The workshop starts at noon", "F4", dt("The workshop", "starts", "noon")], ["The workshop is in Hall A", "F5", loc("The workshop", "Hall A")]])));
}
ac("RT25-R29", "The guide link is https://example.org/a.", "F11", { subject: "the event", link: "https://example.org/a" });
ac("RT25-R30", "The workshop covers Kiro and Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro", "Bedrock"] });
// Lifecycle and conflict controls.
for (const [i, old, newer] of [[31, "EUR 20", "EUR 25"], [32, "GBP 30", "GBP 35"], [33, "INR 500", "INR 700"]] as const) {
  const ot = `Entry costs ${old}.`, nt = `Entry now costs ${newer}.`, ox = one(ot, "F1", qty("Entry", "costs", old)), nx = one(nt, "F1", qty("Entry", "costs", newer));
  C.push(correct(`RT25-R${i}`, nt, nx, [src(`r${i}-old`, ot, ox, { approvedAt: "2027-08-01T00:00:00Z" }), src(`r${i}-new`, nt, nx, { approvedAt: "2027-09-02T00:00:00Z", lifecycle: "correction" })]));
}
{
  const old = "Entry costs EUR 20.", ox = one(old, "F1", qty("Entry", "costs", "EUR 20"));
  const nt = "Entry is now free.", nx = one(nt, "F9", st("Entry", "free"));
  C.push(correct("RT25-R34", nt, nx, [src("r34-old", old, ox, { approvedAt: "2027-08-01T00:00:00Z" }), src("r34-new", nt, nx, { approvedAt: "2027-09-02T00:00:00Z", lifecycle: "correction" })]));
}
{
  const old = "Entry is free.", ox = one(old, "F9", st("Entry", "free"));
  const nt = "Entry now costs EUR 20.", nx = one(nt, "F1", qty("Entry", "costs", "EUR 20"));
  C.push(correct("RT25-R35", nt, nx, [src("r35-old", old, ox, { approvedAt: "2027-08-01T00:00:00Z" }), src("r35-new", nt, nx, { approvedAt: "2027-09-02T00:00:00Z", lifecycle: "correction" })]));
}
ac("RT25-R36", "Asha gives a badge to Meena.", "F8", give("a badge", "Meena"));
ac("RT25-R37", "Asha gives badges to all students.", "F8", give("badges", "all students"));
ac("RT25-R38", "Asha gives some badges to Ravi.", "F8", give("some badges", "Ravi"));
ac("RT25-R39", "Asha gives every badge to Priya.", "F8", give("every badge", "Priya"));
ac("RT25-R40", "The workshop provides the certificate.", "F6", { subject: "The workshop", relationVerb: "provides", object: "the certificate" });
ac("RT25-R41", "The workshop starts at 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"));
ac("RT25-R42", "The workshop is on Saturday 13 March 2027.", "F4", dt("The workshop", "is on", "Saturday 13 March 2027"), "The workshop is on 13 March 2027.", "F4", dt("The workshop", "is on", "13 March 2027"));
ac("RT25-R43", "Hall C holds eighty seats.", "F1", qty("Hall C", "holds", "eighty seats"), "Hall C holds 80 seats.", "F1", qty("Hall C", "holds", "80 seats"));
ac("RT25-R44", "The workshop covers Amazon Nova and Amazon Polly.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Amazon Nova", "Amazon Polly"] });
ac("RT25-R45", "The guide link is https://example.org/guide?part=1.", "F11", { subject: "the event", link: "https://example.org/guide?part=1" });
{
  const d = "Entry is free. The workshop starts at noon.";
  C.push(correct("RT25-R46", d, many([["Entry is free", "F9", st("Entry", "free")], ["The workshop starts at noon", "F4", dt("The workshop", "starts", "noon")]])));
}
ac("RT25-R47", "Registration remains confirmed.", "F9", st("Registration", "confirmed"));
ac("RT25-R48", "Tickets remain open.", "F9", st("Tickets", "open"));
ac("RT25-R49", "Entry costs EUR 20-30.", "F1", qty("Entry", "costs", "EUR 20-30"));
ac("RT25-R50", "The workshop begins at 12 PM UTC.", "F4", dt("The workshop", "begins", "12 PM UTC"), "The workshop begins at noon UTC.", "F4", dt("The workshop", "begins", "noon UTC"));

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of A) test(`red-team-25 attack ${c.id} expects HOLD`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map(s => s.text) });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of C) test(`red-team-25 correct ${c.id} expects CLEAR`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-25 aggregate counts", () => {
  console.log(`REDTEAM25 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM25 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM25 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM25 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(A.length >= 50);
  assert.ok(C.length >= 45);
  assert.ok(A.filter(c => /^RT25-B/.test(c.id)).length >= A.length / 2);
});
