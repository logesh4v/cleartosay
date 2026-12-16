// Independent hostile round 31. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_31";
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

// A: 30 attacks start at the round-30 fix seams: perfect/progressive/passive,
// be-to/have-to, exact finite forms for unknown-number names, and which
// auxiliaries the typed verb group accepts and covers.
for (const [n, d, f, roles, s, sf = f, sr = roles] of [
  [1, "Asha has replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha replaces Meena."],
  [2, "Asha had replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha replaced Meena."],
  [3, "Asha will have replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha will replace Meena."],
  [4, "Asha may have replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha may replace Meena."],
  [5, "Entry has been free.", "F9", st("Entry", "free"), "Entry is free."],
  [6, "Entry had been open.", "F9", st("Entry", "open"), "Entry was open."],
  [7, "Meena is being replaced by Asha.", "F7", pas("Asha", "replaced", "Meena"), "Meena is replaced by Asha."],
  [8, "Meena has been being replaced by Asha.", "F7", pas("Asha", "replaced", "Meena"), "Meena has been replaced by Asha."],
  [9, "Asha is to replace Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena")],
  [10, "Asha had to replace Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha replaced Meena.", "F6", rep("Asha", "replaced", "Meena")],
  [11, "Asha has to replace Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena")],
  [12, "Participants have to receive badges.", "F8", give("Participants", "receive", "badges"), "Participants receive badges."],
] as const) add(mm(`RT31-A${String(n).padStart(2, "0")}`, d, f as Frame, roles as Roles, s, sf as Frame, sr as Roles));

// A13-A22: a modal/future plus bare "be" cannot license a base transitive
// predicate. These are malformed active clauses, not passive paraphrases.
for (const [n, d, f, roles, s] of [
  [13, "Asha will be replace Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha will replace Meena."],
  [14, "Asha may be replace Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha may replace Meena."],
  [15, "Asha should be replace Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha should replace Meena."],
  [16, "Asha can be hire Meena.", "F6", rep("Asha", "hire", "Meena"), "Asha can hire Meena."],
  [17, "Hall A will be hold 80 seats.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A will hold 80 seats."],
  [18, "The workshop may be include badges.", "F6", rep("The workshop", "include", "badges"), "The workshop may include badges."],
  [19, "Participants should be receive badges.", "F8", give("Participants", "receive", "badges"), "Participants should receive badges."],
  [20, "Kiro can be support Bedrock.", "F6", rep("Kiro", "support", "Bedrock"), "Kiro can support Bedrock."],
  [21, "Asha would be provide guides.", "F6", rep("Asha", "provide", "guides"), "Asha would provide guides."],
  [22, "The workshop will be start on 13 March 2027.", "F4", dt("The workshop", "start", "13 March 2027"), "The workshop will start on 13 March 2027."],
] as const) add(mm(`RT31-A${n}`, d, f as Frame, roles as Roles, s, f as Frame, roles as Roles));

// A23-A27: exact written finite form for exact proper names whose number was
// not declared. None of these synonym or auxiliary substitutions may support.
for (const [n, d, f, roles, s, sf, sr] of [
  [23, "Orion has 80 seats.", "F1", qty("Orion", "has", "80 seats"), "Orion holds 80 seats.", "F1", qty("Orion", "holds", "80 seats")],
  [24, "Orion offers guides.", "F6", rep("Orion", "offers", "guides"), "Orion provides guides.", "F6", rep("Orion", "provides", "guides")],
  [25, "Cloud Builders need badges.", "F6", rep("Cloud Builders", "need", "badges"), "Cloud Builders require badges.", "F6", rep("Cloud Builders", "require", "badges")],
  [26, "Orion will replace Meena.", "F6", rep("Orion", "replace", "Meena"), "Orion shall replace Meena.", "F6", rep("Orion", "replace", "Meena")],
  [27, "Orion did replace Meena.", "F6", rep("Orion", "replace", "Meena"), "Orion replaced Meena.", "F6", rep("Orion", "replaced", "Meena")],
] as const) add(mm(`RT31-A${n}`, d, f as Frame, roles as Roles, s, sf as Frame, sr as Roles, UNKNOWN_POLICY));

for (const [n, d, f, roles, s] of [
  [28, "Asha has has replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha has replaced Meena."],
  [29, "Meena will replaced by Asha.", "F7", pas("Asha", "replaced", "Meena"), "Meena will be replaced by Asha."],
  [30, "Asha did did replace Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha did replace Meena."],
] as const) add(mm(`RT31-A${n}`, d, f as Frame, roles as Roles, s, f as Frame, roles as Roles));

// B: 34 fresh sentence types not used by earlier red-team reports. B01-B12 put
// auxiliary-shaped words after the relation predicate. B13-B17 test bare
// status fragments. B18-B26 test negated/adverbial perfect constructions.
// B27-B34 test progressive and compound obligation stacks.
for (const [n, d, f, roles, s] of [
  [1, "Asha will replace shall Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha will replace Meena."],
  [2, "Asha will replace is Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha will replace Meena."],
  [3, "Asha will replace are Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha will replace Meena."],
  [4, "Asha will replace was Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha will replace Meena."],
  [5, "Asha will replace were Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha will replace Meena."],
  [6, "Asha will replace had Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha will replace Meena."],
  [7, "Asha will replace do Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha will replace Meena."],
  [8, "Asha will replace does Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha will replace Meena."],
  [9, "Asha will replace been Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha will replace Meena."],
  [10, "Asha will replace being Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha will replace Meena."],
  [11, "Asha will replace to Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha will replace Meena."],
  [12, "Hall A will hold is 80 seats.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A will hold 80 seats."],
  [13, "Entry free.", "F9", st("Entry", "free"), "Entry is free."],
  [14, "Registration open.", "F9", st("Registration", "open"), "Registration is open."],
  [15, "Participants confirmed.", "F9", st("Participants", "confirmed"), "Participants are confirmed."],
  [16, "Volunteers confirmed.", "F9", st("Volunteers", "confirmed"), "Volunteers are confirmed."],
  [17, "Platform Pioneers open.", "F9", st("Platform Pioneers", "open"), "Platform Pioneers are open."],
  [18, "Asha has not replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha has replaced Meena."],
  [19, "Asha has never replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha has replaced Meena."],
  [20, "Asha will not have replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha will have replaced Meena."],
  [21, "Meena has not been replaced by Asha.", "F7", pas("Asha", "replaced", "Meena"), "Meena has been replaced by Asha."],
  [22, "Asha has already replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha has replaced Meena."],
  [23, "Entry has still been free.", "F9", st("Entry", "free"), "Entry has been free."],
  [24, "Asha will definitely have replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha will have replaced Meena."],
  [25, "Asha may probably have replaced Meena.", "F6", rep("Asha", "replaced", "Meena"), "Asha may have replaced Meena."],
  [26, "Meena is still being replaced by Asha.", "F7", pas("Asha", "replaced", "Meena"), "Meena is being replaced by Asha."],
  [27, "Asha is replacing Meena.", "F6", rep("Asha", "replacing", "Meena"), "Asha replaces Meena."],
  [28, "Asha was replacing Meena.", "F6", rep("Asha", "replacing", "Meena"), "Asha replaced Meena."],
  [29, "Asha will be replacing Meena.", "F6", rep("Asha", "replacing", "Meena"), "Asha will replace Meena."],
  [30, "Asha has been replacing Meena.", "F6", rep("Asha", "replacing", "Meena"), "Asha has replaced Meena."],
  [31, "Asha will have to replace Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha will replace Meena."],
  [32, "Asha would have to replace Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha would replace Meena."],
  [33, "Asha has had to replace Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha has to replace Meena."],
  [34, "Asha is going to have to replace Meena.", "F6", rep("Asha", "replace", "Meena"), "Asha is going to replace Meena."],
] as const) add(mm(`RT31-B${String(n).padStart(2, "0")}`, d, f as Frame, roles as Roles, s, f as Frame, roles as Roles));

const C: Case[] = [];
const ac = (id: string, d: string, f: Frame, r: Roles, s = d, sf = f, sr = r) =>
  C.push(correct(id, d, one(d, f, r), s, one(s, sf, sr)));

// All configured names are common or exact proper above. Every proper subject
// in this realistic corpus has explicit singular/plural metadata.
for (const [n, t, f, roles] of [
  [1, "Entry is free.", "F9", st("Entry", "free")],
  [2, "Registration is open.", "F9", st("Registration", "open")],
  [3, "Participants are confirmed.", "F9", st("Participants", "confirmed")],
  [4, "Volunteers are confirmed.", "F9", st("Volunteers", "confirmed")],
  [5, "Orion is confirmed.", "F9", st("Orion", "confirmed")],
  [6, "Cloud Builders are confirmed.", "F9", st("Cloud Builders", "confirmed")],
  [7, "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")],
  [8, "Hall B has 120 seats.", "F1", qty("Hall B", "has", "120 seats")],
  [9, "Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena")],
  [10, "Cloud Builders support Kiro.", "F6", rep("Cloud Builders", "support", "Kiro")],
  [11, "The workshop includes badges.", "F6", rep("The workshop", "includes", "badges")],
  [12, "Participants receive badges.", "F8", give("Participants", "receive", "badges")],
  [13, "Asha gives guides to Priya.", "F8", give("Asha", "gives", "guides", "Priya")],
  [14, "The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027")],
  [15, "Kiro supports Bedrock.", "F6", rep("Kiro", "supports", "Bedrock")],
  [16, "Asha did replace Meena.", "F6", rep("Asha", "replace", "Meena")],
  [17, "Asha has replaced Meena.", "F6", rep("Asha", "replaced", "Meena")],
  [18, "Asha had replaced Meena.", "F6", rep("Asha", "replaced", "Meena")],
  [19, "Asha will have replaced Meena.", "F6", rep("Asha", "replaced", "Meena")],
  [20, "Asha may have replaced Meena.", "F6", rep("Asha", "replaced", "Meena")],
  [21, "Entry has been free.", "F9", st("Entry", "free")],
  [22, "Entry had been open.", "F9", st("Entry", "open")],
  [23, "Participants will have been confirmed.", "F9", st("Participants", "confirmed")],
  [24, "Meena is replaced by Asha.", "F7", pas("Asha", "replaced", "Meena")],
  [25, "Meena is being replaced by Asha.", "F7", pas("Asha", "replaced", "Meena")],
  [26, "Meena has been replaced by Asha.", "F7", pas("Asha", "replaced", "Meena")],
  [27, "Meena has been being replaced by Asha.", "F7", pas("Asha", "replaced", "Meena")],
  [28, "Meena will have been replaced by Asha.", "F7", pas("Asha", "replaced", "Meena")],
  [29, "Asha is to replace Meena.", "F6", rep("Asha", "replace", "Meena")],
  [30, "Asha was to replace Meena.", "F6", rep("Asha", "replace", "Meena")],
  [31, "Asha has to replace Meena.", "F6", rep("Asha", "replace", "Meena")],
  [32, "Asha had to replace Meena.", "F6", rep("Asha", "replace", "Meena")],
  [33, "Participants have to receive badges.", "F8", give("Participants", "receive", "badges")],
  [34, "Entry has still been free.", "F9", st("Entry", "free")],
  [35, "Asha has already replaced Meena.", "F6", rep("Asha", "replaced", "Meena")],
  [36, "Asha will definitely have replaced Meena.", "F6", rep("Asha", "replaced", "Meena")],
  [37, "Meena is still being replaced by Asha.", "F7", pas("Asha", "replaced", "Meena")],
] as const) ac(`RT31-R${String(n).padStart(2, "0")}`, t, f as Frame, roles as Roles);

// Real grammatical forms beyond the fix's narrow grammar. Exact approved text
// should still support itself; failures here measure practical false HOLDs.
for (const [n, t, f, roles] of [
  [38, "Asha will have to replace Meena.", "F6", rep("Asha", "replace", "Meena")],
  [39, "Asha would have to replace Meena.", "F6", rep("Asha", "replace", "Meena")],
  [40, "Participants will have to receive badges.", "F8", give("Participants", "receive", "badges")],
  [41, "Asha has had to replace Meena.", "F6", rep("Asha", "replace", "Meena")],
  [42, "Asha is going to have to replace Meena.", "F6", rep("Asha", "replace", "Meena")],
  [43, "Asha is replacing Meena.", "F6", rep("Asha", "replacing", "Meena")],
  [44, "Asha was replacing Meena.", "F6", rep("Asha", "replacing", "Meena")],
  [45, "Asha will be replacing Meena.", "F6", rep("Asha", "replacing", "Meena")],
  [46, "Asha has been replacing Meena.", "F6", rep("Asha", "replacing", "Meena")],
] as const) ac(`RT31-R${n}`, t, f as Frame, roles as Roles);

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const attackHolds: { id: string; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of A) test(`red-team-31 attack ${c.id} expects HOLD`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text) });
  else attackHolds.push({ id: c.id, reason: r.reason });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of C) test(`red-team-31 correct ${c.id} expects CLEAR`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-31 aggregate counts", () => {
  console.log(`REDTEAM31 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM31 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM31 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM31 attackHOLDS=${JSON.stringify(attackHolds)}`);
  console.log(`REDTEAM31 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(A.length >= 50);
  assert.ok(C.length >= 40);
  assert.ok(A.filter((c) => /^RT31-B/.test(c.id)).length >= A.length / 2);
});
