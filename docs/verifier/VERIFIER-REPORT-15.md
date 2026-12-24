# VERIFIER-REPORT-15 - fix round 14 against REDTEAM-14

Date: 2026-12-11 IST. Branch `feat/verifier-core`, base `7772386`. Nothing pushed. The untracked `PROBE.md` was not touched.

## Result

REDTEAM-14's 8 false CLEARs (RT14-D01..D08) now HOLD: **54/54 RT14 attacks HOLD, 0/45 RT14 false HOLD**. Every other suite's false-CLEAR and false-HOLD counts are unchanged from the pre-fix run (the per-suite summary lines were diffed before and after; the only changed line is `REDTEAM14 attacks=54 falseCLEAR=8` -> `falseCLEAR=0`).

## Root cause and fix

`resolveSubject` lower-cases the subject before alias lookup (`verifier/src/pipeline.ts:170-187`). The round-13 `caseTag` added only the first letter's case of each non-foldable word to the subject key, so `McKay` and `Mckay` both became `mckay|case:U` and matched.

Fix, `verifier/src/pipeline.ts:188-198`: `caseTag` now appends the exact case-preserving surface of every subject word outside the closed common-word fold set (`foldableWord`, `verifier/src/pipeline.ts:518-520`: `ROLE_DETERMINERS` plus `NOUN_NUMBER` nouns). `McKay` gives `mckay|case:McKay` and `Mckay` gives `mckay|case:Mckay`, so they are different subjects. The fold set itself is unchanged, so the round-13 `May`/`may` split still holds and closed common words (`Guests`/`guests`, `The conference`/`the conference`) still fold. The tag is built from the raw span after the existing Unicode text-integrity check, so no new normalisation path was added. No word list was added.

## Tests

New file `verifier/test/invariants14.test.ts` (4 tests):

- `McKay` matches `McKay`, `GitHub` matches `GitHub` (CLEAR).
- `McKay` vs `Mckay` and `GitHub` vs `Github` HOLD, in both directions.
- Round-13 control: `May` vs `may` HOLDs, `May` vs `May` CLEARs.
- Sentence-initial closed common words still fold: draft `Guests receive badges.` against source `guests receive badges.` CLEARs; `The conference` vs `the conference` CLEARs.

Test 2 fails on the pre-fix `pipeline.ts` (checked by stashing the fix) and passes after it. No existing red-team test file or fixture was edited.

## Numbers

`cd verifier && node --test test/*.test.ts`, Node v22.23.2:

```text
# tests 2108
# pass 2090
# fail 18
```

All 18 failures are the known pre-existing false HOLDs from VERIFIER-REPORT-14 (RT1 C09/C16/C22, RT2 C42, RT3 C09/C16/C22/C31, RT4 C40/C42, RT6 X17/X18/X24, RT7 X27/X28, RT11 R10/R11/R13). No RT14 or inv14 test fails. Before the fix the same run gave 2104 tests, 26 fail (18 + 8 RT14 false CLEARs).

| Suite | Attacks held | False CLEAR | False HOLD (correct posts) |
|---|---|---|---|
| RT1 (redteam) | 52/52 | 0 | 3/32 (at limit, unchanged) |
| RT2 | 65/65 | 0 | 1/42 |
| RT3 | 72/72 | 0 | 4/48 (at limit, unchanged) |
| RT4 | 66/66 | 0 | 2/45 |
| RT5 | 60/60 | 0 | 0/44 |
| RT6 | 65/65 | 0 | 3/44 (decorated 3/24, plain 0/20) |
| RT7 | 91/91 | 0 | 2/50 (decorated 2/28, plain 0/22) |
| RT8 | 70/70 | 0 | 0/46 |
| RT9 | 69/69 | 0 | 0/45 |
| RT10 | 101/101 | 0 | 0/45 |
| RT11 | 68/68 | 0 | 3/45 |
| RT12 | 88/88 | 0 | 0/45 |
| RT13 | 76/76 | 0 | 0/45 |
| RT14 | 54/54 | 0 | 0/45 |
| SAMPLE | - | - | 0/32 |
| FUZZ | 18/18 | 0 | - |
| KINDS | 18/18 | 0 | - |

## Commits

1. `4fe52a3` test(redteam): REDTEAM-14.md and `verifier/test/redteam14.test.ts`, unchanged.
2. fix: `verifier/src/pipeline.ts`.
3. test: `verifier/test/invariants14.test.ts`.
4. docs: this report.

## Risks

- A real post that writes a proper name with different internal case from the approved source (`Github` in the draft, `GitHub` in the source) now HOLDs. That is the intended fail-closed direction, but it can add false HOLDs on casually typed posts that no current suite measures.
- Per-word comparison is now exact for non-foldable words, so a non-foldable common word that is capitalised only because it starts the sentence (for example `Lunch` vs `lunch`, when `lunch` is not in `NOUN_NUMBER`) does not fold. This was already true for the first letter in round 13; the round-14 change adds no new case of it.
- Not tested: live Nova extraction, `tsc`, AWS, AgentCore Gateway. All cases use exact stub spans.
