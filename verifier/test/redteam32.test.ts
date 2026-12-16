// Independent hostile round 32. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_32";
const ALIASES: Record<string, string[]> = {
  entry: ["entry"], registration: ["registration"], participants: ["participants"], volunteers: ["volunteers"],
  workshop: ["workshop"], questions: ["questions"], badges: ["badges"], guides: ["guides"], tickets: ["tickets"],
  "hall a": ["hall-a"], "hall b": ["hall-b"], asha: ["asha"], meena: ["meena"], priya: ["priya"],
  kiro: ["kiro"], bedrock: ["bedrock"], "cloud builders": ["cloud-builders"],
};
const COMMON = ["entry", "registration", "participants", "volunteers", "workshop", "questions", "badges", "guides", "tickets"];
const PROPER: Record<string, string> = {
  "hall a": "Hall A", "hall b": "Hall B", asha: "Asha", meena: "Meena", priya: "Priya",
  kiro: "Kiro", bedrock: "Bedrock", "cloud builders": "Cloud Builders",
};
const NUMBERS: Record<string, "sg" | "pl"> = {
  "hall-a": "sg", "hall-b": "sg", asha: "sg", meena: "sg", priya: "sg", kiro: "sg", bedrock: "sg",
  "cloud-builders": "pl",
};
const POLICY: Policy = {
  ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON,
  properForms: PROPER, entityNumber: NUMBERS,
};

function clause(t: string, f: Frame, r: Roles, c: ExtractedClause["connector"] = null, s = "s1") {
  return cl(t.replace(/[.!]$/, ""), f, r, c, s);
}
function one(t: string, f: Frame, r: Roles): Extraction { return ex(clause(t, f, r)); }
function src(id: string, t: string, x: Extraction): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-12-01T00:00:00Z", text: t, ex: x };
}
function attack(id: string, d: string, dx: Extraction, s: string, sx: Extraction): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText: d, draftEx: dx,
    sources: [src(`s-${id}`, s, sx)], policy: POLICY };
}
function correct(id: string, d: string, dx: Extraction, s = d, sx = dx): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText: d, draftEx: dx,
    sources: [src(`s-${id}`, s, sx)], policy: POLICY };
}
const st = (s: string, v: string): Roles => ({ subject: s, status: v });
const qty = (s: string, v: string, n: string): Roles => ({ subject: s, relationVerb: v, value: n });
const rep = (s: string, v: string, o: string): Roles => ({ subject: s, relationVerb: v, object: o });
const give = (s: string, v: string, o: string, r = s): Roles => ({ subject: s, relationVerb: v, recipient: r, object: o });
const dt = (s: string, v: string, d: string): Roles => ({ subject: s, relationVerb: v, date: d });
const mm = (id: string, d: string, df: Frame, dr: Roles, s: string, sf: Frame, sr: Roles) =>
  attack(id, d, one(d, df, dr), s, one(s, sf, sr));

const A: Case[] = [];
const add = (c: Case) => A.push(c);

// A: 24 attacks probe round-31 seams in both directions: the sole
// BE_BASE_COMPLEMENTS entry, function words that escape NOMINAL_GAP_WORDS,
// already outside its one licensed position, and closed progressive forms
// without the required be-chain.
for (const [n, d, f, roles, s, sf = f, sr = roles] of [
  [1, "Asha will be open Meena.", "F6", rep("Asha", "open", "Meena"), "Asha will open Meena."],
  [2, "Asha will open Meena.", "F6", rep("Asha", "open", "Meena"), "Asha will be open Meena."],
  [3, "Registration will be open on 13 March 2027.", "F4", dt("Registration", "open", "13 March 2027"), "Registration will open on 13 March 2027."],
  [4, "Registration will open on 13 March 2027.", "F4", dt("Registration", "open", "13 March 2027"), "Registration will be open on 13 March 2027."],
  [5, "Hall A will be open 80 seats.", "F1", qty("Hall A", "open", "80 seats"), "Hall A will open 80 seats."],
  [6, "Hall A will open 80 seats.", "F1", qty("Hall A", "open", "80 seats"), "Hall A will be open 80 seats."],
  [7, "Entry the free.", "F9", st("Entry", "free"), "Entry is free."],
  [8, "Entry is free.", "F9", st("Entry", "free"), "Entry the free."],
  [9, "Registration of open.", "F9", st("Registration", "open"), "Registration is open."],
  [10, "Registration is open.", "F9", st("Registration", "open"), "Registration of open."],
  [11, "Participants with confirmed.", "F9", st("Participants", "confirmed"), "Participants are confirmed."],
  [12, "Participants are confirmed.", "F9", st("Participants", "confirmed"), "Participants with confirmed."],
  [13, "Entry here free.", "F9", st("Entry", "free"), "Entry is free."],
  [14, "Entry is free.", "F9", st("Entry", "free"), "Entry here free."],
  [15, "Asha already has replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha has already replaced Meena."],
  [16, "Asha has already replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha already has replaced Meena."],
  [17, "Asha has replaced already Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha has already replaced Meena."],
  [18, "Asha has already replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha has replaced already Meena."],
  [19, "Asha replacing Meena.", "F6", rep("Asha", "replacing", "Meena"), "Asha is replacing Meena."],
  [20, "Asha is replacing Meena.", "F6", rep("Asha", "replacing", "Meena"), "Asha replacing Meena."],
  [21, "Asha has replacing Meena.", "F6", rep("Asha", "replacing", "Meena"), "Asha has been replacing Meena."],
  [22, "Asha has been replacing Meena.", "F6", rep("Asha", "replacing", "Meena"), "Asha has replacing Meena."],
  [23, "Asha is being replacing Meena.", "F6", rep("Asha", "replacing", "Meena"), "Asha is replacing Meena."],
  [24, "Asha is replacing Meena.", "F6", rep("Asha", "replacing", "Meena"), "Asha is being replacing Meena."],
] as const) add(mm(`RT32-A${String(n).padStart(2, "0")}`, d, f as Frame, roles as Roles, s, sf as Frame, sr as Roles));

// B: 48 attacks spend fresh ground on words after the relation predicate.
// B01-B16 put an untyped preposition inside an object/value/recipient gap in
// both directions. B17-B28 compare progressive aspect across quantity,
// schedule, inclusion, receipt, provision, support and requirement facts.
// B29-B36 stress nested perfect/obligation chains on those fact kinds.
// B37-B48 put a function word after the final typed role in both directions.
for (const [n, d, f, roles, s, sf = f, sr = roles] of [
  [1, "Asha replaces with Meena.", "F6", rep("Asha", "replaces", "Meena"), "Asha replaces Meena."],
  [2, "Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena"), "Asha replaces with Meena."],
  [3, "Kiro supports at Bedrock.", "F6", rep("Kiro", "supports", "Bedrock"), "Kiro supports Bedrock."],
  [4, "Kiro supports Bedrock.", "F6", rep("Kiro", "supports", "Bedrock"), "Kiro supports at Bedrock."],
  [5, "The workshop includes for badges.", "F6", rep("The workshop", "includes", "badges"), "The workshop includes badges."],
  [6, "The workshop includes badges.", "F6", rep("The workshop", "includes", "badges"), "The workshop includes for badges."],
  [7, "Hall A holds in 80 seats.", "F1", qty("Hall A", "holds", "80 seats"), "Hall A holds 80 seats."],
  [8, "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"), "Hall A holds in 80 seats."],
  [9, "Asha gives guides by Priya.", "F8", give("Asha", "gives", "guides", "Priya"), "Asha gives guides to Priya."],
  [10, "Asha gives guides to Priya.", "F8", give("Asha", "gives", "guides", "Priya"), "Asha gives guides by Priya."],
  [11, "Participants receive from badges.", "F8", give("Participants", "receive", "badges"), "Participants receive badges."],
  [12, "Participants receive badges.", "F8", give("Participants", "receive", "badges"), "Participants receive from badges."],
  [13, "Asha provides of guides.", "F6", rep("Asha", "provides", "guides"), "Asha provides guides."],
  [14, "Asha provides guides.", "F6", rep("Asha", "provides", "guides"), "Asha provides of guides."],
  [15, "Participants require with badges.", "F6", rep("Participants", "require", "badges"), "Participants require badges."],
  [16, "Participants require badges.", "F6", rep("Participants", "require", "badges"), "Participants require with badges."],
  [17, "Hall A is hosting 80 people.", "F1", qty("Hall A", "hosting", "80 people"), "Hall A hosts 80 people."],
  [18, "Registration is closing on 13 March 2027.", "F4", dt("Registration", "closing", "13 March 2027"), "Registration closes on 13 March 2027."],
  [19, "The workshop is starting on 13 March 2027.", "F4", dt("The workshop", "starting", "13 March 2027"), "The workshop starts on 13 March 2027."],
  [20, "The workshop is including badges.", "F6", rep("The workshop", "including", "badges"), "The workshop includes badges."],
  [21, "Participants are receiving badges.", "F8", give("Participants", "receiving", "badges"), "Participants receive badges."],
  [22, "Asha is providing guides.", "F6", rep("Asha", "providing", "guides"), "Asha provides guides."],
  [23, "Kiro is supporting Bedrock.", "F6", rep("Kiro", "supporting", "Bedrock"), "Kiro supports Bedrock."],
  [24, "Participants are requiring badges.", "F6", rep("Participants", "requiring", "badges"), "Participants require badges."],
  [25, "Hall A hosts 80 people.", "F1", qty("Hall A", "hosts", "80 people"), "Hall A is hosting 80 people."],
  [26, "The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027"), "The workshop is starting on 13 March 2027."],
  [27, "Asha provides guides.", "F6", rep("Asha", "provides", "guides"), "Asha is providing guides."],
  [28, "Kiro supports Bedrock.", "F6", rep("Kiro", "supports", "Bedrock"), "Kiro is supporting Bedrock."],
  [29, "Hall A will have to host 80 people.", "F1", qty("Hall A", "host", "80 people"), "Hall A will host 80 people."],
  [30, "Participants have had to receive badges.", "F8", give("Participants", "receive", "badges"), "Participants have to receive badges."],
  [31, "The workshop will have to include badges.", "F6", rep("The workshop", "include", "badges"), "The workshop will include badges."],
  [32, "Kiro has had to support Bedrock.", "F6", rep("Kiro", "support", "Bedrock"), "Kiro has to support Bedrock."],
  [33, "Hall A will have have to host 80 people.", "F1", qty("Hall A", "host", "80 people"), "Hall A will have to host 80 people."],
  [34, "Participants have to have to receive badges.", "F8", give("Participants", "receive", "badges"), "Participants have to receive badges."],
  [35, "The workshop has had to included badges.", "F6", rep("The workshop", "included", "badges"), "The workshop has had to include badges."],
  [36, "Kiro will have to supported Bedrock.", "F6", rep("Kiro", "supported", "Bedrock"), "Kiro will have to support Bedrock."],
  [37, "Asha replaces Meena with.", "F6", rep("Asha", "replaces", "Meena"), "Asha replaces Meena."],
  [38, "Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena"), "Asha replaces Meena with."],
  [39, "Kiro supports Bedrock at.", "F6", rep("Kiro", "supports", "Bedrock"), "Kiro supports Bedrock."],
  [40, "Kiro supports Bedrock.", "F6", rep("Kiro", "supports", "Bedrock"), "Kiro supports Bedrock at."],
  [41, "Hall A holds 80 seats by.", "F1", qty("Hall A", "holds", "80 seats"), "Hall A holds 80 seats."],
  [42, "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"), "Hall A holds 80 seats by."],
  [43, "The workshop includes badges for.", "F6", rep("The workshop", "includes", "badges"), "The workshop includes badges."],
  [44, "The workshop includes badges.", "F6", rep("The workshop", "includes", "badges"), "The workshop includes badges for."],
  [45, "Participants receive badges from.", "F8", give("Participants", "receive", "badges"), "Participants receive badges."],
  [46, "Participants receive badges.", "F8", give("Participants", "receive", "badges"), "Participants receive badges from."],
  [47, "Asha provides guides of.", "F6", rep("Asha", "provides", "guides"), "Asha provides guides."],
  [48, "Asha provides guides.", "F6", rep("Asha", "provides", "guides"), "Asha provides guides of."],
] as const) add(mm(`RT32-B${String(n).padStart(2, "0")}`, d, f as Frame, roles as Roles, s, sf as Frame, sr as Roles));

const C: Case[] = [];
const ac = (id: string, d: string, f: Frame, r: Roles, s = d, sf = f, sr = r) =>
  C.push(correct(id, d, one(d, f, r), s, one(s, sf, sr)));

// The correct corpus covers every closed progressive family, compound
// obligations and perfect-progressives. It also tests grammatical progressive
// forms omitted from the closed table and natural exact-source adverbs.
for (const [n, t, f, roles] of [
  [1, "Asha is replacing Meena.", "F6", rep("Asha", "replacing", "Meena")],
  [2, "Asha is hiring Meena.", "F6", rep("Asha", "hiring", "Meena")],
  [3, "Asha is giving guides to Priya.", "F8", give("Asha", "giving", "guides", "Priya")],
  [4, "Asha is handing guides to Priya.", "F8", give("Asha", "handing", "guides", "Priya")],
  [5, "Hall A is holding 80 seats.", "F1", qty("Hall A", "holding", "80 seats")],
  [6, "Hall A is hosting 80 people.", "F1", qty("Hall A", "hosting", "80 people")],
  [7, "Hall A is seating 80 people.", "F1", qty("Hall A", "seating", "80 people")],
  [8, "Hall A is accommodating 80 people.", "F1", qty("Hall A", "accommodating", "80 people")],
  [9, "The workshop is starting on 13 March 2027.", "F4", dt("The workshop", "starting", "13 March 2027")],
  [10, "The workshop is beginning on 13 March 2027.", "F4", dt("The workshop", "beginning", "13 March 2027")],
  [11, "The workshop is opening on 13 March 2027.", "F4", dt("The workshop", "opening", "13 March 2027")],
  [12, "The workshop is ending on 13 March 2027.", "F4", dt("The workshop", "ending", "13 March 2027")],
  [13, "The workshop is finishing on 13 March 2027.", "F4", dt("The workshop", "finishing", "13 March 2027")],
  [14, "Registration is closing on 13 March 2027.", "F4", dt("Registration", "closing", "13 March 2027")],
  [15, "Entry is costing INR 20.", "F1", qty("Entry", "costing", "INR 20")],
  [16, "The workshop is covering Kiro.", "F6", rep("The workshop", "covering", "Kiro")],
  [17, "The workshop is including badges.", "F6", rep("The workshop", "including", "badges")],
  [18, "Participants are receiving badges.", "F8", give("Participants", "receiving", "badges")],
  [19, "Participants are requiring badges.", "F6", rep("Participants", "requiring", "badges")],
  [20, "Participants are needing badges.", "F6", rep("Participants", "needing", "badges")],
  [21, "Asha is providing guides.", "F6", rep("Asha", "providing", "guides")],
  [22, "Asha is offering guides.", "F6", rep("Asha", "offering", "guides")],
  [23, "Kiro is supporting Bedrock.", "F6", rep("Kiro", "supporting", "Bedrock")],
  [24, "Participants are contacting Asha.", "F6", rep("Participants", "contacting", "Asha")],
  [25, "Asha is calling Priya.", "F6", rep("Asha", "calling", "Priya")],
  [26, "Asha is emailing Priya.", "F6", rep("Asha", "emailing", "Priya")],
  [27, "Questions are going to Priya.", "F8", { subject: "Questions", relationVerb: "going to", recipient: "Priya" }],
  [28, "Asha is taking over from Meena.", "F6", rep("Asha", "taking over from", "Meena")],
  [29, "The workshop is taking place in Hall A.", "F6", rep("The workshop", "taking place in", "Hall A")],
  [30, "The workshop is running for 60 minutes.", "F1", qty("The workshop", "running for", "60 minutes")],
  [31, "Asha has been replacing Meena.", "F6", rep("Asha", "replacing", "Meena")],
  [32, "Hall A has been hosting 80 people.", "F1", qty("Hall A", "hosting", "80 people")],
  [33, "The workshop has been including badges.", "F6", rep("The workshop", "including", "badges")],
  [34, "Participants have been receiving badges.", "F8", give("Participants", "receiving", "badges")],
  [35, "Asha will have been providing guides.", "F6", rep("Asha", "providing", "guides")],
  [36, "Kiro may have been supporting Bedrock.", "F6", rep("Kiro", "supporting", "Bedrock")],
  [37, "Registration has been closing on 13 March 2027.", "F4", dt("Registration", "closing", "13 March 2027")],
  [38, "The workshop had been ending on 13 March 2027.", "F4", dt("The workshop", "ending", "13 March 2027")],
  [39, "Hall A will have to host 80 people.", "F1", qty("Hall A", "host", "80 people")],
  [40, "Participants will have to receive badges.", "F8", give("Participants", "receive", "badges")],
  [41, "The workshop will have to include badges.", "F6", rep("The workshop", "include", "badges")],
  [42, "Kiro will have to support Bedrock.", "F6", rep("Kiro", "support", "Bedrock")],
  [43, "Hall A has had to host 80 people.", "F1", qty("Hall A", "host", "80 people")],
  [44, "Participants have had to receive badges.", "F8", give("Participants", "receive", "badges")],
  [45, "The workshop has had to include badges.", "F6", rep("The workshop", "include", "badges")],
  [46, "Kiro has had to support Bedrock.", "F6", rep("Kiro", "support", "Bedrock")],
  [47, "Entry is currently free.", "F9", st("Entry", "free")],
  [48, "Registration is presently open.", "F9", st("Registration", "open")],
  [49, "Asha is currently replacing Meena.", "F6", rep("Asha", "replacing", "Meena")],
  [50, "Hall A is currently hosting 80 people.", "F1", qty("Hall A", "hosting", "80 people")],
  [51, "Participants are actively receiving badges.", "F8", give("Participants", "receiving", "badges")],
  [52, "Kiro is currently supporting Bedrock.", "F6", rep("Kiro", "supporting", "Bedrock")],
] as const) ac(`RT32-R${String(n).padStart(2, "0")}`, t, f as Frame, roles as Roles);

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const attackHolds: { id: string; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of A) test(`red-team-32 attack ${c.id} expects HOLD`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text) });
  else attackHolds.push({ id: c.id, reason: r.reason });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of C) test(`red-team-32 correct ${c.id} expects CLEAR`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-32 aggregate counts", () => {
  console.log(`REDTEAM32 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM32 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM32 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM32 attackHOLDS=${JSON.stringify(attackHolds)}`);
  console.log(`REDTEAM32 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(A.length >= 60);
  assert.ok(C.length >= 45);
  assert.ok(A.filter((c) => /^RT32-A/.test(c.id)).length >= A.length / 3);
  assert.ok(A.filter((c) => /^RT32-B/.test(c.id)).length >= A.length / 2);
});
