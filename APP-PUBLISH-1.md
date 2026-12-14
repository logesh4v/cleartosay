# APP-PUBLISH-1: app Publish through the live Gateway, Nova span fix, invite-only sign-up

**Date:** 2026-12-14, 23:29 to about 23:59 IST. **Account:** 633898796092.
**Region:** ap-southeast-2. **Branch:** `feat/app-publish` (off `feat/amplify-app`,
with `feat/publish-gateway` merged). Nothing is pushed and no PR is open.

**Status: all three items are live and checked from the public URL.** After
Logesh ran IAM-HANDOFF steps 22 and 23, the preview environment was switched
to the new least-privilege role and redeployed (deployment `0nc983kpxm`). A
CLEAR post reached the receiver exactly once. A HOLD post, a reused receipt,
edited text, a non-member and a made-up receipt were all refused, each by a
named layer.

## 1. What changed, and the commits

| Commit | What |
|---|---|
| `a040a0e` | merge `feat/publish-gateway` (`031a634`) into `feat/app-publish` |
| `f20fbd0` | commits the live AgentCore deploy state (`agentcore.json`, `aws-targets.json`, `.cli/deployed-state.json`, which holds only the stack ARN). The "empty project" test is replaced by one that checks the live declaration: IAM auth, ENFORCE, the two targets, two permit-only policies, and publish only after an earlier CLEAR |
| `d88b011` | **Nova span fix** in `gateway/src/novaExtractor.ts` (the span-mapping layer). The verifier is not changed |
| `4dc9c29` | **`PostgresSourceStore`** (`gateway/src/postgresSourceStore.ts`) on the Gen 3 Data API under the user's RLS. `cts-check` takes `{ draft, userToken }`. Adds `gateway/src/appPublishClient.ts` (cts-check, then get_verification + publish_post in one policy session as `cts-agent-invoker`). 136/136 gateway tests pass |
| `77f9ff5` | app: `/api/receipt` and `/api/publish` server routes, the Publish button, sign-in-only page, `disableSignUp`, the least-privilege environment role JSON (`app-gen3/iam/`), the new invoker trust (`gateway/iam/cts-agent-invoker-trust-amplify.json`), and IAM-HANDOFF steps 22-23 |
| `ac94c49` | `app-gen3/scripts/publish-check.mjs`, the pre-IAM proof logs, the first version of this report |
| (this file's commit) | the public-URL proof logs (`publish-public.log`, `publish-receiver.log`, `publish-public-runtime.log`) and this update |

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

**Before the IAM steps** (`app-gen3/proof/publish-public-before-iam-runtime.log`),
`/api/receipt` returned 500, and the runtime log named IAM as the refusing
layer: the CLI-made role `Amplify-cleartosay-preview-role-0c0c2b42` was "not
authorized to perform: lambda:InvokeFunction" on cts-check and "not authorized
to perform: sts:AssumeRole" on `cts-agent-invoker`.

**Item 1 from the public URL, after the IAM steps** (2026-12-14 18:21-18:22 UTC,
23:51-23:52 IST; `app-gen3/proof/publish-public.log`). The setup was two new
admin-created users. A created a team, declared "Hall B" and added the source
"Hall B has 80 seats.". `cts-check`'s `CTS_APP_TEAM_ID` was set to that team
(`ccb10602-cf5a-472f-a67d-e3300e437277`).

```
A /api/receipt CLEAR draft {"status":200,"verdict":"CLEAR","receipt":"8104507570399ede62dd289f84765bbb0dd1b3063d8eaf81388700f94c55a7a0"}
A /api/publish same text {"status":200,"published":true,"delivered":true,"deliveryId":"08665352-1d39-4d3e-be62-864aa9114686","receiptId":"8104507570399ede..."}
A /api/publish same receipt again {"status":200,"published":false,"reason":"already_used","layer":"verify check"}
A /api/receipt HOLD draft {"status":200,"verdict":"HOLD","reason":"slot number","layer":"cts-check verifier"}
A /api/receipt CLEAR draft (second) {"status":200,"verdict":"CLEAR","receipt":"11365b2f72852c0d9d0d141379374bc05e1246d09c2878a1ecc370e84afbfc1e"}
A /api/publish edited text {"status":200,"published":false,"reason":"sha_mismatch","layer":"publish check"}
B (not a member) /api/receipt {"status":200,"verdict":"HOLD","reason":"unknown_team","layer":"cts-check verifier"}
A /api/publish made-up receipt {"status":200,"published":false,"reason":"no_receipt","layer":"verify check"}
signed-out /api/receipt {"status":401,"error":"sign in first"}
```

The receiver log (`/aws/lambda/cts-receiver`, every line since the run began,
`app-gen3/proof/publish-receiver.log`) shows exactly one delivery:

```
{"event":"delivery","receiptId":"8104507570399ede62dd289f84765bbb0dd1b3063d8eaf81388700f94c55a7a0","channel":"pgvfjbq37bsnkaf6pndhmsbn3u0pqbvl.lambda-url.ap-southeast-2.on.aws/?team=team-a","chars":20,"at":"2026-12-14T18:22:03.458Z"}
```

The counts filtered by receipt id were 1 line for `81045075...` (published)
and 0 lines for `11365b2f...` (edited text). The app's runtime log
(`app-gen3/proof/publish-public-runtime.log`) shows the same outcomes on the
deployed compute, now running as `cts-amplify-preview`.

| Check | Result | Layer that refused it |
|---|---|---|
| CLEAR receipt, publish the same text | published, delivered, 1 receiver line | none (Cedar allowed it after the CLEAR verify; the publish check passed) |
| Same receipt again | `already_used` | verify check (`get_verification` HOLD), so publish was not sent |
| HOLD draft "Hall B has 120 seats." | HOLD `slot number`, no receipt | cts-check verifier |
| Receipt for "80 seats", publish "800 seats" | `sha_mismatch`, 0 receiver lines | publish check (text hash) |
| Non-member B | HOLD `unknown_team`, no receipt | Postgres RLS (no team row), reported by cts-check |
| Made-up receipt id | `no_receipt` | verify check |
| Signed out | 401 | app server |

No check in this run was refused by the Cedar policy. Cedar's refusal of a
principal other than the invoker is shown above (the admin probe). D5 run 3
(GATEWAY-LIVE-1, cases 1, 3 and 10) shows Cedar refusing a publish with no
CLEAR for the same receipt.

## 3. IAM and the role switch

Kiro Crew's `aws-destructive-iam-privilege-mutate` floor blocks the agent from
IAM writes, so Logesh ran IAM-HANDOFF steps 22 and 23 from Terminal. The
conductor confirmed the result read-only: `cts-amplify-preview` was created at
2026-12-14T18:18:19Z with `cts-amplify-preview-inline`, and
`cts-agent-invoker` now trusts only that role. The agent then ran:

```
aws amplifygen3 env edit --env preview --role-arn arn:aws:iam::633898796092:role/cts-amplify-preview --role-permissions-mode full --region ap-southeast-2
  -> role-arn: arn:aws:iam::633898796092:role/cts-amplify-preview, role-permissions-mode: FULL
aws amplifygen3 deploy --prebuilt --env preview
  -> DeploymentID 0nc983kpxm ... Deployment succeeded! (32s); site answers 200
```

The role (`app-gen3/iam/cts-amplify-preview-perms.json`) grants its own logs
and cache, the backend connect and database token, the pinned Nova 2 Lite
profile, `lambda:InvokeFunction` on `cts-check` only, and `sts:AssumeRole` on
`cts-agent-invoker` only. It has no `PutItem` and no `InvokeGateway`. In `full`
mode the server code gets exactly these permissions. The CLI-made
PowerUserAccess role `Amplify-cleartosay-preview-role-0c0c2b42` is now unused.
Deleting it is left for Logesh. D6a Gate 0 was re-run read-only at about
23:38 IST and printed `PASS no D5 receipt is reachable ...` before any Amplify
permission was attached.

## 4. Costs

- Amplify: one prebuilt deploy, a few dozen requests and two admin-created
  users. This stays inside the Basic plan allowance, with no overages turned on.
- Bedrock Nova 2 Lite: about 20 Converse calls of a few hundred tokens each
  (local probe, direct cts-check, public checks). That is well under $0.01.
- Lambda `cts-check`: about 15 invocations. DynamoDB holds 6 receipts: 1
  used, and 5 unused ones that expire after 1 h and are removed by TTL.
  Both cost fractions of a cent.
- AgentCore Gateway and Policy: about 8 tool calls, which costs about $0.
- Nothing new runs on an hourly charge. The new role costs nothing.

## 5. Test users and leftovers

All four test users were deleted with `aws amplifygen3 backend user delete
--env preview --email <e> --yes`:
- `cts-pub-a-1797271990@example.com` and `cts-pub-b-1797271990@example.com`
  from the pre-IAM run;
- `cts-pub-a-1797272481@example.com` and `cts-pub-b-1797272481@example.com`
  from the public run.

`backend user list` now prints "No sign-in users in environment 'preview' of
app 'cleartosay'." Deleting A cascaded to its team. `CTS_APP_TEAM_ID` on
`cts-check` therefore names a deleted team, and every check fails closed with
HOLD `unknown_team` until it is set to Logesh's real team id. The scratch
folders were deleted with `find -delete`. `scratch-deploystate-backup/` is kept.

## 6. Open gaps

1. `CTS_APP_TEAM_ID` must be set to Logesh's real team before real use (one
   `aws lambda update-function-configuration`; read the current variables
   first and merge them).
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
7. The unused CLI-made role `Amplify-cleartosay-preview-role-0c0c2b42`
   (PowerUserAccess) is still there; deleting it is an owner IAM step.
8. Not done: production deploy, email verification, rate limiting, push, PR.

Not checked: Sydney-specific AgentCore rates; `db lint` (no Docker); a browser
run of the new Publish button (the API path was used).
