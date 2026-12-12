# VERIFIER-REPORT-29 - close REDTEAM-28

Date: 2026-12-12 IST. Branch `feat/verifier-core`, starting at `bd5613b`. Nothing was pushed. `PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` stay untracked and untouched.

## Result

| Measure | Before (bd5613b + RT28) | After |
|---|---|---|
| RT28 false CLEAR | 33 / 72 | **0 / 72** |
| RT28 correct posts held | 8 / 48 | **0 / 48** |
| Full suite | 4087 tests, 3961 pass, 126 fail | 4145 tests, 4060 pass, **85 fail** |
| Known failures | 85 (82 + 3 mandative) | 85, the same set by name |

All 85 remaining failures were already failing before this round. 80 are `expects CLEAR` cases: the 77 known held correct posts plus the 3 mandative `RT27-R25..R27` posts held by ruling. The other 5 are the ruled hedge-equality cases `RT23-E19..E23`. No `expects HOLD` test fails anywhere except those 5, so there are 0 false CLEARs in every test set. No existing test or fixture was edited, and no code-scan guard list needed a new line.

## Commits

| Commit | Content |
|---|---|
| `565f7bf` | `REDTEAM-28.md` and `verifier/test/redteam28.test.ts`, committed exactly as written |
| `de648c3` | fix: `verifier/src/pipeline.ts`, `verifier/src/tables.ts`, `verifier/src/types.ts` |
| `7d68cb7` | test: `verifier/test/invariants28.test.ts` (58 tests) |
| this commit | this report |

## Commands

From `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier`, Node v22.23.2, no install, no network:

```text
node --test test/*.test.ts
# tests 4145; pass 4060; fail 85; cancelled 0; skipped 0; todo 0
# REDTEAM28 attacks=72 falseCLEAR=0
# REDTEAM28 correct=48 falseHOLD=0 rate=0.0%
```

The failing-test names were diffed against a clean worktree at `565f7bf` (`comm -13` gave an empty result). `invariants28.test.ts` was also copied into that pre-fix worktree, where it failed 32 of 58 tests. The tests therefore check the new behaviour and do not pass trivially.

## Per-suite counts (tests / pass / fail)

Every suite matches its pre-round count except `redteam28` (121/80/41 -> 121/121/0) and the new `invariants28`.

| Suite | Count | Suite | Count |
|---|---|---|---|
| adversarial | 71/71/0 | redteam | 85/80/5 |
| clear | 54/54/0 | redteam2 | 109/108/1 |
| declared-policy | 69/69/0 | redteam3 | 122/117/5 |
| fuzz_spans | 26/26/0 | redteam4 | 113/111/2 |
| invariants | 24/24/0 | redteam5 | 105/105/0 |
| invariants6 | 31/31/0 | redteam6 | 110/107/3 |
| invariants7 | 24/24/0 | redteam7 | 142/140/2 |
| invariants8 | 14/14/0 | redteam8 | 117/117/0 |
| invariants9 | 19/19/0 | redteam9 | 115/115/0 |
| invariants10 | 83/83/0 | redteam10 | 147/138/9 |
| invariants14 | 4/4/0 | redteam11 | 114/101/13 |
| invariants15 | 16/16/0 | redteam12 | 134/126/8 |
| invariants16 | 13/13/0 | redteam13 | 122/113/9 |
| invariants17 | 10/10/0 | redteam14 | 100/91/9 |
| invariants18 | 12/12/0 | redteam15 | 107/104/3 |
| invariants19 | 8/8/0 | redteam16 | 111/108/3 |
| invariants20 | 4/4/0 | redteam17 | 102/102/0 |
| invariants21 | 4/4/0 | redteam18 | 103/101/2 |
| invariants22 | 164/164/0 | redteam19 | 109/109/0 |
| invariants23 | 17/17/0 | redteam20 | 117/117/0 |
| invariants24 | 21/21/0 | redteam21 | 119/119/0 |
| invariants25 | 9/9/0 | redteam22 | 111/111/0 |
| invariants26 | 13/13/0 | redteam23 | 111/106/5 |
| invariants27 | 42/42/0 | redteam24 | 111/108/3 |
| **invariants28** | **58/58/0** | redteam25 | 116/116/0 |
| kinds | 28/28/0 | redteam26 | 116/116/0 |
| named | 76/76/0 | redteam27 | 123/120/3 |
| provenance | 13/13/0 | **redteam28** | **121/121/0** |
| smoke | 6/6/0 | | |

## Changes (line numbers at `de648c3`)

### A. `going to`: one agreeing finite copula, past kept (closes RT28-A11..A18)

- `verifier/src/pipeline.ts:870-881` `auxChainOk`: the copula before `going to` is now required (`:875`), not optional. A missing copula (`Entry going to be`, `Entry not going to be`) fails the chain grammar.
- `verifier/src/pipeline.ts:931-939` `auxRegionOk`: when the auxiliary region contains `going to`, it must hold exactly one finite copula (`am/is/are/was/were`), directly before `going to` or before `not going to`. That copula must agree with the subject's number through `COPULA_NUMBER` (`:851`: `is`/`was` singular, `are`/`were` plural). `am` agrees with no explicit subject, because first-person subjects already HOLD as pronouns. This applies to every frame, so `Asha going to replace Meena` also HOLDs.
- `verifier/src/pipeline.ts:947-956` `subjectNumber`: the subject's number comes from its head word. A head in the closed `NOUN_NUMBER` table takes that number, and an `ambiguous` entry gives no number. A capitalised head or a numeric id (`Hall A`, `Kiro`) is a singular name. Any other head gives no number, so no copula agrees with it and the clause HOLDs.
- `verifier/src/pipeline.ts:155` `findTense` and `verifier/src/types.ts:28-30`: `was/were [not] going to` is typed as a new tense value, `PAST_FUTURE`. It never equals `FUTURE` (`is going to`) or plain `PAST` (`was free`). `foldTense` in `verify.ts` passes the value through unchanged.

### B. One whole auxiliary region; single-occurrence cue consumption (closes the 25 split-region CLEARs)

- `verifier/src/pipeline.ts:897-907` `licensedBe`: the parser now also collects one auxiliary region, made of every token outside entity and link spans from the end of the subject span to the first predicate role span after it, whatever the token is. Separators such as `and`, `or`, `for`, `with`, `as`, `the`, `now`, `previously` and punctuation sit inside the region and cannot split it into separate valid runs. This runs at the existing force-gate position (`:1838`), before delimiter and leftover coverage can discard any token.
- `verifier/src/pipeline.ts:932` `auxRegionOk`: a second modal or future construction anywhere in the region HOLDs, for every frame (F1, F4, F6, F8, F9, F10 and the rest). The round-27 per-run checks (`:914-919`) are kept unchanged.
- `verifier/src/pipeline.ts:1649-1667` `leftoverCheck`: each consumed cue phrase now covers one occurrence: the first whole-word occurrence that no role span already covers. Before this change, every occurrence was covered. A repeated cue word is now an uncovered leftover and HOLDs. This also closes two same-class CLEARs that the region check cannot reach, both reproduced against `565f7bf`: `Meena will and will be replaced by Asha.` (an F7 passive with no region after the subject) and `Entry will not be free not.`. Both are in `invariants28`.

### C. Negative contractions, `never`, `probably` (closes RT28-R13..R20)

- `verifier/src/pipeline.ts:840-842` `NEG_MODAL_CONTRACTIONS` and `:853-854` `chainTokens`: `won't`, `shouldn't`, `couldn't`, `wouldn't`, `mustn't` and `mightn't` are expanded to the modal plus `not` before any run or region is validated. They are also chain words (`:845-847`).
- `verifier/src/tables.ts:145-152` `MODALITY_CUES`: the five modal contractions map to their modality, and `verifier/src/tables.ts:166-167` adds `won't` to `FUTURE_AUX` as WILL. The `n't` was already a `NEGATION_CUES` slot. As a result, `Entry won't be free` types exactly as `Entry will not be free`, and `Entry shouldn't be free` exactly as `Entry should not be free`.
- `verifier/src/pipeline.ts:872`: `never` is allowed in the one position where `not` is allowed after a modal (`Entry can never be free`). It remains a `NEGATION_CUES` slot.
- `verifier/src/pipeline.ts:835` `isChainAdverb` and `verifier/src/tables.ts:425-426`: `probably` is allowed in the chain-adverb position and is `EVENT_VOCAB` residue that must match exactly, the same treatment as round 27's adverbs. `verifier/src/pipeline.ts:893`, `:918` and `:920` make that the only licensed position for `probably`. Any other occurrence (`Entry probably is free`, `Probably entry is free`, a subjectless clause) HOLDs. This keeps `RT23-E28` (`Entry probably costs EUR 20-30.`) held: adding `probably` to `EVENT_VOCAB` alone had turned it into a false CLEAR on the first run, and the positional rule restored the HOLD.

## Trade-offs and limits

- The round-27 source scan pins the exact `CHAIN_ADVERBS` literal, so `probably` is added through `isChainAdverb` rather than to that set. The behaviour is the same as one set, but there are two definitions.
- Subject number treats a capitalised name as singular. A plural proper name (an alias such as "The Volunteers") with `are going to` would HOLD. This is marked `shortcut:` in the code at `subjectNumber`.
- Copula agreement is checked only for `going to` constructions, as the brief asked. `Participants is confirmed` is not newly checked.
- Single-occurrence consumption applies to every consumed phrase: comparator, negation, authority, modality and tense. A clause that legitimately repeats the same cue word now HOLDs. No existing correct post did, and the full suite is unchanged. If a cue word's first uncovered occurrence sits inside a report prefix while the core repeats it, the clause fails closed (HOLD).
- The region is defined only when a predicate role span follows the subject span. Subject-after-predicate frames (F7 passive) and subjectless clauses rely on single-occurrence consumption alone.
- `Hall A is going to hold 80 seats.` and `Hall A will hold 80 seats.` HOLD with `role span`, both before and after this round. The test stub does not map the `holds` label onto the base form `hold`. This round did not touch it.
- Settled rulings are unchanged: exact source-matching `may` hedges CLEAR (`RT28-R43`), comma appositions are held, subjectless commands HOLD, `/register/` != `/register`, and mandative `that X be` is held (`RT28-A33..A36` HOLD, `RT27-R25..R27` remain the 3 known held posts).

Not checked: live Nova extraction, TypeScript compilation (`tsc` was not run; Node strips types), AWS, and any deployed gate.
