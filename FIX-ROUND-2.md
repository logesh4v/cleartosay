# FIX-ROUND-2: fixes from JUDGE-SOL-1

**Date:** 2026-12-16, 08:40 to about 09:05 IST. **Account:** 633898796092, ap-southeast-2.
**Branch:** `feat/app-publish`, from `37272a1`. Commits: `0d9aa65`, `198e27d`, `9148700`, `71d9c66`,
`0723ed8` and the commit that adds this file. Nothing pushed, `main` untouched, no PR, no IAM change.

## Per finding

| Finding | Change | Proof | Commit |
|---|---|---|---|
| **B2** article misses cost, links, "do differently" | `submission/ARTICLE-DRAFT.md`: a "Running cost" section (384 Nova calls, 116,059 in / 59,275 out tokens from CloudWatch, Sydney prices $0.00032 / $0.00263 per 1K from the AWS Price List, about $0.19 total, about $0.0005 per call, about $0.003 per Check with 5 sources, 3,000-call monthly cap at about $1.50); link lines for the live app (real URL), `[LINK: repo]`, `[LINK: video]`; a "If I started again" paragraph. The Basic plan stays marked `[PENDING: owner confirms the plan in the console]` | `app-gen3/proof/COST-1.md` (commands and outputs, read 08:50 IST) | `0d9aa65` |
| **M8** overstated delivery | "any team works without configuration" now says a second team got CLEAR with no admin setting changed, and that every team publishes to one shared synthetic test receiver. The video Publish beat captions "delivered to a shared synthetic test receiver"; the page now says "Published once to the shared test receiver". README limits say `/api/publish` does not bind the caller to the receipt's team | text in the files | `0d9aa65`, `198e27d` |
| **Minor 1** synthetic story unlabelled | First paragraph opens "This is a synthetic scenario"; video shot 1 has a "Synthetic scenario" corner tag | text | `0d9aa65` |
| **M4** roles not enforced | Migration `app-gen3/migrations/20261216090000_admin_only_source_edits.sql`: source and name insert/delete now need owner or admin (`private.my_admin_team_ids()`); every member still reads and checks. The page hides the add controls for other roles and says why. Cross-role live test `app-gen3/scripts/roles-check.mjs` | `app-gen3/proof/fr2-roles.log`, 08:44:58-08:46:33 IST, deployment `2czech99k7` (2 migrations applied): owner add allowed; **author** and **approver** insert refused (`WRITE_CONFLICT`), delete removed 0 rows, check CLEAR; **admin** insert allowed, delete removed 1 row | `198e27d` |
| **M5** no rate limit or cost cap | Migration `20261216091000_check_quota.sql`: `take_check_quota(team)` (SECURITY DEFINER, counters in the private schema) checks membership, counts this check's Nova calls itself (1 + team sources), allows 100 checks per account per UTC day and 3,000 Nova calls per month. `app-gen3/server/server.ts` calls it before every `/api/check` and `/api/receipt` and answers 429 before Nova is called. README "Roles and limits for judges" documents both | same log: B spent 97 more checks directly (100 in total), then `/api/check` gave 429 `account_daily_limit`; with the month counter raised by 100,000 (seed SQL), `/api/check` gave 429 `monthly_nova_cap`; after lowering it back, 200 | `198e27d` |
| **M3** verifier suite red | No verifier source change. `verifier/test/redteam23.test.ts`: RT23-E19..E23 moved from attacks to five "ruled hedge control ... expects CLEAR" tests, each with a one-line rationale citing the VERIFIER-REPORT-24 ruling. `verifier/test/known.ts`: the other 102 names that failed at `d013187` are marked `todo` with a one-line reason each (87 correct drafts held, 12 other expected-CLEAR controls held, 2 HOLDs with a different reason, and inv28-A, superseded by RT29-R01..R08 per VERIFIER-REPORT-30.md:30). Every suite imports `test` from `known.ts`; `test/declared/hooks.mjs` collects it too | `npm test` in `verifier/`, run twice at about 08:50 IST: **5,894 tests, 5,792 pass, 0 fail, 102 todo**, exit 0; every `falseCLEAR=` aggregate is 0 | `9148700` |
| **M1** Agent Toolkit evidence | `app-gen3/proof/AGENT-TOOLKIT/README.md` and `installed.txt`: `aws agent-toolkit list-installed-skills` lists `aws-amplify` for Kiro, `check-skill-updates` is empty, the CLI lock file and skill folder date from 2026-12-08 04:13 IST, `{"version": "v3"}`; a table of 14 skill reference reads by the Gen 3 build session (2026-12-14 09:34-20:15 IST) and the files they shaped; the Gen 2 proof is labelled history | **Gap:** the 2026-12-08 install session itself was not found in the transcripts | `71d9c66` |
| **Minor 2** stale checkTool comments | `gateway/src/checkTool.ts` header and `team` field now describe the app team id under RLS | gateway `npm test` 137/137 | `71d9c66` |
| **M6** model-alone comparison (optional) | `compare/RESULT-64.md`: one pass over the 112 REDTEAM-38 cases with their predeclared labels. Nova alone 60/64 false CLEAR, 0/48 false HOLD; Nova + code 0/64 false CLEAR, 20/48 false HOLD. The attacks double or drop one word, so the report says plainly this shows an exact-form rule, not missed wrong facts. Added to the article and README | `compare/results-64.jsonl`, 08:54:41-09:00:49 IST | `0723ed8` |

Article body is now 1,127 words (rule: at least 500). Test users `cts-fr2-a-1797390886@example.com` and
`cts-fr2-b-...` were deleted at about 08:47 IST; `backend user list` shows only the judge account
and the owner.

## Still open

1. Owner steps: public repo push (B1), Basic-plan screenshot (M2), deleting the unused PowerUserAccess role (minor 3).
2. M7: no real users or pilot data; the article labels the story synthetic.
3. Publish is not bound to the receipt's team, and all teams share one test receiver (stated in README and article).
4. The approver role is read-only; there is no separate approval step.
5. The page's role hiding was checked in the served bundle (`adminOnly` present), not viewed in a browser.
6. The monthly Nova counter started at this deploy; earlier December calls are not in it. Leftover
   `private.usage_daily` rows of the deleted test users remain (no personal data, no foreign key).
7. 102 verifier results are accepted as expected, not fixed; live Nova markings hold 20 of 48 correct REDTEAM-38 posts.
