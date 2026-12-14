# APP-DEPLOY-1: ClearToSay live on AWS Amplify Gen 3 (Sydney)

Checked live on 2026-12-14 at about 20:15-20:30 IST. The owner moved the target
from Gen 2 to Gen 3 during this item (steering `steer-bd4f4be9`). The reasons
and sources are in `app/GEN3-NOTES.md`.

## Where it is

| | |
|---|---|
| Public URL | <https://preview-h2hs--cleartosay.amplify.app> (environment `preview`) |
| Amplify generation | **Gen 3** (`aws amplifygen3`, `amplify.jsonc`) |
| App | name `cleartosay`, ARN `arn:aws:amplifygen3:ap-southeast-2:633898796092:app/cleartosay`. Gen 3 apps are addressed by name, and `app get` shows no separate id |
| Region | ap-southeast-2 (Sydney) |
| Serving deployment | `wr8hucatw9` (earlier: `m0gzies35s` first deploy, `uj30kkkt30`) |
| Backend | managed Postgres + sign-in + Data API, branch `source-upload`, status READY, max 1 BCU, backups 1 day |
| Model | Amazon Nova 2 Lite only: Bedrock integration `cts_nova` pinned to `arn:aws:bedrock:ap-southeast-2:633898796092:inference-profile/global.amazon.nova-2-lite-v1:0` |
| Code commit | `17ae7c10fabdf72cf210fdb61f21a8ae0ed2a10e` on `feat/amplify-app` (local only, not pushed) |
| Code | `app-gen3/` (new). It reuses `app/src` unchanged, and `verifier/` and `gateway/` were not edited |
| `production` | created by `create` and never deployed |

## What runs where

- **Static page** (`app-gen3/web/`): sign-up and sign-in, team picker and
  "Create team", the admin screen (approved sources, "this is a correction",
  declared names with proper/ordinary and singular/plural), and the author
  screen (draft, Demo CLEAR / Demo HOLD, Check, Publish).
- **Server function** (`app-gen3/server/server.ts`, Node 24 on Amplify
  compute, behind `/api`):
  - `/api/config` returns the backend URL and the publishable key.
  - `/api/check` reads the team **as the signed-in user**. The user's JWT goes
    to the Data API, so RLS applies. It then calls live Nova and runs the real
    verifier.
  - `/api/publish` always returns `not_wired`.
- **Managed database**: `app-gen3/migrations/20261214143000_create_team_tables.sql`
  creates teams, memberships, sources and entities, with RLS through a
  membership helper. `anon` gets no grant.
- **Managed auth**: email and password, the default settings, with
  `appName: ClearToSay`.

## What was tested, and the output

Typecheck (gap 1 in APP-BUILD-2): `npx tsc --noEmit -p amplify/tsconfig.json`
in `app/` gave exit 0 and needed no fixes. `app/` `npm test` gave 13 pass and
0 fail.

`curl -s -o /dev/null -w "%{http_code}" https://preview-h2hs--cleartosay.amplify.app/`
returned **200** after each deploy.

**API live check** (`app-gen3/scripts/live-check.mjs`, full log in
`app-gen3/proof/live-check-api.log`). It made the same calls the page makes.

| Step | Output |
|---|---|
| GET `/`, `/app.js`, `/api/config` | 200, 200 (227390 bytes), 200 (model `global.amazon.nova-2-lite-v1:0`, region ap-southeast-2) |
| Sign up and sign in, user A and user B | both `signedUp: true, signedIn: true` |
| A creates a team, declares "Hall B" (proper, singular), adds source "Hall B has 80 seats." | ok. A lists 1 source |
| A checks "Hall B has 80 seats." | **CLEAR**, fact paired to source line "Hall B has 80 seats.", 2179 ms |
| A checks "Hall B has 90 seats." | **HOLD** `slot number`, differing `["number"]`, source line "Hall B has 80 seats.", 1769 ms |
| A checks "Hall B has 120 seats." | **HOLD** `role span`, 2002 ms. See the Nova note under Gaps |
| A presses Publish | `state: not_wired`, `published: false`, "Publish is not connected yet. Nothing was posted and no receipt was minted. ..." |
| B reads A's team and sources | 0 teams, 0 sources |
| B writes a source into A's team | refused, `WRITE_CONFLICT` (RLS) |
| B checks a draft against A's team id | HOLD `unknown team` |
| Signed-out client reads sources | refused, `42501` |
| `/api/check` with no sign-in | 401 `sign in first` |

The runtime log (`aws amplifygen3 logs get --env preview`) shows the three
checks running on the deployed compute at 20:15 IST:
`{"at":"check","verdict":"CLEAR","sources":1,"ms":2179}` and two `HOLD` lines.

**Browser check** (headless Chromium driving the real page, run again on
deployment `wr8hucatw9`, log in `app-gen3/proof/live-check-browser.log`,
screenshots `app-gen3/proof/ui-clear.png` and `ui-hold.png`):

1. The sign-up form showed, and account creation worked.
2. Creating a team, declaring Hall B and adding the source worked.
3. Demo CLEAR gave CLEAR, with the matched source line and the typed slots
   `{"subject":"Hall B","relation":"CAPACITY","value":"80/1 seat"}`.
4. Publish showed the "not connected yet" note.
5. Demo HOLD ("Hall B has 90 seats.") gave HOLD `slot number`, with the fix
   hint "Correct the number in the draft to match the source ...".
6. After a reload the user was still signed in. Sign out showed the form, and
   signing back in brought the team back.
7. The page logged no errors (`page errors []`).

**Test users deleted**: all five test users (A and B from the API check, and
one per browser run) were removed with `aws amplifygen3 backend user delete
--env preview --email <email> --yes`. `aws amplifygen3 backend user list --env
preview` now prints "No sign-in users in environment 'preview' of app
'cleartosay'."

## What it can cost

- **Amplify** (hosting, compute, Postgres, sign-in): this account is assumed
  to be on the free Basic plan with no overages. Per the
  [pricing page](https://aws.amazon.com/amplify/pricing/), Basic **pauses** at
  its allowance instead of billing. This item turned on no overages, custom
  Web ACL or extra capacity. No command shows the account's plan, so this is
  an assumption: check the plan in the console. `app get` showed `BCU-hours
  this month: 0.00` after the tests. A free-plan backend also pauses after 7
  idle days. `aws amplifygen3 backend resume --app cleartosay --env preview`
  restarts it.
- **Amazon Bedrock (Nova 2 Lite)** is billed outside the Amplify plan, per
  token, at the on-demand rate. Each Check sends the draft and each source
  text as separate Converse calls of a few hundred tokens each. This item made
  roughly 40 such calls in all (local and live).
- **Exposure:** the preview URL is public, sign-up is open and email
  verification is off (the default). So anyone can create an account and run
  Checks, which spend Nova tokens on this account. The Basic-plan pause limits
  Amplify usage but does not limit Bedrock. To close this, gate the
  environment (`aws amplifygen3 access-control ...`), set
  `requireEmailVerification`, or add a rate limit to `/api/check`. All three
  wait for the owner.
- CloudWatch log groups `/aws/amplifygen3/cleartosay/...` keep the runtime
  logs, which hold only verdicts and timings.

## How to tear it down (each step needs the owner's yes; none was run)

```
aws amplifygen3 integration disconnect --name cts_nova -e preview --region ap-southeast-2
aws amplifygen3 app delete --app cleartosay --yes --region ap-southeast-2
aws amplifygen3 integration delete --name cts_nova --yes --region ap-southeast-2
```

`app delete` removes both environments, all deployments, the IAM roles the
CLI created for them, and the backend with its database and backups. No final
snapshot is kept. The log groups stay. List them with `aws logs
describe-log-groups --log-group-name-prefix /aws/amplifygen3/cleartosay
--region ap-southeast-2` and delete each with `aws logs delete-log-group`.

## Gaps

1. **Publish is not wired.** It always returns `not_wired`.
   `gateway/AMPLIFY-WIRING-TODO.md` is untouched, and no IAM change was made.
   No `aws iam` command was run. The environment roles were created by
   Amplify itself.
2. **Live Nova span off-by-one.** For "Hall B has 120 seats." Nova returned
   `value` span end 19 instead of 20. The verifier correctly rejects that as
   `role span` (fail-closed HOLD), but it is the wrong reason. Same-length
   drafts ("90 seats") give the real `slot number` HOLD, so the page's Demo
   HOLD button uses "Hall B has 90 seats.". One local run gave `role span` for
   "90 seats" too, so Nova's offsets are not fully stable. Fixing this belongs
   in `gateway/src/novaExtractor.ts` (the prompt or offset repair), which this
   item may not edit.
3. **`aws amplifygen3 db lint` not run.** It needs Docker or a local psql 16+,
   and this machine has neither. RLS was tested live instead (rows above).
   That the teams and rows were removed along with the deleted users (`on
   delete cascade`) was not checked by SQL, for the same reason.
4. **Team features are minimal.** A user can create a team and becomes its
   owner. There is no invite or join flow, and the admin, approver and author
   roles are stored but not enforced separately. Sources are approved when
   they are added, with no approver step.
5. **Adapter tracing crash.** The Node adapter's dependency tracer failed on
   the bundle (`Cannot mix BigInt and other types`). The build stages a
   minimal folder and packages it with `--no-trace`, and the deploy uses
   `--prebuilt` because the bundle inlines `../verifier` and `../gateway`. A
   cloud build from git would need the same staging.
6. **Not done:** production deploy, access control, custom domain, email
   verification, rate limiting, push to GitHub, PR.
7. **Gen 2 leftovers:** `app/amplify/*` and the Gen 2 devDependencies in
   `app/` remain. They typecheck clean but are not deployed (see
   `app/DEPLOY-HANDOFF.md`).
8. The browser check script lived in a scratch folder and was deleted with it.
   Its output is kept in `app-gen3/proof/`. `scripts/live-check.mjs` is
   committed.
