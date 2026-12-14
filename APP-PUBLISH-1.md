# APP-PUBLISH-1: app Publish through the live Gateway, Nova span fix, invite-only sign-up

**Date:** 2026-12-14, 23:29 to about 23:50 IST. **Account:** 633898796092.
**Region:** ap-southeast-2. **Branch:** `feat/app-publish` (off `feat/amplify-app`,
with `feat/publish-gateway` merged). Nothing is pushed and no PR is open.

**Status: partly live, blocked on two owner-run IAM steps.** Items 2 and 3 are
live and checked. For item 1, the code is deployed and production `cts-check`
was proven live against the app's Postgres. The public-URL publish checks
cannot pass until Logesh runs IAM-HANDOFF steps 22 and 23, because Kiro Crew
blocks the agent from `aws iam create-role`, `put-role-policy` and
`update-assume-role-policy`.

## 1. What changed, and the commits

| Commit | What |
|---|---|
| `a040a0e` | merge `feat/publish-gateway` (`031a634`) into `feat/app-publish` |
| `f20fbd0` | commits the live AgentCore deploy state (`agentcore.json`, `aws-targets.json`, `.cli/deployed-state.json`, which holds only the stack ARN). The "empty project" test is replaced by one that checks the live declaration: IAM auth, ENFORCE, the two targets, two permit-only policies, and publish only after an earlier CLEAR |
| `d88b011` | **Nova span fix** in `gateway/src/novaExtractor.ts` (the span-mapping layer). The verifier is not changed |
| `4dc9c29` | **`PostgresSourceStore`** (`gateway/src/postgresSourceStore.ts`) on the Gen 3 Data API under the user's RLS. `cts-check` takes `{ draft, userToken }`. Adds `gateway/src/appPublishClient.ts` (cts-check, then get_verification + publish_post in one policy session as `cts-agent-invoker`). 136/136 gateway tests pass |
| `77f9ff5` | app: `/api/receipt` and `/api/publish` server routes, the Publish button, sign-in-only page, `disableSignUp`, the least-privilege environment role JSON (`app-gen3/iam/`), the new invoker trust (`gateway/iam/cts-agent-invoker-trust-amplify.json`), and IAM-HANDOFF steps 22-23 |
| (this file's commit) | `app-gen3/scripts/publish-check.mjs`, the proof logs, this report |

Before the merge, the stray gateway files were handled as follows. The tracked
files in the working tree matched `031a634` byte for byte and were restored.
The untracked copies (also identical) were moved aside, merged in, and compared
again: all were the same. The three deploy-state files were backed up to
`scratch-deploystate-backup/` and compared after the stash pop. All three were
the same, and they were committed.

### How a publish runs now

1. The browser sends `POST /api/receipt { draft }` with the user's JWT.
2. The Gen 3 server function invokes **production `cts-check`** with
   `{ draft, userToken }`. `cts-check` reads the gateway-bound team
   (`CTS_APP_TEAM_ID`, set on the function by the admin and never sent by the
   caller) from Postgres **as that user**, so RLS decides membership. It runs
   live Nova and the real verifier, and writes a receipt to `cts-receipts` only on CLEAR.
3. `POST /api/publish { receiptId, draft }`: the server assumes
   `cts-agent-invoker` and calls the Gateway's `ctsVerify___get_verification`
   and then `ctsPublish___publish_post` with one
   `x-amzn-bedrock-agentcore-policy-session-id`.
4. Cedar permits publish only after a CLEAR verify for the same receipt.
   `cts-publish` then checks the SHA-256 of the text, marks the receipt used
   atomically, and delivers to the receipt's own channel (the receiver URL
   `?team=team-a`).

The browser holds no AWS keys. Every verdict is read from cts-check or the
Gateway, and each refusal names its layer (`layer` in the reply).

`cts-check` environment, set live with `aws lambda update-function-configuration`
(merged with the three existing keys): `CTS_APP_TEAM_ID`, `CTS_DATA_API_URL`,
`CTS_DATA_API_KEY` (the publishable client key), `CTS_CHANNEL`,
`CTS_RECEIPT_TTL=3600`. New code SHA-256 `dTxqFnVlQE7KpmBXuaLNNWsCz9HiGjcNG/HhrdlwyIE=`.
`cts-verify` and `cts-publish` are unchanged.

## 2. Live checks and their real output

The app was deployed as deployment `fse8lpa4l9` (`aws amplifygen3 deploy --prebuilt
--env preview`): "Deployment succeeded! (21s)", and the site answered 200.

**Item 3, sign-up closed** (`app-gen3/proof/publish-public-before-iam.log`):

```
sign-up attempt (public backend) {"status":400,"body":{"message":"Email and password sign up is not enabled","code":"EMAIL_PASSWORD_SIGN_UP_DISABLED"}}
```

The page now shows only Sign in, with the note "ClearToSay is invite-only".
Accounts are created by an admin with `aws amplifygen3 backend user create
--env preview --email <e> --email-verified` (the password is piped in). The
two test users for this run were made that way.

**Item 2, Nova number span** (the same log, through the public URL):

```
A /api/check "Hall B has 80 seats."  {"status":200,"verdict":"CLEAR"}
A /api/check "Hall B has 120 seats." {"status":200,"verdict":"HOLD","headline":"slot number","reasons":["slot number"],"differing":[["number"]]}
```

Before the fix, APP-DEPLOY-1 recorded `HOLD role span` for the same draft. The
live Nova reply for "Hall B has 120 seats." is `value {start 11, end 19,
surface "120 seats"}`, one character short. For "1200" it gives end 17, two
long. Both replies are recorded in `gateway/test/nova_extractor.test.ts`.

The repair applies only when the match is unambiguous: either the surface
starts at the given `start`, or it occurs exactly once in the clause. In any
other case the span is left as it was, so the core still rejects it. The
surface itself is never rewritten. The three new tests fail on the old code
(3 fail, 6 pass) and pass on the new code (9/9). The page's Demo HOLD button
now uses "Hall B has 120 seats." again.

**Item 1, production cts-check against the Gen 3 Postgres** (invoked from this
machine with the test users' real JWTs, `app-gen3/proof/publish-direct.log`):

```
direct cts-check A "Hall B has 80 seats."  {"verdict":"CLEAR","receipt":"e392f4d7..."}
direct cts-check A "Hall B has 120 seats." {"verdict":"HOLD","reason":"slot number"}
direct cts-check B "Hall B has 80 seats."  {"verdict":"HOLD","reason":"unknown_team"}
```

A is the team owner. B is a signed-in user who is not a member, so RLS shows B
no team row and `cts-check` mints nothing. GATEWAY-LIVE-1 D5.6 recorded the
old result, `PostgresSourceStore not implemented`.

**Gateway request shape** (signed as `logesh-admin`, not the invoker):

```
200 application/json {"jsonrpc":"2.0","id":1,"error":{"code":-32002,"message":"Tool Execution Denied: Tool call not allowed due to policy enforcement [No policy applies to the request (denied by default).]"}}
```

The SigV4-signed MCP call is accepted. Cedar refuses every principal other than
`cts-agent-invoker`, the account admin included.

**Item 1 from the public URL: NOT YET PASSED.** `/api/receipt` returns 500.
The runtime log (`app-gen3/proof/publish-public-before-iam-runtime.log`)
names the refusing layer as IAM:

```
cts-check invoke: HTTP 403 {"Message":"User: arn:aws:sts::633898796092:assumed-role/Amplify-cleartosay-preview-role-0c0c2b42/... is not authorized to perform: lambda:InvokeFunction on resour...
User: arn:aws:sts::633898796092:assumed-role/Amplify-cleartosay-preview-role-0c0c2b42/... is not authorized to perform: sts:AssumeRole on resource: arn:aws:iam::633898796092:role/cts-agent-invoker
```

These are the checks still to run, once steps 22-23 and the role switch are done:

| Check | Expected result | Layer that should decide it |
|---|---|---|
| CLEAR receipt, publish the same text | `published: true, delivered: true`; exactly one `"event":"delivery"` line in `/aws/lambda/cts-receiver` | Cedar allows; publish check passes |
| Same receipt again | refused `already_used` (verify HOLD) | verify check |
| HOLD draft "Hall B has 120 seats." | `verdict: HOLD, reason: slot number`, no receipt | cts-check verifier |
| Receipt for "80 seats", publish "800 seats" | refused `sha_mismatch` | publish check |
| Non-member B | HOLD `unknown_team` | Postgres RLS via cts-check |
| Made-up receipt id | HOLD `no_receipt` | verify check |
| Signed out | 401 | app server |

`node scripts/publish-check.mjs public <dir>` runs all of them through the
public URL.

## 3. What blocks it, and the exact next steps

Kiro Crew's `aws-destructive-iam-privilege-mutate` floor blocks the agent from
these IAM writes. The policy files are written and both lines extract cleanly:

    awk '/^### Step 22 /{f=1;next} f&&/^```/{if(c++)exit;next} f&&c' /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/IAM-HANDOFF.md | zsh

and the same with `23`. Both pass `zsh -n` (and steps 20 and 21 extract with
the same pattern).

- **Step 22** creates `cts-amplify-preview`. It is trusted only by
  `amplifygen3.amazonaws.com` for `app/cleartosay/environment/preview`. Its
  permissions (`app-gen3/iam/cts-amplify-preview-perms.json`) are: its own
  build and runtime logs, cache, backend connect and database token, the
  pinned Nova 2 Lite profile, `lambda:InvokeFunction` on `cts-check` only, and
  `sts:AssumeRole` on `cts-agent-invoker` only. It has no `PutItem` and no
  `InvokeGateway`.
- **Step 23** sets the `cts-agent-invoker` trust to that role only. Today it
  trusts `AROAZHF2QAQ6C7YOTYQ2U`, the id of the deleted `cts-d5-tester`.

Then the agent runs (not IAM):

```
aws amplifygen3 env edit --env preview --role-arn arn:aws:iam::633898796092:role/cts-amplify-preview --role-permissions-mode full --region ap-southeast-2
```

Next it redeploys, recreates two test users, runs `publish-check.mjs setup`,
points `CTS_APP_TEAM_ID` at the new team, runs `publish-check.mjs public`,
reads the receiver log, and deletes the users. `full` mode exposes only the
role written above, and the PowerUserAccess role made by the CLI is then
unused. D6a Gate 0 was re-run read-only at about 23:38 IST and printed `PASS no
D5 receipt is reachable ...`, as AMPLIFY-WIRING-TODO requires before any
Amplify permission is attached.

## 4. Costs

- Amplify: one prebuilt deploy, a few dozen requests and two admin-created
  users. This stays inside the Basic plan allowance, with no overages turned on.
- Bedrock Nova 2 Lite: about 20 Converse calls of a few hundred tokens each
  (local probe, direct cts-check, public checks). That is well under $0.01.
- Lambda `cts-check`: about 10 invocations, and DynamoDB: 3 unused receipts
  (each expires after 1 h and TTL removes it). Both are fractions of a cent.
- AgentCore Gateway: 1 call (the probe), which is about $0.
- Nothing new runs on an hourly charge. The new role costs nothing.

## 5. Test users and leftovers

Both test users (`cts-pub-a-1797271990@example.com`,
`cts-pub-b-1797271990@example.com`) were deleted with `aws amplifygen3 backend
user delete --env preview --email <e> --yes`. `backend user list` now prints
"No sign-in users in environment 'preview' of app 'cleartosay'." Deleting A
cascaded to its team, so `CTS_APP_TEAM_ID` on `cts-check` now names a team
that no longer exists, and every check fails closed with HOLD `unknown_team`.
The scratch folder `scratch-app-publish/` was deleted with `find -delete`.
`scratch-deploystate-backup/` is kept, as the conductor asked.

## 6. Open gaps

1. The public-URL publish checks (section 2 table) wait on IAM steps 22-23.
2. One Postgres team per gateway tenant (`CTS_APP_TEAM_ID`, admin-set). For
   real use, Logesh's own team id goes there. Multi-team needs the gateway's
   CTS_TEAM upgrade.
3. The channel is an admin setting (`CTS_CHANNEL`), not a Postgres column.
   The publish host allow-list still guards it.
4. The browser holds the receipt id between `/api/receipt` and `/api/publish`.
   It is a single-use 256-bit capability bound to the text hash. It is not a
   verdict and not a key.
5. `cts-check` receives the user's 15-minute Data API JWT as an authentication
   credential. It is not logged.
6. `app.js` still contains the string `signUp` inside the bundled SDK. The page
   offers no sign-up, and the backend refuses one with 400.
7. Not done: production deploy, email verification, rate limiting, push, PR.

Not checked: Sydney-specific AgentCore rates; `db lint` (no Docker); a browser
run of the new Publish button (the API path was used).
