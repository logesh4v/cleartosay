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

```
(cd dist && zip -q cts-check.zip handlers.mjs && zip -q cts-verify.zip handlers.mjs && zip -q cts-publish.zip handlers.mjs && zip -q cts-receiver.zip receiver.mjs)
```

Evidence: `ls dist/*.zip` shows four zips.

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

Create `cts-check` (role `cts-check-role`, handler `handlers.checkHandler`),
`cts-verify` (role `cts-verify-role`, handler `handlers.verifyHandler`),
`cts-publish` (role `cts-publish-role`, handler `handlers.publishHandler`),
`cts-receiver` (role `cts-receiver-role`, handler `receiver.handler`). Example
for one; repeat with each name/zip/handler/role:

```
aws lambda create-function --function-name cts-verify --runtime nodejs22.x --role arn:aws:iam::633898796092:role/cts-verify-role --handler handlers.verifyHandler --zip-file fileb://dist/cts-verify.zip --region ap-southeast-2
```

Set env on `cts-publish`: `CTS_RECEIPTS_TABLE=cts-receipts`,
`CTS_REGION=ap-southeast-2`, `CTS_TEAM=team-madurai`,
`CTS_WEBHOOK_ALLOWLIST=<receiver-host>` (the host of the receiver function URL
from D3). Set `CTS_RECEIPTS_TABLE`, `CTS_REGION` and `CTS_TEAM` on `cts-verify`.
Set `CTS_RECEIPTS_TABLE` and `CTS_REGION` on `cts-check`.

`cts-check` is NOT a gateway target: the app invokes it directly to get a
verification. Its Nova extractor and Postgres source store are not built yet, so
until they are, `cts-check` returns an error rather than a receipt (honest: it
never mints for unchecked text). `cts-verify` and `cts-publish` are the two
gateway targets.

## D3. Give the receiver a function URL (AWS_IAM only)

```
aws lambda create-function-url-config --function-name cts-receiver --auth-type AWS_IAM --region ap-southeast-2
```

Record the returned `FunctionUrl`; its host is the one allow-listed value for
`CTS_WEBHOOK_ALLOWLIST`. The receiver URL is bound to the receipt as its channel
by cts-check (via the team's stored channel), not supplied by the agent. The
publish Lambda SigV4-signs its POST for service `lambda` (implemented in
`src/sigv4.ts` / `src/webhookClient.ts`), and its role holds
`lambda:InvokeFunctionUrl`. There is no `NONE` fallback: an unsigned or
wrongly-signed POST is refused with 403 by AWS before the receiver runs, and the
receiver refuses a malformed body with 400.

## D4. Create the gateway and the policy engine (AgentCore CLI v1)

Commands confirmed against the AgentCore Policy getting-started and gateway docs
(policy-getting-started.html, gateway-create-api.html, gateway-inbound-auth.html).

1. Create the gateway with **IAM inbound auth** (`AWS_IAM`), protocol MCP, using
   the owner-made role:

```
agentcore add gateway --name cts-gateway --authorizer-type AWS_IAM --protocol-type MCP --role-arn arn:aws:iam::633898796092:role/cts-gateway-role
```

2. Add the two Lambda targets, each with its tool schema. Target name drives the
   tool action prefix (`<targetName>___<toolName>`): name them `ctsVerify` and
   `ctsPublish` to match the policy.

```
agentcore add gateway-target --gateway cts-gateway --target-configuration '{"name":"ctsVerify","targetType":"lambdaFunctionArn","lambdaFunctionArn":{"lambdaArn":"arn:aws:lambda:ap-southeast-2:633898796092:function:cts-verify","toolSchemaFile":"gateway/tool-schema-verify.json"}}'
```

(repeat for `ctsPublish` / `cts-publish` / `gateway/tool-schema-publish.json`.)

3. Deploy, then read the gateway and policy engine ids:

```
agentcore deploy
```

```
agentcore status --json
```

Now run `OWNER-IAM.md` steps 15-18: fill the gateway id, gateway ARN and policy
engine id into the policy files, re-attach the invoker policy, and attach the
gateway role's three Policy permissions. The gateway cannot evaluate a policy
until step 18 is done.

4. Create a policy engine attached to the gateway in **LOG_ONLY** first, add the
   policy, deploy, confirm no unexpected denials, then re-attach in **ENFORCE**.
   `output.verdict: "CLEAR"` stays in the policy: the verify tool declares an
   `outputSchema` (tool-schema-verify.json) and AWS confirms a Lambda target may
   declare one, so the CLEAR predicate is kept, not dropped. If `agentcore add
   policy` reaches `CREATE_FAILED`, read the reason (commonly the missing
   InvokeGateway in step 18) before changing the policy.

```
agentcore add policy-engine --name cts-policy-engine --attach-to-gateways cts-gateway --attach-mode log-only
```

```
agentcore add policy --name ctsPublishAfterClear --engine cts-policy-engine --statement file://gateway/policy.cedar
```

```
agentcore deploy
```

After confirming the LOG_ONLY run records the intended allow/deny decisions
(TemporalLatency samples present, no unexpected denies for the CLEAR-then-publish
path), promote to ENFORCE:

```
agentcore add policy-engine --name cts-policy-engine --attach-to-gateways cts-gateway --attach-mode enforce
```

```
agentcore deploy
```

Read the deployed policy back and record its id, mode and statement hash:

```
agentcore status --json
```

## D5. Real deny-test (capture every line)

Call the gateway's MCP endpoint SigV4-signed as the agent role
`cts-agent-invoker` (assume it from your own account for this test), sending a
fresh `x-amzn-bedrock-agentcore-policy-session-id` (UUIDv4) per run. Give every
run a unique test id in the draft so its log lines and metrics are isolated.
Capture each result (response body, decision, request id, log lines, metric
Sum before and after a settled window) into an evidence folder.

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

A temporal-policy change invalidates open sessions (HTTP 409); start a new
session and retry. Do not change the policy between the LOG_ONLY check and
judging.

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
cts-check-role, cts-agent-invoker, and the Amplify inline `cts-amplify-app`).
