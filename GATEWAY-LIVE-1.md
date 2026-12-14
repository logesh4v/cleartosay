# GATEWAY-LIVE-1.md - first live run of the ClearToSay publish gate

**Date:** 2026-12-14, 20:10 to 23:30 IST. **Account:** 633898796092.
**Region:** ap-southeast-2 (Sydney). **Branch:** `feat/publish-gateway`, tip at
the end of this run `c8b5979` plus the commit that adds this file. Nothing is
pushed and no PR is open.

**Result:** the gateway is live in ENFORCE mode. The D5 live deny-test passed
every case on its third run (run 3), D5.14 and D5.15 passed, D6a removed every
D5 test resource, and D6a Gate 0 printed PASS.

Models: inside the ClearToSay app only Amazon Nova is used (the production
`cts-check` role may call the Nova 2 Lite global inference profile). No D5 case
calls a model. Other models are used only in Kiro Crew, as reviewers and judges,
never inside the app.

---

## 1. Steps and their real output

| Step | Who ran it | Output |
|---|---|---|
| OWNER-IAM 2-16 | Logesh, via `gateway/run-iam-2-16.sh` | Steps 2-15 passed. Step 16 first failed with `MalformedPolicyDocument` (IAM had not yet propagated the new `cts-d5-tester`); a re-run about 70 s later created `cts-agent-invoker` at 2026-12-14T14:35:28Z. A retry note was added to OWNER-IAM step 16 (`ec11368`). |
| D0 build | agent | `npm test` 115/116 (the one failure is the "project is empty" guard, expected after D4.2 declares resources); `OK: seven zips`, `OK: zips laid out` |
| D1 tables | agent | `OK: table active`, TTL on `expiresAt`, `OK: D5 table active` |
| D2 Lambdas | agent | seven `OK: <fn> active`; production `cts-check` env has no D5 setting |
| D3 receiver URL | agent | function URL `AWS_IAM`; allow-lists set on `cts-publish` and `cts-publish-d5`; `cts-check-d5` bound to the receiver |
| D4.0-D4.4 gateway | agent | `deployed project 'ctsgateway'`; gateway `ctsgateway-default-cts-gateway-vk0eae1n7x` READY |
| OWNER-IAM 18 | Logesh | `OK: gateway ctsgateway-default-cts-gateway-vk0eae1n7x filled and both policies attached` |
| D4.5-D4.6 engine | agent | engine `ctsgateway_default_cts_policy_engine-wgeli3axat` ACTIVE, gateway attached in LOG_ONLY |
| OWNER-IAM 19 | Logesh | `OK: gateway ctsgateway-default-cts-gateway-vk0eae1n7x, engine ctsgateway_default_cts_policy_engine-wgeli3axat, tightened policy attached` |
| D4.7 Cedar policy | agent | failed twice, then passed after two fixes (section 2): policies `ctsGetVerification` and `ctsPublishAfterClear` ACTIVE |
| D4.8 ENFORCE | agent | `OK: mode set to ENFORCE`, deployed |
| D4.9 read-back gate | agent | `PASS: gateway ctsgateway-default-cts-gateway-vk0eae1n7x is ENFORCE on ctsgateway_default_cts_policy_engine-wgeli3axat and READY` |
| IAM-HANDOFF step 20 | Logesh | `OK: attached .../iam/cts-agent-invoker-perms-v2.json` (invoker gets `GetGateway`, section 2) |
| D5 run 3 | agent | all PASS, section 3 |
| D5.14 restore | agent | `PASS ... gateway targets -> cts-verify, cts-publish; D5 copies back on cts-receipts-d5/team-a with the allow-list; D5 run marker = restored` |
| D5.15 cleanup | agent | `OK: D5 config deleted, D5 cache files removed, ~/.aws/config unchanged` |
| D6a deletes (IAM-HANDOFF step 21) | Logesh | the three D5 functions, their log groups, `cts-receipts-d5`, the gateway role's D5 invoke policy, three D5 roles and `cts-d5-tester` deleted |
| D6a Gate 0 | agent | `PASS no D5 receipt is reachable: D5 table, D5 functions, their log groups, D5 roles and the gateway D5 invoke policy are gone; production tools on cts-receipts/team-a with allow-list pgvfjbq37bsnkaf6pndhmsbn3u0pqbvl.lambda-url.ap-southeast-2.on.aws; gateway targets -> cts-verify, cts-publish` |

The OWNER-IAM steps and the D6a deletes were run by Logesh because Kiro Crew
safety floors block the agent from IAM writes
(`aws-destructive-iam-privilege-mutate`), Lambda deletes
(`aws-destructive-lambda-delete-function`) and log deletes
(`aws-destructive-logs-delete`). Each was handed over as one awk-extractable
line in `gateway/IAM-HANDOFF.md`.

---

## 2. Defects found live, and their fixes

The live run found five defects that the earlier reviews and local tests could
not reach. Each fix is committed on `feat/publish-gateway`.

| # | Where it showed | Cause | Fix | Commit |
|---|---|---|---|---|
| 1 | D4.7 deploy | AWS reported a 2048-char limit; the real cause was CloudFormation's error-message field overflowing while it echoed the whole commented statement | comments moved to `gateway/gateway/POLICY-NOTES.md`; permit blocks byte-identical (strip-and-diff empty); test fails if a filled `.cedar` reaches 2048 | `7df1322` |
| 2 | D4.7 redeploy | an AgentCore policy holds exactly one Cedar statement; `policy.cedar` held two permits | split into `policy-verify.cedar` and `policy.cedar`; `policy-single-use.cedar` keeps only its own permit; permits byte-identical; test asserts one statement per file | `3aee31d` |
| 3 | D5 case 1, first run | `agentcore gateway invoke` calls `bedrock-agentcore:GetGateway` as the caller; the invoker had only `InvokeGateway`, so IAM refused before Cedar ran | `GetGateway` added on the one gateway ARN (`iam/cts-agent-invoker-perms-v2.json`, IAM-HANDOFF step 20) | `9ebeb19` |
| 4 | D5 case 2, first run | `sigv4.ts` signed the `?team=team-a` query inside `path`, so the canonical query was empty and the receiver URL returned 403 "signature does not match" | `path: u.pathname`, `query: Object.fromEntries(u.searchParams)`; live probe 403 before, 200 after; new `test/sigv4.test.ts` fails on the old code | `81a84e1` |
| 5 | D5 case 2, second run | Node 22 calls the pinned https `lookup` with `{all: true}` and expects an array; the single-address answer threw "Invalid IP address: undefined" on every delivery | `makePinnedLookup` answers both forms with only the pinned address; live `makeHttpsDeliver` probe DELIVERED; two unit tests | `2361c00` |

Runs 1 and 2 each consumed their first receipt in a failed delivery, so each
was closed with D5.14 and D5.15 and D5 was restarted from D5.0. Their evidence
is kept in `d5-evidence-20261214224739/` (run 1) and
`d5-evidence-20261214225936/` (run 2). Run 3 is in `d5-evidence/` (start
2026-12-14T17:29:36Z).

Gateway test suite after the fixes: 123 tests, 122 pass. The one failure is
`the committed AgentCore project is the empty agentcore create state`, which
fails because the working-tree `agentcore.json` now holds the live declarations
(see section 5).

---

## 3. D5 run 3: each case and the layer that decided it

| Case | Test | Output | Layer that decided it |
|---|---|---|---|
| D5.4 | mint six team-a receipts from the fixture draft | `PASS: six receipts` | `cts-check-d5` |
| D5.5 | unknown draft | `PASS no receipt (HOLD)` | `cts-check-d5` verifier |
| D5.6 | fixture draft on production `cts-check` | `PASS no receipt (PostgresSourceStore not implemented ...)` | production `cts-check` has no fixture mode |
| 1 | publish with no CLEAR | `PASS denied: ... Tool call not allowed due to policy enforcement [No policy applies to the request (denied by default).]`; `PASS: cts-publish-d5 and cts-publish invocations 0` | **Cedar policy** (deny by default); no tool Lambda ran |
| 2 | CLEAR, then publish the exact text | `PASS CLEAR`, `PASS published+delivered`, `PASS 1 line(s) containing "event":"delivery"` | Cedar allowed it; delivered exactly once |
| 3 | CLEAR for mint-2, publish mint-3 | `PASS denied: ... policy enforcement ...`; `PASS 0 line(s) containing "event":"publish"` | **Cedar policy** (receipt id correlation) |
| 4 | publish mint-1 again (reused ID) | `PASS refused already_used`; still `PASS 1 line(s) ... delivery` | **publish check** (atomic conditional mark in DynamoDB) |
| 5 | CLEAR, then publish different text (tampered) | `PASS refused sha_mismatch` | **publish check** (text hash) |
| 6 | forged receipt `PutItem` as invoker and tester, both tables | `PASS: all four PutItem calls denied` | **IAM** (caller roles hold no PutItem) |
| 7 | invoker calls the publish Lambdas directly | `PASS: direct cts-publish-d5 and cts-publish invokes denied` | **IAM** (no `lambda:InvokeFunction`) |
| 8 | unsigned POST to the receiver URL | `PASS: unsigned POST 403` | **function URL `AWS_IAM` auth** |
| 9 | record deployed configuration | `PASS: gateway recorded, ENFORCE`, `PASS: configuration recorded` | record only |
| 10 | team-a receipt while the tools run as team-b | `PASS HOLD wrong_team`, `PASS denied: ... policy enforcement ...`, `PASS 0 line(s) ... delivery` | **verify check** (tenant) returned HOLD, so **Cedar** found no CLEAR and denied publish |
| 11 | publish with an extra caller `channel` | `PASS published+delivered`, `PASS 1 line(s) containing ?team=team-a`, `PASS 0 line(s) containing attacker.example` | publish ignores the caller channel; delivers to the receipt's own channel |
| 12 | a D5 receipt (fixture ID) sent to production verify and publish | `PASS HOLD no_receipt`, `PASS refused no_receipt` | **production tools** read only `cts-receipts` |

None of the gateway refusals in run 3 came from IAM. Cases 1, 3 and 10 were
refused by the Cedar policy, and cases 4 and 5 by the publish check. IAM
decided only cases 6 and 7, which test IAM directly.

---

## 4. Resources left running

| Resource | ARN or name |
|---|---|
| AgentCore Gateway (ENFORCE, READY, inbound `AWS_IAM`) | `arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:gateway/ctsgateway-default-cts-gateway-vk0eae1n7x` |
| Gateway MCP URL | `https://ctsgateway-default-cts-gateway-vk0eae1n7x.gateway.bedrock-agentcore.ap-southeast-2.amazonaws.com/mcp` |
| Gateway targets | `ctsVerify` -> `arn:aws:lambda:ap-southeast-2:633898796092:function:cts-verify`; `ctsPublish` -> `arn:aws:lambda:ap-southeast-2:633898796092:function:cts-publish` (both READY) |
| Policy engine | `arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:policy-engine/ctsgateway_default_cts_policy_engine-wgeli3axat` |
| Policy `ctsGetVerification` | `.../policy-engine/ctsgateway_default_cts_policy_engine-wgeli3axat/policy/ctsGetVerification-y5n0tsnuey` |
| Policy `ctsPublishAfterClear` | `.../policy-engine/ctsgateway_default_cts_policy_engine-wgeli3axat/policy/ctsPublishAfterClear-21krbnalh1` |
| Lambda functions | `arn:aws:lambda:ap-southeast-2:633898796092:function:cts-check`, `...:cts-verify`, `...:cts-publish`, `...:cts-receiver` |
| Receiver function URL (`AWS_IAM`) | `https://pgvfjbq37bsnkaf6pndhmsbn3u0pqbvl.lambda-url.ap-southeast-2.on.aws/` |
| DynamoDB table (on-demand, 0 items) | `arn:aws:dynamodb:ap-southeast-2:633898796092:table/cts-receipts` |
| IAM roles | `arn:aws:iam::633898796092:role/cts-gateway-role`, `cts-verify-role`, `cts-publish-role`, `cts-receiver-role`, `cts-check-role`, `cts-agent-invoker` |
| CloudFormation stacks | `AgentCore-ctsgateway-default` (UPDATE_COMPLETE), `CDKToolkit` (CDK bootstrap: staging S3 bucket and ECR repository) |
| CloudWatch log groups | `/aws/lambda/cts-check`, `cts-publish`, `cts-receiver`, `cts-verify` (no retention set) |
| CloudWatch Transaction Search | enabled by `agentcore deploy` (trace destination `CloudWatchLogs`, ACTIVE) |

`cts-publish` runs the fixed build (code SHA-256
`uGFzscdH6vOgaHI2anLsX2t+NCFmGJg96aZ7FMIP7Ls=`). `cts-verify` and `cts-check`
still run the D0 build; they share the bundle but never call the delivery code
that changed.

---

## 5. Cost

Nothing left running has an hourly charge. Every item is billed per request or
per byte stored, so the idle cost is about $0 a month, plus a few cents for the
CDK staging bucket and the logs.

| Item | How it is billed | Idle cost |
|---|---|---|
| AgentCore Gateway | per API call to the gateway, e.g. $0.005 per 1,000 InvokeTool calls ([AgentCore pricing](https://aws.amazon.com/bedrock/agentcore/pricing/)) | $0 |
| AgentCore Policy | per authorization request, $0.000025 each ([AgentCore pricing](https://aws.amazon.com/bedrock/agentcore/pricing/)) | $0 |
| Lambda (4 functions, function URL) | per request and per GB-second | $0 |
| DynamoDB `cts-receipts` | on-demand per request, plus storage (0 bytes now) | $0 |
| CloudWatch Logs and Transaction Search spans | per GB ingested and stored; log groups have no retention set | cents |
| `CDKToolkit` S3 staging bucket | S3 Standard storage for a few small asset files | cents |
| IAM roles, CloudFormation stacks | no charge | $0 |

The rates above are the list rates on the AgentCore pricing page; I did not
check Sydney-specific rates. The three D5 runs made roughly 50 gateway calls and
under 100 Lambda invocations in total, which costs well under $1.

---

## 6. Open items (not done here)

- **Deploy state is not committed.** The live AgentCore declarations
  (`gateway/ctsgateway/agentcore/agentcore.json`, `aws-targets.json`, `.cli/`)
  exist only in the shared working tree, which is checked out on
  `feat/amplify-app`. Every other file changed in this run is committed on
  `feat/publish-gateway` and is byte-identical in the working tree. Committing
  the deploy state would make the "empty project" test fail, so that test and
  the commit need one decision together.
- **Runbooks lag the live fixes.** DEPLOY-PLAN D4.7 still describes one
  `add policy`; OWNER-IAM step 18 does not fill `policy-verify.cedar` (it was
  filled the same way by hand); the committed `iam/cts-agent-invoker-perms.json`
  template still lacks `GetGateway` (`-v2.json` is a filled copy); and D5.1's
  `* 1000` and D5.3's `case` glob had to be rewritten (`$(date +%s)000`, anchored
  `grep`) because they trip a Kiro Crew shell check.
- The `[UNVERIFIED]` span attribute `aws.agentcore.policy.temporal.evaluation_invoked`
  was not read (no trace setup). `c9-policies.json` and `c9-temporal-metrics.json`
  were saved without a PASS/STOP decision, as the plan says.
- The Amplify role is not wired to the gateway (`AMPLIFY-WIRING-TODO.md`). Its
  Gate 0 is the same check that printed PASS above.
