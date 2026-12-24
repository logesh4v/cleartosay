# GATEWAY-FIX-7.md - fix round 7 for the ClearToSay publish/Gateway step

Branch `feat/publish-gateway`, fixing the three findings in `GATEWAY-REVIEW-7.md`
(0 blockers, 1 major, 2 minors) on top of `5dccb5f` (GATEWAY-FIX-6). Work is
confined to `gateway/`; `verifier/src` is untouched. No push, no deploy, no AWS
API call, and nothing written to `~/.aws`.

## Findings and fixes

| Finding | Fix | File:line | Test |
|---|---|---|---|
| **R7-M1 (major)** - OWNER-IAM step 1 ran `aws configure set region ap-southeast-2`, permanently overwriting the owner's default Region, never restored. | Removed the persistent write. Step 1 is now a note that nothing here touches the shared AWS config (`OWNER-IAM.md:21-33`). Every AWS CLI call keeps an explicit `--region ap-southeast-2`. Each AgentCore command that relied on ambient Region (14 occurrences: `create`, `add`, `build`, `deploy`, `status`, `remove` across D4, D5.0, D5.14, D6) is prefixed with a process-scoped `AWS_REGION=ap-southeast-2` on that one command line; `agentcore gateway invoke` already carried explicit `--region`. | `gateway/OWNER-IAM.md:21-33`; `gateway/DEPLOY-PLAN.md` (14 `AWS_REGION=...agentcore` prefixes: D4.0, D4.2, D4.3, D4.5, D4.7, D4.4/D4.6/D4.8/D5.0/D5.14 build+deploy, D6) | `runbook.test.ts` "R7-M1: no runbook writes the owner's shared AWS config, and every ambient-Region AgentCore command is process-scoped" - every block of all three runbooks rejects `aws configure set` and any write (`>`,`>>`,`cp`,`mv`,`tee`,`ditto`,`rsync`) into `~/.aws/config`/`~/.aws/credentials`, and every `agentcore build/deploy/add/create/status/remove` must carry the `AWS_REGION=` prefix. |
| **R7-m1 (minor)** - D6a left the three D5 Lambda CloudWatch log groups behind though it claimed every D5 artefact was gone. | D6a now deletes `/aws/lambda/cts-check-d5`, `/aws/lambda/cts-verify-d5` and `/aws/lambda/cts-publish-d5` after the functions, and Gate 0 reads each group back with `aws logs describe-log-streams` and requires `ResourceNotFoundException` (via `d5.mjs` `GONE`). Evidence is already exported into `d5-evidence/` before D6a, so nothing needed is lost. The Gate 0 command stays byte-identical between D6a and `AMPLIFY-WIRING-TODO.md`. | `gateway/DEPLOY-PLAN.md:664,668,672` (deletes), `:724` and `gateway/AMPLIFY-WIRING-TODO.md:20` (Gate 0 reads); `gateway/scripts/d5.mjs` `GONE` (three `gone-loggroup-*` entries) | `d5_script.test.ts` "gate0: PASS only when every D5 artefact is gone..." (GONE_FILES now carries the three log-group reads; the present/unreadable loop STOPs on each); `runbook.test.ts` R4-B1 gate asserts `describe-log-streams` read and the three `delete-log-group` deletions. |
| **R7-m2 (minor)** - both receipt-writer roles held unused `dynamodb:GetItem`, and the two D5 tool copies shared one role, so `cts-verify-d5` got `UpdateItem` + receiver-invoke it never uses. | Dropped `dynamodb:GetItem` from both receipt-writer roles (cts-check mints with a conditional `PutItem` and never reads). Split the shared `cts-tools-d5-role` into a read-only `cts-verify-d5-role` (logs + `GetItem`) and a `cts-publish-d5-role` (logs + `GetItem`+`UpdateItem` + receiver invoke), mirroring the production verify/publish roles. Removed the shared role's two IAM files; added two perms + two trust files; updated OWNER-IAM (13a-13e), D2 role wiring, D5 case-9 role read-back (count 9->10), D6a deletes and Gate 0. | `gateway/iam/cts-check-lambda-perms.json:13`, `cts-check-d5-lambda-perms.json:13` (GetItem removed); new `iam/cts-verify-d5-lambda-perms.json`, `cts-verify-d5-lambda-trust.json`, `cts-publish-d5-lambda-perms.json`, `cts-publish-d5-lambda-trust.json`; removed `iam/cts-tools-d5-lambda-{perms,trust}.json`; `OWNER-IAM.md:219,249,279`; `DEPLOY-PLAN.md:688,696` (role deletes) | `runbook.test.ts` "R7-m2: receipt-writer roles never read; the D5 verify copy is read-only and the publish copy keeps update + receiver"; existing "only the two receipt-writer roles hold dynamodb:PutItem" still passes. |

## Verification (run in `gateway/`, one at a time; Node v22.23.2)

- `npm test` -> **116 tests, 116 pass, 0 fail** (was 114: added the R7-M1 config/Region-guard test and the R7-m2 role-scope test).
- `npm run build` -> **success**: `dist/handlers.mjs`, `dist/receiver.mjs`, `dist/checkd5.mjs`, `dist/toolsd5.mjs` all built.
- `npm audit --omit=dev --audit-level=high` -> **exit 0, `found 0 vulnerabilities`**.
- `zsh -n` over every runbook code block in `OWNER-IAM.md`, `DEPLOY-PLAN.md` and `AMPLIFY-WIRING-TODO.md` -> **142 blocks, 0 syntax errors**.

## Commits (branch `feat/publish-gateway`, not pushed)

- `ca1946a` - the fix (OWNER-IAM, DEPLOY-PLAN, AMPLIFY-WIRING-TODO, d5.mjs, handlersToolsD5.ts, six IAM files touched + two removed, two test files).
- this report commit - GATEWAY-FIX-7.md.

## Scope and risk

Static-only: no live AWS run, so the live AgentCore deploy, the live Region
behaviour of `AWS_REGION=`-prefixed `agentcore` commands, log-group deletion,
the new role assumptions and Gate 0's `describe-log-streams` responses remain
**[UNVERIFIED]** until the owner runs OWNER-IAM/DEPLOY-PLAN. Not re-checked: that
the AgentCore CLI honours a process-scoped `AWS_REGION` for every subcommand
(it is the documented AWS SDK/CDK Region source, prefixed per command as the
review suggested). An independent review (GATEWAY-REVIEW-8) should run next.
Content from AWS documentation referenced in the review was rephrased for
compliance with licensing restrictions.
