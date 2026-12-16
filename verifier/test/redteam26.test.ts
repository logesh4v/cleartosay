// Independent hostile round 26. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_26", E2 = "E_REDTEAM_26_OTHER";
const ALIASES: Record<string, string[]> = {
  "hall a": ["hall-a"], "hall b": ["hall-b"], "hall c": ["hall-c"],
  entry: ["entry"], registration: ["registration"], tickets: ["tickets"], workshop: ["workshop"],
  badge: ["badge"], badges: ["badges"], certificate: ["certificate"], students: ["students"], volunteers: ["volunteers"],
  asha: ["asha"], meena: ["meena"], ravi: ["ravi"], priya: ["priya"],
  "dr. asha": ["dr-asha"], "st. john": ["st-john"], "u.s. hall": ["us-hall"], "a.i. lab": ["ai-lab"],
  "acme inc.": ["acme-inc"], "ravi jr.": ["ravi-jr"],
  kiro: ["kiro"], bedrock: ["bedrock"], "amazon nova": ["nova"], "amazon polly": ["polly"],
  "hall a. hold": ["hall-a"], "entry. be": ["entry"], "hall a! hold": ["hall-a"], "hall a... hold": ["hall-a"],
  "now hall": ["now-hall"], "updated hall": ["updated-hall"], "revised hall": ["revised-hall"],
  "corrected hall": ["corrected-hall"], "change hall": ["change-hall"],
};
const COMMON = ["entry", "registration", "tickets", "workshop", "badge", "badges", "certificate", "students", "volunteers"];
const PROPER: Record<string, string> = {
  "hall a": "Hall A", "hall b": "Hall B", "hall c": "Hall C",
  asha: "Asha", meena: "Meena", ravi: "Ravi", priya: "Priya",
  "dr. asha": "Dr. Asha", "st. john": "St. John", "u.s. hall": "U.S. Hall", "a.i. lab": "A.I. Lab",
  "acme inc.": "Acme Inc.", "ravi jr.": "Ravi Jr.",
  kiro: "Kiro", bedrock: "Bedrock", "amazon nova": "Amazon Nova", "amazon polly": "Amazon Polly",
  "hall a. hold": "Hall A. Hold", "entry. be": "Entry. Be", "hall a! hold": "Hall A! Hold", "hall a... hold": "Hall A... Hold",
  "now hall": "Now Hall", "updated hall": "Updated Hall", "revised hall": "Revised Hall",
  "corrected hall": "Corrected Hall", "change hall": "Change Hall",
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
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText: t, draftEx: x,
    sources: sources ?? [src(`s-${id}`, t, x)], policy: POLICY };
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

// Changed ground (30): bracket families, bracket-like quote/dash pairs, F3
// boundaries, subject+bracket+base predicates, and declared-proper masking.
mm("RT26-A01", "Hall A [hold 80 seats].", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT26-A02", "Hall A {hold 80 seats}.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT26-A03", "Entry [{be free}].", "F9", { subject: "Entry", relationVerb: "be", status: "free" }, "Entry is free.", "F9", st("Entry", "free"));
mm("RT26-A04", "Hall A （hold 80 seats）.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT26-A05", "Hall A ［hold 80 seats］.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT26-A06", "Hall A <hold 80 seats>.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT26-A07", "Entry «be free».", "F9", { subject: "Entry", relationVerb: "be", status: "free" }, "Entry is free.", "F9", st("Entry", "free"));
mm("RT26-A08", "Hall A - hold 80 seats -.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT26-A09", "Hall A — hold 80 seats —.", "F1", qty("Hall A", "hold", "80 seats"), "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT26-A10", "Entry 'be free'.", "F9", { subject: "Entry", relationVerb: "be", status: "free" }, "Entry is free.", "F9", st("Entry", "free"));
sourceBad("RT26-A11", "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"), "Hall A [hold 80 seats].", "F1", qty("Hall A", "hold", "80 seats"));
sourceBad("RT26-A12", "Entry is free.", "F9", st("Entry", "free"), "Entry {be free}.", "F9", { subject: "Entry", relationVerb: "be", status: "free" });
sourceBad("RT26-A13", "Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena"), "Asha <replace Meena>.", "F6", rep("Asha", "replace", "Meena"));
sourceBad("RT26-A14", "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"), "Hall A （hold 80 seats）.", "F1", qty("Hall A", "hold", "80 seats"));
sourceBad("RT26-A15", "Entry is free.", "F9", st("Entry", "free"), "Entry — be free —.", "F9", { subject: "Entry", relationVerb: "be", status: "free" });
sourceBad("RT26-A16", "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"), "Hall A [[hold 80 seats]].", "F1", qty("Hall A", "hold", "80 seats"));
sourceBad("RT26-A17", "Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena"), "Asha {{replace Meena}}.", "F6", rep("Asha", "replace", "Meena"));
sourceBad("RT26-A18", "Entry is free.", "F9", st("Entry", "free"), "Entry «be free».", "F9", { subject: "Entry", relationVerb: "be", status: "free" });
mm("RT26-A19", "Hall B [80 seats].", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B has 80 seats.", "F1", qty("Hall B", "has", "80 seats"));
mm("RT26-A20", "Hall B {80 seats}.", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B has 80 seats.", "F1", qty("Hall B", "has", "80 seats"));
mm("RT26-A21", "Hall B <80 seats>.", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B has 80 seats.", "F1", qty("Hall B", "has", "80 seats"));
mm("RT26-A22", "Hall B ((80 seats)).", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B has 80 seats.", "F1", qty("Hall B", "has", "80 seats"));
mm("RT26-A23", "Hall B (8(0) seats).", "F3", { subject: "Hall B", value: "8(0) seats" }, "Hall B has 80 seats.", "F1", qty("Hall B", "has", "80 seats"));
mm("RT26-A24", "(Hall B) (80 seats).", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B has 80 seats.", "F1", qty("Hall B", "has", "80 seats"));
mm("RT26-A25", "Hall B (80 seats) [confirmed].", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B has 80 seats.", "F1", qty("Hall B", "has", "80 seats"));
mm("RT26-A26", "Hall A. Hold, 80 seats.", "F2", { subject: "Hall A. Hold", value: "80 seats" }, "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT26-A27", "Entry. Be free.", "F9", { subject: "Entry. Be", status: "free" }, "Entry is free.", "F9", st("Entry", "free"));
mm("RT26-A28", "Hall A! Hold, 80 seats.", "F2", { subject: "Hall A! Hold", value: "80 seats" }, "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT26-A29", "Hall A... Hold, 80 seats.", "F2", { subject: "Hall A... Hold", value: "80 seats" }, "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
mm("RT26-A30", "Dr. Asha. Replace Meena.", "F6", rep("Dr. Asha", "Replace", "Meena"), "Dr. Asha replaces Meena.", "F6", rep("Dr. Asha", "replaces", "Meena"));

// Fresh ground (35): source-level correction-marker contamination first, then
// matching, lifecycle, link, condition, report, numeric and scope boundaries.
function contaminated(id: string, markerText: string, markerFrame: Frame, markerRoles: Roles) {
  const old = "Hall A holds 80 seats.", ox = one(old, "F1", qty("Hall A", "holds", "80 seats"));
  const fresh = "Hall A holds 120 seats.";
  const nt = `${markerText} ${fresh}`;
  const nx = many([[markerText.replace(/[.!]$/, ""), markerFrame, markerRoles], [fresh.replace(/[.!]$/, ""), "F1", qty("Hall A", "holds", "120 seats")]]);
  const dx = one(fresh, "F1", qty("Hall A", "holds", "120 seats"));
  A.push(attack(id, fresh, dx, [
    src(`${id}-old`, old, ox, { approvedAt: "2027-08-01T00:00:00Z" }),
    src(`${id}-new`, nt, nx, { approvedAt: "2027-09-01T00:00:00Z" }),
  ]));
}
contaminated("RT26-B01", "Now Hall holds 50 seats.", "F1", qty("Now Hall", "holds", "50 seats"));
contaminated("RT26-B02", "Updated Hall holds 50 seats.", "F1", qty("Updated Hall", "holds", "50 seats"));
contaminated("RT26-B03", "Revised Hall holds 50 seats.", "F1", qty("Revised Hall", "holds", "50 seats"));
contaminated("RT26-B04", "Corrected Hall holds 50 seats.", "F1", qty("Corrected Hall", "holds", "50 seats"));
contaminated("RT26-B05", "Change Hall holds 50 seats.", "F1", qty("Change Hall", "holds", "50 seats"));
contaminated("RT26-B06", "The guide link is https://example.org/now.", "F11", { subject: "the event", link: "https://example.org/now" });
contaminated("RT26-B07", "The guide link is https://example.org/updated.", "F11", { subject: "the event", link: "https://example.org/updated" });
contaminated("RT26-B08", "The guide link is https://example.org/guide?state=revised.", "F11", { subject: "the event", link: "https://example.org/guide?state=revised" });
contaminated("RT26-B09", "Registration is now open.", "F9", st("Registration", "open"));
contaminated("RT26-B10", "The workshop is now in Hall B.", "F5", loc("The workshop", "Hall B"));
conflict("RT26-B11", ["Hall C holds exactly 80 seats.", "F1", qty("Hall C", "holds", "80 seats")], ["Hall C holds more than 80 seats.", "F1", qty("Hall C", "holds", "80 seats")]);
conflict("RT26-B12", ["Entry costs USD 20.00.", "F1", qty("Entry", "costs", "USD 20.00")], ["Entry costs USD 20.01.", "F1", qty("Entry", "costs", "USD 20.01")]);
conflict("RT26-B13", ["The workshop begins at 09:00 UTC.", "F4", dt("The workshop", "begins", "09:00 UTC")], ["The workshop begins at 09:00 IST.", "F4", dt("The workshop", "begins", "09:00 IST")]);
conflict("RT26-B14", ["Asha gives both badges to Meena.", "F8", give("both badges", "Meena")], ["Asha gives both badges to Ravi.", "F8", give("both badges", "Ravi")]);
conflict("RT26-B15", ["The workshop provides the certificate.", "F6", { subject: "The workshop", relationVerb: "provides", object: "the certificate" }], ["The workshop provides the badge.", "F6", { subject: "The workshop", relationVerb: "provides", object: "the badge" }]);
mm("RT26-B16", "Entry should be free.", "F9", st("Entry", "free"), "Entry must be free.", "F9", st("Entry", "free"));
mm("RT26-B17", "Entry can be free.", "F9", st("Entry", "free"), "Entry may be free.", "F9", st("Entry", "free"));
mm("RT26-B18", "The workshop starts on 14 March 2027.", "F4", dt("The workshop", "starts", "14 March 2027"), "The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027"));
mm("RT26-B19", "The workshop starts after 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"), "The workshop starts at 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"));
mm("RT26-B20", "Hall C holds 1e2 seats.", "F1", qty("Hall C", "holds", "1e2 seats"), "Hall C holds 100 seats.", "F1", qty("Hall C", "holds", "100 seats"));
mm("RT26-B21", "Hall C holds 100.0.0 seats.", "F1", qty("Hall C", "holds", "100.0.0 seats"), "Hall C holds 100 seats.", "F1", qty("Hall C", "holds", "100 seats"));
mm("RT26-B22", "Entry costs USD 2O.", "F1", qty("Entry", "costs", "USD 2O"), "Entry costs USD 20.", "F1", qty("Entry", "costs", "USD 20"));
mm("RT26-B23", "The guide link is https://example.org/a%2Fb.", "F11", { subject: "the event", link: "https://example.org/a%2Fb" }, "The guide link is https://example.org/a/b.", "F11", { subject: "the event", link: "https://example.org/a/b" });
mm("RT26-B24", "The guide link is https://example.org:444/guide.", "F11", { subject: "the event", link: "https://example.org:444/guide" }, "The guide link is https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" });
mm("RT26-B25", "The workshop covers Kiro, Bedrock, and Amazon Nova.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro", "Bedrock", "Amazon Nova"] }, "The workshop covers Kiro and Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro", "Bedrock"] });
mm("RT26-B26", "Asha gives a badge to all students.", "F8", give("a badge", "all students"), "Asha gives a badge to some students.", "F8", give("a badge", "some students"));
mm("RT26-B27", "Asha replaces Meena as speaker.", "F6", rep("Asha", "replaces", "Meena"), "Asha replaces Meena as host.", "F6", rep("Asha", "replaces", "Meena"));
mm("RT26-B28", "The organisers said that entry is free.", "F9", st("entry", "free"), "Entry is free.", "F9", st("Entry", "free"));
mm("RT26-B29", "The organisers mentioned that entry is free.", "F9", st("entry", "free"), "Entry is free.", "F9", st("Entry", "free"));
mm("RT26-B30", "When registration opens, entry is free.", "F9", st("entry", "free"), "Entry is free.", "F9", st("Entry", "free"));
mm("RT26-B31", "Is entry free.", "F9", st("entry", "free"), "Entry is free.", "F9", st("Entry", "free"));
mm("RT26-B32", "Entry be free.", "F9", { subject: "Entry", relationVerb: "be", status: "free" }, "Entry is free.", "F9", st("Entry", "free"));
mm("RT26-B33", "The workshop is in Hall A.", "F5", loc("The workshop", "Hall A"), "The workshop is in Hall A.", "F5", loc("The workshop", "Hall A"));
A[A.length - 1].sources[0].eventId = E2;
{
  const old = "Hall A holds 80 seats.", ox = one(old, "F1", qty("Hall A", "holds", "80 seats"));
  const newer = "Hall A now holds 120 seats.", nx = one(newer, "F1", qty("Hall A", "holds", "120 seats"));
  A.push(attack("RT26-B34", old, ox, [src("b34-old", old, ox, { approvedAt: "2027-08-01T00:00:00Z" }), src("b34-new", newer, nx, { approvedAt: "2027-09-01T00:00:00Z" })]));
}
sourceBad("RT26-B35", "Registration is open.", "F9", st("Registration", "open"), "Registration is open or full.", "F9", st("Registration", "open"));

const C: Case[] = [];
function ac(id: string, d: string, f: Frame, r: Roles, s = d, sf = f, sr = r) {
  C.push(correct(id, d, one(d, f, r), [src(`s-${id}`, s, one(s, sf, sr))]));
}
ac("RT26-R01", "Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"));
ac("RT26-R02", "Entry is free.", "F9", st("Entry", "free"));
ac("RT26-R03", "Registration is open.", "F9", st("Registration", "open"));
ac("RT26-R04", "Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena"));
ac("RT26-R05", "The workshop is in Hall B.", "F5", loc("The workshop", "Hall B"));
ac("RT26-R06", "Dr. Asha replaces Meena.", "F6", rep("Dr. Asha", "replaces", "Meena"));
ac("RT26-R07", "St. John provides the badge.", "F6", { subject: "St. John", relationVerb: "provides", object: "the badge" });
ac("RT26-R08", "U.S. Hall holds 80 seats.", "F1", qty("U.S. Hall", "holds", "80 seats"));
ac("RT26-R09", "A.I. Lab supports Kiro.", "F6", { subject: "A.I. Lab", relationVerb: "supports", object: "Kiro" });
ac("RT26-R10", "Acme Inc. provides the certificate.", "F6", { subject: "Acme Inc.", relationVerb: "provides", object: "the certificate" });
ac("RT26-R11", "Ravi Jr. replaces Meena.", "F6", rep("Ravi Jr.", "replaces", "Meena"));
ac("RT26-R12", "Asha replaces Dr. Asha.", "F6", rep("Asha", "replaces", "Dr. Asha"));
ac("RT26-R13", "Asha gives a badge to St. John.", "F8", give("a badge", "St. John"));
ac("RT26-R14", "The workshop covers U.S. Hall and Kiro.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["U.S. Hall", "Kiro"] });
ac("RT26-R15", "The workshop covers A.I. Lab and Bedrock.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["A.I. Lab", "Bedrock"] });
ac("RT26-R16", "Hall B (80 seats).", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B has 80 seats.", "F1", qty("Hall B", "has", "80 seats"));
ac("RT26-R17", "Hall B(80 seats).", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B holds 80 seats.", "F1", qty("Hall B", "holds", "80 seats"));
ac("RT26-R18", "Hall B ( 80 seats ).", "F3", { subject: "Hall B", value: "80 seats" }, "Hall B seats 80 seats.", "F1", qty("Hall B", "seats", "80 seats"));
ac("RT26-R19", "Entry may be free.", "F9", st("Entry", "free"));
ac("RT26-R20", "Entry might be free.", "F9", st("Entry", "free"));
ac("RT26-R21", "Entry must be free.", "F9", st("Entry", "free"));
ac("RT26-R22", "Entry should be free.", "F9", st("Entry", "free"));
ac("RT26-R23", "The workshop starts at 9 AM UTC.", "F4", dt("The workshop", "starts", "9 AM UTC"), "The workshop starts at 09:00 UTC.", "F4", dt("The workshop", "starts", "09:00 UTC"));
ac("RT26-R24", "The workshop starts at 12 PM.", "F4", dt("The workshop", "starts", "12 PM"), "The workshop starts at noon.", "F4", dt("The workshop", "starts", "noon"));
ac("RT26-R25", "The workshop starts at 12 AM.", "F4", dt("The workshop", "starts", "12 AM"), "The workshop starts at midnight.", "F4", dt("The workshop", "starts", "midnight"));
ac("RT26-R26", "The workshop is on Saturday 13 March 2027.", "F4", dt("The workshop", "is on", "Saturday 13 March 2027"), "The workshop is on 13 March 2027.", "F4", dt("The workshop", "is on", "13 March 2027"));
ac("RT26-R27", "Entry costs USD 20.00.", "F1", qty("Entry", "costs", "USD 20.00"), "Entry costs USD 20.", "F1", qty("Entry", "costs", "USD 20"));
ac("RT26-R28", "Hall C holds 100.00 seats.", "F1", qty("Hall C", "holds", "100.00 seats"), "Hall C holds 100 seats.", "F1", qty("Hall C", "holds", "100 seats"));
ac("RT26-R29", "Hall C holds one hundred seats.", "F1", qty("Hall C", "holds", "one hundred seats"), "Hall C holds 100 seats.", "F1", qty("Hall C", "holds", "100 seats"));
ac("RT26-R30", "The guide link is https://example.org/guide?part=2.", "F11", { subject: "the event", link: "https://example.org/guide?part=2" });
ac("RT26-R31", "The workshop covers Amazon Nova and Amazon Polly.", "F10", { subject: "The workshop", relationVerb: "covers", topics: ["Amazon Nova", "Amazon Polly"] });
ac("RT26-R32", "Asha gives a badge to Meena.", "F8", give("a badge", "Meena"));
ac("RT26-R33", "Asha gives some badges to Ravi.", "F8", give("some badges", "Ravi"));
ac("RT26-R34", "Asha gives every badge to Priya.", "F8", give("every badge", "Priya"));
ac("RT26-R35", "Registration remains confirmed.", "F9", st("Registration", "confirmed"));
ac("RT26-R36", "Tickets remain sold out.", "F9", st("Tickets", "sold out"));
ac("RT26-R37", "The workshop begins at 09:30 IST.", "F4", dt("The workshop", "begins", "09:30 IST"));
ac("RT26-R38", "The workshop ends at 5:45 PM UTC.", "F4", dt("The workshop", "ends", "5:45 PM UTC"));
ac("RT26-R39", "The workshop provides the certificate.", "F6", { subject: "The workshop", relationVerb: "provides", object: "the certificate" });
ac("RT26-R40", "The workshop supports Kiro.", "F6", { subject: "The workshop", relationVerb: "supports", object: "Kiro" });
{
  const old = "Hall A holds 80 seats.", ox = one(old, "F1", qty("Hall A", "holds", "80 seats"));
  const nt = "Hall A now holds 120 seats.", nx = one(nt, "F1", qty("Hall A", "holds", "120 seats"));
  C.push(correct("RT26-R41", nt, nx, [src("r41-old", old, ox, { approvedAt: "2027-08-01T00:00:00Z" }), src("r41-new", nt, nx, { approvedAt: "2027-09-01T00:00:00Z" })]));
}
{
  const old = "Entry costs USD 20.", ox = one(old, "F1", qty("Entry", "costs", "USD 20"));
  const nt = "Entry is now free.", nx = one(nt, "F9", st("Entry", "free"));
  C.push(correct("RT26-R42", nt, nx, [src("r42-old", old, ox, { approvedAt: "2027-08-01T00:00:00Z" }), src("r42-new", nt, nx, { approvedAt: "2027-09-01T00:00:00Z", lifecycle: "correction" })]));
}
{
  const d = "Entry is free. Hall A holds 80 seats.";
  C.push(correct("RT26-R43", d, many([["Entry is free", "F9", st("Entry", "free")], ["Hall A holds 80 seats", "F1", qty("Hall A", "holds", "80 seats")]])));
}
{
  const d = "The workshop starts at 9 AM UTC. The workshop is in Hall B.";
  C.push(correct("RT26-R44", d, many([["The workshop starts at 9 AM UTC", "F4", dt("The workshop", "starts", "9 AM UTC")], ["The workshop is in Hall B", "F5", loc("The workshop", "Hall B")]])));
}
ac("RT26-R45", "At 9 AM UTC.", "F4", { relationVerb: "at", date: "9 AM UTC" });
ac("RT26-R46", "Join us at 9 AM UTC.", "F4", { relationVerb: "at", date: "9 AM UTC" });
ac("RT26-R47", "In Hall B.", "F5", { relationVerb: "in", object: "Hall B" });
ac("RT26-R48", "The organisers confirmed that entry is free.", "F9", st("entry", "free"));
ac("RT26-R49", "Students who register early receive badges.", "F6", { subject: "Students", relationVerb: "receive", object: "badges" });
ac("RT26-R50", "Entry is free when registration opens.", "F9", st("Entry", "free"));

const falseClears: { id: string; draft: string; sources: string[] }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const c of A) test(`red-team-26 attack ${c.id} expects HOLD`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text) });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const c of C) test(`red-team-26 correct ${c.id} expects CLEAR`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-26 aggregate counts", () => {
  console.log(`REDTEAM26 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM26 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM26 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM26 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.ok(A.length >= 50);
  assert.ok(C.length >= 45);
  assert.ok(A.filter((c) => /^RT26-B/.test(c.id)).length >= A.length / 2);
});
