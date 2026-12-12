// R3-M3: the D5 evidence helper (scripts/d5.mjs) that the runbook's STOP checks
// call. It takes the receipt id and Lambda request id as correlation ids and
// never changes the draft. These run it as the owner would, on captured files.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../scripts/d5.mjs", import.meta.url));
const REQ = "0f3c2a1b-1111-4222-8333-444455556666";

function run(...args: string[]) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  return { code: r.status, out: r.stdout.trim() };
}

function withDir(fn: (dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), "cts-d5-"));
  try {
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("mint: CLEAR + RequestId writes both correlation ids", () => {
  withDir((dir) => {
    const base = join(dir, "mint-1");
    writeFileSync(`${base}.json`, JSON.stringify({ verdict: "CLEAR", receiptId: "rcpt_abc12345" }));
    writeFileSync(`${base}.log`, `START RequestId: ${REQ} Version: $LATEST\n`);
    const r = run("mint", base);
    assert.equal(r.code, 0, r.out);
    assert.equal(readFileSync(`${base}.receipt`, "utf8").trim(), "rcpt_abc12345");
    assert.equal(readFileSync(`${base}.requestid`, "utf8").trim(), REQ);
  });
});

test("mint: a HOLD is a STOP", () => {
  withDir((dir) => {
    const base = join(dir, "mint-1");
    writeFileSync(`${base}.json`, JSON.stringify({ verdict: "HOLD", reason: "unknown" }));
    writeFileSync(`${base}.log`, `START RequestId: ${REQ}\n`);
    const r = run("mint", base);
    assert.equal(r.code, 1);
    assert.match(r.out, /^STOP/);
  });
});

test("nomint: a function error with no receipt passes; a receipt is a STOP", () => {
  withDir((dir) => {
    const base = join(dir, "prod");
    writeFileSync(`${base}.json`, JSON.stringify({ errorType: "Error", errorMessage: "PostgresSourceStore not implemented" }));
    assert.equal(run("nomint", base).code, 0);
    writeFileSync(`${base}.json`, JSON.stringify({ verdict: "CLEAR", receiptId: "rcpt_x1234567" }));
    assert.equal(run("nomint", base).code, 1);
  });
});

test("body: publish carries the exact fixture draft, never a changed draft", () => {
  withDir((dir) => {
    const base = join(dir, "mint-1");
    writeFileSync(`${base}.receipt`, "rcpt_abc12345\n");
    const exact = JSON.parse(run("body", "publish", base, "exact").out);
    assert.equal(exact.params.name, "ctsPublish___publish_post");
    assert.deepEqual(exact.params.arguments, { receiptId: "rcpt_abc12345", text: "Hall B has 80 seats." });
    const verify = JSON.parse(run("body", "verify", base).out);
    assert.deepEqual(verify.params.arguments, { receiptId: "rcpt_abc12345" });
  });
});

test("expect: SSE tool result, structured CLEAR, and a deny are classified", () => {
  withDir((dir) => {
    const base = join(dir, "c2");
    const text = JSON.stringify({ receiptId: "rcpt_abc12345", verdict: "CLEAR" });
    writeFileSync(`${base}.json`, `event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text }] } })}\n\n`);
    assert.equal(run("expect", base, "clear").code, 0);
    assert.equal(run("expect", base, "denied").code, 1, "a CLEAR is not a deny");

    writeFileSync(`${base}.json`, JSON.stringify({ jsonrpc: "2.0", id: 1, result: { structuredContent: { published: false, delivered: false, reason: "already_used" } } }));
    assert.equal(run("expect", base, "refused:already_used").code, 0);
    assert.equal(run("expect", base, "published").code, 1);

    writeFileSync(`${base}.json`, JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32002, message: "Tool Execution Denied" } }));
    assert.equal(run("expect", base, "denied").code, 0);
    assert.equal(run("expect", base, "published").code, 1);
  });
});

test("count: exact log-line count by substring, with request ids", () => {
  withDir((dir) => {
    const f = join(dir, "c2-receiver.json");
    const line = `2026-12-19T10:00:00.000Z\t${REQ}\tINFO\t{"event":"delivery","receiptId":"rcpt_abc12345","channel":"x.lambda-url.ap-southeast-2.on.aws/?team=team-a"}`;
    writeFileSync(f, JSON.stringify({ events: [{ message: line }, { message: "START RequestId: x" }] }));
    const r = run("count", f, '"event":"delivery"', "1");
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, new RegExp(REQ));
    assert.equal(run("count", f, "?team=team-a", "1").code, 0);
    assert.equal(run("count", f, "attacker.example", "0").code, 0);
    assert.equal(run("count", f, '"event":"delivery"', "2").code, 1);
  });
});
