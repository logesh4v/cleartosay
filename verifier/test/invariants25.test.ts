// Fix round 25 invariants (REDTEAM-25): untyped delimiters and bracketed
// commands HOLD in both directions; the terminator rule skips only validated
// declared-proper alias spans.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";
import { typeClause } from "../src/pipeline.ts";

const E = "E_INV_25";
const ALIASES: Record<string, string[]> = {
  "hall a": ["hall-a"], "hall b": ["hall-b"], entry: ["entry"], asha: ["asha"], meena: ["meena"], ravi: ["ravi"],
  "dr. asha": ["dr-asha"], "prof. meena": ["prof-meena"], "st. ravi": ["st-ravi"],
};
const PROPER = {
  "hall a": "Hall A", "hall b": "Hall B", asha: "Asha", meena: "Meena", ravi: "Ravi",
  "dr. asha": "Dr. Asha", "prof. meena": "Prof. Meena",
};
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: ["entry"], properForms: PROPER };
// "st. ravi" is configured but has no declared proper form: not validated.
const NO_FORMS: Policy = { ...POLICY, properForms: { ...PROPER, "dr. asha": undefined as unknown as string } };
delete (NO_FORMS.properForms as Record<string, string>)["dr. asha"];

type Post = [string, Frame, Roles];
const one = (t: string, f: Frame, r: Roles): Extraction => ex(cl(t.replace(/[.!]$/, ""), f, r));
const src = (id: string, [t, f, r]: Post): SrcSpec => ({ sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text: t, ex: one(t, f, r) });
const verdict = (d: Post, s: Post, policy = POLICY) => {
  const [dt, df, dr] = d;
  return runCase({ id: dt, group: "named", expect: "HOLD", eventId: E, draftText: dt, draftEx: one(dt, df, dr), sources: [src("s1", s)], policy } as Case).verdict;
};
const reason = ([t, f, r]: Post, policy = POLICY) => {
  const c = one(t, f, r).clauses[0];
  const tc = typeClause(c, E, policy);
  return tc.kind === "hold" ? tc.reason : tc.kind;
};
const qty = (t: string, s: string, v: string, n: string): Post => [t, "F1", { subject: s, relationVerb: v, value: n }];
const HALL = qty("Hall A holds 80 seats.", "Hall A", "holds", "80 seats");
const ENTRY: Post = ["Entry is free.", "F9", { subject: "Entry", status: "free" }];
const ASHA: Post = ["Asha replaces Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" }];
const both = (bad: Post, good: Post) => {
  assert.equal(verdict(bad, good), "HOLD", `draft ${bad[0]}`);
  assert.equal(verdict(good, bad), "HOLD", `source ${bad[0]}`);
};

// ---- invariant 1: bracketed commands ----
const COMMANDS: Array<[Post, Post]> = [
  [qty("Hall A (hold 80 seats).", "Hall A", "hold", "80 seats"), HALL],
  [qty("Hall A ( hold 80 seats ).", "Hall A", "hold", "80 seats"), HALL],
  [qty("Hall A [(hold 80 seats)].", "Hall A", "hold", "80 seats"), HALL],
  [["Entry ((be free)).", "F9", { subject: "Entry", relationVerb: "be", status: "free" }], ENTRY],
  [["Entry {be free}.", "F9", { subject: "Entry", relationVerb: "be", status: "free" }], ENTRY],
  [["Asha (((replace Meena))).", "F6", { subject: "Asha", relationVerb: "replace", object: "Meena" }], ASHA],
];
test("inv25-1 subject + opening brackets + base-form predicate is a command", () => {
  for (const [bad] of COMMANDS) assert.equal(reason(bad), "vocative command", bad[0]);
});
test("inv25-1 bracketed command HOLDs as a draft and backs nothing as a source", () => {
  for (const [bad, good] of COMMANDS) both(bad, good);
});

// ---- invariant 1: every untyped delimiter HOLDs, command or not ----
const UNTYPED: Array<[Post, Post]> = [
  [qty("Hall A (holds 80 seats).", "Hall A", "holds", "80 seats"), HALL],
  [qty("Hall A holds (80 seats).", "Hall A", "holds", "80 seats"), HALL],
  [qty("(Hall A) holds 80 seats.", "Hall A", "holds", "80 seats"), HALL],
  [qty("Hall A holds 80 seats (today).", "Hall A", "holds", "80 seats"), HALL],
  [qty("Hall A holds 80 seats ().", "Hall A", "holds", "80 seats"), HALL],
  [qty("Hall A ) holds 80 seats.", "Hall A", "holds", "80 seats"), HALL],
  [["Entry (is free).", "F9", { subject: "Entry", status: "free" }], ENTRY],
  [["Asha {replaces} Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" }], ASHA],
];
test("inv25-1 a bracket no frame types HOLDs, in drafts and sources", () => {
  for (const [bad, good] of UNTYPED) {
    assert.match(reason(bad), /untyped delimiter|unparsed words/, bad[0]);
    both(bad, good);
  }
});

// ---- invariant 1: the typed F3 parenthesized value still works ----
const F3 = (t: string, s: string, v: string): Post => [t, "F3", { subject: s, value: v }];
const HALL_B = qty("Hall B has 80 seats.", "Hall B", "has", "80 seats");
test("inv25-1 F3 'SUBJ ( VALUE UNIT )' still CLEARs in both directions", () => {
  const p = F3("Hall B (80 seats).", "Hall B", "80 seats");
  assert.equal(reason(p), "fact");
  assert.equal(verdict(p, HALL_B), "CLEAR");
  assert.equal(verdict(HALL_B, p), "CLEAR");
  assert.equal(verdict(p, p), "CLEAR");
});
test("inv25-1 malformed F3 brackets HOLD in both directions", () => {
  for (const p of [
    F3("Hall B ((80 seats)).", "Hall B", "80 seats"),
    F3("Hall B (80 seats.", "Hall B", "80 seats"),
    F3("Hall B 80 seats).", "Hall B", "80 seats"),
    F3("Hall B [80 seats].", "Hall B", "80 seats"),
    F3("Hall B (80 seats) ().", "Hall B", "80 seats"),
    F3("(Hall B) (80 seats).", "Hall B", "80 seats"),
  ]) {
    assert.notEqual(reason(p), "fact", p[0]);
    both(p, HALL_B);
  }
});

// ---- invariant 2: terminator rule outside validated declared-proper spans ----
const DR: Post = ["Dr. Asha replaces Meena.", "F6", { subject: "Dr. Asha", relationVerb: "replaces", object: "Meena" }];
const OBJ: Post = ["Asha replaces Prof. Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Prof. Meena" }];
test("inv25-2 an exact declared-proper alias period is identity, in both directions", () => {
  assert.equal(reason(DR), "fact");
  assert.equal(reason(OBJ), "fact");
  assert.equal(verdict(DR, DR), "CLEAR");
  assert.equal(verdict(OBJ, OBJ), "CLEAR");
});
test("inv25-2 an undeclared or misspelt titled alias keeps the fail-closed terminator HOLD", () => {
  // configured alias, no declared proper form
  const st: Post = ["St. Ravi replaces Meena.", "F6", { subject: "St. Ravi", relationVerb: "replaces", object: "Meena" }];
  assert.equal(reason(st), "sentence terminator in clause");
  assert.equal(verdict(st, st), "HOLD");
  // declared form removed from the policy
  assert.equal(reason(DR, NO_FORMS), "sentence terminator in clause");
  assert.equal(verdict(DR, DR, NO_FORMS), "HOLD");
  // a case-only variant is not the validated span
  const lower: Post = ["dr. Asha replaces Meena.", "F6", { subject: "dr. Asha", relationVerb: "replaces", object: "Meena" }];
  assert.equal(reason(lower), "sentence terminator in clause");
  assert.equal(verdict(lower, DR), "HOLD");
  assert.equal(verdict(DR, lower), "HOLD");
  // not inside any role span
  const loose: Post = ["Dr. Asha replaces Meena.", "F6", { subject: "Asha", relationVerb: "replaces", object: "Meena" }];
  assert.equal(reason(loose), "sentence terminator in clause");
  assert.equal(verdict(loose, ASHA), "HOLD");
  assert.equal(verdict(ASHA, loose), "HOLD");
});
test("inv25-2 a period outside the validated span still HOLDs, in drafts and sources", () => {
  const cmd: Post = ["Dr. Asha. Replace Meena.", "F6", { subject: "Dr. Asha", relationVerb: "Replace", object: "Meena" }];
  const tail: Post = ["Dr. Asha replaces Meena. Hold 80 seats.", "F6", { subject: "Dr. Asha", relationVerb: "replaces", object: "Meena" }];
  const bang: Post = ["Dr. Asha! Replace Meena.", "F6", { subject: "Dr. Asha", relationVerb: "Replace", object: "Meena" }];
  for (const p of [cmd, tail, bang]) {
    assert.equal(reason(p), "sentence terminator in clause", p[0]);
    both(p, DR);
  }
});

// ---- source scan ----
const PIPE = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
const body = (name: string) => {
  const i = PIPE.indexOf(`function ${name}(`);
  assert.ok(i >= 0, `${name} missing`);
  return PIPE.slice(i, PIPE.indexOf("\n}\n", i));
};
// Round 25 adds NO consume site: the list is exactly round 24's.
const SITES_25 = [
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
test("inv25 source scan: no new consume site; delimiter and mask gates are anchored", () => {
  const tc = body("typeClause");
  const sites = tc.split("\n").map((l) => l.trim()).filter((l) => /consumedCues\.push|covered\.push/.test(l));
  assert.deepEqual(sites.sort(), [...SITES_25].sort());
  // the delimiter gate runs before any leftover coverage, after the command gate
  const gate = tc.indexOf("if (untypedDelimiter(text, outside, c.frame, sc))");
  assert.ok(gate > 0, "delimiter gate missing");
  assert.ok(gate > tc.indexOf("if (vocativeCommand(text, sc))"));
  assert.ok(gate < tc.indexOf("const lo = leftoverCheck("));
  // the terminator gate reads masked text, and only the mask helper masks
  const term = tc.indexOf("if (INTERNAL_TERMINATOR.test(outside))");
  const mask = tc.indexOf("const masked = maskDeclaredProper(text, sc, policy);");
  assert.ok(mask > 0 && mask < term, "terminator gate must read the masked text");
  assert.equal((PIPE.match(/maskDeclaredProper\(/g) ?? []).length, 2, "one definition, one use");
  // a span is masked only when it is exactly the declared proper form
  assert.match(body("maskDeclaredProper"), /form !== s/);
  assert.match(body("maskDeclaredProper"), /ids\.length !== 1/);
  // brackets: one closed character class, F3 is the only typed frame
  assert.match(PIPE, /const BRACKET_CH = \/\[\(\)\[\\\]\{\}\]\/;/);
  assert.match(PIPE, /const BRACKET_COMMAND_GAP = \/\^\\s\*\[\(\[\{\]\+\\s\*\$\/;/);
  assert.equal((PIPE.match(/BRACKET_COMMAND_GAP/g) ?? []).length, 2, "one definition, one use");
  assert.match(body("untypedDelimiter"), /if \(frame !== "F3"\) return true;/);
});
