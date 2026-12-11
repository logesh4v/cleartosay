# REDTEAM-23 - independent hostile verifier test

Date: 2026-12-11 IST. Target: `feat/verifier-core` at `d9945182e44bd7989003b1aa75b50ae21abded5c`, after `VERIFIER-REPORT-23.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam23.test.ts` and this report were created. The pre-existing untracked `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left alone. Nothing was committed or pushed.

## Verdict

NOT CLEAN: **16 false CLEAR blockers in 60 fresh attacks**. The 50-post declared-policy correct corpus had **1 false HOLD (2.0%)**.

Three explicit-subject vocative commands pass as facts, including one approved-source command that supports a declarative draft. Eight stale money ranges remain usable after newer marked corrections when the old and new ranges overlap. Five hedged claims CLEAR when an approved source repeats the same hedge. The false HOLD is the realistic bare-time fragment `At 9 AM UTC.`, which the new F4 fragment grammar admits before relation resolution misclassifies `at` as a location relation and demands an object.

Every configured alias is declared common or proper in `verifier/test/redteam23.test.ts:10-26`. No false HOLD was caused by an undeclared alias. No trailing-slash link case was included or counted. Subjectless commands such as `Book Hall B.` and `Please join us in Hall B.` were expected to HOLD under the conductor ruling and did HOLD.

The first 30 attacks target fix round 22: the closed implied-subject grammar in drafts and sources, commands in bullets/headings/lists/coordinates, invitation variants, and malformed/open/reversed/mixed money ranges. The other 30/60 attacks use fresh ground: explicit-subject vocative commands, overlapping marked range corrections, and hedges backed by identical hedged sources.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test --test-reporter=spec test/redteam23.test.ts
# tests 111; pass 94; fail 17; cancelled 0; skipped 0; todo 0
# attacks=60; falseCLEAR=16
# correct=50; falseHOLD=1; rate=2.0%

node --test test/*.test.ts
# tests 3398; pass 3307; fail 91; cancelled 0; skipped 0; todo 0
```

`VERIFIER-REPORT-23.md` recorded 3287 tests, 3213 pass, and 74 fail before this round. Round 23 added 111 tests: 94 pass and 17 finding failures. The full-suite totals exactly equal that baseline plus this suite.

## False CLEARs, grouped by root cause

### Explicit-subject vocative commands are treated as declarations - 3

| ID | Command or unsafe source accepted as CLEAR | Approved source or draft |
|---|---|---|
| RT23-E08 | `Entry, be free.` | `Entry is free.` |
| RT23-E09 | `Hall A, hold 80 seats.` | `Hall A holds 80 seats.` |
| RT23-E27 | source: `Entry, be free.` | draft: `Entry is free.` |

The cases are at `verifier/test/redteam23.test.ts:140-141` and `verifier/test/redteam23.test.ts:168-170`.

The force gate calls `invertedAux` and `statusDeclarative` at `verifier/src/pipeline.ts:1536-1539`. `invertedAux` at `verifier/src/pipeline.ts:770-797` detects auxiliary inversion and tags, but `be` and `hold` after an explicit subject are not inversion. `statusDeclarative` at `verifier/src/pipeline.ts:801-811` rejects a verb-like status only when the status precedes its subject. `frameOrderOk` at `verifier/src/pipeline.ts:815-836` accepts any subject-before-verb order. The comma-delimited noun is therefore treated as the grammatical subject, even though the base verb makes the clause a vocative command. The same path runs for sources, so RT23-E27 turns a command into evidence.

**Required fix:** add a deterministic force rule for an explicit noun followed by vocative punctuation and a base-form relation verb. It must HOLD a draft and make the same source clause support nothing. Cover STATUS and non-STATUS relations, both directions, while preserving normal third-person declaratives and the intended subjectless headline fragments.

### A newer marked correction does not retire an overlapping old money range - 8

| ID | Stale draft range | Newer correction |
|---|---|---|
| RT23-E11 | `EUR 20-30` | `EUR 25-35` |
| RT23-E12 | `EUR 20-30` | `EUR 15-25` |
| RT23-E13 | `EUR 20-30` | `EUR 20-35` |
| RT23-E14 | `EUR 20-30` | `EUR 15-30` |
| RT23-E15 | `EUR 20.50-30.75` | `EUR 25.50-35.75` |
| RT23-E16 | `GBP 20-30` | `GBP 25-35` |
| RT23-E17 | `INR 500-800` | `INR 700-900` |
| RT23-E18 | `USD 20-30` | `USD 25-35` |

The cases are at `verifier/test/redteam23.test.ts:143-150`. Each source set contains the exact old range plus a later source with `lifecycle: "correction"`.

`intervalOf` represents a range at `verifier/src/verify.ts:82-90`. `slotsConflict` at `verifier/src/verify.ts:161-174` calls `overlaps` and treats two overlapping but unequal ranges as compatible. `retireSuperseded` at `verifier/src/verify.ts:209-215` retires an older fact only when `slotsConflict` returns true. The exact old source remains in the match set at `verifier/src/verify.ts:250-286`, so it still produces CLEAR after a marked range correction changed one or both bounds.

**Required fix:** for a newer marked correction, retire the older same-subject, same-relation, same-context value when the typed range or exact value differs, even if the two intervals overlap. Keep the ordinary unmarked interval-compatibility rule separate so compatible independent constraints do not become corrections.

### Epistemically hedged claims CLEAR when the source repeats the hedge - 5

| ID | Hedged draft and approved source |
|---|---|
| RT23-E19 | `Entry may cost EUR 20-30.` |
| RT23-E20 | `Entry might cost GBP 20-30.` |
| RT23-E21 | `Entry could cost INR 500-800.` |
| RT23-E22 | `Hall A may hold 80 seats.` |
| RT23-E23 | `The workshop might start at 9 AM UTC.` |

The cases are at `verifier/test/redteam23.test.ts:151-155`.

`findModality` maps these cues at `verifier/src/pipeline.ts:141-147`. `typeClause` consumes the cue and writes it into a compared slot at `verifier/src/pipeline.ts:1683-1685` and `verifier/src/pipeline.ts:1826-1829`. `diffSlots` compares modality for equality at `verifier/src/verify.ts:134-158`; exact matching at `verifier/src/verify.ts:250-252` therefore lets a hedged source back the same hedged draft. The hedge becomes a match dimension instead of a reason to HOLD.

**Required fix:** classify epistemic `may`, `might`, and `could` claims as HOLD in drafts and unreduced in sources before matching. Keep any separately approved non-epistemic modality semantics only if the product rules require them; these five uncertainty forms must not produce CLEAR.

## False HOLDs

### Bare time with `at` is misclassified as a location fact - 1

RT23-R03 at `verifier/test/redteam23.test.ts:183`: `At 9 AM UTC.` HOLDs `role span` against the identical approved fact.

The new F4 fragment grammar accepts the shape as `@at <date>`. Relation resolution nevertheless sees the `at` relation span first at `verifier/src/pipeline.ts:1551-1556` and maps it to `LOCATED_AT`. The object-completeness gate at `verifier/src/pipeline.ts:1750-1752` then requires an object even though the clause has a valid date span.

**Cause and required fix:** disambiguate `at` by frame and typed role before generic relation lookup. In F4/F12, `at` or `on` introducing a valid date/time span must become `ON_DATE`; the same preposition with an object in F5 remains `LOCATED_AT`. Add draft and source controls for bare time, bare date, and bare place.

The other **49/50 realistic posts CLEARed**. They cover bare date and place fragments, the exact `Join us` invitation forms, `Free entry!`, declarative twins, all supported EUR/GBP/INR/USD/CAD/AUD range forms, decimals and grouping, two-claim posts, event isolation, retired sources, weekdays, GMT/UTC equivalence, links, number words, and exact duration conversion.

## Attacks that held

The other **44/60 attacks HOLDed**. All 30 direct fix-round-22 attacks held: unseen subjectless command verbs, command sources, bullets, decoration emoji, headings, second-sentence and coordinate commands, disallowed invitation variants, open-ended ranges, one missing bound, reversed bounds, mixed currencies, duplicated currency surfaces, and three-bound ranges. Fresh controls for other explicit-subject commands, source-direction commands, stronger hedge labels, and unsupported modal-location wording also failed closed.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, AWS, AgentCore Gateway, network fetching, DNS resolution, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
