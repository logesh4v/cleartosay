# ClearToSay publish gateway (prep)

This directory prepares the ClearToSay **publish step** so it can be deployed and
deny-tested right after the owner runs the IAM steps in `OWNER-IAM.md`. Nothing
here is deployed. All of it is in Sydney (`ap-southeast-2`), matching
`../PROBE.md` (all-Sydney) and `DECISION-GENERIC.md` section 7.3.

## What a publish is

1. The app runs the deterministic verifier (`../verifier`). On **CLEAR** the
   verifier hook `issueReceipt` mints **one random 256-bit receipt id** (never a
   hash of the text) and stores it with the exact text's SHA-256, the team, the
   channel, an expiry and `used=false` (`../verifier/src/receipt.ts`). The app
   persists it to DynamoDB in Sydney.
2. The agent calls the gateway tool **`get_verification(receiptId)`**, which
   returns `CLEAR` only for a receipt that exists, is unexpired and is unused.
3. The agent calls **`publish_post(receiptId, text, channel)`**. The AgentCore
   Gateway **policy engine denies** this unless a `CLEAR` `get_verification`
   response for the **same receipt id** was recorded earlier in the same session
   (`gateway/policy.cedar`). The publish Lambda then refuses unless the receipt
   exists, is unused, unexpired, and `SHA-256(text)` equals the stored hash, and
   **marks it used atomically** (DynamoDB conditional write) before it POSTs to
   the webhook. Single use: a receipt publishes at most once.
4. The **webhook receiver** (`src/receiver.ts`, a Lambda function URL) logs each
   delivery with its receipt id, so a demo shows "nothing arrived" (no log line)
   versus "arrived once" (exactly one line).

## Files

| Path | What |
|---|---|
| `../verifier/src/receipt.ts` | the receipt-issue hook (the one verifier edit) |
| `src/receiptStore.ts` | `ReceiptStore` contract + in-memory store (tests) |
| `src/dynamoStore.ts` | DynamoDB store for the Lambdas (AWS SDK isolated here) |
| `src/tools.ts` | `getVerification` and `publishPost` pure logic |
| `src/webhookClient.ts` | SSRF-guarded HTTPS delivery (`assertAllowedUrl`, `isBlockedIp`) |
| `src/receiver.ts` | webhook receiver (logs each delivery) |
| `src/handlers.ts` | Lambda entrypoints for cts-verify and cts-publish |
| `gateway/tool-schema-*.json` | AgentCore Lambda-target tool schemas |
| `gateway/policy.cedar` | the temporal publish-after-CLEAR policy |
| `gateway/policy-single-use.cedar` | optional policy-level single-use variant |
| `iam/*.json` | trust + least-privilege permission policies |
| `OWNER-IAM.md` | the exact commands the owner runs (IAM, one per block) |
| `DEPLOY-PLAN.md` | deploy + real deny-test steps, evidence, teardown |

## Store choice

**DynamoDB in Sydney.** The spec names no receipt store (only Postgres decision
rows in Mumbai), so the brief default applies. DynamoDB co-locates with the
Sydney publish Lambda and gives a single-operation atomic conditional `UpdateItem`
for the single-use mark, avoiding a cross-Region write on the publish hot path.

## Tests

```
node --test 'test/*.test.ts'
```

No AWS and no network: the tests inject the in-memory store and a mock
deliverer. The DynamoDB and HTTPS paths are isolated in `dynamoStore.ts` and the
network half of `webhookClient.ts`, which the tests do not import.
