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
});

const D5_CFG = "C=/Users/logesh/.cts-d5-tmp/aws-config;";
const D5_MARK = "M=/Users/logesh/.cts-d5-tmp/run-state;";

test("R4-m1/R5-M1: D5 profiles live only in the generated config outside the evidence, and cache cleanup is scoped to D5 role sessions", () => {
  const bs = blocks(read("DEPLOY-PLAN.md"));
  for (const b of bs) {
    // every use of a D5 profile selects the generated D5 config on the same command
    const uses = [...b.matchAll(/(--profile (?:"\$p"|cts-[a-z-]+)|AWS_PROFILE=cts-[a-z-]+)/g)];
    for (const u of uses) {
      const before = b.slice(Math.max(0, u.index! - 400), u.index!);
      assert.ok(before.includes('AWS_CONFIG_FILE="$C"'), `profile use without the D5 config: ${b.slice(0, 120)}`);
    }
    if (b.includes('"$C"')) assert.ok(b.includes(D5_CFG), `block uses $C without defining it as the fixed path: ${b.slice(0, 120)}`);
    assert.ok(!/C=[^;]*d5-evidence/.test(b), "the D5 config is never inside the evidence folder");
    assert.ok(!/AWS_CONFIG_FILE=(?!"\$C")/.test(b), `AWS_CONFIG_FILE only ever the generated config: ${b.slice(0, 120)}`);
    assert.ok(!/aws configure set /.test(b), "no aws configure set: the config is generated by d5.mjs awsconfig");
    assert.ok(!/(cp|cat|tee|rsync|ditto)\s[^;|]*~\/\.aws\/config|\$E\/aws-config/.test(b), `the owner's config is never copied, nor anything written to $E/aws-config: ${b.slice(0, 120)}`);
    assert.ok(!/~\/\.aws\/config\.pre-d5|mv [^;]*~\/\.aws\/config|-newer /.test(b), `no rewrite of ~/.aws/config, no time-based cache delete: ${b.slice(0, 120)}`);
    if (b.includes("~/.aws/cli/cache") && b.includes("rm -f")) {
      assert.ok(b.includes("grep -lE 'assumed-role/cts-(d5-tester|agent-invoker)/'"), "cache deletion only for D5 role sessions");
    }
  }
  const gen = bs.filter((b) => b.includes("d5.mjs awsconfig"));
  assert.equal(gen.length, 1, "D5.2 generates the config");
  assert.ok(gen[0].includes('awsconfig "$C" "$E"') && gen[0].includes('> "$E/home-config.sha256"'), "D5.2 records the home hash before");
  assert.ok(bs.some((b) => b.includes('checkconfig "$C"') && b.includes("get-caller-identity") && b.includes('"$E/identities.txt"')), "D5.3 validates the config before use and records both identities");
  const cleanup = bs.filter((b) => b.includes("OK: D5 config deleted"));
  assert.equal(cleanup.length, 1, "D5.15 cleanup");
  const c = cleanup[0];
  assert.ok(c.startsWith(`E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; ${D5_CFG} ${D5_MARK} find ~/.aws/cli/cache`), "D5.15 always removes the D5 cache files first");
  // R6-M1: the config is deleted only through `finish` (state restored or no marker), never a bare rm.
  assert.ok(!/rm -f "\$C"/.test(c), "D5.15 never deletes the config outside d5.mjs finish");
  assert.ok(c.indexOf('finish "$M" "$C"') > 0 && c.indexOf('finish "$M" "$C"') < c.indexOf('cleanup "$C" "$E"'), "finish gates the cleanup check");
  assert.ok(c.includes('d5.mjs cleanup "$C" "$E"') && c.includes('"$E/home-config-after.sha256"') && c.includes("home-config.sha256") && c.includes("~/.aws/cli/cache"), "D5.15 checks deletion, evidence, hash before/after and caches");
  const md = read("DEPLOY-PLAN.md");
  assert.ok(/D5\.15 Credential cleanup \(always run, even after a STOP/.test(md));
});

test("R4-B1/R4-M1: no D5 step writes a production tool Lambda; D5 functions use only the D5 table", () => {
  const bs = blocks(read("DEPLOY-PLAN.md"));
  const prodWrites = bs.filter((b) => /update-function-configuration --function-name cts-(verify|publish) /.test(b));
  assert.equal(prodWrites.length, 1, "only the D3 allow-list setup writes a production tool Lambda");
  assert.ok(prodWrites[0].includes("OK: allow-list"));
  for (const b of bs) {
    for (const m of b.matchAll(/--function-name (cts-[a-z0-9-]+) [^;&]*?--environment "Variables=\{([^}]*)\}"/g)) {
      const fn = m[1];
      const env = m[2];
      if (fn.endsWith("-d5")) assert.ok(env.includes("CTS_RECEIPTS_TABLE=cts-receipts-d5"), `${fn} must use the D5 table`);
      else assert.ok(!env.includes("cts-receipts-d5"), `production ${fn} must never get the D5 table`);
    }
  }
});

test("R4-M1: one always-run restore retargets to production and reads back; D5.0 retargets to the D5 copies", () => {
  const md = read("DEPLOY-PLAN.md");
  const bs = blocks(md);
  const restore = bs.filter((b) => b.includes("retarget") && b.includes("agentcore.json prod"));
  assert.equal(restore.length, 1);
  assert.ok(/agentcore deploy; R=\$\(mktemp -d\);/.test(restore[0]), "the read-back runs even if the deploy fails");
  assert.ok(restore[0].startsWith(`${D5_MARK} cd `) && restore[0].trim().endsWith('restored "$R" "$M"'), "D5.14 marks the run restored only through the read-back (R6-M1)");
  assert.ok(/after every D5 STOP/.test(md) && /run D5\.14 and then D5\.15/.test(md), "owner told to run it after every STOP");
  // R5-m1: D5.14 restores both D5 copies to team-a with the allow-list (each
  // step `;`-chained so a failure still reaches the read-back) and reads them back.
  for (const fn of ["cts-verify-d5", "cts-publish-d5"]) {
    assert.ok(restore[0].includes(`update-function-configuration --function-name ${fn} --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts-d5,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a`), `D5.14 restores ${fn}`);
    assert.ok(restore[0].includes(`--function-name ${fn} --region ap-southeast-2 --query Environment.Variables --output json > "$R/${fn.replace("cts-", "").replace("-d5", "")}-d5-env.json"`), `D5.14 reads back ${fn}`);
  }
  assert.ok(restore[0].includes("CTS_TEAM=team-a,CTS_WEBHOOK_ALLOWLIST=$H}"), "publish copy gets the allow-list");
  assert.ok(restore[0].indexOf("agentcore deploy;") < restore[0].indexOf("--function-name cts-verify-d5 --environment"), "targets leave the copies before the copies change");
  const toD5 = bs.filter((b) => b.includes("agentcore.json d5"));
  assert.equal(toD5.length, 1);
  assert.ok(toD5[0].trim().endsWith('readback "$R" d5; else echo "STOP: retarget or deploy failed; run D5.14 now"; fi'));
  for (const f of ["verify-d5-env.json", "publish-d5-env.json"]) assert.ok(toD5[0].includes(`> "$R/${f}"`), `D5.0 reads back ${f}`);
  // R6-M1: D5.0 writes the active marker (refusing any marker or config) before retarget.
  assert.ok(toD5[0].startsWith(`${D5_MARK} ${D5_CFG} if ! aws configure list --profile default`), "D5.0 opens with the source-profile check (R6-m2)");
  const begin = toD5[0].indexOf('elif ! node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs begin "$M" "$C"; then echo "STOP');
  assert.ok(begin > 0 && begin < toD5[0].indexOf("retarget"), "D5.0 refuses to start while a stopped run is not cleaned up, before any target change");
  assert.ok(/re-run D5 from D5\.0 only\s+once D5\.14 and D5\.15 have both printed PASS/.test(md) && /or go straight to D6a/.test(md), "the two ways on after a STOP are stated");
  assert.ok(md.indexOf("D5.0 Point the gateway") < md.indexOf("D5.1 Create a fresh evidence folder"), "retarget before the first session");
});

test("R4-B1: D6a's last check and Amplify Gate 0 are the same no-D5-receipt-reachable gate", () => {
  const gate = (b: string) => b.includes("d5.mjs gate0");
  const d6 = blocks(read("DEPLOY-PLAN.md")).filter(gate);
  const amp = blocks(read("AMPLIFY-WIRING-TODO.md")).filter(gate);
  assert.equal(d6.length, 1);
  assert.equal(amp.length, 1);
  assert.equal(d6[0], amp[0]);
  assert.ok(d6[0].trim().endsWith('gate0 "$R" /Users/logesh/.cts-d5-tmp/run-state'), "Gate 0 PASS clears the D5 run marker (R6-M1)");
  for (const s of ["cts-check-d5 cts-verify-d5 cts-publish-d5", "describe-log-streams --log-group-name", "describe-table --table-name cts-receipts-d5", "cts-check-d5-role cts-verify-d5-role cts-publish-d5-role cts-d5-tester", "--policy-name cts-gateway-d5-invoke", "--function-name cts-check ", "--function-name cts-verify ", "--function-name cts-publish ", "get-gateway-target"]) {
    assert.ok(d6[0].includes(s), `gate reads ${s}`);
  }
  const md = read("DEPLOY-PLAN.md");
  for (const del of ["delete-function --function-name cts-verify-d5", "delete-function --function-name cts-publish-d5", "delete-log-group --log-group-name /aws/lambda/cts-check-d5", "delete-log-group --log-group-name /aws/lambda/cts-verify-d5", "delete-log-group --log-group-name /aws/lambda/cts-publish-d5", "delete-table --table-name cts-receipts-d5", "--policy-name cts-gateway-d5-invoke", "delete-role --role-name cts-verify-d5-role", "delete-role --role-name cts-publish-d5-role"]) {
    assert.ok(md.includes(del), `D6a deletes: ${del}`);
  }
});

test("AMPLIFY-WIRING-TODO opens with the no-D5-receipt-reachable gate", () => {
  const md = read("AMPLIFY-WIRING-TODO.md");
  const first = blocks(md)[0];
  assert.ok(first.includes("d5.mjs gate0") && first.includes("cts-receipts-d5") && first.includes("cts-check-d5-role"));
  assert.ok(md.indexOf("Gate 0") < md.indexOf("## Intent"), "the gate comes before the wiring");
});

test("only the two receipt-writer roles hold dynamodb:PutItem (R3-m1 boundary)", () => {
  const writers = readdirSync(join(GW, "iam")).filter((f) => f.endsWith(".json") && read(`iam/${f}`).includes("dynamodb:PutItem"));
  assert.deepEqual(writers.sort(), ["cts-check-d5-lambda-perms.json", "cts-check-lambda-perms.json"]);
});

test("the committed AgentCore project is the live cts-gateway declaration (IAM auth, ENFORCE, two permit policies)", () => {
  const j = JSON.parse(read("ctsgateway/agentcore/agentcore.json"));
  assert.equal(j.name, "ctsgateway");
  assert.equal(j.managedBy, "CDK");
  for (const k of ["runtimes", "memories", "knowledgeBases", "credentials"]) assert.deepEqual(j[k], [], `${k} stays empty`);
  assert.equal(j.agentCoreGateways.length, 1);
  const g = j.agentCoreGateways[0];
  assert.equal(g.name, "cts-gateway");
  assert.equal(g.authorizerType, "AWS_IAM");
  assert.equal(g.executionRoleArn, "arn:aws:iam::633898796092:role/cts-gateway-role");
  assert.deepEqual(g.policyEngineConfiguration, { policyEngineName: "cts_policy_engine", mode: "ENFORCE" });
  assert.deepEqual(
    g.targets.map((t: any) => [t.name, t.targetType, t.lambdaFunctionArn.lambdaArn]),
    [
      ["ctsVerify", "lambdaFunctionArn", "arn:aws:lambda:ap-southeast-2:633898796092:function:cts-verify"],
      ["ctsPublish", "lambdaFunctionArn", "arn:aws:lambda:ap-southeast-2:633898796092:function:cts-publish"],
    ],
  );
  assert.equal(j.policyEngines.length, 1);
  const ps = j.policyEngines[0].policies;
  assert.deepEqual(ps.map((p: any) => p.name), ["ctsGetVerification", "ctsPublishAfterClear"]);
  for (const p of ps) {
    assert.equal(p.enforcementMode, "ACTIVE");
    assert.equal(p.validationMode, "FAIL_ON_ANY_FINDINGS");
    assert.ok(p.statement.includes('assumed-role/cts-agent-invoker"'), `${p.name} binds the invoker principal`);
    assert.ok(!/\bforbid\b/.test(p.statement.replace(/\/\/.*$/gm, "")) && /\bpermit\b/.test(p.statement), `${p.name} is a permit (deny-by-default engine)`);
  }
  assert.ok(/formerly within 1h[\s\S]*output\.verdict:\s*"CLEAR"/.test(ps[1].statement), "publish needs an earlier CLEAR for the same receipt");
  assert.deepEqual(JSON.parse(read("ctsgateway/agentcore/aws-targets.json")), [{ name: "default", account: "633898796092", region: "ap-southeast-2" }]);
});

test("R6-m2: no runbook asks for keys to be added; D5 fails closed unless default already reads ~/.aws/credentials", () => {
  for (const doc of [...DOCS, "README.md"]) {
    const t = read(doc);
    assert.ok(!/(long-lived|session) keys|keys for `?default`? in ~\/\.aws\/credentials/.test(t), `${doc} must not tell the owner to add keys`);
  }
  const bs = blocks(read("DEPLOY-PLAN.md"));
  const d50 = bs.filter((b) => b.includes("agentcore.json d5"))[0];
  const check = "if ! aws configure list --profile default 2>/dev/null | grep -E '^ *access_key ' | grep -q 'shared-credentials-file'; then echo \"STOP";
  assert.ok(d50.includes(check) && d50.indexOf(check) < d50.indexOf(" begin "), "the source check runs before the marker or any change");
  for (const b of bs) assert.ok(!/aws_access_key_id|>>? ?~\/\.aws\/credentials|aws configure set/.test(b), `no block writes credentials: ${b.slice(0, 80)}`);
  assert.ok(/existing compatible source profile/.test(read("DEPLOY-PLAN.md")));
});

test("R7-M1: no runbook writes the owner's shared AWS config, and every ambient-Region AgentCore command is process-scoped", () => {
  for (const doc of DOCS) {
    for (const b of blocks(read(doc))) {
      assert.ok(!/aws configure set\b/.test(b), `${doc}: aws configure set mutates the shared config: ${b.slice(0, 80)}`);
      assert.ok(!/(?:>>?|tee|cp|mv|ditto|rsync)\s+[^|;&]*~\/\.aws\/(?:config|credentials)\b/.test(b), `${doc}: writes the owner's ~/.aws config/credentials: ${b.slice(0, 120)}`);
      assert.ok(!/>>?\s*~\/\.aws\/(?:config|credentials)\b/.test(b), `${doc}: redirects into the owner's ~/.aws config/credentials: ${b.slice(0, 120)}`);
    }
  }
  // AgentCore commands that rely on the ambient Region (everything but
  // `gateway invoke`, which carries explicit --region) must be prefixed with a
  // process-scoped AWS_REGION, never a persistent `aws configure set region`.
  for (const b of blocks(read("DEPLOY-PLAN.md"))) {
    for (const m of b.matchAll(/agentcore (build|deploy|add|create|status|remove)\b/g)) {
      const pre = b.slice(Math.max(0, m.index! - 26), m.index!);
      assert.ok(pre.endsWith("AWS_REGION=ap-southeast-2 "), `agentcore ${m[1]} lacks a process-scoped Region near: ${b.slice(Math.max(0, m.index! - 10), m.index! + 40)}`);
    }
  }
});

test("R7-m2: receipt-writer roles never read; the D5 verify copy is read-only and the publish copy keeps update + receiver", () => {
  const perm = (f: string) => JSON.parse(read(`iam/${f}`));
  const actions = (j: any) => j.Statement.flatMap((s: any) => (Array.isArray(s.Action) ? s.Action : [s.Action]));
  for (const f of ["cts-check-lambda-perms.json", "cts-check-d5-lambda-perms.json"]) {
    const a = actions(perm(f));
    assert.ok(a.includes("dynamodb:PutItem"), `${f} still writes a receipt`);
    assert.ok(!a.includes("dynamodb:GetItem"), `${f} must not hold dynamodb:GetItem (the writer never reads)`);
  }
  const v = actions(perm("cts-verify-d5-lambda-perms.json"));
  assert.deepEqual(v.filter((x: string) => x.startsWith("dynamodb:")).sort(), ["dynamodb:GetItem"], "cts-verify-d5 is read-only");
  assert.ok(!v.some((x: string) => x.startsWith("lambda:")), "cts-verify-d5 has no receiver invoke");
  const p = actions(perm("cts-publish-d5-lambda-perms.json"));
  assert.deepEqual(p.filter((x: string) => x.startsWith("dynamodb:")).sort(), ["dynamodb:GetItem", "dynamodb:UpdateItem"], "cts-publish-d5 reads and marks");
  assert.ok(p.includes("lambda:InvokeFunctionUrl") && p.includes("lambda:InvokeFunction"), "cts-publish-d5 invokes the receiver");
  assert.ok(!p.includes("dynamodb:PutItem"), "cts-publish-d5 cannot mint a receipt");
  assert.ok(!existsSync(join(GW, "iam/cts-tools-d5-lambda-perms.json")), "the shared D5 tool perms file is removed");
  assert.ok(!existsSync(join(GW, "iam/cts-tools-d5-lambda-trust.json")), "the shared D5 tool trust file is removed");
});
