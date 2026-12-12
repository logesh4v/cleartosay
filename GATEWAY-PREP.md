# GATEWAY-PREP.md - ClearToSay publish-step prep

Writer: kirocrew-worker (item it_67c15e58, round 13). Date: 2026-12-12 (IST).
Branch `feat/publish-gateway`, cut from `feat/verifier-core` at `3190662`.
PREPARED only - nothing was deployed, no AWS create/update/delete/IAM call was
made, no push, no PR. All design is Sydney (`ap-southeast-2`), matching
`PROBE.md` (all-Sydney) and `DECISION-GENERIC.md` section 7.3.

## Commits (local, feat/publish-gateway, not pushed)

| Commit | What |
|---|---|
| `a243e63` | verifier receipt-issue hook (the one allowed verifier edit): `verifier/src/receipt.ts` + one export line in `verifier/src/index.ts` |
| `74bac9b` | the whole `gateway/` tree (28 files) |

## What was built (paths, all under `/Users/logesh/.kiro/crew/workspace/cleartosay/`)

**1. Receipt (brief point 1).** `verifier/src/receipt.ts` - `issueReceipt(result, {team, channel, ttlSeconds, now?})`. On CLEAR it mints one **crypto-random 256-bit** `receiptId` (`randomBytes(32)`, 64 hex), **not** a hash of the text, and returns it with `textSha256` (the exact text's SHA-256, from `VerifyResult.draftHash`), `team`, `channel`, `expiresAt`, `used=false`, `createdAt`. Returns `null` for any non-CLEAR verdict, so a HOLD can never produce a receipt. Pure; no AWS, no state. Exported via `verifier/src/index.ts`.

**2. Publish tool Lambda (brief point 2).** `gateway/src/tools.ts` `publishPost` + `gateway/src/handlers.ts` `publishHandler` (Node 22, TypeScript). Refuses unless the receipt exists, is unused, is unexpired, and `SHA-256(text)` equals the stored `textSha256`; marks it used with one **atomic conditional write** before it delivers. Store: **DynamoDB in Sydney** (`gateway/src/dynamoStore.ts`, conditional `UpdateItem`). Justification (one line, also in `gateway/README.md`): the spec names no receipt store, so the brief default applies; DynamoDB co-locates with the Sydney publish Lambda and gives a single-operation atomic conditional mark, with no cross-Region write on the publish path.

**3. Webhook receiver (brief point 3).** `gateway/src/receiver.ts` - a Lambda (function URL) that logs one `{"event":"delivery", receiptId, channel, chars, at}` line per delivery (never the text, never a secret), so a demo shows "nothing arrived" vs "arrived once".

**4. Gateway + Cedar policy (brief point 4).** `gateway/gateway/tool-schema-verify.json` and `tool-schema-publish.json` (AgentCore Lambda-target `inlinePayload` tool schemas; `get_verification` declares an `outputSchema` with `verdict`). `gateway/gateway/policy.cedar` denies `publish_post` unless a `CLEAR` `get_verification` for the **same receipt id** was recorded earlier in the same session (`formerly within 1h ... output.verdict: "CLEAR"`). `gateway/gateway/policy-single-use.cedar` is the optional policy-level single-use variant (`since within`). Target names `ctsVerify` / `ctsPublish` drive the action prefixes `ctsVerify___get_verification` / `ctsPublish___publish_post`.

**5. IAM (brief point 5).** `gateway/iam/`: `cts-gateway-trust.json` + `cts-gateway-perms.json` (invoke the two tool Lambdas + `bedrock-agentcore:GetWorkloadAccessToken`), `cts-verify-lambda-*` (logs + `dynamodb:GetItem`), `cts-publish-lambda-*` (logs + `GetItem` + `UpdateItem`), `cts-receiver-lambda-*` (logs only), `amplify-invoke-gateway.json` (`bedrock-agentcore:InvokeGateway` on the gateway ARN + `dynamodb:PutItem` for persisting issued receipts). No wildcards beyond the documented `GetWorkloadAccessToken` workload-identity resource and the log-stream `:*` suffix.

**6. `gateway/OWNER-IAM.md` (brief point 6).** The exact owner-run commands, in order, one command per block, no comment lines inside blocks, no backslash continuations, no `AWS_`-prefixed text, each with a one-line description above and a check below.

**7. Local tests (brief point 7).** `gateway/test/` - `node --test`, mocks only. Un-CLEARed publish refused (`no_receipt`); tampered text refused (`sha_mismatch`); reused receipt refused (`already_used`, delivered once); expired refused (`expired`); CLEARed publish delivered **exactly once under two concurrent attempts** (`Promise.all`, deliver count asserted 1). Plus receipt-hook and SSRF-guard tests.

**8. `gateway/DEPLOY-PLAN.md` (brief point 8).** Deploy steps (table, Lambdas, function URL, gateway, targets, policy engine LOG_ONLY then ENFORCE) and the real deny-test with the evidence to capture (gateway deny body, zero `cts-publish` invocation for the denied call, the receiver log line, `TemporalLatency`). Teardown commands included, not run.

## Test results

| Suite | Command | Result |
|---|---|---|
| Verifier (unchanged by the hook) | `node --test --test-concurrency=1 'test/*.test.ts'` in `verifier/` | 5894 tests, **5787 pass, 107 fail** (the 107 known failures, same as baseline at `3190662`). Node v22.23.2. |
| Gateway | `node --test 'test/*.test.ts'` in `gateway/` | **19 tests, 19 pass, 0 fail**. Node v22.23.2. |

Gateway coverage: receipt hook 4 (random id != hash; identical text -> different ids; HOLD -> null; ttl/field validation), verify tool 4 (CLEAR / no_receipt / expired / already_used), publish tool 5 (the brief's five scenarios), webhook SSRF guard 6.

## Facts verified against AWS docs today (2026-12-12), with URLs

- Temporal policies are Dogwood, Cedar-compatible; `permit`/`forbid`, `formerly within`, `since within`, `count`, `sum`; deny-by-default; `LOG_ONLY`/`ENFORCE` modes. [policy-temporal](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-temporal.html)
- The one-time-use and "successful prerequisite, recently" patterns, and that a predicate may correlate `input.<field>: context.input.<field>` and `output.<field>: <literal>` in a `::response`; `eventResource: resource` is mandatory; `output.*` exists only when the target declares an output schema. [example-policies-temporal](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/example-policies-temporal.html)
- Session header `x-amzn-bedrock-agentcore-policy-session-id` (caller-generated UUIDv4; no id -> validation error with a temporal policy); Sydney supported; quotas 20 policies/engine, 3 operators/policy, 24h window; a temporal-policy change invalidates sessions (HTTP 409); gateway role needs `bedrock-agentcore:GetWorkloadAccessToken`. [policy-temporal](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-temporal.html), [policy-session-based-temporal](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-session-based-temporal.html)
- Lambda target config: `targetType: lambdaFunctionArn`, `toolSchemaFile`/`inlinePayload` with `name`/`description`/`inputSchema`; the tool action is `<targetName>___<toolName>`. [gateway-add-target-api-target-config](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/gateway-add-target-api-target-config.html), [gateway-add-target-lambda](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/gateway-add-target-lambda.html)
- Inbound IAM auth uses the IAM action `bedrock-agentcore:InvokeGateway`, scoped to the gateway ARN. [gateway-inbound-auth](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/gateway-inbound-auth.html)
- Content from these pages was rephrased for compliance with licensing restrictions.

## [UNVERIFIED] items (each with a fallback in the files)

1. **`outputSchema` on a Lambda-target tool.** `policy.cedar` correlates `output.verdict: "CLEAR"`, which needs `get_verification` to declare an output schema. The docs confirm `output.*` requires one and that Lambda targets *can* declare outputs, but the exact `inlinePayload` key for a Lambda target was not shown verbatim. Fallback (in `policy.cedar` header and `DEPLOY-PLAN.md` D4): correlate on input only and move the CLEAR check inside the Lambda.
2. **`input.receiptId` correlation on the negated `since`-left predicate** in `policy-single-use.cedar`. The documented one-time-use example correlated only `eventResource`. Fallback: use `policy.cedar` (`formerly within`) and rely on the Lambda's atomic conditional write for single use (already airtight; proven by the concurrent test).
3. **Exact `authorizerType` enum for IAM-identity inbound auth** at `CreateGateway` (the page names "IAM identity" but not the literal). Noted in `DEPLOY-PLAN.md` D4.
4. **Exact commands to create a policy engine, add a policy, and set LOG_ONLY/ENFORCE** - not fetched; `DEPLOY-PLAN.md` points to policy.html / add-policies-to-engine.html / policy-enforcement-modes.html.
5. **`GetWorkloadAccessToken` resource ARN** (`workload-identity-directory/default...`) - shape taken from the spec; confirm against policy-permissions.md.
6. **AgentCore Lambda-target event shape** passed to the handler (input top-level vs nested) - `handlers.ts` assumes top-level; confirm at deploy.
7. **Receiver function-URL auth.** If the receiver is `AWS_IAM`, the publish Lambda's POST must be SigV4-signed; `webhookClient.ts` does not yet sign. Use `NONE` for a quick demo, or add a signer. Noted in `DEPLOY-PLAN.md` D3.

## Open questions for the owner

1. **Account id** - only the last 4 (6092) are known from `PROBE.md`; `<ACCOUNT_ID>` placeholders in the IAM/policy files need the full id before deploy.
2. **Amplify compute role name** for `OWNER-IAM.md` step 11 (`<AMPLIFY_COMPUTE_ROLE>`), and the Amplify Bedrock integration set to **full** role mode.
3. **Divergence from spec 7.3, needs your call.** This prep sends the exact post **text** to the Sydney publish Lambda so it can bind `SHA-256(text)` to the receipt (brief point 2). Spec 7.3 keeps tenant text in Mumbai and sends only hashes/ids to Sydney. For the hackathon demo the text-to-Sydney path is simplest and fully testable; if you want the stricter "no text leaves Mumbai" property, the publish Lambda forwards to a Mumbai internal route that holds the text and does the hash check. Recommendation: keep the text-to-Sydney path for the demo, note the stricter variant in the article.
4. **Receipt persistence path.** The app (Mumbai) does a cross-Region `PutItem` to the Sydney `cts-receipts` table (hence `dynamodb:PutItem` in `amplify-invoke-gateway.json`). Confirm this, or move issuance to a thin Sydney writer.
5. **Greenlight** preview access in Sydney for authoring/checking `policy.cedar`.
