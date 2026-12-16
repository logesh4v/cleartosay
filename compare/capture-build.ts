// compare/run64.ts only: stands in for verifier/test/build.ts inside
// redteam38.test.ts. Everything is the real build.ts except runCase, which
// records the case (draft, sources, policy, expected label) instead of running
// the stub extractor.
export * from "../verifier/test/build.ts";
import type { Case } from "../verifier/test/build.ts";
export function runCase(c: Case) {
  (globalThis as any).__captured.push(c);
  return { verdict: c.expect, reason: "captured" };
}
