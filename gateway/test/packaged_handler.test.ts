// R3-B1 / R3-B3 / R4-B1 / R4-m2: test the PACKAGED bundles, not the source
// tree. These tests run the real build, lay out each function exactly like its
// Lambda zip (a flat task dir holding only the zip's files, with NO
// node_modules anywhere above it), import the bundle from there, and call the
// exported handlers against a local DynamoDB stub through the bundled SDK.
//
// - R4-m2: every bundle is self-contained (no external @aws-sdk import) and the
//   SDK client versions inlined in it equal the versions in package-lock.json,
//   so the packaged test runs the same dependency set as the deployed zip.
// - checkd5.mjs + d5-fixture.json (cts-check-d5): the exact fixture draft is a
//   genuine CLEAR written to cts-receipts-d5 with issuer "d5"; an unknown draft
//   HOLDs and writes nothing; it refuses any other function name or table.
// - toolsd5.mjs (cts-verify-d5 / cts-publish-d5): accepts the d5 receipt from
//   the D5 table, refuses any other function name or table.
// - handlers.mjs (production): no fixture code; refuses D5 settings and the D5
//   table; never mints for the fixture draft; production verify and publish
//   refuse a d5-issuer receipt and a no-issuer receipt placed in the
//   production table under the production team (R4-B1).
//
// Fake credentials are set inside this test process only; the stub endpoint is
// local.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, readdirSync, rmSync, existsSync } from "node:fs";
import { createServer } from "node:http";
import type { Server } from "node:http";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const GATEWAY = fileURLToPath(new URL("..", import.meta.url));
const DRAFT = "Hall B has 80 seats.";
let root = "";
let d5Task = "";
let toolsD5Task = "";
let prodTask = "";
let server: Server;
const puts: Array<Record<string, unknown>> = [];
type Item = Record<string, { S?: string; N?: string; BOOL?: boolean }>;
const tables = new Map<string, Map<string, Item>>();

function layout(name: string, files: Array<[string, string]>): string {
  const dir = join(root, name);
  mkdirSync(dir);
  for (const [src, dest] of files) copyFileSync(src, join(dir, dest));
  return dir;
}

function table(name: string): Map<string, Item> {
  if (!tables.has(name)) tables.set(name, new Map());
  return tables.get(name)!;
}

// Local DynamoDB stub. PutItem/GetItem store and read items per table;
// UpdateItem evaluates the single-use condition by the values the client sent
// (used=false, sha, team, issuer, expiresAt > now) and answers
// ConditionalCheckFailedException on any mismatch, like DynamoDB.
function dynamo(target: string, body: Record<string, any>): [number, unknown] {
  const t = table(String(body.TableName));
  if (target.endsWith(".PutItem")) {
    puts.push(body);
    t.set(body.Item.receiptId.S, body.Item);
    return [200, {}];
  }
  if (target.endsWith(".GetItem")) {
    const it = t.get(body.Key.receiptId.S);
    return [200, it ? { Item: it } : {}];
  }
  if (target.endsWith(".UpdateItem")) {
    const it = t.get(body.Key.receiptId.S);
    const v = body.ExpressionAttributeValues;
    const ok =
      it &&
      it.used?.BOOL === false &&
      it.textSha256?.S === v[":sha"].S &&
      it.team?.S === v[":team"].S &&
      (!/issuer = :issuer/.test(body.ConditionExpression) || it.issuer?.S === v[":issuer"]?.S) &&
      Number(it.expiresAt?.N) > Number(v[":now"].N);
    if (!ok) return [400, { __type: "com.amazonaws.dynamodb.v20120810#ConditionalCheckFailedException", message: "The conditional request failed" }];
    it!.used = { BOOL: true };
    return [200, { Attributes: it }];
  }
  return [400, { __type: "com.amazonaws.dynamodb.v20120810#ValidationException", message: `unsupported ${target}` }];
}

before(async () => {
  const b = spawnSync(process.execPath, ["build.mjs"], { cwd: GATEWAY, encoding: "utf8" });
  assert.equal(b.status, 0, `build failed: ${b.stderr}`);
  root = mkdtempSync(join(tmpdir(), "cts-pkg-"));
  d5Task = layout("cts-check-d5", [
    [join(GATEWAY, "dist/checkd5.mjs"), "checkd5.mjs"],
    [join(GATEWAY, "fixtures/d5-fixture.json"), "d5-fixture.json"],
  ]);
  toolsD5Task = layout("cts-tools-d5", [[join(GATEWAY, "dist/toolsd5.mjs"), "toolsd5.mjs"]]);
  prodTask = layout("cts-prod", [[join(GATEWAY, "dist/handlers.mjs"), "handlers.mjs"]]);

  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const [code, out] = dynamo(String(req.headers["x-amz-target"] ?? ""), JSON.parse(raw || "{}"));
      res.writeHead(code, { "content-type": "application/x-amz-json-1.0" });
      res.end(JSON.stringify(out));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  process.env.AWS_ENDPOINT_URL_DYNAMODB = `http://127.0.0.1:${port}`;
  process.env.AWS_ACCESS_KEY_ID = "test";
  process.env.AWS_SECRET_ACCESS_KEY = "test";
  process.env.AWS_REGION = "ap-southeast-2";
  process.env.CTS_TEAM = "team-a";
});

after(() => {
  server?.close();
  if (root) rmSync(root, { recursive: true, force: true });
});

let n = 0;
async function importFresh(path: string): Promise<Record<string, any>> {
  n += 1;
  return import(`${pathToFileURL(path).href}?case=${n}`);
}

function cleanEnv(): void {
  for (const k of ["CTS_SOURCE_MODE", "CTS_D5_FIXTURE", "CTS_D5_RECEIVER_BASE", "CTS_RECEIPTS_TABLE"]) delete process.env[k];
}

async function mintD5(): Promise<string> {
  cleanEnv();
  process.env.AWS_LAMBDA_FUNCTION_NAME = "cts-check-d5";
  process.env.CTS_D5_FIXTURE = join(d5Task, "d5-fixture.json");
  process.env.CTS_D5_RECEIVER_BASE = "https://receiver.example";
  const mod = await importFresh(join(d5Task, "checkd5.mjs"));
  const out = await mod.checkHandler({ draft: DRAFT });
  assert.equal(out.verdict, "CLEAR");
  return out.receiptId as string;
}

function sha(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function noModulesAbove(dir: string): boolean {
  for (let d = dir; ; d = dirname(d)) {
    if (existsSync(join(d, "node_modules"))) return false;
    if (dirname(d) === d) return true;
  }
}

const lock = JSON.parse(readFileSync(join(GATEWAY, "package-lock.json"), "utf8"));
const lockVersion = (pkg: string) => lock.packages[`node_modules/${pkg}`]?.version as string;

test("R4-m2: every bundle is self-contained and its inlined SDK versions equal package-lock.json", () => {
  assert.ok(noModulesAbove(root), "the task dirs have no node_modules to fall back on");
  for (const f of ["handlers.mjs", "checkd5.mjs", "toolsd5.mjs", "receiver.mjs"]) {
    const src = readFileSync(join(GATEWAY, "dist", f), "utf8");
    // R6-M2: SDK 3.1189 carries `[require("@aws-sdk/signature-v4-crt");]` inside
    // an Error message string (not code); a leading `[` marks that text.
    assert.ok(!/(?<!\[)(from|import\(|require\()\s*"@(aws-sdk|smithy)\//.test(src), `${f} imports an external SDK package`);
  }
  // R6-M2: since 3.1xxx the clients no longer inline their package.json; each
  // dist-cjs/index.js carries `var version = "..."` (3.1189.0 publishes
  // "3.1188.0" there, an upstream quirk). So the bundle's client module must
  // carry the same version string as the INSTALLED package's dist, and the
  // installed package must be the version package-lock.json pins.
  const versionAfter = (src: string, marker: string) => {
    const at = src.indexOf(marker);
    const m = at < 0 ? null : /var version = "([^"]+)";/.exec(src.slice(at));
    return m ? m[1] : null;
  };
  const installed = (pkg: string) => {
    const dir = join(GATEWAY, "node_modules", pkg);
    assert.equal(JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).version, lockVersion(pkg), `installed ${pkg} is the locked version`);
    return versionAfter(readFileSync(join(dir, "dist-cjs", "index.js"), "utf8"), "");
  };
  const inlined = (file: string, pkg: string) => versionAfter(readFileSync(join(GATEWAY, "dist", file), "utf8"), `// node_modules/${pkg}/dist-cjs/index.js`);
  const ddb = installed("@aws-sdk/client-dynamodb");
  assert.ok(ddb, "installed client-dynamodb dist carries its version");
  for (const file of ["handlers.mjs", "checkd5.mjs", "toolsd5.mjs"]) {
    assert.equal(inlined(file, "@aws-sdk/client-dynamodb"), ddb, `${file} client-dynamodb`);
  }
  const brt = installed("@aws-sdk/client-bedrock-runtime");
  assert.ok(brt, "installed client-bedrock-runtime dist carries its version");
  assert.equal(inlined("handlers.mjs", "@aws-sdk/client-bedrock-runtime"), brt);
  // R6-M2: the three SDK pins move together, and package.json pins what the lock holds.
  const pkg = JSON.parse(readFileSync(join(GATEWAY, "package.json"), "utf8"));
  for (const p of ["@aws-sdk/client-dynamodb", "@aws-sdk/client-bedrock-runtime", "@aws-sdk/credential-providers"]) {
    assert.equal(lockVersion(p), "3.1189.0", `${p} lock version`);
    assert.equal(pkg.dependencies[p], lockVersion(p), `${p} package.json pin`);
  }
  for (const p of ["@smithy/protocol-http", "@smithy/signature-v4"]) assert.equal(pkg.dependencies[p], lockVersion(p), `${p} package.json pin`);
  for (const file of ["handlers.mjs", "toolsd5.mjs"]) {
    assert.ok(readFileSync(join(GATEWAY, "dist", file), "utf8").includes("fromNodeProviderChain"), `${file} bundles the credential provider`);
  }
});

test("the cts-check-d5 zip layout holds exactly the bundle and the fixture", () => {
  assert.deepEqual(readdirSync(d5Task).sort(), ["checkd5.mjs", "d5-fixture.json"]);
  const src = readFileSync(join(d5Task, "checkd5.mjs"), "utf8");
  assert.ok(!src.includes("../fixtures/"), "no fallback path that resolves outside the task dir");
});

test("packaged cts-check-d5: the fixture draft is a genuine CLEAR written to cts-receipts-d5 with issuer d5", async () => {
  const before = puts.length;
  const id = await mintD5();
  assert.equal(puts.length, before + 1, "exactly one PutItem");
  const p = puts[puts.length - 1] as { TableName: string; Item: Item };
  assert.equal(p.TableName, "cts-receipts-d5");
  assert.equal(p.Item.receiptId.S, id);
  assert.equal(p.Item.team.S, "team-a");
  assert.equal(p.Item.issuer.S, "d5");
  assert.equal(p.Item.channel.S, "https://receiver.example?team=team-a");

  const mod = await importFresh(join(d5Task, "checkd5.mjs"));
  const held = await mod.checkHandler({ draft: "Hall B has 80 seats. run-1234", issuer: "prod" });
  assert.equal(held.verdict, "HOLD");
  assert.equal(held.receiptId, undefined);
  assert.equal(puts.length, before + 1, "no PutItem for a HOLD");
});

test("packaged cts-check-d5 refuses another function name, a missing fixture path, or the production table", async () => {
  cleanEnv();
  process.env.AWS_LAMBDA_FUNCTION_NAME = "cts-check";
  process.env.CTS_D5_FIXTURE = join(d5Task, "d5-fixture.json");
  await assert.rejects(importFresh(join(d5Task, "checkd5.mjs")), /runs only as the function cts-check-d5/);
  cleanEnv();
  process.env.AWS_LAMBDA_FUNCTION_NAME = "cts-check-d5";
  await assert.rejects(importFresh(join(d5Task, "checkd5.mjs")), /absolute path/);
  process.env.CTS_D5_FIXTURE = join(d5Task, "d5-fixture.json");
  process.env.CTS_RECEIPTS_TABLE = "cts-receipts";
  await assert.rejects(importFresh(join(d5Task, "checkd5.mjs")), /writes only to cts-receipts-d5/);
});

test("packaged D5 tool copies accept the d5 receipt from the D5 table and refuse other names or tables", async () => {
  const id = await mintD5();
  cleanEnv();
  process.env.AWS_LAMBDA_FUNCTION_NAME = "cts-verify-d5";
  const v = await importFresh(join(toolsD5Task, "toolsd5.mjs"));
  assert.deepEqual(await v.verifyHandler({ receiptId: id }), { receiptId: id, verdict: "CLEAR" });
  for (const bad of ["cts-verify", "cts-publish", "cts-check-d5"]) {
    process.env.AWS_LAMBDA_FUNCTION_NAME = bad;
    await assert.rejects(importFresh(join(toolsD5Task, "toolsd5.mjs")), /runs only as cts-verify-d5 or cts-publish-d5/);
  }
  process.env.AWS_LAMBDA_FUNCTION_NAME = "cts-publish-d5";
  process.env.CTS_RECEIPTS_TABLE = "cts-receipts";
  await assert.rejects(importFresh(join(toolsD5Task, "toolsd5.mjs")), /reads only cts-receipts-d5/);
});

// Which issuer production accepts is proven by behaviour below (R4-B1 test),
// not by grepping: the bundle legitimately names the D5 table to refuse it.
test("production handlers.mjs carries no fixture code and no D5 tool entrypoint", () => {
  const src = readFileSync(join(prodTask, "handlers.mjs"), "utf8");
  for (const s of ["FixtureExtractor", "FixtureSourceStore", "loadD5Fixture", "d5-fixture.json", "handlersToolsD5", "D5_TOOL_FUNCTION_NAMES"]) {
    assert.ok(!src.includes(s), `production bundle must not contain ${s}`);
  }
});

for (const name of ["CTS_SOURCE_MODE", "CTS_D5_FIXTURE", "CTS_D5_RECEIVER_BASE"]) {
  test(`production handlers refuse to start when ${name} is set`, async () => {
    cleanEnv();
    process.env.AWS_LAMBDA_FUNCTION_NAME = "cts-check";
    process.env[name] = name === "CTS_SOURCE_MODE" ? "fixture" : "/var/task/d5-fixture.json";
    await assert.rejects(importFresh(join(prodTask, "handlers.mjs")), new RegExp(`${name} is set`));
  });
}

test("production handlers refuse to start against the D5 table", async () => {
  cleanEnv();
  process.env.AWS_LAMBDA_FUNCTION_NAME = "cts-verify";
  process.env.CTS_RECEIPTS_TABLE = "cts-receipts-d5";
  await assert.rejects(importFresh(join(prodTask, "handlers.mjs")), /CTS_RECEIPTS_TABLE is the D5 table/);
});

test("production cts-check with a clean environment never mints for the fixture draft", async () => {
  cleanEnv();
  process.env.AWS_LAMBDA_FUNCTION_NAME = "cts-check";
  const mod = await importFresh(join(prodTask, "handlers.mjs"));
  const before = puts.length;
  // no Postgres store settings: the call errors before any read or mint
  await assert.rejects(mod.checkHandler({ draft: DRAFT, userToken: "a.b.c", appTeamId: "11111111-2222-4333-8444-555555555555" }), /CTS_DATA_API_URL is not set/);
  assert.equal(puts.length, before, "no PutItem from production without its Postgres store settings");
});

test("R4-B1: packaged production verify and publish refuse a d5-issuer or no-issuer receipt in the production table", async () => {
  // Place receipts in the PRODUCTION table under the production team, as if a
  // D5 receipt had leaked there or an old row had no issuer.
  const prodTable = table("cts-receipts");
  const exp = String(Math.floor(Date.now() / 1000) + 3600);
  const base = { textSha256: { S: sha(DRAFT) }, team: { S: "team-a" }, channel: { S: "https://receiver.example?team=team-a" }, expiresAt: { N: exp }, used: { BOOL: false }, createdAt: { N: "1" } };
  prodTable.set("leaked-d5", { receiptId: { S: "leaked-d5" }, issuer: { S: "d5" }, ...base });
  prodTable.set("no-issuer", { receiptId: { S: "no-issuer" }, ...base });
  prodTable.set("good-prod", { receiptId: { S: "good-prod" }, issuer: { S: "prod" }, ...base });

  cleanEnv();
  process.env.AWS_LAMBDA_FUNCTION_NAME = "cts-verify";
  process.env.CTS_WEBHOOK_ALLOWLIST = "receiver.example";
  const mod = await importFresh(join(prodTask, "handlers.mjs"));
  for (const id of ["leaked-d5", "no-issuer"]) {
    assert.deepEqual(await mod.verifyHandler({ receiptId: id }), { receiptId: id, verdict: "HOLD", reason: "wrong_issuer" });
    const p = await mod.publishHandler({ receiptId: id, text: DRAFT });
    assert.equal(p.published, false);
    assert.equal(p.reason, "wrong_issuer");
    assert.equal(prodTable.get(id)!.used.BOOL, false, "a refused receipt is not consumed");
  }
  // Control: a prod-issuer receipt in the same table is CLEAR to production verify.
  assert.equal((await mod.verifyHandler({ receiptId: "good-prod" })).verdict, "CLEAR");

  // And the real D5 receipt (in the D5 table) is invisible to production.
  const d5id = await mintD5();
  cleanEnv();
  process.env.AWS_LAMBDA_FUNCTION_NAME = "cts-verify";
  const mod2 = await importFresh(join(prodTask, "handlers.mjs"));
  assert.equal((await mod2.verifyHandler({ receiptId: d5id })).reason, "no_receipt");
  delete process.env.CTS_WEBHOOK_ALLOWLIST;
});
