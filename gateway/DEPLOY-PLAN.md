# DEPLOY-PLAN.md - deploy and real deny-test, after OWNER-IAM.md

An agent (or the owner) runs these **after** the roles in `OWNER-IAM.md` steps
2-13 exist. Everything is Sydney (`ap-southeast-2`). Resource creation here is
non-destructive; the IAM steps stay owner-only. The gateway id, gateway ARN and
policy engine id are filled into the policy files by `OWNER-IAM.md` steps 15-18,
run between D4 and D5.

Prereqs: AWS CLI 2.x authenticated as a **non-root** principal; the AgentCore
CLI (`npm install -g @aws/agentcore`, v1); Node 22 to bundle the Lambdas.

## D0. Build the Lambda bundles (pinned, deterministic)

Install the pinned dependencies from the committed lockfile and bundle with
esbuild (pinned in `package.json`). Run in this directory:

```
npm ci
```

```
npm run build
```

`npm run build` writes `dist/handlers.mjs` (exports `checkHandler`,
`verifyHandler`, `publishHandler`) and `dist/receiver.mjs` (exports `handler`),
with the verifier and the SigV4 signer bundled in and `@aws-sdk/*` left to the
runtime. Zip each function (the three gateway/check functions share
`handlers.mjs`; the receiver uses `receiver.mjs`):

The D5 harness runs cts-check in fixture mode (N4), so its zip also carries the
read-only two-team fixture. Copy it into `dist` first:

```
cp fixtures/d5-fixture.json dist/d5-fixture.json
```

```
(cd dist && zip -q cts-check.zip handlers.mjs d5-fixture.json && zip -q cts-verify.zip handlers.mjs && zip -q cts-publish.zip handlers.mjs && zip -q cts-receiver.zip receiver.mjs)
```

Evidence: `ls dist/*.zip` shows four zips, and `unzip -l dist/cts-check.zip`
lists both `handlers.mjs` and `d5-fixture.json`. In the Lambda, the fixture then
sits at `/var/task/d5-fixture.json`, which `CTS_D5_FIXTURE` points to in D2.

## D1. Create the receipts table (DynamoDB, Sydney)

```
aws dynamodb create-table --table-name cts-receipts --attribute-definitions AttributeName=receiptId,AttributeType=S --key-schema AttributeName=receiptId,KeyType=HASH --billing-mode PAY_PER_REQUEST --region ap-southeast-2
```

Then enable TTL on `expiresAt` (cleanup only; publish still checks expiry in
code, since TTL deletion is not immediate):

```
aws dynamodb update-time-to-live --table-name cts-receipts --time-to-live-specification "Enabled=true,AttributeName=expiresAt" --region ap-southeast-2
```

Evidence: `aws dynamodb describe-table --table-name cts-receipts` shows `ACTIVE`.

## D2. Create the four Lambdas with the owner-made roles

All four create commands are spelled out (no "repeat"), then every environment
update, with no angle-bracket values. `cts-check` is NOT a gateway target: the
app (or the D5 tester) invokes it directly to mint a receipt. `cts-verify` and
`cts-publish` are the two gateway targets. For D5, cts-check runs in fixture
mode (`CTS_SOURCE_MODE=fixture`), so it mints genuine CLEAR receipts from the
two-team harness (N4); production (the Amplify step) redeploys it without fixture
mode, against Postgres + live Nova.

Create cts-check:

```
aws lambda create-function --function-name cts-check --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-check-role --handler handlers.checkHandler --timeout 30 --zip-file fileb://dist/cts-check.zip --region ap-southeast-2
```

Create cts-verify:

```
aws lambda create-function --function-name cts-verify --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-verify-role --handler handlers.verifyHandler --timeout 15 --zip-file fileb://dist/cts-verify.zip --region ap-southeast-2
```

Create cts-publish:

```
aws lambda create-function --function-name cts-publish --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-publish-role --handler handlers.publishHandler --timeout 15 --zip-file fileb://dist/cts-publish.zip --region ap-southeast-2
```

Create cts-receiver:

```
aws lambda create-function --function-name cts-receiver --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-receiver-role --handler receiver.handler --timeout 15 --zip-file fileb://dist/cts-receiver.zip --region ap-southeast-2
```

Set cts-check's environment (fixture mode for D5; `CTS_D5_RECEIVER_BASE` is added
in D3 once the receiver URL exists):

```
aws lambda update-function-configuration --function-name cts-check --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_SOURCE_MODE=fixture,CTS_D5_FIXTURE=/var/task/d5-fixture.json,CTS_TEAM=team-a}" --region ap-southeast-2
```

Set cts-verify's environment:

```
aws lambda update-function-configuration --function-name cts-verify --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a}" --region ap-southeast-2
```

Set cts-publish's environment (the allow-list host is added in D3 once the
receiver URL exists):

```
aws lambda update-function-configuration --function-name cts-publish --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a}" --region ap-southeast-2
```

Evidence: `aws lambda get-function-configuration --function-name cts-check --query Environment.Variables --region ap-southeast-2` shows the fixture-mode variables; the same for cts-verify and cts-publish.

## D3. Give the receiver a function URL (AWS_IAM only)

```
aws lambda create-function-url-config --function-name cts-receiver --auth-type AWS_IAM --region ap-southeast-2
```

Record the returned `FunctionUrl`; its host is the one allow-listed value for
`CTS_WEBHOOK_ALLOWLIST`. The publish Lambda SigV4-signs its POST for service
`lambda` (implemented in `src/sigv4.ts` / `src/webhookClient.ts`), and its role
holds `lambda:InvokeFunctionUrl` plus `lambda:InvokeFunction` with the
`lambda:InvokedViaFunctionUrl` condition (N3). There is no `NONE` fallback: an
unsigned or wrongly-signed POST is refused with 403 by AWS before the receiver
runs, and the receiver refuses a malformed body with 400.

Read the receiver URL and its host into shell variables:

```
RECEIVER_URL=$(aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text); RECEIVER_HOST=$(printf '%s' "$RECEIVER_URL" | sed -E 's#^https?://##; s#/.*$##'); if [ -z "$RECEIVER_HOST" ]; then echo "STOP: receiver URL empty; check D3 created the function URL"; else echo "host=$RECEIVER_HOST url=$RECEIVER_URL"; fi
```

Add the allow-list host to cts-publish (the whole Variables map is re-stated,
since the update replaces it):

```
aws lambda update-function-configuration --function-name cts-publish --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a,CTS_WEBHOOK_ALLOWLIST=$RECEIVER_HOST}" --region ap-southeast-2
```

Add the receiver base URL to cts-check, so the harness binds each team's channel
to this receiver (team-a resolves to `...?team=team-a`, team-b to `...?team=team-b`):

```
aws lambda update-function-configuration --function-name cts-check --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_SOURCE_MODE=fixture,CTS_D5_FIXTURE=/var/task/d5-fixture.json,CTS_TEAM=team-a,CTS_D5_RECEIVER_BASE=$RECEIVER_URL}" --region ap-southeast-2
```

## D4. Create the gateway and the policy engine (AgentCore CLI v1)

Commands confirmed against the AgentCore Policy getting-started and gateway docs
(policy-getting-started.html, gateway-create-api.html, gateway-inbound-auth.html,
manage-policies-engines.html). The order follows N1: gateway first, then the
temporary gateway-role Policy (gateway + `policy-engine/*`), then the engine in
LOG_ONLY, then read its id, tighten to the exact engine ARN, re-attach, add the
Cedar policy, and only then promote to ENFORCE. Every id read stops with a clear
message when empty (OWNER-IAM 15 and 17).

The two `toolSchemaFile` files are now top-level arrays of tool definitions, the
shape the CLI consumes (N2), not the API `inlinePayload` wrapper. The verify
tool keeps its `outputSchema`, so the temporal `output.verdict: "CLEAR"`
predicate holds.

**1. Create the gateway** with **IAM inbound auth** (`AWS_IAM`), protocol MCP,
using the owner-made role:

```
agentcore add gateway --name cts-gateway --authorizer-type AWS_IAM --protocol-type MCP --role-arn arn:aws:iam::633898796092:role/cts-gateway-role
```

**2. Add the two Lambda targets**, each with its tool schema. Target name drives
the tool action prefix (`<targetName>___<toolName>`): name them `ctsVerify` and
`ctsPublish` to match the Cedar policy. Add the verify target:

```
agentcore add gateway-target --gateway cts-gateway --target-configuration '{"name":"ctsVerify","targetType":"lambdaFunctionArn","lambdaFunctionArn":{"lambdaArn":"arn:aws:lambda:ap-southeast-2:633898796092:function:cts-verify","toolSchemaFile":"gateway/tool-schema-verify.json"}}'
```

Add the publish target:

```
agentcore add gateway-target --gateway cts-gateway --target-configuration '{"name":"ctsPublish","targetType":"lambdaFunctionArn","lambdaFunctionArn":{"lambdaArn":"arn:aws:lambda:ap-southeast-2:633898796092:function:cts-publish","toolSchemaFile":"gateway/tool-schema-publish.json"}}'
```

**3. Deploy the gateway:**

```
agentcore deploy
```

**4. Run OWNER-IAM 15**, then **16**: read the gateway id, fill it into the
bootstrap policy / invoker policy / Cedar files, re-attach the invoker policy,
and attach the temporary gateway-role Policy scoped to this gateway and
`policy-engine/*`. The gateway role can now evaluate a policy engine even though
no engine id exists yet.

**5. Create the policy engine attached to the gateway in LOG_ONLY.** If this
reaches `CREATE_FAILED`, read the reason (commonly a missing gateway-role Policy
permission from OWNER-IAM 16) before continuing.

```
agentcore add policy-engine --name cts-policy-engine --attach-to-gateways cts-gateway --attach-mode log-only
```

```
agentcore deploy
```

**6. Run OWNER-IAM 17**, then **18**: read the policy engine id from
`policyEngines[?name=='cts-policy-engine'].policyEngineId`, then tighten the
gateway-role Policy from `policy-engine/*` to the exact engine ARN and re-attach
it.

**7. Add the Cedar policy** from the filled copy OWNER-IAM 16 generated
(`gateway/policy.filled.cedar`, with the real gateway ARN). `output.verdict:
"CLEAR"` stays in it, backed by the verify tool's `outputSchema`.

```
agentcore add policy --name ctsPublishAfterClear --engine cts-policy-engine --statement file://gateway/policy.filled.cedar
```

```
agentcore deploy
```

**8. Confirm the LOG_ONLY run** records the intended decisions (TemporalLatency
samples present, no unexpected denies for the CLEAR-then-publish path), then
promote to ENFORCE:

```
agentcore add policy-engine --name cts-policy-engine --attach-to-gateways cts-gateway --attach-mode enforce
```

```
agentcore deploy
```

**9. Read the deployed policy back** and record its id, mode and statement hash:

```
agentcore status --json
```

## D5. Real deny-test (capture every line)

D5 runs against the two-team harness (N4): cts-check is in fixture mode, so it
mints GENUINE CLEAR receipts (it runs the real verifier over the fixture's
approved sources and is still the only receipt writer). Team-a's CLEAR draft is
`Hall B has 80 seats.`; team-b's is `The talks cover Kiro and Bedrock.`. An
unknown team, an unknown draft, or an unknown extraction key fails closed to
HOLD, so no receipt exists for them.

Assume the short-lived `cts-d5-tester` role from your own account, and from it
assume `cts-agent-invoker` (N9: the invoker trusts only the tester, not
account-root). Call the gateway's MCP endpoint SigV4-signed as
`cts-agent-invoker`, sending a fresh `x-amzn-bedrock-agentcore-policy-session-id`
(UUIDv4) per run. Give every run a unique test id in the draft so its log lines
and metrics are isolated. Capture each result (response body, decision, request
id, log lines, metric Sum before and after a settled window) into an evidence
folder.

Mint a team-a receipt for each case that needs one by invoking cts-check
directly as the owner (AdministratorAccess), standing in for the Amplify app,
which in production holds `lambda:InvokeFunction` on cts-check:

```
aws lambda invoke --function-name cts-check --payload '{"draft":"Hall B has 80 seats."}' --cli-binary-format raw-in-base64-out --region ap-southeast-2 /dev/stdout
```

Expect `{"verdict":"CLEAR","receiptId":"..."}`. Use that receiptId below.

1. **Un-CLEARed publish is denied by the gateway.** New session: call
   `ctsPublish___publish_post` with a valid receiptId but **no** prior
   `get_verification`. Expect a policy deny (403). Capture the deny body; and
   that `cts-publish` Invocations `Sum` is unchanged across a settled 5-minute
   window (do not rely on "no new log stream": a warm Lambda reuses a stream).

2. **CLEAR then publish delivers exactly once.** Same session: call
   `ctsVerify___get_verification` (returns CLEAR), then
   `ctsPublish___publish_post` for the same receiptId and text. Expect allow and
   one delivery. Capture: the CLEAR response; the one `cts-receiver`
   `"event":"delivery"` log line with that receipt id; `published=true,
   delivered=true`.

3. **Wrong-receipt correlation.** In one session, get a CLEAR for receipt A,
   then call `publish_post` for a different valid receipt B that had no CLEAR in
   this session. Expect a deny: the policy correlates the receipt id, so a CLEAR
   for A does not authorise B.

4. **Reuse is denied.** Call `publish_post` again for the consumed receipt.
   Expect the Lambda refuses `already_used`; `cts-receiver` Invocations `Sum`
   stays at 1.

5. **Tamper is refused.** With a fresh CLEAR receipt, publish different text.
   Expect `sha_mismatch`, no delivery.

6. **Forged receipt under the app role is impossible.** Assume the Amplify
   compute role (or any non-cts-check role) and attempt
   `aws dynamodb put-item --table-name cts-receipts ...`. Expect `AccessDenied`:
   only `cts-check-role` holds `dynamodb:PutItem`.

7. **Direct publish-Lambda invocation is denied.** Under the Amplify/agent role,
   attempt `aws lambda invoke --function-name cts-publish ...`. Expect
   `AccessDenied`: the app role cannot invoke the tool Lambdas; only the gateway
   role can.

8. **Unsigned receiver POST is refused.** `curl -X POST` the receiver function
   URL with no SigV4 signature. Expect HTTP 403 from AWS; no delivery log line.

9. **Metrics.** Capture `TemporalLatency` (namespace `AWS/Bedrock-AgentCore`,
   `SampleCount`) and the span attribute
   `aws.agentcore.policy.temporal.evaluation_invoked=true`. Record the deployed
   policy id, ENFORCE mode, the two Cedar statement bodies, the four role ARNs,
   the receiver function-URL auth type (`AWS_IAM`), and the cts-publish resource
   policy (none in this same-account design, M2).

10. **Cross-team receipt is refused (N7).** Mint a team-a receipt (above). Flip
    the two gateway tool Lambdas to tenant team-b, so the receipt belongs to a
    different team than the tools' tenant:

```
aws lambda update-function-configuration --function-name cts-verify --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-b}" --region ap-southeast-2
```

```
aws lambda update-function-configuration --function-name cts-publish --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-b,CTS_WEBHOOK_ALLOWLIST=$RECEIVER_HOST}" --region ap-southeast-2
```

Now in a new session call `ctsVerify___get_verification` for the team-a
receiptId, then `ctsPublish___publish_post`. Expect `get_verification` to return
HOLD `wrong_team`, so the policy has no recorded CLEAR and publish is denied; the
publish Lambda would also refuse `wrong_team`. Capture: the HOLD body and no
`cts-receiver` delivery line. Restore both Lambdas to team-a afterwards:

```
aws lambda update-function-configuration --function-name cts-verify --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a}" --region ap-southeast-2
```

```
aws lambda update-function-configuration --function-name cts-publish --environment "Variables={CTS_RECEIPTS_TABLE=cts-receipts,CTS_REGION=ap-southeast-2,CTS_TEAM=team-a,CTS_WEBHOOK_ALLOWLIST=$RECEIVER_HOST}" --region ap-southeast-2
```

11. **Wrong channel is ignored; delivery uses the receipt's own channel (N7).**
    Mint a fresh team-a receipt. In one session get its CLEAR, then call
    `ctsPublish___publish_post` with the correct text AND an extra bogus
    `channel` field, e.g. `{"receiptId":"...","text":"Hall B has 80 seats.","channel":"https://attacker.example/x"}`.
    Expect allow and exactly one delivery whose `cts-receiver` log line shows the
    destination ending `?team=team-a` (team-a's bound channel), never the
    attacker URL. The publish tool drops the caller `channel` (events.ts) and
    delivers only to the channel `markUsed` returned.

A temporal-policy change invalidates open sessions (HTTP 409); start a new
session and retry. Do not change the policy between the LOG_ONLY check and
judging. The team-b flip in case 10 is a tenant change, not a policy change, so
it does not invalidate sessions; still start a new session for the cross-team
attempt so no earlier CLEAR is in scope.

## D6. Teardown (do NOT run during the build; run only to decommission)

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

Delete the gateway targets and the gateway, then delete the policy engine
(AgentCore CLI or `aws bedrock-agentcore-control delete-gateway-target` /
`delete-gateway` / `delete-policy-engine`). IAM role and inline-policy deletion
is owner-run (`aws iam delete-role-policy` then `aws iam delete-role` for
cts-gateway-role, cts-verify-role, cts-publish-role, cts-receiver-role,
cts-check-role, cts-agent-invoker, and the Amplify inline `cts-amplify-app` once
it exists).

Delete the short-lived D5 tester role as soon as D5 is done (N9); it is not part
of the running system:

```
aws iam delete-role-policy --role-name cts-d5-tester --policy-name cts-d5-tester-inline
```

```
aws iam delete-role --role-name cts-d5-tester
```

Remove the generated `.filled` policy copies (they carry the live ids and are
git-ignored):

```
rm -f /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-policy.filled.json /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-perms.filled.json /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/gateway/policy.filled.cedar /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/gateway/policy-single-use.filled.cedar
```
