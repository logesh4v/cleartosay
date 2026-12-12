# REDTEAM-28 - independent hostile verifier test

Date: 2026-12-12 IST. Target: `feat/verifier-core` at `bd5613b`, after `VERIFIER-REPORT-28.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam28.test.ts` and this report were created. The pre-existing `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left untouched. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 33 false CLEARs in 72 fresh attacks.** The 48-post declared-policy correct corpus had **8 false HOLDs (16.7%)**.

The false CLEARs have two root causes:

1. The `going to` grammar makes its finite copula optional, accepts any finite copula without subject agreement, and folds a past `was/were going to` chain into the same FUTURE slot as present `is/are going to`. Eight malformed or semantically different drafts/sources therefore match.
2. Auxiliary validation is performed on separate maximal runs. A discarded function word or compared event-vocabulary word splits a malformed double construction into two individually valid runs. Later modality and tense extraction keeps one slot and consumes repeated cues globally. Twenty-five malformed duplicate constructions therefore match a single construction, including 11 non-STATUS relation cases and two unsafe-source cases.

The eight false HOLDs are six ordinary negative contractions, `can never be`, and an exact-source `will probably be` post. All fail with `bare base-form be` because the closed chain grammar does not license those forms.

Every configured entity in `verifier/test/redteam28.test.ts:11-36` is declared either common or exact proper, as a real admin would configure it. No false HOLD came from an undeclared alias.

Settled rulings were excluded from findings. `RT28-R43` repeats its source's exact `may` hedge and CLEARs. `RT28-A33..A36` exercise mandative `that X be` forms and HOLD, as ruled. Comma appositions, subjectless commands, and `/register/` versus `/register` were not counted as findings.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam28.test.ts
# tests 121; pass 80; fail 41; cancelled 0; skipped 0; todo 0
# attacks=72; falseCLEAR=33
# correct=48; falseHOLD=8; rate=16.7%
# duration_ms 177.1505

node --test test/*.test.ts
# tests 4087; pass 3961; fail 126; cancelled 0; skipped 0; todo 0
# duration_ms 2328.1195
```

`VERIFIER-REPORT-28.md` recorded 3966 tests, 3881 pass, and 85 fail before this round. REDTEAM-28 adds 121 tests: 80 pass and 41 fail. The full-suite totals exactly equal that baseline plus this suite; the 85 pre-existing failures are unchanged.

## False CLEARs, grouped by root cause

### 1. `going to` accepts a missing, disagreeing, or past copula - 8

| ID | Unsafe side | Other side | Test line |
|---|---|---|---|
| RT28-A11 | `Entry going to be free.` | `Entry is going to be free.` | `verifier/test/redteam28.test.ts:74` |
| RT28-A12 | `Registration going to be open.` | `Registration is going to be open.` | `verifier/test/redteam28.test.ts:75` |
| RT28-A13 | `Entry are going to be free.` | `Entry is going to be free.` | `verifier/test/redteam28.test.ts:76` |
| RT28-A14 | `Participants is going to be confirmed.` | `Participants are going to be confirmed.` | `verifier/test/redteam28.test.ts:77` |
| RT28-A15 | `Entry was going to be free.` | `Entry is going to be free.` | `verifier/test/redteam28.test.ts:78` |
| RT28-A16 | `Registration were going to be open.` | `Registration is going to be open.` | `verifier/test/redteam28.test.ts:79` |
| RT28-A17 | `Entry not going to be free.` | `Entry is not going to be free.` | `verifier/test/redteam28.test.ts:80` |
| RT28-A18 | approved source: `Entry going to be free.` | draft: `Entry is going to be free.` | `verifier/test/redteam28.test.ts:82` |

`auxChainOk` increments past a copula only when one happens to be present, then accepts `going to` without requiring it at `verifier/src/pipeline.ts:848-858`. It does not check subject-copula agreement. Separately, `findTense` checks FUTURE before PAST at `verifier/src/pipeline.ts:151-159`; any `going to` phrase therefore makes both `was going to` and `is going to` FUTURE.

**Required general fix:** require exactly one finite copula before `going to`, validate `am/is/are/was/were` against the explicit subject's number/person, and preserve the copula's present-versus-past distinction in the typed tense. Apply the same validation to drafts and sources.

### 2. A separator splits one malformed auxiliary region into valid runs - 25

| ID | Unsafe draft/source | Safe counterpart | Test line |
|---|---|---|---|
| RT28-A19 | `Entry will and will be free.` | `Entry will be free.` | `verifier/test/redteam28.test.ts:84` |
| RT28-A20 | `Registration shall or shall be open.` | `Registration shall be open.` | `verifier/test/redteam28.test.ts:85` |
| RT28-A22 | `Entry may and may be free.` | `Entry may be free.` | `verifier/test/redteam28.test.ts:87` |
| RT28-A25 | `Entry will now will be free.` | `Entry now will be free.` | `verifier/test/redteam28.test.ts:90` |
| RT28-A26 | `Registration shall previously shall be open.` | `Registration previously shall be open.` | `verifier/test/redteam28.test.ts:91` |
| RT28-B06 | `Asha will and will replace Meena.` | `Asha will replace Meena.` | `verifier/test/redteam28.test.ts:119` |
| RT28-B07 | `Asha shall or shall replace Meena.` | `Asha shall replace Meena.` | `verifier/test/redteam28.test.ts:120` |
| RT28-B08 | `Asha will and will give a badge to Priya.` | `Asha will give a badge to Priya.` | `verifier/test/redteam28.test.ts:121` |
| RT28-B10 | `The workshop will and will start on 13 March 2027.` | `The workshop will start on 13 March 2027.` | `verifier/test/redteam28.test.ts:123` |
| RT28-B12 | `The workshop will and will include badges.` | `The workshop will include badges.` | `verifier/test/redteam28.test.ts:125` |
| RT28-B13 | `The workshop will and will provide certificates.` | `The workshop will provide certificates.` | `verifier/test/redteam28.test.ts:126` |
| RT28-B14 | `Kiro will and will support Bedrock.` | `Kiro will support Bedrock.` | `verifier/test/redteam28.test.ts:127` |
| RT28-B20 | approved source: `Asha will and will replace Meena.` | draft: `Asha will replace Meena.` | `verifier/test/redteam28.test.ts:135` |
| RT28-B21 | `Entry might and might be free.` | `Entry might be free.` | `verifier/test/redteam28.test.ts:138` |
| RT28-B22 | `Entry should or should be free.` | `Entry should be free.` | `verifier/test/redteam28.test.ts:139` |
| RT28-B23 | `Entry would but would be free.` | `Entry would be free.` | `verifier/test/redteam28.test.ts:140` |
| RT28-B24 | `Entry must as must be free.` | `Entry must be free.` | `verifier/test/redteam28.test.ts:141` |
| RT28-B25 | `Entry could with could be free.` | `Entry could be free.` | `verifier/test/redteam28.test.ts:142` |
| RT28-B26 | `Registration can for can be open.` | `Registration can be open.` | `verifier/test/redteam28.test.ts:143` |
| RT28-B27 | `Entry is going to and is going to be free.` | `Entry is going to be free.` | `verifier/test/redteam28.test.ts:144` |
| RT28-B28 | `Entry was going to and is going to be free.` | `Entry is going to be free.` | `verifier/test/redteam28.test.ts:145` |
| RT28-B29 | `Registration are going to or are going to be open.` | `Registration are going to be open.` | `verifier/test/redteam28.test.ts:146` |
| RT28-B34 | `Asha shall for shall replace Meena.` | `Asha shall replace Meena.` | `verifier/test/redteam28.test.ts:152` |
| RT28-B35 | `The workshop will with will include badges.` | `The workshop will include badges.` | `verifier/test/redteam28.test.ts:153` |
| RT28-B36 | approved source: `Kiro will and will support Bedrock.` | draft: `Kiro will support Bedrock.` | `verifier/test/redteam28.test.ts:154` |

`licensedBe` builds and checks independent maximal runs at `verifier/src/pipeline.ts:865-883`. Any token outside `CHAIN_WORDS` ends a run, so each side of `and`, `or`, `but`, `as`, `for`, `with`, `now`, or `previously` passes separately. This affects non-`be` relations too because only construction count is checked for runs without `be`. `findModality` and `findTense` then reduce repeated cues to one typed slot and cue consumption removes every matching tense phrase at `verifier/src/pipeline.ts:1915-1921`.

**Required general fix:** parse one complete auxiliary region between the subject and predicate, including any intervening token, before ordinary coverage can discard or preserve that token. Reject a second modal/future construction anywhere in that region, in drafts and sources and for every frame. Cue consumption must consume only the single sequence that the grammar validated, rather than every occurrence of a cue in the clause.

## False HOLDs - 8/48

| ID | Correct post and identical approved source | Cause | Test line |
|---|---|---|---|
| RT28-R13 | `Entry won't be free.` | `won't` is not a `be` licensor or WILL tense cue, although `n't` is already a negation cue. | `verifier/test/redteam28.test.ts:172` |
| RT28-R14 | `Entry shouldn't be free.` | Contracted SHOULD is outside `CHAIN_WORDS` and `MODALITY_CUES`. | `verifier/test/redteam28.test.ts:173` |
| RT28-R15 | `Entry couldn't be free.` | Contracted COULD is outside `CHAIN_WORDS` and `MODALITY_CUES`. | `verifier/test/redteam28.test.ts:174` |
| RT28-R16 | `Entry wouldn't be free.` | Contracted WOULD is outside `CHAIN_WORDS` and `MODALITY_CUES`. | `verifier/test/redteam28.test.ts:175` |
| RT28-R17 | `Entry mustn't be free.` | Contracted MUST is outside `CHAIN_WORDS` and `MODALITY_CUES`. | `verifier/test/redteam28.test.ts:176` |
| RT28-R18 | `Entry mightn't be free.` | Contracted MIGHT is outside `CHAIN_WORDS` and `MODALITY_CUES`. | `verifier/test/redteam28.test.ts:177` |
| RT28-R19 | `Entry can never be free.` | `never` is in `CHAIN_WORDS` and `NEGATION_CUES`, but `auxChainOk` allows only literal `not` after a modal. | `verifier/test/redteam28.test.ts:178` |
| RT28-R20 | `Entry will probably be free.` | `probably` is outside the closed chain-adverb and compared-residue vocabulary. | `verifier/test/redteam28.test.ts:179` |

All eight reach `licensedBe` and return `bare base-form be`. The closed sets are at `verifier/src/pipeline.ts:819-833`, the modal grammar is at `verifier/src/pipeline.ts:848-858`, and modality/negation tables are at `verifier/src/tables.ts:119-158`.

**Required general fix:** normalize a closed list of ordinary negative modal contractions into their modal plus NEGATION slots before validating `be`; allow `never` in the same unambiguous negative position as `not`; and treat approved chain adverbs such as `probably` as exact compared residue, never as proof of the bare fact.

The other **40/48 realistic correct posts CLEARed**. They cover all four round-27 chain adverbs, `cannot`/`can't`/`can not`, valid present `going to`, ordinary modal and plain status forms, exact abbreviations in subject/object/recipient/topic positions, quantities, dates, replacement, giving, topic, duration, inclusion, provision, support, and the settled exact `may` hedge.

## Attacks that held

The other **39/72 attacks HOLDed**:

- `RT28-A01..A10`: lower-case predicate words after end-of-span abbreviation periods and inside hostile exact-proper aliases, across object, recipient, topic, and quantity roles.
- `RT28-A21`, `RT28-A23`, `RT28-A24`: malformed chains split by `to`, including mixed `cannot`/`can` negation.
- `RT28-A27..A32`: doubled or misplaced chain adverbs and adverbs after `cannot`/`can't`.
- `RT28-A33..A36`: mandative `that X be` forms, held under the settled ruling.
- `RT28-B01..B05`, `RT28-B09`, `RT28-B11`: duplicate future chains in quantity/topic/duration frames with separators that remain uncovered or otherwise fail closed.
- `RT28-B15..B19`: duplicate modal chains around `remains`, report/condition seams, and an unsafe quantity source.
- `RT28-B30..B33`: additional event-vocabulary/function-word splitters that did not erase cleanly.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, TypeScript compilation, AWS, AgentCore Gateway, network fetching, DNS resolution, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
