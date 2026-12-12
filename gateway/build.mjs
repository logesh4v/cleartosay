// Deterministic Lambda bundler (M4, R4-m2). Bundles the TypeScript handlers to
// ESM JavaScript for the nodejs22.x runtime: dist/handlers.mjs (production
// cts-check, cts-verify, cts-publish), dist/receiver.mjs, and the two
// disposable D5 bundles dist/checkd5.mjs and dist/toolsd5.mjs. The verifier
// source under ../verifier/src is bundled in. Run after `npm ci`, then zip (see
// DEPLOY-PLAN.md D0). Node 22, esbuild pinned in package.json.
//
// R4-m2: nothing is external. The exact @aws-sdk clients and credential
// providers pinned in package-lock.json (client-dynamodb, client-bedrock-runtime,
// credential-providers, all 3.1189.0 since R6-M2) are bundled into each file, so a function
// never resolves the SDK the Lambda runtime happens to ship, and the packaged
// test (test/packaged_handler.test.ts, which imports each bundle from a task
// dir with no node_modules) runs the same dependency set as the deployed zip.

import { build } from "esbuild";

const shared = {
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  minify: false,
  sourcemap: false,
  logLevel: "info",
  // The SDK's CommonJS dependencies call require(); give the ESM bundle one.
  banner: { js: 'import { createRequire as __ctsCreateRequire } from "node:module"; const require = __ctsCreateRequire(import.meta.url);' },
};

const out = { outdir: "dist", outExtension: { ".js": ".mjs" } };
await build({ ...shared, ...out, entryPoints: { handlers: "src/handlers.ts" } });
await build({ ...shared, ...out, entryPoints: { receiver: "src/receiver.ts" } });
// R3-B3 / R4-B1: the D5 harness is two separate bundles for the disposable
// cts-check-d5 and cts-verify-d5 / cts-publish-d5 functions; handlers.mjs
// (production) never contains fixture code or the D5 issuer.
await build({ ...shared, ...out, entryPoints: { checkd5: "src/handlersD5.ts" } });
await build({ ...shared, ...out, entryPoints: { toolsd5: "src/handlersToolsD5.ts" } });

console.log("built dist/handlers.mjs, dist/receiver.mjs, dist/checkd5.mjs and dist/toolsd5.mjs");
