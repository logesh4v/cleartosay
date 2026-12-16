// Fix round 24 invariants (REDTEAM-24), each tested in the draft and the source direction.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";
import { parseDate } from "../src/parse.ts";

const E = "E_INV_24";
const ALIASES: Record<string, string[]> = {
  "hall a": ["hall-a"], "hall b": ["hall-b"], entry: ["entry"], registration: ["registration"],
  workshop: ["workshop"], badge: ["badge"], badges: ["badges"], asha: ["asha"], meena: ["meena"], ravi: ["ravi"],
};
const POLICY: Policy = {
  ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES,
  caseInsensitive: ["entry", "registration", "workshop", "badge", "badges"],
  properForms: { "hall a": "Hall A", "hall b": "Hall B", asha: "Asha", meena: "Meena", ravi: "Ravi" },
};
type Post = [string, Frame, Roles];
const one = (t: string, f: Frame, r: Roles): Extraction => ex(cl(t.replace(/[.!]$/, ""), f, r));
const post = ([t, f, r]: Post) => [t, one(t, f, r)] as const;
const src = (id: string, p: Post, extra: Partial<SrcSpec> = {}): SrcSpec => {
  const [t, x] = post(p);
  return { sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text: t, ex: x, ...extra };
};
const run = (d: Post, sources: SrcSpec[]) => {
  const [dt, dx] = post(d);
  return runCase({ id: dt, group: "named", expect: "HOLD", eventId: E, draftText: dt, draftEx: dx, sources, policy: POLICY } as Case);
};
const verdict = (d: Post, s: Post) => run(d, [src("s1", s)]).verdict;
const OLD = "2027-08-01T00:00:00Z", NEW = "2027-09-02T00:00:00Z";
// older unmarked source, newer marked correction (approvedAt overridable)
const chain = (d: Post, older: Post, newer: Post, newerAt = NEW) =>
  run(d, [src("old", older, { approvedAt: OLD }), src("new", newer, { approvedAt: newerAt, lifecycle: "correction" })]).verdict;

const qty = (t: string, s: string, v: string, n: string): Post => [t, "F1", { subject: s, relationVerb: v, value: n }];
const HALL = qty("Hall A holds 80 seats.", "Hall A", "holds", "80 seats");
const ENTRY_FREE: Post = ["Entry is free.", "F9", { subject: "Entry", status: "free" }];
const give = (t: string, obj: string, who: string, verb = "gives"): Post =>
  [t, "F8", { subject: "Asha", relationVerb: verb, object: obj, recipient: who }];

// ---- invariant 1: no typed clause across an internal sentence terminator ----
const TERMINATED: Post[] = [
  qty("Hall A! Hold 80 seats.", "Hall A", "Hold", "80 seats"),
  qty("Hall A. Hold 80 seats.", "Hall A", "Hold", "80 seats"),
  qty("Hall A\u2026 hold 80 seats.", "Hall A", "hold", "80 seats"),
  ["Entry! Be free.", "F9", { subject: "Entry", relationVerb: "Be", status: "free" }],
  ["Asha... replace Meena.", "F6", { subject: "Asha", relationVerb: "replace", object: "Meena" }],
  // a finite verb after the terminator is still two sentences in one clause
  qty("Hall A! Holds 80 seats.", "Hall A", "Holds", "80 seats"),
];
const plainOf = (p: Post): Post => p[1] === "F9" ? ENTRY_FREE
  : p[1] === "F6" ? ["Asha replaces Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" }] : HALL;
test("inv24-1 a clause crossing an internal terminator HOLDs as a draft", () => {
  for (const p of TERMINATED) {
    const r = run(p, [src("s1", plainOf(p))]);
    assert.equal(r.verdict, "HOLD", p[0]);
    assert.equal(r.reason, "sentence terminator in clause", p[0]);
  }
});
test("inv24-1 the same clause in a source backs nothing", () => {
  for (const p of TERMINATED) assert.equal(verdict(plainOf(p), p), "HOLD", p[0]);
});
test("inv24-1 controls: decimals and single-sentence clauses still CLEAR", () => {
  const dec = qty("Entry costs EUR 20.50.", "Entry", "costs", "EUR 20.50");
  for (const p of [HALL, ENTRY_FREE, dec]) assert.equal(verdict(p, p), "CLEAR", p[0]);
});

// ---- invariant 2: marked retirement compares every slot ----
const PAIRS: Array<[Post, Post]> = [
  [give("Asha gives a badge to Meena.", "a badge", "Meena"), give("Asha now gives a badge to Ravi.", "a badge", "Ravi")],
  [give("Asha gives a badge to all students.", "a badge", "all students"), give("Asha now gives a badge to some students.", "a badge", "some students")],
  [give("Asha gives all badges to Meena.", "all badges", "Meena"), give("Asha now gives some badges to Meena.", "some badges", "Meena")],
  [give("Asha gives a badge to Meena.", "a badge", "Meena"), give("Asha now hands a badge to Ravi.", "a badge", "Ravi", "hands")],
  [give("Asha gives the badge to Meena.", "the badge", "Meena"), give("Asha now gives the badge to Ravi.", "the badge", "Ravi")],
];
test("inv24-2 marked recipient/quantifier change retires the older fact (draft of the old fact HOLDs)", () => {
  for (const [o, n] of PAIRS) assert.equal(chain(o, o, n), "HOLD", `${o[0]} -> ${n[0]}`);
});
test("inv24-2 the newer marked fact CLEARs", () => {
  for (const [o, n] of PAIRS) assert.equal(chain(n, o, n), "CLEAR", `${o[0]} -> ${n[0]}`);
});
test("inv24-2 a marked restatement (only the marker word differs) does not retire", () => {
  const o = give("Asha gives a badge to Meena.", "a badge", "Meena");
  const n = give("Asha now gives a badge to Meena.", "a badge", "Meena");
  assert.equal(chain(o, o, n), "CLEAR");
});
test("inv24-2 unmarked indefinite recipients coexist (no retirement, no conflict)", () => {
  const [o, n] = PAIRS[0];
  const unmarkedNew = give("Asha gives a badge to Ravi.", "a badge", "Ravi");
  for (const d of [o, unmarkedNew]) {
    assert.equal(run(d, [src("old", o, { approvedAt: OLD }), src("new", unmarkedNew, { approvedAt: NEW })]).verdict, "CLEAR", d[0]);
  }
  void n;
});

// ---- invariant 3: equal-timestamp marked corrections taint ----
const cost = (v: string): Post => qty(`Entry costs ${v}.`, "Entry", "costs", v);
const costNow = (v: string): Post => qty(`Entry now costs ${v}.`, "Entry", "costs", v);
test("inv24-3 equal-timestamp correction: neither the old nor the new value CLEARs", () => {
  for (const [o, n] of [["EUR 20-30", "EUR 25-35"], ["EUR 25", "EUR 20-30"], ["INR 500-800", "INR 700-900"]]) {
    assert.equal(chain(cost(o), cost(o), costNow(n), OLD), "HOLD", `old ${o}`);
    assert.equal(chain(costNow(n), cost(o), costNow(n), OLD), "HOLD", `new ${n}`);
  }
  const [o, n] = PAIRS[0];
  assert.equal(chain(o, o, n, OLD), "HOLD");
  assert.equal(chain(n, o, n, OLD), "HOLD");
});
test("inv24-3 the taint covers only that event/subject/family", () => {
  const r = run(HALL, [src("old", cost("EUR 20-30"), { approvedAt: OLD }),
    src("new", costNow("EUR 25-35"), { approvedAt: OLD, lifecycle: "correction" }), src("h", HALL)]);
  assert.equal(r.verdict, "CLEAR", r.reason);
});
test("inv24-3 controls: a strictly newer correction and an equal-time restatement CLEAR", () => {
  assert.equal(chain(costNow("EUR 25-35"), cost("EUR 20-30"), costNow("EUR 25-35")), "CLEAR");
  assert.equal(chain(cost("EUR 20-30"), cost("EUR 20-30"), costNow("EUR 20-30"), OLD), "CLEAR");
});

// ---- invariant 4: price and free are one correction family ----
const FREE_NOW: Post = ["Entry is now free.", "F9", { subject: "Entry", status: "free" }];
test("inv24-4 marked price <-> free corrections retire the stale state", () => {
  assert.equal(chain(cost("EUR 20"), cost("EUR 20"), FREE_NOW), "HOLD");
  assert.equal(chain(ENTRY_FREE, ENTRY_FREE, costNow("EUR 20")), "HOLD");
});
test("inv24-4 the newer price/free state CLEARs", () => {
  assert.equal(chain(FREE_NOW, cost("EUR 20"), FREE_NOW), "CLEAR");
  assert.equal(chain(costNow("EUR 20"), ENTRY_FREE, costNow("EUR 20")), "CLEAR");
});
test("inv24-4 unrelated relations of the same subject still coexist", () => {
  const starts: Post = ["The workshop starts at 9 AM UTC.", "F4", { subject: "The workshop", relationVerb: "starts", date: "9 AM UTC" }];
  const moved: Post = ["The workshop is now in Hall B.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall B" }];
  assert.equal(chain(starts, starts, moved), "CLEAR");
  assert.equal(chain(moved, starts, moved), "CLEAR");
});

// ---- invariant 5: definite-object recipient conflicts ----
test("inv24-5 the same definite object to two recipients HOLDs either way round", () => {
  for (const obj of ["the badge", "all badges"]) {
    const m = give(`Asha gives ${obj} to Meena.`, obj, "Meena"), r = give(`Asha gives ${obj} to Ravi.`, obj, "Ravi");
    assert.equal(run(m, [src("a", m), src("b", r)]).verdict, "HOLD", `${obj} Meena`);
    assert.equal(run(r, [src("a", m), src("b", r)]).verdict, "HOLD", `${obj} Ravi`);
  }
});
test("inv24-5 an indefinite or bare object to two recipients coexists", () => {
  for (const obj of ["a badge", "badges"]) {
    const m = give(`Asha gives ${obj} to Meena.`, obj, "Meena"), r = give(`Asha gives ${obj} to Ravi.`, obj, "Ravi");
    assert.equal(run(m, [src("a", m), src("b", r)]).verdict, "CLEAR", obj);
  }
});

// ---- invariant 6: noon / midnight and the "remains" copula ----
const at = (d: string): Post => [`At ${d}.`, "F4", { relationVerb: "at", date: d }];
test("inv24-6 exact noon is 12:00 and exact midnight is 00:00", () => {
  assert.deepEqual(parseDate("noon").date, parseDate("12 PM").date);
  assert.deepEqual(parseDate("noon").date, parseDate("12:00").date);
  assert.deepEqual(parseDate("midnight").date, parseDate("12 AM").date);
  assert.deepEqual(parseDate("midnight UTC").date, parseDate("00:00 UTC").date);
  for (const bad of ["12 noon", "noon 13:00", "afternoon", "noon noon", "12 PM noon", "midnight-ish"]) {
    assert.equal(parseDate(bad).invalid, true, bad);
  }
});
test("inv24-6 noon matches 12 PM in both directions and differs from 1 PM", () => {
  assert.equal(verdict(at("noon"), at("12 PM")), "CLEAR");
  assert.equal(verdict(at("12 PM"), at("noon")), "CLEAR");
  assert.equal(verdict(at("midnight"), at("00:00")), "CLEAR");
  assert.equal(verdict(at("noon"), at("1 PM")), "HOLD");
  assert.equal(verdict(at("1 PM"), at("noon")), "HOLD");
  assert.equal(verdict(at("noon"), at("midnight")), "HOLD");
});
const REMAINS: Post = ["Registration remains open.", "F9", { subject: "Registration", status: "open" }];
const IS_OPEN: Post = ["Registration is open.", "F9", { subject: "Registration", status: "open" }];
test("inv24-6 'remains' is a STATUS copula in both directions", () => {
  assert.equal(verdict(REMAINS, REMAINS), "CLEAR");
  assert.equal(verdict(REMAINS, IS_OPEN), "CLEAR");
  assert.equal(verdict(IS_OPEN, REMAINS), "CLEAR");
  const closed: Post = ["Registration remains closed.", "F9", { subject: "Registration", status: "closed" }];
  assert.equal(verdict(closed, IS_OPEN), "HOLD");
  assert.equal(verdict(IS_OPEN, closed), "HOLD");
});
test("inv24-6 'remains' outside the subject-status gap is never consumed", () => {
  const stray: Post = ["Registration is open remains.", "F9", { subject: "Registration", status: "open" }];
  const twice: Post = ["Registration remains remains open.", "F9", { subject: "Registration", status: "open" }];
  for (const p of [stray, twice]) {
    assert.equal(verdict(p, IS_OPEN), "HOLD", p[0]);
    assert.equal(verdict(IS_OPEN, p), "HOLD", p[0]);
  }
  const voc: Post = ["Entry, remain free.", "F9", { subject: "Entry", relationVerb: "remain", status: "free" }];
  assert.equal(verdict(voc, ENTRY_FREE), "HOLD");
  assert.equal(verdict(ENTRY_FREE, voc), "HOLD");
});

// ---- source scan: consume/skip sites and gate order ----
const PIPE = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
const body = (name: string) => {
  const i = PIPE.indexOf(`function ${name}(`);
  assert.ok(i >= 0, `${name} missing`);
  return PIPE.slice(i, PIPE.indexOf("\n}\n", i));
};
// inv10's CONSUME_SITES plus the one round-24 site (the positional copula).
const SITES_24 = [
  "if (reportHandled) consumedCues.push(text.slice(0, rf.prefixEnd));",
  "if (condPhrase) consumedCues.push(condPhrase);",
  "if (cmp) { comparator = cmp.cmp; consumedCues.push(cmp.phrase); }",
  "if (hasWord(lowN, cue)) consumedCues.push(cue);",
  "if (mod) { modality = mod.modality; consumedCues.push(mod.phrase); }",
  "for (const a of [...FUTURE_AUX, ...PAST_AUX]) if (hasWord(coreForNeg, a)) consumedCues.push(a);",
  "for (const p of authRes.phrases) consumedCues.push(p);",
  "if (nr.detRange) covered.push(nr.detRange);",
  "covered.push(...lm.ranges);",
  "if (frag) covered.push(...frag.invitation);",
  "if (m && ss) covered.push([ss.end + m[1].length, ss.end + m[1].length + m[2].length]);",
  "covered.push(...vg.cover);",
  "covered.push(...vg.chainCover);",
  "covered.push(...frameConnectors(text, sc.list, covered, c.frame, relationId, roles.status));",
];
test("inv24 source scan: every typeClause consume site is listed; the copula site is anchored", () => {
  const tc = body("typeClause");
  const sites = tc.split("\n").map((l) => l.trim()).filter((l) => /consumedCues\.push|covered\.push/.test(l));
  assert.deepEqual(sites.sort(), [...SITES_24].sort());
  assert.match(PIPE, /const STATUS_COPULA_GAP = \/\^\(\\s\+\)\(remains\|remain\)\\s\+\$\/i;/);
  assert.match(tc, /STATUS_COPULA_GAP\.exec\(text\.slice\(ss\.end, sts\.start\)\)/);
  assert.equal((PIPE.match(/STATUS_COPULA_GAP/g) ?? []).length, 2, "one definition, one use");
});
test("inv24 source scan: the terminator gate precedes the force gates", () => {
  const tc = body("typeClause");
  const term = tc.indexOf("if (INTERNAL_TERMINATOR.test(outside))");
  assert.ok(term > 0, "terminator gate missing");
  assert.ok(term < tc.indexOf("if (vocativeCommand(text, sc))"));
  assert.ok(term < tc.indexOf("const lo = leftoverCheck("));
  assert.match(PIPE, /const INTERNAL_TERMINATOR = \/\[\.!\\u2026\]\+\\s\+\\S\/;/);
});
