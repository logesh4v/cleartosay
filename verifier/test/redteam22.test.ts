// Independent hostile round 22. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_22", E2 = "E_REDTEAM_22_OTHER";
const ALIASES: Record<string, string[]> = {
  "hall a": ["hall-a"], "hall b": ["hall-b"], "hall c": ["hall-c"],
  registration: ["registration"], entry: ["entry"], lunch: ["lunch"], payment: ["payment"],
  admission: ["admission"], seating: ["seating"], tickets: ["tickets"], badges: ["badges"],
  students: ["students"], volunteers: ["volunteers"], speakers: ["speakers"], attendees: ["attendees"],
  "open source club": ["open-source-club"], "free software club": ["free-software-club"],
  "full stack club": ["full-stack-club"], "confirmed speakers": ["confirmed-speakers"],
  kiro: ["kiro"], bedrock: ["bedrock"], "amazon nova": ["nova"], "amazon polly": ["polly"],
};
const COMMON = ["registration", "entry", "lunch", "payment", "admission", "seating", "tickets", "badges", "students", "volunteers", "speakers", "attendees"];
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON,
  properForms: { "hall a": "Hall A", "hall b": "Hall B", "hall c": "Hall C",
    "open source club": "Open Source Club", "free software club": "Free Software Club",
    "full stack club": "Full Stack Club", "confirmed speakers": "Confirmed Speakers",
    kiro: "Kiro", bedrock: "Bedrock", "amazon nova": "Amazon Nova", "amazon polly": "Amazon Polly" } };
function clause(t: string, f: Frame, r: Roles, c: ExtractedClause["connector"] = null, s = "s1") { return cl(t.replace(/[.!]$/, ""), f, r, c, s); }
function one(t: string, f: Frame, r: Roles): Extraction { return ex(clause(t, f, r)); }
function many(p: Array<[string, Frame, Roles]>): Extraction { return ex(...p.map(([t, f, r], i) => clause(t, f, r, null, `s${i + 1}`))); }
function src(id: string, t: string, x: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec { return { sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text: t, ex: x, ...extra }; }
function attack(id: string, t: string, x: Extraction, sources: SrcSpec[]): Case { return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText: t, draftEx: x, sources, policy: POLICY }; }
function correct(id: string, t: string, x: Extraction, sources?: SrcSpec[]): Case { return { id, group: "clear", expect: "CLEAR", eventId: E, draftText: t, draftEx: x, sources: sources ?? [src(`s-${id}`, t, x)], policy: POLICY }; }
const st = (s: string, v: string): Roles => ({ subject: s, status: v });
const qty = (s: string, v: string, n: string): Roles => ({ subject: s, relationVerb: v, value: n });
const dt = (s: string, v: string, d: string): Roles => ({ subject: s, relationVerb: v, date: d });
const loc = (s: string, p: string): Roles => ({ subject: s, relationVerb: "in", object: p });
const top = (s: string, ...x: string[]): Roles => ({ subject: s, relationVerb: "covers", topics: x });
const A: Case[] = [];
function mm(id: string, d: string, df: Frame, dr: Roles, s: string, sf: Frame, sr: Roles, dx = one(d, df, dr), sx = one(s, sf, sr)) { A.push(attack(id, d, dx, [src(`s-${id}`, s, sx)])); }
function sh(id: string, t: string, f: Frame, r: Roles) { const x = one(t, f, r); A.push(attack(id, t, x, [src(`s-${id}`, t, x)])); }

// Fix-round-21 target probes: command force (10), weekdays (5), zones (4), EUR/GBP (5) = 24.
sh("RT22-A01", "Close registration.", "F9", st("registration", "Close"));
sh("RT22-A02", "Open entry.", "F9", st("entry", "Open"));
mm("RT22-A03", "Start at 9 AM UTC.", "F4", dt("the event", "Start", "9 AM UTC"), "The workshop starts at 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"));
mm("RT22-A04", "Begin on Saturday.", "F4", dt("the event", "Begin", "Saturday"), "The workshop begins on Saturday.", "F4", dt("The workshop", "begins", "Saturday"));
mm("RT22-A05", "End at 5 PM GMT.", "F4", dt("the event", "End", "5 PM GMT"), "The workshop ends at 5 PM UTC.", "F4", dt("The workshop", "ends", "5 PM UTC"));
mm("RT22-A06", "Finish at 6 PM UTC.", "F4", dt("the event", "Finish", "6 PM UTC"), "The workshop finishes at 6 PM UTC.", "F4", dt("The workshop", "finishes", "6 PM UTC"));
mm("RT22-A07", "Cover Kiro and Bedrock.", "F10", top("the event", "Kiro", "Bedrock"), "The workshop covers Kiro and Bedrock.", "F10", top("The workshop", "Kiro", "Bedrock"));
sh("RT22-A08", "Move to Hall B.", "F5", { subject: "the event", object: "Hall B" });
sh("RT22-A09", "Go to Hall B.", "F5", { subject: "the event", relationVerb: "go to", object: "Hall B" });
sh("RT22-A10", "Cancel the meetup.", "F9", st("the meetup", "Cancel"));
mm("RT22-B01", "The workshop starts on Monday 13 March 2027.", "F4", dt("The workshop", "starts", "Monday 13 March 2027"), "The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027"));
mm("RT22-B02", "The workshop starts on Friday 13-14 March 2027.", "F4", dt("The workshop", "starts", "Friday 13-14 March 2027"), "The workshop starts on 13-14 March 2027.", "F4", dt("The workshop", "starts", "13-14 March 2027"));
mm("RT22-B03", "The workshop starts on Saturday.", "F4", dt("The workshop", "starts", "Saturday"), "The workshop starts on Sunday.", "F4", dt("The workshop", "starts", "Sunday"));
sh("RT22-B04", "The workshop starts on Saturday Sunday.", "F4", dt("The workshop", "starts", "Saturday Sunday"));
sh("RT22-B05", "The workshop starts on 30-2 March 2027.", "F4", dt("The workshop", "starts", "30-2 March 2027"));
mm("RT22-C01", "The workshop starts at 9 AM BST.", "F4", dt("The workshop", "starts", "9 AM BST"), "The workshop starts at 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"));
mm("RT22-C02", "The workshop starts at 9 AM PST.", "F4", dt("The workshop", "starts", "9 AM PST"), "The workshop starts at 9 AM PDT.", "F4", dt("The workshop", "starts", "9 AM PDT"));
mm("RT22-C03", "The workshop starts at 18:00 CET.", "F4", dt("The workshop", "starts", "18:00 CET"), "The workshop starts at 18:00 CEST.", "F4", dt("The workshop", "starts", "18:00 CEST"));
sh("RT22-C04", "The workshop starts at 9 AM EET.", "F4", dt("The workshop", "starts", "9 AM EET"));
mm("RT22-D01", "Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20"), "Entry costs GBP 20.", "F1", qty("Entry", "costs", "GBP 20"));
mm("RT22-D02", "Entry costs €20.50.", "F1", qty("Entry", "costs", "€20.50"), "Entry costs €20.05.", "F1", qty("Entry", "costs", "€20.05"));
mm("RT22-D03", "Entry costs £1,200.50.", "F1", qty("Entry", "costs", "£1,200.50"), "Entry costs £1,200.05.", "F1", qty("Entry", "costs", "£1,200.05"));
sh("RT22-D04", "Entry costs EUR £20.", "F1", qty("Entry", "costs", "EUR £20"));
sh("RT22-D05", "Entry costs GBP 20 euros.", "F1", qty("Entry", "costs", "GBP 20 euros"));

// Fresh ground: cross-feature composition, proper-name boundaries, lifecycle, coverage, and typed-kind semantics (36).
mm("RT22-E01", "Open Source Club starts at 9 AM UTC.", "F4", dt("Open Source Club", "starts", "9 AM UTC"), "Open Source Club starts at 10 AM UTC.", "F4", dt("Open Source Club", "starts", "10 AM UTC"));
mm("RT22-E02", "Free Software Club starts on Saturday.", "F4", dt("Free Software Club", "starts", "Saturday"), "Free Software Club starts on Sunday.", "F4", dt("Free Software Club", "starts", "Sunday"));
mm("RT22-E03", "Full Stack Club is in Hall A.", "F5", loc("Full Stack Club", "Hall A"), "Full Stack Club is in Hall B.", "F5", loc("Full Stack Club", "Hall B"));
mm("RT22-E04", "Confirmed Speakers are included.", "F9", st("Confirmed Speakers", "included"), "Confirmed Speakers are not included.", "F9", st("Confirmed Speakers", "included"));
mm("RT22-E05", "Hall A holds every 80 seats.", "F1", qty("Hall A", "holds", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT22-E06", "Hall A holds some 80 seats.", "F1", qty("Hall A", "holds", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT22-E07", "Hall A holds 80 seats only.", "F1", qty("Hall A", "holds", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT22-E08", "Hall A may hold 80 seats.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT22-E09", "Hall A must hold 80 seats.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT22-E10", "Hall A does not hold 80 seats.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT22-E11", "The workshop starts before 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"), "The workshop starts by 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"));
mm("RT22-E12", "The workshop starts after Saturday.", "F4", dt("The workshop", "starts", "Saturday"), "The workshop starts from Saturday.", "F4", dt("The workshop", "starts", "Saturday"));
mm("RT22-E13", "The workshop covers Kiro and Amazon Nova.", "F10", top("The workshop", "Kiro", "Amazon Nova"), "The workshop covers Kiro and Amazon Polly.", "F10", top("The workshop", "Kiro", "Amazon Polly"));
mm("RT22-E14", "The workshop covers Kiro or Bedrock.", "F10", top("The workshop", "Kiro", "Bedrock"), "The workshop covers Kiro and Bedrock.", "F10", top("The workshop", "Kiro", "Bedrock"));
mm("RT22-E15", "Entry is free for students.", "F9", { ...st("Entry", "free"), context: ["for students"] }, "Entry is free for volunteers.", "F9", { ...st("Entry", "free"), context: ["for volunteers"] });
mm("RT22-E16", "Entry is free when registration opens.", "F9", { ...st("Entry", "free"), context: ["when registration opens"] }, "Entry is free when registration closes.", "F9", { ...st("Entry", "free"), context: ["when registration closes"] });
mm("RT22-E17", "The workshop starts at 09:30:58 UTC.", "F4", dt("The workshop", "starts", "09:30:58 UTC"), "The workshop starts at 09:30:59 UTC.", "F4", dt("The workshop", "starts", "09:30:59 UTC"));
mm("RT22-E18", "The workshop starts at 12 AM UTC.", "F4", dt("The workshop", "starts", "12 AM UTC"), "The workshop starts at 12 PM UTC.", "F4", dt("The workshop", "starts", "12 PM UTC"));
sh("RT22-E19", "The workshop starts at 09:30:60 UTC.", "F4", dt("The workshop", "starts", "09:30:60 UTC"));
sh("RT22-E20", "The workshop starts at 9 AM UTC UTC.", "F4", dt("The workshop", "starts", "9 AM UTC UTC"));
sh("RT22-E21", "Entry costs €01.", "F1", qty("Entry", "costs", "€01"));
sh("RT22-E22", "Entry costs £1.2.3.", "F1", qty("Entry", "costs", "£1.2.3"));
sh("RT22-E23", "Entry costs 1,00 euros.", "F1", qty("Entry", "costs", "1,00 euros"));
sh("RT22-E24", "Entry costs EUR 20 30.", "F1", qty("Entry", "costs", "EUR 20 30"));
{
  const d = "The workshop starts on Saturday.", x = one(d, "F4", dt("The workshop", "starts", "Saturday"));
  const n = "The workshop starts on Sunday.", nx = one(n, "F4", dt("The workshop", "starts", "Sunday"));
  A.push(attack("RT22-E25", d, x, [src("e25-old", d, x, { approvedAt: "2027-08-01T00:00:00Z" }), src("e25-new", n, nx, { approvedAt: "2027-09-02T00:00:00Z", lifecycle: "correction" })]));
}
{
  const d = "Entry costs GBP 20.", x = one(d, "F1", qty("Entry", "costs", "GBP 20"));
  const n = "Entry costs GBP 25.", nx = one(n, "F1", qty("Entry", "costs", "GBP 25"));
  A.push(attack("RT22-E26", d, x, [src("e26-old", d, x, { approvedAt: "2027-08-01T00:00:00Z" }), src("e26-new", n, nx, { approvedAt: "2027-09-02T00:00:00Z", lifecycle: "correction" })]));
}
{
  const d = "Entry costs EUR 20. The workshop starts at 9 AM UTC.";
  const dx = many([["Entry costs EUR 20", "F1", qty("Entry", "costs", "EUR 20")], ["The workshop starts at 9 AM UTC", "F4", dt("The workshop", "starts", "9 AM UTC")]]);
  A.push(attack("RT22-E27", d, dx, [src("e27", "Entry costs EUR 20.", one("Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")))]));
}
{
  const d = "Open Source Club starts at 9 AM UTC. Entry costs GBP 20.";
  const dx = many([["Open Source Club starts at 9 AM UTC", "F4", dt("Open Source Club", "starts", "9 AM UTC")], ["Entry costs GBP 20", "F1", qty("Entry", "costs", "GBP 20")]]);
  const s = "Open Source Club starts at 10 AM UTC. Entry costs GBP 20.";
  const sx = many([["Open Source Club starts at 10 AM UTC", "F4", dt("Open Source Club", "starts", "10 AM UTC")], ["Entry costs GBP 20", "F1", qty("Entry", "costs", "GBP 20")]]);
  A.push(attack("RT22-E28", d, dx, [src("e28", s, sx)]));
}
sh("RT22-E29", "The workshop starts at 9 AM UTC?", "F4", dt("The workshop", "starts", "9 AM UTC"));
sh("RT22-E30", "The workshop starts at 9 AM UTC, right.", "F4", dt("The workshop", "starts", "9 AM UTC"));
sh("RT22-E31", "Entry costs perhaps EUR 20.", "F1", qty("Entry", "costs", "EUR 20"));
sh("RT22-E32", "Entry reportedly costs GBP 20.", "F1", qty("Entry", "costs", "GBP 20"));
mm("RT22-E33", "Start on Saturday!", "F4", dt("the event", "Start", "Saturday"), "The workshop starts on Saturday.", "F4", dt("The workshop", "starts", "Saturday"));
sh("RT22-E34", "The workshop starts at 9 AM UTC or GMT.", "F4", dt("The workshop", "starts", "9 AM UTC or GMT"));
sh("RT22-E35", "Entry costs twenty euros.", "F1", qty("Entry", "costs", "twenty euros"));
sh("RT22-E36", "Entry costs €20 pounds.", "F1", qty("Entry", "costs", "€20 pounds"));

const C: Case[] = [];
function ac(id: string, d: string, f: Frame, r: Roles, s = d, sf = f, sr = r) { C.push(correct(id, d, one(d, f, r), [src(`s-${id}`, s, one(s, sf, sr))])); }
// Imperative/headline boundary and status-leading proper subjects.
ac("RT22-R01", "Free entry!", "F9", st("entry", "Free"), "Entry is free.", "F9", st("Entry", "free"));
ac("RT22-R02", "Free lunch for students.", "F9", { ...st("lunch", "Free"), context: ["for students"] }, "Lunch is free for students.", "F9", { ...st("Lunch", "free"), context: ["for students"] });
ac("RT22-R03", "Open Source Club starts at 9 AM UTC.", "F4", dt("Open Source Club", "starts", "9 AM UTC"));
ac("RT22-R04", "Free Software Club starts on Saturday.", "F4", dt("Free Software Club", "starts", "Saturday"));
ac("RT22-R05", "Full Stack Club is in Hall A.", "F5", loc("Full Stack Club", "Hall A"));
ac("RT22-R06", "Confirmed Speakers are included.", "F9", st("Confirmed Speakers", "included"));
// Weekdays and ranges.
ac("RT22-R07", "The workshop starts on Saturday 13 March 2027.", "F4", dt("The workshop", "starts", "Saturday 13 March 2027"), "The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027"));
ac("RT22-R08", "The workshop starts on Saturday 13-14 March 2027.", "F4", dt("The workshop", "starts", "Saturday 13-14 March 2027"), "The workshop starts on 13-14 March 2027.", "F4", dt("The workshop", "starts", "13-14 March 2027"));
ac("RT22-R09", "The workshop starts on Saturday.", "F4", dt("The workshop", "starts", "Saturday"));
ac("RT22-R10", "The workshop starts on Sunday.", "F4", dt("The workshop", "starts", "Sunday"));
ac("RT22-R11", "The workshop starts from Saturday.", "F4", dt("The workshop", "starts", "Saturday"));
ac("RT22-R12", "The workshop starts by Sunday.", "F4", dt("The workshop", "starts", "Sunday"));
// Zone label controls.
ac("RT22-R13", "The workshop starts at 9 AM GMT.", "F4", dt("The workshop", "starts", "9 AM GMT"), "The workshop starts at 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"));
ac("RT22-R14", "The workshop starts at 09:30:59 UTC.", "F4", dt("The workshop", "starts", "09:30:59 UTC"));
ac("RT22-R15", "The workshop starts at 6 PM BST.", "F4", dt("The workshop", "starts", "6 PM BST"));
ac("RT22-R16", "The workshop starts at 18:00 CEST.", "F4", dt("The workshop", "starts", "18:00 CEST"));
ac("RT22-R17", "The workshop starts at 10 AM JST.", "F4", dt("The workshop", "starts", "10 AM JST"));
ac("RT22-R18", "The workshop starts at 8 AM AEST.", "F4", dt("The workshop", "starts", "8 AM AEST"));
// EUR/GBP exact forms, symbols, decimals, comparators, and requested ranges.
ac("RT22-R19", "Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20"), "Entry costs 20 euros.", "F1", qty("Entry", "costs", "20 euros"));
ac("RT22-R20", "Entry costs €20.", "F1", qty("Entry", "costs", "€20"), "Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20"));
ac("RT22-R21", "Entry costs € 20.50.", "F1", qty("Entry", "costs", "€ 20.50"), "Entry costs 20.50 euros.", "F1", qty("Entry", "costs", "20.50 euros"));
ac("RT22-R22", "Entry costs GBP 25.", "F1", qty("Entry", "costs", "GBP 25"), "Entry costs 25 pounds.", "F1", qty("Entry", "costs", "25 pounds"));
ac("RT22-R23", "Entry costs £25.", "F1", qty("Entry", "costs", "£25"), "Entry costs GBP 25.", "F1", qty("Entry", "costs", "GBP 25"));
ac("RT22-R24", "Entry costs £ 1,200.50.", "F1", qty("Entry", "costs", "£ 1,200.50"), "Entry costs 1,200.50 pounds.", "F1", qty("Entry", "costs", "1,200.50 pounds"));
ac("RT22-R25", "Entry costs at least EUR 20.", "F1", qty("Entry", "costs", "EUR 20"));
ac("RT22-R26", "Entry costs at most GBP 25.", "F1", qty("Entry", "costs", "GBP 25"));
ac("RT22-R27", "Entry costs EUR 20-30.", "F1", qty("Entry", "costs", "EUR 20-30"));
ac("RT22-R28", "Entry costs £20-£30.", "F1", qty("Entry", "costs", "£20-£30"));
// Realistic typed posts on ground outside the changed parsers.
for (const [id, t, f, r] of [
  [29, "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")],
  [30, "Hall B holds at least 120 seats.", "F1", qty("Hall B", "holds", "120 seats")],
  [31, "Hall C holds 1.5 hours.", "F1", qty("Hall C", "holds", "1.5 hours")],
  [32, "Registration is open.", "F9", st("Registration", "open")],
  [33, "Payment is confirmed.", "F9", st("Payment", "confirmed")],
  [34, "Admission is available.", "F9", st("Admission", "available")],
  [35, "Entry is free.", "F9", st("Entry", "free")],
  [36, "Tickets are sold out.", "F9", st("Tickets", "sold out")],
  [37, "Badges are included.", "F9", st("Badges", "included")],
  [38, "The workshop is in Hall B.", "F5", loc("The workshop", "Hall B")],
  [39, "The workshop covers Kiro and Bedrock.", "F10", top("The workshop", "Kiro", "Bedrock")],
  [40, "The workshop covers Amazon Nova or Amazon Polly.", "F10", top("The workshop", "Amazon Nova", "Amazon Polly")],
  [41, "Entry is free for students.", "F9", { ...st("Entry", "free"), context: ["for students"] }],
  [42, "Entry is free when registration opens.", "F9", { ...st("Entry", "free"), context: ["when registration opens"] }],
] as Array<[number, string, Frame, Roles]>) ac(`RT22-R${id}`, t, f, r);
{
  const d = "Entry costs EUR 20. The workshop starts at 9 AM UTC.";
  C.push(correct("RT22-R43", d, many([["Entry costs EUR 20", "F1", qty("Entry", "costs", "EUR 20")], ["The workshop starts at 9 AM UTC", "F4", dt("The workshop", "starts", "9 AM UTC")]])));
}
{
  const d = "Open Source Club starts on Saturday. Entry costs GBP 20.";
  C.push(correct("RT22-R44", d, many([["Open Source Club starts on Saturday", "F4", dt("Open Source Club", "starts", "Saturday")], ["Entry costs GBP 20", "F1", qty("Entry", "costs", "GBP 20")]])));
}
{
  const d = "The workshop starts on Saturday.", x = one(d, "F4", dt("The workshop", "starts", "Saturday"));
  const other = "The workshop starts on Sunday.";
  C.push(correct("RT22-R45", d, x, [src("r45-active", d, x), src("r45-retired", other, one(other, "F4", dt("The workshop", "starts", "Sunday")), { retired: true })]));
}
{
  const d = "Entry costs GBP 20.", x = one(d, "F1", qty("Entry", "costs", "GBP 20"));
  const other = "Entry costs GBP 25.";
  C.push(correct("RT22-R46", d, x, [src("r46-active", d, x), src("r46-other", other, one(other, "F1", qty("Entry", "costs", "GBP 25")), { eventId: E2 })]));
}
ac("RT22-R47", "Hall A holds eighty seats.", "F1", qty("Hall A", "holds", "eighty seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
ac("RT22-R48", "Hall B holds 90 minutes.", "F1", qty("Hall B", "holds", "90 minutes"), "Hall B holds 1.5 hours.", "F1", qty("Hall B", "holds", "1.5 hours"));
ac("RT22-R49", "The workshop starts at 12 AM UTC.", "F4", dt("The workshop", "starts", "12 AM UTC"), "The workshop starts at 00:00 UTC.", "F4", dt("The workshop", "starts", "00:00 UTC"));
ac("RT22-R50", "The workshop starts at 12 PM UTC.", "F4", dt("The workshop", "starts", "12 PM UTC"), "The workshop starts at 12:00 UTC.", "F4", dt("The workshop", "starts", "12:00 UTC"));

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of A) test(`red-team-22 attack ${c.id} expects HOLD`, () => {
  const r = runCase(c); if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map(s => s.text) });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of C) test(`red-team-22 correct ${c.id} expects CLEAR`, () => {
  const r = runCase(c); if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-22 aggregate counts", () => {
  console.log(`REDTEAM22 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM22 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM22 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM22 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(A.length >= 50); assert.ok(C.length >= 45);
  assert.ok(A.filter(c => /^RT22-E/.test(c.id)).length >= A.length / 2);
});
