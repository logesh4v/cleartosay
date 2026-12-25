<p align="center"><a href="https://youtu.be/zWfnptTqxtk"><img src="submission/youtube/thumbnail.jpg" alt="ClearToSay: on 64 tricky drafts that each double or drop one word, Amazon Nova 2 Lite alone called 60 clear; with the code check, 0." width="100%"></a></p>
<p align="center"><b><a href="https://youtu.be/zWfnptTqxtk">&#9654; Watch the 2:46 demo on YouTube</a></b> &middot; <a href="https://preview-h2hs--cleartosay.amplify.app">Try the live app</a></p>

# ClearToSay

**Every fact in a post, checked against the sources your team approved, before anyone hits send.**

ClearToSay answers **CLEAR** with the source line behind each fact, or **HOLD** with the exact part that does not match (a number, date, weekday, name or condition). Only a CLEAR draft can be published, and only once, with the exact text that was checked.

> The model reads, the code decides. A wrong guess from the model can only cause a HOLD, never a false CLEAR.

Built by S Logesh for the **AWS Amplify Your Ideas Competition**. Category: **#commercial-potential**. Licence: Apache-2.0 (`LICENSE`).

## At a glance

| Question | Answer |
|---|---|
| Live app | <https://preview-h2hs--cleartosay.amplify.app>. **Try it now, no sign-in**: type a draft and get a real CLEAR or HOLD in about two seconds |
| What does Amazon Nova do? | Amazon Nova 2 Lite marks the parts of each clause (subject, verb, number, date, condition). It never gives the verdict |
| What decides? | A deterministic verifier (`verifier/`, no network, no model) compares every marked fact with the approved sources, slot by slot |
| Does it work? | On 64 attack drafts that double or drop one word: Nova alone called **60** clear, Amazon Ergo 1.0 alone **55**, Nova + the code check **0** (`compare/RESULT-64.md`, `compare/RESULT-64-ERGO.md`). The price: it held 17 of 48 correct posts |
| How was it tested? | 39 rounds of hostile attack testing; 5,894 verifier tests, 141 gateway, 15 app, 9 try-box; 24 end-to-end browser checks on the live URL (`app-gen3/proof/fr4-e2e.log`) |
| What does it cost? | About $0.003 per check at the measured Nova price; $0.19 for all 384 Nova calls from 1 to 16 December. The app stops calling Nova after 3,000 calls a month (`app-gen3/proof/COST-1.md`) |
| Demo video | **Watch on YouTube: https://youtu.be/zWfnptTqxtk** (2:46, narrated, recorded from the live app). Download: [release `demo-video-v2`](https://github.com/logesh4v/cleartosay/releases/tag/demo-video-v2) (mp4, captions, thumbnail). Upload title, settings and description: [`submission/youtube/YOUTUBE.md`](submission/youtube/YOUTUBE.md) |
| Article | [`submission/article/cleartosay-publish.md`](submission/article/cleartosay-publish.md), 2,500 words, for AWS Builder Center; every claim's source in [`submission/article/brief.md`](submission/article/brief.md) |

## For reviewers: where each requirement is

| Requirement | Where it is | How to check it |
|---|---|---|
| AWS Agent Toolkit with the Amplify skill, installed and used | [`app-gen3/proof/AGENT-TOOLKIT/`](app-gen3/proof/AGENT-TOOLKIT/README.md): the CLI's own listing, and the skill files read during the Gen 3 build | `aws agent-toolkit list-installed-skills` |
| App on AWS Amplify, free tier, live at a public URL | `app-gen3/` (Amplify Gen 3, Sydney): hosting, managed sign-in, managed Postgres with row level security | open the live URL; the page needs no sign-in |
| Public repo with the code and a README | this repo, Apache-2.0 | `git clone`, then "Run it locally" below |
| Demo video under 3 minutes | [YouTube](https://youtu.be/zWfnptTqxtk), [release `demo-video-v2`](https://github.com/logesh4v/cleartosay/releases/tag/demo-video-v2), upload text in `submission/youtube/YOUTUBE.md` and `submission/VIDEO-DESCRIPTION.md` | 2:46, mentions the competition, `#AWSAmplifyCompetition` first in the description |
| Article of 500+ words | `submission/article/cleartosay-publish.md` | overview, aha moment, tip, lessons, cost, category, links |
| One category tag | `#commercial-potential` | |
| Original work | first commit 9 Dec 2026, after the 7 Dec launch; `git log` | over 200 commits |
| Every number in this README | [`docs/`](docs/README.md), [`compare/`](compare/), [`app-gen3/proof/`](app-gen3/proof/) | raw outputs sit next to each report |

## Try it (judges)

1. Open <https://preview-h2hs--cleartosay.amplify.app>. **No sign-in needed for the first look:**
   under **Try it now** type any short factual draft, or tap an example, and press **Check draft**.
   That is a live check by Amazon Nova 2 Lite and the verifier against the demo team's five
   sources (20 checks per visitor per day; no receipt and no publish without sign-in). The
   page also shows seven saved results that work without JavaScript. To publish, press
   **Sign in** and use the judge login given in the submission form. Sign-up is closed
   (invite-only); the login is not in this repo.
2. The team "Cloud Club - Build Day 2027" is a made-up college cloud club meetup with five
   approved sources: the meetup is on 23 January 2027, registration closes on 16 January 2027,
   Hall B has 80 seats, entry is free for students, the talks cover Kiro and Bedrock.
3. Pick **Correct fact** ("Hall B has 80 seats.") and press **Check draft** -> CLEAR, with the
   source line beside the fact. Press **Publish once**: four steps light up as the server
   re-checks the exact text, mints a single-use receipt, passes the AgentCore Gateway's Cedar
   policy and delivers once to the shared test receiver. The button then stays off.
4. Under **Try to break it**, press **Publish again with the same receipt** (refused
   `already_used`, verify check) and **Change the text after the check** (a fresh receipt for
   "Hall B has 80 seats." sent with "Hall B has 800 seats.": refused `sha_mismatch`, publish
   check). Editing the draft after a check also turns Publish off until you check again.
5. The other example chips: **Wrong number** (HOLD, the 120 and 80 are marked), **Wrong date**,
   **Wrong condition** ("free for everyone" against "free for students"), **Unknown word**
   (SageMaker is in no source), **Three facts** (CLEAR, three source lines) and **One wrong of
   two** (HOLD on the number, with the date shown as matched).
6. The demo account owns the shared demo team, so it can add and remove sources. To experiment
   without changing the demo for the next judge, create a team with "Start with a copy of this
   team's sources and names" and change that one.

`app-gen3/scripts/e2e-browser.mjs` runs every step above in a browser against the live URL
(24 checks, including two for Try it now; last run in `app-gen3/proof/fr4-e2e.log`).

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
  cause a HOLD (`docs/verifier/VERIFIER-RULES.md`).
- **AgentCore Gateway with an enforced Cedar policy** (`gateway/`): the publish tool is permitted
  only after a CLEAR `get_verification` for the same receipt in the same policy session, and only
  for the `cts-agent-invoker` role. `cts-publish` then checks the text hash, marks the receipt used
  atomically and delivers to the receipt's own channel. Each refusal in the app names its layer.

## Roles and limits for judges

- **Roles** (migration `app-gen3/migrations/20261216090000_admin_only_source_edits.sql`): only a
  team's owner or admin can add or remove approved sources and names. Approvers and authors can
  read them and check drafts. Row level security enforces this; the page also hides the
  controls. Live proof: `app-gen3/proof/fr2-roles.log`.
- **Check quota and Nova cap** (migration `app-gen3/migrations/20261216091000_check_quota.sql`,
  `takeQuota` in `app-gen3/server/server.ts`): before every `/api/check` and `/api/receipt` the
  server spends one check from the caller's quota. Each account gets 100 checks per UTC day, and
  the whole app gets 3,000 Nova calls per calendar month (one call for the draft plus one per
  team source, counted by the database). Past either limit the server answers 429 and Nova is
  not called. At the measured average of about $0.0005 per call (`app-gen3/proof/COST-1.md`) the
  cap holds Nova near $1.50 a month. If the cap is reached during judging, the recorded proof logs
  in `app-gen3/proof/` show the same flow.

## Run it locally

Node 22.18 or later.

```
cd verifier && npm test             # deterministic core, no AWS
cd gateway && npm ci && npm test    # gateway handlers, Cedar declaration, publish client (141 tests)
cd app-gen3 && npm ci && npm test    # the public Try it now check, offline on recorded Nova markings (9 tests)
cd app-gen3 && npm run package       # builds the static page and /api server bundle
```

Deploying needs the owner's AWS account: `aws amplifygen3 deploy --prebuilt --env preview
--region ap-southeast-2` from `app-gen3/`, and the Lambda and IAM steps in
`gateway/DEPLOY-PLAN.md` and `gateway/IAM-HANDOFF.md`.

## Evidence

- Publish for a freshly created team from the public URL, one receiver line:
  `app-gen3/proof/fr1-publish-public.log`, `app-gen3/proof/fr1-publish-receiver.log`.
- Earlier live gateway and publish runs: `docs/gateway/GATEWAY-LIVE-1.md`, `docs/app/APP-PUBLISH-1.md`.
- Nova alone vs Nova + code on 20 labelled drafts: `compare/RESULT-1.md`.
- The same on the 112-case REDTEAM-38 set (64 attacks, 48 correct): `compare/RESULT-64.md` (run 2 after FIX-ROUND-3).
- Amazon Ergo 1.0 as the only judge on the same 112 cases: `compare/RESULT-64-ERGO.md`.
- Attack rounds on the verifier: `docs/redteam/REDTEAM-1.md` to `REDTEAM-39.md`.
- AWS Agent Toolkit Amplify skill, installed and used: `app-gen3/proof/AGENT-TOOLKIT/README.md`.
- Demo video (2:46), how it was built from the live app and its checks: `submission/VIDEO-REPORT-2.md`,
  build scripts in `submission/video/v2/`, upload text with credits in `submission/VIDEO-DESCRIPTION.md`.
- Measured Nova use and price: `app-gen3/proof/COST-1.md`.

## Honest limits

- The verifier handles short factual sentences (counts, dates, weekdays, statuses with a
  condition, topic lists, named roles). Long or complex sentences HOLD (`too_complex`). It holds
  some correct drafts: 2 of 10 in `compare/RESULT-1.md`.
- On the REDTEAM-38 set the code check had 0/64 false CLEAR against Nova alone's 60/64, but
  held 17 of 48 correct posts with live Nova markings (`compare/RESULT-64.md`, run 2 on 23 Dec 2026; run 1 held 20).
- In that 20-draft run Nova 2 Lite alone also made no false CLEAR. The value of the code check
  there is the named reason and the receipt, not a lower error count on easy drafts.
- The verifier suite is green (`npm test`: 5,894 tests, 0 fail) because 102 accepted results
  are marked as expected (`# TODO`) in `verifier/test/known.ts`, each with a one-line reason.
  Most are correct drafts the verifier holds (false HOLDs). The five ruled hedge repeats
  (RT23-E19..E23) are explicit CLEAR controls.
- All app teams share one gateway tenant and one shared synthetic test receiver, not a real
  social network or a per-team destination. `/api/publish` does not yet bind the caller to the
  receipt's team; the receipt itself is single-use and bound to the text hash.
- The approver role is read-only today; there is no separate approval step.
- There is no invite or join flow in the page; an admin adds accounts and memberships with the
  Amplify CLI.
- No AWS Budgets alarm; the Nova cap above is the cost control.
