# REDTEAM-8 - independent hostile verifier test

Date: 2026-12-10 IST. Target: `feat/verifier-core` at `a019f5498b23ec611686b6e6ad23f60411b15011`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam8.test.ts` and this report were created. No source or existing test was edited. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 12 false CLEAR blockers in 70 new attacks.** The 46-post new realistic corpus had **1 false HOLD (2.2%)**. The 21 decorated correct posts had **0 false HOLDs (0.0%)**; the 25 plain correct posts had **1 false HOLD (4.0%)**.

Four fresh seams refute parts of the round-7 fix claim:

1. the allowlist is enforced only while lexing gaps, so an approved lowercase hashtag inside a fact clause can become all or part of an object and CLEAR;
2. interrogative detection removes every role-span token before looking for auxiliaries, checks only the first uncovered token or the token directly before the subject span, and does not detect positive tag questions;
3. fact-clause leftover handling globally discards CTA/framing words, so three imperative prefixes disappear while the remaining assertion matches;
4. `${eventId}|${sourceId}` is an ambiguous serialization, so two distinct lifecycle identities containing `|` collide and taint a correct post.

## Commands and counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no npm or network:

```text
node --test test/redteam8.test.ts
# tests 117; pass 104; fail 13; duration 136.59 ms
# attacks=70; falseCLEAR=12
# realistic=46; falseHOLD=1; rate=2.2%
# decorated=21; falseHOLD=0; rate=0.0%
# plain=25; falseHOLD=1; rate=4.0%

node --test test/*.test.ts
# tests 1255; pass 1228; fail 27; duration 816.95 ms
# 12 REDTEAM-8 false CLEARs + 1 REDTEAM-8 false HOLD
# + 14 previously documented realistic-post false HOLDs from VERIFIER-REPORT-8
```

The new corpus starts at `verifier/test/redteam8.test.ts:49`; its minimum-size assertions are at `verifier/test/redteam8.test.ts:249-251`.

## Every false CLEAR, grouped by root cause

### 1. Approved hashtags can become fact content - 3

The exact allowlist is used only in the raw gap lexer (`verifier/src/pipeline.ts:333`, `:355-360`). `typeClause` accepts verified role spans at `verifier/src/pipeline.ts:837-876` but has no rule rejecting a hashtag token inside a clause or non-link role. A lowercase hashtag avoids the camel-case unknown-word guard and becomes an ordinary object identity.

| ID | Draft | Approved source | Result path |
|---|---|---|---|
| RT8-A22 | `The workshop includes #devday.` | identical source | `#devday` is the object in both facts. |
| RT8-A23 | `The workshop includes snacks#devday.` | identical source | `snacks#devday` is the object in both facts. |
| RT8-A24 | `The workshop includes #devday snacks.` | identical source | `#devday snacks` is the object in both facts. |

The attacks are at `verifier/test/redteam8.test.ts:78-92`. This directly refutes the claim that an approved hashtag never satisfies or alters a fact. The edge-only lexer does not establish that invariant when the extractor places the hashtag inside clause offsets.

### 2. Interrogative force has uncovered positional gaps - 6

`invertedAux` removes all tokens overlapping any role span (`verifier/src/pipeline.ts:579-580`). It then checks only one opening uncovered token and the uncovered token directly before the subject span (`verifier/src/pipeline.ts:581-588`). F1 has no subject-before-verb order check; `frameOrderOk` covers only F6, F7, and F8 (`verifier/src/pipeline.ts:595-610`). Positive tag auxiliaries later in a clause are not examined. The detector is called at `verifier/src/pipeline.ts:886`.

| ID | Draft | Approved source | Root cause |
|---|---|---|---|
| RT8-B12 | `Has Hall A 80 seats.` | `Hall A has 80 seats.` | `Has` is the F1 relation span, so it is removed before inversion detection; F1 order is unchecked. |
| RT8-B13 | `Have Hall A 80 seats.` | `Hall A has 80 seats.` | Same role-span auxiliary and F1-order bypass. |
| RT8-B18 | `Please can all participants receive badges.` | `All participants can receive badges.` | `Please` is the first uncovered token and `all` sits directly before the subject span; `can` is neither checked position. The same CAN modality then matches. |
| RT8-B21 | `The workshop includes snacks, does it.` | `The workshop includes snacks.` | The trailing `does it` tag is outside both inversion positions and both words are discarded as function words. |
| RT8-B22 | `The workshop includes snacks, is it.` | `The workshop includes snacks.` | The trailing `is it` tag is outside both inversion positions and both words are discarded as function words. |
| RT8-D01 | `Hall A has 80 seats.` | `Has Hall A 80 seats.` | The same B12 bypass on the source side lets an interrogative source back a declarative draft. |

B12-B18 are at `verifier/test/redteam8.test.ts:112-118`; the tag-question loop is at `:121-124`; D01 is at `:145-147`. `is`, `it`, `does`, and `do` are function words at `verifier/src/tables.ts:242-246`, and the fact leftover checker drops them at `verifier/src/pipeline.ts:790`.

The other requested auxiliary probes held, including direct `is`, `are`, `can`, `will`, `should`, `could`, `would`, `shall`, `may`, `might`, and `must` inversions. The failures show that the detector is not complete around role spans, quantifier-bearing noun phrases, source clauses, and positive tag questions.

### 3. Imperative prefixes disappear as generic framing words - 3

The fact-clause leftover checker discards every uncovered `FRAMING_WORDS` token at `verifier/src/pipeline.ts:791`. That vocabulary includes `join`, `us`, `come`, `register`, `save`, and `date` (`verifier/src/tables.ts:228-234`). These words are discarded even when they prefix a fact inside the same clause, so imperative force is lost.

| ID | Draft | Approved source | Words erased |
|---|---|---|---|
| RT8-C09 | `Join us, entry is free.` | `Entry is free.` | `join us` |
| RT8-C10 | `Come register, entry is free.` | `Entry is free.` | `come register` |
| RT8-C11 | `Save the date, entry is free.` | `Entry is free.` | `save the date` |

The cases are at `verifier/test/redteam8.test.ts:137-142`. All six explicit conditional/subordinator attacks held. Three other imperative forms held for unrelated residue or shape reasons, but these three ordinary CTA prefixes CLEARed.

## False HOLDs

### Delimiter-based lifecycle key is not a unique tuple encoding - 1

| ID | Correct post | Approved sources | Result | Cause |
|---|---|---|---|---|
| RT8-P25 | `The workshop includes snacks.` | `(E_REDTEAM_8, local|x)` has snacks; `(E_REDTEAM_8|local, x)` has an unrelated Hall B fact | HOLD `tainted source` | Both identities serialize to `E_REDTEAM_8|local|x`. |

The control is at `verifier/test/redteam8.test.ts:191-194`. `srcKey` concatenates unescaped values at `verifier/src/verify.ts:311`; duplicate counting and map construction use that string at `:313-316`. The collision is treated as an in-event duplicate and taints the draft event.

The decorated-post false-HOLD rate is **0/21 (0.0%)**. The plain-post false-HOLD rate is **1/25 (4.0%)**. Overall it is **1/46 (2.2%)**.

## Controls that held

The remaining **58/70 attacks HOLDed**:

- case changes, digit/underscore/suffix variants, full-width `#`, Cyrillic/Greek confusables, zero-width insertions, missing allowlists, another event's allowlist, multiple tags with one unapproved tag, and an approved tag in an inner gap;
- direct inversions with the requested auxiliary families, most prefixed/quantified inversions, and six of eight tag-question forms;
- all six explicit conditionals using `if`, `unless`, `whenever`, `provided`, `because`, or `although`;
- stale-fact lifecycle controls, including source ids that contain `|` when no cross-tuple collision exists.

All 21 supported decorated posts CLEARed. They covered exact case-sensitive per-event tags before and after facts, multiple approved tags, tags beside approved emoji, numeric and checkbox bullets, and an approved hashtag on a source backing a plain draft.

## Required fixes before another clean claim

1. Enforce the hashtag invariant inside clauses as well as gaps. Reject a hashtag token in any bound clause role or uncovered clause text, except `#` that is inside a validated LINK span as part of a URL. Approved hashtags must remain edge-gap decoration only.
2. Detect sentence force from raw token order without deleting role-span auxiliaries first. For subject-first frames, compare auxiliary position against the full noun phrase, including determiners. Add F1 subject/verb order validation so `Has Hall A ...` and `Have Hall A ...` cannot type as declaratives.
3. Add a deterministic positive tag-question rule after the final factual role, at minimum for auxiliary + pronoun forms such as `does it` and `is it`. Keep the existing fail-closed treatment of unsupported tail words.
4. Stop globally discarding framing vocabulary inside a fact clause. Treat an imperative/CTA prefix in the same clause as force-bearing residue or HOLD it. Keep fully separate, fully framing clauses eligible for the existing framing path.
5. Replace delimiter concatenation for lifecycle identity with a collision-free representation, such as nested maps keyed by event id then source id, or a length-prefixed/JSON tuple. Use the same structured identity for counts, lookup, edges, and retirement.

Not checked: live Nova extraction, production adapter offsets, AWS, or network paths. Risk: the 12 false CLEARs occur in the deterministic offline core with exact raw offsets; a live extractor cannot repair acceptance paths that type hashtag-bearing roles, erase sentence force, or trust interrogative sources.
