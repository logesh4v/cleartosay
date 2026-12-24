# FIX-ROUND-3: the page rebuilt, two live Nova marking bugs fixed, checks 3x faster

**Date:** 2026-12-23, about 19:40 to 20:45 IST. **Account:** 633898796092, ap-southeast-2.
**Branch:** `feat/app-publish`. Nothing pushed, `main` untouched, no PR, no IAM change.

## Why

The owner reported the app as "not working, nothing looks good, nothing is there". A live probe
on 21 Dec found the backend and the verdicts working, but:

- a signed-out visitor (and the Gate 1 AI scorer) saw only an empty sign-in box;
- the signed-in page was a bare form with raw JSON slots, and a check took 6 to 7 s;
- the reuse and edited-text refusals could not be shown from the page;
- some HOLDs showed a reason code and an empty table ("HOLD provenance").

## What changed

| Area | Change |
|---|---|
| Landing page (`app-gen3/web/index.html`, `render.ts`, `ssr.ts`) | Product page that needs no sign-in: what it does, how it works, seven results recorded from this deployment (tabs), the publish-gate refusal table, test numbers, honest limits. `bundle.mjs` pre-renders the recorded results into the HTML at build time, so the page reads the same with JavaScript off (5,878 characters of text, both result cards) |
| Checker (`main.ts`, `render.ts`) | Example chips, a progress line with elapsed time, verdict cards in plain words (draft beside the closest source, the differing words marked, slot chips such as "date 23 January 2027"), "These parts matched" on a HOLD with some matching facts, a general next step when a HOLD has no detail, plain notices for 429 and session expiry |
| Publish (`publish.ts`) | Four-step stepper driven by the real `/api/receipt` and `/api/publish` answers. Editing the draft after a check turns Publish off. **Try to break it** sends the two attacks from the page: same receipt again (`already_used`, verify check) and a fresh receipt with "Hall B has 800 seats." (`sha_mismatch`, publish check) |
| Sources (`sources.ts`) | Owners and admins can remove sources and names (confirm first); other roles see read-only lists and why. "Create team" can copy the current team's sources and names |
| `app/src/screen.ts` | Additive `cleared` list on a HOLD screen (verdict unchanged); plain slot words in the next step ("condition", not "context"); a next step for `unknown word`. 2 new tests |
| `gateway/src/novaExtractor.ts` | (1) The Nova calls of one check run concurrently: a check went from 6-7 s to 1.4-3 s. (2) Span repair no longer keeps an end past the clause text because `slice()` clamps it: live Nova put the date of "The meetup is on 23 January 2027" at {17, 33} on 32 characters, and the correct three-fact draft held as `role span` in 1 of 10 runs offline (2 of 5 live). (3) A context span right after its preposition is widened to include it: live Nova sometimes marked only "students" in the source "Entry is free for students." while marking "for students" in the draft, so the correct draft held as `slot context` (6 of 8 runs). 4 new tests, each failing on the old file and passing on the new one |

## Deployments

- Amplify preview: `97xh1jmefg`, `tyfrqewmh8`, `h5llnyqd0v`, `1xj0cet3v7`, **`yy1xc1b1ad` (serving)**. The
  last one before this round was `2czech99k7`; `aws amplifygen3 deployment promote --id 2czech99k7
  --env preview` brings it back.
- Lambda `cts-check` (the receipt path) rebuilt from the same source: CodeSha256
  `Mr1N5QUn...` (16 Dec, equal to the local zip) -> `64NLHSFX...` (23 Dec 14:37 UTC); environment
  unchanged. The old zip is kept at `scratch-deploystate-backup/cts-check-2026-12-16/cts-check.zip`
  (not committed); `aws lambda update-function-code --function-name cts-check --zip-file
  fileb://scratch-deploystate-backup/cts-check-2026-12-16/cts-check.zip --region ap-southeast-2`
  restores it.
- `web/examples.json` was recorded by `scripts/capture-examples.mjs` from the serving code.

## Evidence

- Live browser run, 22 of 22 checks: `app-gen3/proof/fr3-e2e.log` (landing, wrong password,
  sign-in, all seven examples, edit-after-check, Publish once, both refusals, sign-out, phone
  layout, no page errors and no 5xx).
- Offline with live Nova (10 runs each, through the app's real check path): "The meetup is on 23
  January 2027. Hall B has 80 seats. Entry is free for students.", "Registration closes on 16
  January 2027.", "Entry is free for students." and "Hall B has 80 seats." CLEAR 10 of 10.
  Wrong number, date, condition and unknown-word drafts HOLD 5 of 5. Some runs give a less
  specific reason (`provenance`, `no approved fact`) for a wrong draft; the verdict is still HOLD.
- Suites: gateway 141 pass, 0 fail; app 15 pass, 0 fail; verifier 5,894 tests, 5,792 pass, 0
  fail, 102 todo (verifier source not changed). The verifier timing test "red-team-2 long input
  stays below one second" failed once at 1,012 ms while other work ran and passed on the rerun.

## Still open

1. Owner steps from FIX-ROUND-2: public repo push (B1), Basic-plan screenshot (M2).
2. The free plan pauses an unused backend after 7 idle days, and the judging runs 16 Jan to 12 Feb.
   Nothing keeps it awake yet; `aws amplifygen3 backend resume --app cleartosay --env preview`
   wakes it.
3. Done after this round: the demo video was remade on the new page (`submission/VIDEO-REPORT-2.md`).
   A 23 Dec re-run of the 112-case comparison after these fixes held 17 of 48 correct posts (was 20);
   the page, README and article quote it (`compare/RESULT-64.md`, run 2).
4. Judges share one owner account on the demo team, so a judge can change its sources for the
   next judge (removal now lets them undo it; a copied team avoids it).
