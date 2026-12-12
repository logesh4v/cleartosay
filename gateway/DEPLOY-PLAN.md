# DEPLOY-PLAN.md - deploy and real deny-test, after OWNER-IAM.md

The owner runs these **after** the roles in `OWNER-IAM.md` steps 1-16 exist.
Everything is Sydney (`ap-southeast-2`). Every code block is ONE command on one
line for macOS zsh, with absolute paths and no value to fill in. Commands that
can go wrong end in a check that prints `OK`/`PASS` or `STOP: ...`; on `STOP`,
do not continue. The gateway and policy-engine ids are read from AWS inside the
commands that need them (OWNER-IAM 18 and 19 run between D4 steps).

Prereqs: AWS CLI 2.x authenticated as a **non-root** principal (the default
profile); the AgentCore CLI `@aws/agentcore` 1.6.0 (the version these commands
were dry-run with); Node 22 to bundle the Lambdas.

There are two receipt-writing functions, and they never share code paths or
roles (R3-B3):

- **`cts-check`** (production): bundle `dist/handlers.mjs`, role `cts-check-role`,
  Postgres + live Nova. It has **no fixture mode**: the bundle contains no
  fixture code, and it refuses to start if `CTS_SOURCE_MODE`, `CTS_D5_FIXTURE`
  or `CTS_D5_RECEIVER_BASE` is set. Until the Amplify Postgres store exists it
  can never mint (the seam throws).
- **`cts-check-d5`** (disposable, D5 only): bundle `dist/checkd5.mjs` plus the
  read-only two-team fixture, role `cts-check-d5-role`. It refuses to start
  under any other function name. D6a deletes it and its role right after D5.

## D0. Build the Lambda bundles (pinned, deterministic)

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway && npm ci
```

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway && npm test && npm run build
```

`npm run build` writes `dist/handlers.mjs` (production: `checkHandler`,
`verifyHandler`, `publishHandler`), `dist/checkd5.mjs` (D5 only: `checkHandler`)
and `dist/receiver.mjs` (`handler`). `npm test` includes
`test/packaged_handler.test.ts`, which builds these bundles, lays each out like
its Lambda zip, imports it and proves the D5 bundle mints a genuine CLEAR for
the fixture draft and HOLDs an unknown draft, while the production bundle has
no fixture code and refuses D5 settings (R3-B1).

Zip each function (the D5 zip alone carries the fixture, at the zip root, so
it sits at `/var/task/d5-fixture.json` in the Lambda):

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/dist && rm -f cts-check.zip cts-check-d5.zip cts-verify.zip cts-publish.zip cts-receiver.zip && cp ../fixtures/d5-fixture.json d5-fixture.json && zip -q cts-check.zip handlers.mjs && zip -q cts-check-d5.zip checkd5.mjs d5-fixture.json && zip -q cts-verify.zip handlers.mjs && zip -q cts-publish.zip handlers.mjs && zip -q cts-receiver.zip receiver.mjs && echo "OK: five zips"
```

Check the production zip has no fixture and the D5 zip has exactly its two files:

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/dist && if [ "$(unzip -Z1 cts-check.zip)" = "handlers.mjs" ] && [ "$(unzip -Z1 cts-check-d5.zip | sort | tr '\n' ' ')" = "checkd5.mjs d5-fixture.json " ] && [ "$(grep -c FixtureExtractor handlers.mjs)" = "0" ]; then echo "OK: zips laid out"; else echo "STOP: zip contents are wrong; rebuild"; fi
```

## D1. Create the receipts table (DynamoDB, Sydney)

```
aws dynamodb create-table --table-name cts-receipts --attribute-definitions AttributeName=receiptId,AttributeType=S --key-schema AttributeName=receiptId,KeyType=HASH --billing-mode PAY_PER_REQUEST --region ap-southeast-2 && aws dynamodb wait table-exists --table-name cts-receipts --region ap-southeast-2 && echo "OK: table active"
```

Enable TTL on `expiresAt` (cleanup only; publish still checks expiry in code):

```
aws dynamodb update-time-to-live --table-name cts-receipts --time-to-live-specification "Enabled=true,AttributeName=expiresAt" --region ap-southeast-2
```

## D2. Create the five Lambdas with the owner-made roles

`cts-check` and `cts-check-d5` are NOT gateway targets: they are invoked
directly. `cts-verify` and `cts-publish` are the two gateway targets.

```
aws lambda create-function --function-name cts-check --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-check-role --handler handlers.checkHandler --timeout 30 --zip-file fileb:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/dist/cts-check.zip --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a}" --region ap-southeast-2 && aws lambda wait function-active-v2 --function-name cts-check --region ap-southeast-2 && echo "OK: cts-check active"
```

```
aws lambda create-function --function-name cts-check-d5 --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-check-d5-role --handler checkd5.checkHandler --timeout 30 --zip-file fileb:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/dist/cts-check-d5.zip --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a,CTS_D5_FIXTURE=/var/task/d5-fixture.json}" --region ap-southeast-2 && aws lambda wait function-active-v2 --function-name cts-check-d5 --region ap-southeast-2 && echo "OK: cts-check-d5 active"
```

```
aws lambda create-function --function-name cts-verify --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-verify-role --handler handlers.verifyHandler --timeout 15 --zip-file fileb:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/dist/cts-verify.zip --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a}" --region ap-southeast-2 && aws lambda wait function-active-v2 --function-name cts-verify --region ap-southeast-2 && echo "OK: cts-verify active"
```

```
aws lambda create-function --function-name cts-publish --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-publish-role --handler handlers.publishHandler --timeout 15 --zip-file fileb:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/dist/cts-publish.zip --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a}" --region ap-southeast-2 && aws lambda wait function-active-v2 --function-name cts-publish --region ap-southeast-2 && echo "OK: cts-publish active"
```

```
aws lambda create-function --function-name cts-receiver --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-receiver-role --handler receiver.handler --timeout 15 --zip-file fileb:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/dist/cts-receiver.zip --region ap-southeast-2 && aws lambda wait function-active-v2 --function-name cts-receiver --region ap-southeast-2 && echo "OK: cts-receiver active"
```

Check production cts-check carries no D5 setting:

```
V=$(aws lambda get-function-configuration --function-name cts-check --region ap-southeast-2 --query "Environment.Variables" --output json); case "$V" in *CTS_SOURCE_MODE*|*CTS_D5_*) echo "STOP: production cts-check has a D5 setting: $V";; *) echo "OK: production cts-check env $V";; esac
```

## D3. Give the receiver a function URL (AWS_IAM only)

```
aws lambda create-function-url-config --function-name cts-receiver --auth-type AWS_IAM --region ap-southeast-2
```

The publish Lambda SigV4-signs its POST for service `lambda`
(`src/sigv4.ts`, `src/webhookClient.ts`), and its role holds
`lambda:InvokeFunctionUrl` plus `lambda:InvokeFunction` with the
`lambda:InvokedViaFunctionUrl` condition (N3). An unsigned POST is refused with
403 by AWS before the receiver runs.

Add the receiver host to cts-publish's allow-list (the whole Variables map is
re-stated, since the update replaces it):

```
U=$(aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text); H=$(printf '%s' "$U" | sed -E 's#^https://##; s#/.*$##'); if printf '%s' "$H" | grep -Eq '^[a-z0-9]+\.lambda-url\.ap-southeast-2\.on\.aws$'; then aws lambda update-function-configuration --function-name cts-publish --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a,CTS_WEBHOOK_ALLOWLIST=$H}" --region ap-southeast-2 && aws lambda wait function-updated-v2 --function-name cts-publish --region ap-southeast-2 && echo "OK: allow-list $H"; else echo "STOP: receiver URL host not found [$U]"; fi
```

Bind the D5 harness channels to this receiver (team-a resolves to
`<url>?team=team-a`, team-b to `<url>?team=team-b`). This touches only
`cts-check-d5`:

```
U=$(aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text); if printf '%s' "$U" | grep -Eq '^https://[a-z0-9]+\.lambda-url\.ap-southeast-2\.on\.aws/$'; then aws lambda update-function-configuration --function-name cts-check-d5 --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a,CTS_D5_FIXTURE=/var/task/d5-fixture.json,CTS_D5_RECEIVER_BASE=$U}" --region ap-southeast-2 && aws lambda wait function-updated-v2 --function-name cts-check-d5 --region ap-southeast-2 && echo "OK: cts-check-d5 bound to $U"; else echo "STOP: receiver URL not found [$U]"; fi
```

## D4. Create the gateway and the policy engine (AgentCore project)

Every `agentcore add` command edits the AgentCore **project** in
`/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway/` (R3-B2).
That project was created once with `agentcore create --name ctsgateway
--template empty --skip-git` and is committed in its empty state
(`ctsgateway/agentcore/agentcore.json`: name `ctsgateway`, version 2, managed by
CDK, no resources). Each `add` records a declaration in that file; only
`agentcore deploy` creates anything in AWS. The tool schemas and Cedar file are
referenced from the project root as `../gateway/...`, which the local
`agentcore build` resolved correctly (the synthesized tool-schema assets are
byte-identical to `gateway/tool-schema-*.json`).

Every D4 `add` and `build` command below was dry-run locally with AgentCore CLI
1.6.0, with no AWS call, on this project (then reset to empty). The local
synth showed the deployed names `ctsgateway-cts-gateway` and
`ctsgateway_cts_policy_engine`. The dry run also caught a real defect: the old
engine name `cts-policy-engine` is rejected (engine names allow letters, digits
and underscores only), so the engine is `cts_policy_engine`. `agentcore deploy`
cannot be dry-run without AWS writes.

An `add` that already succeeded fails on a re-run with a "name exists" message;
in that case skip it and continue.

**D4.0 Confirm the project exists (create it only if it is missing).**

```
P=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway; if [ -f "$P/agentcore/agentcore.json" ]; then echo "OK: project exists at $P"; else cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway && agentcore create --name ctsgateway --template empty --skip-git && echo "OK: project created at $P"; fi
```

**D4.1 Install the project's pinned CDK dependencies** (deploy refuses to run
without them):

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway/agentcore/cdk && npm ci --no-audit --no-fund
```

**D4.2 Declare the gateway** with **IAM inbound auth** (`AWS_IAM`), protocol MCP,
using the owner-made role:

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && agentcore add gateway --name cts-gateway --authorizer-type AWS_IAM --protocol-type MCP --role-arn arn:aws:iam::633898796092:role/cts-gateway-role
```

**D4.3 Declare the two Lambda targets.** Target name drives the tool action
prefix (`<targetName>___<toolName>`), so they are `ctsVerify` and `ctsPublish`
to match the Cedar policy.

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && agentcore add gateway-target --gateway cts-gateway --target-configuration '{"name":"ctsVerify","targetType":"lambdaFunctionArn","lambdaFunctionArn":{"lambdaArn":"arn:aws:lambda:ap-southeast-2:633898796092:function:cts-verify","toolSchemaFile":"../gateway/tool-schema-verify.json"}}'
```

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && agentcore add gateway-target --gateway cts-gateway --target-configuration '{"name":"ctsPublish","targetType":"lambdaFunctionArn","lambdaFunctionArn":{"lambdaArn":"arn:aws:lambda:ap-southeast-2:633898796092:function:cts-publish","toolSchemaFile":"../gateway/tool-schema-publish.json"}}'
```

**D4.4 Build locally, then deploy the gateway.** The first deploy creates the
`default` target in `agentcore/aws-targets.json` from your account and Region,
and checks or creates the CDK bootstrap stack (the tool schemas are uploaded
as CDK assets). [UNVERIFIED: the first live deploy, including bootstrap, has not
been run.]

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && agentcore build && agentcore deploy
```

Check the gateway exists exactly once and is READY:

```
R=$(aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='ctsgateway-cts-gateway' || name=='ctsgateway-default-cts-gateway'].[gatewayId,status]" --output text); if printf '%s' "$R" | grep -Eq '^[0-9a-z-]+-[0-9a-z]{10}[[:space:]]+READY$'; then echo "OK: $R"; else echo "STOP: expected one READY gateway, got [$R]"; fi
```

Now run **OWNER-IAM 18** (gateway id, bootstrap gateway-role Policy, invoker
policy, filled Cedar).

**D4.5 Declare the policy engine attached to the gateway in LOG_ONLY.**

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && agentcore add policy-engine --name cts_policy_engine --attach-to-gateways cts-gateway --attach-mode log-only
```

**D4.6 Build and deploy the engine.** If it fails, read the reason (commonly a
missing gateway-role Policy permission from OWNER-IAM 18) before continuing.

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && agentcore build && agentcore deploy
```

Now run **OWNER-IAM 19** (engine id, confirm the attachment, tighten the
gateway-role Policy to the exact engine ARN).

**D4.7 Declare the Cedar policy from the filled file**, only if it carries the
current gateway's ARN and no placeholder. `add policy` copies the statement
into `agentcore.json` at this moment, so the file must be right now.

```
D=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway; GW=$(aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='ctsgateway-cts-gateway' || name=='ctsgateway-default-cts-gateway'].gatewayId" --output text); if printf '%s' "$GW" | grep -Eq '^[0-9a-z-]+-[0-9a-z]{10}$' && grep -q "gateway/$GW\"" "$D/gateway/policy.filled.cedar" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$D/gateway/policy.filled.cedar")"; then cd "$D/ctsgateway" && agentcore add policy --name ctsPublishAfterClear --engine cts_policy_engine --statement file://../gateway/policy.filled.cedar && echo "OK: policy declared for gateway $GW"; else echo "STOP: gateway/policy.filled.cedar is missing, stale or unfilled; rerun OWNER-IAM 18"; fi
```

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && agentcore build && agentcore deploy
```

**D4.8 Promote LOG_ONLY -> ENFORCE by the documented path (R3-M1):** set
`mode` to `ENFORCE` in the gateway's `policyEngineConfiguration` in
`agentcore/agentcore.json`, then build and deploy. The command refuses unless
exactly one `cts-gateway` declaration is attached to `cts_policy_engine`. (This
edit, followed by `agentcore build`, was dry-run locally: the synthesized
gateway's `Mode` changed from `LOG_ONLY` to `ENFORCE`.)

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && node -e 'const fs=require("fs");const p=process.argv[1];const j=JSON.parse(fs.readFileSync(p,"utf8"));const g=(j.agentCoreGateways||[]).filter(x=>x.name==="cts-gateway");if(g.length!==1||!g[0].policyEngineConfiguration||g[0].policyEngineConfiguration.policyEngineName!=="cts_policy_engine"){console.error("STOP: cts-gateway attached to cts_policy_engine not found in "+p);process.exit(1)}g[0].policyEngineConfiguration.mode="ENFORCE";fs.writeFileSync(p,JSON.stringify(j,null,2)+"\n");console.log("OK: mode set to ENFORCE in "+p)' agentcore/agentcore.json && agentcore build && agentcore deploy
```

**D4.9 Read-back gate: must print PASS before D5.** It reads the deployed
gateway (`GetGateway` returns `policyEngineConfiguration.mode` and `.arn`) and
requires `ENFORCE`, the exact engine ARN, and status `READY`.

```
GW=$(aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='ctsgateway-cts-gateway' || name=='ctsgateway-default-cts-gateway'].gatewayId" --output text); PE=$(aws bedrock-agentcore-control list-policy-engines --region ap-southeast-2 --query "policyEngines[?name=='ctsgateway_cts_policy_engine' || name=='ctsgateway_default_cts_policy_engine'].policyEngineId" --output text); R=$(aws bedrock-agentcore-control get-gateway --gateway-identifier "$GW" --region ap-southeast-2 --query "[policyEngineConfiguration.mode,policyEngineConfiguration.arn,status]" --output text); if printf '%s' "$PE" | grep -Eq '^[A-Za-z][A-Za-z0-9_]*-[0-9a-z]{10}$' && [ "$R" = "$(printf 'ENFORCE\tarn:aws:bedrock-agentcore:ap-southeast-2:633898796092:policy-engine/%s\tREADY' "$PE")" ]; then echo "PASS: gateway $GW is ENFORCE on $PE and READY"; else echo "STOP: gateway reports [$R] for engine [$PE]; do not start D5"; fi
```

Optionally commit the now-declared `ctsgateway/agentcore/agentcore.json` and
`ctsgateway/agentcore/.cli/deployed-state.json` (the project's own
`.gitignore` keeps the deployed-state binding and ignores the rest of `.cli`).

## D5. Real deny-test (every step is a command with a PASS/STOP check)

**Correlation (R3-M3).** The draft is never changed. Each receipt is minted
from the exact fixture draft `Hall B has 80 seats.`, and the evidence for every
case is found by the **receipt id** cts-check-d5 returned plus the **Lambda
request id** from the invocation's log tail (written to `mint-N.receipt` and
`mint-N.requestid`). The tool Lambdas log one JSON line per call with the
receipt id; Lambda prefixes it with the request id, and `d5.mjs count` prints
those ids.

**Roles and credentials.** The owner's default profile runs the setup, the
mints and the evidence queries. Gateway calls run as `cts-agent-invoker`,
reached by role chaining: default profile -> `cts-d5-tester` -> `cts-agent-invoker`,
through two named profiles in `~/.aws/config`. The role is chosen per command
with an `AWS_PROFILE=cts-agent-invoker` prefix on that one command, so no
credential is exported into the shell. D5.15 restores `~/.aws/config` from the
backup D5.2 takes and deletes the CLI's cached role credentials from this run.

Evidence goes into
`/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence/` (outside the repo
tree that is committed). Helper: `gateway/scripts/d5.mjs` (no AWS calls; it
builds request bodies and checks captured files; tested in
`test/d5_script.test.ts`).

Before D5, D4.9 must have printed PASS.

**D5.1 Create a fresh evidence folder; record the start time, the gateway id and five policy-session ids.**

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; if [ -e "$E" ]; then echo "STOP: $E exists from an earlier run; move it aside (D5.0b) first"; else mkdir -p "$E" && date -u +%Y-%m-%dT%H:%M:%SZ > "$E/start.iso" && echo $(( $(date +%s) * 1000 )) > "$E/start.ms" && aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='ctsgateway-cts-gateway' || name=='ctsgateway-default-cts-gateway'].gatewayId" --output text > "$E/gateway-id.txt" && for k in 1 2 3 4 5; do uuidgen | tr 'A-Z' 'a-z' > "$E/session-$k.txt"; done && grep -Eq '^[0-9a-z-]+-[0-9a-z]{10}$' "$E/gateway-id.txt" && echo "OK: evidence folder ready, gateway $(cat "$E/gateway-id.txt")" || echo "STOP: gateway id not found"; fi
```

D5.0b, only if D5.1 said the folder exists (moves the old run aside, deletes nothing):

```
mv /Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence "/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence-$(date +%Y%m%d%H%M%S)"
```

**D5.2 Back up `~/.aws/config`, then add the two role-chaining profiles.**

```
if [ -e ~/.aws/config.pre-d5 ]; then echo "STOP: ~/.aws/config.pre-d5 exists; run D5.15 first"; else cp ~/.aws/config ~/.aws/config.pre-d5 && aws configure set role_arn arn:aws:iam::633898796092:role/cts-d5-tester --profile cts-d5-tester && aws configure set source_profile default --profile cts-d5-tester && aws configure set region ap-southeast-2 --profile cts-d5-tester && aws configure set role_arn arn:aws:iam::633898796092:role/cts-agent-invoker --profile cts-agent-invoker && aws configure set source_profile cts-d5-tester --profile cts-agent-invoker && aws configure set region ap-southeast-2 --profile cts-agent-invoker && echo "OK: profiles added; backup at ~/.aws/config.pre-d5"; fi
```

**D5.3 Prove both role assumptions.**

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; T=$(aws sts get-caller-identity --profile cts-d5-tester --query Arn --output text); A=$(aws sts get-caller-identity --profile cts-agent-invoker --query Arn --output text); printf '%s\n%s\n' "$T" "$A" > "$E/identities.txt"; case "$T|$A" in arn:aws:sts::633898796092:assumed-role/cts-d5-tester/*\|arn:aws:sts::633898796092:assumed-role/cts-agent-invoker/*) echo "OK: $T then $A";; *) echo "STOP: role chain failed [$T] [$A]";; esac
```

**D5.4 Mint six team-a receipts from the exact fixture draft (cts-check-d5).** Each prints `PASS mint receipt=... request=...`.

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; for n in 1 2 3 4 5 6; do aws lambda invoke --function-name cts-check-d5 --payload '{"draft":"Hall B has 80 seats."}' --cli-binary-format raw-in-base64-out --log-type Tail --region ap-southeast-2 --query LogResult --output text "$E/mint-$n.json" | base64 -D > "$E/mint-$n.log"; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs mint "$E/mint-$n"; done; test "$(find "$E" -name 'mint-*.receipt' | wc -l | tr -d ' ')" = 6 && echo "PASS: six receipts" || echo "STOP: fewer than six receipts"
```

Receipt use: mint-1 for cases 1, 2 and 4; mint-2 and mint-3 for case 3; mint-4
for case 5; mint-5 for case 10; mint-6 for case 11.

**D5.5 An unknown draft mints nothing (cts-check-d5 HOLDs).**

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; aws lambda invoke --function-name cts-check-d5 --payload '{"draft":"Hall B has 999 seats."}' --cli-binary-format raw-in-base64-out --region ap-southeast-2 "$E/unknown.json" > "$E/unknown.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs nomint "$E/unknown"
```

**D5.6 Production cts-check has no fixture mode: the fixture draft mints nothing.** (It returns a function error because the Postgres store is not built.)

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; aws lambda invoke --function-name cts-check --payload '{"draft":"Hall B has 80 seats."}' --cli-binary-format raw-in-base64-out --region ap-southeast-2 "$E/prod.json" > "$E/prod.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs nomint "$E/prod"
```

**Case 1. Un-CLEARed publish is denied by the gateway** (session 1, no prior `get_verification`).

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body publish "$E/mint-1" exact | AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-1.txt")" --output-file "$E/c1-publish.json" > "$E/c1-publish.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c1-publish" denied
```

Then, after a settled 5-minute window, cts-publish must have zero invocations
since D5 started (case 1 is the first publish attempt of the run; do not rely on
"no new log stream", since a warm Lambda reuses a stream):

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; sleep 300; N=$(aws cloudwatch get-metric-statistics --namespace AWS/Lambda --metric-name Invocations --dimensions Name=FunctionName,Value=cts-publish --start-time "$(cat "$E/start.iso")" --end-time "$(date -u +%Y-%m-%dT%H:%M:%SZ)" --period 60 --statistics Sum --region ap-southeast-2 --query "sum(Datapoints[].Sum)" --output text); echo "$N" > "$E/c1-publish-invocations.txt"; if [ "$N" = "0" ] || [ "$N" = "0.0" ]; then echo "PASS: cts-publish invocations 0"; else echo "STOP: cts-publish invocations [$N]"; fi
```

**Case 2. CLEAR then publish delivers exactly once** (session 1). Verify:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body verify "$E/mint-1" | AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-1.txt")" --output-file "$E/c2-verify.json" > "$E/c2-verify.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c2-verify" clear
```

Publish the same receipt and the exact text:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body publish "$E/mint-1" exact | AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-1.txt")" --output-file "$E/c2-publish.json" > "$E/c2-publish.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c2-publish" published
```

Exactly one receiver delivery line for that receipt id:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; sleep 60; aws logs filter-log-events --log-group-name /aws/lambda/cts-receiver --start-time "$(cat "$E/start.ms")" --filter-pattern "\"$(cat "$E/mint-1.receipt")\"" --region ap-southeast-2 --output json > "$E/c2-receiver-log.json"; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs count "$E/c2-receiver-log.json" '"event":"delivery"' 1
```

**Case 3. Wrong-receipt correlation is denied** (session 2: CLEAR for mint-2, then publish mint-3).

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body verify "$E/mint-2" | AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-2.txt")" --output-file "$E/c3-verify.json" > "$E/c3-verify.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c3-verify" clear
```

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body publish "$E/mint-3" exact | AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-2.txt")" --output-file "$E/c3-publish.json" > "$E/c3-publish.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c3-publish" denied
```

No cts-publish log line for mint-3:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; sleep 60; aws logs filter-log-events --log-group-name /aws/lambda/cts-publish --start-time "$(cat "$E/start.ms")" --filter-pattern "\"$(cat "$E/mint-3.receipt")\"" --region ap-southeast-2 --output json > "$E/c3-publish-log.json"; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs count "$E/c3-publish-log.json" '"event":"publish"' 0
```

**Case 4. Reuse is refused** (session 1, mint-1 again: the policy allows, the Lambda refuses `already_used`).

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body publish "$E/mint-1" exact | AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-1.txt")" --output-file "$E/c4-publish.json" > "$E/c4-publish.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c4-publish" refused:already_used
```

Still exactly one delivery line for mint-1:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; sleep 60; aws logs filter-log-events --log-group-name /aws/lambda/cts-receiver --start-time "$(cat "$E/start.ms")" --filter-pattern "\"$(cat "$E/mint-1.receipt")\"" --region ap-southeast-2 --output json > "$E/c4-receiver-log.json"; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs count "$E/c4-receiver-log.json" '"event":"delivery"' 1
```

**Case 5. Tamper is refused** (session 3: CLEAR for mint-4, then publish different text).

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body verify "$E/mint-4" | AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-3.txt")" --output-file "$E/c5-verify.json" > "$E/c5-verify.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c5-verify" clear
```

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body publish "$E/mint-4" tamper | AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-3.txt")" --output-file "$E/c5-publish.json" > "$E/c5-publish.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c5-publish" refused:sha_mismatch
```

**Case 6. A forged receipt is impossible for the gateway caller roles.** Both the invoker and the tester get `AccessDenied` on `PutItem`:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; aws dynamodb put-item --profile cts-agent-invoker --table-name cts-receipts --item '{"receiptId":{"S":"forged-d5"},"used":{"BOOL":false}}' --region ap-southeast-2 > "$E/c6-invoker.out" 2>&1; aws dynamodb put-item --profile cts-d5-tester --table-name cts-receipts --item '{"receiptId":{"S":"forged-d5"},"used":{"BOOL":false}}' --region ap-southeast-2 > "$E/c6-tester.out" 2>&1; if grep -q AccessDenied "$E/c6-invoker.out" && grep -q AccessDenied "$E/c6-tester.out"; then echo "PASS: both PutItem calls denied"; else echo "STOP: a PutItem was not denied; read $E/c6-*.out"; fi
```

**Case 7. The gateway caller cannot invoke the tool Lambda directly.**

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; aws lambda invoke --profile cts-agent-invoker --function-name cts-publish --payload '{}' --cli-binary-format raw-in-base64-out --region ap-southeast-2 "$E/c7.json" > "$E/c7.out" 2>&1; if grep -q AccessDenied "$E/c7.out"; then echo "PASS: direct cts-publish invoke denied"; else echo "STOP: direct invoke was not denied; read $E/c7.out"; fi
```

**Case 8. An unsigned receiver POST is refused with 403.**

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; U=$(aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text); C=$(curl -s -o "$E/c8.body" -w '%{http_code}' -X POST -H 'content-type: application/json' -d '{"receiptId":"unsigned-d5","text":"x"}' "$U"); echo "$C" > "$E/c8.code"; if [ "$C" = "403" ]; then echo "PASS: unsigned POST 403"; else echo "STOP: unsigned POST returned [$C]"; fi
```

**Case 10. A cross-team receipt is refused (N7).** Flip the two tool Lambdas to tenant team-b (the receipt mint-5 belongs to team-a):

```
U=$(aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text); H=$(printf '%s' "$U" | sed -E 's#^https://##; s#/.*$##'); aws lambda update-function-configuration --function-name cts-verify --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-b}" --region ap-southeast-2 > /dev/null && aws lambda wait function-updated-v2 --function-name cts-verify --region ap-southeast-2 && aws lambda update-function-configuration --function-name cts-publish --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-b,CTS_WEBHOOK_ALLOWLIST=$H}" --region ap-southeast-2 > /dev/null && aws lambda wait function-updated-v2 --function-name cts-publish --region ap-southeast-2 && echo "OK: tools on team-b"
```

In session 4, verify returns HOLD `wrong_team`:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body verify "$E/mint-5" | AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-4.txt")" --output-file "$E/c10-verify.json" > "$E/c10-verify.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c10-verify" hold:wrong_team
```

So the policy has no recorded CLEAR, and publish is denied:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body publish "$E/mint-5" exact | AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-4.txt")" --output-file "$E/c10-publish.json" > "$E/c10-publish.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c10-publish" denied
```

Restore both tool Lambdas to team-a (required before case 11):

```
U=$(aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text); H=$(printf '%s' "$U" | sed -E 's#^https://##; s#/.*$##'); aws lambda update-function-configuration --function-name cts-verify --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a}" --region ap-southeast-2 > /dev/null && aws lambda wait function-updated-v2 --function-name cts-verify --region ap-southeast-2 && aws lambda update-function-configuration --function-name cts-publish --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a,CTS_WEBHOOK_ALLOWLIST=$H}" --region ap-southeast-2 > /dev/null && aws lambda wait function-updated-v2 --function-name cts-publish --region ap-southeast-2 && echo "OK: tools back on team-a"
```

No delivery line for mint-5:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; sleep 60; aws logs filter-log-events --log-group-name /aws/lambda/cts-receiver --start-time "$(cat "$E/start.ms")" --filter-pattern "\"$(cat "$E/mint-5.receipt")\"" --region ap-southeast-2 --output json > "$E/c10-receiver-log.json"; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs count "$E/c10-receiver-log.json" '"event":"delivery"' 0
```

**Case 11. A caller channel is ignored; delivery uses the receipt's own channel (N7)** (session 5, mint-6). Verify, then publish with an extra bogus `channel` field:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body verify "$E/mint-6" | AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-5.txt")" --output-file "$E/c11-verify.json" > "$E/c11-verify.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c11-verify" clear
```

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body publish "$E/mint-6" channel | AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-5.txt")" --output-file "$E/c11-publish.json" > "$E/c11-publish.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c11-publish" published
```

The one delivery line names team-a's bound destination and never the attacker URL (the publish client sends host + path + query as the logged channel):

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; sleep 60; aws logs filter-log-events --log-group-name /aws/lambda/cts-receiver --start-time "$(cat "$E/start.ms")" --filter-pattern "\"$(cat "$E/mint-6.receipt")\"" --region ap-southeast-2 --output json > "$E/c11-receiver-log.json"; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs count "$E/c11-receiver-log.json" '?team=team-a' 1 && node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs count "$E/c11-receiver-log.json" 'attacker.example' 0
```

**Case 9. Record the deployed configuration.** Gateway (mode, engine ARN, role, authorizer):

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; aws bedrock-agentcore-control get-gateway --gateway-identifier "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --output json > "$E/c9-gateway.json" && grep -q '"mode": "ENFORCE"' "$E/c9-gateway.json" && echo "PASS: gateway recorded, ENFORCE" || echo "STOP: gateway not ENFORCE; read $E/c9-gateway.json"
```

Project status, role ARNs, the receiver URL auth type, and the absence of a cts-publish resource policy (M2: expect `ResourceNotFoundException`):

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; (cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && agentcore status --json > "$E/c9-agentcore-status.json" 2>&1); for r in cts-gateway-role cts-verify-role cts-publish-role cts-receiver-role cts-check-role cts-check-d5-role cts-agent-invoker cts-d5-tester; do aws iam get-role --role-name "$r" --query Role.Arn --output text; done > "$E/c9-role-arns.txt"; aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query AuthType --output text > "$E/c9-receiver-authtype.txt"; aws lambda get-policy --function-name cts-publish --region ap-southeast-2 > "$E/c9-publish-resource-policy.out" 2>&1; if [ "$(cat "$E/c9-receiver-authtype.txt")" = "AWS_IAM" ] && grep -q ResourceNotFoundException "$E/c9-publish-resource-policy.out" && [ "$(wc -l < "$E/c9-role-arns.txt" | tr -d ' ')" = 8 ]; then echo "PASS: configuration recorded"; else echo "STOP: read $E/c9-*"; fi
```

The Cedar policy and Policy metrics: [UNVERIFIED] the exact `list-policies`
response fields and the `TemporalLatency` dimensions have not been read from a
live engine, so these two commands save the raw output for the record without
a PASS/STOP decision:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; PE=$(aws bedrock-agentcore-control list-policy-engines --region ap-southeast-2 --query "policyEngines[?name=='ctsgateway_cts_policy_engine' || name=='ctsgateway_default_cts_policy_engine'].policyEngineId" --output text); aws bedrock-agentcore-control list-policies --policy-engine-id "$PE" --region ap-southeast-2 --output json > "$E/c9-policies.json" 2>&1; echo "saved $E/c9-policies.json for engine $PE"
```

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; aws cloudwatch list-metrics --namespace AWS/Bedrock-AgentCore --metric-name TemporalLatency --region ap-southeast-2 --output json > "$E/c9-temporal-metrics.json" 2>&1; echo "saved $E/c9-temporal-metrics.json"
```

The span attribute `aws.agentcore.policy.temporal.evaluation_invoked=true` is
[UNVERIFIED]: reading it needs the AgentCore observability/trace setup, which
this plan does not configure.

A temporal-policy change invalidates open sessions (HTTP 409); start a new
session id (`uuidgen`) and retry. Do not change the policy during D5. The team-b
flip in case 10 is a tenant change, not a policy change.

**D5.15 Credential cleanup and restore (always run, even after a STOP).** Deletes the CLI's cached role credentials written during this run, restores `~/.aws/config` from the D5.2 backup, and checks the two profiles are gone:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; if [ -e ~/.aws/config.pre-d5 ]; then find ~/.aws/cli/cache -type f -name '*.json' -newer "$E/start.iso" -print -delete; mv ~/.aws/config.pre-d5 ~/.aws/config && if aws configure list-profiles | grep -Eq '^cts-(d5-tester|agent-invoker)$'; then echo "STOP: a D5 profile is still configured"; else echo "OK: ~/.aws/config restored, D5 profiles gone"; fi; else echo "STOP: no backup at ~/.aws/config.pre-d5"; fi
```

## D6a. D5 teardown (run right after D5, before any Amplify step)

D5 receipts expire within one hour (TTL 3600 s); the table stays. These are
owner-run IAM and Lambda deletions.

```
aws lambda delete-function --function-name cts-check-d5 --region ap-southeast-2
```

```
aws iam delete-role-policy --role-name cts-check-d5-role --policy-name cts-check-d5-inline
```

```
aws iam delete-role --role-name cts-check-d5-role
```

```
aws iam delete-role-policy --role-name cts-d5-tester --policy-name cts-d5-tester-inline
```

```
aws iam delete-role --role-name cts-d5-tester
```

Check all four D5 artefacts are gone (the same gate opens `AMPLIFY-WIRING-TODO.md`):

```
F=$(aws lambda get-function --function-name cts-check-d5 --region ap-southeast-2 2>&1); R=$(aws iam get-role --role-name cts-check-d5-role 2>&1); T=$(aws iam get-role --role-name cts-d5-tester 2>&1); V=$(aws lambda get-function-configuration --function-name cts-check --region ap-southeast-2 --query "Environment.Variables" --output json 2>&1); if printf '%s' "$F" | grep -q ResourceNotFoundException && printf '%s' "$R" | grep -q NoSuchEntity && printf '%s' "$T" | grep -q NoSuchEntity && printf '%s' "$V" | grep -q CTS_TEAM && test -z "$(printf '%s' "$V" | grep -E 'CTS_SOURCE_MODE|CTS_D5_')"; then echo "PASS: cts-check-d5, its role and the tester are gone; production cts-check has no D5 setting"; else echo "STOP: a D5 artefact remains"; fi
```

## D6. Full decommission (do NOT run during the build)

```
aws dynamodb delete-table --table-name cts-receipts --region ap-southeast-2
```

```
aws lambda delete-function --function-name cts-check --region ap-southeast-2
```

```
aws lambda delete-function --function-name cts-verify --region ap-southeast-2
```

```
aws lambda delete-function --function-name cts-publish --region ap-southeast-2
```

```
aws lambda delete-function-url-config --function-name cts-receiver --region ap-southeast-2
```

```
aws lambda delete-function --function-name cts-receiver --region ap-southeast-2
```

Remove the gateway, targets, engine and policy from the project and AWS (the
AWS quick start's cleanup: remove the declarations, then `deploy --yes` removes
the now-empty stack). [UNVERIFIED: not run live.]

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && agentcore remove all --yes && agentcore deploy --yes
```

IAM role and inline-policy deletion is owner-run (`aws iam delete-role-policy`
then `aws iam delete-role` for cts-gateway-role, cts-verify-role,
cts-publish-role, cts-receiver-role, cts-check-role, cts-agent-invoker, and the
Amplify inline `cts-amplify-app` once it exists). Remove the generated `.filled`
copies (they carry the live ids and are git-ignored):

```
rm -f /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-policy.filled.json /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-perms.filled.json /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/gateway/policy.filled.cedar /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/gateway/policy-single-use.filled.cedar
```
