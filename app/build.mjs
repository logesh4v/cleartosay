// Build = bundle both entries with esbuild (same approach as gateway/build.mjs:
// esbuild strips types and resolves the whole import graph; node --test is the
// correctness gate). A bundle fails on any unresolved import or syntax error,
// so this proves the app graph compiles without a deploy.
//
//  - web/main.ts  -> web/dist/app.js  (browser): the two screens.
//  - src/server.ts -> build/server.mjs (node): the live-Nova wiring.
//
// @aws-sdk/* is external: the gateway NovaExtractor imports it dynamically only
// inside the live Bedrock call, which no local path runs. The Amplify backend
// (amplify/) is NOT bundled here; deploying it uses the Amplify Gen 2 toolchain
// (see APP-BUILD-1.md "Deploy steps for later").

import { build } from "esbuild";

const external = ["@aws-sdk/*"];

await build({
  entryPoints: ["web/main.ts"],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2022",
  outfile: "web/dist/app.js",
  external,
  // Verification is server-side in the deployed app; the local browser demo
  // runs the real verifier offline, so node:crypto is aliased to a browser
  // shim (randomBytes + synchronous sha256). The node bundle keeps real crypto.
  alias: { "node:crypto": "./web/shims/node-crypto.ts" },
  logLevel: "info",
});

await build({
  entryPoints: ["src/server.ts"],
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  outfile: "build/server.mjs",
  external,
  logLevel: "info",
});

console.log("build ok: web/dist/app.js, build/server.mjs");
