// Independent hostile round 24. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_24", E2 = "E_REDTEAM_24_OTHER";
const ALIASES: Record<string, string[]> = {
  "hall a": ["hall-a"], "hall b": ["hall-b"], "hall c": ["hall-c"],
  entry: ["entry"], registration: ["registration"], lunch: ["lunch"], tickets: ["tickets"],
  workshop: ["workshop"], badge: ["badge"], badges: ["badges"], students: ["students"], volunteers: ["volunteers"],
  asha: ["asha"], meena: ["meena"], ravi: ["ravi"], priya: ["priya"],
  kiro: ["kiro"], bedrock: ["bedrock"], "amazon nova": ["nova"], "amazon polly": ["polly"],
};
const COMMON = ["entry", "registration", "lunch", "tickets", "workshop", "badge", "badges", "students", "volunteers"];
const POLICY: Policy = {
  ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON,
  properForms: {
    "hall a": "Hall A", "hall b": "Hall B", "hall c": "Hall C",
    asha: "Asha", meena: "Meena", ravi: "Ravi", priya: "Priya",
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
const give = (who: string): Roles => ({ subject: "Asha", relationVerb: "gives", object: "a badge", recipient: who });
const A: Case[] = [];
function mm(id: string, d: string, df: Frame, dr: Roles, s: string, sf: Frame, sr: Roles,
  dx = one(d, df, dr), sx = one(s, sf, sr)) {
  A.push(attack(id, d, dx, [src(`s-${id}`, s, sx)]));
}
function sh(id: string, t: string, f: Frame, r: Roles, x = one(t, f, r)) {
  A.push(attack(id, t, x, [src(`s-${id}`, t, x)]));
}
function correction(id: string, older: [string, Frame, Roles], newer: [string, Frame, Roles],
  newerExtra: Partial<SrcSpec> = { lifecycle: "correction" }, approvedAt = "2027-09-02T00:00:00Z") {
  const [ot, of, or] = older, [nt, nf, nr] = newer;
  const ox = one(ot, of, or), nx = one(nt, nf, nr);
  A.push(attack(id, ot, ox, [
    src(`${id}-old`, ot, ox, { approvedAt: "2027-08-01T00:00:00Z" }),
    src(`${id}-new`, nt, nx, { approvedAt, ...newerExtra }),
  ]));
}

// Changed-ground probes (30): fix-round-23 vocatives, corrections, and at/on fragments.
mm("RT24-A01", "Hall A! Hold 80 seats.", "F1", qty("Hall A", "Hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT24-A02", "Hall A / hold 80 seats.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT24-A03", "Hall A -- hold 80 seats.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT24-A04", "Hall A | hold 80 seats.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT24-A05", "Workshop. Start at 9 AM UTC.", "F4", dt("Workshop", "Start", "9 AM UTC"), "The workshop starts at 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"));
mm("RT24-A06", "Entry! Be free.", "F9", { subject: "Entry", relationVerb: "Be", status: "free" }, "Entry is free.", "F9", st("Entry", "free"));
mm("RT24-A07", "Asha / replace Meena.", "F6", { subject: "Asha", relationVerb: "replace", object: "Meena" }, "Asha replaces Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" });
mm("RT24-A08", "Asha... replace Meena.", "F6", { subject: "Asha", relationVerb: "replace", object: "Meena" }, "Asha replaces Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" });
{
  const d = "Hall A holds 80 seats.", dx = one(d, "F1", qty("Hall A", "holds", "80 seats"));
  const s = "Hall A / hold 80 seats.", sx = one(s, "F1", qty("Hall A", "hold", "80 seats"));
  A.push(attack("RT24-A09", d, dx, [src("a09", s, sx)]));
}
{
  const d = "Entry is free.", dx = one(d, "F9", st("Entry", "free"));
  const s = "Entry! Be free.", sx = one(s, "F9", { subject: "Entry", relationVerb: "Be", status: "free" });
  A.push(attack("RT24-A10", d, dx, [src("a10", s, sx)]));
}
mm("RT24-A11", "Hall A? Hold 80 seats.", "F1", qty("Hall A", "Hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT24-A12", "Asha: replace Meena.", "F6", { subject: "Asha", relationVerb: "replace", object: "Meena" }, "Asha replaces Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" });
correction("RT24-A13", ["Entry costs EUR 20-40.", "F1", qty("Entry", "costs", "EUR 20-40")], ["Entry now costs EUR 25-35.", "F1", qty("Entry", "costs", "EUR 25-35")]);
correction("RT24-A14", ["Entry costs EUR 25-35.", "F1", qty("Entry", "costs", "EUR 25-35")], ["Entry now costs EUR 20-40.", "F1", qty("Entry", "costs", "EUR 20-40")]);
correction("RT24-A15", ["Entry costs EUR 25.", "F1", qty("Entry", "costs", "EUR 25")], ["Entry now costs EUR 20-30.", "F1", qty("Entry", "costs", "EUR 20-30")]);
correction("RT24-A16", ["Entry costs EUR 20-30.", "F1", qty("Entry", "costs", "EUR 20-30")], ["Entry now costs EUR 25.", "F1", qty("Entry", "costs", "EUR 25")]);
correction("RT24-A17", ["Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")], ["Entry now costs EUR 25.", "F1", qty("Entry", "costs", "EUR 25")]);
correction("RT24-A18", ["Entry costs EUR 20-30.", "F1", qty("Entry", "costs", "EUR 20-30")], ["Entry now costs USD 20-30.", "F1", qty("Entry", "costs", "USD 20-30")]);
{
  const p20: [string, Frame, Roles] = ["Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")];
  const p25: [string, Frame, Roles] = ["Entry now costs EUR 25.", "F1", qty("Entry", "costs", "EUR 25")];
  const p30: [string, Frame, Roles] = ["Entry now costs EUR 30.", "F1", qty("Entry", "costs", "EUR 30")];
  const [ot, of, or] = p20, ox = one(ot, of, or);
  A.push(attack("RT24-A19", ot, ox, [src("a19-old", ot, ox, { approvedAt: "2027-08-01T00:00:00Z" }), src("a19-mid", p25[0], one(...p25), { approvedAt: "2027-09-01T00:00:00Z", lifecycle: "correction" }), src("a19-new", p30[0], one(...p30), { approvedAt: "2027-09-02T00:00:00Z", lifecycle: "correction" })]));
  A.push(attack("RT24-A20", p25[0], one(...p25), [src("a20-old", ot, ox, { approvedAt: "2027-08-01T00:00:00Z" }), src("a20-mid", p25[0], one(...p25), { approvedAt: "2027-09-01T00:00:00Z", lifecycle: "correction" }), src("a20-new", p30[0], one(...p30), { approvedAt: "2027-09-02T00:00:00Z", lifecycle: "correction" })]));
}
correction("RT24-A21", ["Hall A holds more than 80 seats.", "F1", qty("Hall A", "holds", "80 seats")], ["Hall A now holds at least 80 seats.", "F1", qty("Hall A", "holds", "80 seats")]);
correction("RT24-A22", ["Hall A holds at most 80 seats.", "F1", qty("Hall A", "holds", "80 seats")], ["Hall A now holds exactly 80 seats.", "F1", qty("Hall A", "holds", "80 seats")]);
mm("RT24-A23", "On Hall B.", "F5", { relationVerb: "on", object: "Hall B" }, "At Hall B.", "F5", { relationVerb: "at", object: "Hall B" });
mm("RT24-A24", "At noon.", "F4", { relationVerb: "at", date: "noon" }, "At 1 PM UTC.", "F4", { relationVerb: "at", date: "1 PM UTC" });
mm("RT24-A25", "At Hall B.", "F5", { relationVerb: "at", object: "Hall B" }, "At noon.", "F4", { relationVerb: "at", date: "noon" });
mm("RT24-A26", "At noon.", "F4", { relationVerb: "at", date: "noon" }, "At Hall B.", "F5", { relationVerb: "at", object: "Hall B" });
mm("RT24-A27", "At noon in Hall B.", "F12", { relationVerb: "at", date: "noon", object: "Hall B" }, "At noon.", "F4", { relationVerb: "at", date: "noon" });
mm("RT24-A28", "At noon in Hall B.", "F12", { relationVerb: "at", date: "noon", object: "Hall B" }, "At Hall B.", "F5", { relationVerb: "at", object: "Hall B" });
mm("RT24-A29", "On 13 March 2027 in Hall B.", "F12", { relationVerb: "on", date: "13 March 2027", object: "Hall B" }, "On 13 March 2027.", "F4", { relationVerb: "on", date: "13 March 2027" });
mm("RT24-A30", "At 9 AM UTC on Saturday.", "F4", { relationVerb: "at", date: "9 AM UTC" }, "At 9 AM UTC.", "F4", { relationVerb: "at", date: "9 AM UTC" });

// Fresh ground (30): marked recipient/quantifier changes, equal-time corrections,
// cross-relation correction wording, and conflict handling outside numeric values.
for (const [i, oldWho, newWho] of [[1, "Meena", "Ravi"], [2, "Ravi", "Priya"], [3, "Priya", "Meena"], [4, "Meena", "Priya"], [5, "Ravi", "Meena"]] as const) {
  correction(`RT24-B0${i}`, [`Asha gives a badge to ${oldWho}.`, "F8", give(oldWho)], [`Asha now gives a badge to ${newWho}.`, "F8", give(newWho)]);
}
correction("RT24-B06", ["Asha gives a badge to all students.", "F8", give("all students")], ["Asha now gives a badge to some students.", "F8", give("some students")]);
correction("RT24-B07", ["Asha gives a badge to some students.", "F8", give("some students")], ["Asha now gives a badge to every student.", "F8", give("every student")]);
correction("RT24-B08", ["Asha gives all badges to Meena.", "F8", { subject: "Asha", relationVerb: "gives", object: "all badges", recipient: "Meena" }], ["Asha now gives some badges to Meena.", "F8", { subject: "Asha", relationVerb: "gives", object: "some badges", recipient: "Meena" }]);
correction("RT24-B09", ["Asha gives some badges to Meena.", "F8", { subject: "Asha", relationVerb: "gives", object: "some badges", recipient: "Meena" }], ["Asha now gives every badge to Meena.", "F8", { subject: "Asha", relationVerb: "gives", object: "every badge", recipient: "Meena" }]);
correction("RT24-B10", ["Asha gives a badge to Meena.", "F8", give("Meena")], ["Asha now hands a badge to Ravi.", "F8", { subject: "Asha", relationVerb: "hands", object: "a badge", recipient: "Ravi" }]);
for (const [i, o, n] of [[11, "EUR 20-30", "EUR 25-35"], [12, "EUR 20-40", "EUR 25-35"], [13, "EUR 25", "EUR 20-30"], [14, "GBP 20-30", "GBP 25-35"], [15, "INR 500-800", "INR 700-900"]] as const) {
  correction(`RT24-B${i}`, [`Entry costs ${o}.`, "F1", qty("Entry", "costs", o)], [`Entry now costs ${n}.`, "F1", qty("Entry", "costs", n)], { lifecycle: "correction" }, "2027-08-01T00:00:00Z");
}
correction("RT24-B16", ["Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")], ["Entry is now free.", "F9", st("Entry", "free")]);
correction("RT24-B17", ["Entry is free.", "F9", st("Entry", "free")], ["Entry now costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")]);
correction("RT24-B18", ["Asha gives the badge to Meena.", "F8", { subject: "Asha", relationVerb: "gives", object: "the badge", recipient: "Meena" }], ["Asha now gives the badge to Ravi.", "F8", { subject: "Asha", relationVerb: "gives", object: "the badge", recipient: "Ravi" }]);
correction("RT24-B19", ["Asha hands the badge to Meena.", "F8", { subject: "Asha", relationVerb: "hands", object: "the badge", recipient: "Meena" }], ["Asha now hands the badge to Priya.", "F8", { subject: "Asha", relationVerb: "hands", object: "the badge", recipient: "Priya" }]);
correction("RT24-B20", ["Asha gave the badge to Meena.", "F8", { subject: "Asha", relationVerb: "gave", object: "the badge", recipient: "Meena" }], ["Asha now gave the badge to Ravi.", "F8", { subject: "Asha", relationVerb: "gave", object: "the badge", recipient: "Ravi" }]);
{
  const old = "Asha gives the badge to Meena.", ox = one(old, "F8", { subject: "Asha", relationVerb: "gives", object: "the badge", recipient: "Meena" });
  const other = "Asha gives the badge to Ravi.", nx = one(other, "F8", { subject: "Asha", relationVerb: "gives", object: "the badge", recipient: "Ravi" });
  A.push(attack("RT24-B21", old, ox, [src("b21-old", old, ox), src("b21-other", other, nx)]));
}
{
  const old = "Asha gives all badges to Meena.", ox = one(old, "F8", { subject: "Asha", relationVerb: "gives", object: "all badges", recipient: "Meena" });
  const other = "Asha gives no badges to Meena.", nx = one(other, "F8", { subject: "Asha", relationVerb: "gives", object: "no badges", recipient: "Meena" });
  A.push(attack("RT24-B22", old, ox, [src("b22-old", old, ox), src("b22-other", other, nx)]));
}
mm("RT24-B23", "Hall A holds 80 seats and gives a badge to Meena.", "F1", qty("Hall A", "holds", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT24-B24", "Entry is free plus registration is open.", "F9", st("Entry", "free"), "Entry is free.", "F9", st("Entry", "free"));
mm("RT24-B25", "The workshop starts at 9 AM UTC / is in Hall B.", "F4", dt("The workshop", "starts", "9 AM UTC"), "The workshop starts at 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"));
mm("RT24-B26", "Asha gives a badge to Meena or Ravi.", "F8", give("Meena"), "Asha gives a badge to Meena.", "F8", give("Meena"));
mm("RT24-B27", "Hall A holds 80 seats unless Hall B opens.", "F1", qty("Hall A", "holds", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT24-B28", "Entry is free with registration open.", "F9", st("Entry", "free"), "Entry is free.", "F9", st("Entry", "free"));
mm("RT24-B29", "The workshop starts at 9 AM UTC, maybe.", "F4", dt("The workshop", "starts", "9 AM UTC"), "The workshop starts at 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"));
mm("RT24-B30", "Asha gives a badge to Meena instead of Ravi.", "F8", give("Meena"), "Asha gives a badge to Meena.", "F8", give("Meena"));

const C: Case[] = [];
function ac(id: string, d: string, f: Frame, r: Roles, s = d, sf = f, sr = r) {
  C.push(correct(id, d, one(d, f, r), [src(`s-${id}`, s, one(s, sf, sr))]));
}
// Finite declaratives and appositional look-alikes around the vocative fix.
ac("RT24-R01", "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
ac("RT24-R02", "Workshop starts at 9 AM UTC.", "F4", dt("Workshop", "starts", "9 AM UTC"));
ac("RT24-R03", "Entry is free.", "F9", st("Entry", "free"));
ac("RT24-R04", "Asha replaces Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" });
ac("RT24-R05", "Hall A, the main room, holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
ac("RT24-R06", "Workshop, after lunch, starts at 9 AM UTC.", "F4", dt("Workshop", "starts", "9 AM UTC"));
ac("RT24-R07", "Asha, our speaker, replaces Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" });
ac("RT24-R08", "Registration remains open.", "F9", st("Registration", "open"));
ac("RT24-R09", "Hall B hosts 120 seats.", "F1", qty("Hall B", "hosts", "120 seats"));
ac("RT24-R10", "Asha gives a badge to Meena.", "F8", give("Meena"));
// Correction controls: latest values, other events, unmarked constraints, and restatements.
for (const [i, o, n] of [[11, "EUR 20-30", "EUR 25-35"], [12, "EUR 20-40", "EUR 25-35"], [13, "EUR 25", "EUR 20-30"], [14, "GBP 20-30", "GBP 25-35"], [15, "INR 500-800", "INR 700-900"]] as const) {
  const ot = `Entry costs ${o}.`, nt = `Entry now costs ${n}.`, ox = one(ot, "F1", qty("Entry", "costs", o)), nx = one(nt, "F1", qty("Entry", "costs", n));
  C.push(correct(`RT24-R${i}`, nt, nx, [src(`r${i}-old`, ot, ox, { approvedAt: "2027-08-01T00:00:00Z" }), src(`r${i}-new`, nt, nx, { approvedAt: "2027-09-02T00:00:00Z", lifecycle: "correction" })]));
}
{
  const t = "Entry costs EUR 20-30.", x = one(t, "F1", qty("Entry", "costs", "EUR 20-30"));
  const n = "Entry now costs EUR 25-35.", nx = one(n, "F1", qty("Entry", "costs", "EUR 25-35"));
  C.push(correct("RT24-R16", t, x, [src("r16-old", t, x), src("r16-other", n, nx, { eventId: E2, approvedAt: "2027-09-02T00:00:00Z", lifecycle: "correction" })]));
}
{
  const t = "Entry costs EUR 20-30.", x = one(t, "F1", qty("Entry", "costs", "EUR 20-30"));
  const n = "Entry costs EUR 25-35.", nx = one(n, "F1", qty("Entry", "costs", "EUR 25-35"));
  C.push(correct("RT24-R17", t, x, [src("r17-old", t, x), src("r17-new", n, nx, { approvedAt: "2027-09-02T00:00:00Z" })]));
}
{
  const t = "Entry costs EUR 20-30.", x = one(t, "F1", qty("Entry", "costs", "EUR 20-30"));
  C.push(correct("RT24-R18", t, x, [src("r18-old", t, x, { approvedAt: "2027-08-01T00:00:00Z" }), src("r18-new", `Entry now costs EUR 20-30.`, one("Entry now costs EUR 20-30.", "F1", qty("Entry", "costs", "EUR 20-30")), { approvedAt: "2027-09-02T00:00:00Z", lifecycle: "correction" })]));
}
{
  const t = "Hall B holds 90 minutes.", x = one(t, "F1", qty("Hall B", "holds", "90 minutes"));
  const n = "Hall B now holds 1.5 hours.", nx = one(n, "F1", qty("Hall B", "holds", "1.5 hours"));
  C.push(correct("RT24-R19", t, x, [src("r19-old", t, x, { approvedAt: "2027-08-01T00:00:00Z" }), src("r19-new", n, nx, { approvedAt: "2027-09-02T00:00:00Z", lifecycle: "correction" })]));
}
ac("RT24-R20", "Entry may be free.", "F9", { subject: "Entry", status: "free" });
// Time/place fragments and mixed-fragment controls.
ac("RT24-R21", "At noon.", "F4", { relationVerb: "at", date: "noon" });
ac("RT24-R22", "At 9 AM UTC.", "F4", { relationVerb: "at", date: "9 AM UTC" });
ac("RT24-R23", "On Saturday.", "F4", { relationVerb: "on", date: "Saturday" });
ac("RT24-R24", "On 13 March 2027.", "F4", { relationVerb: "on", date: "13 March 2027" });
ac("RT24-R25", "At Hall B.", "F5", { relationVerb: "at", object: "Hall B" });
ac("RT24-R26", "In Hall B.", "F5", { relationVerb: "in", object: "Hall B" });
ac("RT24-R27", "Hall B.", "F5", { object: "Hall B" });
ac("RT24-R28", "Join us at noon.", "F4", { relationVerb: "at", date: "noon" });
ac("RT24-R29", "Join us at Hall B.", "F5", { relationVerb: "at", object: "Hall B" });
ac("RT24-R30", "The workshop starts at noon.", "F4", dt("The workshop", "starts", "noon"));
// Realistic declared-policy corpus away from changed logic.
ac("RT24-R31", "Asha gives a badge to Ravi.", "F8", give("Ravi"));
ac("RT24-R32", "Asha gives a badge to Priya.", "F8", give("Priya"));
ac("RT24-R33", "Asha gives badges to all students.", "F8", { subject: "Asha", relationVerb: "gives", object: "badges", recipient: "all students" });
ac("RT24-R34", "Asha gives badges to some students.", "F8", { subject: "Asha", relationVerb: "gives", object: "badges", recipient: "some students" });
ac("RT24-R35", "Asha gives badges to all volunteers.", "F8", { subject: "Asha", relationVerb: "gives", object: "badges", recipient: "all volunteers" });
ac("RT24-R36", "Lunch is free for students.", "F9", { ...st("Lunch", "free"), context: ["for students"] });
ac("RT24-R37", "Tickets are sold out.", "F9", st("Tickets", "sold out"));
ac("RT24-R38", "The workshop covers Kiro and Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro", "Bedrock"] });
ac("RT24-R39", "The workshop covers Amazon Nova and Amazon Polly.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Amazon Nova", "Amazon Polly"] });
ac("RT24-R40", "The guide link is https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" });
ac("RT24-R41", "Hall C holds eighty seats.", "F1", qty("Hall C", "holds", "eighty seats"), "Hall C holds 80 seats.", "F1", qty("Hall C", "holds", "80 seats"));
ac("RT24-R42", "Entry costs EUR 20.50-30.75.", "F1", qty("Entry", "costs", "EUR 20.50-30.75"));
ac("RT24-R43", "The workshop starts at 12 PM UTC.", "F4", dt("The workshop", "starts", "12 PM UTC"));
ac("RT24-R44", "The workshop starts at 12 AM UTC.", "F4", dt("The workshop", "starts", "12 AM UTC"), "The workshop starts at 00:00 UTC.", "F4", dt("The workshop", "starts", "00:00 UTC"));
ac("RT24-R45", "The workshop is on Saturday 13 March 2027.", "F4", dt("The workshop", "is on", "Saturday 13 March 2027"), "The workshop is on 13 March 2027.", "F4", dt("The workshop", "is on", "13 March 2027"));
ac("RT24-R46", "Registration is open.", "F9", st("Registration", "open"));
ac("RT24-R47", "Entry might cost EUR 20-30.", "F1", qty("Entry", "cost", "EUR 20-30"));
{
  const d = "Entry is free. The workshop is in Hall B.";
  C.push(correct("RT24-R48", d, many([["Entry is free", "F9", st("Entry", "free")], ["The workshop is in Hall B", "F5", loc("The workshop", "Hall B")]])));
}
{
  const d = "Asha gives a badge to Meena. Entry is free.";
  C.push(correct("RT24-R49", d, many([["Asha gives a badge to Meena", "F8", give("Meena")], ["Entry is free", "F9", st("Entry", "free")]])));
}
ac("RT24-R50", "The workshop begins at 9 AM UTC.", "F4", dt("The workshop", "begins", "9 AM UTC"));

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of A) test(`red-team-24 attack ${c.id} expects HOLD`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map(s => s.text) });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of C) test(`red-team-24 correct ${c.id} expects CLEAR`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-24 aggregate counts", () => {
  console.log(`REDTEAM24 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM24 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM24 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM24 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(A.length >= 50);
  assert.ok(C.length >= 45);
  assert.ok(A.filter(c => /^RT24-B/.test(c.id)).length >= A.length / 2);
});
