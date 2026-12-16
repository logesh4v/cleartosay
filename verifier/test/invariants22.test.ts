// Design-level tests for the REDTEAM-22 fixes (VERIFIER-REPORT-23.md).
// 1. Implied-subject fragment grammar: a clause with no subject span keeps
//    THIS_EVENT only when its whole text matches its frame's closed fragment
//    shape. A verb-first command HOLDs in the draft, and a command in an
//    approved source supports nothing. Safe twins (bare date, bare place,
//    invitation, topic list, declarative with a subject) still CLEAR.
// 2. No positional leftover exemption: words before the first role are parsed
//    by the fragment grammar or the clause HOLDs.
// 3. Source scan: every path that supplies THIS_EVENT goes through
//    impliedFragment.
// 4. Strict whole-surface two-bound money range.
// Every case is run with a period and an exclamation mark where it applies.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";
import { NO_SUBJECT_REASON } from "../src/pipeline.ts";

const E = "E_INV22";
const ALIASES: Record<string, string[]> = {
  "hall b": ["hall-b"], kiro: ["kiro"], bedrock: ["bedrock"], entry: ["entry"],
};
const POLICY: Policy = { ...defaultPolicy({ aliases: ALIASES }), aliases: ALIASES, caseInsensitive: ["entry"],
  properForms: { "hall b": "Hall B", kiro: "Kiro", bedrock: "Bedrock" } };
const one = (t: string, f: Frame, r: Roles): Extraction => ex(cl(t.replace(/[.!]$/, ""), f, r));
const src = (id: string, t: string, x: Extraction): SrcSpec => ({ sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text: t, ex: x });
function run(id: string, draft: string, df: Frame, dr: Roles, source: string, sf: Frame, sr: Roles): string {
  const c: Case = { id, group: "adversarial", expect: "HOLD", eventId: E, draftText: draft, draftEx: one(draft, df, dr),
    sources: [src(`s-${id}`, source, one(source, sf, sr))], policy: POLICY };
  return runCase(c).verdict;
}
const PUNCT = [".", "!"];

// [command body, frame, command roles, declarative twin body, twin roles]
const COMMANDS: Array<[string, Frame, Roles, string, Roles]> = [
  ["Start at 9 AM UTC", "F4", { subject: "the event", relationVerb: "Start", date: "9 AM UTC" }, "The workshop starts at 9 AM UTC", { subject: "The workshop", relationVerb: "starts", date: "9 AM UTC" }],
  ["Begin on Saturday", "F4", { subject: "the event", relationVerb: "Begin", date: "Saturday" }, "The workshop begins on Saturday", { subject: "The workshop", relationVerb: "begins", date: "Saturday" }],
  ["End at 5 PM UTC", "F4", { subject: "the event", relationVerb: "End", date: "5 PM UTC" }, "The workshop ends at 5 PM UTC", { subject: "The workshop", relationVerb: "ends", date: "5 PM UTC" }],
  ["Finish at 6 PM UTC", "F4", { subject: "the event", relationVerb: "Finish", date: "6 PM UTC" }, "The workshop finishes at 6 PM UTC", { subject: "The workshop", relationVerb: "finishes", date: "6 PM UTC" }],
  ["Cover Kiro and Bedrock", "F10", { subject: "the event", relationVerb: "Cover", topics: ["Kiro", "Bedrock"] }, "The workshop covers Kiro and Bedrock", { subject: "The workshop", relationVerb: "covers", topics: ["Kiro", "Bedrock"] }],
  ["Move to Hall B", "F5", { subject: "the event", object: "Hall B" }, "The workshop is in Hall B", { subject: "The workshop", relationVerb: "in", object: "Hall B" }],
  ["Book Hall B", "F5", { subject: "the event", object: "Hall B" }, "The workshop is in Hall B", { subject: "The workshop", relationVerb: "in", object: "Hall B" }],
  ["Relocate to Hall B", "F5", { subject: "the event", object: "Hall B" }, "The workshop is in Hall B", { subject: "The workshop", relationVerb: "in", object: "Hall B" }],
  ["Close on Saturday", "F4", { subject: "the event", date: "Saturday" }, "The workshop is on Saturday", { subject: "The workshop", relationVerb: "is on", date: "Saturday" }],
  ["Cancel on Saturday", "F4", { subject: "the event", date: "Saturday" }, "The workshop is on Saturday", { subject: "The workshop", relationVerb: "is on", date: "Saturday" }],
  ["Please join us in Hall B", "F5", { relationVerb: "in", object: "Hall B" }, "The workshop is in Hall B", { subject: "The workshop", relationVerb: "in", object: "Hall B" }],
  ["See you in Hall B", "F5", { relationVerb: "in", object: "Hall B" }, "The workshop is in Hall B", { subject: "The workshop", relationVerb: "in", object: "Hall B" }],
];

for (const [cmd, f, r, decl, dr] of COMMANDS) {
  const df: Frame = f;
  for (const p of PUNCT) {
    test(`inv22 command HOLDs as a draft: ${cmd}${p}`, () => {
      assert.equal(run("cmd-d", `${cmd}${p}`, f, r, `${decl}.`, df, dr), "HOLD");
    });
    test(`inv22 command in a source supports nothing: ${cmd}${p}`, () => {
      assert.equal(run("cmd-s", `${decl}${p}`, df, dr, `${cmd}.`, f, r), "HOLD");
      assert.equal(run("cmd-ss", `${cmd}${p}`, f, r, `${cmd}.`, f, r), "HOLD");
    });
    test(`inv22 safe twin CLEARs: ${decl}${p}`, () => {
      assert.equal(run("twin", `${decl}${p}`, df, dr, `${decl}.`, df, dr), "CLEAR");
    });
  }
}

// Fragments the grammar admits, each run as draft and as source of itself.
const FRAGMENTS: Array<[string, Frame, Roles]> = [
  ["Saturday 13 March 2027", "F4", { date: "Saturday 13 March 2027" }],
  ["On Saturday 13 March 2027", "F4", { relationVerb: "on", date: "Saturday 13 March 2027" }],
  ["Join us on Saturday 13 March 2027", "F4", { relationVerb: "on", date: "Saturday 13 March 2027" }],
  ["Hall B", "F5", { object: "Hall B" }],
  ["Join us in Hall B", "F5", { relationVerb: "in", object: "Hall B" }],
  ["Hall B for the meetup", "F5", { relationVerb: "in", object: "Hall B" }],
  ["The college workshop starts at 11 AM", "F4", { subject: "the workshop", relationVerb: "starts", date: "11 AM" }],
];
for (const [t, f, r] of FRAGMENTS) for (const p of PUNCT) {
  test(`inv22 fragment CLEARs: ${t}${p}`, () => {
    assert.equal(run("frag", `${t}${p}`, f, r, `${t}.`, f, r), "CLEAR");
  });
}
// Words before the first role that the fragment grammar does not parse HOLD,
// even when every word is closed framing or event vocabulary.
const PREFIXED: Array<[string, Frame, Roles]> = [
  ["Come join us in Hall B", "F5", { relationVerb: "in", object: "Hall B" }],
  ["Join us all in Hall B", "F5", { relationVerb: "in", object: "Hall B" }],
  ["Join Hall B", "F5", { object: "Hall B" }],
  ["Use Hall B", "F5", { relationVerb: "in", object: "Hall B" }],
  ["Meet on Saturday 13 March 2027", "F4", { date: "Saturday 13 March 2027" }],
  ["Choose Kiro or Bedrock", "F10", { subject: "the workshop", relationVerb: "cover", topics: ["Kiro", "Bedrock"] }],
];
for (const [t, f, r] of PREFIXED) for (const p of PUNCT) {
  test(`inv22 unparsed prefix HOLDs both ways: ${t}${p}`, () => {
    assert.equal(run("pre", `${t}${p}`, f, r, `${t}.`, f, r), "HOLD");
  });
}

// Ruling 2026-12-11: RT-C04 and RT-C10 are correctly held, and the HOLD
// reason tells the author to state the fact with a subject.
test("inv22 ruled subjectless commands HOLD with the restate-with-a-subject reason", () => {
  const cases: Array<[string, Frame, Roles]> = [
    ["Use Hall B for the meetup", "F5", { relationVerb: "in", object: "Hall B" }],
    ["Choose Kiro or Bedrock for the club workshop", "F10", { subject: "the workshop", relationVerb: "cover", topics: ["Kiro", "Bedrock"] }],
    ["Start at 9 AM UTC", "F4", { subject: "the event", relationVerb: "Start", date: "9 AM UTC" }],
  ];
  for (const [t, f, r] of cases) for (const p of PUNCT) {
    const c: Case = { id: "ruled", group: "adversarial", expect: "HOLD", eventId: E, draftText: `${t}${p}`, draftEx: one(`${t}${p}`, f, r),
      sources: [src("s-ruled", `${t}.`, one(`${t}.`, f, r))], policy: POLICY };
    const res = runCase(c);
    assert.equal(res.verdict, "HOLD", t);
    assert.equal(res.reason, NO_SUBJECT_REASON, t);
    assert.match(res.reason ?? "", /state the fact with a subject/);
  }
});

test("inv22 source scan: every THIS_EVENT path goes through impliedFragment", () => {
  const code = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
  const body = (name: string) => {
    const i = code.indexOf(`function ${name}(`);
    assert.ok(i >= 0, `${name} missing`);
    return code.slice(i, code.indexOf("\n}\n", i));
  };
  // the implied marker is produced at exactly one site (checkSpans)
  assert.equal((code.match(/spans\.subject === "implied"/g) ?? []).length, 2, "implied marker read at an unlisted site");
  assert.match(body("checkSpans"), /const implied = spans\.subject === "implied";/);
  assert.equal((code.match(/checkSpans\(/g) ?? []).length, 2, "checkSpans has a second caller");
  const tc = body("typeClause");
  assert.equal((tc.match(/checkSpans\(/g) ?? []).length, 1);
  // exactly one grammar call, gated on sc.implied, whose failure HOLDs
  assert.equal((tc.match(/impliedFragment\(/g) ?? []).length, 1);
  const call = tc.indexOf("const frag = sc.implied ? impliedFragment(text, sc, c.frame) : null;");
  assert.ok(call > 0, "fragment grammar call missing");
  assert.ok(tc.indexOf("if (frag && !frag.ok) return { ...base, kind: \"hold\", reason: frag.reason };") > call);
  // it runs before any fact is formed and before leftover coverage
  assert.ok(call < tc.indexOf("leftoverCheck("));
  assert.ok(call < tc.indexOf('kind: "fact"'));
  // THIS_EVENT appears only at the two known subject defaults
  assert.equal((tc.match(/THIS_EVENT/g) ?? []).length - (tc.match(/\/\/.*THIS_EVENT/g) ?? []).length, 2, "a new THIS_EVENT path");
  // the blanket positional exemption is gone
  assert.doesNotMatch(code, /invitationEnd/);
  // the grammar has one shape per implied frame and no catch-all
  const g = code.slice(code.indexOf("const IMPLIED_FRAGMENT"), code.indexOf("};", code.indexOf("const IMPLIED_FRAGMENT")));
  for (const f of ["F4", "F5", "F10", "F11", "F12"]) assert.match(g, new RegExp(`\\b${f}:`));
  assert.doesNotMatch(g, /\.\*|\\S\+|\[\^/);
});

// ---------------------------------------------------------------------------
// Money range.
const cost = (v: string): Roles => ({ subject: "Entry", relationVerb: "costs", value: v });
const RANGES = ["EUR 20-30", "€20-€30", "£20-£30", "GBP 20-30", "INR 500-800", "₹500-800", "USD 20-30", "$20-$30",
  "CAD 20-30", "AUD 20-30", "A$20-A$30", "20-30 euros", "20-30 pounds", "EUR 20.50-30.75", "£1,200-£1,500"];
for (const v of RANGES) for (const p of PUNCT) {
  test(`inv22 money range CLEARs against itself: ${v}${p}`, () => {
    assert.equal(run("mr", `Entry costs ${v}${p}`, "F1", cost(v), `Entry costs ${v}.`, "F1", cost(v)), "CLEAR");
  });
}
test("inv22 money range: equivalent written forms of one range match", () => {
  assert.equal(run("mr-eq", "Entry costs EUR 20-30.", "F1", cost("EUR 20-30"), "Entry costs €20-€30.", "F1", cost("€20-€30")), "CLEAR");
  assert.equal(run("mr-eq2", "Entry costs £20-£30!", "F1", cost("£20-£30"), "Entry costs 20-30 pounds.", "F1", cost("20-30 pounds")), "CLEAR");
});
const BAD_RANGES = ["EUR 20-£30", "€20-£30", "£20-€30", "EUR 30-20", "EUR 20-20", "EUR EUR 20-30", "€20-€30 euros",
  "EUR 20.5.0-30", "EUR 2 0-30", "EUR 20-3 0", "EUR 020-30", "EUR 20-30-40", "EUR20-30", "EUR 20-EUR30", "20-30 euros pounds", "20-€30"];
for (const v of BAD_RANGES) for (const p of PUNCT) {
  test(`inv22 malformed money range HOLDs both ways: ${v}${p}`, () => {
    assert.equal(run("mb", `Entry costs ${v}${p}`, "F1", cost(v), `Entry costs ${v}.`, "F1", cost(v)), "HOLD");
  });
}
test("inv22 money range: a different bound, currency or comparator HOLDs in both directions", () => {
  const pairs: Array<[string, string]> = [
    ["EUR 20-30", "EUR 20-35"], ["EUR 20-30", "EUR 25-30"], ["EUR 20-30", "GBP 20-30"], ["EUR 20-30", "EUR 20"],
    ["EUR 20-30", "EUR 30"], ["£20-£30", "£20"],
  ];
  for (const [a, b] of pairs) for (const p of PUNCT) {
    assert.equal(run("md", `Entry costs ${a}${p}`, "F1", cost(a), `Entry costs ${b}.`, "F1", cost(b)), "HOLD", `${a} vs ${b}`);
    assert.equal(run("md", `Entry costs ${b}${p}`, "F1", cost(b), `Entry costs ${a}.`, "F1", cost(a)), "HOLD", `${b} vs ${a}`);
  }
  assert.equal(run("mc", "Entry costs at least EUR 20-30.", "F1", cost("EUR 20-30"), "Entry costs at least EUR 20-30.", "F1", cost("EUR 20-30")), "HOLD");
});
