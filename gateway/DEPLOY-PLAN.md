# DEPLOY-PLAN.md - deploy and real deny-test, after OWNER-IAM.md

An agent (or the owner) runs these **after** the four roles in `OWNER-IAM.md`
steps 2-9 exist. Everything is Sydney (`ap-southeast-2`). Resource creation here
is non-destructive; the IAM steps stay owner-only. Replace `<ACCOUNT_ID>` and,
once known, `<GATEWAY_ID>` / `<GATEWAY_ARN>` / the function URLs.

Prereqs: AWS CLI 2.x authenticated as a **non-root** principal; the AgentCore
CLI (`agentcore`) and/or boto3 for the gateway steps; Node 22 to bundle the
Lambdas; the `@aws-sdk/client-dynamodb` dependency installed
(`npm install` in this directory) before bundling.

## D0. Build the Lambda bundles

Transpile `src/` to JS and zip each handler with its dependencies:
`cts-verify` (entry `handlers.verifyHandler`), `cts-publish`
(`handlers.publishHandler`), `cts-receiver` (`receiver.handler`). Node 22
runtime (`nodejs22.x`).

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

## D2. Create the three Lambdas with the owner-made roles

Create `cts-verify` (role `cts-verify-role`), `cts-publish`
(role `cts-publish-role`), `cts-receiver` (role `cts-receiver-role`). Example
for one; repeat with each name/zip/handler/role:

```
aws lambda create-function --function-name cts-verify --runtime nodejs22.x --role arn:aws:iam::<ACCOUNT_ID>:role/cts-verify-role --handler handlers.verifyHandler --zip-file fileb://dist/cts-verify.zip --region ap-southeast-2
```

Set env on `cts-publish`: `CTS_RECEIPTS_TABLE=cts-receipts`,
`CTS_REGION=ap-southeast-2`, `CTS_WEBHOOK_ALLOWLIST=<receiver-host>` (the host of
the receiver function URL from D3). Set `CTS_RECEIPTS_TABLE` and `CTS_REGION` on
`cts-verify`.

## D3. Give the receiver a function URL

```
aws lambda create-function-url-config --function-name cts-receiver --auth-type AWS_IAM --region ap-southeast-2
```

Record the returned `FunctionUrl`; its host is the one allow-listed value for
`CTS_WEBHOOK_ALLOWLIST` and the `channel` the agent passes to `publish_post`.
Keeping the receiver `AWS_IAM` means the publish Lambda must SigV4-sign its POST;
for a quick demo you may use `auth-type NONE` and note it. [UNVERIFIED] whether
the publish Lambda's `makeHttpsDeliver` needs to add SigV4 - it does if the
receiver is `AWS_IAM`; add a SigV4 signer to `webhookClient.ts` in that case.

## D4. Create the gateway and the policy engine

1. Grant the gateway's Lambda invoke permission to AgentCore on each tool Lambda:

```
aws lambda add-permission --function-name cts-verify --statement-id agentcore-invoke --action lambda:InvokeFunction --principal bedrock-agentcore.amazonaws.com --region ap-southeast-2
```

(repeat for `cts-publish`.)

2. Create the gateway with **IAM inbound auth**, role `cts-gateway-role`,
   protocol MCP. [UNVERIFIED] exact `authorizerType` token for IAM identity
   inbound; see gateway-inbound-auth.md ("IAM identity"). With the AgentCore CLI:

```
agentcore add gateway --name cts-gateway --protocol-type MCP --role-arn arn:aws:iam::<ACCOUNT_ID>:role/cts-gateway-role
```

Record the gateway id and ARN. Hand the id back for `OWNER-IAM.md` step 11.

3. Add the two Lambda targets, each with its tool schema. Target name drives the
   tool action prefix (`<targetName>___<toolName>`): name them `ctsVerify` and
   `ctsPublish` to match the policy.

```
agentcore add gateway-target --gateway cts-gateway --target-configuration '{"name":"ctsVerify","targetType":"lambdaFunctionArn","lambdaFunctionArn":{"lambdaArn":"arn:aws:lambda:ap-southeast-2:<ACCOUNT_ID>:function:cts-verify","toolSchemaFile":"gateway/tool-schema-verify.json"}}'
```

(repeat for `ctsPublish` / `cts-publish` / `gateway/tool-schema-publish.json`.)

4. Create a policy engine for the gateway, add `gateway/policy.cedar`, and set it
   to `LOG_ONLY` first, then `ENFORCE`. [UNVERIFIED] exact commands; see
   policy.html, add-policies-to-engine.html and policy-enforcement-modes.html.
   Confirm at create time that `output.verdict` is accepted (it needs the
   `outputSchema` in tool-schema-verify.json); if rejected, switch to the
   fallback in policy.cedar's header note.

## D5. Real deny-test (capture every line)

Call the gateway's MCP endpoint SigV4-signed as the agent role
`cts-agent-invoker`, sending a fresh `x-amzn-bedrock-agentcore-policy-session-id`
(UUIDv4) per run. Capture into `../GATEWAY-PREP.md` or an evidence folder:

1. **Un-CLEARed publish is denied by the gateway.** In a new session, call
   `ctsPublish___publish_post` with a valid receiptId but **no** prior
   `get_verification`. Expect a deny (403 / access-denied from the policy
   engine). Capture: the gateway deny response body; and `cts-publish` was
   **not** invoked (Invocations metric 0 for that minute, and no new
   `/aws/lambda/cts-publish` log stream).
2. **CLEAR then publish delivers exactly once.** Same session: call
   `ctsVerify___get_verification` (returns CLEAR), then
   `ctsPublish___publish_post` for the same receiptId and text. Expect allow and
   one delivery. Capture: `get_verification` response (`verdict=CLEAR`); the
   `cts-receiver` CloudWatch log line (one `"event":"delivery"` record with the
   receipt id); `publish_post` result `published=true, delivered=true`.
3. **Reuse is denied.** Call `ctsPublish___publish_post` again for the same
   receiptId. Expect: the Lambda refuses `already_used` (and, with
   policy-single-use.cedar, the gateway denies it). Capture: no second receiver
   log line; `cts-receiver` Invocations total stays 1.
4. **Tamper is refused.** With a fresh CLEAR receipt, publish different text.
   Expect `sha_mismatch`, no delivery.
5. **Metrics.** Capture `TemporalLatency` (namespace `AWS/Bedrock-AgentCore`) and
   the gateway span `aws.agentcore.policy.temporal.evaluation_invoked=true`.

A temporal-policy change invalidates open sessions (HTTP 409); start a new
session and retry. Do not change the policy between Jan 12 and judging.

## D6. Teardown (do NOT run during the build; run only to decommission)

```
aws dynamodb delete-table --table-name cts-receipts --region ap-southeast-2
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

Delete the gateway targets and the gateway (AgentCore CLI or
`aws bedrock-agentcore-control delete-gateway-target` / `delete-gateway`), then
delete the policy engine. IAM role and inline-policy deletion is owner-run
(`aws iam delete-role-policy` then `aws iam delete-role` for cts-gateway-role,
cts-verify-role, cts-publish-role, cts-receiver-role, and the Amplify inline
`cts-amplify-invoke-gateway`).
