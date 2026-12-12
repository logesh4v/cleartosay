// R3-M1/M2/M3/B2/B3, R3-m1: lint the owner runbooks and IAM files so the
// properties the review asked for cannot silently regress.
//  - every code block is ONE line, has no comment line and no fill-in value;
//  - every put-role-policy runs only inside a guarded success branch;
//  - every committed policy template that a step names exists;
//  - production cts-check is never given a D5 setting; ENFORCE comes only from
//    the agentcore.json mode edit, never `add policy-engine --attach-mode enforce`;
//  - AMPLIFY-WIRING-TODO opens with the cts-check-d5-gone gate;
//  - among the IAM files, only the two receipt-writer roles hold PutItem.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const GW = fileURLToPath(new URL("..", import.meta.url));
const read = (p: string) => readFileSync(join(GW, p), "utf8");

function blocks(md: string): string[] {
  const out: string[] = [];
  const re = /^```[a-z]*\n([\s\S]*?)^```$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md))) out.push(m[1]);
  return out;
}

const DOCS = ["OWNER-IAM.md", "DEPLOY-PLAN.md", "AMPLIFY-WIRING-TODO.md"];

test("every runbook code block is one command line with no comment or fill-in value", () => {
  for (const doc of DOCS) {
    for (const b of blocks(read(doc))) {
      const lines = b.split("\n").filter((l) => l.length > 0);
      assert.equal(lines.length, 1, `${doc}: block is not one line:\n${b}`);
      assert.ok(!lines[0].trimStart().startsWith("#"), `${doc}: comment line: ${lines[0]}`);
      assert.ok(!/<[a-z][a-z-]*>/.test(lines[0]), `${doc}: angle-bracket placeholder: ${lines[0]}`);
      assert.ok(!/the-real-id|REPLACE|TODO/.test(lines[0]), `${doc}: fill-in value: ${lines[0]}`);
    }
  }
});

test("OWNER-IAM: every put-role-policy is in a guarded success branch with a STOP else", () => {
  const bs = blocks(read("OWNER-IAM.md")).filter((b) => b.includes("put-role-policy"));
  assert.ok(bs.length >= 9, "all attachments found");
  for (const b of bs) {
    const thenAt = b.indexOf("; then ");
    const putAt = b.indexOf("aws iam put-role-policy");
    assert.ok(b.startsWith("F=") || b.startsWith("D="), `guarded block starts by naming its file: ${b.slice(0, 60)}`);
    assert.ok(thenAt > 0 && thenAt < putAt, `put-role-policy only after a passing check: ${b.slice(0, 80)}`);
    assert.ok(b.includes("grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID"), "placeholder refusal present");
    assert.ok(/else (rm -f [^;]+; )?echo "STOP/.test(b), "failure branch prints STOP");
  }
});

test("OWNER-IAM: filled-file steps delete stale .filled files before and on failure", () => {
  const bs = blocks(read("OWNER-IAM.md")).filter((b) => b.includes(".filled."));
  assert.ok(bs.length >= 2);
  for (const b of bs) {
    const firstRm = b.indexOf("rm -f ");
    assert.ok(firstRm > 0 && firstRm < b.indexOf("; if "), "stale filled files removed before the fill");
    assert.ok(/else rm -f /.test(b), "filled files removed on failure");
  }
});

test("every committed policy template a runbook step names exists", () => {
  for (const doc of DOCS) {
    const text = read(doc);
    const paths = [...text.matchAll(/\/Users\/logesh\/\.kiro\/crew\/workspace\/cleartosay\/gateway\/((?:iam|gateway)\/[A-Za-z0-9._-]+\.(?:json|cedar))/g)].map((m) => m[1]);
    for (const p of paths) {
      if (p.includes(".filled.")) continue;
      assert.ok(existsSync(join(GW, p)), `${doc} names missing file ${p}`);
    }
  }
});

test("DEPLOY-PLAN: production cts-check never gets a D5 setting; ENFORCE only via the agentcore.json edit", () => {
  const bs = blocks(read("DEPLOY-PLAN.md"));
  for (const b of bs) {
    if (/--function-name cts-check (?!-)/.test(b) && /(update-function-configuration|create-function) /.test(b)) {
      assert.ok(!/CTS_SOURCE_MODE|CTS_D5_/.test(b), `production cts-check given a D5 setting: ${b.slice(0, 120)}`);
    }
    assert.ok(!/--attach-mode enforce/.test(b), "no add policy-engine --attach-mode enforce");
    assert.ok(!/cts-policy-engine/.test(b), "engine names may not contain hyphens");
  }
  assert.ok(bs.some((b) => b.includes('policyEngineConfiguration.mode="ENFORCE"') && b.includes("agentcore deploy")), "documented mode edit + deploy");
  assert.ok(bs.some((b) => b.includes("PASS: gateway") && b.includes("ENFORCE")), "ENFORCE read-back gate");
  assert.ok(bs.some((b) => b.includes("agentcore create --name ctsgateway --template empty")), "one-time project creation step");
});

test("DEPLOY-PLAN D5: correlation by receipt id and request id; the draft is never changed", () => {
  const bs = blocks(read("DEPLOY-PLAN.md"));
  const mints = bs.filter((b) => b.includes("--function-name cts-check-d5") && b.includes("lambda invoke"));
  assert.ok(mints.some((b) => b.includes('{"draft":"Hall B has 80 seats."}') && b.includes("--log-type Tail") && b.includes("d5.mjs mint")));
  for (const b of bs.filter((x) => x.includes("agentcore gateway invoke"))) {
    assert.ok(b.includes("x-amzn-bedrock-agentcore-policy-session-id: $(cat"), "session id from the evidence folder");
    assert.ok(b.includes("AWS_PROFILE=cts-agent-invoker agentcore"), "gateway called as the invoker only");
    assert.ok(/d5\.mjs expect "\$E\/c\d+-\w+" \S+$/.test(b.trim()), "each call ends in a PASS/STOP check");
  }
  assert.ok(bs.some((b) => b.includes("~/.aws/config.pre-d5") && b.includes("find ~/.aws/cli/cache")), "credential cleanup/restore");
});

test("AMPLIFY-WIRING-TODO opens with the cts-check-d5-gone gate", () => {
  const md = read("AMPLIFY-WIRING-TODO.md");
  const first = blocks(md)[0];
  assert.ok(first.includes("get-function --function-name cts-check-d5") && first.includes("cts-check-d5-role") && first.includes("PASS"));
  assert.ok(md.indexOf("Gate 0") < md.indexOf("## Intent"), "the gate comes before the wiring");
});

test("only the two receipt-writer roles hold dynamodb:PutItem (R3-m1 boundary)", () => {
  const writers = readdirSync(join(GW, "iam")).filter((f) => f.endsWith(".json") && read(`iam/${f}`).includes("dynamodb:PutItem"));
  assert.deepEqual(writers.sort(), ["cts-check-d5-lambda-perms.json", "cts-check-lambda-perms.json"]);
});

test("the committed AgentCore project is the empty `agentcore create` state", () => {
  const j = JSON.parse(read("ctsgateway/agentcore/agentcore.json"));
  assert.deepEqual(j, { name: "ctsgateway", version: 2, managedBy: "CDK" });
});
