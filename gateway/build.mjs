// Deterministic Lambda bundler (M4). Bundles the TypeScript handlers to ESM
// JavaScript for the nodejs22.x runtime: one dist/handlers.mjs carrying the
// three gateway/check handlers, and one dist/receiver.mjs. The verifier source
// under ../verifier/src is bundled in. Run after `npm ci`, then zip (see
// DEPLOY-PLAN.md D0). Node 22, esbuild pinned in package.json.

import { build } from "esbuild";

const shared = {
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  minify: false,
  sourcemap: false,
  logLevel: "info",
  // AWS SDK v3 ships in the nodejs22.x runtime; keep it out of the bundle.
  external: ["@aws-sdk/*"],
};

await build({ ...shared, entryPoints: { handlers: "src/handlers.ts" }, outdir: "dist", outExtension: { ".js": ".mjs" } });
await build({ ...shared, entryPoints: { receiver: "src/receiver.ts" }, outdir: "dist", outExtension: { ".js": ".mjs" } });
// R3-B3: the D5 harness is its own bundle for the disposable cts-check-d5
// function; handlers.mjs (production) never contains fixture code.
await build({ ...shared, entryPoints: { checkd5: "src/handlersD5.ts" }, outdir: "dist", outExtension: { ".js": ".mjs" } });

console.log("built dist/handlers.mjs, dist/receiver.mjs and dist/checkd5.mjs");
