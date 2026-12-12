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

// ---- R4-B1 / R4-M1: retarget, read-back and Gate 0 ----

const HOST = "abc123def.lambda-url.ap-southeast-2.on.aws";
const ARN = (n: string) => `arn:aws:lambda:ap-southeast-2:633898796092:function:${n}`;
const PROD_ENV = { CTS_RECEIPTS_TABLE: "cts-receipts", CTS_REGION: "ap-southeast-2", CTS_TEAM: "team-a" };

function project(verifyFn = "cts-verify", publishFn = "cts-publish") {
  return {
    name: "ctsgateway",
    version: 2,
    managedBy: "CDK",
    agentCoreGateways: [
      {
        name: "cts-gateway",
        targets: [
          { name: "ctsVerify", targetType: "lambdaFunctionArn", lambdaFunctionArn: { lambdaArn: ARN(verifyFn), toolSchemaFile: "../gateway/tool-schema-verify.json" } },
          { name: "ctsPublish", targetType: "lambdaFunctionArn", lambdaFunctionArn: { lambdaArn: ARN(publishFn), toolSchemaFile: "../gateway/tool-schema-publish.json" } },
        ],
      },
    ],
  };
}

function writeProdReadback(dir: string, over: { verify?: object; publish?: object; verifyArn?: string; publishArn?: string; status?: string } = {}) {
  writeFileSync(join(dir, "receiver-url.txt"), `https://${HOST}/\n`);
  writeFileSync(join(dir, "verify-env.json"), JSON.stringify(over.verify ?? PROD_ENV));
  writeFileSync(join(dir, "publish-env.json"), JSON.stringify(over.publish ?? { ...PROD_ENV, CTS_WEBHOOK_ALLOWLIST: HOST }));
  writeFileSync(join(dir, "target-aaa.json"), JSON.stringify({ name: "ctsVerify", status: over.status ?? "READY", lambdaArn: over.verifyArn ?? ARN("cts-verify") }));
  writeFileSync(join(dir, "target-bbb.json"), JSON.stringify({ name: "ctsPublish", status: "READY", lambdaArn: over.publishArn ?? ARN("cts-publish") }));
}

test("retarget: points both targets at the D5 copies and back, idempotently, and refuses an unexpected project", () => {
  withDir((dir) => {
    const f = join(dir, "agentcore.json");
    writeFileSync(f, JSON.stringify(project()));
    assert.equal(run("retarget", f, "d5").code, 0);
    let j = JSON.parse(readFileSync(f, "utf8"));
    assert.deepEqual(j.agentCoreGateways[0].targets.map((t: any) => t.lambdaFunctionArn.lambdaArn), [ARN("cts-verify-d5"), ARN("cts-publish-d5")]);
    assert.equal(run("retarget", f, "prod").code, 0);
    assert.equal(run("retarget", f, "prod").code, 0, "idempotent");
    j = JSON.parse(readFileSync(f, "utf8"));
    assert.deepEqual(j, project(), "prod restore gives back exactly the declared project");
    assert.equal(run("retarget", f, "staging").code, 1);
    const extra = project();
    (extra.agentCoreGateways[0].targets as any[]).push({ name: "other", targetType: "lambdaFunctionArn", lambdaFunctionArn: { lambdaArn: ARN("x") } });
    writeFileSync(f, JSON.stringify(extra));
    assert.equal(run("retarget", f, "prod").code, 1, "a third target is a STOP");
    writeFileSync(f, JSON.stringify({ name: "ctsgateway", version: 2, managedBy: "CDK" }));
    assert.equal(run("retarget", f, "prod").code, 1, "no gateway declared is a STOP");
  });
});

test("readback: PASS only for exact production env on both tools and targets on production", () => {
  withDir((dir) => {
    writeProdReadback(dir);
    const ok = run("readback", dir);
    assert.equal(ok.code, 0, ok.out);
    assert.equal(run("readback", dir, "d5").code, 1, "targets on prod are not the d5 mode");
  });
  const bad: Array<Parameters<typeof writeProdReadback>[1]> = [
    { verify: { ...PROD_ENV, CTS_TEAM: "team-b" } }, // left on team-b after a case-10 STOP
    { publish: { ...PROD_ENV, CTS_TEAM: "team-b", CTS_WEBHOOK_ALLOWLIST: HOST } },
    { publish: { ...PROD_ENV } }, // allow-list lost
    { verify: { ...PROD_ENV, CTS_RECEIPTS_TABLE: "cts-receipts-d5" } },
    { verify: { ...PROD_ENV, CTS_ACCEPT_ISSUER: "d5" } }, // any extra setting is a STOP
    { verifyArn: ARN("cts-verify-d5") }, // gateway still on a D5 copy
    { status: "UPDATING" },
  ];
  for (const over of bad) {
    withDir((dir) => {
      writeProdReadback(dir, over);
      const r = run("readback", dir);
      assert.equal(r.code, 1, `expected STOP for ${JSON.stringify(over)}: ${r.out}`);
    });
  }
  withDir((dir) => {
    writeProdReadback(dir);
    writeFileSync(join(dir, "verify-env.json"), "An error occurred (AccessDeniedException)");
    assert.equal(run("readback", dir).code, 1, "an unreadable env is a STOP");
  });
});

const GONE_FILES: Array<[string, string]> = [
  ["gone-fn-cts-check-d5.out", "An error occurred (ResourceNotFoundException) when calling the GetFunction operation"],
  ["gone-fn-cts-verify-d5.out", "An error occurred (ResourceNotFoundException) when calling the GetFunction operation"],
  ["gone-fn-cts-publish-d5.out", "An error occurred (ResourceNotFoundException) when calling the GetFunction operation"],
  ["gone-table-cts-receipts-d5.out", "An error occurred (ResourceNotFoundException) when calling the DescribeTable operation"],
  ["gone-role-cts-check-d5-role.out", "An error occurred (NoSuchEntity) when calling the GetRole operation"],
  ["gone-role-cts-tools-d5-role.out", "An error occurred (NoSuchEntity) when calling the GetRole operation"],
  ["gone-role-cts-d5-tester.out", "An error occurred (NoSuchEntity) when calling the GetRole operation"],
  ["gone-policy-cts-gateway-d5-invoke.out", "An error occurred (NoSuchEntity) when calling the GetRolePolicy operation"],
];

function writeGate0(dir: string) {
  writeProdReadback(dir);
  for (const [f, t] of GONE_FILES) writeFileSync(join(dir, f), t);
  writeFileSync(join(dir, "check-env.json"), JSON.stringify(PROD_ENV));
}

test("gate0: PASS only when every D5 artefact is gone, cts-check is clean and the read-back passes", () => {
  withDir((dir) => {
    writeGate0(dir);
    const ok = run("gate0", dir);
    assert.equal(ok.code, 0, ok.out);
  });
  for (const [f] of GONE_FILES) {
    withDir((dir) => {
      writeGate0(dir);
      writeFileSync(join(dir, f), '{"Table":{"TableName":"cts-receipts-d5","TableStatus":"ACTIVE"}}');
      assert.equal(run("gate0", dir).code, 1, `${f} still present must STOP`);
      writeFileSync(join(dir, f), "An error occurred (AccessDeniedException)");
      assert.equal(run("gate0", dir).code, 1, `${f} unreadable must STOP, not pass`);
    });
  }
  withDir((dir) => {
    writeGate0(dir);
    writeFileSync(join(dir, "check-env.json"), JSON.stringify({ ...PROD_ENV, CTS_D5_FIXTURE: "/var/task/d5-fixture.json" }));
    assert.equal(run("gate0", dir).code, 1, "a D5 setting on production cts-check must STOP");
  });
  withDir((dir) => {
    writeGate0(dir);
    writeFileSync(join(dir, "target-aaa.json"), JSON.stringify({ name: "ctsVerify", status: "READY", lambdaArn: ARN("cts-verify-d5") }));
    assert.equal(run("gate0", dir).code, 1, "a gateway target left on a D5 copy must STOP");
  });
});

test("lambda: a direct production-tool payload is checked for the exact refusal", () => {
  withDir((dir) => {
    const base = join(dir, "c12-verify");
    writeFileSync(`${base}.json`, JSON.stringify({ receiptId: "r", verdict: "HOLD", reason: "no_receipt" }));
    assert.equal(run("lambda", base, "hold:no_receipt").code, 0);
    assert.equal(run("lambda", base, "hold:wrong_issuer").code, 1);
    writeFileSync(`${base}.json`, JSON.stringify({ receiptId: "r", verdict: "CLEAR" }));
    assert.equal(run("lambda", base, "hold:no_receipt").code, 1, "a CLEAR from production for a D5 receipt is a STOP");
    writeFileSync(`${base}.json`, JSON.stringify({ receiptId: "r", published: false, delivered: false, reason: "no_receipt" }));
    assert.equal(run("lambda", base, "refused:no_receipt").code, 0);
  });
});
