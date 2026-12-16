import { test } from "./known.ts";
import assert from "node:assert/strict";
import { runCase } from "./build.ts";
import type { Case } from "./build.ts";
import { NAMED, CLEAR_NAMED } from "./fixtures.ts";

function checkHold(c: Case) {
  const r = runCase(c);
  assert.equal(r.verdict, "HOLD", `${c.id}: expected HOLD, got ${r.verdict} (${r.reason})`);
  const any = (c as unknown as { reasonAny?: string[] }).reasonAny;
  if (any) {
    assert.ok(any.includes(r.reason ?? ""), `${c.id}: reason ${r.reason} not in ${JSON.stringify(any)}`);
  } else if (c.reason) {
    const diffMatch = (r.differingSlots ?? []).map((s) => `slot ${s}`).includes(c.reason);
    assert.ok(r.reason === c.reason || diffMatch, `${c.id}: reason ${r.reason} != ${c.reason}`);
  }
}

for (const c of NAMED) {
  test(`named HOLD ${c.id}`, () => checkHold(c));
}
for (const c of CLEAR_NAMED) {
  test(`named CLEAR ${c.id}`, () => {
    const r = runCase(c);
    assert.equal(r.verdict, "CLEAR", `${c.id}: expected CLEAR, got ${r.verdict} (${r.reason})`);
  });
}
