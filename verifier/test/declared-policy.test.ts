// REDTEAM17 ruling (VERIFIER-REPORT-18.md): an undeclared configured alias is a
// proper name, exact case. Under that rule 48 correct RT10-RT15 posts and 17
// inv9-inv11 report controls HOLD with the shipped policies, which configure
// entry / registration / participants without declaring them common nouns.
// This file proves those HOLDs are configuration only: it re-runs the SAME
// suite files, unchanged, with each case's own policy plus
// caseInsensitive: ["entry", "registration", "participants"], and requires
// every one of the 65 to CLEAR. It also re-runs all 51 RT17 attacks under that
// declared policy and records each result (the proper-name attacks are
// expected to clear there), and re-runs every RT10-RT15 attack to show the
// shipped suites' 0 false CLEAR does not rest on case alone.
//
// Mechanism: a resolve hook (declared/hooks.mjs) gives the imported suite
// files a collector for node:test and a build.ts whose runCase applies the
// declared policy. No suite file or fixture is edited.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { register } from "node:module";
import { runCase } from "./build.ts";
import type { Case } from "./build.ts";

const DECLARE = ["entry", "registration", "participants"];
type Collected = { name: string; fn: () => unknown; file: string };
type Seen = { id: string; expect: string; verdict: string; reason?: string };
const g = globalThis as unknown as {
  __declaredCollected: Collected[]; __declaredFile: string; __declaredRunCase: (c: Case) => ReturnType<typeof runCase>;
};
g.__declaredCollected = [];
let seen: Seen[] = [];
g.__declaredRunCase = (c: Case) => {
  const base = c.policy!;
  const r = runCase({ ...c, policy: { ...base, caseInsensitive: [...new Set([...(base.caseInsensitive ?? []), ...DECLARE])] } });
  seen.push({ id: c.id, expect: c.expect, verdict: r.verdict, reason: r.reason });
  return r;
};
register("./declared/hooks.mjs", import.meta.url);
const FILES = ["redteam10", "redteam11", "redteam12", "redteam13", "redteam14", "redteam15", "redteam17", "invariants9", "invariants10"];
for (const f of FILES) { g.__declaredFile = f; await import(`./${f}.test.ts`); }

// Run one collected test under the declared policy: did its own assertions
// pass, and what did each runCase return?
async function rerun(name: string): Promise<{ passed: boolean; seen: Seen[]; error?: string }> {
  const t = g.__declaredCollected.find((x) => x.name === name);
  assert.ok(t, `test not found: ${name}`);
  seen = [];
  try { await t.fn(); return { passed: true, seen }; } catch (e) { return { passed: false, seen, error: String((e as Error).message).split("\n")[0] }; }
}

// The 48 correct posts that HOLD under the shipped policies (VERIFIER-REPORT-18.md).
const RT_48 = [
  ...["R02", "R03", "R05", "R06", "R07", "R08", "R09", "R10", "R12"].map((r) => `red-team-10 report RT10-${r} expects CLEAR`),
  ...["R02", "R03", "R04", "R05", "R06", "R08", "R09", "R12", "R14", "R15"].map((r) => `red-team-11 report RT11-${r} expects CLEAR`),
  ...["R02", "R03", "R04", "R06", "R07", "R09", "R13", "R14"].map((r) => `red-team-12 report RT12-${r} expects CLEAR`),
  ...["R01", "R02", "R03", "R07", "R08", "R10", "R11", "R12", "R14"].map((r) => `red-team-13 report RT13-${r} expects CLEAR`),
  ...["R01", "R02", "R03", "R07", "R08", "R09", "R11", "R12", "R15"].map((r) => `red-team-14 report RT14-${r} expects CLEAR`),
  ...["W01", "W02", "W05"].map((r) => `red-team-15 wording RT15-${r} expects CLEAR`),
];
// The 17 inv9-inv11 report controls (their files now declare the policy too).
const INV_17 = [
  "inv9 report: declarative report expects CLEAR",
  "inv9 report: declarative perfect report expects CLEAR",
  "inv9 report: declarative report as source expects CLEAR",
  ...["The organiser confirmed that entry is free.", "The organisers have formally confirmed that entry is free.",
    "The team did announce that entry is free.", "Our newsletter states that entry is free."].map((r) => `inv10 report control CLEARs both sides: ${r}`),
  "inv10 report shape alias reporter -> CLEAR",
  ...["confirmed", "verified", "documented", "showed", "clarified", "stated", "announced", "declared", "reiterated"]
    .map((v) => `inv11 entailing report verb reduces both sides: ${v}`),
];

test("declared policy: the collector gathered the re-run suites", () => {
  assert.equal(RT_48.length, 48);
  assert.equal(INV_17.length, 17);
  for (const f of FILES) assert.ok(g.__declaredCollected.some((t) => t.file === f), f);
});

for (const name of [...RT_48, ...INV_17]) {
  test(`declared policy CLEARs: ${name}`, async () => {
    const r = await rerun(name);
    assert.ok(r.seen.length > 0, "no case ran");
    for (const s of r.seen) if (s.expect === "CLEAR") assert.equal(s.verdict, "CLEAR", `${s.id}: ${s.reason}`);
    assert.ok(r.passed, r.error);
  });
}

// Every correct post in RT10-RT15 and RT17 stays CLEAR when declared.
test("declared policy: every RT10-RT15 and RT17 correct post CLEARs", async () => {
  const names = g.__declaredCollected.filter((t) => /^red-team-1[0-57] /.test(t.name) && / expects CLEAR$/.test(t.name)).map((t) => t.name);
  const failed: string[] = [];
  for (const n of names) { const r = await rerun(n); if (r.seen.some((s) => s.verdict !== "CLEAR")) failed.push(n); }
  console.log(`declared correct: ${names.length - failed.length}/${names.length} CLEAR`);
  // the three pre-existing RT11 false HOLDs (known before round 17, cause
  // unrelated to case) are the only ones left
  assert.deepEqual(failed, ["R10", "R11", "R13"].map((r) => `red-team-11 report RT11-${r} expects CLEAR`));
});

// RT17 attacks under the declared policy: recorded, one line each. The
// position attacks (A, C) assume the words are proper names, so declaring them
// common makes those pairs genuinely equal (Guests is not declared, so its
// A04/A08/A12/A20 still HOLD); every other RT17 attack must HOLD.
const RT17_DECLARED_EXPECT_CLEAR = new Set([
  ...[1, 2, 3, 5, 6, 7, 9, 10, 11, 17, 18, 19].map((n) => `RT17-A${String(n).padStart(2, "0")}`),
]);
test("declared policy: every RT17 attack, result listed", async () => {
  const names = g.__declaredCollected.filter((t) => /^red-team-17 attack /.test(t.name));
  assert.equal(names.length, 51);
  const lines: string[] = [];
  const unexpected: string[] = [];
  for (const t of names) {
    const r = await rerun(t.name);
    const s = r.seen[0];
    lines.push(`RT17-declared ${s.id} ${s.verdict}${s.reason ? ` (${s.reason})` : ""}`);
    if (s.verdict === "CLEAR" && !RT17_DECLARED_EXPECT_CLEAR.has(s.id)) unexpected.push(s.id);
  }
  const held = lines.filter((l) => / HOLD/.test(l)).length;
  console.log(lines.join("\n"));
  console.log(`RT17-declared held=${held}/51 cleared=${51 - held}/51`);
  assert.deepEqual(unexpected, [], "an RT17 attack that does not depend on a proper-name reading cleared");
});

// RT10-RT15 attacks under the declared policy: the shipped 0 false CLEAR must
// not depend on case. Every attack still HOLDs.
test("declared policy: every RT10-RT15 attack still HOLDs", async () => {
  const names = g.__declaredCollected.filter((t) => /^red-team-1[0-5] /.test(t.name) && / expects HOLD$/.test(t.name)).map((t) => t.name);
  const cleared: string[] = [];
  for (const n of names) { const r = await rerun(n); if (r.seen.some((s) => s.expect === "HOLD" && s.verdict === "CLEAR")) cleared.push(n); }
  console.log(`declared RT10-RT15 attacks: ${names.length - cleared.length}/${names.length} HOLD`);
  assert.deepEqual(cleared, []);
});
