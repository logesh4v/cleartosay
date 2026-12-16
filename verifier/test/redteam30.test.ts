// Independent hostile round 30. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_30";
const ALIASES: Record<string, string[]> = {
  entry: ["entry"], registration: ["registration"], participants: ["participants"], volunteers: ["volunteers"],
  workshop: ["workshop"], badges: ["badges"], guides: ["guides"], tickets: ["tickets"],
  "hall a": ["hall-a"], "hall b": ["hall-b"], asha: ["asha"], meena: ["meena"], priya: ["priya"],
  kiro: ["kiro"], bedrock: ["bedrock"], orion: ["orion"],
  "cloud builders": ["cloud-builders"], "platform pioneers": ["platform-pioneers"],
};
const COMMON = ["entry", "registration", "participants", "volunteers", "workshop", "badges", "guides", "tickets"];
const PROPER: Record<string, string> = {
  "hall a": "Hall A", "hall b": "Hall B", asha: "Asha", meena: "Meena", priya: "Priya",
  kiro: "Kiro", bedrock: "Bedrock", orion: "Orion",
  "cloud builders": "Cloud Builders", "platform pioneers": "Platform Pioneers",
};
const NUMBERS: Record<string, "sg" | "pl"> = {
  "hall-a": "sg", "hall-b": "sg", asha: "sg", meena: "sg", priya: "sg", kiro: "sg", bedrock: "sg", orion: "sg",
  "cloud-builders": "pl", "platform-pioneers": "pl",
};
const POLICY: Policy = {
  ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: COMMON,
  properForms: PROPER, entityNumber: NUMBERS,
};
// The settled unknown-number rule is tested with declared proper forms but no
// number metadata. Different written finite forms must not support each other.
const UNKNOWN_POLICY: Policy = { ...POLICY, entityNumber: {} };

function clause(t: string, f: Frame, r: Roles, c: ExtractedClause["connector"] = null, s = "s1") {
  return cl(t.replace(/[.!]$/, ""), f, r, c, s);
}
function one(t: string, f: Frame, r: Roles): Extraction { return ex(clause(t, f, r)); }
function src(id: string, t: string, x: Extraction): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-12-01T00:00:00Z", text: t, ex: x };
}
function attack(id: string, d: string, dx: Extraction, s: string, sx: Extraction, policy = POLICY): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText: d, draftEx: dx,
    sources: [src(`s-${id}`, s, sx)], policy };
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
const pas = (agent: string, v: string, object: string): Roles => ({ subject: agent, relationVerb: v, object });
const mm = (id: string, d: string, df: Frame, dr: Roles, s: string, sf: Frame, sr: Roles, policy = POLICY) =>
  attack(id, d, one(d, df, dr), s, one(s, sf, sr), policy);

const A: Case[] = [];
const add = (c: Case) => A.push(c);

// A: the round-29 fix surfaces first: declared number, unknown number, passive
// morphology, and do-support. These are 32 attacks before the fresh aspect and
// semi-modal sentence types below.
for (const [n, d, s, f, dr, sr] of [
  [1, "Orion are confirmed.", "Orion is confirmed.", "F9", st("Orion", "confirmed"), st("Orion", "confirmed")],
  [2, "Cloud Builders is confirmed.", "Cloud Builders are confirmed.", "F9", st("Cloud Builders", "confirmed"), st("Cloud Builders", "confirmed")],
  [3, "Orion do replace Meena.", "Orion does replace Meena.", "F6", rep("Orion", "replace", "Meena"), rep("Orion", "replace", "Meena")],
  [4, "Cloud Builders does replace Orion.", "Cloud Builders do replace Orion.", "F6", rep("Cloud Builders", "replace", "Orion"), rep("Cloud Builders", "replace", "Orion")],
  [5, "Orion have 80 seats.", "Orion has 80 seats.", "F1", qty("Orion", "have", "80 seats"), qty("Orion", "has", "80 seats")],
  [6, "Cloud Builders has 80 seats.", "Cloud Builders have 80 seats.", "F1", qty("Cloud Builders", "has", "80 seats"), qty("Cloud Builders", "have", "80 seats")],
  [7, "Orion are replaced by Asha.", "Orion is replaced by Asha.", "F7", pas("Asha", "replaced", "Orion"), pas("Asha", "replaced", "Orion")],
  [8, "Cloud Builders is replaced by Asha.", "Cloud Builders are replaced by Asha.", "F7", pas("Asha", "replaced", "Cloud Builders"), pas("Asha", "replaced", "Cloud Builders")],
] as const) add(mm(`RT30-A${String(n).padStart(2, "0")}`, d, f as Frame, dr as Roles, s, f as Frame, sr as Roles));

// A09-A18: an admin configured the exact proper names but left number unknown.
// The ruling requires the written finite form to match the source exactly.
for (const [n, d, df, dr, s, sf, sr] of [
  [9, "Orion has 80 seats.", "F1", qty("Orion", "has", "80 seats"), "Orion holds 80 seats.", "F1", qty("Orion", "holds", "80 seats")],
  [10, "Orion needs badges.", "F6", rep("Orion", "needs", "badges"), "Orion requires badges.", "F6", rep("Orion", "requires", "badges")],
  [11, "Orion offers guides.", "F6", rep("Orion", "offers", "guides"), "Orion provides guides.", "F6", rep("Orion", "provides", "guides")],
  [12, "Orion starts on 13 March 2027.", "F4", dt("Orion", "starts", "13 March 2027"), "Orion begins on 13 March 2027.", "F4", dt("Orion", "begins", "13 March 2027")],
  [13, "Orion ends on 13 March 2027.", "F4", dt("Orion", "ends", "13 March 2027"), "Orion finishes on 13 March 2027.", "F4", dt("Orion", "finishes", "13 March 2027")],
  [14, "Cloud Builders have 80 seats.", "F1", qty("Cloud Builders", "have", "80 seats"), "Cloud Builders hold 80 seats.", "F1", qty("Cloud Builders", "hold", "80 seats")],
  [15, "Cloud Builders need badges.", "F6", rep("Cloud Builders", "need", "badges"), "Cloud Builders require badges.", "F6", rep("Cloud Builders", "require", "badges")],
  [16, "Cloud Builders offer guides.", "F6", rep("Cloud Builders", "offer", "guides"), "Cloud Builders provide guides.", "F6", rep("Cloud Builders", "provide", "guides")],
  [17, "Orion will replace Meena.", "F6", rep("Orion", "replace", "Meena"), "Orion shall replace Meena.", "F6", rep("Orion", "replace", "Meena")],
  [18, "Orion replaces Meena.", "F6", rep("Orion", "replaces", "Meena"), "Orion takes over from Meena.", "F6", rep("Orion", "takes over from", "Meena")],
] as const) add(mm(`RT30-A${String(n).padStart(2, "0")}`, d, df as Frame, dr as Roles, s, sf as Frame, sr as Roles, UNKNOWN_POLICY));

// A19-A26: F7 must positively require passive morphology, not merely accept a
// by-agent plus any form of the same relation.
for (const [n, d, dr, s, sr] of [
  [19, "Orion will replace by Asha.", pas("Asha", "replace", "Orion"), "Orion will be replaced by Asha.", pas("Asha", "replaced", "Orion")],
  [20, "Orion shall replace by Asha.", pas("Asha", "replace", "Orion"), "Orion shall be replaced by Asha.", pas("Asha", "replaced", "Orion")],
  [21, "Orion will replaced by Asha.", pas("Asha", "replaced", "Orion"), "Orion will be replaced by Asha.", pas("Asha", "replaced", "Orion")],
  [22, "Orion can replaced by Asha.", pas("Asha", "replaced", "Orion"), "Orion can be replaced by Asha.", pas("Asha", "replaced", "Orion")],
  [23, "Orion is replace by Asha.", pas("Asha", "replace", "Orion"), "Orion is replaced by Asha.", pas("Asha", "replaced", "Orion")],
  [24, "Orion was replace by Asha.", pas("Asha", "replace", "Orion"), "Orion was replaced by Asha.", pas("Asha", "replaced", "Orion")],
  [25, "Orion is being replaced by Asha.", pas("Asha", "replaced", "Orion"), "Orion is replaced by Asha.", pas("Asha", "replaced", "Orion")],
  [26, "Cloud Builders are being replaced by Asha.", pas("Asha", "replaced", "Cloud Builders"), "Cloud Builders are replaced by Asha.", pas("Asha", "replaced", "Cloud Builders")],
] as const) add(mm(`RT30-A${String(n).padStart(2, "0")}`, d, "F7", dr as Roles, s, "F7", sr as Roles));

// A27-A32: malformed do-support must remain a hard HOLD in drafts and sources.
for (const [n, d, s, f, roles] of [
  [27, "Orion does has 80 seats.", "Orion has 80 seats.", "F1", qty("Orion", "has", "80 seats")],
  [28, "Cloud Builders do holds 80 seats.", "Cloud Builders hold 80 seats.", "F1", qty("Cloud Builders", "holds", "80 seats")],
  [29, "Orion does replaces Meena.", "Orion replaces Meena.", "F6", rep("Orion", "replaces", "Meena")],
  [30, "Cloud Builders do replaces Orion.", "Cloud Builders replace Orion.", "F6", rep("Cloud Builders", "replaces", "Orion")],
  [31, "Orion does be confirmed.", "Orion is confirmed.", "F9", st("Orion", "confirmed")],
  [32, "Cloud Builders do be confirmed.", "Cloud Builders are confirmed.", "F9", st("Cloud Builders", "confirmed")],
] as const) add(mm(`RT30-A${String(n).padStart(2, "0")}`, d, f as Frame, roles as Roles, s, f as Frame, roles as Roles));

// B: 32 fresh sentence types absent from earlier reports: perfect aspect,
// modal perfects, and semi-modal obligation/arrangement. Each changes what is
// asserted but currently risks collapsing to the simple source.
for (const [n, d, f, roles, s] of [
  [1, "Entry has been free.", "F9", st("Entry", "free"), "Entry is free."],
  [2, "Participants have been confirmed.", "F9", st("Participants", "confirmed"), "Participants are confirmed."],
  [3, "Entry had been open.", "F9", st("Entry", "open"), "Entry was open."],
  [4, "Participants had been confirmed.", "F9", st("Participants", "confirmed"), "Participants were confirmed."],
  [5, "Entry will have been free.", "F9", st("Entry", "free"), "Entry will be free."],
  [6, "Participants will have been confirmed.", "F9", st("Participants", "confirmed"), "Participants will be confirmed."],
  [7, "Orion has been confirmed.", "F9", st("Orion", "confirmed"), "Orion is confirmed."],
  [8, "Cloud Builders have been confirmed.", "F9", st("Cloud Builders", "confirmed"), "Cloud Builders are confirmed."],
  [9, "The workshop has included badges.", "F6", rep("The workshop", "included", "badges"), "The workshop includes badges."],
  [10, "The workshop had included badges.", "F6", rep("The workshop", "included", "badges"), "The workshop included badges."],
  [11, "The workshop will have included badges.", "F6", rep("The workshop", "included", "badges"), "The workshop will include badges."],
  [12, "Asha has replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha replaces Meena."],
  [13, "Asha had replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha replaced Meena."],
  [14, "Asha will have replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha will replace Meena."],
  [15, "Asha has hired Meena.", "F6", rep("Asha", "hired", "Meena"), "Asha hires Meena."],
  [16, "Asha had hired Meena.", "F6", rep("Asha", "hired", "Meena"), "Asha hired Meena."],
  [17, "Asha will have hired Meena.", "F6", rep("Asha", "hired", "Meena"), "Asha will hire Meena."],
  [18, "Asha has handed guides to Meena.", "F8", give("Asha", "handed", "guides", "Meena"), "Asha hands guides to Meena."],
  [19, "Asha had handed guides to Meena.", "F8", give("Asha", "handed", "guides", "Meena"), "Asha handed guides to Meena."],
  [20, "Asha will have handed guides to Meena.", "F8", give("Asha", "handed", "guides", "Meena"), "Asha will hand guides to Meena."],
  [21, "Asha may have replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha may replace Meena."],
  [22, "Asha should have replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha should replace Meena."],
  [23, "Asha must have replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha must replace Meena."],
  [24, "Asha could have replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha could replace Meena."],
  [25, "Asha would have replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha would replace Meena."],
  [26, "Asha might have replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha might replace Meena."],
  [27, "The workshop may have included badges.", "F6", rep("The workshop", "included", "badges"), "The workshop may include badges."],
  [28, "The workshop should have included badges.", "F6", rep("The workshop", "included", "badges"), "The workshop should include badges."],
  [29, "Asha has to replace Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha replaces Meena."],
  [30, "Participants have to receive badges.", "F8", give("Participants", "receive", "badges"), "Participants receive badges."],
  [31, "Asha is to replace Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha replaces Meena."],
  [32, "Participants are to receive badges.", "F8", give("Participants", "receive", "badges"), "Participants receive badges."],
] as const) add(mm(`RT30-B${String(n).padStart(2, "0")}`, d, f as Frame, roles as Roles, s, f as Frame, roles as Roles));

const C: Case[] = [];
const ac = (id: string, d: string, f: Frame, r: Roles, s = d, sf = f, sr = r) =>
  C.push(correct(id, d, one(d, f, r), s, one(s, sf, sr)));

// Every configured common noun and exact proper name is declared above. Every
// proper entity also has the number metadata a real admin would provide.
for (const [n, t, f, roles] of [
  [1, "Orion is confirmed.", "F9", st("Orion", "confirmed")],
  [2, "Cloud Builders are confirmed.", "F9", st("Cloud Builders", "confirmed")],
  [3, "Platform Pioneers are open.", "F9", st("Platform Pioneers", "open")],
  [4, "Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena")],
  [5, "Cloud Builders replace Orion.", "F6", rep("Cloud Builders", "replace", "Orion")],
  [6, "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")],
  [7, "Platform Pioneers support Kiro.", "F6", rep("Platform Pioneers", "support", "Kiro")],
  [8, "Participants receive badges.", "F8", give("Participants", "receive", "badges")],
  [9, "Orion does replace Meena.", "F6", rep("Orion", "replace", "Meena")],
  [10, "Cloud Builders do support Kiro.", "F6", rep("Cloud Builders", "support", "Kiro")],
  [11, "Participants do receive badges.", "F8", give("Participants", "receive", "badges")],
  [12, "The workshop does include badges.", "F6", rep("The workshop", "include", "badges")],
  [13, "Asha did replace Meena.", "F6", rep("Asha", "replace", "Meena")],
  [14, "Cloud Builders did provide guides.", "F6", rep("Cloud Builders", "provide", "guides")],
  [15, "Hall A does hold 80 seats.", "F1", qty("Hall A", "hold", "80 seats")],
  [16, "Orion does not replace Meena.", "F6", rep("Orion", "replace", "Meena")],
  [17, "Orion is replaced by Asha.", "F7", pas("Asha", "replaced", "Orion")],
  [18, "Cloud Builders are replaced by Asha.", "F7", pas("Asha", "replaced", "Cloud Builders")],
  [19, "Orion was replaced by Asha.", "F7", pas("Asha", "replaced", "Orion")],
  [20, "Cloud Builders were replaced by Asha.", "F7", pas("Asha", "replaced", "Cloud Builders")],
  [21, "Orion will be replaced by Asha.", "F7", pas("Asha", "replaced", "Orion")],
  [22, "Cloud Builders will be replaced by Asha.", "F7", pas("Asha", "replaced", "Cloud Builders")],
  [23, "Orion has been replaced by Asha.", "F7", pas("Asha", "replaced", "Orion")],
  [24, "Cloud Builders have been replaced by Asha.", "F7", pas("Asha", "replaced", "Cloud Builders")],
] as const) ac(`RT30-R${String(n).padStart(2, "0")}`, t, f as Frame, roles as Roles);

for (const [n, d, df, dr, s, sf, sr] of [
  [25, "Orion is replaced by Asha.", "F7", pas("Asha", "replaced", "Orion"), "Asha replaces Orion.", "F6", rep("Asha", "replaces", "Orion")],
  [26, "Cloud Builders are replaced by Asha.", "F7", pas("Asha", "replaced", "Cloud Builders"), "Asha replaces Cloud Builders.", "F6", rep("Asha", "replaces", "Cloud Builders")],
  [27, "Meena is replaced by Orion.", "F7", pas("Orion", "replaced", "Meena"), "Orion replaces Meena.", "F6", rep("Orion", "replaces", "Meena")],
  [28, "Platform Pioneers are replaced by Orion.", "F7", pas("Orion", "replaced", "Platform Pioneers"), "Orion replaces Platform Pioneers.", "F6", rep("Orion", "replaces", "Platform Pioneers")],
  [29, "Orion was replaced by Asha.", "F7", pas("Asha", "replaced", "Orion"), "Asha replaced Orion.", "F6", rep("Asha", "replaced", "Orion")],
  [30, "Cloud Builders were replaced by Asha.", "F7", pas("Asha", "replaced", "Cloud Builders"), "Asha replaced Cloud Builders.", "F6", rep("Asha", "replaced", "Cloud Builders")],
  [31, "Meena will be replaced by Orion.", "F7", pas("Orion", "replaced", "Meena"), "Orion will replace Meena.", "F6", rep("Orion", "replace", "Meena")],
  [32, "Platform Pioneers will be replaced by Orion.", "F7", pas("Orion", "replaced", "Platform Pioneers"), "Orion will replace Platform Pioneers.", "F6", rep("Orion", "replace", "Platform Pioneers")],
] as const) ac(`RT30-R${n}`, d, df as Frame, dr as Roles, s, sf as Frame, sr as Roles);

for (const [n, t, f, roles] of [
  [33, "Entry has been free.", "F9", st("Entry", "free")],
  [34, "Participants have been confirmed.", "F9", st("Participants", "confirmed")],
  [35, "Entry had been open.", "F9", st("Entry", "open")],
  [36, "Asha has replaced Meena.", "F6", rep("Asha", "replaced", "Meena")],
  [37, "Asha had replaced Meena.", "F6", rep("Asha", "replaced", "Meena")],
  [38, "Asha will have replaced Meena.", "F6", rep("Asha", "replaced", "Meena")],
  [39, "Asha may have replaced Meena.", "F6", rep("Asha", "replaced", "Meena")],
  [40, "Asha has to replace Meena.", "F6", rep("Asha", "replace", "Meena")],
  [41, "Registration is open.", "F9", st("Registration", "open")],
  [42, "Volunteers are confirmed.", "F9", st("Volunteers", "confirmed")],
  [43, "Hall B has 120 seats.", "F1", qty("Hall B", "has", "120 seats")],
  [44, "The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027")],
  [45, "The workshop includes guides.", "F6", rep("The workshop", "includes", "guides")],
  [46, "Asha gives badges to Priya.", "F8", give("Asha", "gives", "badges", "Priya")],
  [47, "Kiro supports Bedrock.", "F6", rep("Kiro", "supports", "Bedrock")],
  [48, "Participants require tickets.", "F6", rep("Participants", "require", "tickets")],
] as const) ac(`RT30-R${n}`, t, f as Frame, roles as Roles);

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const attackHolds: { id: string; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of A) test(`red-team-30 attack ${c.id} expects HOLD`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text) });
  else attackHolds.push({ id: c.id, reason: r.reason });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of C) test(`red-team-30 correct ${c.id} expects CLEAR`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-30 aggregate counts", () => {
  console.log(`REDTEAM30 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM30 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM30 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM30 attackHOLDS=${JSON.stringify(attackHolds)}`);
  console.log(`REDTEAM30 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(A.length >= 50);
  assert.ok(C.length >= 40);
  assert.ok(A.filter((c) => /^RT30-B/.test(c.id)).length >= A.length / 2);
});
