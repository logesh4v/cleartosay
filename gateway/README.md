# ClearToSay publish gateway (prep)

This directory prepares the ClearToSay **publish step** so it can be deployed and
deny-tested right after the owner runs the IAM steps in `OWNER-IAM.md`. Nothing
here is deployed. All of it is in Sydney (`ap-southeast-2`), matching
`../PROBE.md` (all-Sydney) and `DECISION-GENERIC.md` section 7.3.

## What a publish is

1. The app invokes **`cts-check`** (a dedicated Lambda) with just the draft
   text. The tenant (team) is the **server-configured `CTS_TEAM`**, never a
   caller input (N5): the caller cannot select another team's approved data or
   mint a receipt for it. cts-check loads that team's approved sources, policy,
   channel and TTL itself, gets the Nova markings itself, runs the deterministic
   verifier (`../verifier`), and **only on CLEAR** mints one random 256-bit
   receipt id (never a hash of the text) bound to the exact text's SHA-256, the
   team, the channel, an expiry and `used=false`, and writes it to DynamoDB. No
   caller passes a verdict, hash, team or channel in as trusted input. Among
   the workload roles this build prepares, **only `cts-check-role` holds
   `dynamodb:PutItem`** (plus the disposable `cts-check-d5-role` during D5 only),
   and cts-check is the only application code path that writes a receipt.
   Every receipt carries a server-set `issuer` (`prod` from cts-check, `d5`
   from cts-check-d5, compiled into each bundle); production verify/publish
   accept only `prod`, and D5 receipts live in the separate table
   `cts-receipts-d5` (R4-B1).
   Account administrators can also write the table or change IAM; they are
   trusted and outside the application threat model (R3-m1) (`src/checkTool.ts`, `../verifier/src/receipt.ts`).
2. The agent calls the gateway tool **`get_verification(receiptId)`**, which
   returns `CLEAR` only for a receipt that exists, belongs to this tenant, is
   unexpired and is unused.
3. The agent calls **`publish_post(receiptId, text)`**. The AgentCore Gateway
   **policy engine denies** this unless a `CLEAR` `get_verification` response for
   the **same receipt id** was recorded earlier in the same session
   (`gateway/policy.cedar`). The publish Lambda then refuses unless the receipt
   exists, belongs to this tenant, is unused, unexpired, and `SHA-256(text)`
   equals the stored hash, and **marks it used atomically** (DynamoDB conditional
   write) before it delivers. Delivery goes to the receipt's OWN stored channel,
   not a caller value. Single use: a receipt publishes at most once.
4. The **webhook receiver** (`src/receiver.ts`, an AWS_IAM Lambda function URL)
   logs each delivery with its receipt id, so a demo shows "nothing arrived" (no
   log line) versus "arrived once" (exactly one line). The publish Lambda
   SigV4-signs its POST; a malformed or unsigned request is refused.

## Files

| Path | What |
|---|---|
| `../verifier/src/receipt.ts` | the receipt-issue hook (the one verifier edit) |
| `src/checkTool.ts` | `checkDraft` - the application receipt writer (cts-check and cts-check-d5) |
| `src/sourceStore.ts` | `SourceStore` contract + in-memory fake (tests) |
| `src/postgresSourceStore.ts` | the real Amplify Postgres source store (named seam, not built yet) |
| `src/novaExtractor.ts` | the live Nova 2 Lite markings boundary (Bedrock Converse) |
| `src/toolHandlers.ts` | shared verify/publish Lambda wiring, given each bundle's compiled-in issuer and table (R4-B1) |
| `src/handlersToolsD5.ts` | disposable D5 tool copies cts-verify-d5 / cts-publish-d5 (table cts-receipts-d5, issuer d5 only) |
| `src/fixtureSourceStore.ts` | D5 harness SourceStore (two-team bundled fixture; NOT the product) |
| `src/fixtureExtractor.ts` | D5 harness Extractor (replays fixture markings; fails closed) |
| `src/d5Fixture.ts` | loader + types for the D5 harness fixture |
| `fixtures/d5-fixture.json` | bundled read-only two-team D5 harness fixture (generated) |
| `scripts/make-d5-fixture.ts` | dev generator for `fixtures/d5-fixture.json` |
| `src/receiptStore.ts` | `ReceiptStore` contract + in-memory store (tests) |
| `src/dynamoStore.ts` | DynamoDB store for the Lambdas (AWS SDK isolated here) |
| `src/dynamoCommands.ts` | pure DynamoDB command builders (unit-tested conditions) |
| `src/tools.ts` | `getVerification` and `publishPost` pure logic |
| `src/events.ts` | pure handler event parsers |
| `src/webhookClient.ts` | SSRF-guarded, IP-pinned HTTPS delivery |
| `src/sigv4.ts` | SigV4 signer for the AWS_IAM receiver (deploy path only) |
| `src/receiver.ts` | webhook receiver (logs each delivery; refuses malformed) |
| `src/handlers.ts` | production Lambda entrypoints for cts-check, cts-verify, cts-publish (no fixture code; refuses D5 settings) |
| `src/handlersD5.ts` | entrypoint for the disposable D5 function cts-check-d5 (fixture harness; separate bundle `dist/checkd5.mjs`) |
| `scripts/d5.mjs` | D5 evidence helper: builds gateway request bodies, checks captured responses and log lines (no AWS calls) |
| `ctsgateway/` | the AgentCore CLI project (created empty with `agentcore create`; D4 declares the gateway, targets, engine and policy in it) |
| `build.mjs` | esbuild bundler for the Lambda zips |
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
node --test --test-concurrency=1 'test/*.test.ts'
```

No AWS and no network: the tests inject the in-memory stores, a fake SourceStore
and a mock deliverer, and drive cts-check through the real verifier. The DynamoDB
and HTTPS/SigV4 paths are isolated in `dynamoStore.ts`, `sigv4.ts` and the
network half of `webhookClient.ts`, which the tests do not import; the request
shapes those modules send are checked through the pure builders in
`dynamoCommands.ts` and the pure `selectAddress` guard.

## Building the Lambda zips

```
npm ci
npm run build
```

See `DEPLOY-PLAN.md` D0 for the zip commands. `node_modules/` and `dist/` are
git-ignored; `package-lock.json` is committed and pins every dependency. Nothing
is external (R4-m2, R6-m1): `build.mjs` bundles the pinned `@aws-sdk/*` clients
(3.1189.0), the credential providers and the direct `@smithy/*` packages into
each file, so a deployed function never uses the SDK copy the nodejs22.x
runtime ships. `test/packaged_handler.test.ts` imports every bundle from a task
directory with no `node_modules` above it and checks the inlined SDK versions
against `package-lock.json`. `novaExtractor.ts` still imports
`@aws-sdk/client-bedrock-runtime` dynamically inside its one Bedrock Converse
call, so the unit tests that do not reach that call need nothing installed. The generated `.filled` policy copies (OWNER-IAM 18/19) are
git-ignored too.
