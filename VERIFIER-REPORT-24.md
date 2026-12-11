# VERIFIER-REPORT-24 - fix round 23 (closes REDTEAM-23 under the hedge ruling)

Date: 2026-12-11 IST. Branch `feat/verifier-core`, started from `d994518`. Node v22.23.2. Nothing pushed. `PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` were not touched. No existing test or fixture was edited.

## Result

Bar met. RT23 is 0/50 false HOLD, and 55/60 attacks HOLD. The 5 that CLEAR are RT23-E19..E23, which the conductor ruled are not false CLEARs (see "Conductor ruling"). False CLEAR is 0 in every other suite. Every pre-existing suite is at its baseline count. The full run has 79 failing tests: the 74 known plus the 5 ruled RT23 hedge posts.

## Conductor ruling (round 23, hedge equality)

The first version of this round included a hedge fix (`0e554e8`) that made `may`/`might`/`could` HOLD everywhere. That broke five existing hedge-equality correct posts: MD3, RT9-P22, RT10-P20, RT11-P14 and RT12-P15. The conductor ruled:

- The spec (`DECISION-GENERIC.md`, modality slot row, and fixture MD3) defines modality as a slot compared by equality. `may be free` never equals `is free`. A draft that repeats the source's exact hedge is a faithful claim and CLEARs.
- RT23-E19..E23 (`Entry may cost EUR 20-30.`, `Entry might cost GBP 20-30.`, `Entry could cost INR 500-800.`, `Hall A may hold 80 seats.`, `The workshop might start at 9 AM UTC.`, each backed by the identical hedged source) are therefore NOT false CLEARs. They stay in `redteam23.test.ts` unedited as 5 known ruled failures.
- `0e554e8` was reverted with `git revert` (`7fd8234`), with no history rewrite. The invariants23 hedge tests were inverted to assert the ruled behaviour.

## Commits

| Commit | What |
|---|---|
| `b35c8ae` | `REDTEAM-23.md` and `verifier/test/redteam23.test.ts`, committed unchanged |
| `e45f75f` | fixes 1, 2 and 4 (`src/pipeline.ts`, `src/verify.ts`) |
| `70f001a` | `verifier/test/invariants23.test.ts`, 17 tests |
| `0e554e8` | hedge HOLD fix, later reverted |
| `bb0e05a`, `20f4cca` | first version of this report |
| `7fd8234` | `git revert` of `0e554e8`, per the ruling |
| (this commit) | inverted inv23 hedge tests and this report |

## Fixes, each as an invariant

1. **Vocative explicit-subject commands** (`pipeline.ts:813-835`, gate at `pipeline.ts:1565`). When the only text between the subject span and the relation-verb span is one vocative mark (`,` `:` `;` `-` en/em dash) and the verb is base form, the clause is a command and HOLDs with reason `vocative command`. A source clause with this shape is unreduced, so it backs nothing. Base form is read from the relation table, not a word list: `be`/`have`, or a verb whose `+s`/`+es` form is also a listed synonym (`hold` -> `holds`, `finish` -> `finishes`). This covers STATUS (`Entry, be free.`) and every other relation (`Hall A, hold 80 seats.`). Finite verbs (`Hall A holds`), gaps that contain words (a condition, an apposition) and subjectless fragments are untouched. Closes RT23-E08, E09, E27.
2. **Marked corrections over overlapping values** (`verify.ts:209-237`). New `correctedValue()`: a newer MARKED fact with the same subject, relation, context and event retires the older one when the typed value differs: exact number, range high bound, comparator, or unit. Durations compare on their base unit, so `90 minutes` -> `1.5 hours` does not retire. It is OR-ed into `retireSuperseded` only. `slotsConflict` (the unmarked interval-compatibility rule) is unchanged, so two unmarked overlapping ranges still do not retire each other. Closes RT23-E11..E18.
3. **Epistemic hedges.** No code change, per the ruling. The existing modality slot stays an equality match.
4. **`At 9 AM UTC.`** (`pipeline.ts:1579-1586`). Before generic relation lookup: an implied-subject F4/F12 clause with a date span, no object, and `at`/`on` as its relation span is `ON_DATE`. `at` with a place object (F5) still resolves to `LOCATED_AT`. Closes RT23-R03.

Source-scan guard: no new place consumes or skips text. The new gates only read spans and return HOLD, and `consumedCues` has no new pushes, so the invariants10/22 guard lists did not need to change. Both guard suites pass.

## Tests added (`verifier/test/invariants23.test.ts`, 17 tests, all pass)

- Fix 1: STATUS and non-STATUS vocatives (comma and colon) HOLD as drafts and back nothing as sources. Controls `Entry is free.`, `Hall A holds 80 seats.` and `Free entry!` CLEAR in both directions.
- Fix 2: a marked overlapping correction retires the old range (4 pairs, including range<->point). The newer value CLEARs. A marked restatement of the same value, or of an equal duration, does not retire. Unmarked overlapping ranges still CLEAR.
- Ruled hedge behaviour: a hedged draft CLEARs against the identical hedge (may/might/could, plus STATUS `Entry might be free.`). `may` vs `might` HOLDs. Hedge vs plain HOLDs with the hedge in the draft and with the hedge in the source. `The workshop is on 13 May 2027.` CLEARs.
- Fix 4: `At 9 AM UTC.` CLEARs and types `ON_DATE`. A different time HOLDs in both directions. Bare date controls (`On Saturday 13 March 2027.`, `13 March 2027.`) CLEAR. `At Hall B.` CLEARs as `LOCATED_AT`, and `In Hall B.` CLEARs. A time never backs a place and a place never backs a time.

## Counts: `node --test test/*.test.ts` (Node 22)

| State | tests | pass | fail |
|---|---|---|---|
| Baseline `b35c8ae` (RT23 suite added, no fix) | 3398 | 3307 | 91 |
| HEAD (fixes 1, 2, 4 + invariants23) | 3415 | 3336 | 79 |

Failing tests per suite. Each file was run alone with `node --test <file>`, and the totals match the combined run. Suites not listed have 0 failing at both baseline and HEAD.

| Suite | tests | baseline fail | HEAD fail |
|---|---|---|---|
| invariants23 | 17 | - | 0 |
| redteam (RT1) | 85 | 5 | 5 (bar 5/32 met, incl. ruled RT1-C04/C10) |
| redteam2 | 109 | 1 | 1 |
| redteam3 | 122 | 5 | 5 |
| redteam4 | 113 | 2 | 2 |
| redteam6 | 110 | 3 | 3 |
| redteam7 | 142 | 2 | 2 |
| redteam10 | 147 | 9 | 9 |
| redteam11 | 114 | 13 | 13 |
| redteam12 | 134 | 8 | 8 |
| redteam13 | 122 | 9 | 9 |
| redteam14 | 100 | 9 | 9 |
| redteam15 | 107 | 3 | 3 |
| redteam16 | 111 | 3 | 3 |
| redteam18 | 103 | 2 | 2 |
| redteam23 | 111 | 17 | 5 (ruled E19-E23) |

These suites are at 0 failing: clear (54), named (76), declared-policy (69), redteam9 (115), redteam5/8/17/19/20/21/22, and every other invariants suite. That includes the 5 hedge-equality posts MD3, RT9-P22, RT10-P20, RT11-P14 and RT12-P15, which all CLEAR again. RT23 aggregate: attacks 60, 5 CLEAR (ruled); correct posts 50, 0 false HOLD.

## Risks

- Base form for fix 1 comes from the relation table (`+s`/`+es` pairs). A relation verb with no listed third-person form would not count as base form. Today it would HOLD anyway, as an unknown relation.
- Fix 1 needs pure punctuation in the gap. `Hall A, please hold 80 seats.` relies on the existing leftover check (`please`) to HOLD.
- Fix 2 retires on any typed-value change for a marked source. A marked newer source that states a narrower but compatible bound now retires the older bound. That is intended: a correction restates the value.
- Under the ruling, an approved hedged source lets the identical hedged draft publish. The product relies on the hedge wording itself to tell readers the claim is uncertain.
- Commits carry git's auto-configured committer identity on this Mac. git config was not changed.
- Live Nova extraction, `tsc`, and AWS/AgentCore were not run. All cases use the stub extractor.
