# GATEWAY-FIX-1.md - close GATEWAY-REVIEW (4 blockers, 7 majors, 1 minor)

Branch `feat/publish-gateway`, from `80bc012`. Sydney (`ap-southeast-2`) only.
Account id `633898796092` (read-only `aws sts get-caller-identity`) is filled
into every IAM and Cedar file. No AWS create/update/delete/IAM call was made; no
push, no PR. All paths are under
`/Users/logesh/.kiro/crew/workspace/cleartosay/`.

**The promise now holds in the prepared design:** a post reaches the channel only
if the real verifier (run by cts-check) gave CLEAR for that exact text, for that
team, delivered to that team's own channel, at most once, and AWS refuses
everything else - including a forged receipt, a direct Lambda invoke, a skipped
gateway, a cross-team receipt, and an unsigned receiver POST. The receipt-mint
boundary is proven by tests; the AWS refusals are proven live at D5.

## What changed per finding

| Finding | What changed (file:line) | Test / proof |
|---|---|---|
| **B1** receipt forgeable via the app role | New `gateway/src/checkTool.ts` `checkDraft` is the sole writer: loads sources via `SourceStore`, runs the real `verify()` (`:46`), mints + `put`s a receipt only on CLEAR (`:64`). New `gateway/src/sourceStore.ts` (interface + fake). `gateway/iam/amplify-invoke-gateway.json:5` drops `dynamodb:PutItem` (now AssumeRole + InvokeFunction on cts-check). `gateway/iam/cts-check-lambda-perms.json:13` is the only `PutItem`. `gateway/src/tools.ts` has no `put` path. | `test/check_tool.test.ts` (CLEAR mints one receipt bound to the verifier's own hash + the team's channel; HOLD/unknown-team/bad-request write nothing); `test/no_mint_paths.test.ts` (get_verification and publish_post never call `put`) |
| **B2** caller can never match the Cedar principal | New `gateway/iam/cts-agent-invoker-trust.json` (account root may assume now) and `gateway/iam/cts-agent-invoker-perms.json:7` (`InvokeGateway` only). `gateway/gateway/policy.cedar:30,41` already name this assumed-role. `OWNER-IAM.md` steps 12-13, 17, 19 create it and add the Amplify role later. | IAM/Cedar wiring; D5 live deny-test |
| **B3** gateway role missing Policy permissions | New `gateway/iam/cts-gateway-policy-perms.json`: `GetPolicyEngine` (`:7`) + `AuthorizeAction`/`PartiallyAuthorizeActions` (`:14-15`) on the policy-engine and gateway ARNs, and `GetWorkloadAccessToken` scoped to `workload-identity/<gatewayId>*` (`:28`). `cts-gateway-perms.json` is now invoke-only (pre-deploy). `OWNER-IAM.md` step 18 attaches it after the ids exist. | AWS docs policy-permissions.html (cited); read-back at step 18 |
| **B4** no receiver mode both works and is secure | `gateway/iam/cts-publish-lambda-perms.json:17-19` grants `lambda:InvokeFunctionUrl`+`InvokeFunction` on cts-receiver. New `gateway/src/sigv4.ts` signs; `gateway/src/webhookClient.ts:108-109` signs the POST for service `lambda`. `gateway/src/receiver.ts:53-54` returns 400 on a malformed body and never logs it as a delivery. `DEPLOY-PLAN.md` D3 deletes the NONE fallback. | `test/receiver.test.ts` (malformed rejected, 400/200); SigV4 live at D5 |
| **M1** team/channel stored but not enforced | `gateway/src/tools.ts`: `getVerification` compares `r.team` to the server tenant (`:48`); `publishPost` binds team and delivers to the receipt's own channel from `markUsed` (`:100,:106`). `gateway/src/receiptStore.ts:60,64` adds `wrong_team` and returns the stored channel. `gateway/src/dynamoCommands.ts` puts `team` in the atomic condition and returns `ALL_NEW`. `gateway/gateway/tool-schema-publish.json` drops the caller `channel`. | `test/team_channel.test.ts`, `test/verify_tool.test.ts`, `test/dynamo_commands.test.ts` |
| **M2** broad Lambda resource policy, no direct-deny proof | `DEPLOY-PLAN.md` D4 removes the two `bedrock-agentcore add-permission` commands (same-account uses the gateway role identity policy); D5 case 7 adds a direct-invoke `AccessDenied` test. | D5 live |
| **M3** SSRF guard DNS rebinding | `gateway/src/webhookClient.ts:77` `selectAddress` validates every resolved address then returns one; `:106,:112` pins the HTTPS connect to that address and keeps SNI/cert hostname. | `test/webhook_guard.test.ts` (rebinding set rejected, empty rejected, one address pinned) |
| **M4** deploy plan not executable | New `gateway/package.json` (pinned deps), `gateway/package-lock.json`, `gateway/build.mjs` (esbuild), `gateway/.gitignore`. `DEPLOY-PLAN.md` D0 (npm ci/build/zip) and D4 (exact `agentcore` CLI: `AWS_IAM`, targets, policy-engine LOG_ONLY then ENFORCE, read-back). `OWNER-IAM.md` fills the account id and adds id-fill steps 15-18; every command block is runnable as pasted. | `npm run build` produces `dist/handlers.mjs` + `dist/receiver.mjs` |
| **M5** deny test weak | `DEPLOY-PLAN.md` D5 rewritten: 9 cases incl. same-session wrong-receipt correlation, forged-receipt-under-app-role, direct-invoke, cross-team, unsigned POST; unique run ids; metric `Sum` before/after a settled window, not "no new stream". | D5 live |
| **M6** tests exercise only mocks | New `gateway/src/dynamoCommands.ts` (pure builders) + `gateway/src/events.ts` (pure parsers). | `test/dynamo_commands.test.ts` (real condition string: sha+team+freshness+single-use, ALL_NEW), `test/events.test.ts` |
| **M7** output-schema fallback weakens CLEAR | `gateway/gateway/policy.cedar:18-23,49` keeps `output.verdict: "CLEAR"` and deletes the drop-the-predicate fallback; `tool-schema-verify.json` declares the `outputSchema`; `DEPLOY-PLAN.md` D4 says keep it and read the CREATE reason if it fails. | AWS docs (cited); validated at D4 create |
| **m1** exact-byte hashing untested | No code change (hashing already exact UTF-8, no normalization). | `test/hash_edge.test.ts` (NFC vs NFD, trailing space, CRLF all refuse `sha_mismatch`; exact bytes publish) |

## Test counts

| Suite | Command | Result |
|---|---|---|
| Gateway | `node --test --test-concurrency=1 'test/*.test.ts'` in `gateway/` | **45 pass, 0 fail** (was 19). Node v22.23.2 |
| Verifier (untouched) | `node --test --test-concurrency=1 'test/*.test.ts'` in `verifier/` | **5894 tests, 5787 pass, 107 fail** - the 107 known failures, unchanged |
| Build | `npm ci && npm run build` in `gateway/` | OK: `dist/handlers.mjs` (243 KB), `dist/receiver.mjs` (1.2 KB) |

New gateway tests: `check_tool` (4), `no_mint_paths` (2), `team_channel` (3), `dynamo_commands` (3), `events` (4), `receiver` (3), `hash_edge` (4), plus `selectAddress` (3) in `webhook_guard`.

## Remaining [UNVERIFIED] (live-only, at D4/D5)

1. The SigV4-signed delivery (`sigv4.ts` / `webhookClient.ts` network path) runs only in the deployed Lambda; `node --test` does not exercise it.
2. The `agentcore` v1 policy-engine create/attach/`log-only`/`enforce` behaviour and `agentcore status --json` output shape - commands taken from AWS getting-started docs; the read-back is the check.
3. The gateway-id / policy-engine-id read commands in `OWNER-IAM.md` 15-16 (`aws bedrock-agentcore-control list-gateways` / `list-policy-engines` JMESPath fields) - exact field names unconfirmed; fallback is `agentcore status --json` or the console.
4. The AgentCore Lambda-target event shape (top-level fields, `events.ts`) - the review marked it verified against the docs; final confirm at deploy.
5. `cts-check` cannot run end to end until the two named not-built seams exist: `novaExtractor.ts` and `postgresSourceStore.ts` both throw today, so cts-check never mints for unchecked text in the meantime.
6. `bedrock:InvokeModel` resource ARNs for the Nova 2 Lite global inference profile (`cts-check-lambda-perms.json`) - the inference-profile + foundation-model ARN set to confirm at deploy.
7. The Amplify compute role wiring (`OWNER-IAM.md` 19) runs only once the Amplify app exists.

## What the real SourceStore needs (B1)

`PostgresSourceStore.loadTeam(team)` must read, tenant-scoped with row-level
security keyed by team, from Amplify Postgres:

- the team's approved sources as `SourceInput[]` (`sourceId`, `eventId`, `approvedAt`, `text`, `lifecycle`, `supersedes`);
- the verifier `Policy` (`aliases`, `orgWide`, `dateOrder`, `hashtags`, `caseInsensitive`, `properForms`, `entityNumber`);
- the team's one destination channel URL (bound into the receipt; M1);
- the receipt TTL seconds.

It needs DB reachability from cts-check (VPC subnets + security group) and
credentials (RDS IAM auth or a Secrets Manager secret), added to
`cts-check-role` when built. The Nova extractor (`novaExtractor.ts`) needs the
live Nova 2 Lite global call implementing `Extractor.extractDraft`/`extractSource`;
the deterministic core already treats its output as untrusted hints.

## Commit ids (branch feat/publish-gateway, not pushed)

| Commit | What |
|---|---|
| `b049a5f` | the whole fix (gateway src, tests, iam, cedar, docs, build, lockfile) |

This report is committed in the follow-up commit on the same branch.
