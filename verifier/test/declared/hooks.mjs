// Module resolve hook for test/declared-policy.test.ts. For the suite files it
// re-runs, "node:test" resolves to a collector (so their tests are gathered,
// not registered) and "./build.ts" to a wrapper whose runCase swaps in the
// declared policy. The suite files themselves are imported unchanged.
const TARGET = /\/test\/(redteam1[0-7]|invariants9|invariants10)\.test\.ts$/;
const here = new URL("./", import.meta.url);
export async function resolve(specifier, context, next) {
  if (context.parentURL && TARGET.test(new URL(context.parentURL).pathname)) {
    // FIX-ROUND-2: suite files now import test from ./known.ts; collect those too.
    if (specifier === "node:test" || specifier === "./known.ts") return { url: new URL("node-test-stub.mjs", here).href, shortCircuit: true };
    if (specifier === "./build.ts") return { url: new URL("build-wrapper.ts", here).href, shortCircuit: true };
  }
  return next(specifier, context);
}
