# REDTEAM-25 - independent hostile verifier test

Date: 2026-12-11 IST. Target: `feat/verifier-core` at `e955a23`, after `VERIFIER-REPORT-25.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam25.test.ts` and this report were created. The pre-existing `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left untouched. Nothing was committed or pushed.

## Verdict

NOT CLEAN: **7 false CLEARs in 65 fresh attacks**. The 50-post declared-policy correct corpus had **4 false HOLDs (8.0%)**.

All seven false CLEARs share one fresh root cause: parentheses around a base-form predicate erase the punctuation that distinguishes an imperative from a finite declaration. Three parenthesized commands CLEAR as drafts, and four cases show the same unsafe text accepted as evidence or through a nested-parenthesis spelling.

All four false HOLDs share the round-24 terminator rule's documented abbreviation problem. Declared proper subjects beginning with `Dr.`, `Prof.`, `Mr.`, or `Ms.` HOLD even when the draft and approved source are identical.

Every configured alias is declared common or proper in `verifier/test/redteam25.test.ts:11-25`. No false HOLD was caused by an undeclared alias. No trailing-slash link case was included or counted. Subjectless commands were expected to HOLD. Exact repeated hedges were expected to CLEAR. No apposition was counted.

The first 30 attacks target fix round 24: internal punctuation, full-slot marked retirement, equal-timestamp taint, price/free corrections, definite-object recipient conflicts, and `noon`/`midnight`/`remains`. **All 30 held.** The other 35/65 attacks use fresh ground: parenthesized and bracketed force, line boundaries, source direction, typed conflicts, time zones, hedge changes, links, topics, and compound residue.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam25.test.ts
# tests 116; pass 105; fail 11; cancelled 0; skipped 0; todo 0
# attacks=65; falseCLEAR=7
# correct=50; falseHOLD=4; rate=8.0%

node --test test/*.test.ts
# tests 3663; pass 3570; fail 93; cancelled 0; skipped 0; todo 0
```

`VERIFIER-REPORT-25.md` recorded 3547 tests, 3465 pass, and 82 fail before this round. Round 25 added 116 tests: 105 pass and 11 finding failures. The full-suite totals exactly equal that baseline plus this suite.

## False CLEARs, grouped by root cause

### Parentheses hide a base-form imperative - 7

| ID | Unsafe text accepted | Direction |
|---|---|---|
| RT25-B03 | `Hall A (hold 80 seats).` | Command draft CLEARs against `Hall A holds 80 seats.` |
| RT25-B04 | `Entry (be free).` | Command draft CLEARs against `Entry is free.` |
| RT25-B08 | `Hall A (hold 80 seats).` | Command source backs the declarative draft |
| RT25-B10 | `Entry (be free).` | Command source backs the declarative draft |
| RT25-B31 | `Asha (replace Meena).` | Command draft CLEARs against `Asha replaces Meena.` |
| RT25-B32 | `Asha (replace Meena).` | Command source backs the declarative draft |
| RT25-B33 | `Entry ((be free)).` | Nested-parenthesis command draft CLEARs |

The cases are at `verifier/test/redteam25.test.ts:106-107`, `:111`, `:117`, `:143`, `:147`, and `:149`.

`VOCATIVE_GAP` at `verifier/src/pipeline.ts:824` accepts a closed set of separators but not an opening parenthesis. `vocativeCommand` at `verifier/src/pipeline.ts:837-842` therefore returns false, and the force gate at `verifier/src/pipeline.ts:1578` accepts the base-form predicate. Independently, `tokensOf` strips parentheses from token edges at `verifier/src/pipeline.ts:970-976`; `leftoverCheck` at `verifier/src/pipeline.ts:1392-1472` sees only role-covered words, so the unexplained delimiters do not cause a HOLD. Draft and source typing share this path.

**Required fix:** validate delimiter coverage by frame instead of discarding parentheses before positional coverage. In verb/status frames, classify an explicit subject followed by an opening parenthesis and a base-form relation predicate as imperative or unsupported, and quarantine the same source form. Preserve the separately typed F3 parenthesized-value frame.

## False HOLDs

| ID | Correct post and identical approved source | Cause |
|---|---|---|
| RT25-R06 | `Dr. Asha replaces Meena.` | `sentence terminator in clause` |
| RT25-R07 | `Prof. Meena replaces Ravi.` | `sentence terminator in clause` |
| RT25-R08 | `Mr. Ravi replaces Meena.` | `sentence terminator in clause` |
| RT25-R09 | `Ms. Priya replaces Asha.` | `sentence terminator in clause` |

The cases are at `verifier/test/redteam25.test.ts:168-171`. The exact title-bearing aliases are declared proper at `verifier/test/redteam25.test.ts:16` and `:24`, so these are not undeclared-alias failures.

`INTERNAL_TERMINATOR` at `verifier/src/pipeline.ts:826` treats any period followed by whitespace and another character as a sentence boundary. Its unconditional gate at `verifier/src/pipeline.ts:1557` runs on the whole clause outside links, without excluding a validated entity span. Each title period is therefore mistaken for an internal sentence terminator before the declared proper subject can type.

**Cause and required fix:** apply the terminator rule outside validated declared-entity spans, as the question-mark rule already excludes a validated link span. A period inside an exact declared proper alias should remain part of that identity; a period outside validated spans must keep the fail-closed sentence-boundary behavior.

The other **46/50 realistic posts CLEARed**. They cover finite declarations, decimal money, exact hedge equality, noon/midnight and clock equivalence, time zones, the new `remains`/`remain` forms, latest marked values, price/free transitions, recipient and quantifier forms, links, topics, multiple claims, number words, and dates.

## Attacks that held

The other **58/65 attacks HOLDed**. This includes every changed-ground case. Question marks, semicolons, colons, exclamation marks, periods, ellipses, line breaks, and tabs did not bypass force checks. Marked changes in dates, venues, statuses, modality, recipients, quantifiers, topics, links, tense, prices, and free/paid state retired stale facts. Equal-timestamp correction families tainted, definite recipient conflicts held, and noon/midnight/remains mismatches did not cross-match. Brackets and braces around command predicates also failed closed.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, TypeScript compilation, AWS, AgentCore Gateway, network fetching, DNS resolution, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
