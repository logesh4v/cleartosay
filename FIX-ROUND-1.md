# FIX-ROUND-1: fixes from JUDGE-OPUS-1

**Date:** 2026-12-16, 07:36 to about 08:40 IST. **Account:** 633898796092, ap-southeast-2.
**Branch:** `feat/app-publish`, from `d013187`. Commits: `44985f7`, `0fab888`, `a76ecbc` and the
commit that adds this file. Nothing pushed, `main` untouched, no PR.

## What changed, per finding

| Finding (JUDGE-OPUS-1) | Change | Status |
|---|---|---|
| Blocker 2: `CTS_APP_TEAM_ID` names a deleted team, every check HOLD `unknown_team` | `cts-check` now takes the app team id on its event (`appTeamId`) instead of the admin-set env value. `/api/receipt` takes `{ teamId, draft }`; the page sends its selected team. Postgres RLS under the user's own JWT still decides membership, so a user can only use a team they belong to. Files: `gateway/src/{events,postgresSourceStore,handlers,appPublishClient}.ts`, `app-gen3/server/server.ts`, `app-gen3/web/main.ts`, tests. Gateway tests 137/137. Commit `44985f7` | Done, live |
| Blocker 2: judges cannot use the app | Invite-only demo account `<judge email>` with the synthetic team "Cloud Club - Build Day 2027" (5 sources, 3 names). Password only in `submission/JUDGE-ACCESS.md`, gitignored by the new `.gitignore`. `<owner email>` made `admin` of that team by a seed SQL insert into `memberships` (its account and password not touched). Seeder: `app-gen3/scripts/demo-setup.mjs`. The no-sign-in `/demo` route was not built | Done (login route, not no-sign-in) |
| Found while seeding the demo team: every date, status and topic draft HOLDed live (`malformed number`, `unparsed value`) | The Nova prompt showed one F1/value example, so Nova labelled every clause F1 with a `value` span. The prompt now lists frames F1, F4, F6, F9, F10 with the verifier's own CLEAR fixtures as examples (`gateway/src/novaExtractor.ts`). Verifier unchanged. Local probe 9/9 correct; live through the public URL, dates, "free for students" and topic lists CLEAR, wrong ones HOLD. Commit `0fab888` | Done, live |
| Innovation: no measured "model alone vs gate" result | `compare/RESULT-1.md`: 20 labelled drafts, one run. False CLEAR 0/10 for both Nova alone and Nova + code; false HOLD 1/10 (Nova alone) vs 2/10 (Nova + code). Raw: `compare/results-1.jsonl` | Done; shows no false-CLEAR gap on this easy set |
| Craft: no README | `README.md`: what it is, architecture (Amplify Gen 3 + Nova 2 Lite + AgentCore Gateway with enforced Cedar policy), how to run, how judges try it, honest limits | Done |
| Major 1: article and video call the gate [PENDING] | Both rewritten around the live gate; no [PENDING] left in either. Video adds a Publish beat | Done |
| Major 2: stale "90 seats" and off-by-one lesson | Story now uses 80 (source) vs 120 (wrong draft). Lesson is now the Nova prompt fix found in this round | Done |
| Major 5: internal file names in the article, "Dogwood/Cedar" | Body has no file names and says "a Cedar policy"; every number is tied to a file in a source map in the draft's header comment | Done |
| Blocker 3: video does not say the competition name | Spoken at 0:14-0:26, on the title card, and `#AWSAmplifyCompetition` first in the description. 305 narration words (about 2:02), planned runtime 2:40 | Done |

## Live proof (IST)

Deploys: `cts-check` code updated 07:39:27 (team id) and 08:12:25 IST (Nova prompt), code SHA-256
`Mr1N5QUnRydabcIblInSti7NoUJusAMrt95wJ2Xttzc=`. App deployments `e3r3d9jduv` and `qmmf0v0y44`
(`aws amplifygen3 deploy --prebuilt --env preview --region ap-southeast-2`), both "Deployment
succeeded", site 200.

**Step 1, fresh throwaway team from the public URL**, 08:03:21-08:03:54 IST
(`app-gen3/proof/fr1-publish-public.log`). Two admin-created test users; A created team
`2324f1a7-...` in the app.

```
08:03:39 A /api/receipt CLEAR draft  verdict CLEAR receipt 6b659f1f...
08:03:43 A /api/publish same text    published true, delivered true
08:03:44 A /api/publish same receipt again  already_used (verify check)
08:03:47 A /api/receipt HOLD draft "Hall B has 120 seats."  HOLD slot number, no receipt
08:03:49 A /api/publish edited text  sha_mismatch (publish check)
08:03:49 B (not a member) with A's team  HOLD unknown_team
08:03:53 B creates its own team 4619787d-... -> CLEAR receipt 792f8c0d... (not published)
08:03:53 A with B's team id  HOLD unknown_team
08:03:54 made-up receipt  no_receipt; signed out  401
```

Receiver log (`/aws/lambda/cts-receiver` since the run began, `app-gen3/proof/fr1-publish-receiver.log`):
exactly one delivery, receipt `6b659f1f...` at 08:03:43 IST; 0 lines for `71b04377...` (edited
text) and `792f8c0d...` (unpublished). Both test users deleted afterwards (`backend user delete`),
which cascaded to their teams.

**Step 2, demo team**, 08:14:24 IST (`app-gen3/proof/fr1-demo-publish.log`): as the demo user,
"The meetup is on 23 January 2027." -> CLEAR -> published, delivered. Membership read as the demo
user: `owner` (demo user) and `admin` (`yilwLQdK...`, <owner email>).

**Step 4, comparison**, 08:15:58-08:19:07 IST, see `compare/RESULT-1.md`.

## Tests run

- `gateway`: `npm test` 137/137 pass.
- `verifier` (code unchanged since `d013187`): 5,894 tests. At `d013187` in a clean worktree
  107 fail, the known set. At HEAD three runs gave 109, 108 and 109 fail. The name diff of the
  first HEAD run against `d013187` shows one new name, the timing test "red-team-3 long input
  stays below one second"; a later run also failed "red-team-2 long input stays below one
  second". Both are time limits that flaked under this machine's memory pressure. The other
  HEAD runs were not diffed by name.

## Other things done

- My first deploy ran without `--region` and the CLI default region (us-east-1) created a new,
  empty Amplify app "cleartosay" there (07:39 IST, two deployments). I deleted that app with
  `aws amplifygen3 app delete --app cleartosay --region us-east-1 --yes`; `app list --region
  us-east-1` now shows no apps, and the real app in ap-southeast-2 is untouched.
- Installed Homebrew `libpq` (psql 19) to run `backend seed` and the deploy lint without Docker.
- `CTS_APP_TEAM_ID` is still in `cts-check`'s environment; the code no longer reads it.

## Still open

1. No public repo or remote (Blocker 1). Pushing is the owner's step.
2. No no-sign-in `/demo` route, rate limit or Bedrock budget alarm; judges use the login.
3. Agent Toolkit proof folder (`aws agent-toolkit add-skill`) and the Basic-plan screenshot
   (Majors 3 and 4) not done.
4. 107 known verifier failures are not yet marked as expected (Major 6); the README states them.
5. Publish button not recorded in a browser; every proof used the same API the button calls. The
   page cannot show `already_used` or `sha_mismatch` (it mints a fresh receipt per press), so the
   video shows those from the proof log.
6. All app teams share one gateway tenant and one test receiver channel; roles are stored, not
   enforced; no invite or join flow in the page.
7. The comparison shows no false-CLEAR advantage for the code check on these 20 drafts; the
   64-attack set was not run against Nova alone.
8. Unused PowerUserAccess role `Amplify-cleartosay-preview-role-0c0c2b42` still exists (owner IAM step).

No IAM change was needed this round.
