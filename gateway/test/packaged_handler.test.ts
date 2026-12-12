// R3-B1 / R3-B3: test the PACKAGED bundles, not the source tree. The review
// found that the source-tree tests passed while the bundled fixture-mode
// cts-check failed at Lambda init. These tests run the real build, lay out each
// function exactly like its Lambda zip (a flat task dir holding only the zip's
// files), import the bundle from there, and call the exported handler.
//
// - checkd5.mjs + d5-fixture.json (the cts-check-d5 zip): the exact fixture
//   draft returns a genuine CLEAR and its receipt is written through the real
//   DynamoDB client (to a local stub endpoint); an unknown draft HOLDs and writes
//   nothing; the bundle refuses to start under any other function name.
// - handlers.mjs (the production cts-check zip): carries no fixture code,
//   refuses to start when any D5 setting is in its environment, and with a clean
//   environment never mints (the Postgres seam throws until built).
//
// The AWS SDK is external in the bundle (the nodejs22.x runtime provides it), so
// a node_modules link is placed NEXT TO the task dir, standing in for the
// runtime's SDK; the task dir itself holds only the zip's files. Fake
// credentials are set inside this test process only; the stub endpoint is local.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, copyFileSync, symlinkSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const GATEWAY = fileURLToPath(new URL("..", import.meta.url));
let root = "";
let d5Task = "";
let prodTask = "";
let server: Server;
const puts: Array<Record<string, unknown>> = [];

function layout(name: string, files: Array<[string, string]>): string {
  const dir = join(root, name);
  mkdirSync(dir);
  for (const [src, dest] of files) copyFileSync(src, join(dir, dest));
  return dir;
}

before(async () => {
  const b = spawnSync(process.execPath, ["build.mjs"], { cwd: GATEWAY, encoding: "utf8" });
  assert.equal(b.status, 0, `build failed: ${b.stderr}`);
  root = mkdtempSync(join(tmpdir(), "cts-pkg-"));
  symlinkSync(join(GATEWAY, "node_modules"), join(root, "node_modules"), "dir");
  d5Task = layout("cts-check-d5", [
    [join(GATEWAY, "dist/checkd5.mjs"), "checkd5.mjs"],
    [join(GATEWAY, "fixtures/d5-fixture.json"), "d5-fixture.json"],
  ]);
  prodTask = layout("cts-check", [[join(GATEWAY, "dist/handlers.mjs"), "handlers.mjs"]]);

  // Local DynamoDB stub: records every PutItem and answers {} (success).
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const target = String(req.headers["x-amz-target"] ?? "");
      if (target.endsWith(".PutItem")) puts.push(JSON.parse(body));
      res.writeHead(200, { "content-type": "application/x-amz-json-1.0" });
      res.end("{}");
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  process.env.AWS_ENDPOINT_URL_DYNAMODB = `http://127.0.0.1:${port}`;
  process.env.AWS_ACCESS_KEY_ID = "test";
  process.env.AWS_SECRET_ACCESS_KEY = "test";
  process.env.AWS_REGION = "ap-southeast-2";
  process.env.CTS_RECEIPTS_TABLE = "cts-receipts";
  process.env.CTS_TEAM = "team-a";
});

after(() => {
  server?.close();
  if (root) rmSync(root, { recursive: true, force: true });
});

let n = 0;
async function importFresh(path: string): Promise<Record<string, unknown>> {
  n += 1;
  return import(`${pathToFileURL(path).href}?case=${n}`);
}

function clearD5Env(): void {
  delete process.env.CTS_SOURCE_MODE;
  delete process.env.CTS_D5_FIXTURE;
  delete process.env.CTS_D5_RECEIVER_BASE;
}

test("the cts-check-d5 zip layout holds exactly the bundle and the fixture", () => {
  assert.deepEqual(readdirSync(d5Task).sort(), ["checkd5.mjs", "d5-fixture.json"]);
  const src = readFileSync(join(d5Task, "checkd5.mjs"), "utf8");
  assert.ok(!src.includes("../fixtures/"), "no fallback path that resolves outside the task dir");
});

test("packaged cts-check-d5: the exact fixture draft is a genuine CLEAR and its receipt is written", async () => {
  clearD5Env();
  process.env.AWS_LAMBDA_FUNCTION_NAME = "cts-check-d5";
  process.env.CTS_D5_FIXTURE = join(d5Task, "d5-fixture.json");
  process.env.CTS_D5_RECEIVER_BASE = "https://receiver.example";
  const mod = await importFresh(join(d5Task, "checkd5.mjs"));
  const handler = mod.checkHandler as (e: unknown) => Promise<{ verdict: string; receiptId?: string }>;
  const before = puts.length;
  const out = await handler({ draft: "Hall B has 80 seats." });
  assert.equal(out.verdict, "CLEAR");
  assert.ok(out.receiptId && out.receiptId.length > 0);
  assert.equal(puts.length, before + 1, "exactly one PutItem");
  const item = puts[puts.length - 1].Item as Record<string, { S?: string }>;
  assert.equal(item.receiptId.S, out.receiptId);
  assert.equal(item.team.S, "team-a");
  assert.equal(item.channel.S, "https://receiver.example?team=team-a");

  // An unknown draft (a changed draft) HOLDs and writes nothing.
  const held = await handler({ draft: "Hall B has 80 seats. run-1234" });
  assert.equal(held.verdict, "HOLD");
  assert.equal(held.receiptId, undefined);
  assert.equal(puts.length, before + 1, "no PutItem for a HOLD");
});

test("packaged cts-check-d5 refuses to start under any other function name", async () => {
  clearD5Env();
  process.env.AWS_LAMBDA_FUNCTION_NAME = "cts-check";
  process.env.CTS_D5_FIXTURE = join(d5Task, "d5-fixture.json");
  await assert.rejects(importFresh(join(d5Task, "checkd5.mjs")), /runs only as the function cts-check-d5/);
});

test("packaged cts-check-d5 refuses to start without an absolute fixture path", async () => {
  clearD5Env();
  process.env.AWS_LAMBDA_FUNCTION_NAME = "cts-check-d5";
  await assert.rejects(importFresh(join(d5Task, "checkd5.mjs")), /absolute path/);
});

test("production handlers.mjs carries no fixture code", () => {
  const src = readFileSync(join(prodTask, "handlers.mjs"), "utf8");
  for (const s of ["FixtureExtractor", "FixtureSourceStore", "loadD5Fixture", "d5-fixture.json"]) {
    assert.ok(!src.includes(s), `production bundle must not contain ${s}`);
  }
});

for (const name of ["CTS_SOURCE_MODE", "CTS_D5_FIXTURE", "CTS_D5_RECEIVER_BASE"]) {
  test(`production cts-check refuses to start when ${name} is set`, async () => {
    clearD5Env();
    process.env.AWS_LAMBDA_FUNCTION_NAME = "cts-check";
    process.env[name] = name === "CTS_SOURCE_MODE" ? "fixture" : "/var/task/d5-fixture.json";
    await assert.rejects(importFresh(join(prodTask, "handlers.mjs")), new RegExp(`${name} is set`));
  });
}

test("production cts-check with a clean environment never mints for the fixture draft", async () => {
  clearD5Env();
  process.env.AWS_LAMBDA_FUNCTION_NAME = "cts-check";
  const mod = await importFresh(join(prodTask, "handlers.mjs"));
  const handler = mod.checkHandler as (e: unknown) => Promise<unknown>;
  const before = puts.length;
  await assert.rejects(handler({ draft: "Hall B has 80 seats." }), /PostgresSourceStore not implemented/);
  assert.equal(puts.length, before, "no PutItem from production while the Postgres seam is unbuilt");
});
