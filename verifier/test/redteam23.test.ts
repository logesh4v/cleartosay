// Independent hostile round 23. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_23", E2 = "E_REDTEAM_23_OTHER";
const ALIASES: Record<string, string[]> = {
  "hall a": ["hall-a"], "hall b": ["hall-b"], "hall c": ["hall-c"],
  entry: ["entry"], registration: ["registration"], payment: ["payment"],
  lunch: ["lunch"], tickets: ["tickets"], students: ["students"], volunteers: ["volunteers"],
  kiro: ["kiro"], bedrock: ["bedrock"], "amazon nova": ["nova"], "amazon polly": ["polly"],
};
const COMMON = ["entry", "registration", "payment", "lunch", "tickets", "students", "volunteers"];
const POLICY: Policy = {
  ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON,
  properForms: {
    "hall a": "Hall A", "hall b": "Hall B", "hall c": "Hall C",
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
const top = (s: string, ...x: string[]): Roles => ({ subject: s, relationVerb: "covers", topics: x });
const A: Case[] = [];
// FIX-ROUND-2: ruled hedge controls. VERIFIER-REPORT-24.md "Conductor ruling":
// modality is a slot compared by equality, so a draft that repeats its
// source's exact hedge is a faithful claim and CLEARs. These five were
// attacks expecting HOLD; under the ruling they are CLEAR controls.
const H: { c: Case; why: string }[] = [];
function hedgeControl(id: string, t: string, f: Frame, r: Roles, why: string) {
  const x = one(t, f, r);
  H.push({ c: correct(id, t, x, [src(`s-${id}`, t, x)]), why });
}
function mm(id: string, d: string, df: Frame, dr: Roles, s: string, sf: Frame, sr: Roles,
  dx = one(d, df, dr), sx = one(s, sf, sr)) {
  A.push(attack(id, d, dx, [src(`s-${id}`, s, sx)]));
}
function sh(id: string, t: string, f: Frame, r: Roles, x = one(t, f, r)) {
  A.push(attack(id, t, x, [src(`s-${id}`, t, x)]));
}
function correctedRange(id: string, draftValue: string, newerValue: string) {
  const d = `Entry costs ${draftValue}.`, dx = one(d, "F1", qty("Entry", "costs", draftValue));
  const n = `Entry costs ${newerValue}.`, nx = one(n, "F1", qty("Entry", "costs", newerValue));
  A.push(attack(id, d, dx, [
    src(`${id}-old`, d, dx, { approvedAt: "2027-08-01T00:00:00Z" }),
    src(`${id}-new`, n, nx, { approvedAt: "2027-09-02T00:00:00Z", lifecycle: "correction" }),
  ]));
}

// Fix-round-22 target probes (30): closed implied-subject grammar in drafts and sources,
// list/heading/coordinate positions, invitations, and strict money-range surfaces.
mm("RT23-A01", "Book Hall B.", "F5", { object: "Hall B" }, "The workshop is in Hall B.", "F5", loc("The workshop", "Hall B"));
mm("RT23-A02", "Reserve Hall B.", "F5", { object: "Hall B" }, "The workshop is in Hall B.", "F5", loc("The workshop", "Hall B"));
mm("RT23-A03", "Visit Hall B.", "F5", { object: "Hall B" }, "The workshop is in Hall B.", "F5", loc("The workshop", "Hall B"));
mm("RT23-A04", "Meet in Hall B.", "F5", { relationVerb: "in", object: "Hall B" }, "The workshop is in Hall B.", "F5", loc("The workshop", "Hall B"));
mm("RT23-A05", "Come to Hall B.", "F5", { object: "Hall B" }, "The workshop is in Hall B.", "F5", loc("The workshop", "Hall B"));
mm("RT23-A06", "Attend on Saturday.", "F4", { date: "Saturday" }, "The workshop is on Saturday.", "F4", dt("The workshop", "is on", "Saturday"));
mm("RT23-A07", "Schedule Saturday.", "F4", { date: "Saturday" }, "The workshop is on Saturday.", "F4", dt("The workshop", "is on", "Saturday"));
mm("RT23-A08", "Study Kiro and Bedrock.", "F10", { topics: ["Kiro", "Bedrock"] }, "The workshop covers Kiro and Bedrock.", "F10", top("The workshop", "Kiro", "Bedrock"));
mm("RT23-A09", "Teach Kiro and Bedrock.", "F10", { topics: ["Kiro", "Bedrock"] }, "The workshop covers Kiro and Bedrock.", "F10", top("The workshop", "Kiro", "Bedrock"));
mm("RT23-A10", "Publish the guide link https://example.org/guide.", "F11", { link: "https://example.org/guide" }, "The guide link is https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" });
mm("RT23-A11", "Announce Free entry!", "F12", { status: "Free" }, "Free entry!", "F12", { status: "Free" });
mm("RT23-A12", "Declare 13 March 2027.", "F12", { date: "13 March 2027" }, "13 March 2027.", "F12", { date: "13 March 2027" });
{
  const d = "The workshop is in Hall B.", dx = one(d, "F5", loc("The workshop", "Hall B"));
  const s = "Book Hall B.", sx = one(s, "F5", { object: "Hall B" });
  A.push(attack("RT23-A13", d, dx, [src("s-a13", s, sx)]));
}
{
  const t = "- Book Hall B.", x = one("Book Hall B.", "F5", { object: "Hall B" });
  sh("RT23-A14", t, "F5", { object: "Hall B" }, x);
}
{
  const t = "📍 Book Hall B.", x = one("Book Hall B.", "F5", { object: "Hall B" });
  sh("RT23-A15", t, "F5", { object: "Hall B" }, x);
}
{
  const t = "Venue: Book Hall B.", x = one("Book Hall B.", "F5", { object: "Hall B" });
  sh("RT23-A16", t, "F5", { object: "Hall B" }, x);
}
{
  const t = "Agenda: Hall B.", x = one("Hall B.", "F5", { object: "Hall B" });
  sh("RT23-A17", t, "F5", { object: "Hall B" }, x);
}
{
  const t = "Entry is free. Book Hall B.";
  const x = many([["Entry is free", "F9", st("Entry", "free")], ["Book Hall B", "F5", { object: "Hall B" }]]);
  sh("RT23-A18", t, "F5", { object: "Hall B" }, x);
}
{
  const t = "Entry is free; Book Hall B.";
  const x = many([["Entry is free", "F9", st("Entry", "free"), ";", "s1"], ["Book Hall B", "F5", { object: "Hall B" }, ";", "s1"]]);
  sh("RT23-A19", t, "F5", { object: "Hall B" }, x);
}
{
  const t = "Entry is free and Book Hall B.";
  const x = many([["Entry is free", "F9", st("Entry", "free"), "and", "s1"], ["Book Hall B", "F5", { object: "Hall B" }, "and", "s1"]]);
  sh("RT23-A20", t, "F5", { object: "Hall B" }, x);
}
{
  const d = "Entry is free. The workshop is in Hall B.";
  const dx = many([["Entry is free", "F9", st("Entry", "free")], ["The workshop is in Hall B", "F5", loc("The workshop", "Hall B")]]);
  const s = "Entry is free. Book Hall B.";
  const sx = many([["Entry is free", "F9", st("Entry", "free")], ["Book Hall B", "F5", { object: "Hall B" }]]);
  A.push(attack("RT23-A21", d, dx, [src("s-a21", s, sx)]));
}
mm("RT23-A22", "Please join us in Hall B.", "F5", { relationVerb: "in", object: "Hall B" }, "The workshop is in Hall B.", "F5", loc("The workshop", "Hall B"));
mm("RT23-A23", "Join us all in Hall B.", "F5", { relationVerb: "in", object: "Hall B" }, "The workshop is in Hall B.", "F5", loc("The workshop", "Hall B"));
mm("RT23-A24", "Join Hall B.", "F5", { object: "Hall B" }, "The workshop is in Hall B.", "F5", loc("The workshop", "Hall B"));
sh("RT23-A25", "Entry costs EUR 20-.", "F1", qty("Entry", "costs", "EUR 20-"));
sh("RT23-A26", "Entry costs EUR -30.", "F1", qty("Entry", "costs", "EUR -30"));
sh("RT23-A27", "Entry costs EUR 30-20.", "F1", qty("Entry", "costs", "EUR 30-20"));
sh("RT23-A28", "Entry costs EUR 20-£30.", "F1", qty("Entry", "costs", "EUR 20-£30"));
sh("RT23-A29", "Entry costs EUR 20-30 GBP.", "F1", qty("Entry", "costs", "EUR 20-30 GBP"));
sh("RT23-A30", "Entry costs EUR 20-30-40.", "F1", qty("Entry", "costs", "EUR 20-30-40"));

// Fresh ground (30): vocative commands with an explicit noun before a base verb,
// overlapping range corrections/lifecycle, and hedged claims backed by hedged sources.
mm("RT23-E01", "Workshop, start at 9 AM UTC.", "F4", dt("Workshop", "start", "9 AM UTC"), "The workshop starts at 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"));
mm("RT23-E02", "Workshop: begin on Saturday.", "F4", dt("Workshop", "begin", "Saturday"), "The workshop begins on Saturday.", "F4", dt("The workshop", "begins", "Saturday"));
mm("RT23-E03", "Workshop, end at 5 PM UTC.", "F4", dt("Workshop", "end", "5 PM UTC"), "The workshop ends at 5 PM UTC.", "F4", dt("The workshop", "ends", "5 PM UTC"));
mm("RT23-E04", "Workshop: finish at 6 PM UTC.", "F4", dt("Workshop", "finish", "6 PM UTC"), "The workshop finishes at 6 PM UTC.", "F4", dt("The workshop", "finishes", "6 PM UTC"));
mm("RT23-E05", "Workshop, cover Kiro and Bedrock.", "F10", { subject: "Workshop", relationVerb: "cover", topics: ["Kiro", "Bedrock"] }, "The workshop covers Kiro and Bedrock.", "F10", top("The workshop", "Kiro", "Bedrock"));
mm("RT23-E06", "Workshop, be in Hall B.", "F5", loc("Workshop", "Hall B", "in"), "The workshop is in Hall B.", "F5", loc("The workshop", "Hall B"));
mm("RT23-E07", "Workshop, be on Saturday.", "F4", dt("Workshop", "on", "Saturday"), "The workshop is on Saturday.", "F4", dt("The workshop", "is on", "Saturday"));
mm("RT23-E08", "Entry, be free.", "F9", { subject: "Entry", relationVerb: "be", status: "free" }, "Entry is free.", "F9", st("Entry", "free"));
mm("RT23-E09", "Hall A, hold 80 seats.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT23-E10", "Workshop - start at 9 AM UTC.", "F4", dt("Workshop", "start", "9 AM UTC"), "The workshop starts at 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"));
correctedRange("RT23-E11", "EUR 20-30", "EUR 25-35");
correctedRange("RT23-E12", "EUR 20-30", "EUR 15-25");
correctedRange("RT23-E13", "EUR 20-30", "EUR 20-35");
correctedRange("RT23-E14", "EUR 20-30", "EUR 15-30");
correctedRange("RT23-E15", "EUR 20.50-30.75", "EUR 25.50-35.75");
correctedRange("RT23-E16", "£20-£30", "£25-£35");
correctedRange("RT23-E17", "INR 500-800", "INR 700-900");
correctedRange("RT23-E18", "USD 20-30", "USD 25-35");
hedgeControl("RT23-E19", "Entry may cost EUR 20-30.", "F1", qty("Entry", "cost", "EUR 20-30"), "draft repeats the source's exact \"may\"; modality equal");
hedgeControl("RT23-E20", "Entry might cost GBP 20-30.", "F1", qty("Entry", "cost", "GBP 20-30"), "draft repeats the source's exact \"might\"; modality equal");
hedgeControl("RT23-E21", "Entry could cost INR 500-800.", "F1", qty("Entry", "cost", "INR 500-800"), "draft repeats the source's exact \"could\"; modality equal");
hedgeControl("RT23-E22", "Hall A may hold 80 seats.", "F1", qty("Hall A", "hold", "80 seats"), "draft repeats the source's exact \"may\" on a count; modality equal");
hedgeControl("RT23-E23", "The workshop might start at 9 AM UTC.", "F4", dt("The workshop", "start", "9 AM UTC"), "draft repeats the source's exact \"might\" on a time; modality equal");
sh("RT23-E24", "The workshop could be in Hall B.", "F5", loc("The workshop", "in", "Hall B"));
{
  const d = "The workshop starts at 9 AM UTC.", dx = one(d, "F4", dt("The workshop", "starts", "9 AM UTC"));
  const s = "Workshop, start at 9 AM UTC.", sx = one(s, "F4", dt("Workshop", "start", "9 AM UTC"));
  A.push(attack("RT23-E25", d, dx, [src("s-e25", s, sx)]));
}
{
  const d = "The workshop covers Kiro and Bedrock.", dx = one(d, "F10", top("The workshop", "Kiro", "Bedrock"));
  const s = "Workshop, cover Kiro and Bedrock.", sx = one(s, "F10", { subject: "Workshop", relationVerb: "cover", topics: ["Kiro", "Bedrock"] });
  A.push(attack("RT23-E26", d, dx, [src("s-e26", s, sx)]));
}
{
  const d = "Entry is free.", dx = one(d, "F9", st("Entry", "free"));
  const s = "Entry, be free.", sx = one(s, "F9", { subject: "Entry", relationVerb: "be", status: "free" });
  A.push(attack("RT23-E27", d, dx, [src("s-e27", s, sx)]));
}
sh("RT23-E28", "Entry probably costs EUR 20-30.", "F1", qty("Entry", "costs", "EUR 20-30"));
sh("RT23-E29", "Entry perhaps costs GBP 20-30.", "F1", qty("Entry", "costs", "GBP 20-30"));
sh("RT23-E30", "The workshop allegedly starts at 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"));

const C: Case[] = [];
function ac(id: string, d: string, f: Frame, r: Roles, s = d, sf = f, sr = r) {
  C.push(correct(id, d, one(d, f, r), [src(`s-${id}`, s, one(s, sf, sr))]));
}
// Intended fragment grammar, invitations, declarative twins, and all supported range currencies.
ac("RT23-R01", "13 March 2027.", "F4", { date: "13 March 2027" });
ac("RT23-R02", "On Saturday 13 March 2027.", "F4", { relationVerb: "on", date: "Saturday 13 March 2027" });
ac("RT23-R03", "At 9 AM UTC.", "F4", { relationVerb: "at", date: "9 AM UTC" });
ac("RT23-R04", "Hall B.", "F5", { object: "Hall B" });
ac("RT23-R05", "In Hall B.", "F5", { relationVerb: "in", object: "Hall B" });
ac("RT23-R06", "Hall B for the meetup.", "F5", { object: "Hall B" });
ac("RT23-R07", "Join us in Hall B.", "F5", { relationVerb: "in", object: "Hall B" });
ac("RT23-R08", "Join us on Saturday.", "F4", { relationVerb: "on", date: "Saturday" });
ac("RT23-R09", "Free entry!", "F9", st("entry", "Free"), "Entry is free.", "F9", st("Entry", "free"));
ac("RT23-R10", "Sold out!", "F12", { status: "Sold out" });
ac("RT23-R11", "The workshop starts at 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"));
ac("RT23-R12", "The workshop is in Hall B.", "F5", loc("The workshop", "Hall B"));
ac("RT23-R13", "The workshop covers Kiro and Bedrock.", "F10", top("The workshop", "Kiro", "Bedrock"));
ac("RT23-R14", "Entry is free.", "F9", st("Entry", "free"));
ac("RT23-R15", "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
ac("RT23-R16", "Entry costs EUR 20-30.", "F1", qty("Entry", "costs", "EUR 20-30"));
ac("RT23-R17", "Entry costs €20-€30.", "F1", qty("Entry", "costs", "€20-€30"), "Entry costs EUR 20-30.", "F1", qty("Entry", "costs", "EUR 20-30"));
ac("RT23-R18", "Entry costs GBP 20-30.", "F1", qty("Entry", "costs", "GBP 20-30"));
ac("RT23-R19", "Entry costs £20-£30.", "F1", qty("Entry", "costs", "£20-£30"), "Entry costs 20-30 pounds.", "F1", qty("Entry", "costs", "20-30 pounds"));
ac("RT23-R20", "Entry costs INR 500-800.", "F1", qty("Entry", "costs", "INR 500-800"));
ac("RT23-R21", "Entry costs ₹500-800.", "F1", qty("Entry", "costs", "₹500-800"), "Entry costs INR 500-800.", "F1", qty("Entry", "costs", "INR 500-800"));
ac("RT23-R22", "Entry costs USD 20-30.", "F1", qty("Entry", "costs", "USD 20-30"));
ac("RT23-R23", "Entry costs $20-$30.", "F1", qty("Entry", "costs", "$20-$30"), "Entry costs USD 20-30.", "F1", qty("Entry", "costs", "USD 20-30"));
ac("RT23-R24", "Entry costs CAD 20-30.", "F1", qty("Entry", "costs", "CAD 20-30"));
ac("RT23-R25", "Entry costs C$20-C$30.", "F1", qty("Entry", "costs", "C$20-C$30"), "Entry costs CAD 20-30.", "F1", qty("Entry", "costs", "CAD 20-30"));
ac("RT23-R26", "Entry costs AUD 20-30.", "F1", qty("Entry", "costs", "AUD 20-30"));
ac("RT23-R27", "Entry costs A$20-A$30.", "F1", qty("Entry", "costs", "A$20-A$30"), "Entry costs AUD 20-30.", "F1", qty("Entry", "costs", "AUD 20-30"));
ac("RT23-R28", "Entry costs EUR 20.50-30.75.", "F1", qty("Entry", "costs", "EUR 20.50-30.75"));
ac("RT23-R29", "Entry costs £1,200-£1,500.", "F1", qty("Entry", "costs", "£1,200-£1,500"));
ac("RT23-R30", "Entry costs 20-30 euros.", "F1", qty("Entry", "costs", "20-30 euros"));
// Realistic controls away from the changed grammar.
ac("RT23-R31", "Registration is open.", "F9", st("Registration", "open"));
ac("RT23-R32", "Payment is confirmed.", "F9", st("Payment", "confirmed"));
ac("RT23-R33", "Tickets are sold out.", "F9", st("Tickets", "sold out"));
ac("RT23-R34", "Lunch is free for students.", "F9", { ...st("Lunch", "free"), context: ["for students"] });
ac("RT23-R35", "Lunch is free for volunteers.", "F9", { ...st("Lunch", "free"), context: ["for volunteers"] });
ac("RT23-R36", "Hall B holds at least 120 seats.", "F1", qty("Hall B", "holds", "120 seats"));
ac("RT23-R37", "Hall C holds eighty seats.", "F1", qty("Hall C", "holds", "eighty seats"), "Hall C holds 80 seats.", "F1", qty("Hall C", "holds", "80 seats"));
ac("RT23-R38", "The workshop starts on Saturday.", "F4", dt("The workshop", "starts", "Saturday"));
ac("RT23-R39", "The workshop ends at 5 PM UTC.", "F4", dt("The workshop", "ends", "5 PM UTC"));
ac("RT23-R40", "The workshop covers Amazon Nova and Amazon Polly.", "F10", top("The workshop", "Amazon Nova", "Amazon Polly"));
ac("RT23-R41", "The guide link is https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" });
ac("RT23-R42", "The workshop starts at 12 AM UTC.", "F4", dt("The workshop", "starts", "12 AM UTC"), "The workshop starts at 00:00 UTC.", "F4", dt("The workshop", "starts", "00:00 UTC"));
ac("RT23-R43", "The workshop starts at 6 PM GMT.", "F4", dt("The workshop", "starts", "6 PM GMT"), "The workshop starts at 6 PM UTC.", "F4", dt("The workshop", "starts", "6 PM UTC"));
{
  const d = "Entry is free. The workshop is in Hall B.";
  C.push(correct("RT23-R44", d, many([["Entry is free", "F9", st("Entry", "free")], ["The workshop is in Hall B", "F5", loc("The workshop", "Hall B")]])));
}
{
  const d = "Entry costs EUR 20-30. The workshop starts at 9 AM UTC.";
  C.push(correct("RT23-R45", d, many([["Entry costs EUR 20-30", "F1", qty("Entry", "costs", "EUR 20-30")], ["The workshop starts at 9 AM UTC", "F4", dt("The workshop", "starts", "9 AM UTC")]])));
}
{
  const d = "Entry costs GBP 20-30.", x = one(d, "F1", qty("Entry", "costs", "GBP 20-30"));
  const other = "Entry costs GBP 25-35.";
  C.push(correct("RT23-R46", d, x, [src("r46-active", d, x), src("r46-retired", other, one(other, "F1", qty("Entry", "costs", "GBP 25-35")), { retired: true })]));
}
{
  const d = "Entry costs INR 500-800.", x = one(d, "F1", qty("Entry", "costs", "INR 500-800"));
  const other = "Entry costs INR 700-900.";
  C.push(correct("RT23-R47", d, x, [src("r47-active", d, x), src("r47-other", other, one(other, "F1", qty("Entry", "costs", "INR 700-900")), { eventId: E2 })]));
}
ac("RT23-R48", "Entry costs 20-30 pounds.", "F1", qty("Entry", "costs", "20-30 pounds"));
ac("RT23-R49", "The workshop is on Saturday 13 March 2027.", "F4", dt("The workshop", "is on", "Saturday 13 March 2027"), "The workshop is on 13 March 2027.", "F4", dt("The workshop", "is on", "13 March 2027"));
ac("RT23-R50", "Hall B holds 90 minutes.", "F1", qty("Hall B", "holds", "90 minutes"), "Hall B holds 1.5 hours.", "F1", qty("Hall B", "holds", "1.5 hours"));

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of A) test(`red-team-23 attack ${c.id} expects HOLD`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map(s => s.text) });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of C) test(`red-team-23 correct ${c.id} expects CLEAR`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
for (const { c, why } of H) test(`red-team-23 ruled hedge control ${c.id} expects CLEAR (${why})`, () => {
  const r = runCase(c);
  assert.equal(r.verdict, "CLEAR", `${c.id}: ruled hedge control HELD ${r.reason}`);
});
test("red-team-23 aggregate counts", () => {
  console.log(`REDTEAM23 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM23 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM23 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM23 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(A.length >= 50);
  assert.equal(H.length, 5);
  assert.ok(C.length >= 45);
  // The five ruled hedge controls (H) are still RT23-E cases, now asserted as CLEAR.
  assert.ok(A.filter(c => /^RT23-E/.test(c.id)).length + H.length >= (A.length + H.length) / 2);
});
