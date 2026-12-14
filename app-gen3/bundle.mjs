// Bundles the two halves of the Gen 3 app with esbuild, the same tool the app/
// gateway/ and verifier/ packages use:
//   web/main.ts      -> public/app.js     (browser, sign-in + Data API client)
//   server/server.ts -> dist/server.mjs   (node, /api routes, Nova + verifier)
// The server bundle is self-contained (verifier, gateway Nova extractor, the
// Gen 3 client SDK and the Bedrock SDK are inlined), so the Amplify Node.js
// adapter packages one file and the deploy needs none of the sibling folders.
import { build } from "esbuild";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";

mkdirSync("stage/public", { recursive: true });
writeFileSync("stage/package.json", JSON.stringify({ name: "cleartosay-gen3-stage", private: true, type: "module" }) + "\n");
copyFileSync("web/index.html", "stage/public/index.html");

await build({
  entryPoints: ["web/main.ts"],
  outfile: "stage/public/app.js",
  bundle: true,
  platform: "browser",
  format: "iife",
  target: "es2022",
  minify: true,
  logLevel: "info",
});

await build({
  entryPoints: ["server/server.ts"],
  outfile: "stage/dist/server.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  logLevel: "info",
  // Some bundled CommonJS dependencies call require(); give the ESM bundle one.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
