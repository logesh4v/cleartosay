// R3-M3: the D5 evidence helper (scripts/d5.mjs) that the runbook's STOP checks
// call. It takes the receipt id and Lambda request id as correlation ids and
// never changes the draft. These run it as the owner would, on captured files.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync, statSync, readdirSync, existsSync, mkdirSync, chmodSync } from "node:fs";
// @ts-ignore - plain .mjs helper without type declarations
import { validateD5Config, d5ConfigText } from "../scripts/d5.mjs";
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
  ["gone-loggroup-cts-check-d5.out", "An error occurred (ResourceNotFoundException) when calling the DescribeLogStreams operation: The specified log group does not exist."],
  ["gone-loggroup-cts-verify-d5.out", "An error occurred (ResourceNotFoundException) when calling the DescribeLogStreams operation: The specified log group does not exist."],
  ["gone-loggroup-cts-publish-d5.out", "An error occurred (ResourceNotFoundException) when calling the DescribeLogStreams operation: The specified log group does not exist."],
  ["gone-table-cts-receipts-d5.out", "An error occurred (ResourceNotFoundException) when calling the DescribeTable operation"],
  ["gone-role-cts-check-d5-role.out", "An error occurred (NoSuchEntity) when calling the GetRole operation"],
  ["gone-role-cts-verify-d5-role.out", "An error occurred (NoSuchEntity) when calling the GetRole operation"],
  ["gone-role-cts-publish-d5-role.out", "An error occurred (NoSuchEntity) when calling the GetRole operation"],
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

// ---- R5-m1: the live D5 copies' environments are read back exactly ----

const D5_ENV = { CTS_RECEIPTS_TABLE: "cts-receipts-d5", CTS_REGION: "ap-southeast-2", CTS_TEAM: "team-a" };

function writeD5Readback(dir: string, over: { verifyD5?: object | string; publishD5?: object | string } = {}) {
  writeProdReadback(dir, { verifyArn: ARN("cts-verify-d5"), publishArn: ARN("cts-publish-d5") });
  const put = (f: string, v: object | string | undefined, d: object) => writeFileSync(join(dir, f), typeof v === "string" ? v : JSON.stringify(v ?? d));
  put("verify-d5-env.json", over.verifyD5, D5_ENV);
  put("publish-d5-env.json", over.publishD5, { ...D5_ENV, CTS_WEBHOOK_ALLOWLIST: HOST });
}

const BAD_D5_COPIES: Array<Parameters<typeof writeD5Readback>[1]> = [
  { verifyD5: { ...D5_ENV, CTS_TEAM: "team-b" } }, // case-10 STOP left on team-b
  { publishD5: { ...D5_ENV, CTS_TEAM: "team-b", CTS_WEBHOOK_ALLOWLIST: HOST } },
  { publishD5: { ...D5_ENV } }, // allow-list missing
  { publishD5: { ...D5_ENV, CTS_WEBHOOK_ALLOWLIST: "attacker.example" } },
  { verifyD5: { ...D5_ENV, CTS_RECEIPTS_TABLE: "cts-receipts" } }, // production table
  { verifyD5: { ...D5_ENV, CTS_REGION: "us-east-1" } },
  { verifyD5: "An error occurred (ResourceNotFoundException)" }, // unreadable
];

test("R5-m1 readback d5: PASS only when both live D5 copies are exact (D5 table, Sydney, team-a, allow-list)", () => {
  withDir((dir) => {
    writeD5Readback(dir);
    const ok = run("readback", dir, "d5");
    assert.equal(ok.code, 0, ok.out);
  });
  withDir((dir) => {
    writeProdReadback(dir, { verifyArn: ARN("cts-verify-d5"), publishArn: ARN("cts-publish-d5") });
    assert.equal(run("readback", dir, "d5").code, 1, "D5 copies not read back at all must STOP");
  });
  for (const over of BAD_D5_COPIES) {
    withDir((dir) => {
      writeD5Readback(dir, over);
      const r = run("readback", dir, "d5");
      assert.equal(r.code, 1, `expected STOP for ${JSON.stringify(over)}: ${r.out}`);
    });
  }
});

test("R5-m1 restored (D5.14): production restored AND both D5 copies back on team-a with the allow-list", () => {
  const write = (dir: string, over: Parameters<typeof writeD5Readback>[1] = {}, prodOver: Parameters<typeof writeProdReadback>[1] = {}) => {
    writeD5Readback(dir, over);
    writeProdReadback(dir, prodOver);
  };
  withDir((dir) => {
    write(dir);
    const ok = run("restored", dir);
    assert.equal(ok.code, 0, ok.out);
  });
  for (const over of BAD_D5_COPIES) {
    withDir((dir) => {
      write(dir, over);
      assert.equal(run("restored", dir).code, 1, `expected STOP for ${JSON.stringify(over)}`);
    });
  }
  withDir((dir) => {
    write(dir, {}, { verifyArn: ARN("cts-verify-d5") });
    assert.equal(run("restored", dir).code, 1, "a target still on a D5 copy must STOP");
  });
});

// ---- R5-M1: the D5 CLI config is generated, minimal, 0600 and never evidence ----

const FORBIDDEN_LINES = [
  "aws_access_key_id = AKIAEXAMPLE",
  "aws_secret_access_key = secretexample",
  "aws_session_token = tokenexample",
  "credential_process = /usr/local/bin/get-creds",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_session = my-sso",
  "endpoint_url = https://proxy.example",
  "services = custom",
  "credential_source = Environment",
];

test("R5-M1 generated config: exactly the two D5 role profiles; every forbidden key or section is rejected", () => {
  const text: string = d5ConfigText();
  assert.deepEqual(validateD5Config(text), []);
  assert.deepEqual(
    [...text.matchAll(/^\[(.*)\]$/gm)].map((m) => m[1]),
    ["profile cts-d5-tester", "profile cts-agent-invoker"],
  );
  for (const line of FORBIDDEN_LINES) {
    const key = line.split(" ")[0];
    assert.ok(!text.includes(key), `generated config has no ${key}`);
    const bad = text.replace("region = ap-southeast-2\n", `region = ap-southeast-2\n${line}\n`);
    assert.ok(validateD5Config(bad).some((p: string) => p.includes(key)), `${key} must be rejected`);
  }
  for (const section of ["[default]", "[profile work]", "[sso-session my-sso]", "[services custom]"]) {
    assert.ok(validateD5Config(`${section}\nregion = ap-southeast-2\n\n${text}`).length > 0, `${section} must be rejected`);
  }
  assert.ok(validateD5Config(text.replace("source_profile = default", "source_profile = work")).length > 0, "wrong source profile");
  assert.ok(validateD5Config(text.replace("role/cts-d5-tester", "role/admin")).length > 0, "wrong role ARN");
  assert.ok(validateD5Config(text.replace(/\[profile cts-agent-invoker\][\s\S]*$/, "")).length > 0, "missing profile");
});

test("R5-M1 awsconfig: writes a mode-0600 file outside the evidence folder; evidence gets only names and role ARNs", () => {
  withDir((root) => {
    const E = join(root, "d5-evidence");
    mkdirSync(E);
    const C = join(root, "cts-d5-tmp", "aws-config");
    const r = run("awsconfig", C, E);
    assert.equal(r.code, 0, r.out);
    assert.equal(statSync(C).mode & 0o777, 0o600);
    assert.equal(statSync(join(root, "cts-d5-tmp")).mode & 0o777, 0o700);
    assert.equal(readFileSync(C, "utf8"), d5ConfigText());
    assert.equal(run("checkconfig", C).code, 0);
    assert.deepEqual(readdirSync(E), ["d5-profiles.txt"]);
    assert.equal(
      readFileSync(join(E, "d5-profiles.txt"), "utf8"),
      "cts-d5-tester arn:aws:iam::633898796092:role/cts-d5-tester\ncts-agent-invoker arn:aws:iam::633898796092:role/cts-agent-invoker\n",
    );
    assert.equal(run("awsconfig", C, E).code, 1, "an existing config from an earlier run is a STOP");
    chmodSync(C, 0o644);
    assert.equal(run("checkconfig", C).code, 1, "a world-readable config is a STOP");
    writeFileSync(C, d5ConfigText() + "credential_process = /bin/echo\n", { mode: 0o600 });
    chmodSync(C, 0o600);
    assert.equal(run("checkconfig", C).code, 1, "an edited config with a forbidden key is a STOP");
  });
  withDir((root) => {
    const E = join(root, "d5-evidence");
    mkdirSync(E);
    const r = run("awsconfig", join(E, "aws-config"), E);
    assert.equal(r.code, 1, "a config path inside the evidence folder is refused");
    assert.ok(!existsSync(join(E, "aws-config")));
  });
});

test("R5-M1 cleanup: STOP while the config exists or any evidence file is or holds an AWS config", () => {
  withDir((root) => {
    const E = join(root, "d5-evidence");
    mkdirSync(E);
    const C = join(root, "cts-d5-tmp", "aws-config");
    assert.equal(run("awsconfig", C, E).code, 0);
    writeFileSync(join(E, "identities.txt"), "arn:aws:sts::633898796092:assumed-role/cts-d5-tester/x\n");
    writeFileSync(join(E, "home-config.sha256"), "abc  /Users/logesh/.aws/config\n");
    assert.equal(run("cleanup", C, E).code, 1, "config still present must STOP");
    rmSync(C);
    const ok = run("cleanup", C, E);
    assert.equal(ok.code, 0, ok.out);
    writeFileSync(join(E, "aws-config"), "region = x\n");
    assert.equal(run("cleanup", C, E).code, 1, "an aws-config file in evidence must STOP");
    rmSync(join(E, "aws-config"));
    mkdirSync(join(E, "sub"));
    writeFileSync(join(E, "sub", "notes.txt"), "[profile work]\ncredential_process = /bin/x\n");
    assert.equal(run("cleanup", C, E).code, 1, "config content anywhere in evidence must STOP");
  });
});

// ---- R6-M1: the durable run-state marker (active -> restored -> removed) ----

function writeRestored(dir: string) {
  writeD5Readback(dir);
  writeProdReadback(dir);
}

function runPaths(root: string) {
  const tmp = join(root, "cts-d5-tmp");
  return { M: join(tmp, "run-state"), C: join(tmp, "aws-config"), E: join(root, "d5-evidence"), R: join(root, "readback") };
}

test("R6-M1 STOP in D5.0: the active marker is written before retarget, so D5.0 and D5.15 both refuse", () => {
  withDir((root) => {
    const { M, C } = runPaths(root);
    const b = run("begin", M, C);
    assert.equal(b.code, 0, b.out);
    assert.equal(readFileSync(M, "utf8"), "active\n");
    assert.equal(statSync(M).mode & 0o777, 0o600);
    assert.equal(statSync(join(root, "cts-d5-tmp")).mode & 0o777, 0o700);
    // retarget/deploy fails here: nothing else ran.
    assert.equal(run("begin", M, C).code, 1, "D5.0 again must STOP");
    assert.equal(run("finish", M, C).code, 1, "D5.15 without D5.14 must STOP");
    assert.equal(readFileSync(M, "utf8"), "active\n", "the marker survives");
  });
});

test("R6-M1 STOP in D5.1: still no config, but the active marker blocks D5.0 until D5.14 passes", () => {
  withDir((root) => {
    const { M, C, R } = runPaths(root);
    assert.equal(run("begin", M, C).code, 0);
    assert.ok(!existsSync(C), "D5.1 runs before D5.2 writes the config");
    assert.equal(run("begin", M, C).code, 1, "D5.0 again must STOP with no config present");
    mkdirSync(R);
    writeRestored(R);
    writeFileSync(join(R, "verify-d5-env.json"), JSON.stringify({ ...D5_ENV, CTS_TEAM: "team-b" }));
    assert.equal(run("restored", R, M).code, 1, "a failing D5.14 read-back STOPs");
    assert.equal(readFileSync(M, "utf8"), "active\n", "a failing D5.14 never marks restored");
    assert.equal(run("finish", M, C).code, 1);
  });
});

test("R6-M1 D5.15 without D5.14: config and marker are kept and D5.0 stays refused", () => {
  withDir((root) => {
    const { M, C, E } = runPaths(root);
    assert.equal(run("begin", M, C).code, 0);
    mkdirSync(E);
    assert.equal(run("awsconfig", C, E).code, 0, "D5.2 writes the config next to the marker");
    assert.equal(readFileSync(M, "utf8"), "active\n");
    const f = run("finish", M, C);
    assert.equal(f.code, 1, f.out);
    assert.ok(existsSync(C) && existsSync(M), "nothing deleted");
    assert.equal(run("begin", M, C).code, 1);
    rmSync(M);
    assert.equal(run("begin", M, C).code, 1, "a leftover config alone still refuses D5.0");
  });
});

test("R6-M1 good path: D5.14 PASS -> restored, D5.15 removes config + marker, then D5.0 may start", () => {
  withDir((root) => {
    const { M, C, E, R } = runPaths(root);
    assert.equal(run("begin", M, C).code, 0);
    mkdirSync(E);
    assert.equal(run("awsconfig", C, E).code, 0);
    mkdirSync(R);
    writeRestored(R);
    const r = run("restored", R, M);
    assert.equal(r.code, 0, r.out);
    assert.equal(readFileSync(M, "utf8"), "restored\n");
    assert.equal(run("begin", M, C).code, 1, "restored is not finished: D5.0 still needs D5.15");
    const f = run("finish", M, C);
    assert.equal(f.code, 0, f.out);
    assert.ok(!existsSync(C) && !existsSync(M));
    assert.equal(run("cleanup", C, E).code, 0);
    const again = run("begin", M, C);
    assert.equal(again.code, 0, again.out);
    assert.equal(readFileSync(M, "utf8"), "active\n");
  });
  withDir((root) => {
    const { M, C } = runPaths(root);
    mkdirSync(join(root, "cts-d5-tmp"));
    writeFileSync(M, "garbage\n");
    assert.equal(run("finish", M, C).code, 1, "an unknown marker state is a STOP");
    assert.ok(existsSync(M));
  });
});

test("R6-M1 D6a: only a Gate 0 PASS removes an active marker", () => {
  withDir((root) => {
    const { M, C, R } = runPaths(root);
    assert.equal(run("begin", M, C).code, 0);
    mkdirSync(R);
    writeGate0(R);
    writeFileSync(join(R, "gone-fn-cts-verify-d5.out"), "{}");
    assert.equal(run("gate0", R, M).code, 1);
    assert.equal(readFileSync(M, "utf8"), "active\n", "a failing Gate 0 keeps the marker");
    writeGate0(R);
    const g = run("gate0", R, M);
    assert.equal(g.code, 0, g.out);
    assert.ok(!existsSync(M));
    assert.equal(run("begin", M, C).code, 0, "after D6a Gate 0 PASS a new D5 may start");
  });
});
