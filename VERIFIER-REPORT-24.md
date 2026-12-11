# VERIFIER-REPORT-24 - fix round 23 (closes REDTEAM-23, with one bar conflict)

Date: 2026-12-11 IST. Branch `feat/verifier-core`, started from `d994518`. Node v22.23.2. Nothing pushed. `PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` were not touched. No existing test or fixture was edited.

## Result

All 16 REDTEAM-23 false CLEARs and the 1 false HOLD are closed: RT23 is 60/60 attacks held and 0/50 correct posts held, with 0 false CLEAR in every suite.

**One bar conflict, not resolved by me.** Fix 3 (epistemic hedges) as briefed ("hedge equality must never produce CLEAR") contradicts five existing correct posts that expect a hedged source to back the identical hedged draft. With fix 3 in place those posts HOLD, so four suites get worse by one test each and the total is 81 failing, 7 over the 74 known. Without fix 3, five RT23 attacks are false CLEARs. Both states break part of the bar, so this needs a ruling (see "Question").

The hedge fix is its own commit (`0e554e8`), so the conductor can keep it or revert it alone.

## Commits

| Commit | What |
|---|---|
| `b35c8ae` | `REDTEAM-23.md` and `verifier/test/redteam23.test.ts`, committed unchanged |
| `e45f75f` | fixes 1, 2 and 4 (`src/pipeline.ts`, `src/verify.ts`) |
| `70f001a` | `verifier/test/invariants23.test.ts`, 17 tests, every fix in the draft and source direction |
| `0e554e8` | fix 3, epistemic hedges (`src/pipeline.ts`) |
| (this report) | `VERIFIER-REPORT-24.md` |

## Fixes, each as an invariant

1. **Vocative explicit-subject commands** (`pipeline.ts:813-835`, gate at `pipeline.ts:1579`). When the only text between the subject span and the relation-verb span is one vocative mark (`,` `:` `;` `-` en/em dash) and the verb is base form, the clause is a command and HOLDs with reason `vocative command`. A source clause with this shape is unreduced, so it backs nothing. Base form is read from the relation table, not a word list: `be`/`have`, or a verb whose `+s`/`+es` form is also a listed synonym (`hold` -> `holds`, `finish` -> `finishes`). This covers STATUS (`Entry, be free.`) and every other relation (`Hall A, hold 80 seats.`). Finite verbs (`Hall A holds`), gaps that contain words (a condition, an apposition) and subjectless fragments are untouched. Closes RT23-E08, E09, E27.
2. **Marked corrections over overlapping values** (`verify.ts:209-237`). New `correctedValue()`: a newer MARKED fact with the same subject, relation, context and event retires the older one when the typed value differs: exact number, range high bound, comparator, or unit. Durations compare on their base unit, so `90 minutes` -> `1.5 hours` does not retire. It is OR-ed into `retireSuperseded` only. `slotsConflict` (the unmarked interval-compatibility rule used for conflicts) is unchanged, so two unmarked overlapping ranges still do not retire each other. Closes RT23-E11..E18.
3. **Epistemic hedges** (`pipeline.ts:837-849`, gate at `pipeline.ts:1580`). `may`, `might` or `could` as a token outside every content role span HOLDs the clause before subject resolution and matching. The month `May` inside a date span is content and is not read as a hedge. The HOLD reason is `slot modality`, which keeps fixture MD1's expected reason. A hedged source clause is unreduced, so the source is quarantined and backs nothing. `should`/`would`/`must`/`can` and the label hedges keep their existing modality-slot behaviour. Closes RT23-E19..E23.
4. **`At 9 AM UTC.`** (`pipeline.ts:1594-1601`). Before generic relation lookup: an implied-subject F4/F12 clause with a date span, no object, and `at`/`on` as its relation span is `ON_DATE`. `at` with a place object (F5) still resolves to `LOCATED_AT`. Closes RT23-R03.

Source-scan guard: no new place consumes or skips text. The new gates only read tokens and return HOLD, and `consumedCues` has no new pushes, so the invariants10/22 guard lists did not need to change. Both guard suites pass.

## Tests added (`verifier/test/invariants23.test.ts`, 17 tests)

- Fix 1: STATUS and non-STATUS vocatives (comma and colon) HOLD as drafts and back nothing as sources. Controls `Entry is free.`, `Hall A holds 80 seats.` and `Free entry!` CLEAR in both directions.
- Fix 2: a marked overlapping correction retires the old range (4 pairs, including range<->point). The newer value CLEARs. A marked restatement of the same value, or of an equal duration, does not retire. Unmarked overlapping ranges still CLEAR.
- Fix 3: hedged draft vs hedged source and vs plain source HOLD. A hedged source does not back a plain draft. `Entry might be free.` HOLDs. `The workshop is on 13 May 2027.` CLEARs.
- Fix 4: `At 9 AM UTC.` CLEARs and types `ON_DATE`. A different time HOLDs in both directions. Bare date controls (`On Saturday 13 March 2027.`, `13 March 2027.`) CLEAR. `At Hall B.` CLEARs as `LOCATED_AT`, and `In Hall B.` CLEARs. A time never backs a place and a place never backs a time.
- On pre-fix code (`d994518` src), 8 of the 17 tests fail. The 9 that pass there are controls plus "hedged source backs a plain draft", which already held as a modality slot difference.

## Counts: `node --test test/*.test.ts` (Node 22)

| State | tests | pass | fail |
|---|---|---|---|
| Baseline, `b35c8ae` (RT23 suite added, no fix) | 3398 | 3307 | 91 |
| `e45f75f` + invariants23 (fixes 1, 2, 4 only) | 3415 | 3334 | 81 |
| HEAD `0e554e8` (all four fixes) | 3415 | 3334 | 81 |

Failing tests per suite. Each file was run alone with `node --test <file>`, and the totals match the combined run. Suites not listed have 0 failing in all three states.

| Suite | tests | baseline | fixes 1,2,4 | HEAD (all 4) |
|---|---|---|---|---|
| clear | 54 | 0 | 0 | **1** (MD3) |
| declared-policy | 69 | 0 | 0 | **1** (aggregate: RT10-P20 now held) |
| named | 76 | 0 | 0 | **1** (MD3) |
| invariants23 | 17 | - | 2 (hedge tests) | 0 |
| redteam (RT1) | 85 | 5 | 5 | 5 (bar 5/32 met) |
| redteam2 | 109 | 1 | 1 | 1 |
| redteam3 | 122 | 5 | 5 | 5 |
| redteam4 | 113 | 2 | 2 | 2 |
| redteam6 | 110 | 3 | 3 | 3 |
| redteam7 | 142 | 2 | 2 | 2 |
| redteam9 | 115 | 0 | 0 | **1** (RT9-P22) |
| redteam10 | 147 | 9 | 9 | **10** (RT10-P20) |
| redteam11 | 114 | 13 | 13 | **14** (RT11-P14) |
| redteam12 | 134 | 8 | 8 | **9** (RT12-P15) |
| redteam13 | 122 | 9 | 9 | 9 |
| redteam14 | 100 | 9 | 9 | 9 |
| redteam15 | 107 | 3 | 3 | 3 |
| redteam16 | 111 | 3 | 3 | 3 |
| redteam18 | 103 | 2 | 2 | 2 |
| redteam23 | 111 | 17 | 5 (E19-E23 false CLEAR) | **0** |

At HEAD the 81 failures are the 74 known (72 held-back correct posts plus the ruled RT1-C04/RT1-C10) and the 7 tests named in bold, which all come from the hedge conflict. At `e45f75f` every pre-existing suite equals baseline. Its 81 failures are the 74 known, the 5 RT23 hedge attacks, and the 2 invariants23 hedge tests. False CLEAR is 0 in every suite at HEAD.

## Question: hedge-equality posts

These existing correct posts expect a hedged source to back the identical hedged draft. Fix 3 HOLDs them, which is what the brief and REDTEAM-23 require:

| Test | Draft = source |
|---|---|
| fixtures.ts MD3 (`clear` and `named`), `test/fixtures.ts:145` | `Entry may be free.` |
| RT9-P22, `test/redteam9.test.ts:167` | `Entry may be free.` |
| RT10-P20, `test/redteam10.test.ts:237` (also in the declared-policy aggregate) | `Entry may be free.` |
| RT11-P14, `test/redteam11.test.ts:209` | `Registration may be open.` |
| RT12-P15, `test/redteam12.test.ts:239` | `Registration may be confirmed.` |

My recommendation is to keep `0e554e8` and rule these five posts HOLD, as was done for RT1-C04/C10. A hedge is not a fact, and REDTEAM-23 E19-E23 show that hedge equality lets an uncertain claim publish as checked. With that ruling the known total becomes 81 (74 + 7) and every suite is otherwise unchanged. The alternative is to revert `0e554e8`, which keeps all suites at baseline but leaves 5 RT23 false CLEARs.

## Risks

- Base form for fix 1 comes from the relation table (`+s`/`+es` pairs). A relation verb with no listed third-person form would not count as base form. Today it would HOLD anyway, as an unknown relation.
- Fix 1 needs pure punctuation in the gap. `Hall A, please hold 80 seats.` relies on the existing leftover check (`please`) to HOLD.
- Fix 2 retires on any typed-value change for a marked source. A marked newer source that states a deliberately narrower but compatible bound now retires the older bound. That is intended: a correction restates the value.
- Fix 3 quarantines a whole source that contains any `may`/`might`/`could` clause, so long real sources with one hedged line back nothing and taint their subjects (the round-13 wholesale quarantine).
- Live Nova extraction, `tsc`, and AWS/AgentCore were not run. All cases use the stub extractor.
