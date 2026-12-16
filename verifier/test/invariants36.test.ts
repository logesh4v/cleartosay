// Fix round 36 (VERIFIER-REPORT-37): the identity of an entity role is the
// validated determiner+name surface, independent of where the extractor drew
// the role span. For every role (subject, object, recipient, topic) and both
// directions, a draft/source pair gives the SAME verdict whether the determiner
// sits inside the proposed span or just outside it, and exact declared forms
// still CLEAR. A no-regime policy keeps a leading article as plain grammar.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_INV36";
const ALIASES: Record<string, string[]> = {
  "north desk": ["north-bare"], "the north desk": ["north-the"],
  "our north desk": ["north-our"], "this north desk": ["north-this"],
  summit: ["summit"], questions: ["questions"], asha: ["asha"], kiro: ["kiro"],
};
const PROPER: Record<string, string> = {
  "north desk": "North Desk", "the north desk": "The North Desk",
  "our north desk": "Our North Desk", "this north desk": "This North Desk",
  asha: "Asha", kiro: "Kiro",
};
const NUMBERS: Record<string, "sg" | "pl"> = {
  "north-bare": "sg", "north-the": "sg", "north-our": "sg", "north-this": "sg", asha: "sg", kiro: "sg",
};
const COMMON = ["summit", "questions"];
// a policy that uses the proper-form regime
const REGIME: Policy = {
  ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES,
  caseInsensitive: COMMON, properForms: PROPER, entityNumber: NUMBERS,
};
// the same aliases with no properForms property: round-35 grammar gate
const NOREGIME: Policy = {
  ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES,
  caseInsensitive: COMMON, entityNumber: NUMBERS,
};
// only the bare name is configured: a leading article is plain grammar here
const GRAMMAR_ALIASES: Record<string, string[]> = {
  "north desk": ["north-bare"], summit: ["summit"], questions: ["questions"], asha: ["asha"], kiro: ["kiro"],
};
const GRAMMAR: Policy = {
  ...defaultPolicy({ aliases: GRAMMAR_ALIASES }), aliases: GRAMMAR_ALIASES,
  caseInsensitive: COMMON, entityNumber: { "north-bare": "sg", asha: "sg", kiro: "sg" },
};

type Role = "subject" | "object" | "recipient" | "topic";
type Post = [string, Frame, Roles];
const ROLES: Role[] = ["subject", "object", "recipient", "topic"];
const rep = (s: string, v: string, o: string): Roles => ({ subject: s, relationVerb: v, object: o });
const route = (s: string, v: string, r: string): Roles => ({ subject: s, relationVerb: v, recipient: r });
const topics = (s: string, v: string, ...t: string[]): Roles => ({ subject: s, relationVerb: v, topics: t });

// The determiner is written in the text either way; `fullSpan` only decides
// whether the proposed role span includes it or leaves it adjacent.
function postFor(role: Role, det: string, fullSpan: boolean): Post {
  const full = `${det} North Desk`;
  const span = fullSpan ? full : "North Desk";
  switch (role) {
    case "subject": return [`${full} supports Kiro.`, "F6", rep(span, "supports", "Kiro")];
    case "object": return [`Asha supports ${full}.`, "F6", rep("Asha", "supports", span)];
    case "recipient": return [`Questions go to ${full}.`, "F8", route("Questions", "go", span)];
    case "topic": return [`The summit covers ${full}.`, "F10", topics("The summit", "covers", span)];
  }
}
function barePost(role: Role): Post {
  switch (role) {
    case "subject": return ["North Desk supports Kiro.", "F6", rep("North Desk", "supports", "Kiro")];
    case "object": return ["Asha supports North Desk.", "F6", rep("Asha", "supports", "North Desk")];
    case "recipient": return ["Questions go to North Desk.", "F8", route("Questions", "go", "North Desk")];
    case "topic": return ["The summit covers North Desk.", "F10", topics("The summit", "covers", "North Desk")];
  }
}
function one(p: Post): Extraction { return ex(cl(p[0].replace(/[.!]$/, ""), p[1], p[2])); }
function src(id: string, p: Post): SrcSpec { return { sourceId: id, eventId: E, approvedAt: "2027-12-01T00:00:00Z", text: p[0], ex: one(p) }; }
function verdictOf(d: Post, s: Post, policy: Policy): "CLEAR" | "HOLD" {
  const c: Case = { id: d[0], group: "adversarial", expect: "HOLD", eventId: E, draftText: d[0], draftEx: one(d), sources: [src("s", s)], policy };
  return runCase(c).verdict as "CLEAR" | "HOLD";
}

for (const [name, policy] of [["regime", REGIME], ["no-regime", NOREGIME]] as const) {
  for (const role of ROLES) {
    test(`inv36 ${name} ${role}: distinct configured aliases HOLD, same verdict whether the determiner is inside or outside the span`, () => {
      // both directions: "The North Desk" vs "Our North Desk"
      for (const [da, sa] of [["The", "Our"], ["Our", "The"]] as const) {
        const inside = verdictOf(postFor(role, da, true), postFor(role, sa, true), policy);
        const outside = verdictOf(postFor(role, da, false), postFor(role, sa, false), policy);
        assert.equal(inside, "HOLD", `${role} ${da}->${sa} inside span must hold`);
        assert.equal(outside, inside, `${role} ${da}->${sa} boundary must not change the verdict`);
      }
    });
    test(`inv36 ${name} ${role}: an exact declared determiner form CLEARs, same verdict whether the determiner is inside or outside the span`, () => {
      for (const det of ["The", "Our", "This"]) {
        const inside = verdictOf(postFor(role, det, true), postFor(role, det, true), policy);
        const outside = verdictOf(postFor(role, det, false), postFor(role, det, false), policy);
        assert.equal(inside, "CLEAR", `${role} "${det} North Desk" exact form must clear`);
        assert.equal(outside, inside, `${role} ${det} boundary must not change the verdict`);
      }
    });
  }
}

// Round-35 ruling: with no properForms regime and only the bare name declared,
// a leading article is plain grammar. The article form clears against itself
// in every role, boundary-independent, which shows the article is covered (no
// leftover) and resolves to the bare id either side of the span boundary.
test("inv36 no-regime grammar: the article form clears and is boundary-independent in every role", () => {
  for (const role of ROLES) {
    const inside = verdictOf(postFor(role, "The", true), postFor(role, "The", true), GRAMMAR);
    const outside = verdictOf(postFor(role, "The", false), postFor(role, "The", false), GRAMMAR);
    assert.equal(inside, "CLEAR", `${role} article form must clear under a no-regime policy`);
    assert.equal(outside, inside, `${role} article boundary must not change the verdict`);
  }
});
// The article does not change identity vs the bare name. Shown on the roles
// with no determiner quant (subject, topic); on objects/recipients the article
// is a compared quantifier slot (REDTEAM4), which is a separate, intended
// difference, so "The North Desk" and bare "North Desk" rightly differ there.
test("inv36 no-regime grammar: a leading article is the bare id across the span boundary (subject, topic)", () => {
  for (const role of ["subject", "topic"] as const) {
    assert.equal(verdictOf(postFor(role, "The", true), barePost(role), GRAMMAR), "CLEAR", `${role} article-inside == bare id`);
    assert.equal(verdictOf(postFor(role, "The", false), barePost(role), GRAMMAR), "CLEAR", `${role} article-adjacent == bare id`);
  }
});
