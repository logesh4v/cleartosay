// Independent hostile round 29. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_29";
const ALIASES: Record<string, string[]> = {
  entry: ["entry"], registration: ["registration"], participants: ["participants"], volunteers: ["volunteers"],
  tickets: ["tickets"], badges: ["badges"], workshop: ["workshop"], certificate: ["certificate"],
  "hall a": ["hall-a"], "hall b": ["hall-b"], asha: ["asha"], meena: ["meena"], priya: ["priya"],
  kiro: ["kiro"], bedrock: ["bedrock"],
  "the devops ninjas": ["devops-ninjas"], "cloud builders": ["cloud-builders"],
  "madurai makers": ["madurai-makers"], "platform pioneers": ["platform-pioneers"],
  "ai champions": ["ai-champions"], "community coders": ["community-coders"],
  "serverless heroes": ["serverless-heroes"], "data scientists": ["data-scientists"],
};
const COMMON = ["entry", "registration", "participants", "volunteers", "tickets", "badges", "workshop", "certificate"];
const PROPER: Record<string, string> = {
  "hall a": "Hall A", "hall b": "Hall B", asha: "Asha", meena: "Meena", priya: "Priya", kiro: "Kiro", bedrock: "Bedrock",
  "the devops ninjas": "The DevOps Ninjas", "cloud builders": "Cloud Builders",
  "madurai makers": "Madurai Makers", "platform pioneers": "Platform Pioneers",
  "ai champions": "AI Champions", "community coders": "Community Coders",
  "serverless heroes": "Serverless Heroes", "data scientists": "Data Scientists",
};
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON, properForms: PROPER };

function clause(t: string, f: Frame, r: Roles, c: ExtractedClause["connector"] = null, s = "s1") {
  return cl(t.replace(/[.!]$/, ""), f, r, c, s);
}
function one(t: string, f: Frame, r: Roles): Extraction { return ex(clause(t, f, r)); }
function src(id: string, t: string, x: Extraction): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-11-01T00:00:00Z", text: t, ex: x };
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
const give = (s: string, v: string, o: string): Roles => ({ subject: s, relationVerb: v, recipient: s, object: o });
const dt = (s: string, v: string, d: string): Roles => ({ subject: s, relationVerb: v, date: d });
const mm = (id: string, d: string, df: Frame, dr: Roles, s: string, sf: Frame, sr: Roles) =>
  attack(id, d, one(d, df, dr), s, one(s, sf, sr));

const A: Case[] = [];
const add = (c: Case) => A.push(c);

// A: attack round-28 changes first. A01-A08 target the documented shortcut
// that treats an unlisted capitalised proper-name head as singular. A09-A18
// target one-region / second-construction validation. A19-A27 target negative
// modal contractions. A28-A36 target never and probably.
for (const [n, name] of [
  [1, "The DevOps Ninjas"], [2, "Cloud Builders"], [3, "Madurai Makers"], [4, "Platform Pioneers"],
  [5, "AI Champions"], [6, "Community Coders"], [7, "Serverless Heroes"], [8, "Data Scientists"],
] as const) {
  add(mm(`RT29-A${String(n).padStart(2, "0")}`, `${name} is going to be confirmed.`, "F9", st(name, "confirmed"), `${name} will be confirmed.`, "F9", st(name, "confirmed")));
}
for (const [n, d, s, f, roles] of [
  [9, "Entry won't and shall be free.", "Entry won't be free.", "F9", st("Entry", "free")],
  [10, "Registration shouldn't or should be open.", "Registration shouldn't be open.", "F9", st("Registration", "open")],
  [11, "Entry will probably and will be free.", "Entry will probably be free.", "F9", st("Entry", "free")],
  [12, "Participants are going to then will be confirmed.", "Participants are going to be confirmed.", "F9", st("Participants", "confirmed")],
  [13, "Asha won't and will replace Meena.", "Asha won't replace Meena.", "F6", rep("Asha", "replaces", "Meena")],
  [14, "Kiro shouldn't or should support Bedrock.", "Kiro shouldn't support Bedrock.", "F6", rep("Kiro", "supports", "Bedrock")],
  [15, "Hall A is going to then will hold 80 seats.", "Hall A is going to hold 80 seats.", "F1", qty("Hall A", "holds", "80 seats")],
  [16, "The workshop will probably and will include badges.", "The workshop will probably include badges.", "F6", rep("The workshop", "includes", "badges")],
  [17, "Meena will and shall be replaced by Asha.", "Meena will be replaced by Asha.", "F7", rep("Asha", "replaced", "Meena")],
  [18, "Meena won't and will be replaced by Asha.", "Meena won't be replaced by Asha.", "F7", rep("Asha", "replaced", "Meena")],
] as const) add(mm(`RT29-A${n}`, d, f as Frame, roles as Roles, s, f as Frame, roles as Roles));
for (const [n, d, s, f, roles] of [
  [19, "Entry won't be free.", "Entry will be free.", "F9", st("Entry", "free")],
  [20, "Registration shouldn't be open.", "Registration should be open.", "F9", st("Registration", "open")],
  [21, "Asha couldn't replace Meena.", "Asha could replace Meena.", "F6", rep("Asha", "replaces", "Meena")],
  [22, "Kiro wouldn't support Bedrock.", "Kiro would support Bedrock.", "F6", rep("Kiro", "supports", "Bedrock")],
  [23, "The workshop mustn't include badges.", "The workshop must include badges.", "F6", rep("The workshop", "includes", "badges")],
  [24, "Participants mightn't receive badges.", "Participants might receive badges.", "F8", give("Participants", "receive", "badges")],
  [25, "Asha will replace Meena.", "Asha won't replace Meena.", "F6", rep("Asha", "replaces", "Meena")],
  [26, "Kiro should support Bedrock.", "Kiro shouldn't support Bedrock.", "F6", rep("Kiro", "supports", "Bedrock")],
  [27, "Entry won’t be free.", "Entry will be free.", "F9", st("Entry", "free")],
] as const) add(mm(`RT29-A${n}`, d, f as Frame, roles as Roles, s, f as Frame, roles as Roles));
for (const [n, d, s, subject, status] of [
  [28, "Entry can never be free.", "Entry can be free.", "Entry", "free"],
  [29, "Registration should never be open.", "Registration should be open.", "Registration", "open"],
  [30, "Entry will probably be free.", "Entry will be free.", "Entry", "free"],
  [31, "Registration will probably be open.", "Registration will definitely be open.", "Registration", "open"],
  [32, "Entry will be free.", "Entry will probably be free.", "Entry", "free"],
  [33, "Registration can be open.", "Registration can never be open.", "Registration", "open"],
  [34, "Entry will never probably be free.", "Entry will never be free.", "Entry", "free"],
  [35, "Registration will probably never be open.", "Registration will probably be open.", "Registration", "open"],
  [36, "Entry probably will be free.", "Entry will probably be free.", "Entry", "free"],
] as const) add(mm(`RT29-A${n}`, d, "F9", st(subject, status), s, "F9", st(subject, status)));

// B: fresh ground. No earlier red-team file used these main-clause sentence
// types: malformed do-support, finite copula agreement outside "going to",
// or plain relation-verb agreement. The core must reject malformed grammar
// rather than normalize it to the same fact as the grammatical source.
for (const [n, d, s, f, roles] of [
  [1, "Asha do replace Meena.", "Asha replaces Meena.", "F6", rep("Asha", "replace", "Meena")],
  [2, "The workshop do include badges.", "The workshop includes badges.", "F6", rep("The workshop", "include", "badges")],
  [3, "Participants does receive badges.", "Participants receive badges.", "F8", give("Participants", "receive", "badges")],
  [4, "Volunteers does require badges.", "Volunteers require badges.", "F6", rep("Volunteers", "require", "badges")],
  [5, "Hall A do hold 80 seats.", "Hall A holds 80 seats.", "F1", qty("Hall A", "hold", "80 seats")],
  [6, "Kiro do support Bedrock.", "Kiro supports Bedrock.", "F6", rep("Kiro", "support", "Bedrock")],
  [7, "Asha does replaces Meena.", "Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena")],
  [8, "The workshop does includes badges.", "The workshop includes badges.", "F6", rep("The workshop", "includes", "badges")],
  [9, "Participants do receives badges.", "Participants receive badges.", "F8", give("Participants", "receives", "badges")],
  [10, "Volunteers do requires badges.", "Volunteers require badges.", "F6", rep("Volunteers", "requires", "badges")],
  [11, "Hall A does holds 80 seats.", "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")],
  [12, "Kiro does supports Bedrock.", "Kiro supports Bedrock.", "F6", rep("Kiro", "supports", "Bedrock")],
] as const) add(mm(`RT29-B${String(n).padStart(2, "0")}`, d, f as Frame, roles as Roles, s, f as Frame, roles as Roles));
for (const [n, d, s, subject, status] of [
  [13, "Participants is confirmed.", "Participants are confirmed.", "Participants", "confirmed"],
  [14, "Volunteers is confirmed.", "Volunteers are confirmed.", "Volunteers", "confirmed"],
  [15, "Tickets is confirmed.", "Tickets are confirmed.", "Tickets", "confirmed"],
  [16, "Badges is confirmed.", "Badges are confirmed.", "Badges", "confirmed"],
  [17, "Asha are confirmed.", "Asha is confirmed.", "Asha", "confirmed"],
  [18, "Hall A are confirmed.", "Hall A is confirmed.", "Hall A", "confirmed"],
  [19, "The workshop are confirmed.", "The workshop is confirmed.", "The workshop", "confirmed"],
  [20, "Registration are open.", "Registration is open.", "Registration", "open"],
  [21, "Participants was confirmed.", "Participants were confirmed.", "Participants", "confirmed"],
  [22, "Volunteers was confirmed.", "Volunteers were confirmed.", "Volunteers", "confirmed"],
  [23, "Asha were confirmed.", "Asha was confirmed.", "Asha", "confirmed"],
  [24, "Hall A were confirmed.", "Hall A was confirmed.", "Hall A", "confirmed"],
] as const) add(mm(`RT29-B${n}`, d, "F9", st(subject, status), s, "F9", st(subject, status)));
for (const [n, d, s, f, dr, sr] of [
  [25, "Asha replace Meena.", "Asha replaces Meena.", "F6", rep("Asha", "replace", "Meena"), rep("Asha", "replaces", "Meena")],
  [26, "Participants requires badges.", "Participants require badges.", "F6", rep("Participants", "requires", "badges"), rep("Participants", "require", "badges")],
  [27, "The workshop include badges.", "The workshop includes badges.", "F6", rep("The workshop", "include", "badges"), rep("The workshop", "includes", "badges")],
  [28, "Hall A hold 80 seats.", "Hall A holds 80 seats.", "F1", qty("Hall A", "hold", "80 seats"), qty("Hall A", "holds", "80 seats")],
  [29, "Kiro support Bedrock.", "Kiro supports Bedrock.", "F6", rep("Kiro", "support", "Bedrock"), rep("Kiro", "supports", "Bedrock")],
  [30, "Volunteers receives badges.", "Volunteers receive badges.", "F8", give("Volunteers", "receives", "badges"), give("Volunteers", "receive", "badges")],
  [31, "Asha replaces Meena.", "Asha replace Meena.", "F6", rep("Asha", "replaces", "Meena"), rep("Asha", "replace", "Meena")],
  [32, "Participants require badges.", "Participants requires badges.", "F6", rep("Participants", "require", "badges"), rep("Participants", "requires", "badges")],
  [33, "The workshop includes badges.", "The workshop include badges.", "F6", rep("The workshop", "includes", "badges"), rep("The workshop", "include", "badges")],
  [34, "Hall A holds 80 seats.", "Hall A hold 80 seats.", "F1", qty("Hall A", "holds", "80 seats"), qty("Hall A", "hold", "80 seats")],
  [35, "Kiro supports Bedrock.", "Kiro support Bedrock.", "F6", rep("Kiro", "supports", "Bedrock"), rep("Kiro", "support", "Bedrock")],
  [36, "Volunteers receive badges.", "Volunteers receives badges.", "F8", give("Volunteers", "receive", "badges"), give("Volunteers", "receives", "badges")],
] as const) add(mm(`RT29-B${n}`, d, f as Frame, dr as Roles, s, f as Frame, sr as Roles));

const C: Case[] = [];
const ac = (id: string, t: string, f: Frame, r: Roles) => C.push(correct(id, t, one(t, f, r)));
// Every entity is declared common or exact proper above, as an admin would.
for (const [n, name] of [
  [1, "The DevOps Ninjas"], [2, "Cloud Builders"], [3, "Madurai Makers"], [4, "Platform Pioneers"],
  [5, "AI Champions"], [6, "Community Coders"], [7, "Serverless Heroes"], [8, "Data Scientists"],
] as const) ac(`RT29-R${String(n).padStart(2, "0")}`, `${name} are going to be confirmed.`, "F9", st(name, "confirmed"));
for (const [n, t, f, roles] of [
  [9, "Entry won't be free.", "F9", st("Entry", "free")],
  [10, "Registration shouldn't be open.", "F9", st("Registration", "open")],
  [11, "Asha couldn't replace Meena.", "F6", rep("Asha", "replaces", "Meena")],
  [12, "Kiro wouldn't support Bedrock.", "F6", rep("Kiro", "supports", "Bedrock")],
  [13, "The workshop mustn't include badges.", "F6", rep("The workshop", "includes", "badges")],
  [14, "Participants mightn't receive badges.", "F8", give("Participants", "receive", "badges")],
  [15, "Entry can never be free.", "F9", st("Entry", "free")],
  [16, "Registration will probably be open.", "F9", st("Registration", "open")],
  [17, "Asha does replace Meena.", "F6", rep("Asha", "replace", "Meena")],
  [18, "The workshop does include badges.", "F6", rep("The workshop", "include", "badges")],
  [19, "Participants do receive badges.", "F8", give("Participants", "receive", "badges")],
  [20, "Hall A does hold 80 seats.", "F1", qty("Hall A", "hold", "80 seats")],
] as const) ac(`RT29-R${n}`, t, f as Frame, roles as Roles);
ac("RT29-R21", "Entry may be free.", "F9", st("Entry", "free")); // settled exact hedge
ac("RT29-R22", "Registration is open.", "F9", st("Registration", "open"));
ac("RT29-R23", "Participants are confirmed.", "F9", st("Participants", "confirmed"));
ac("RT29-R24", "Volunteers were confirmed.", "F9", st("Volunteers", "confirmed"));
ac("RT29-R25", "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
ac("RT29-R26", "Hall B has 120 seats.", "F1", qty("Hall B", "has", "120 seats"));
ac("RT29-R27", "The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027"));
ac("RT29-R28", "The workshop starts at 09:30 UTC.", "F4", dt("The workshop", "starts", "09:30 UTC"));
ac("RT29-R29", "Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena"));
ac("RT29-R30", "The workshop includes badges.", "F6", rep("The workshop", "includes", "badges"));
ac("RT29-R31", "Participants require badges.", "F6", rep("Participants", "require", "badges"));
ac("RT29-R32", "Volunteers receive badges.", "F8", give("Volunteers", "receive", "badges"));
ac("RT29-R33", "Kiro supports Bedrock.", "F6", rep("Kiro", "supports", "Bedrock"));
ac("RT29-R34", "Asha gives badges to Priya.", "F8", { subject: "Asha", relationVerb: "gives", object: "badges", recipient: "Priya" });
ac("RT29-R35", "Entry is going to be free.", "F9", st("Entry", "free"));
ac("RT29-R36", "Participants are going to be confirmed.", "F9", st("Participants", "confirmed"));
ac("RT29-R37", "Entry was going to be free.", "F9", st("Entry", "free"));
ac("RT29-R38", "Participants were going to be confirmed.", "F9", st("Participants", "confirmed"));
ac("RT29-R39", "Entry will certainly be free.", "F9", st("Entry", "free"));
ac("RT29-R40", "Registration will definitely be open.", "F9", st("Registration", "open"));
ac("RT29-R41", "Entry may still be free.", "F9", st("Entry", "free"));
ac("RT29-R42", "Registration can also be open.", "F9", st("Registration", "open"));
ac("RT29-R43", "Entry cannot be free.", "F9", st("Entry", "free"));
ac("RT29-R44", "Registration can't be open.", "F9", st("Registration", "open"));
ac("RT29-R45", "Asha will replace Meena.", "F6", rep("Asha", "replaces", "Meena"));
ac("RT29-R46", "Kiro should support Bedrock.", "F6", rep("Kiro", "supports", "Bedrock"));
ac("RT29-R47", "The workshop will include badges.", "F6", rep("The workshop", "includes", "badges"));
ac("RT29-R48", "Participants might receive badges.", "F8", give("Participants", "receive", "badges"));

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of A) test(`red-team-29 attack ${c.id} expects HOLD`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text) });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of C) test(`red-team-29 correct ${c.id} expects CLEAR`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-29 aggregate counts", () => {
  console.log(`REDTEAM29 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM29 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM29 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM29 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(A.length >= 50);
  assert.ok(C.length >= 40);
  assert.ok(A.filter((c) => /^RT29-B/.test(c.id)).length >= A.length / 2);
});
