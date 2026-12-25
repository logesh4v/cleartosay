# Brief: ClearToSay build story

Genre: builder
Archetype: build story
Publication: AWS Builder Center, AWS Amplify Your Ideas Competition, tag #commercial-potential
Voice: first person, plain, numbered problems, cost section (matches the author's earlier Builder Center posts)
Author: S Logesh
Repo: https://github.com/logesh4v/cleartosay (public, Apache-2.0)
Live: https://preview-h2hs--cleartosay.amplify.app

## Fact sheet (from code)

- Amplify Gen 3 app `cleartosay`, envs `production` and `preview`, Region ap-southeast-2: app-gen3/amplify.jsonc:2-10
- Sign-in: email and password, sign-up disabled (invite only): app-gen3/amplify.jsonc:17-21
- Deploy: `npm run package` then `aws amplifygen3 deploy --prebuilt`: app-gen3/amplify.jsonc:3-5
- Row level security on teams, memberships, sources: app-gen3/migrations/20261214143000_create_team_tables.sql:61-63
- Sources read with the signed-in user's JWT: app-gen3/server/server.ts:24, :92 (loadTeamAsUser)
- Model: `global.amazon.nova-2-lite-v1:0`: gateway/src/novaExtractor.ts:24 (NOVA_MODEL_ID)
- Temperature 0, maxTokens 2000: gateway/src/novaExtractor.ts:234
- Nova calls of one check run concurrently: gateway/src/novaExtractor.ts:206 (Promise.all); app-gen3/server/publicTry.ts:61
- Fail-closed extraction: gateway/src/novaExtractor.ts:36 (failClosed)
- Bedrock integration pinned to the one inference profile: docs/app/APP-DEPLOY-1.md:17
- Deterministic verifier, no network: verifier/src/verify.ts
- Receipt id: 256-bit crypto-random, not derived from text: verifier/src/receipt.ts:11, :45
- Receipt bound to SHA-256 of the text; `sha_mismatch` refusal: gateway/src/receiptStore.ts:42, :87
- Receipt id unique in DynamoDB: gateway/src/dynamoCommands.ts:22, :30
- Cedar publish policy (permit publish_post only after a CLEAR verification): gateway/gateway/policy.cedar:1, :8
- Signed-in quota: 100 checks per account per day, 3,000 Nova calls per month: app-gen3/migrations/20261216091000_check_quota.sql:11, :51, :54
- Public quota: 20 per visitor per day, 1,500 per month: app-gen3/migrations/20261225090000_public_try_quota.sql:11, :42, :45
- Public source markings cached 1 hour per instance: app-gen3/server/publicTry.ts:11, :49
- Tests: verifier 5,894 (5,792 pass, 102 todo, 0 fail; reasons in verifier/test/known.ts), gateway 141, app 15, app-gen3 9: README.md
- Live e2e 24/24 against deployment w05x2ynigk, 25 Dec 2026: app-gen3/proof/fr4-e2e.log
- Comparison, 20 plain drafts: compare/RESULT-1.md:17-20
- Comparison, 112 red-team cases (64 attacks, 48 correct): compare/RESULT-64.md:23, :61-65
- Comparison, Amazon Ergo 1.0 alone on the same 112 cases: 55 of 64 false CLEAR, 0 of 48 false HOLD, 25 Dec 2026, us-east-1, no temperature field: compare/RESULT-64-ERGO.md
- Red-team round 38, fixed markings, 0 false CLEAR in 64, 0 false HOLD in 48: docs/redteam/REDTEAM-38.md:7, :22
- Cost, 1-16 Dec 2026: 384 calls, 116,059 in, 59,275 out tokens, about $0.19: app-gen3/proof/COST-1.md
- Fixes in the hard-part section: docs/rounds/FIX-ROUND-1.md, docs/rounds/FIX-ROUND-3.md:25, docs/redteam/REDTEAM-39.md, docs/verifier/VERIFIER-REPORT-40.md, docs/app/APP-DEPLOY-1.md

## Interview

Answers come from the build sessions and the author's own statements during them, not a separate sit-down interview.

1. Before: a team posts a fact that disagrees with its own source (the "Hall B, 120 seats" vs the venue's "80" scenario, synthetic and labelled so in the post).
2. The number: on 64 attack drafts, Nova alone cleared 60, Nova plus the code check cleared 0 (compare/RESULT-64.md). The cost of that is also stated: 17 of 48 correct posts held with live markings.
3. As deployed: matches the fact sheet. No mismatch recorded. Single Region (ap-southeast-2) plus the global inference profile.
4. Hardest problems: dates labelled as numbers (prompt had one example); span end past the clause and `slice()` clamping; preposition missing from a context span; false CLEAR between free and priced entry; 6-7 s checks; adapter build crash. Each with what fixed it, in the post.
5. Live vs planned: live is the landing page, Try it now, sign-in, teams, sources, roles, checks, publish once, quotas. Planned (stated as "would do differently"): invites and a separate destination per team. Today all teams publish to one shared synthetic receiver.
6. Cost: measured Nova use, about $0.0005 per call. Amplify Basic plan per the author; 2.33 of 100 BCU-hours used on 25 Dec. Lambda, DynamoDB and Gateway costs not read from the bill, and the post says so.
7. Differently: test against the live model in week one; build roles, invites and per-team destinations before the publish gate.
8. Fifteen minutes: open the live URL, type "Hall B has 120 seats." in Try it now, then clone and run `npm test` in `verifier/`.

## AWS documentation checks

- AWS Amplify pricing, https://aws.amazon.com/amplify/pricing/, FAQ on BCUs and allowances, read 25 December 2026: Basic includes 100 BCU-hours for each backend; BCUs cover PostgreSQL, data API and authentication; backend sleeps after 5 minutes without traffic; on Basic, backend compute pauses at the allowance until next month.
- Amazon Bedrock, Nova 2 Lite model card, https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-nova-2-lite.html, sections Programmatic Access and Regional Availability, read 25 December 2026: global inference ID `global.amazon.nova-2-lite-v1:0`; ap-southeast-2 (Sydney) is a supported source Region for Global Cross-Region inference.
- Amazon Bedrock AgentCore, get started with the AgentCore CLI, https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/agentcore-cli-get-started.html, section 5 Guard the tools, read 25 December 2026: a Policy Engine in `enforce` mode denies every tool call unless a Cedar policy permits it ("denied by default").

## Well-Architected review

- Operational excellence: evidence. Live e2e script runs against the deployed URL (app-gen3/proof/fr4-e2e.log); deploys are prebuilt and promotable, with a recorded rollback target. Trade-off: no alarms or dashboards beyond Amplify's defaults; not in scope for a competition build.
- Security: evidence. Invite-only sign-in; RLS on team tables, read with the user's JWT; Bedrock integration pinned to one inference profile; Cedar publish policy in enforce mode, deny by default; receipt bound to the text hash and single use. Public check has no receipt and no publish path, and a visitor key that is a salted hash of the IP.
- Reliability: trade-off. Single Region; the checker fails closed, so a Nova error or bad marking gives HOLD, never CLEAR. Quotas stop runaway use. No multi-Region failover, stated as not in scope.
- Performance efficiency: evidence. Concurrent Nova calls took a check from 6-7 s to 1.4-3 s (docs/rounds/FIX-ROUND-3.md:25); public source markings cached for an hour.
- Cost optimization: evidence. Measured per-call cost from CloudWatch plus Price List (app-gen3/proof/COST-1.md); small model at temperature 0; hard caps on checks and Nova calls; Basic plan with a sleeping backend.
- Sustainability: trade-off. Smallest model that does the marking job, caching of source markings, backend sleeps when idle. Not measured beyond that.

## Diagram topology gate (Figure 1)

- Pattern: application/serverless.
- Actors: author (signed in), visitor (Try it now).
- AWS nodes: Amplify Gen 3 (hosting, server, sign-in, PostgreSQL with RLS), Amazon Bedrock (Nova 2 Lite, global profile), AWS Lambda (cts-check and three publish-path functions), Amazon DynamoDB (receipts), Amazon Bedrock AgentCore Gateway (Cedar policy). All appear in the fact sheet.
- External: shared synthetic test receiver (neutral glyph).
- Accounts: one. Regions: ap-southeast-2; Bedrock global profile routes outside it. No VPC drawn because none is configured.
- Sync paths only; no queues, no DLQs. State: PostgreSQL (teams, sources, quotas), DynamoDB (receipts).
- Trust crossings: browser to Amplify (JWT), server to Bedrock (pinned integration), server to Lambda and Gateway (IAM, SigV4).
- Failover, RTO, RPO: none designed; not in scope.
- Cost drivers: Nova tokens, BCU-hours.

<!-- claim-sources:start -->
## Claim sources (generated)

| Claim | Kind | Source |
|---|---|---|
| ClearToSay checks every fact in a draft post against the sources a team approved, before anyone posts it. It answers CLEAR with the sourc... | `code` | app-gen3/amplify.jsonc; gateway/src/novaExtractor.ts:24; gateway/gateway/policy.cedar |
| ClearToSay checks every fact in a draft post against the sources a team approved, before anyone posts it. It answers CLEAR with the sourc... | `code` | gateway/src/novaExtractor.ts |
| ClearToSay checks every fact in a draft post against the sources a team approved, before anyone posts it. It answers CLEAR with the sourc... | `code` | compare/RESULT-64.md |
| I split the job in two. Amazon Nova 2 Lite does one thing: it splits each sentence into clauses and marks the parts of each one: the subj... | `code` | gateway/src/novaExtractor.ts:234 |
| I split the job in two. Amazon Nova 2 Lite does one thing: it splits each sentence into clauses and marks the parts of each one: the subj... | `code` | verifier/src/verify.ts |
| Today the verifier suite has 5,894 tests with 0 failing; 102 known results are marked as expected, each with a one-line reason, and most ... | `code` | verifier/test/known.ts |
| Today the verifier suite has 5,894 tests with 0 failing; 102 known results are marked as expected, each with a one-line reason, and most ... | `code` | README.md |
| AWS Amplify Gen 3** hosts the page and a small Node.js server under `/api`, and gives me managed sign-in and managed PostgreSQL with row ... | `code` | app-gen3/amplify.jsonc (auth); app-gen3/migrations/20261214143000_create_team_tables.sql:61-63 (RLS) |
| AWS Amplify Gen 3** hosts the page and a small Node.js server under `/api`, and gives me managed sign-in and managed PostgreSQL with row ... | `code` | app-gen3/server/server.ts |
| Amazon Bedrock** runs Amazon Nova 2 Lite through the global inference profile, called from Sydney. The Amplify integration is pinned to t... | `code` | docs/app/APP-DEPLOY-1.md:17 |
| Amazon Bedrock** runs Amazon Nova 2 Lite through the global inference profile, called from Sydney. The Amplify integration is pinned to t... | `aws-doc` | https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-nova-2-lite.html, Regional Availability, read 25 December 2026 |
| AWS Lambda** runs `cts-check`, which re-checks the exact text before a receipt exists, and writes a single-use receipt to **Amazon Dynamo... | `code` | gateway/src/checkTool.ts; verifier/src/receipt.ts:45; gateway/src/receiptStore.ts:87 |
| Amazon Bedrock AgentCore Gateway** guards publishing. A Cedar policy in enforce mode permits the publish tool only after a CLEAR verifica... | `code` | gateway/gateway/policy.cedar |
| Amazon Bedrock AgentCore Gateway** guards publishing. A Cedar policy in enforce mode permits the publish tool only after a CLEAR verifica... | `aws-doc` | https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/agentcore-cli-get-started.html, 5. Guard the tools, read 25 December 2026 |
| The server spends one check from the caller's quota before any model call . | `code` | app-gen3/migrations/20261216091000_check_quota.sql |
| Typed slots, not word overlap.** Matching bags of words lets "Asha replaced Meena" match "Meena replaced Asha". Storing each sentence as ... | `code` | docs/verifier/VERIFIER-RULES.md |
| The receipt is bound to the text, not the session.** A receipt names a SHA-256 of the exact text, so editing "80" to "800" after the chec... | `code` | app-gen3/proof/fr4-e2e.log |
| The database enforces the team boundary.** I did not filter by team in application code. Reading as the user under RLS means a second use... | `code` | docs/app/APP-DEPLOY-1.md |
| A public check with its own budget.** The "Try it now" box checks a visitor's draft against a fixed copy of the demo team, with 20 checks... | `code` | app-gen3/migrations/20261225090000_public_try_quota.sql |
| The fix: the prompt now lists each frame the verifier knows (count, date, status, topic list, role) with one of the verifier's own CLEAR ... | `code` | docs/rounds/FIX-ROUND-1.md |
| The fix: the repair now rejects an end past the clause text instead of trusting the clamp. A test fails on the old file and passes on the... | `code` | docs/rounds/FIX-ROUND-3.md |
| The fix: a context span right after its preposition is widened to include it, on both sides . | `code` | docs/rounds/FIX-ROUND-3.md |
| What I saw: with two active sources, "Entry is free." and "Entry costs EUR 20.", the draft "Entry is free." cleared . | `code` | docs/redteam/REDTEAM-39.md |
| The fix: free and priced entry are now exclusive values of one fact family, and the contradiction holds . | `code` | docs/verifier/VERIFIER-REPORT-40.md |
| The fix: the calls for one check run concurrently; a check now takes 1.4 to 3 seconds . | `code` | docs/rounds/FIX-ROUND-3.md |
| The fix: esbuild bundles the server into one file, the adapter packages a minimal folder with `--no-trace`, and I deploy with `--prebuilt... | `code` | docs/app/APP-DEPLOY-1.md |
| Thousands of local tests passed while the live model was marking every date as a number. My tests fed the verifier hand-written markings,... | `code` | compare/RESULT-1.md |
| Thousands of local tests passed while the live model was marking every date as a number. My tests fed the verifier hand-written markings,... | `code` | compare/RESULT-64.md |
| Was that just Nova? I ran the same 112 cases and prompt through Amazon Ergo 1.0, a reasoning model on Amazon Bedrock, as the only judge : | `code` | compare/RESULT-64-ERGO.md |
| The end-to-end browser test runs against the live URL as a judge would. The last run, against deployment `w05x2ynigk` on 25 December 2026... | `code` | app-gen3/proof/fr4-e2e.log |
| The verifier went through 39 rounds of hostile attack testing; round 38, run on fixed test markings rather than live Nova, recorded 0 fal... | `code` | docs/redteam/REDTEAM-38.md |
| I read the real use from Amazon CloudWatch and the prices from the AWS Price List. From 1 to 16 December 2026 the whole project made 384 ... | `code` | app-gen3/proof/COST-1.md |
| I read the real use from Amazon CloudWatch and the prices from the AWS Price List. From 1 to 16 December 2026 the whole project made 384 ... | `author` | author statement |
| I read the real use from Amazon CloudWatch and the prices from the AWS Price List. From 1 to 16 December 2026 the whole project made 384 ... | `aws-doc` | https://aws.amazon.com/amplify/pricing/, read 25 December 2026 |
<!-- claim-sources:end -->
