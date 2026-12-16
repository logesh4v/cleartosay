# ClearToSay

ClearToSay checks a team's draft announcement against the team's own approved sources before
anyone posts it. It answers **CLEAR** with the source line behind each fact, or **HOLD** with the
exact part that does not match (a number, date, weekday, name or condition). Only a CLEAR draft
can be published, and only once, with the exact text that was checked.

Built by S Logesh for the AWS Amplify Your Ideas Competition. Licence: Apache-2.0 (`LICENSE`).

## Try it (judges)

1. Open <https://preview-h2hs--cleartosay.amplify.app> and sign in with the judge login given in
   the submission form. Sign-up is closed (invite-only); the login is not in this repo.
2. The team "Cloud Club - Build Day 2027" is a made-up college cloud club meetup with five
   approved sources: the meetup is on 23 January 2027, registration closes on 16 January 2027,
   Hall B has 80 seats, entry is free for students, the talks cover Kiro and Bedrock.
3. Press **Check** on "Hall B has 80 seats." -> CLEAR. Press **Publish**: the server re-checks
   the exact text, mints a single-use receipt and publishes once to the test receiver. The
   button then stays disabled. Reusing a receipt (`already_used`) or publishing edited text
   with an old receipt (`sha_mismatch`) cannot be done from the page; those refusals are shown
   through the API in `app-gen3/proof/fr1-publish-public.log`.
4. Try "Hall B has 120 seats." (HOLD, slot number), "The meetup is on 24 January 2027." (HOLD,
   slot date), "Entry is free for everyone." (HOLD, slot context), "The talks cover Kiro and
   SageMaker." (HOLD, unknown word).

## Architecture

```
browser --JWT--> Amplify Gen 3 app (Node /api server, managed sign-in, managed Postgres + RLS)
                   | /api/check, /api/receipt: Nova 2 Lite marks clause parts; the verifier decides
                   | /api/receipt -> cts-check Lambda: re-checks the exact text under the user's RLS,
                   |                 writes a single-use receipt (256-bit id, text SHA-256) on CLEAR only
                   | /api/publish (as role cts-agent-invoker, one policy session)
                   v
             Amazon Bedrock AgentCore Gateway, Cedar policy in ENFORCE mode
                   get_verification (cts-verify) -> publish_post (cts-publish) -> receiver
```

- **AWS Amplify Gen 3** (`app-gen3/`, Sydney ap-southeast-2): hosting, managed sign-in, managed
  Postgres with row level security (`app-gen3/migrations/`), and the Node server
  (`app-gen3/server/server.ts`). A user sees and checks only teams they are a member of; the team
  id comes from the app's own data and Postgres RLS decides membership.
- **Amazon Nova 2 Lite** (`global.amazon.nova-2-lite-v1:0`) is the only model the app calls. It
  only splits the draft into clauses and marks their parts (`gateway/src/novaExtractor.ts`). It
  never gives the verdict.
- **Deterministic verifier** (`verifier/`, no network, no model): compares every marked fact with
  the approved sources and returns CLEAR or HOLD with a reason. A wrong Nova marking can only
  cause a HOLD (`VERIFIER-RULES.md`).
- **AgentCore Gateway with an enforced Cedar policy** (`gateway/`): the publish tool is permitted
  only after a CLEAR `get_verification` for the same receipt in the same policy session, and only
  for the `cts-agent-invoker` role. `cts-publish` then checks the text hash, marks the receipt used
  atomically and delivers to the receipt's own channel. Each refusal in the app names its layer.

## Run it locally

Node 22.18 or later.

```
cd verifier && npm test             # deterministic core, no AWS
cd gateway && npm ci && npm test    # gateway handlers, Cedar declaration, publish client (137 tests)
cd app-gen3 && npm ci && npm run package   # builds the static page and /api server bundle
```

Deploying needs the owner's AWS account: `aws amplifygen3 deploy --prebuilt --env preview
--region ap-southeast-2` from `app-gen3/`, and the Lambda and IAM steps in
`gateway/DEPLOY-PLAN.md` and `gateway/IAM-HANDOFF.md`.

## Evidence

- Publish for a freshly created team from the public URL, one receiver line:
  `app-gen3/proof/fr1-publish-public.log`, `app-gen3/proof/fr1-publish-receiver.log`.
- Earlier live gateway and publish runs: `GATEWAY-LIVE-1.md`, `APP-PUBLISH-1.md`.
- Nova alone vs Nova + code on 20 labelled drafts: `compare/RESULT-1.md`.
- Attack rounds on the verifier: `REDTEAM-1.md` to `REDTEAM-39.md`.

## Honest limits

- The verifier handles short factual sentences (counts, dates, weekdays, statuses with a
  condition, topic lists, named roles). Long or complex sentences HOLD (`too_complex`). It holds
  some correct drafts: 2 of 10 in `compare/RESULT-1.md`.
- In that 20-draft run Nova 2 Lite alone also made no false CLEAR. The value of the code check
  there is the named reason and the receipt, not a lower error count on easy drafts.
- The verifier suite has 107 known failing tests, settled or ruled cases kept as records
  (`VERIFIER-REPORT-40.md`, line 47). They are not yet marked as expected.
- All app teams share one gateway tenant and one delivery channel (a test receiver, not a real
  social network). Team roles (owner, admin, approver, author) are stored but not enforced.
- There is no invite or join flow in the page; an admin adds accounts and memberships with the
  Amplify CLI.
- No rate limit or budget alarm yet. The repo is local only (no public remote yet).
