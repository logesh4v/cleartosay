// Fix round 15 (VERIFIER-REPORT-16.md): ONE entity-identity function.
// Every entity slot (subject, object, recipient, F5 location / venue id, F10
// topic item) gets its compared identity from entityIdentity, which keeps the
// exact case-preserving surface; only a clause-initial capital of a word in
// the closed CASE_FOLD_WORDS table folds. Checked by a source scan and by
// controls in both directions (lower-case draft vs exact-case source, and the
// reverse) with inputs the RT15 suite does not use.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import { entityIdentity } from "../src/pipeline.ts";
import { CASE_FOLD_WORDS } from "../src/tables.ts";

const E = "E_INV15";
const POLICY = defaultPolicy({ aliases: {
  class: ["class"], news: ["news"], data: ["data"], github: ["github"], "hall 2b": ["hall 2b"],
  entry: ["entry"], registration: ["registration"], "the workshop": ["the workshop"],
} });
const one = (text: string, frame: Frame, roles: Roles): Extraction => ex(cl(text.replace(/\.$/, ""), frame, roles));
const src = (id: string, text: string, x: Extraction, at = "2027-06-01T00:00:00Z"): SrcSpec => ({ sourceId: id, eventId: E, approvedAt: at, text, ex: x });
const kase = (draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case =>
  ({ id: draftText, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy: POLICY });

// subject position: "<S> includes tea." (sentence-initial)
const subj = (s: string) => { const t = `${s} includes tea.`; return [t, one(t, "F6", { subject: s, relationVerb: "includes", object: "tea" })] as const; };
// object position: "The workshop includes <O>." (mid-sentence)
const obj = (o: string) => { const t = `The workshop includes ${o}.`; return [t, one(t, "F6", { subject: "The workshop", relationVerb: "includes", object: o })] as const; };
// location / venue id: "The workshop is in <V>."
const loc = (v: string) => { const t = `The workshop is in ${v}.`; return [t, one(t, "F5", { subject: "The workshop", relationVerb: "in", object: v })] as const; };
const verdict = (mk: (x: string) => readonly [string, Extraction], draft: string, source: string) => {
  const [dt, dx] = mk(draft);
  const [st, sx] = mk(source);
  return runCase(kase(dt, dx, [src("s", st, sx)])).verdict;
};

// ---------------------------------------------------------------------------
// Behaviour controls, both directions.
// ---------------------------------------------------------------------------
for (const w of ["Class", "News", "Data"]) {
  test(`inv15 subject ${w}: exact case CLEARs, case variant HOLDs both ways`, () => {
    assert.equal(verdict(subj, w, w), "CLEAR");
    assert.equal(verdict(subj, w.toLowerCase(), w.toLowerCase()), "CLEAR");
    assert.equal(verdict(subj, w, w.toLowerCase()), "HOLD"); // exact-case draft, lower-case source
    assert.equal(verdict(subj, w.toLowerCase(), w), "HOLD"); // lower-case draft, exact-case source
  });
  test(`inv15 object ${w}: exact case CLEARs, case variant HOLDs both ways`, () => {
    assert.equal(verdict(obj, w, w), "CLEAR");
    assert.equal(verdict(obj, w, w.toLowerCase()), "HOLD");
    assert.equal(verdict(obj, w.toLowerCase(), w), "HOLD");
  });
}

test("inv15 GitHub in subject and object: exact CLEARs, every other casing HOLDs both ways", () => {
  for (const mk of [subj, obj]) {
    assert.equal(verdict(mk, "GitHub", "GitHub"), "CLEAR");
    for (const other of ["github", "Github", "GITHUB"]) {
      assert.equal(verdict(mk, "GitHub", other), "HOLD", `GitHub vs ${other}`);
      assert.equal(verdict(mk, other, "GitHub"), "HOLD", `${other} vs GitHub`);
    }
  }
});

test("inv15 venue id letter is identity: Hall 2B vs Hall 2b HOLDs both ways", () => {
  assert.equal(verdict(loc, "Hall 2B", "Hall 2B"), "CLEAR");
  assert.equal(verdict(loc, "Hall 2b", "Hall 2b"), "CLEAR");
  assert.equal(verdict(loc, "Hall 2B", "Hall 2b"), "HOLD");
  assert.equal(verdict(loc, "Hall 2b", "Hall 2B"), "HOLD");
  assert.equal(verdict(loc, "hall 2B", "Hall 2B"), "HOLD"); // venue head word is not a fold word
});

test("inv15 recipient case is identity both ways", () => {
  const rec = (r: string) => { const t = `Asha gives badges to ${r}.`; return [t, one(t, "F8", { subject: "Asha", relationVerb: "gives", recipient: r, object: "badges" })] as const; };
  assert.equal(verdict(rec, "GitHub", "GitHub"), "CLEAR"); // the frame types, so the variants below mean something
  assert.equal(verdict(rec, "GitHub", "Github"), "HOLD");
  assert.equal(verdict(rec, "Github", "GitHub"), "HOLD");
  assert.equal(verdict(rec, "Data", "data"), "HOLD");
  assert.equal(verdict(rec, "data", "Data"), "HOLD");
  const id = (r: string) => entityIdentity(r, false, POLICY).key;
  assert.notEqual(id("GitHub"), id("Github"));
  assert.notEqual(id("NASA"), id("nasa"));
});

test("inv15 sentence-initial closed common words still fold, both ways", () => {
  const free = (t: string, s: string) => one(t, "F9", { subject: s, status: "free" });
  const open = (t: string, s: string) => one(t, "F9", { subject: s, status: "open" });
  // REDTEAM16 (RT16-A01/A05) supersedes: "Entry is free." vs "entry is free."
  // (both sentence-initial) now HOLDs both ways; a lower-case sentence start
  // is not normal writing and keeps its own identity.
  assert.equal(runCase(kase("Entry is free.", free("Entry is free.", "Entry"), [src("s", "entry is free.", free("entry is free.", "entry"))])).verdict, "HOLD");
  assert.equal(runCase(kase("entry is free.", free("entry is free.", "entry"), [src("s", "Entry is free.", free("Entry is free.", "Entry"))])).verdict, "HOLD");
  // after an accepted report prefix the embedded clause start folds too
  const r = "The organiser announced that registration is open.";
  assert.equal(runCase(kase(r, open(r, "registration"), [src("s", "Registration is open.", open("Registration is open.", "Registration"))])).verdict, "CLEAR");
  // a clause-initial determiner folds; the noun after it keeps its case
  assert.equal(verdict(subj, "The workshop", "the workshop"), "CLEAR");
  assert.equal(verdict(subj, "the workshop", "The workshop"), "CLEAR");
  assert.equal(verdict(subj, "The Workshop", "The workshop"), "HOLD");
});

test("inv15 the fold is clause-initial only and only the first capital", () => {
  const id = (s: string, init: boolean) => entityIdentity(s, init, POLICY).key;
  assert.notEqual(id("Entry", true), id("entry", true)); // REDTEAM16: lower-case sentence start is marked
  assert.equal(id("Entry", true), id("entry", false)); // the orthographic capital folds to the mid-clause form
  assert.notEqual(id("Entry", false), id("entry", false)); // mid-sentence capital is identity
  assert.notEqual(id("ENTRY", true), id("entry", true)); // all caps is not a sentence-initial capital
  assert.notEqual(id("Class", true), id("class", true)); // not a fold word
  assert.notEqual(id("GitHub", false), id("Github", false)); // REDTEAM16: no folded scope exists
});

// REDTEAM16: still HOLDs, now because the correction follows a "Heading:" and
// its lower-case first word is orthographic (same identity), not via a folded scope.
test("inv15 a lower-case correction still retires an exact-case fact (scope is folded)", () => {
  const free = (t: string, s: string, context?: string[]) => one(t, "F9", { subject: s, status: "free", ...(context ? { context } : {}) });
  const c = kase("Entry is free.", free("Entry is free.", "Entry"), [
    src("old", "Entry is free.", free("Entry is free.", "Entry"), "2027-03-01T10:00:00Z"),
    src("new", "Updated: entry is free only for members.", ex(cl("entry is free only for members", "F9", { subject: "entry", status: "free", context: ["for members"] }, ":", "s1")), "2027-03-02T10:00:00Z"),
  ]);
  assert.equal(runCase(c).verdict, "HOLD");
});

// ---------------------------------------------------------------------------
// Source scan: no entity slot gets its identity any other way.
// ---------------------------------------------------------------------------
const PIPE = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
const VERIFY = readFileSync(new URL("../src/verify.ts", import.meta.url), "utf8");
const body = (srcText: string, header: string) => {
  const at = srcText.indexOf(header);
  assert.ok(at >= 0, `missing ${header}`);
  const end = srcText.indexOf("\n}\n", at);
  return srcText.slice(at, end);
};

test("inv15 scan: the retired per-slot identity helpers are gone", () => {
  for (const name of ["nounCanon", "caseTag", "foldableWord"]) {
    assert.ok(!new RegExp(`\\b${name}\\b`).test(PIPE), `${name} must not exist`);
  }
});

test("inv15 scan: every entity slot assignment in typeClause comes from entityIdentity", () => {
  const tc = body(PIPE, "export function typeClause(");
  const ALLOWED = [
    /^null$/,
    /^subjRes\.canonical \?\? "THIS_EVENT"$/,
    /^objId \? objId\.key : null$/,
    /^sc\.reflexive \? subject : recId \? recId\.key : null$/,
    /^op \+ ":" \+ items\.map\(\(x\) => x\.key\)\.sort\(\)\.join\("\|"\)$/,
    /^`\$\{material\}@\$\{normalizeUrl\(roles\.link\)\}`$/,
  ];
  const assigns = [...tc.matchAll(/(?<![.\w])(?:let\s+)?(subject|object|recipient)(?::[ \w|]+)? = ([^;\n]+);/g)];
  assert.ok(assigns.length >= 5, `expected the slot assignments, found ${assigns.length}`);
  for (const m of assigns) {
    const rhs = m[2].trim();
    assert.ok(ALLOWED.some((re) => re.test(rhs)), `slot ${m[1]} assigned outside entityIdentity: ${rhs}`);
  }
  // each source of an entity key is an entityIdentity call
  assert.match(tc, /objId = objNoun \? entityIdentity\(objNoun\.noun,/);
  assert.match(tc, /recId = !sc\.reflexive && recNoun \? entityIdentity\(recNoun\.noun,/);
  assert.match(tc, /items = roles\.topics\.map\(\(t, i\) => entityIdentity\(t,/);
  assert.match(body(PIPE, "function resolveSubject("), /entityIdentity\(raw,/);
  // no role surface is lower-cased into a slot inside typeClause
  assert.ok(!/roles\.(subject|object|recipient|topics)[^;\n]*toLowerCase/.test(tc), "role surface lower-cased in typeClause");
});

test("inv15 scan: entityIdentity folds only via CASE_FOLD_WORDS, never NOUN_NUMBER", () => {
  const fn = body(PIPE, "export function entityIdentity(");
  assert.ok(!/NOUN_NUMBER|CONDITION_NOUNS/.test(fn), "entityIdentity must not use a grammar table");
  assert.match(fn, /CASE_FOLD_WORDS\.has\(/);
  for (const w of ["class", "news", "status", "campus", "series", "police", "data", "media", "team", "panel", "jury", "staff", "guest", "member"]) {
    assert.ok(!CASE_FOLD_WORDS.has(w), `${w} is proper-name-capable and must not fold`);
  }
});

// REDTEAM16 supersedes the folded-scope guard: invariants16.test.ts now
// asserts exact identity for scope, conflict, retirement and taint.
test("inv15 scan: verify.ts compares exact subject for support", () => {
  assert.match(body(VERIFY, "function diffSlots("), /if \(d\.subject !== f\.subject\) diffs\.push\("subject"\)/);
});
