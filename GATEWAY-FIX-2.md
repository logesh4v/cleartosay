# GATEWAY-FIX-2.md - close GATEWAY-REVIEW-2 (4 blockers, 3 majors, 2 minors)

Branch `feat/publish-gateway`, from `811b27c`. Sydney (`ap-southeast-2`) only.
Account id `633898796092`. No AWS create/update/delete/IAM call was made; the one
allowed exception, a single Bedrock inference call, is recorded below. No push,
no PR. `verifier/` was not touched. All paths are under
`/Users/logesh/.kiro/crew/workspace/cleartosay/`.

**The promise now holds in the prepared design:** a post reaches the channel only
if the real verifier (run by cts-check) gave CLEAR for that exact text, for that
team and channel, at most once, and AWS refuses everything else, including a
caller that skips the gateway. The gateway/policy deployment can now reach an
enforced policy (N1/N2), the receiver IAM authorizes the signed call (N3), and
the D5 deny-test can create genuine CLEAR receipts (N4) and run the live
cross-team / wrong-channel attacks (N7).

## What changed per finding

| Finding | What changed (file:line) | Test / proof |
|---|---|---|
| **N1** policy-engine setup circular, wrong id field | `DEPLOY-PLAN.md` D4 reordered (gateway -> temp gateway-role Policy on gateway+`policy-engine/*` -> engine LOG_ONLY -> read id -> tighten to exact engine ARN -> re-attach -> add Cedar -> ENFORCE). New `gateway/iam/cts-gateway-policy-bootstrap.json` (wildcard `policy-engine/*`). `OWNER-IAM.md` 15/17 read ids and STOP on empty/`None`; 16/18 regenerate `.filled` files from placeholder templates (safe to re-run), never edit in place. Step 17 reads `policyEngines[?name=='cts-policy-engine'].policyEngineId`. | Owner runbook; read-backs at 16/18; `agentcore status --json` at D4.9 (live, D5) |
| **N2** tool schema files use the API `inlinePayload` wrapper | `gateway/gateway/tool-schema-verify.json` and `tool-schema-publish.json` are now top-level arrays; `outputSchema` kept on verify. | `test/tool_schema.test.ts` (Array.isArray, names, outputSchema present, no `inlinePayload`) |
| **N3** function-URL IAM applies one condition to both actions | `gateway/iam/cts-publish-lambda-perms.json:19-23` `InvokeFunctionUrl` + `StringEquals lambda:FunctionUrlAuthType=AWS_IAM`; `:28-32` separate `InvokeFunction` + `Bool lambda:InvokedViaFunctionUrl=true`, both scoped to cts-receiver. | AWS urls-auth.html (cited); live at D5 case 2/8 |
| **N4** D5 cannot create valid CLEAR receipts | New D5 harness: `src/fixtureSourceStore.ts` (two-team sources/policy/channel/TTL, unknown team -> null -> HOLD), `src/fixtureExtractor.ts` (exact-match markings, unknown text -> `-1` offsets -> HOLD), `src/d5Fixture.ts` loader, `fixtures/d5-fixture.json` (generated from two KNOWN-CLEAR verifier fixtures), `scripts/make-d5-fixture.ts`. cts-check still runs real `verify()` and is still the only writer (`src/checkTool.ts:55-90`). Named a D5 harness in code/README/DEPLOY-PLAN; NOT the product. Real `NovaExtractor` built (`src/novaExtractor.ts`: Bedrock Converse, `global.amazon.nova-2-lite-v1:0`, async `prepare` -> sync replay, output parsed as untrusted hints `:68`, fail-closed). Postgres stays a named seam (`src/postgresSourceStore.ts`, unchanged). | `test/d5_harness.test.ts` (CLEAR mints per team; unknown team/draft HOLD; cross-team; wrong-channel), `test/nova_extractor.test.ts` (parser on recorded replies, fenced JSON, junk fail-closed, smuggled verdict ignored, `prepare`) + the live smoke call below |
| **N5** cts-check trusts caller-selected tenant | `src/checkTool.ts:20` `CheckInputPublic = { draft }` only; `:39` team moved to `CheckDeps`; `:62,:85` tenant read from server config. `src/events.ts:26-28` `parseCheckEvent` drops team. `src/handlers.ts:65` passes `team: CTS_TEAM`. README step 1 and the test comment corrected. | `test/check_tool.test.ts` (team via deps; empty server team -> no_tenant), `test/events.test.ts` (caller team ignored) |
| **N6** OWNER-IAM step 19 not an executable Amplify step | Step 19 removed from `OWNER-IAM.md`; moved unchanged in intent to new `gateway/AMPLIFY-WIRING-TODO.md`. The wrong Gen 2 `aws amplify list-apps` lookup is dropped; the exact Amplify CLI, compute-role read and env name are marked [UNVERIFIED] "do not guess". | n/a (no app exists; `PROBE.md` section 3) |
| **N7** D5 omits live team/channel attacks | `DEPLOY-PLAN.md` D5 case 10 (mint team-a receipt, flip tool Lambdas to team-b, expect `wrong_team` deny, restore) and case 11 (publish with an extra bogus `channel`, delivery logs only team-a's bound `?team=team-a`). | Local equivalents in `test/d5_harness.test.ts`; live at D5 |
| **N8** Nova global inference IAM broader than documented | `gateway/iam/cts-check-lambda-perms.json:17-47` the documented three statements: Sydney inference-profile (`aws:RequestedRegion=ap-southeast-2`), Sydney FM (+`bedrock:InferenceProfileArn`), region-less global FM (`aws:RequestedRegion=unspecified` + profile ARN). | AWS global-cross-region-inference.html (cited); live at D5 |
| **N9** invoker trust keeps account-root | `gateway/iam/cts-agent-invoker-trust.json:7` trusts only `role/cts-d5-tester`. New `cts-d5-tester-trust.json` (owner assumes) + `cts-d5-tester-perms.json` (AssumeRole on invoker only). `OWNER-IAM.md` 11A/11B create it; D6 tears it down. | Owner runbook; read-back at 12; teardown in D6 |

Also from the command audit: `DEPLOY-PLAN.md` D2 now spells out all four
`create-function` commands and every `update-function-configuration` as exact
commands with no angle-bracket values; the receiver-host and receiver-base env
values are set in D3 from `$(...)` once the function URL exists.

## Test counts

| Suite | Command | Result |
|---|---|---|
| Gateway | `node --test --test-concurrency=1 'test/*.test.ts'` in `gateway/` | **60 pass, 0 fail** (was 45). Node v22.23.2 |
| Build | `npm run build` in `gateway/` | OK: `dist/handlers.mjs` (249 KB), `dist/receiver.mjs` (1.2 KB) |
| Verifier | not run, as directed (not touched; memory tight) | - |

New/changed gateway tests: `tool_schema` (3), `d5_harness` (6), `nova_extractor`
(6), plus `check_tool` and `events` updated for N5.

## Nova smoke call (N4)

One live Bedrock Converse call, Sydney, no create/update/delete/IAM:

- caller: `arn:aws:iam::633898796092:user/logesh-admin`
- model id: `global.amazon.nova-2-lite-v1:0`, region `ap-southeast-2`
- latency: 1491 ms; `stopReason` `end_turn`; usage 63 input / 88 output / 151 total tokens
- returned a JSON object in a ```json fence (clause segmentation); no secret text printed

The reply shape is advisory only: `parseNovaExtraction` reads clause/span
structure and fails closed on anything it cannot map, and the deterministic core
re-derives every cue, so a non-conforming reply HOLDs rather than mis-clearing.

## Remaining [UNVERIFIED] (live-only, at D4/D5)

1. The AgentCore v1 flow end to end: gateway create, target create with the
   array `toolSchemaFile`, policy-engine LOG_ONLY then ENFORCE, and
   `agentcore status --json` shape - commands from AWS docs; read-backs are the check.
2. The id-read JMESPath fields `list-gateways items[].gatewayId` and
   `list-policy-engines policyEngines[].policyEngineId` - the STOP guards catch an
   empty result and fall back to `agentcore status --json` / the console.
3. The SigV4-signed delivery network path and the N3 two-condition authorization
   on the live function URL (D5 case 2/8).
4. The DynamoDB atomic single-use condition under a real race (D5 case 4).
5. The N8 three-part inference IAM authorizing the real cts-check Nova call
   (the smoke call above ran as admin, not as `cts-check-role`).
6. Live cross-team (D5 case 10) and wrong-channel (D5 case 11) against the
   deployed harness; proven only locally here.
7. The production seams: `PostgresSourceStore` (Amplify step) still throws; the
   live `NovaExtractor` Converse path runs only in the deployed Lambda.
8. Amplify compute-role wiring (`AMPLIFY-WIRING-TODO.md`) once the app exists.

## Commit ids (branch feat/publish-gateway, not pushed)

| Commit | What |
|---|---|
| `39b1f48` | the whole fix (gateway src, tests, iam, cedar schemas, fixture + generator, docs) |

This report is committed in the follow-up commit on the same branch.
