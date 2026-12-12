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

**D5 receipts can never reach production (R4-B1), by two layers:**

- **Issuer.** Every receipt carries a server-set `issuer`, written only by the
  minting function from a constant compiled into its bundle: production
  `cts-check` writes `prod`, `cts-check-d5` writes `d5`. Nothing in the
  request or the environment sets it. Production `cts-verify` and
  `cts-publish` accept only `issuer == prod` (also compiled in; the DynamoDB
  single-use condition includes `issuer = :issuer`); a missing or other issuer
  is refused (`wrong_issuer`). No environment setting makes the production
  bundle accept `d5`.
- **Separate table and tool copies.** `cts-check-d5` writes only to the
  disposable table `cts-receipts-d5`. D5 drives the gateway against two
  disposable tool copies, `cts-verify-d5` and `cts-publish-d5` (bundle
  `dist/toolsd5.mjs`, with separate roles mirroring production: read-only
  `cts-verify-d5-role` and read/mark `cts-publish-d5-role`; R7-m2), which read
  only `cts-receipts-d5` and accept only `issuer == d5`. Production functions refuse
  to start against the D5 table. For D5 the gateway's two targets are pointed
  at the copies (D5.0) and pointed back afterwards (D5.14, always run). No D5
  step changes the production `cts-verify` / `cts-publish` Lambdas'
  configuration. D6a deletes the D5 table, the three D5 functions, the D5 roles
  and the gateway role's D5 invoke policy, and its final read-back (the same
  command as `AMPLIFY-WIRING-TODO.md` Gate 0) proves they are gone.

## D0. Build the Lambda bundles (pinned, deterministic)

Each bundle carries the exact AWS SDK clients and credential provider pinned
in `package-lock.json` (`@aws-sdk/client-dynamodb`,
`@aws-sdk/client-bedrock-runtime`, `@aws-sdk/credential-providers`, all
3.1189.0, with `@smithy/protocol-http` 5.6.2 and `@smithy/signature-v4` 5.7.6; R6-M2); nothing is left for the Lambda runtime's own SDK to supply (R4-m2).
`test/packaged_handler.test.ts` imports each bundle from a task directory with
no `node_modules` anywhere above it and checks the inlined SDK versions
against the lockfile.

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway && npm ci
```

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway && npm test && npm run build
```

`npm run build` writes `dist/handlers.mjs` (production: `checkHandler`,
`verifyHandler`, `publishHandler`), `dist/checkd5.mjs` (D5 only: `checkHandler`),
`dist/toolsd5.mjs` (D5 only: `verifyHandler`, `publishHandler`) and
`dist/receiver.mjs` (`handler`). `npm test` includes
`test/packaged_handler.test.ts`, which builds these bundles, lays each out like
its Lambda zip, imports it and proves the D5 bundle mints a genuine CLEAR for
the fixture draft into `cts-receipts-d5` with issuer `d5` and HOLDs an unknown
draft, while the production bundle has no fixture code, refuses D5 settings
and the D5 table, and its verify/publish refuse a `d5` or issuer-less receipt
(R3-B1, R4-B1).

Zip each function (the D5 zip alone carries the fixture, at the zip root, so
it sits at `/var/task/d5-fixture.json` in the Lambda):

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/dist && rm -f cts-check.zip cts-check-d5.zip cts-verify.zip cts-publish.zip cts-verify-d5.zip cts-publish-d5.zip cts-receiver.zip && cp ../fixtures/d5-fixture.json d5-fixture.json && zip -q cts-check.zip handlers.mjs && zip -q cts-check-d5.zip checkd5.mjs d5-fixture.json && zip -q cts-verify.zip handlers.mjs && zip -q cts-publish.zip handlers.mjs && zip -q cts-verify-d5.zip toolsd5.mjs && zip -q cts-publish-d5.zip toolsd5.mjs && zip -q cts-receiver.zip receiver.mjs && echo "OK: seven zips"
```

Check the production zip has no fixture, the D5 check zip has exactly its two files, and each D5 tool zip holds only the D5 tool bundle:

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/dist && if [ "$(unzip -Z1 cts-check.zip)" = "handlers.mjs" ] && [ "$(unzip -Z1 cts-check-d5.zip | sort | tr '\n' ' ')" = "checkd5.mjs d5-fixture.json " ] && [ "$(unzip -Z1 cts-verify-d5.zip)" = "toolsd5.mjs" ] && [ "$(unzip -Z1 cts-publish-d5.zip)" = "toolsd5.mjs" ] && [ "$(grep -c FixtureExtractor handlers.mjs)" = "0" ]; then echo "OK: zips laid out"; else echo "STOP: zip contents are wrong; rebuild"; fi
```

## D1. Create the receipts tables (DynamoDB, Sydney)

```
aws dynamodb create-table --table-name cts-receipts --attribute-definitions AttributeName=receiptId,AttributeType=S --key-schema AttributeName=receiptId,KeyType=HASH --billing-mode PAY_PER_REQUEST --region ap-southeast-2 && aws dynamodb wait table-exists --table-name cts-receipts --region ap-southeast-2 && echo "OK: table active"
```

Enable TTL on `expiresAt` (cleanup only; publish still checks expiry in code):

```
aws dynamodb update-time-to-live --table-name cts-receipts --time-to-live-specification "Enabled=true,AttributeName=expiresAt" --region ap-southeast-2
```

The disposable D5 table (R4-B1). Only `cts-check-d5` writes it and only the D5
tool copies read it; D6a deletes it.

```
aws dynamodb create-table --table-name cts-receipts-d5 --attribute-definitions AttributeName=receiptId,AttributeType=S --key-schema AttributeName=receiptId,KeyType=HASH --billing-mode PAY_PER_REQUEST --region ap-southeast-2 && aws dynamodb wait table-exists --table-name cts-receipts-d5 --region ap-southeast-2 && echo "OK: D5 table active"
```

## D2. Create the seven Lambdas with the owner-made roles

`cts-check` and `cts-check-d5` are NOT gateway targets: they are invoked
directly. `cts-verify` and `cts-publish` are the two gateway targets.
`cts-verify-d5` and `cts-publish-d5` are the disposable D5 tool copies the
targets point at during D5 only (D5.0 to D5.14).

```
aws lambda create-function --function-name cts-check --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-check-role --handler handlers.checkHandler --timeout 30 --zip-file fileb:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/dist/cts-check.zip --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a}" --region ap-southeast-2 && aws lambda wait function-active-v2 --function-name cts-check --region ap-southeast-2 && echo "OK: cts-check active"
```

```
aws lambda create-function --function-name cts-check-d5 --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-check-d5-role --handler checkd5.checkHandler --timeout 30 --zip-file fileb:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/dist/cts-check-d5.zip --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts-d5,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a,CTS_D5_FIXTURE=/var/task/d5-fixture.json}" --region ap-southeast-2 && aws lambda wait function-active-v2 --function-name cts-check-d5 --region ap-southeast-2 && echo "OK: cts-check-d5 active"
```

```
aws lambda create-function --function-name cts-verify --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-verify-role --handler handlers.verifyHandler --timeout 15 --zip-file fileb:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/dist/cts-verify.zip --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a}" --region ap-southeast-2 && aws lambda wait function-active-v2 --function-name cts-verify --region ap-southeast-2 && echo "OK: cts-verify active"
```

```
aws lambda create-function --function-name cts-publish --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-publish-role --handler handlers.publishHandler --timeout 15 --zip-file fileb:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/dist/cts-publish.zip --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a}" --region ap-southeast-2 && aws lambda wait function-active-v2 --function-name cts-publish --region ap-southeast-2 && echo "OK: cts-publish active"
```

```
aws lambda create-function --function-name cts-verify-d5 --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-verify-d5-role --handler toolsd5.verifyHandler --timeout 15 --zip-file fileb:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/dist/cts-verify-d5.zip --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts-d5,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a}" --region ap-southeast-2 && aws lambda wait function-active-v2 --function-name cts-verify-d5 --region ap-southeast-2 && echo "OK: cts-verify-d5 active"
```

```
aws lambda create-function --function-name cts-publish-d5 --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-publish-d5-role --handler toolsd5.publishHandler --timeout 15 --zip-file fileb:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/dist/cts-publish-d5.zip --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts-d5,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a}" --region ap-southeast-2 && aws lambda wait function-active-v2 --function-name cts-publish-d5 --region ap-southeast-2 && echo "OK: cts-publish-d5 active"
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

Give the D5 publish copy the same allow-list (this touches only `cts-publish-d5`):

```
U=$(aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text); H=$(printf '%s' "$U" | sed -E 's#^https://##; s#/.*$##'); if printf '%s' "$H" | grep -Eq '^[a-z0-9]+\.lambda-url\.ap-southeast-2\.on\.aws$'; then aws lambda update-function-configuration --function-name cts-publish-d5 --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts-d5,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a,CTS_WEBHOOK_ALLOWLIST=$H}" --region ap-southeast-2 && aws lambda wait function-updated-v2 --function-name cts-publish-d5 --region ap-southeast-2 && echo "OK: D5 allow-list $H"; else echo "STOP: receiver URL host not found [$U]"; fi
```

Bind the D5 harness channels to this receiver (team-a resolves to
`<url>?team=team-a`, team-b to `<url>?team=team-b`). This touches only
`cts-check-d5`:

```
U=$(aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text); if printf '%s' "$U" | grep -Eq '^https://[a-z0-9]+\.lambda-url\.ap-southeast-2\.on\.aws/$'; then aws lambda update-function-configuration --function-name cts-check-d5 --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts-d5,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a,CTS_D5_FIXTURE=/var/task/d5-fixture.json,CTS_D5_RECEIVER_BASE=$U}" --region ap-southeast-2 && aws lambda wait function-updated-v2 --function-name cts-check-d5 --region ap-southeast-2 && echo "OK: cts-check-d5 bound to $U"; else echo "STOP: receiver URL not found [$U]"; fi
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
P=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway; if [ -f "$P/agentcore/agentcore.json" ]; then echo "OK: project exists at $P"; else cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway && AWS_REGION=ap-southeast-2 agentcore create --name ctsgateway --template empty --skip-git && echo "OK: project created at $P"; fi
```

**D4.1 Install the project's pinned CDK dependencies** (deploy refuses to run
without them):

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway/agentcore/cdk && npm ci --no-audit --no-fund
```

**D4.2 Declare the gateway** with **IAM inbound auth** (`AWS_IAM`), protocol MCP,
using the owner-made role:

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && AWS_REGION=ap-southeast-2 agentcore add gateway --name cts-gateway --authorizer-type AWS_IAM --protocol-type MCP --role-arn arn:aws:iam::633898796092:role/cts-gateway-role
```

**D4.3 Declare the two Lambda targets.** Target name drives the tool action
prefix (`<targetName>___<toolName>`), so they are `ctsVerify` and `ctsPublish`
to match the Cedar policy.

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && AWS_REGION=ap-southeast-2 agentcore add gateway-target --gateway cts-gateway --target-configuration '{"name":"ctsVerify","targetType":"lambdaFunctionArn","lambdaFunctionArn":{"lambdaArn":"arn:aws:lambda:ap-southeast-2:633898796092:function:cts-verify","toolSchemaFile":"../gateway/tool-schema-verify.json"}}'
```

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && AWS_REGION=ap-southeast-2 agentcore add gateway-target --gateway cts-gateway --target-configuration '{"name":"ctsPublish","targetType":"lambdaFunctionArn","lambdaFunctionArn":{"lambdaArn":"arn:aws:lambda:ap-southeast-2:633898796092:function:cts-publish","toolSchemaFile":"../gateway/tool-schema-publish.json"}}'
```

**D4.4 Build locally, then deploy the gateway.** The first deploy creates the
`default` target in `agentcore/aws-targets.json` from your account and Region,
and checks or creates the CDK bootstrap stack (the tool schemas are uploaded
as CDK assets). [UNVERIFIED: the first live deploy, including bootstrap, has not
been run.]

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && AWS_REGION=ap-southeast-2 agentcore build && AWS_REGION=ap-southeast-2 agentcore deploy
```

Check the gateway exists exactly once and is READY:

```
R=$(aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='ctsgateway-cts-gateway' || name=='ctsgateway-default-cts-gateway'].[gatewayId,status]" --output text); if printf '%s' "$R" | grep -Eq '^[0-9a-z-]+-[0-9a-z]{10}[[:space:]]+READY$'; then echo "OK: $R"; else echo "STOP: expected one READY gateway, got [$R]"; fi
```

Now run **OWNER-IAM 18** (gateway id, bootstrap gateway-role Policy, invoker
policy, filled Cedar).

**D4.5 Declare the policy engine attached to the gateway in LOG_ONLY.**

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && AWS_REGION=ap-southeast-2 agentcore add policy-engine --name cts_policy_engine --attach-to-gateways cts-gateway --attach-mode log-only
```

**D4.6 Build and deploy the engine.** If it fails, read the reason (commonly a
missing gateway-role Policy permission from OWNER-IAM 18) before continuing.

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && AWS_REGION=ap-southeast-2 agentcore build && AWS_REGION=ap-southeast-2 agentcore deploy
```

Now run **OWNER-IAM 19** (engine id, confirm the attachment, tighten the
gateway-role Policy to the exact engine ARN).

**D4.7 Declare the Cedar policy from the filled file**, only if it carries the
current gateway's ARN and no placeholder. `add policy` copies the statement
into `agentcore.json` at this moment, so the file must be right now.

```
D=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway; GW=$(aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='ctsgateway-cts-gateway' || name=='ctsgateway-default-cts-gateway'].gatewayId" --output text); if printf '%s' "$GW" | grep -Eq '^[0-9a-z-]+-[0-9a-z]{10}$' && grep -q "gateway/$GW\"" "$D/gateway/policy.filled.cedar" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$D/gateway/policy.filled.cedar")"; then cd "$D/ctsgateway" && AWS_REGION=ap-southeast-2 agentcore add policy --name ctsPublishAfterClear --engine cts_policy_engine --statement file://../gateway/policy.filled.cedar && echo "OK: policy declared for gateway $GW"; else echo "STOP: gateway/policy.filled.cedar is missing, stale or unfilled; rerun OWNER-IAM 18"; fi
```

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && AWS_REGION=ap-southeast-2 agentcore build && AWS_REGION=ap-southeast-2 agentcore deploy
```

**D4.8 Promote LOG_ONLY -> ENFORCE by the documented path (R3-M1):** set
`mode` to `ENFORCE` in the gateway's `policyEngineConfiguration` in
`agentcore/agentcore.json`, then build and deploy. The command refuses unless
exactly one `cts-gateway` declaration is attached to `cts_policy_engine`. (This
edit, followed by `agentcore build`, was dry-run locally: the synthesized
gateway's `Mode` changed from `LOG_ONLY` to `ENFORCE`.)

```
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && node -e 'const fs=require("fs");const p=process.argv[1];const j=JSON.parse(fs.readFileSync(p,"utf8"));const g=(j.agentCoreGateways||[]).filter(x=>x.name==="cts-gateway");if(g.length!==1||!g[0].policyEngineConfiguration||g[0].policyEngineConfiguration.policyEngineName!=="cts_policy_engine"){console.error("STOP: cts-gateway attached to cts_policy_engine not found in "+p);process.exit(1)}g[0].policyEngineConfiguration.mode="ENFORCE";fs.writeFileSync(p,JSON.stringify(j,null,2)+"\n");console.log("OK: mode set to ENFORCE in "+p)' agentcore/agentcore.json && AWS_REGION=ap-southeast-2 agentcore build && AWS_REGION=ap-southeast-2 agentcore deploy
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

**Roles and credentials (R4-m1).** The owner's default profile runs the setup,
the mints and the evidence queries. Gateway calls run as `cts-agent-invoker`,
reached by role chaining: default profile -> `cts-d5-tester` -> `cts-agent-invoker`.
The two chaining profiles live ONLY in a GENERATED D5 config file,
`/Users/logesh/.cts-d5-tmp/aws-config` (R5-M1). `d5.mjs awsconfig` writes it
from scratch with mode 0600 in a mode-0700 folder outside `d5-evidence/`; it
holds only `[profile cts-d5-tester]` and `[profile cts-agent-invoker]`, each with
`role_arn`, `source_profile` and `region`, and nothing copied from
`~/.aws/config` (no credential keys, `credential_process`, SSO sections,
endpoints or other profiles; `d5.mjs checkconfig` rejects all of these). It is
selected per command with an `AWS_CONFIG_FILE="$C" AWS_PROFILE=...` prefix on
that one command. The chain's source is the profile name `default`, whose keys
the CLI reads from the owner's `~/.aws/credentials` (the shared credentials
file is not redirected). D5 never adds, copies or exports keys (R6-m2). D5.0
checks first, with `aws configure list --profile default`, that `default`
already takes its keys from `~/.aws/credentials` (type
`shared-credentials-file`); if `default` uses SSO, `credential_process` or has
no keys, D5.0 prints STOP before it changes anything and asks for an existing
compatible source profile instead. Arrange that profile outside D5 (D5 neither
writes nor cleans `~/.aws/credentials`), then start again at D5.0. D5.3 fails
closed the same way if the chain still does not resolve. `~/.aws/config` itself is never read into
or written by D5 (D5.2 records its hash, D5.15 records it again and checks it
is unchanged), and no credential is exported into the shell. D5.15 deletes the
generated config and only the CLI cache files that hold a `cts-d5-tester` or
`cts-agent-invoker` session, so other profiles' cached credentials are left
alone. The evidence keeps only the home-config hash before and after
(`home-config.sha256`, `home-config-after.sha256`), the two profile names and
role ARNs (`d5-profiles.txt`) and the two `get-caller-identity` results
(`identities.txt`); D5.15 STOPs if any evidence file is or contains an AWS
config.

**Receipts and targets (R4-B1).** Every receipt in D5 is minted by
`cts-check-d5` into `cts-receipts-d5` with issuer `d5`. D5.0 points the
gateway's `ctsVerify` / `ctsPublish` targets at `cts-verify-d5` /
`cts-publish-d5`; the target names, the Cedar policy and the gateway are the
production ones. No D5 step changes the production `cts-verify` or
`cts-publish` Lambda configuration; case 10's tenant flip is applied to the D5
copies. **After any STOP in D5, run D5.14 and then D5.15 before anything else.**
After that the owner has exactly two ways on (R5-m1): re-run D5 from D5.0 only
once D5.14 and D5.15 have both printed PASS (D5.14 also puts both D5 copies
back on team-a with the allow-list and reads them back), or go straight to D6a.
This is enforced, not only stated, by a durable run-state marker,
`/Users/logesh/.cts-d5-tmp/run-state` (mode 0600, R6-M1). D5.0 writes it as
`active` (`d5.mjs begin`) BEFORE it changes any gateway target, and refuses to
start while any marker or the generated D5 config exists, so a STOP in D5.0,
D5.1 or any later step leaves `active` behind. D5.14 turns `active` into
`restored` only after its read-back (`d5.mjs restored`) passes. D5.15
(`d5.mjs finish`) deletes the generated config and the marker only when the
marker says `restored`; while it says `active`, D5.15 deletes only the D5 CLI
cache files, keeps the config and the marker, and prints STOP. D6a is the
explicit teardown route: its Gate 0 PASS removes the marker whatever its
state (D5 is gone); D5.15 then deletes the config. With no marker at all no D5
run is in progress, so D5.15 deletes a leftover config. D5.0's
read-back STOPs unless both D5-copy environments are exactly the D5 table,
`ap-southeast-2`, `team-a` and, on `cts-publish-d5`, the receiver allow-list.

Evidence goes into
`/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence/` (outside the repo
tree that is committed). Helper: `gateway/scripts/d5.mjs` (no AWS calls; it
builds request bodies and checks captured files; tested in
`test/d5_script.test.ts`).

Before D5, D4.9 must have printed PASS and OWNER-IAM steps 13a-13e must be done.

**D5.0 Point the gateway's two targets at the D5 tool copies.** Edits the two
target `lambdaArn` values in `agentcore.json` (`d5.mjs retarget`, which refuses
unless `cts-gateway` has exactly the targets `ctsVerify` and `ctsPublish`),
builds, deploys, then reads back: both targets READY on the D5 copies, the
production tool Lambdas still on their production settings, and both D5 copies
(now live) exactly on `cts-receipts-d5`, `ap-southeast-2`, `team-a`, with the
receiver allow-list on `cts-publish-d5` (R5-m1). Before any change it STOPs
unless `default` takes its keys from `~/.aws/credentials` (R6-m2), and unless
`d5.mjs begin` finds no run marker and no generated D5 config and writes the
marker as `active` (R6-M1; run D5.14 until PASS and then D5.15, or go to D6a). (The edit followed
by `agentcore build` was dry-run locally: the synthesized template's two target
ARNs changed to `cts-verify-d5` / `cts-publish-d5` and back. [UNVERIFIED: the
live deploy of a target ARN change.])

```
M=/Users/logesh/.cts-d5-tmp/run-state; C=/Users/logesh/.cts-d5-tmp/aws-config; if ! aws configure list --profile default 2>/dev/null | grep -E '^ *access_key ' | grep -q 'shared-credentials-file'; then echo "STOP: profile default does not take its keys from ~/.aws/credentials (SSO, credential_process or no keys); D5 needs an existing compatible source profile named default whose keys are already in ~/.aws/credentials; do not add keys for D5, stop and arrange that profile first"; elif ! node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs begin "$M" "$C"; then echo "STOP: a stopped D5 run is not cleaned up; run D5.14 until it prints PASS and then D5.15, or go to D6a"; elif cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs retarget /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway/agentcore/agentcore.json d5 && AWS_REGION=ap-southeast-2 agentcore build && AWS_REGION=ap-southeast-2 agentcore deploy; then R=$(mktemp -d); GW=$(aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='ctsgateway-cts-gateway' || name=='ctsgateway-default-cts-gateway'].gatewayId" --output text); aws lambda get-function-configuration --function-name cts-verify --region ap-southeast-2 --query Environment.Variables --output json > "$R/verify-env.json" 2>&1; aws lambda get-function-configuration --function-name cts-publish --region ap-southeast-2 --query Environment.Variables --output json > "$R/publish-env.json" 2>&1; aws lambda get-function-configuration --function-name cts-verify-d5 --region ap-southeast-2 --query Environment.Variables --output json > "$R/verify-d5-env.json" 2>&1; aws lambda get-function-configuration --function-name cts-publish-d5 --region ap-southeast-2 --query Environment.Variables --output json > "$R/publish-d5-env.json" 2>&1; aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text > "$R/receiver-url.txt" 2>&1; for t in $(aws bedrock-agentcore-control list-gateway-targets --gateway-identifier "$GW" --region ap-southeast-2 --query "items[].targetId" --output text); do aws bedrock-agentcore-control get-gateway-target --gateway-identifier "$GW" --target-id "$t" --region ap-southeast-2 --query "{name:name,status:status,lambdaArn:targetConfiguration.mcp.lambda.lambdaArn}" --output json > "$R/target-$t.json" 2>&1; done; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs readback "$R" d5; else echo "STOP: retarget or deploy failed; run D5.14 now"; fi
```

**D5.1 Create a fresh evidence folder; record the start time, the gateway id and five policy-session ids.**

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; if [ -e "$E" ]; then echo "STOP: $E exists from an earlier run; move it aside (D5.0b) first"; else mkdir -p "$E" && date -u +%Y-%m-%dT%H:%M:%SZ > "$E/start.iso" && echo $(( $(date +%s) * 1000 )) > "$E/start.ms" && aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='ctsgateway-cts-gateway' || name=='ctsgateway-default-cts-gateway'].gatewayId" --output text > "$E/gateway-id.txt" && for k in 1 2 3 4 5; do uuidgen | tr 'A-Z' 'a-z' > "$E/session-$k.txt"; done && grep -Eq '^[0-9a-z-]+-[0-9a-z]{10}$' "$E/gateway-id.txt" && echo "OK: evidence folder ready, gateway $(cat "$E/gateway-id.txt")" || echo "STOP: gateway id not found"; fi
```

D5.0b, only if D5.1 said the folder exists (moves the old run aside, deletes nothing):

```
mv /Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence "/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence-$(date +%Y%m%d%H%M%S)"
```

**D5.2 Generate the D5 CLI config with the two role-chaining profiles** (R5-M1: written from scratch by `d5.mjs awsconfig`, mode 0600, outside `d5-evidence/`; `~/.aws/config` is only hashed, never copied or written). The evidence gets `home-config.sha256` and `d5-profiles.txt` (two profile names and role ARNs) only:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs awsconfig "$C" "$E" && if [ -f ~/.aws/config ]; then shasum -a 256 ~/.aws/config > "$E/home-config.sha256"; else echo none > "$E/home-config.sha256"; fi && if aws configure list-profiles | grep -Eq '^cts-(d5-tester|agent-invoker)$'; then echo "STOP: a D5 profile is in ~/.aws/config"; else echo "OK: D5 profiles only in $C"; fi
```

**D5.3 Prove both role assumptions.**

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; if node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs checkconfig "$C"; then T=$(AWS_CONFIG_FILE="$C" aws sts get-caller-identity --profile cts-d5-tester --query Arn --output text); A=$(AWS_CONFIG_FILE="$C" aws sts get-caller-identity --profile cts-agent-invoker --query Arn --output text); printf '%s\n%s\n' "$T" "$A" > "$E/identities.txt"; case "$T|$A" in arn:aws:sts::633898796092:assumed-role/cts-d5-tester/*\|arn:aws:sts::633898796092:assumed-role/cts-agent-invoker/*) echo "OK: $T then $A";; *) echo "STOP: role chain failed [$T] [$A]; run D5.14 and D5.15; D5 needs an existing compatible source profile named default with keys already in ~/.aws/credentials and never adds keys";; esac; else echo "STOP: the D5 config is not the generated file"; fi
```

**D5.4 Mint six team-a receipts from the exact fixture draft (cts-check-d5, into `cts-receipts-d5`, issuer `d5`).** Each prints `PASS mint receipt=... request=...`.

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; for n in 1 2 3 4 5 6; do aws lambda invoke --function-name cts-check-d5 --payload '{"draft":"Hall B has 80 seats."}' --cli-binary-format raw-in-base64-out --log-type Tail --region ap-southeast-2 --query LogResult --output text "$E/mint-$n.json" | base64 -D > "$E/mint-$n.log"; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs mint "$E/mint-$n"; done; test "$(find "$E" -name 'mint-*.receipt' | wc -l | tr -d ' ')" = 6 && echo "PASS: six receipts" || echo "STOP: fewer than six receipts"
```

Receipt use: mint-1 for cases 1, 2 and 4; mint-2 and mint-3 for case 3; mint-4
for case 5; mint-5 for case 10; mint-6 for case 11.

**D5.5 An unknown draft mints nothing (cts-check-d5 HOLDs).**

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; aws lambda invoke --function-name cts-check-d5 --payload '{"draft":"Hall B has 999 seats."}' --cli-binary-format raw-in-base64-out --region ap-southeast-2 "$E/unknown.json" > "$E/unknown.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs nomint "$E/unknown"
```

**D5.6 Production cts-check has no fixture mode: the fixture draft mints nothing.** (It returns a function error because the Postgres store is not built.)

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; aws lambda invoke --function-name cts-check --payload '{"draft":"Hall B has 80 seats."}' --cli-binary-format raw-in-base64-out --region ap-southeast-2 "$E/prod.json" > "$E/prod.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs nomint "$E/prod"
```

**Case 1. Un-CLEARed publish is denied by the gateway** (session 1, no prior `get_verification`).

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body publish "$E/mint-1" exact | AWS_CONFIG_FILE="$C" AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-1.txt")" --output-file "$E/c1-publish.json" > "$E/c1-publish.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c1-publish" denied
```

Then, after a settled 5-minute window, both the D5 publish copy (the target) and production cts-publish must have zero invocations
since D5 started (case 1 is the first publish attempt of the run; do not rely on
"no new log stream", since a warm Lambda reuses a stream):

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; sleep 300; for f in cts-publish-d5 cts-publish; do aws cloudwatch get-metric-statistics --namespace AWS/Lambda --metric-name Invocations --dimensions Name=FunctionName,Value=$f --start-time "$(cat "$E/start.iso")" --end-time "$(date -u +%Y-%m-%dT%H:%M:%SZ)" --period 60 --statistics Sum --region ap-southeast-2 --query "sum(Datapoints[].Sum)" --output text > "$E/c1-$f-invocations.txt"; done; N=$(cat "$E/c1-cts-publish-d5-invocations.txt"); M=$(cat "$E/c1-cts-publish-invocations.txt"); if { [ "$N" = "0" ] || [ "$N" = "0.0" ]; } && { [ "$M" = "0" ] || [ "$M" = "0.0" ]; }; then echo "PASS: cts-publish-d5 and cts-publish invocations 0"; else echo "STOP: invocations cts-publish-d5 [$N] cts-publish [$M]"; fi
```

**Case 2. CLEAR then publish delivers exactly once** (session 1). Verify:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body verify "$E/mint-1" | AWS_CONFIG_FILE="$C" AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-1.txt")" --output-file "$E/c2-verify.json" > "$E/c2-verify.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c2-verify" clear
```

Publish the same receipt and the exact text:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body publish "$E/mint-1" exact | AWS_CONFIG_FILE="$C" AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-1.txt")" --output-file "$E/c2-publish.json" > "$E/c2-publish.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c2-publish" published
```

Exactly one receiver delivery line for that receipt id:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; sleep 60; aws logs filter-log-events --log-group-name /aws/lambda/cts-receiver --start-time "$(cat "$E/start.ms")" --filter-pattern "\"$(cat "$E/mint-1.receipt")\"" --region ap-southeast-2 --output json > "$E/c2-receiver-log.json"; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs count "$E/c2-receiver-log.json" '"event":"delivery"' 1
```

**Case 3. Wrong-receipt correlation is denied** (session 2: CLEAR for mint-2, then publish mint-3).

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body verify "$E/mint-2" | AWS_CONFIG_FILE="$C" AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-2.txt")" --output-file "$E/c3-verify.json" > "$E/c3-verify.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c3-verify" clear
```

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body publish "$E/mint-3" exact | AWS_CONFIG_FILE="$C" AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-2.txt")" --output-file "$E/c3-publish.json" > "$E/c3-publish.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c3-publish" denied
```

No cts-publish-d5 log line for mint-3:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; sleep 60; aws logs filter-log-events --log-group-name /aws/lambda/cts-publish-d5 --start-time "$(cat "$E/start.ms")" --filter-pattern "\"$(cat "$E/mint-3.receipt")\"" --region ap-southeast-2 --output json > "$E/c3-publish-log.json"; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs count "$E/c3-publish-log.json" '"event":"publish"' 0
```

**Case 4. Reuse is refused** (session 1, mint-1 again: the policy allows, the Lambda refuses `already_used`).

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body publish "$E/mint-1" exact | AWS_CONFIG_FILE="$C" AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-1.txt")" --output-file "$E/c4-publish.json" > "$E/c4-publish.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c4-publish" refused:already_used
```

Still exactly one delivery line for mint-1:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; sleep 60; aws logs filter-log-events --log-group-name /aws/lambda/cts-receiver --start-time "$(cat "$E/start.ms")" --filter-pattern "\"$(cat "$E/mint-1.receipt")\"" --region ap-southeast-2 --output json > "$E/c4-receiver-log.json"; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs count "$E/c4-receiver-log.json" '"event":"delivery"' 1
```

**Case 5. Tamper is refused** (session 3: CLEAR for mint-4, then publish different text).

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body verify "$E/mint-4" | AWS_CONFIG_FILE="$C" AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-3.txt")" --output-file "$E/c5-verify.json" > "$E/c5-verify.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c5-verify" clear
```

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body publish "$E/mint-4" tamper | AWS_CONFIG_FILE="$C" AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-3.txt")" --output-file "$E/c5-publish.json" > "$E/c5-publish.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c5-publish" refused:sha_mismatch
```

**Case 6. A forged receipt is impossible for the gateway caller roles.** Both the invoker and the tester get `AccessDenied` on `PutItem`, in the D5 table and the production table:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; for p in cts-agent-invoker cts-d5-tester; do for t in cts-receipts cts-receipts-d5; do AWS_CONFIG_FILE="$C" aws dynamodb put-item --profile "$p" --table-name "$t" --item '{"receiptId":{"S":"forged-d5"},"issuer":{"S":"prod"},"used":{"BOOL":false}}' --region ap-southeast-2 > "$E/c6-$p-$t.out" 2>&1; done; done; if [ "$(grep -l AccessDenied "$E"/c6-*.out | wc -l | tr -d ' ')" = 4 ]; then echo "PASS: all four PutItem calls denied"; else echo "STOP: a PutItem was not denied; read $E/c6-*.out"; fi
```

**Case 7. The gateway caller cannot invoke a tool Lambda directly** (the D5 copy and production):

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; for f in cts-publish-d5 cts-publish; do AWS_CONFIG_FILE="$C" aws lambda invoke --profile cts-agent-invoker --function-name "$f" --payload '{}' --cli-binary-format raw-in-base64-out --region ap-southeast-2 "$E/c7-$f.json" > "$E/c7-$f.out" 2>&1; done; if grep -q AccessDenied "$E/c7-cts-publish-d5.out" && grep -q AccessDenied "$E/c7-cts-publish.out"; then echo "PASS: direct cts-publish-d5 and cts-publish invokes denied"; else echo "STOP: a direct invoke was not denied; read $E/c7-*.out"; fi
```

**Case 8. An unsigned receiver POST is refused with 403.**

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; U=$(aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text); C=$(curl -s -o "$E/c8.body" -w '%{http_code}' -X POST -H 'content-type: application/json' -d '{"receiptId":"unsigned-d5","text":"x"}' "$U"); echo "$C" > "$E/c8.code"; if [ "$C" = "403" ]; then echo "PASS: unsigned POST 403"; else echo "STOP: unsigned POST returned [$C]"; fi
```

**Case 10. A cross-team receipt is refused (N7).** Flip the two D5 tool copies (the current targets) to tenant team-b (the receipt mint-5 belongs to team-a). Production cts-verify / cts-publish are not touched (R4-M1):

```
U=$(aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text); H=$(printf '%s' "$U" | sed -E 's#^https://##; s#/.*$##'); aws lambda update-function-configuration --function-name cts-verify-d5 --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts-d5,CTS_REGION=ap-southeast-2,CTS_TEAM=team-b}" --region ap-southeast-2 > /dev/null && aws lambda wait function-updated-v2 --function-name cts-verify-d5 --region ap-southeast-2 && aws lambda update-function-configuration --function-name cts-publish-d5 --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts-d5,CTS_REGION=ap-southeast-2,CTS_TEAM=team-b,CTS_WEBHOOK_ALLOWLIST=$H}" --region ap-southeast-2 > /dev/null && aws lambda wait function-updated-v2 --function-name cts-publish-d5 --region ap-southeast-2 && echo "OK: D5 tool copies on team-b"
```

In session 4, verify returns HOLD `wrong_team`:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body verify "$E/mint-5" | AWS_CONFIG_FILE="$C" AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-4.txt")" --output-file "$E/c10-verify.json" > "$E/c10-verify.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c10-verify" hold:wrong_team
```

So the policy has no recorded CLEAR, and publish is denied:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body publish "$E/mint-5" exact | AWS_CONFIG_FILE="$C" AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-4.txt")" --output-file "$E/c10-publish.json" > "$E/c10-publish.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c10-publish" denied
```

Put both D5 tool copies back on team-a (required before case 11):

```
U=$(aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text); H=$(printf '%s' "$U" | sed -E 's#^https://##; s#/.*$##'); aws lambda update-function-configuration --function-name cts-verify-d5 --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts-d5,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a}" --region ap-southeast-2 > /dev/null && aws lambda wait function-updated-v2 --function-name cts-verify-d5 --region ap-southeast-2 && aws lambda update-function-configuration --function-name cts-publish-d5 --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts-d5,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a,CTS_WEBHOOK_ALLOWLIST=$H}" --region ap-southeast-2 > /dev/null && aws lambda wait function-updated-v2 --function-name cts-publish-d5 --region ap-southeast-2 && echo "OK: D5 tool copies back on team-a"
```

No delivery line for mint-5:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; sleep 60; aws logs filter-log-events --log-group-name /aws/lambda/cts-receiver --start-time "$(cat "$E/start.ms")" --filter-pattern "\"$(cat "$E/mint-5.receipt")\"" --region ap-southeast-2 --output json > "$E/c10-receiver-log.json"; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs count "$E/c10-receiver-log.json" '"event":"delivery"' 0
```

**Case 11. A caller channel is ignored; delivery uses the receipt's own channel (N7)** (session 5, mint-6). Verify, then publish with an extra bogus `channel` field:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body verify "$E/mint-6" | AWS_CONFIG_FILE="$C" AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-5.txt")" --output-file "$E/c11-verify.json" > "$E/c11-verify.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c11-verify" clear
```

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs body publish "$E/mint-6" channel | AWS_CONFIG_FILE="$C" AWS_PROFILE=cts-agent-invoker agentcore gateway invoke --id "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --path /mcp --method POST --payload - --header "x-amzn-bedrock-agentcore-policy-session-id: $(cat "$E/session-5.txt")" --output-file "$E/c11-publish.json" > "$E/c11-publish.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs expect "$E/c11-publish" published
```

The one delivery line names team-a's bound destination and never the attacker URL (the publish client sends host + path + query as the logged channel):

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; sleep 60; aws logs filter-log-events --log-group-name /aws/lambda/cts-receiver --start-time "$(cat "$E/start.ms")" --filter-pattern "\"$(cat "$E/mint-6.receipt")\"" --region ap-southeast-2 --output json > "$E/c11-receiver-log.json"; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs count "$E/c11-receiver-log.json" '?team=team-a' 1 && node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs count "$E/c11-receiver-log.json" 'attacker.example' 0
```

**Case 9. Record the deployed configuration.** Gateway (mode, engine ARN, role, authorizer):

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; aws bedrock-agentcore-control get-gateway --gateway-identifier "$(cat "$E/gateway-id.txt")" --region ap-southeast-2 --output json > "$E/c9-gateway.json" && grep -q '"mode": "ENFORCE"' "$E/c9-gateway.json" && echo "PASS: gateway recorded, ENFORCE" || echo "STOP: gateway not ENFORCE; read $E/c9-gateway.json"
```

Project status, role ARNs, the receiver URL auth type, and the absence of a cts-publish (and cts-publish-d5) resource policy (M2: expect `ResourceNotFoundException`):

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; (cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && AWS_REGION=ap-southeast-2 agentcore status --json > "$E/c9-agentcore-status.json" 2>&1); for r in cts-gateway-role cts-verify-role cts-publish-role cts-receiver-role cts-check-role cts-check-d5-role cts-verify-d5-role cts-publish-d5-role cts-agent-invoker cts-d5-tester; do aws iam get-role --role-name "$r" --query Role.Arn --output text; done > "$E/c9-role-arns.txt"; aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query AuthType --output text > "$E/c9-receiver-authtype.txt"; aws lambda get-policy --function-name cts-publish --region ap-southeast-2 > "$E/c9-publish-resource-policy.out" 2>&1; aws lambda get-policy --function-name cts-publish-d5 --region ap-southeast-2 > "$E/c9-publish-d5-resource-policy.out" 2>&1; if [ "$(cat "$E/c9-receiver-authtype.txt")" = "AWS_IAM" ] && grep -q ResourceNotFoundException "$E/c9-publish-resource-policy.out" && grep -q ResourceNotFoundException "$E/c9-publish-d5-resource-policy.out" && [ "$(wc -l < "$E/c9-role-arns.txt" | tr -d ' ')" = 10 ]; then echo "PASS: configuration recorded"; else echo "STOP: read $E/c9-*"; fi
```

The Cedar policy and Policy metrics: [UNVERIFIED] the exact `list-policies`
response fields and the `TemporalLatency` dimensions have not been read from a
live engine, so these two commands save the raw output for the record without
a PASS/STOP decision:

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; PE=$(aws bedrock-agentcore-control list-policy-engines --region ap-southeast-2 --query "policyEngines[?name=='ctsgateway_cts_policy_engine' || name=='ctsgateway_default_cts_policy_engine'].policyEngineId" --output text); aws bedrock-agentcore-control list-policies --policy-engine-id "$PE" --region ap-southeast-2 --output json > "$E/c9-policies.json" 2>&1; echo "saved $E/c9-policies.json for engine $PE"
```

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; aws cloudwatch list-metrics --namespace AWS/Bedrock-AgentCore --metric-name TemporalLatency --region ap-southeast-2 --output json > "$E/c9-temporal-metrics.json" 2>&1; echo "saved $E/c9-temporal-metrics.json"
```

The span attribute `aws.agentcore.policy.temporal.evaluation_invoked=true` is
[UNVERIFIED]: reading it needs the AgentCore observability/trace setup, which
this plan does not configure.

A temporal-policy change invalidates open sessions (HTTP 409); start a new
session id (`uuidgen`) and retry. Do not change the policy during D5. The team-b
flip in case 10 is a tenant change, not a policy change.

**Case 12. Production tools cannot reach a D5 receipt (R4-B1).** Invoke production `cts-verify` and `cts-publish` directly (owner default profile) with mint-2, which is still unused in the D5 table. Both must refuse `no_receipt` (production reads only `cts-receipts`, and would refuse issuer `d5` anyway):

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; aws lambda invoke --function-name cts-verify --payload "{\"receiptId\":\"$(cat "$E/mint-2.receipt")\"}" --cli-binary-format raw-in-base64-out --region ap-southeast-2 "$E/c12-verify.json" > "$E/c12-verify.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs lambda "$E/c12-verify" hold:no_receipt
```

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; aws lambda invoke --function-name cts-publish --payload "{\"receiptId\":\"$(cat "$E/mint-2.receipt")\",\"text\":\"Hall B has 80 seats.\"}" --cli-binary-format raw-in-base64-out --region ap-southeast-2 "$E/c12-publish.json" > "$E/c12-publish.out" 2>&1; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs lambda "$E/c12-publish" refused:no_receipt
```

**D5.14 Restore the production tool path (always run, after the last case AND after every D5 STOP; R4-M1).** One idempotent command: it points the gateway's two targets back at production `cts-verify` / `cts-publish` (a no-op if they already are), builds and deploys, then, whatever happened before, puts both D5 copies back on `cts-receipts-d5` / `ap-southeast-2` / `team-a` (plus the receiver allow-list on `cts-publish-d5`; R5-m1: this undoes a case-10 STOP left on team-b), then reads back both production tool Lambdas' environment (exactly `CTS_RECEIPTS_TABLE=cts-receipts`, `CTS_REGION=ap-southeast-2`, `CTS_TEAM=team-a`, plus the receiver-host allow-list on `cts-publish`), both D5-copy environments exactly, and both targets (READY, on the production ARNs), and prints one PASS or STOP (`d5.mjs restored`). Only on PASS does it turn the run marker from `active` into `restored` (R6-M1); on STOP the marker stays `active` and D5.15 will not clean up. No D5 step writes the production tool Lambdas' configuration, so this command only reads them; if the read-back ever shows a wrong value, that is a STOP to investigate, not something D5 caused. If it prints STOP because a target is still updating, wait a minute and run it again.

```
M=/Users/logesh/.cts-d5-tmp/run-state; cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs retarget /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway/agentcore/agentcore.json prod && AWS_REGION=ap-southeast-2 agentcore build && AWS_REGION=ap-southeast-2 agentcore deploy; R=$(mktemp -d); U=$(aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text); H=$(printf '%s' "$U" | sed -E 's#^https://##; s#/.*$##'); aws lambda update-function-configuration --function-name cts-verify-d5 --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts-d5,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a}" --region ap-southeast-2 > /dev/null; aws lambda wait function-updated-v2 --function-name cts-verify-d5 --region ap-southeast-2; aws lambda update-function-configuration --function-name cts-publish-d5 --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts-d5,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a,CTS_WEBHOOK_ALLOWLIST=$H}" --region ap-southeast-2 > /dev/null; aws lambda wait function-updated-v2 --function-name cts-publish-d5 --region ap-southeast-2; GW=$(aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='ctsgateway-cts-gateway' || name=='ctsgateway-default-cts-gateway'].gatewayId" --output text); aws lambda get-function-configuration --function-name cts-verify --region ap-southeast-2 --query Environment.Variables --output json > "$R/verify-env.json" 2>&1; aws lambda get-function-configuration --function-name cts-publish --region ap-southeast-2 --query Environment.Variables --output json > "$R/publish-env.json" 2>&1; aws lambda get-function-configuration --function-name cts-verify-d5 --region ap-southeast-2 --query Environment.Variables --output json > "$R/verify-d5-env.json" 2>&1; aws lambda get-function-configuration --function-name cts-publish-d5 --region ap-southeast-2 --query Environment.Variables --output json > "$R/publish-d5-env.json" 2>&1; aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text > "$R/receiver-url.txt" 2>&1; for t in $(aws bedrock-agentcore-control list-gateway-targets --gateway-identifier "$GW" --region ap-southeast-2 --query "items[].targetId" --output text); do aws bedrock-agentcore-control get-gateway-target --gateway-identifier "$GW" --target-id "$t" --region ap-southeast-2 --query "{name:name,status:status,lambdaArn:targetConfiguration.mcp.lambda.lambdaArn}" --output json > "$R/target-$t.json" 2>&1; done; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs restored "$R" "$M"
```

**D5.15 Credential cleanup (always run, even after a STOP; R4-m1, R5-M1, R6-M1).** Always deletes the CLI cache files holding a D5 role session. Then `d5.mjs finish` deletes the generated D5 config `/Users/logesh/.cts-d5-tmp/aws-config`, the run marker and their folder only when the marker says `restored` (D5.14 passed) or no marker exists (no run in progress, or D6a Gate 0 passed); while the marker says `active` it deletes nothing else and prints STOP: run D5.14 until it prints PASS (or D6a), then D5.15 again. The cache deletion covers only the CLI cache files holding a `cts-d5-tester` or `cts-agent-invoker` session (other profiles' cache files are left alone). It records `~/.aws/config`'s hash again in `home-config-after.sha256`, then prints STOP if the generated config still exists, if any evidence file is or contains an AWS config, if a D5 cache file remains, if `~/.aws/config` differs from its D5.2 hash, or if it carries a D5 profile. If D5 stopped before D5.2 wrote `home-config.sha256`, the hash check prints STOP with nothing to compare; that STOP is expected and harmless when the other checks passed. [UNVERIFIED: that the CLI cache JSON names the assumed-role ARN; it is the AssumeRole response the CLI caches. If the check prints STOP, list `~/.aws/cli/cache` and remove the D5 ones by hand.]

```
E=/Users/logesh/.kiro/crew/workspace/cleartosay/d5-evidence; C=/Users/logesh/.cts-d5-tmp/aws-config; M=/Users/logesh/.cts-d5-tmp/run-state; find ~/.aws/cli/cache -type f -name '*.json' -exec grep -lE 'assumed-role/cts-(d5-tester|agent-invoker)/' {} + 2>/dev/null | while read -r f; do rm -f "$f" && echo "removed $f"; done; if ! node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs finish "$M" "$C"; then echo "STOP: D5.14 has not printed PASS for this run, so the D5 config and the run marker are kept; run D5.14 until it prints PASS (or D6a), then D5.15 again"; else rmdir /Users/logesh/.cts-d5-tmp 2>/dev/null; L=$(find ~/.aws/cli/cache -type f -name '*.json' -exec grep -lE 'assumed-role/cts-(d5-tester|agent-invoker)/' {} + 2>/dev/null); if [ -f ~/.aws/config ]; then H=$(shasum -a 256 ~/.aws/config); else H=none; fi; mkdir -p "$E" && printf '%s\n' "$H" > "$E/home-config-after.sha256"; if ! node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs cleanup "$C" "$E"; then echo "STOP: see the line above"; elif [ -n "$L" ]; then echo "STOP: D5 cache files remain: $L"; elif [ "$H" != "$(cat "$E/home-config.sha256")" ]; then echo "STOP: ~/.aws/config changed during D5"; elif aws configure list-profiles | grep -Eq '^cts-(d5-tester|agent-invoker)$'; then echo "STOP: a D5 profile is in ~/.aws/config"; else echo "OK: D5 config deleted, D5 cache files removed, ~/.aws/config unchanged"; fi; fi
```

## D6a. D5 teardown (run right after D5, before any Amplify step)

D5.14 must have printed PASS first (gateway targets back on production). D6a is also the explicit way out of a D5 run that D5.14 cannot restore: the final Gate 0 PASS proves the targets are on production and every D5 artefact is gone, and removes the run marker `/Users/logesh/.cts-d5-tmp/run-state` (R6-M1); run D5.15 after it if the generated D5 config still exists. These
are owner-run deletions of every D5 artefact: the three D5 functions, their
three CloudWatch log groups (deleting a Lambda leaves its log group behind;
R7-m1), the D5 receipts table (so no D5 receipt exists anywhere), the four D5
roles and the gateway role's D5 invoke policy (R4-B1). The D5 evidence the
cases needed is already exported into `d5-evidence/`, so deleting the log
groups loses nothing that is still needed.

```
aws lambda delete-function --function-name cts-check-d5 --region ap-southeast-2
```

```
aws lambda delete-function --function-name cts-verify-d5 --region ap-southeast-2
```

```
aws lambda delete-function --function-name cts-publish-d5 --region ap-southeast-2
```

Delete the three D5 Lambda log groups (R7-m1). Each prints a
`ResourceNotFoundException` instead if the function was never invoked and so
has no group; that is harmless, and Gate 0 below reads each group back as not
found either way.

```
aws logs delete-log-group --log-group-name /aws/lambda/cts-check-d5 --region ap-southeast-2
```

```
aws logs delete-log-group --log-group-name /aws/lambda/cts-verify-d5 --region ap-southeast-2
```

```
aws logs delete-log-group --log-group-name /aws/lambda/cts-publish-d5 --region ap-southeast-2
```

```
aws dynamodb delete-table --table-name cts-receipts-d5 --region ap-southeast-2 && aws dynamodb wait table-not-exists --table-name cts-receipts-d5 --region ap-southeast-2 && echo "OK: D5 table deleted"
```

```
aws iam delete-role-policy --role-name cts-gateway-role --policy-name cts-gateway-d5-invoke
```

```
aws iam delete-role-policy --role-name cts-verify-d5-role --policy-name cts-verify-d5-inline
```

```
aws iam delete-role --role-name cts-verify-d5-role
```

```
aws iam delete-role-policy --role-name cts-publish-d5-role --policy-name cts-publish-d5-inline
```

```
aws iam delete-role --role-name cts-publish-d5-role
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

Gate 0: prove no D5 receipt is reachable. It reads back every D5 artefact as
not found (the D5 table, `cts-check-d5`, `cts-verify-d5`, `cts-publish-d5`,
their three CloudWatch log groups, the four D5 roles and the gateway role's D5
invoke policy; an access error is a STOP, never a pass), production `cts-check` with no D5 setting and the
production table, both production tool Lambdas' environment and table name,
and both gateway targets on production. This is the same command that opens
`AMPLIFY-WIRING-TODO.md`:

```
R=$(mktemp -d); for f in cts-check-d5 cts-verify-d5 cts-publish-d5; do aws lambda get-function --function-name "$f" --region ap-southeast-2 > "$R/gone-fn-$f.out" 2>&1; done; for g in cts-check-d5 cts-verify-d5 cts-publish-d5; do aws logs describe-log-streams --log-group-name "/aws/lambda/$g" --region ap-southeast-2 > "$R/gone-loggroup-$g.out" 2>&1; done; aws dynamodb describe-table --table-name cts-receipts-d5 --region ap-southeast-2 > "$R/gone-table-cts-receipts-d5.out" 2>&1; for r in cts-check-d5-role cts-verify-d5-role cts-publish-d5-role cts-d5-tester; do aws iam get-role --role-name "$r" > "$R/gone-role-$r.out" 2>&1; done; aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-d5-invoke > "$R/gone-policy-cts-gateway-d5-invoke.out" 2>&1; aws lambda get-function-configuration --function-name cts-check --region ap-southeast-2 --query Environment.Variables --output json > "$R/check-env.json" 2>&1; GW=$(aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='ctsgateway-cts-gateway' || name=='ctsgateway-default-cts-gateway'].gatewayId" --output text); aws lambda get-function-configuration --function-name cts-verify --region ap-southeast-2 --query Environment.Variables --output json > "$R/verify-env.json" 2>&1; aws lambda get-function-configuration --function-name cts-publish --region ap-southeast-2 --query Environment.Variables --output json > "$R/publish-env.json" 2>&1; aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text > "$R/receiver-url.txt" 2>&1; for t in $(aws bedrock-agentcore-control list-gateway-targets --gateway-identifier "$GW" --region ap-southeast-2 --query "items[].targetId" --output text); do aws bedrock-agentcore-control get-gateway-target --gateway-identifier "$GW" --target-id "$t" --region ap-southeast-2 --query "{name:name,status:status,lambdaArn:targetConfiguration.mcp.lambda.lambdaArn}" --output json > "$R/target-$t.json" 2>&1; done; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs gate0 "$R" /Users/logesh/.cts-d5-tmp/run-state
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
cd /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/ctsgateway && AWS_REGION=ap-southeast-2 agentcore remove all --yes && AWS_REGION=ap-southeast-2 agentcore deploy --yes
```

IAM role and inline-policy deletion is owner-run (`aws iam delete-role-policy`
then `aws iam delete-role` for cts-gateway-role, cts-verify-role,
cts-publish-role, cts-receiver-role, cts-check-role, cts-agent-invoker, and the
Amplify inline `cts-amplify-app` once it exists). Remove the generated `.filled`
copies (they carry the live ids and are git-ignored):

```
rm -f /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-policy.filled.json /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-perms.filled.json /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/gateway/policy.filled.cedar /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/gateway/policy-single-use.filled.cedar
```
