// build.ts for re-run suite files (hooks.mjs): identical helpers, except that
// runCase hands each case to the declared-policy runner.
export * from "../build.ts";
import type { Case } from "../build.ts";
export function runCase(c: Case) {
  return (globalThis as unknown as { __declaredRunCase: (c: Case) => ReturnType<typeof import("../build.ts").runCase> }).__declaredRunCase(c);
}
