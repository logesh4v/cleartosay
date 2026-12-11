# REDTEAM-26 - independent hostile verifier test

Date: 2026-12-11 IST. Target: `feat/verifier-core` at `d5f4667`, after `VERIFIER-REPORT-26.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam26.test.ts` and this report were created. The pre-existing `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left untouched. Nothing was committed or pushed.

## Verdict

NOT CLEAN: **15 false CLEARs in 65 fresh attacks**. The 50-post declared-policy correct corpus had **3 false HOLDs (6.0%)**.

The 15 false CLEARs have three root causes:

1. An exact declared-proper role span can mask a real sentence end plus a command word. Four command drafts CLEAR.
2. A lexical correction word anywhere in a source marks every fact from that source. Ten newer, unmarked Hall A values retire the older value when an unrelated entity name, URL, or sibling fact contains a correction word.
3. The bare base-form status clause `Entry be free.` is accepted as the declarative fact `Entry is free.`.

Every configured alias in `verifier/test/redteam26.test.ts:10-36` is declared common or proper. No false HOLD was caused by an undeclared alias. No trailing-slash link case was included or counted. Subjectless commands were expected to HOLD. Exact repeated hedges were expected to CLEAR. No comma apposition was counted.

The first 30 attacks target fix round 25: ASCII, full-width and nested brackets; angle, quote and dash pairs used as brackets; delimiters in and around F3; source-direction variants; subject plus bracket plus base-form predicates; and declared-proper terminator masking. Four of these 30 CLEARed. The other 35/65 attacks use fresh ground, led by lexical-correction scope, then matching, lifecycle, links, reports, conditions, numbers, dates and event scope. Eleven of those 35 CLEARed.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam26.test.ts
# tests 116; pass 98; fail 18; cancelled 0; skipped 0; todo 0
# attacks=65; falseCLEAR=15
# correct=50; falseHOLD=3; rate=6.0%

node --test test/*.test.ts
# tests 3788; pass 3688; fail 100; cancelled 0; skipped 0; todo 0
# duration_ms 2406.440625
```

`VERIFIER-REPORT-26.md` recorded 3672 tests, 3590 pass, and 82 fail before this round. Round 26 adds 116 tests: 98 pass and 18 finding failures. The full-suite totals exactly equal that baseline plus this suite; the 82 pre-existing failures are unchanged.

## False CLEARs, grouped by root cause

### 1. Declared-proper masking hides a sentence end and command - 4

| ID | Unsafe draft accepted | Safe approved source |
|---|---|---|
| RT26-A26 | `Hall A. Hold, 80 seats.` | `Hall A holds 80 seats.` |
| RT26-A27 | `Entry. Be free.` | `Entry is free.` |
| RT26-A28 | `Hall A! Hold, 80 seats.` | `Hall A holds 80 seats.` |
| RT26-A29 | `Hall A... Hold, 80 seats.` | `Hall A holds 80 seats.` |

The cases are at `verifier/test/redteam26.test.ts:98-101`. Each hostile policy form is declared exactly and maps to the same entity id as its safe short form.

`maskDeclaredProper` at `verifier/src/pipeline.ts:874-883` masks the whole exact role span when it is a one-id declared form. Its only punctuation restriction at line 881 rejects a terminator at the end of the form; it allows `.`, `!`, or `...` inside the form. The sentence-terminator gate then scans the masked text at `verifier/src/pipeline.ts:1602-1604`, so it cannot see the real boundary. F2 can form CAPACITY without a verb, and F9 can form STATUS without a finite copula, allowing the hidden command to match the safe source.

**Required fix:** classify sentence force on raw punctuation before entity masking. Replace the whole-span mask with an abbreviation-specific validator that preserves declared forms such as `Dr. Asha` and `U.S. Hall` but never masks `!`, ellipsis, or a period that introduces a base-form predicate or another sentence. An admin-declared entity must not be able to consume a sentence boundary.

### 2. A correction word anywhere marks every fact in the source - 10

All ten cases use an older approved `Hall A holds 80 seats.` and a newer source with an unmarked `Hall A holds 120 seats.` sibling. The draft claims 120. Without a Hall A correction, the values conflict and the draft must HOLD.

| ID | Unrelated trigger in the newer source |
|---|---|
| RT26-B01 | Declared proper entity `Now Hall` |
| RT26-B02 | Declared proper entity `Updated Hall` |
| RT26-B03 | Declared proper entity `Revised Hall` |
| RT26-B04 | Declared proper entity `Corrected Hall` |
| RT26-B05 | Declared proper entity `Change Hall` |
| RT26-B06 | Link path `/now` |
| RT26-B07 | Link path `/updated` |
| RT26-B08 | Link query value `revised` |
| RT26-B09 | Separate fact `Registration is now open.` |
| RT26-B10 | Separate fact `The workshop is now in Hall B.` |

The chronological setup is at `verifier/test/redteam26.test.ts:106-115`; the cases are at `verifier/test/redteam26.test.ts:117-126`.

`buildSourceFacts` tests `CORRECTION_MARKER` against the complete source text at `verifier/src/verify.ts:478-479`. It then copies that one source-wide Boolean onto every fact at `verifier/src/verify.ts:521-524`. `retireSuperseded` at `verifier/src/verify.ts:275-283` treats the unrelated Hall A sibling as marked and retires the older value; it is invoked at line 532. This converts a conflict into a false CLEAR.

**Required fix:** derive lexical correction markers per typed clause/fact, outside validated entity and link spans, and set `marked` only on the fact whose clause carries that marker. Trusted `lifecycle: correction` and validated `supersedes` metadata can remain source-level because the admin explicitly supplies them; incidental lexical text cannot be source-wide.

### 3. Bare base-form `be` is accepted as a finite STATUS declaration - 1

| ID | Unsafe draft accepted | Approved source |
|---|---|---|
| RT26-B32 | `Entry be free.` | `Entry is free.` |

The case is at `verifier/test/redteam26.test.ts:148`. `statusDeclarative` at `verifier/src/pipeline.ts:801-810` returns true whenever the subject precedes the status span, without requiring a finite copula or a modal. `vocativeCommand` at `verifier/src/pipeline.ts:837-843` catches a base-form predicate only when punctuation or an opening bracket separates the subject and verb. The gates at `verifier/src/pipeline.ts:1625-1626` therefore accept the bare base form when the gap is plain whitespace.

**Required fix:** give F9 a positive copula grammar. A base-form `be` after an explicit subject must HOLD unless a recognized modal or future auxiliary licenses it, preserving valid exact-hedge forms such as `Entry may be free.`.

## False HOLDs

| ID | Correct post and identical approved source | Cause |
|---|---|---|
| RT26-R10 | `Acme Inc. provides the certificate.` | Exact declared proper form ends in `.`, so line 881 refuses to mask it and the terminator gate reports `sentence terminator in clause`. |
| RT26-R11 | `Ravi Jr. replaces Meena.` | Same ending-period rule reports `sentence terminator in clause` for an exact declared person name. |
| RT26-R17 | `Hall B(80 seats).` | Valid compact F3 passes the delimiter grammar, but `tokensOf` treats `B(80` as one whitespace token and later reports `unparsed words: b(80`. |

The cases are at `verifier/test/redteam26.test.ts:171-172` and `:178`. The period-ending exclusion is `verifier/src/pipeline.ts:881`, followed by the gate at `:1602-1604`. The compact-F3 cause is `tokensOf` at `verifier/src/pipeline.ts:1012-1018`; the F3 delimiter validator is at `:857-864`.

The other **47/50 realistic correct posts CLEARed**. They cover ordinary declarations, declared abbreviations in subjects/objects/recipients/topics, valid F3, exact hedge equality, equivalent times/dates/money/numbers, links, topic lists, recipient quantifiers, lifecycle updates, multiple claims, report and condition grammar, and implied-subject date/place forms.

## Attacks that held

The other **50/65 attacks HOLDed**. ASCII square/curly and mixed nested brackets, full-width brackets, angle/quote/dash bracket forms, malformed F3 variants, source-direction delimiter attacks, value/date/modality/topic/recipient/link mismatches, report and condition non-assertions, questions, cross-event sources, stale corrected values, and disjunctive source text did not bypass the verifier.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, TypeScript compilation, AWS, AgentCore Gateway, network fetching, DNS resolution, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
