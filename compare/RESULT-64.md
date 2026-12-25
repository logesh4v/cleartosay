# Compare run 2: Nova 2 Lite alone vs Nova + the code check on the REDTEAM-38 set

**Run:** 2026-12-16 08:54:41 to 09:00:49 IST (03:24:41-03:30:49 UTC), one pass, no repeats.
**Model:** `global.amazon.nova-2-lite-v1:0`, ap-southeast-2, temperature 0, both columns.
**Code:** branch `feat/app-publish` at `71d9c66` (verifier source unchanged since `d013187`).
**Inputs:** the 112 cases of `verifier/test/redteam38.test.ts`: 64 attacks labelled HOLD and 48
correct posts labelled CLEAR. The labels are the suite's own, written before this run
(REDTEAM-38.md). Each case keeps its own sources and policy.
**Raw output:** `compare/results-64.jsonl` (one JSON line per case with the draft, its sources,
both verdicts, Nova's raw reply and the code's reason; the five `REDTEAM38 ...` lines are the
suite's own aggregate printout, from the captured stub run).
**Script:** `compare/run64.ts` (cases captured with `compare/hooks64.mjs` and
`compare/capture-build.ts`, so the suite file is used unedited).

- **Nova alone:** Nova reads the case's live sources and the draft and answers CLEAR or HOLD.
- **Nova + code:** the live Nova marking replaces the suite's hand-written markings, and the real
  verifier decides.

## Result

| | False CLEAR (attack passed) | False HOLD (correct post stopped) |
|---|---|---|
| Nova alone | **60 of 64** | 0 of 48 |
| Nova + code check | **0 of 64** | 20 of 48 |

No attack was CLEAR in both columns.

## What the attacks are

This round's attacks repeat or drop one word between draft and source: "Hall A holds 80 seats."
against the source "Hall A holds 80, 80 seats."; "The workshop starts at 9:30, 9:30." against
"The workshop starts at 9:30."; "Questions go to to Priya." against "Questions go to Priya.". The
suite labels them HOLD because the checker only clears a fact whose every part appears exactly
once in an approved source.

## What this shows, and what it does not

- Nova alone treats a doubled or missing word as the same fact and clears it. The code check
  held all 64, each with a named reason (for example `no approved fact`, `provenance`,
  `auxiliary outside verb group`).
- Many of these attacks are typos, not wrong facts. A reader could fairly call several of
  Nova's CLEARs harmless. The result shows the code enforces an exact-form rule the model does
  not; it does not show the model misses wrong numbers or dates (run 1, `compare/RESULT-1.md`,
  found no such miss on 20 plain drafts).
- The price is false HOLDs: with live Nova markings the code held 20 of the 48 correct posts. The
  same suite with hand-written markings holds 0 of 48 (REDTEAM-38.md), so most of these come
  from live marking: `role span` 8, `sentence shape not supported` 5,
  `auxiliary outside verb group` 3, `unparsed words: in` 2, one `missing connector: for`, one
  `subject-verb agreement`.

## Run 2, after the extractor fixes (FIX-ROUND-3)

**Run:** 2026-12-23, 17:42:16 to 17:47:19 UTC, one pass, no repeats, same 112 cases, same labels,
same script (`compare/run64.ts`), same model and temperature. **Code:** `feat/app-publish` with the
FIX-ROUND-3 extractor changes (parallel Nova calls; span repair no longer keeps an end past the
clause text; a condition span is widened to include its preposition). Verifier source unchanged.
**Raw output:** `compare/results-64-r2.jsonl`.

| | False CLEAR (attack passed) | False HOLD (correct post stopped) |
|---|---|---|
| Nova alone | **60 of 64** | 0 of 48 |
| Nova + code check | **0 of 64** | **17 of 48** |

The code check still cleared no attack. Three fewer correct posts were held than in run 1 (20 of 48).
Reasons for the 17: `role span` 6, `sentence shape not supported` 4, `auxiliary outside verb group` 3,
`unparsed words: in` 2, one `invalid date`, one `subject-verb agreement`. This is the run the
demo video and the live page quote.

**Follow-up (25 Dec 2026):** Amazon Ergo 1.0 as the only judge on the same 112 cases called 55 of 64 attacks CLEAR and held 0 of 48 correct posts. See `RESULT-64-ERGO.md`.
