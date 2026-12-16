// compare/run64.ts only: inside redteam38.test.ts, "./known.ts" (test) resolves
// to the existing collector stub and "./build.ts" to compare/capture-build.ts.
const TARGET = /\/verifier\/test\/redteam38\.test\.ts$/;
export async function resolve(specifier, context, next) {
  if (context.parentURL && TARGET.test(new URL(context.parentURL).pathname)) {
    if (specifier === "./known.ts") return { url: new URL("../verifier/test/declared/node-test-stub.mjs", import.meta.url).href, shortCircuit: true };
    if (specifier === "./build.ts") return { url: new URL("./capture-build.ts", import.meta.url).href, shortCircuit: true };
  }
  return next(specifier, context);
}
