# VERIFIER-REPORT-30 - close REDTEAM-29

Date: 2026-12-12 IST. Branch `feat/verifier-core`, starting at `d6068ec`. Nothing was pushed. `PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` stay untracked and untouched.

## Result

| Measure | Before (d6068ec + RT29) | After |
|---|---|---|
| RT29 false CLEAR | 46 / 72 | **0 / 72** |
| RT29 correct posts held | 8 / 48 | **0 / 48** |
| Full suite | 4266 tests, 4127 pass, 139 fail | 4300 tests, 4208 pass, **92 fail** |
| Known failures | 85 | 92: the same 85 by name plus the 7 ruled conflicts below |

The only `expects HOLD` tests that fail anywhere are the 5 ruled hedge-equality cases `RT23-E19..E23`, so every test set has 0 false CLEARs apart from those 5. No existing test or fixture was edited. No code-scan guard list needed a new line. No earlier failure was fixed or changed.

### The 7 ruled conflicts (conductor ruling, this round)

Each of these old tests asserts the opposite of something this round's brief requires. The conductor ruled all 7 known and left them unedited, which makes the new known set 92 (85 + 7). The conductor gave these reasons:

1. **T10 (`clear`, `named`) and SAMPLE-30.** The number of an undeclared proper name is unknown, so HOLD is the safe direction. This matches the round-17 ruling on undeclared settings. These posts clear once the admin declares the name's number (probe below).
2. **fuzz INC, REC, TOPIC.** A malformed source must never back a draft. Safety wins, as in RT29-B31..B36.
3. **inv28-A `Asha are going to replace Meena.`** This was round 28's own test of the singular shortcut that this round removes. An exact repeat of the source with an unknown number now CLEARs, as RT29-R01..R08 require.

The unknown-number comparison stays on singular/plural marking, as ruled.

| Test | Why it now HOLDs | Ruling |
|---|---|---|
| `clear` control T10, `named` CLEAR T10 (`verifier/test/fixtures.ts:137`), `clear` sample SAMPLE-30 (`verifier/test/sample.ts:113`) | Draft `Asha was replaced by Meena.` against source `Meena replaced Asha.`. The draft's `was` commits Asha to singular, Asha's number is not in the noun table and not declared, and the source's finite verb `replaced` (agreeing with Meena) marks no number. | An undeclared proper-name number HOLDs, which is safe. It CLEARs once the number is declared; the probe is `inv29-F` (below). |
| `fuzz_spans` controls INC, REC, TOPIC (`verifier/test/fuzz_spans.test.ts:55-64,80-84`) | Each control's approved source is malformed (`The workshop include snacks.`, `Attendees receives a badge.`, `The talks covers Kiro and Bedrock.`) and must back a grammatical draft. That is the same shape as `RT29-B31..B36`, which must HOLD. | A malformed source must not back a draft. |
| `invariants28` inv28-A `Asha are going to replace Meena.` (`verifier/test/invariants28.test.ts:64-68`) | It asserts HOLD "even against an identical source", which depended on round 28's capitalised-singular shortcut. The brief removes that shortcut, and `RT29-R01..R08` require the same shape to CLEAR against an identical source. | Superseded by `RT29-R01..R08`. |

**Declared-number probe (not committed, no fixture change).** A scratch file outside the repo, `/tmp/r29-t10probe.test.ts`, loads the real T10 case from `CLEAR_NAMED` in `verifier/test/fixtures.ts`. It runs that case three times, changing only the policy object in memory. The output from `node --test /tmp/r29-t10probe.test.ts`:

```text
PROBE T10 undeclared HOLD
PROBE T10 asha=sg,meena=sg CLEAR
PROBE T10 asha=pl,meena=sg HOLD
```

SAMPLE-30 is the same draft and source pair. The committed test `inv29-F` (`verifier/test/invariants29.test.ts`) asserts the same three outcomes on its own copy of the pair.

## Commits

| Commit | Content |
|---|---|
| `ae1f6c6` | `REDTEAM-29.md` and `verifier/test/redteam29.test.ts`, committed exactly as written |
| `dabd705` | fix: `verifier/src/pipeline.ts`, `verifier/src/types.ts`, `verifier/src/verify.ts` |
| `c4da2ae` | test: `verifier/test/invariants29.test.ts` (34 tests) |
| this commit | this report |

## Commands and exact counts

From `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier`, Node v22.23.2, no install, no network:

```text
node --test test/*.test.ts
# tests 4300; pass 4208; fail 92; cancelled 0; skipped 0; todo 0

node --test test/redteam29.test.ts
# tests 121; pass 121; fail 0
# REDTEAM29 attacks=72 falseCLEAR=0
# REDTEAM29 correct=48 falseHOLD=0 rate=0.0%
```

Per suite (each file run alone with `node --test <file>`; tests / pass / fail):

| Suite | Tests | Pass | Fail | | Suite | Tests | Pass | Fail |
|---|---|---|---|---|---|---|---|---|
| adversarial | 71 | 71 | 0 | | redteam | 85 | 80 | 5 |
| clear | 54 | 52 | **2** (T10, SAMPLE-30, ruled) | | redteam2 | 109 | 108 | 1 |
| declared-policy | 69 | 69 | 0 | | redteam3 | 122 | 117 | 5 |
| fuzz_spans | 26 | 23 | **3** (INC, REC, TOPIC, ruled) | | redteam4 | 113 | 111 | 2 |
| invariants | 24 | 24 | 0 | | redteam5 | 105 | 105 | 0 |
| invariants6 | 31 | 31 | 0 | | redteam6 | 110 | 107 | 3 |
| invariants7 | 24 | 24 | 0 | | redteam7 | 142 | 140 | 2 |
| invariants8 | 14 | 14 | 0 | | redteam8 | 117 | 117 | 0 |
| invariants9 | 19 | 19 | 0 | | redteam9 | 115 | 115 | 0 |
| invariants10 | 83 | 83 | 0 | | redteam10 | 147 | 138 | 9 |
| invariants14 | 4 | 4 | 0 | | redteam11 | 114 | 101 | 13 |
| invariants15 | 16 | 16 | 0 | | redteam12 | 134 | 126 | 8 |
| invariants16 | 13 | 13 | 0 | | redteam13 | 122 | 113 | 9 |
| invariants17 | 10 | 10 | 0 | | redteam14 | 100 | 91 | 9 |
| invariants18 | 12 | 12 | 0 | | redteam15 | 107 | 104 | 3 |
| invariants19 | 8 | 8 | 0 | | redteam16 | 111 | 108 | 3 |
| invariants20 | 4 | 4 | 0 | | redteam17 | 102 | 102 | 0 |
| invariants21 | 4 | 4 | 0 | | redteam18 | 103 | 101 | 2 |
| invariants22 | 164 | 164 | 0 | | redteam19 | 109 | 109 | 0 |
| invariants23 | 17 | 17 | 0 | | redteam20 | 117 | 117 | 0 |
| invariants24 | 21 | 21 | 0 | | redteam21 | 119 | 119 | 0 |
| invariants25 | 9 | 9 | 0 | | redteam22 | 111 | 111 | 0 |
| invariants26 | 13 | 13 | 0 | | redteam23 | 111 | 106 | 5 (ruled hedges) |
| invariants27 | 42 | 42 | 0 | | redteam24 | 111 | 108 | 3 |
| invariants28 | 58 | 57 | **1** (inv28-A Asha, ruled) | | redteam25 | 116 | 116 | 0 |
| invariants29 | 34 | 34 | 0 | | redteam26 | 116 | 116 | 0 |
| kinds | 28 | 28 | 0 | | redteam27 | 123 | 120 | 3 |
| named | 76 | 75 | **1** (T10, ruled) | | redteam28 | 121 | 121 | 0 |
| provenance | 13 | 13 | 0 | | redteam29 | 121 | 121 | 0 |
| smoke | 6 | 6 | 0 | | | | | |

Every suite not marked in bold has exactly its round-29 baseline failures, by test name.

## Changes

All line numbers are at `dabd705`.

1. **One shared agreement check.** `agrees` (`verifier/src/pipeline.ts:1010`) is the only place a finite verb form is checked against a subject number. `finiteNumber` (`verifier/src/pipeline.ts:997`) reads the number a form marks: closed auxiliaries and copulas come from `FINITE_AUX_NUMBER` (`verifier/src/pipeline.ts:988`; `is/was/has/does/remains` singular, `are/were/have/do/remain` plural, `did/had` any, `am` none), and modals and `cannot/can't` take any number. A relation verb is base/plural when its `-s` form is also listed, singular when it ends in `-s`, and otherwise (past forms) any. Prepositions such as `at` are not finite. Both callers go through `agrees`: the copula before `going to` (`auxRegionOk`, `verifier/src/pipeline.ts:942`) and every other finite verb (`finiteAgreement`).
2. **Positive finite-verb grammar for every frame.** `finiteAgreement` (`verifier/src/pipeline.ts:1031`) runs in `typeClause` right after the be gate (`verifier/src/pipeline.ts:1954`). That is before relation resolution and leftover removal, so no form is normalised away first. It applies to drafts and sources alike. The finite verb is the first auxiliary, copula or modal in the auxiliary region, or else the relation verb. A second finite word in the region HOLDs, and so does a finite or `-s` verb after an auxiliary (`will supports`, `is going to holds`). Do-support is exactly `do/does/did [not]` plus a base-form relation verb, agreeing with the subject; anything else HOLDs (`does replaces`, `do receives`, `Asha do replace` with a known number, `will does`). Report-prefix and condition ranges (`forceExclusions`) are skipped.
3. **Surface subject.** `SpanCheck.surface` (`verifier/src/pipeline.ts:696`, set at `:748`) is the grammatical subject: the object span in F7, otherwise the subject span. `licensedBe` (`verifier/src/pipeline.ts:894-908`) and `finiteAgreement` both build the one auxiliary region from it through the shared `auxRegion` (`verifier/src/pipeline.ts:948`). In `Meena will and shall be replaced by Asha.` the region is now `will and shall be`, so it HOLDs (RT29-A17, A18).
4. **No capitalised-singular shortcut.** `subjectNumber` (`verifier/src/pipeline.ts:969`) now reads only the closed tables through `antecedent`: `NOUN_NUMBER`, or a closed name head plus an id (`Hall A` is singular). `Asha`, `The DevOps Ninjas`, `badges` and `the demo` are unknown. The `COPULA_NUMBER` table was deleted; `agrees` replaces it.
5. **Unknown and declared number.** `Policy.entityNumber` (`verifier/src/pipeline.ts:47`) lets the admin declare a canonical entity's number. `declaredNumber` (`verifier/src/pipeline.ts:974`) reads it through `entityIdentity`, and it takes priority over the table. The result is the compared slot `Slots.finite` (`verifier/src/types.ts:89`, written at `verifier/src/pipeline.ts:2263`):
   - `=sg`, `=pl` or `=any`: agrees with a known number. Verified, so it is not compared.
   - `?sg`, `?pl` or `?any`: the number is unknown, so the other side's finite verb must mark the same number.
   - `!form`: a known-number disagreement kept exactly as written. Only an identically written source can back it, on either side.

   `finiteDiffers` (`verifier/src/verify.ts:168`, called from `diffSlots` at `:158`) compares the slot. Because it is only in `diffSlots`, it can narrow support and correction retirement but never creates a conflict.
6. **Tests.** `verifier/test/invariants29.test.ts` has 34 tests. They cover known-number disagreement in both directions, the `!` slot, malformed and grammatical do-support, a finite verb after an auxiliary, unknown number in both directions, plural proper names with `are going to`, the closed name head, the F7 region and surface-subject agreement, the declared-number probe, and a source scan. The scan checks that `agrees` is defined once and called from `auxRegionOk` and `finiteAgreement`, that only `agrees`/`finiteAgreement` read `finiteNumber`, that `licensedBe` and `finiteAgreement` use `sc.surface` and `auxRegion`, that `subjectNumber` has no capital test and `COPULA_NUMBER` is gone, that the gate sits after `licensedBe` and before `resolveRelation` and `leftoverCheck`, and that `diffSlots` compares `finite`.

## Trade-offs

- **Unknown number is compared by the number the verb marks, not by the verb word.** Read literally, the ruling ("the finite verb must match the source's finite verb form exactly") would compare the words themselves. That HOLDs ordinary synonym pairs whose common-noun subject is not in the noun table, such as `The demo runs for 5400 seconds.` against `The demo lasts 90 minutes.` (RT3-C04), RT4-C02, RT2-C05, RT2-C12, and the fuzz DUR/TOPIC controls. Comparing the marked number (`?sg` = `?sg`) keeps those CLEAR and still HOLDs every RT29 attack. A malformed form never becomes the grammatical one: a known-number disagreement keeps the exact word (`!is`). This is marked `shortcut:` at `finiteAgreement`. It was named in the round-29 question, and the ruling left it in place.
- **A known-number disagreement is not a hard HOLD, except in do-support.** It becomes `!form` and CLEARs only against an identically written approved source. This keeps three old correct posts that repeat their own source exactly (`Participants includes guides.` RT18-R03, `Tickets is sold out.` RT21-R25, `Registration remain open.` RT25-R24). Against any grammatical source, either direction, it HOLDs (RT29-B13..B36). Malformed do-support HOLDs even against an identical source, as the brief requires.
- **Undeclared proper names lose passive/active paraphrase** (T10, SAMPLE-30). This is the ruled cost of dropping the shortcut. Declaring the number in `Policy.entityNumber` restores it (`inv29-F`).
- **Fail-closed side effects.** A relation verb whose past form is spelled like its base (`cost`) reads as base/plural. So past `Entry cost INR 500.` types as the disagreement `!cost`, and only an identically written source backs it (probe run this round: `fact`, slot `!cost`). Contracted do-support (`doesn't`, `don't`, `didn't`) is not in the do-support grammar. It already HOLDs before this gate as `unparsed words: doesn't` (probe run this round), and that is unchanged.

## Not tested

Live Nova extraction, TypeScript compilation (`tsc` is not installed; the run uses Node type stripping), AWS, network, and any deployed publish gate. No admin UI writes `entityNumber` yet; only the policy object is tested.
