// REDTEAM35 invariants. Production and existing tests are untouched; this file
// only asserts the round-35 behaviour in every entity role and both directions.
//
// Cause 1: a determiner-led surface that is itself a configured alias keeps its
// complete form. The determiner is part of which alias the admin declared, so
// "The North Desk" (north-the) and "Our North Desk" (north-our) are distinct
// entities; the determiner is never stripped and looked up as the bare name.
//
// Cause 2: in a policy that uses the proper-form regime (any Policy.properForms
// declared), a configured non-common alias with NO properForms row is still a
// proper name whose determiner-led forms are unapproved, so "The Hall C" and
// "Our Hall C" HOLD. A policy with no properForms regime at all keeps a
// determiner as strippable grammar (the regime-gate lock below).
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_INV35";
const COMMON = ["workshop", "guides", "questions", "summit", "tea"];
const ALIASES: Record<string, string[]> = Object.fromEntries(COMMON.map((x) => [x, [x]]));
// "hall c" is a configured alias with NO properForms row: proper by default.
Object.assign(ALIASES, { "hall c": ["hall-c"], asha: ["asha"], kiro: ["kiro"] });
const PROPER: Record<string, string> = { asha: "Asha", kiro: "Kiro" };
// A policy that uses the proper-form regime (PROPER is declared).
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES,
  caseInsensitive: COMMON, properForms: PROPER };

// Two distinct configured entities whose declared forms both begin with a
// determiner. The determiner selects which alias is meant.
const DET_ALIASES = { ...ALIASES, "the north desk": ["north-the"], "our north desk": ["north-our"] };
const DET_POLICY: Policy = { ...POLICY, aliases: DET_ALIASES,
  properForms: { ...PROPER, "the north desk": "The North Desk", "our north desk": "Our North Desk" } };

// A policy with NO properForms regime at all. "the workshop" is a configured
// alias, but a determiner stays strippable grammar here, so it still CLEARs.
const NOREGIME_POLICY: Policy = defaultPolicy({ aliases: { "the workshop": ["the workshop"], tea: ["tea"] } });

type Post = [string, Frame, Roles];
function clause(t: string, f: Frame, r: Roles, c: ExtractedClause["connector"] = null, s = "s1") {
  return cl(t.replace(/[.!]$/, ""), f, r, c, s);
}
function one([t, f, r]: Post): Extraction { return ex(clause(t, f, r)); }
function src(id: string, p: Post): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-12-01T00:00:00Z", text: p[0], ex: one(p) };
}
function mk(id: string, expect: "HOLD" | "CLEAR", d: Post, s: Post, policy: Policy): Case {
  return { id, group: expect === "HOLD" ? "adversarial" : "clear", expect, eventId: E,
    draftText: d[0], draftEx: one(d), sources: [src(`s-${id}`, s)], policy };
}
const verdict = (c: Case) => runCase(c).verdict;
const rep = (s: string, v: string, o: string): Roles => ({ subject: s, relationVerb: v, object: o });
const route = (s: string, v: string, r: string): Roles => ({ subject: s, relationVerb: v, recipient: r });
const topics = (s: string, v: string, ...t: string[]): Roles => ({ subject: s, relationVerb: v, topics: t });

// One role scenario: the draft/source surfaces in a frame, in both directions.
function bothWays(name: string, L: Post, R: Post, expect: "HOLD" | "CLEAR", policy: Policy) {
  test(`inv35 ${name} (draft->source)`, () => assert.equal(verdict(mk(`${name}-a`, expect, L, R, policy)), expect));
  test(`inv35 ${name} (source->draft)`, () => assert.equal(verdict(mk(`${name}-b`, expect, R, L, policy)), expect));
}

// ---------------------------------------------------------------------------
// Cause 1: declared determiner-led aliases are distinct entities in every role.
// ---------------------------------------------------------------------------
bothWays("cause1 subject North Desk vs our",
  ["The North Desk supports Kiro.", "F6", rep("The North Desk", "supports", "Kiro")],
  ["Our North Desk supports Kiro.", "F6", rep("Our North Desk", "supports", "Kiro")], "HOLD", DET_POLICY);
bothWays("cause1 object North Desk vs our",
  ["Asha supports The North Desk.", "F6", rep("Asha", "supports", "The North Desk")],
  ["Asha supports Our North Desk.", "F6", rep("Asha", "supports", "Our North Desk")], "HOLD", DET_POLICY);
bothWays("cause1 recipient North Desk vs our",
  ["Questions go to The North Desk.", "F8", route("Questions", "go", "The North Desk")],
  ["Questions go to Our North Desk.", "F8", route("Questions", "go", "Our North Desk")], "HOLD", DET_POLICY);
bothWays("cause1 topic North Desk vs our",
  ["The summit covers The North Desk.", "F10", topics("The summit", "covers", "The North Desk")],
  ["The summit covers Our North Desk.", "F10", topics("The summit", "covers", "Our North Desk")], "HOLD", DET_POLICY);

// Controls: each exact declared determiner-led form still CLEARs in every role.
test("inv35 cause1 controls: exact declared forms CLEAR in every role", () => {
  const P = (t: string, f: Frame, r: Roles): Post => [t, f, r];
  for (const [id, p] of [
    ["subj", P("The North Desk supports Kiro.", "F6", rep("The North Desk", "supports", "Kiro"))],
    ["obj", P("Asha supports Our North Desk.", "F6", rep("Asha", "supports", "Our North Desk"))],
    ["rec", P("Questions go to The North Desk.", "F8", route("Questions", "go", "The North Desk"))],
    ["top", P("The summit covers Our North Desk.", "F10", topics("The summit", "covers", "Our North Desk"))],
  ] as [string, Post][]) {
    assert.equal(verdict(mk(`c1-ctrl-${id}`, "CLEAR", p, p, DET_POLICY)), "CLEAR", id);
  }
});

// ---------------------------------------------------------------------------
// Cause 2: a configured non-common alias with no properForms row is guarded in
// a form-regime policy. Determiner-led forms HOLD in every role, both ways,
// including against the bare exact form (not only det-vs-det).
// ---------------------------------------------------------------------------
bothWays("cause2 subject the/our Hall C",
  ["The Hall C supports Kiro.", "F6", rep("The Hall C", "supports", "Kiro")],
  ["Our Hall C supports Kiro.", "F6", rep("Our Hall C", "supports", "Kiro")], "HOLD", POLICY);
bothWays("cause2 object the/our Hall C",
  ["Asha supports The Hall C.", "F6", rep("Asha", "supports", "The Hall C")],
  ["Asha supports Our Hall C.", "F6", rep("Asha", "supports", "Our Hall C")], "HOLD", POLICY);
bothWays("cause2 recipient the/our Hall C",
  ["Questions go to The Hall C.", "F8", route("Questions", "go", "The Hall C")],
  ["Questions go to Our Hall C.", "F8", route("Questions", "go", "Our Hall C")], "HOLD", POLICY);
bothWays("cause2 topic the/our Hall C",
  ["The summit covers The Hall C.", "F10", topics("The summit", "covers", "The Hall C")],
  ["The summit covers Our Hall C.", "F10", topics("The summit", "covers", "Our Hall C")], "HOLD", POLICY);
// determiner-led form never collapses onto the bare exact form, in every role.
bothWays("cause2 subject the Hall C vs bare",
  ["The Hall C supports Kiro.", "F6", rep("The Hall C", "supports", "Kiro")],
  ["Hall C supports Kiro.", "F6", rep("Hall C", "supports", "Kiro")], "HOLD", POLICY);
bothWays("cause2 object the Hall C vs bare",
  ["Asha supports The Hall C.", "F6", rep("Asha", "supports", "The Hall C")],
  ["Asha supports Hall C.", "F6", rep("Asha", "supports", "Hall C")], "HOLD", POLICY);

// Controls: the bare exact proper alias still CLEARs in every role.
test("inv35 cause2 controls: bare exact Hall C CLEARs in every role", () => {
  const P = (t: string, f: Frame, r: Roles): Post => [t, f, r];
  for (const [id, p] of [
    ["subj", P("Hall C supports Kiro.", "F6", rep("Hall C", "supports", "Kiro"))],
    ["obj", P("Asha supports Hall C.", "F6", rep("Asha", "supports", "Hall C"))],
    ["rec", P("Questions go to Hall C.", "F8", route("Questions", "go", "Hall C"))],
    ["top", P("The summit covers Hall C.", "F10", topics("The summit", "covers", "Hall C"))],
  ] as [string, Post][]) {
    assert.equal(verdict(mk(`c2-ctrl-${id}`, "CLEAR", p, p, POLICY)), "CLEAR", id);
  }
});

// ---------------------------------------------------------------------------
// Regime-gate lock: with NO properForms regime, a determiner before a
// configured alias stays strippable grammar and still CLEARs. If the cause-2
// guard were universal, these would wrongly HOLD.
// ---------------------------------------------------------------------------
test("inv35 regime gate: no properForms means a determiner stays grammar (CLEAR)", () => {
  const subj: Post = ["The workshop includes tea.", "F6", rep("The workshop", "includes", "tea")];
  const subjLower: Post = ["the workshop includes tea.", "F6", rep("the workshop", "includes", "tea")];
  assert.equal(verdict(mk("gate-subj-same", "CLEAR", subj, subj, NOREGIME_POLICY)), "CLEAR");
  assert.equal(verdict(mk("gate-subj-det", "CLEAR", subj, subjLower, NOREGIME_POLICY)), "CLEAR");
  const obj: Post = ["Asha includes the workshop.", "F6", rep("Asha", "includes", "the workshop")];
  assert.equal(verdict(mk("gate-obj-same", "CLEAR", obj, obj, NOREGIME_POLICY)), "CLEAR");
});
