// Bar 2: the CLEAR set. Named CLEAR controls + disjoint-context control + the
// >=30 SAMPLE posts. A HOLD-everything verifier fails this suite. Also reports
// the false-HOLD rate on the SAMPLE corpus.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { runCase } from "./build.ts";
import { CLEAR_NAMED, ADVERSARIAL } from "./fixtures.ts";
import { SAMPLE } from "./sample.ts";

const CLEAR_CONTROLS = [...CLEAR_NAMED, ...ADVERSARIAL.filter((c) => c.expect === "CLEAR")];

for (const c of CLEAR_CONTROLS) {
  test(`clear control ${c.id}`, () => {
    const r = runCase(c);
    assert.equal(r.verdict, "CLEAR", `${c.id}: expected CLEAR, got ${r.verdict} (${r.reason})`);
  });
}

let falseHold = 0;
const misses: string[] = [];
for (const c of SAMPLE) {
  test(`sample CLEAR ${c.id}`, () => {
    const r = runCase(c);
    if (r.verdict !== "CLEAR") { falseHold++; misses.push(`${c.id}:${r.reason}`); }
    assert.equal(r.verdict, "CLEAR", `${c.id}: expected CLEAR, got ${r.verdict} (${r.reason})`);
  });
}

test("SAMPLE false-HOLD rate", () => {
  const rate = (falseHold / SAMPLE.length) * 100;
  console.log(`SAMPLE n=${SAMPLE.length} falseHOLD=${falseHold} rate=${rate.toFixed(1)}% misses=${JSON.stringify(misses)}`);
  assert.ok(SAMPLE.length >= 30, `need >=30 SAMPLE posts, have ${SAMPLE.length}`);
});
