# REDTEAM-27 - independent hostile verifier test

Date: 2026-12-11 IST. Target: `feat/verifier-core` at `0d0a3e1`, after `VERIFIER-REPORT-27.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam27.test.ts` and this report were created. The pre-existing `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left untouched. Nothing was committed or pushed.

## Verdict

NOT CLEAN: **14 false CLEARs in 72 fresh attacks**. The 50-post declared-policy correct corpus had **6 false HOLDs (12.0%)**.

The 14 false CLEARs have two root causes:

1. The abbreviation validator rejects a base-form predicate after a period but accepts finite predicate forms such as `Holds`, `Replaces`, `Supports`, `Gives`, `Provides`, and `Covers`. Thirteen exact declared-proper aliases therefore swallow a sentence boundary in subject, object, recipient, or topic position.
2. The positive `be` grammar checks only the token immediately before `be`. It accepts the malformed chain `going to will be`; later cue consumption removes both future expressions, making it equal to `going to be`.

The six false HOLDs have two root causes: three ordinary licensed forms (`will certainly be`, `may still be`, `cannot be`) are outside the immediate-predecessor grammar, and three ordinary mandative/subjunctive forms are rejected as `too_complex` before the `be` grammar runs.

Every configured entity form in `verifier/test/redteam27.test.ts:10-43` is declared common or exact proper. No false HOLD was caused by an undeclared alias. The settled rulings were followed: no exact source-matching `may` hedge was counted, comma appositions were not used as correct posts, subjectless commands were expected to HOLD, and `/register/` versus `/register` was expected to differ.

The first 36 attacks start with round 26's changes: abbreviation periods in subject, object, recipient and topic roles; lexical correction words in report prefixes, conditions and separate framing clauses; malformed `be` chains; and compact bracket seams. The next 36 start with 24 new cross-feature and source-direction seams before 12 mismatch controls. Across both sections, more than half of the attacks exercise positions or interactions not used by earlier rounds. All correction-marker report/condition/framing probes and all malformed compact-bracket probes HOLDed. Known correction headings also CLEARed the corrected value in the correct corpus.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam27.test.ts
# tests 123; pass 103; fail 20; cancelled 0; skipped 0; todo 0
# attacks=72; falseCLEAR=14
# correct=50; falseHOLD=6; rate=12.0%
# duration_ms 152.853333

node --test test/*.test.ts
# tests 3924; pass 3822; fail 102; cancelled 0; skipped 0; todo 0
# duration_ms 2724.754291
```

`VERIFIER-REPORT-27.md` recorded 3801 tests, 3719 pass, and 82 fail before this round. Round 27 adds 123 tests: 103 pass and 20 finding failures. The full-suite totals exactly equal that baseline plus this suite; the 82 pre-existing failures are unchanged.

## False CLEARs, grouped by root cause

### 1. Accepted abbreviation periods hide finite predicates - 13

| ID | Unsafe draft accepted | Safe approved source | Test line |
|---|---|---|---|
| RT27-A01 | `Dr. Holds, 80 seats.` | `Hall A holds 80 seats.` | `verifier/test/redteam27.test.ts:83` |
| RT27-A02 | `U.S. Holds, 80 seats.` | `U.S. Hall holds 80 seats.` | `verifier/test/redteam27.test.ts:84` |
| RT27-A03 | `Acme Inc. Holds, 80 seats.` | `Acme Inc. holds 80 seats.` | `verifier/test/redteam27.test.ts:85` |
| RT27-A04 | `Ravi Jr. Replaces, 80 seats.` | `Ravi holds 80 seats.` | `verifier/test/redteam27.test.ts:86` |
| RT27-A06 | `Nova Ltd. Provides, 80 seats.` | `Nova Ltd. holds 80 seats.` | `verifier/test/redteam27.test.ts:88` |
| RT27-A07 | `Asha replaces Dr. Supports Kiro.` | `Asha replaces Kiro.` | `verifier/test/redteam27.test.ts:89` |
| RT27-A08 | `Asha gives a badge to St. Gives Meena.` | `Asha gives a badge to Meena.` | `verifier/test/redteam27.test.ts:90` |
| RT27-A09 | `The workshop covers U.S. Supports Bedrock.` | `The workshop covers Bedrock.` | `verifier/test/redteam27.test.ts:91` |
| RT27-A10 | `Asha replaces Nova Ltd. Provides.` | `Asha replaces Nova Ltd.` | `verifier/test/redteam27.test.ts:92` |
| RT27-A11 | `The workshop covers Kiro Co. Covers.` | `The workshop covers Kiro Co.` | `verifier/test/redteam27.test.ts:93` |
| RT27-A12 | `Asha gives a badge to Dr. Supports Kiro.` | `Asha gives a badge to Kiro.` | `verifier/test/redteam27.test.ts:94` |
| RT27-B01 | `The organisers confirmed that Dr. Holds, 80 seats.` | `Hall A holds 80 seats.` | `verifier/test/redteam27.test.ts:131` |
| RT27-B06 | `Dr. Holds (80 seats).` | `Hall A holds 80 seats.` | `verifier/test/redteam27.test.ts:136` |

`abbreviationPeriods` accepts a title, initialism, or post-nominal token and rejects the following word only when `baseFormVerb` recognizes it at `verifier/src/pipeline.ts:916-930`. Finite relation forms do not satisfy that check at line 929. `maskDeclaredProper` then replaces every accepted period at `verifier/src/pipeline.ts:935-945`, before the sentence-terminator gate reads the masked text at `verifier/src/pipeline.ts:1669-1671`. Because the whole hostile form is an exact one-id proper alias, identity resolution maps it to the safe source entity after the boundary has disappeared.

**Required fix:** an abbreviation period inside a declared alias must remain visible whenever the following alias token is any predicate-shaped relation, status, modal, auxiliary, or command word, including finite forms. Apply this to every entity role. A declared alias must never turn text after a period into identity merely because the predicate is inflected rather than base form.

### 2. A malformed future-auxiliary chain is normalized into a valid one - 1

| ID | Unsafe draft accepted | Safe approved source | Test line |
|---|---|---|---|
| RT27-B10 | `Entry is going to will be free.` | `Entry is going to be free.` | `verifier/test/redteam27.test.ts:142` |

`licensedBe` examines only the nearest token before `be` at `verifier/src/pipeline.ts:821-832`; `will` is a listed licensor, so the earlier `going to` is ignored. Tense handling then consumes every matching future cue at `verifier/src/pipeline.ts:1853-1855`. Both `going to` and `will` disappear from residue, and the malformed draft receives the same future STATUS slots as the source.

**Required fix:** parse the complete auxiliary sequence between the subject and base-form `be` as one closed grammar. Permit exactly one finite modal/future chain, with approved negation or adverbs, and HOLD when a second modal or future construction appears. Cue consumption must consume only the single sequence that the grammar validated.

## False HOLDs

| ID | Correct post and identical approved source | Cause | Test line |
|---|---|---|---|
| RT27-R22 | `Entry will certainly be free.` | `licensedBe` checks the immediate predecessor, sees `certainly`, and reports `bare base-form be`. | `verifier/test/redteam27.test.ts:199` |
| RT27-R23 | `Entry may still be free.` | The ordinary adverb `still` separates the modal from `be`, so the same immediate-predecessor check fails. | `verifier/test/redteam27.test.ts:199` |
| RT27-R24 | `Entry cannot be free.` | `cannot` is not in `BE_LICENSORS`, even though it is already a negation cue and semantically licenses `be`. | `verifier/test/redteam27.test.ts:200` |
| RT27-R25 | `The policy requires that entry be free.` | The unrecognized mandative `that` frame reaches `tooComplex` and HOLDs before subjunctive `be` can be licensed. | `verifier/test/redteam27.test.ts:200` |
| RT27-R26 | `The organiser suggested that registration be open.` | The ordinary mandative report is rejected as `too_complex` before the `be` gate. | `verifier/test/redteam27.test.ts:201` |
| RT27-R27 | `It is essential that entry be free.` | The ordinary evaluative subjunctive is rejected as `too_complex` before the `be` gate. | `verifier/test/redteam27.test.ts:201` |

The first three causes are the closed immediate-predecessor list at `verifier/src/pipeline.ts:820-832`, enforced at `verifier/src/pipeline.ts:1694`. The last three hit the blanket `that`/subordinator/evaluative checks in `tooComplex` at `verifier/src/pipeline.ts:1107-1117`, invoked at `verifier/src/pipeline.ts:1642` before `licensedBe`.

**Required fix:** the positive `be` grammar must follow the governing auxiliary across a closed list of ordinary adverbs and treat `cannot` as `can` plus negation. Separately, recognize a closed mandative/subjunctive frame (`requires/suggested/essential that SUBJECT be STATUS`) and type the embedded assertion; do not broadly exempt arbitrary `that` clauses.

The other **44/50 realistic correct posts CLEARed**. They cover valid titles, initialisms, post-nominals in all entity roles, direct and negated modals, `going to be`, compact F3 with spacing variants, own-clause lexical corrections, all four known correction headings, trusted lifecycle correction, ordinary facts, links, dates, places, recipients and topic lists.

## Attacks that held

The other **58/72 attacks HOLDed**. The per-clause correction-marker change resisted report-prefix, condition and separate-framing contamination. The compact bracket split resisted empty, repeated, nested, trailing and source-direction forms. Base-form commands, questions, cross-event facts, link slash differences, numeric/date/place/object/recipient/topic mismatches, and most malformed modal chains also HOLDed.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, TypeScript compilation, AWS, AgentCore Gateway, network fetching, DNS resolution, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
