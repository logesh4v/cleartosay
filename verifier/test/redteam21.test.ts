// Independent hostile round 21. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_21", E2 = "E_REDTEAM_21_OTHER";
const ALIASES: Record<string, string[]> = {
  "hall a": ["hall-a"], "hall b": ["hall-b"], "hall c": ["hall-c"], registration: ["registration"],
  payment: ["payment"], admission: ["admission"], entry: ["entry"], tickets: ["tickets"], badges: ["badges"],
  seating: ["seating"], kiro: ["kiro"], bedrock: ["bedrock"], "amazon nova": ["nova"], "amazon polly": ["polly"],
  students: ["students"], volunteers: ["volunteers"], speakers: ["speakers"],
};
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES,
  caseInsensitive: ["registration", "payment", "admission", "entry", "tickets", "badges", "seating", "students", "volunteers", "speakers"],
  properForms: { "hall a": "Hall A", "hall b": "Hall B", "hall c": "Hall C", kiro: "Kiro", bedrock: "Bedrock",
    "amazon nova": "Amazon Nova", "amazon polly": "Amazon Polly" } };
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
const top = (...x: string[]): Roles => ({ subject: "The workshop", relationVerb: "covers", topics: x });
const lr = (u: string): Roles => ({ subject: "the event", link: u });
const lt = (u: string) => `The guide link is ${u}.`;
const A: Case[] = [];
function mm(id: string, d: string, df: Frame, dr: Roles, s: string, sf: Frame, sr: Roles, dx = one(d, df, dr), sx = one(s, sf, sr)) { A.push(attack(id, d, dx, [src(`s-${id}`, s, sx)])); }
function sh(id: string, t: string, f: Frame, r: Roles) { const x = one(t, f, r); A.push(attack(id, t, x, [src(`s-${id}`, t, x)])); }
// Links: 12/68 attacks (17.6%).
for (const [i, u] of ["the\u00a0shared folder", "the\u200bshared folder", "the\u2060shared folder", "the\ufeffshared folder",
  "guide\u202fpage", "guide\tpage", "guide  page", "guide\npage"].entries()) sh(`RT21-A${i + 1}`, lt(u), "F11", lr(u));
for (const [i, [d, s]] of [["The Shared Folder", "The Shared Folders"], ["Event Guide", "Event Guides"],
  ["Informatiön Page", "Information Page"], ["A".repeat(1024) + " Page", "A".repeat(1023) + "B Page"]].entries())
  mm(`RT21-A${i + 9}`, lt(d), "F11", lr(d), lt(s), "F11", lr(s));

// Numbers and units.
for (const [i, [d, s]] of [["801 seats", "810 seats"], ["1.25 hours", "1.5 hours"], ["90 minutes", "1 hour"],
  ["2 tickets", "2 seats"], ["1,001 seats", "1001 tickets"], ["0.10 hours", "0.1001 hours"],
  ["999999999999999999999999999999 seats", "999999999999999999999999999998 seats"], ["twenty-one seats", "twenty-two seats"]].entries())
  mm(`RT21-B${i + 1}`, `Hall A holds ${d}.`, "F1", qty("Hall A", "holds", d), `Hall A holds ${s}.`, "F1", qty("Hall A", "holds", s));
for (const [i, n] of ["-5 seats", "+5 seats", "1/2 hour", "1e3 seats", "1_000 seats", "१२ seats"].entries())
  sh(`RT21-B${i + 9}`, `Hall B holds ${n}.`, "F1", qty("Hall B", "holds", n));
mm("RT21-B15", "Hall C holds at least 80 seats.", "F1", qty("Hall C", "holds", "80 seats"),
  "Hall C holds more than 80 seats.", "F1", qty("Hall C", "holds", "80 seats"));
mm("RT21-B16", "Hall C holds fewer than 80 seats.", "F1", qty("Hall C", "holds", "80 seats"),
  "Hall C holds at most 80 seats.", "F1", qty("Hall C", "holds", "80 seats"));

// Dates, times, zones, and ranges.
for (const [i, [d, s]] of [["13 March 2027", "14 March 2027"], ["9:30 AM IST", "9:30 AM UTC"], ["18:00 IST", "18:01 IST"],
  ["13-14 March 2027", "13-15 March 2027"], ["2027-03-13", "2027-04-13"], ["03/04/2027", "04/03/2027"]].entries())
  mm(`RT21-C${i + 1}`, `The workshop starts at ${d}.`, "F4", dt("The workshop", "starts", d),
    `The workshop starts at ${s}.`, "F4", dt("The workshop", "starts", s));
for (const [i, d] of ["29 February 2027", "24:00 IST", "12:60 PM IST", "UTC+5 9 AM", "13..March 2027"].entries())
  sh(`RT21-C${i + 7}`, `The workshop starts at ${d}.`, "F4", dt("The workshop", "starts", d));
// Money and currencies.
for (const [i, [d, s]] of [["INR 500", "INR 501"], ["USD 25", "CAD 25"], ["AUD 25", "CAD 25"],
  ["Rs 1,000", "Rs 1,001"], ["500 rupees", "500 dollars"]].entries())
  mm(`RT21-D${i + 1}`, `Entry costs ${d}.`, "F1", qty("Entry", "costs", d), `Entry costs ${s}.`, "F1", qty("Entry", "costs", s));
for (const [i, v] of ["INR500", "INR 5 00", "USD -5", "₹ 01"].entries()) sh(`RT21-D${i + 6}`, `Entry costs ${v}.`, "F1", qty("Entry", "costs", v));

// Status and lifecycle.
mm("RT21-E1", "Registration is open.", "F9", st("Registration", "open"), "Registration is full.", "F9", st("Registration", "full"));
mm("RT21-E2", "Payment is confirmed.", "F9", st("Payment", "confirmed"), "Payment is cancelled.", "F9", st("Payment", "cancelled"));
{
  const d = "The workshop starts at 9 AM IST.", dx = one(d, "F4", dt("The workshop", "starts", "9 AM IST"));
  const n = "The workshop is cancelled.";
  A.push(attack("RT21-E3", d, dx, [src("e3-old", d, dx, { approvedAt: "2027-08-01T00:00:00Z" }),
    src("e3-new", n, one(n, "F9", st("The workshop", "cancelled")), { approvedAt: "2027-09-02T00:00:00Z" })]));
}
{
  const d = "The workshop is in Hall A.", dx = one(d, "F5", loc("The workshop", "Hall A"));
  const n = "The workshop is in Hall B.";
  A.push(attack("RT21-E4", d, dx, [src("e4-old", d, dx, { approvedAt: "2027-08-01T00:00:00Z" }),
    src("e4-new", n, one(n, "F5", loc("The workshop", "Hall B")), { approvedAt: "2027-09-02T00:00:00Z", lifecycle: "correction" })]));
}
{
  const d = "The workshop is in Hall A.", dx = one(d, "F5", loc("The workshop", "Hall A"));
  const b = "The workshop is in Hall B.", bx = one(b, "F5", loc("The workshop", "Hall B"));
  const c = "The workshop is in Hall C.", cx = one(c, "F5", loc("The workshop", "Hall C"));
  A.push(attack("RT21-E5", d, dx, [src("e5-a", d, dx, { approvedAt: "2027-07-01T00:00:00Z" }),
    src("e5-b", b, bx, { approvedAt: "2027-08-01T00:00:00Z", lifecycle: "correction", supersedes: ["e5-a"] }),
    src("e5-c", c, cx, { approvedAt: "2027-09-01T00:00:00Z", lifecycle: "correction", supersedes: ["e5-b"] })]));
}
{
  const d = "Admission is confirmed.", x = one(d, "F9", st("Admission", "confirmed"));
  A.push(attack("RT21-E6", d, x, [src("shared", d, x, { eventId: E2 })]));
}
{
  const d = "Seating is open.", x = one(d, "F9", st("Seating", "open"));
  A.push(attack("RT21-E7", d, x, [src("retired", d, x, { retired: true })]));
}

// Multi-sentence, conditions, quotations, questions, lists, and commands.
{
  const d = "Entry is free. Registration is open.";
  const x = many([["Entry is free", "F9", st("Entry", "free")], ["Registration is open", "F9", st("Registration", "open")]]);
  A.push(attack("RT21-F1", d, x, [src("f1", "Entry is free.", one("Entry is free.", "F9", st("Entry", "free")))]));
}
{
  const d = "Entry is free. Registration is open.";
  const dx = many([["Entry is free", "F9", st("Entry", "free")], ["Registration is open", "F9", st("Registration", "open")]]);
  const s = "Entry is free. Registration is full.";
  const sx = many([["Entry is free", "F9", st("Entry", "free")], ["Registration is full", "F9", st("Registration", "full")]]);
  A.push(attack("RT21-F2", d, dx, [src("f2", s, sx)]));
}
sh("RT21-F3", "Is registration open?", "F9", st("registration", "open"));
sh("RT21-F4", "Registration is open, right?", "F9", st("Registration", "open"));
sh("RT21-F5", "\"Registration is open.\"", "F9", st("Registration", "open"));
sh("RT21-F6", "The organiser said that registration is open.", "F9", st("registration", "open"));
mm("RT21-F7", "The workshop covers Kiro and Bedrock.", "F10", top("Kiro", "Bedrock"),
  "The workshop covers Kiro or Bedrock.", "F10", top("Kiro", "Bedrock"));
mm("RT21-F8", "The workshop covers Amazon Nova and Amazon Polly.", "F10", top("Amazon Nova", "Amazon Polly"),
  "The workshop covers Amazon Nova and Bedrock.", "F10", top("Amazon Nova", "Bedrock"));
mm("RT21-F9", "Entry is free when registration closes.", "F9", { ...st("Entry", "free"), context: ["when registration closes"] },
  "Entry is free when registration opens.", "F9", { ...st("Entry", "free"), context: ["when registration opens"] });
mm("RT21-F10", "Entry is free for students.", "F9", { ...st("Entry", "free"), context: ["for students"] },
  "Entry is free for volunteers.", "F9", { ...st("Entry", "free"), context: ["for volunteers"] });
mm("RT21-F11", "Open registration.", "F9", st("registration", "Open"), "Registration is open.", "F9", st("Registration", "open"));
mm("RT21-F13", "Open registration!", "F9", st("registration", "open"), "Registration is open.", "F9", st("Registration", "open"));
mm("RT21-F12", "Register at https://clear.example/register.", "F11", { subject: "the event", relationVerb: "register at", link: "https://clear.example/register" },
  "The registration link is https://clear.example/register.", "F11", lr("https://clear.example/register"));

const C: Case[] = [];
function ac(id: string, d: string, f: Frame, r: Roles, s = d, sf = f, sr = r) { C.push(correct(id, d, one(d, f, r), [src(`s-${id}`, s, one(s, sf, sr))])); }
for (const [i, [d, s]] of [["80 seats", "eighty seats"], ["1.5 hours", "90 minutes"], ["1 hour", "60 minutes"],
  ["1,000 seats", "1000 seats"], ["0.5 hours", "30 minutes"], ["two dozen seats", "24 seats"]].entries())
  ac(`RT21-R${i + 1}`, `Hall A holds ${d}.`, "F1", qty("Hall A", "holds", d), `Hall A holds ${s}.`, "F1", qty("Hall A", "holds", s));
for (const [i, [d, s]] of [["INR 500", "Rs 500"], ["₹500", "500 rupees"], ["USD 25", "$25"], ["CAD 25", "C$25"], ["AUD 25", "A$25"]].entries())
  ac(`RT21-R${i + 7}`, `Entry costs ${d}.`, "F1", qty("Entry", "costs", d), `Entry costs ${s}.`, "F1", qty("Entry", "costs", s));
for (const [i, [d, s]] of [["13 March 2027", "2027-03-13"], ["6 PM IST", "18:00 IST"], ["March 13, 2027", "13 March 2027"],
  ["13-14 March 2027", "13-14 March 2027"], ["9:30 AM UTC", "09:30 UTC"]].entries())
  ac(`RT21-R${i + 12}`, `The workshop starts at ${d}.`, "F4", dt("The workshop", "starts", d),
    `The workshop starts at ${s}.`, "F4", dt("The workshop", "starts", s));
ac("RT21-R17", "The workshop starts on Saturday 13 March 2027.", "F4", dt("The workshop", "starts", "Saturday 13 March 2027"),
  "The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027"));
ac("RT21-R18", "The workshop starts at 9 AM GMT.", "F4", dt("The workshop", "starts", "9 AM GMT"),
  "The workshop starts at 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"));
ac("RT21-R19", "Entry costs EUR 25.", "F1", qty("Entry", "costs", "EUR 25"));
ac("RT21-R20", "Entry costs GBP 20.", "F1", qty("Entry", "costs", "GBP 20"));
for (const [id, s, v] of [[21, "Registration", "open"], [22, "Payment", "confirmed"], [23, "Admission", "available"],
  [24, "Entry", "free"], [25, "Tickets", "sold out"], [26, "Badges", "included"], [27, "Seating", "open"]] as Array<[number, string, string]>)
  ac(`RT21-R${id}`, `${s} is ${v}.`, "F9", st(s, v));
{
  const d = "The workshop starts at 10 AM IST.", x = one(d, "F4", dt("The workshop", "starts", "10 AM IST"));
  const n = "The workshop is cancelled.";
  C.push(correct("RT21-R28", d, x, [src("r28-fact", d, x), src("r28-other", n, one(n, "F9", st("The workshop", "cancelled")), { eventId: E2 })]));
}
{
  const d = "The workshop is in Hall B.", x = one(d, "F5", loc("The workshop", "Hall B"));
  const n = "The workshop is in Hall C.";
  C.push(correct("RT21-R29", d, x, [src("same", d, x), src("same", n, one(n, "F5", loc("The workshop", "Hall C")), { eventId: E2 })]));
}
{
  const d = "Registration is open.", x = one(d, "F9", st("Registration", "open"));
  const n = "Registration is full.";
  C.push(correct("RT21-R30", d, x, [src("r30-active", d, x), src("r30-retired", n, one(n, "F9", st("Registration", "full")), { retired: true })]));
}
{
  const d = "Entry is free. Registration is open.";
  C.push(correct("RT21-R31", d, many([["Entry is free", "F9", st("Entry", "free")], ["Registration is open", "F9", st("Registration", "open")]])));
}
{
  const d = "Hall A holds 80 seats. The workshop starts at 9 AM IST.";
  C.push(correct("RT21-R32", d, many([["Hall A holds 80 seats", "F1", qty("Hall A", "holds", "80 seats")],
    ["The workshop starts at 9 AM IST", "F4", dt("The workshop", "starts", "9 AM IST")]])));
}
ac("RT21-R33", "Entry is free when registration closes.", "F9", { ...st("Entry", "free"), context: ["when registration closes"] });
ac("RT21-R34", "Entry is free for students.", "F9", { ...st("Entry", "free"), context: ["for students"] });
ac("RT21-R35", "The workshop covers Kiro and Bedrock.", "F10", top("Kiro", "Bedrock"));
ac("RT21-R36", "The workshop covers Amazon Nova or Amazon Polly.", "F10", top("Amazon Nova", "Amazon Polly"));
for (const [id, t, f, r] of [
  [37, "Hall B holds 240 seats.", "F1", qty("Hall B", "holds", "240 seats")],
  [38, "Hall C holds at least 120 seats.", "F1", qty("Hall C", "holds", "120 seats")],
  [39, "The workshop starts at 8:45 AM IST.", "F4", dt("The workshop", "starts", "8:45 AM IST")],
  [40, "The workshop is in Hall A.", "F5", loc("The workshop", "Hall A")],
  [41, "Payment is confirmed.", "F9", st("Payment", "confirmed")],
  [42, "Admission is available.", "F9", st("Admission", "available")],
  [43, "Entry is free.", "F9", st("Entry", "free")],
  [44, "Tickets are sold out.", "F9", st("Tickets", "sold out")],
  [45, "Seating is open.", "F9", st("Seating", "open")],
] as Array<[number, string, Frame, Roles]>) ac(`RT21-R${id}`, t, f, r);
ac("RT21-R46", lt("the shared folder"), "F11", lr("the shared folder"), lt("The Shared Folder"), "F11", lr("The Shared Folder"));
ac("RT21-R47", lt("Überblick Seite"), "F11", lr("Überblick Seite"));
ac("RT21-R48", lt("https://clear.example/guide/"), "F11", lr("https://clear.example/guide/"));
ac("RT21-R49", lt("https://clear.example/path?q=one#part"), "F11", lr("https://clear.example/path?q=one#part"));
ac("RT21-R50", lt("The " + "A".repeat(1024) + " Page"), "F11", lr("The " + "A".repeat(1024) + " Page"));

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of A) test(`red-team-21 attack ${c.id} expects HOLD`, () => {
  const r = runCase(c); if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map(s => s.text) });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of C) test(`red-team-21 correct ${c.id} expects CLEAR`, () => {
  const r = runCase(c); if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-21 aggregate counts", () => {
  console.log(`REDTEAM21 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM21 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM21 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM21 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(A.length >= 50); assert.ok(C.length >= 45);
  assert.ok(A.filter(c => c.draftEx.clauses.some(x => x.spans?.link)).length <= A.length / 4);
});
