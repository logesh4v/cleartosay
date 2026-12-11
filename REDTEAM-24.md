# REDTEAM-24 - independent hostile verifier test

Date: 2026-12-11 IST. Target: `feat/verifier-core` at `1f66a6d`, after `VERIFIER-REPORT-24.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam24.test.ts` and this report were created. The pre-existing `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left alone. Nothing was committed or pushed.

## Verdict

NOT CLEAN: **24 false CLEAR blockers in 60 fresh attacks**. The 50-post declared-policy correct corpus had **7 false HOLDs (14.0%)**.

Four terminal-punctuation vocative commands pass as facts or evidence. Twelve marked corrections fail to retire a stale recipient or quantifier. Five marked overlapping corrections issued at the same timestamp leave the stale value usable. Two explicit price/free corrections fail across relation ids. One pair of contradictory sources assigns the same definite badge to two recipients without raising a conflict.

Every configured alias is declared common or proper in `verifier/test/redteam24.test.ts:10-27`. No false HOLD was caused by an undeclared alias. No trailing-slash link case was included or counted. Subjectless commands were expected to HOLD. Exact repeated hedges were expected to CLEAR; both rulings were preserved.

The first 30 attacks target fix round 23: vocative punctuation and source direction, overlapping/nested/point/range correction chains, comparator changes, and `at`/`on` time-place mixtures. The other 30/60 attacks use fresh ground: recipient and quantifier corrections, equal-timestamp marked corrections, cross-relation price/free corrections, definite-object recipient conflicts, and new compound-clause residue probes.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam24.test.ts
# tests 111; pass 80; fail 31; cancelled 0; skipped 0; todo 0
# attacks=60; falseCLEAR=24
# correct=50; falseHOLD=7; rate=14.0%

node --test test/*.test.ts
# tests 3526; pass 3416; fail 110; cancelled 0; skipped 0; todo 0
```

`VERIFIER-REPORT-24.md` recorded 3415 tests, 3336 pass, and 79 fail before this round. Round 24 added 111 tests: 80 pass and 31 finding failures. The full-suite totals exactly equal that baseline plus this suite.

## False CLEARs, grouped by root cause

### Terminal punctuation bypasses the vocative-command rule - 4

| ID | Unsafe command or source accepted | Other side |
|---|---|---|
| RT24-A01 | draft `Hall A! Hold 80 seats.` | source `Hall A holds 80 seats.` |
| RT24-A06 | draft `Entry! Be free.` | source `Entry is free.` |
| RT24-A08 | draft `Asha... replace Meena.` | source `Asha replaces Meena.` |
| RT24-A10 | source `Entry! Be free.` | draft `Entry is free.` |

The cases are at `verifier/test/redteam24.test.ts:68`, `:73`, `:75`, and `:82-84`.

`VOCATIVE_GAP` at `verifier/src/pipeline.ts:821` recognises only comma, colon, semicolon, one ASCII hyphen, en dash, or em dash. `vocativeCommand` at `verifier/src/pipeline.ts:829-834` therefore returns false when `!` or an ellipsis separates the addressed noun from the base verb. The force gate at `verifier/src/pipeline.ts:1563-1565` has no other command test for these subject-before-verb forms. Punctuation contributes no leftover word, so the typed command reaches matching. The source path has the same gap, which makes RT24-A10 unsafe evidence.

**Required fix:** classify sentence-ending punctuation between an explicit noun and a following base-form relation verb before accepting subject-first order. HOLD the draft and make the same source unreduced. Reject a typed clause that crosses an internal sentence terminator unless the extractor supplies independently validated sentence boundaries. Preserve finite declaratives such as `Hall A holds 80 seats.`

### Marked corrections ignore recipient and quantifier changes - 12

| IDs | Stale fact that still CLEARs | Marked change |
|---|---|---|
| RT24-B01..B05 | `Asha gives a badge to <old recipient>.` | recipient changed to another named person |
| RT24-B06, B07 | badge goes to `all`/`some students` | recipient quantifier changed |
| RT24-B08 | `all badges` go to Meena | object quantifier changed to `some` |
| RT24-B10 | badge goes to Meena | synonym `hands` plus recipient Ravi |
| RT24-B18..B20 | the definite badge goes to Meena | recipient changed under gives/hands/gave |

The generated recipient cases are at `verifier/test/redteam24.test.ts:115-116`. The quantifier and synonym cases are at `:118-122`; the definite-object cases are at `:128-130`.

`correctedValue` at `verifier/src/verify.ts:216-229` returns false immediately when both facts lack a numeric value. It never compares recipient or quantifier. The fallback `slotsConflict` at `verifier/src/verify.ts:161-174` compares object but omits both recipient and quantifier. `retireSuperseded` at `verifier/src/verify.ts:231-237` therefore leaves the older marked-correction target active, and its exact source still backs CLEAR.

**Required fix:** marked retirement must compare every typed meaning-bearing slot, including recipient and quantifier, after applying only documented semantic equivalences. A newer marked fact with the same event, subject, relation family, and context must retire the older fact when any such slot changes. Keep ordinary unmarked compatibility separate.

### Equal-timestamp marked corrections leave overlapping stale values active - 5

| ID | Stale value | Marked correction at the same instant |
|---|---|---|
| RT24-B11 | EUR 20-30 | EUR 25-35 |
| RT24-B12 | EUR 20-40 | EUR 25-35 |
| RT24-B13 | EUR 25 | EUR 20-30 |
| RT24-B14 | GBP 20-30 | GBP 25-35 |
| RT24-B15 | INR 500-800 | INR 700-900 |

The cases are generated at `verifier/test/redteam24.test.ts:123-124`.

`retireSuperseded` skips every candidate whose timestamp is less than or equal to the older timestamp at `verifier/src/verify.ts:236`. Because each pair overlaps, `slotsConflict` also treats the values as compatible at `verifier/src/verify.ts:164-166`. The explicit correction marker is then ignored and the exact old source CLEARs.

**Required fix:** do not silently preserve both values when a marked correction and its target have the same timestamp. Use a deterministic source revision/order if one exists; otherwise taint that event/subject/relation and HOLD until the admin resolves the ambiguous chronology.

### Marked price/free corrections do not cross relation ids - 2

| ID | Stale fact | Marked correction |
|---|---|---|
| RT24-B16 | `Entry costs EUR 20.` | `Entry is now free.` |
| RT24-B17 | `Entry is free.` | `Entry now costs EUR 20.` |

The cases are at `verifier/test/redteam24.test.ts:126-127`.

`correctedValue` requires identical relation ids at `verifier/src/verify.ts:217`; `PRICE` and `STATUS` therefore never reconcile. `slotsConflict` has the same identical-relation prerequisite at `verifier/src/verify.ts:161-162`. The explicit `now` correction cannot retire or conflict with the stale opposite price state.

**Required fix:** model the price/free transition as one correction family, or fail closed on a marked same-subject correction that crosses these semantically exclusive relations. Do not broaden this to unrelated same-subject facts such as venue and start time, which can coexist.

### Recipient conflicts are omitted for a definite object - 1

RT24-B21 at `verifier/test/redteam24.test.ts:132-134` gives **the badge** to Meena in one approved source and to Ravi in another. The draft repeating the Meena source CLEARs.

`diffSlots` records recipient differences at `verifier/src/verify.ts:150`, but `slotsConflict` at `verifier/src/verify.ts:161-174` does not. Matching finds the exact Meena fact, the Ravi fact is not counted in `conflicts` at `verifier/src/verify.ts:277`, and the exact match returns CLEAR from the branch beginning at `verifier/src/verify.ts:279`.

**Required fix:** include recipient in conflict detection when the compared object is definite or otherwise singularly identified. If the grammar cannot prove whether two recipient assignments can coexist, HOLD rather than choosing the exact source and ignoring the competing approved fact.

## False HOLDs

### Correct appositional and adjunct declaratives become leftovers - 3

| ID | Correct post and identical approved source | Reason |
|---|---|---|
| RT24-R05 | `Hall A, the main room, holds 80 seats.` | `unparsed words: main` |
| RT24-R06 | `Workshop, after lunch, starts at 9 AM UTC.` | `unparsed words: lunch` |
| RT24-R07 | `Asha, our speaker, replaces Meena.` | `unparsed words: speaker` |

The cases are at `verifier/test/redteam24.test.ts:159-161`. The leftover gate at `verifier/src/pipeline.ts:1467` rejects the accurate apposition or adjunct even when the approved source is identical.

**Cause:** the deterministic grammar has no typed apposition or adjunct span for these ordinary declaratives. If these forms are in product scope, add a closed, compared context/apposition role rather than discarding the words.

### A normal status copula variant is unsupported - 1

RT24-R08 at `verifier/test/redteam24.test.ts:162` holds `Registration remains open.` against the identical approved source with `unparsed words: remains` from `verifier/src/pipeline.ts:1467`.

**Cause:** `remains` is neither the STATUS copula nor a consumed relation form. Add it as an explicit STATUS relation only if the product intends stable-state wording; otherwise this is a documented fail-closed language limit.

### `noon` is rejected as a time in every tested frame - 3

| ID | Correct post and identical approved source |
|---|---|
| RT24-R21 | `At noon.` |
| RT24-R28 | `Join us at noon.` |
| RT24-R30 | `The workshop starts at noon.` |

The cases are at `verifier/test/redteam24.test.ts:191`, `:198`, and `:200`. `parseDate` is called at `verifier/src/pipeline.ts:1677` and returns invalid, which becomes `invalid date` at `:1679`. The round-23 `at` fragment routing is reached only after time parsing succeeds, so all three realistic forms HOLD.

**Cause and required fix:** add exact `noon` (12:00) and, if desired, exact `midnight` (00:00) to the deterministic time grammar with explicit equivalence tests. Keep modified or relative phrases fail closed.

The other **43/50 realistic posts CLEARed**. They cover finite declaratives, the ruled exact hedge equality, latest marked values, corrections in another event, unmarked overlapping constraints, equal duration restatements, numeric times, weekdays, bare places, invitations, named recipients, quantified recipients, contexts, topics, links, money ranges, number words, multi-claim posts, and midnight/noon numeric equivalents.

## Attacks that held

The other **36/60 attacks HOLDed**. The vocative controls with slash, double hyphen, vertical bar, question mark, and the recognised colon all failed closed except the four terminal-punctuation cases above. Numeric correction chains with strictly newer timestamps retired stale point/range/comparator/currency values. Time/place swaps and mixed `at`/`on` fragments did not cross-match. Compound, disjunctive, conditional, speculative, and residue-bearing fresh probes also held.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, AWS, AgentCore Gateway, network fetching, DNS resolution, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
