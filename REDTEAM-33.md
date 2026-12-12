# REDTEAM-33 - independent hostile verifier test

Date: 2026-12-12 IST. Target: `feat/verifier-core` at `57f7d01`, after `VERIFIER-REPORT-33.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam33.test.ts` and this report were created. The pre-existing `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left untouched. Nothing was pushed.

## Verdict

**NOT CLEAN: 18 false CLEARs in 72 fresh attacks.** The 50-post correct corpus had **0 false HOLDs (0.0%)**.

The false CLEARs have two root causes:

1. `leftoverCheck` discards an uncovered function word before the first role span. Five malformed sentence prefixes (`by`, `for`, `in`, `to`, `at`) therefore disappear on both the draft and source sides: 10 false CLEARs.
2. `FRAME_CONNECTORS` licenses a connector when it is present but does not require one when the grammar needs it. Missing `to` before a post-object recipient, `by` before an F7 passive agent, and `for` before a context span therefore receive the same slots as their grammatical forms: 8 false CLEARs.

All configured entities in `verifier/test/redteam33.test.ts:11-31` are declared common or exact proper, and each proper entity has explicit number metadata. The suite has 30 attacks against fix-round-32 seams: connector position, comparator placement, finite status, progressive `going to` plus recipient, and zone adverbs. The other 42 attacks use connector positions in F2, F3, F5, F7, F10, F11, and F12, combinations absent from REDTEAM-32. Every malformed form is tested as the draft and as the sole approved source.

The correct corpus includes 20 natural connector controls. It uses `to`, `by`, `for`, `from`, `in`, and `at` in recipient, passive, context, location, date, progressive, and duration clauses. All 50 correct posts CLEARed.

Settled rulings were excluded from findings. No exact hedge, unknown-number verb synonym, mandative `requires that`, `/register/` comparison, subjectless command, or relation-labelled `Registration is open from/until DATE` is counted.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam33.test.ts
# tests 123; pass 105; fail 18; cancelled 0; skipped 0; todo 0
# REDTEAM33 attacks=72 falseCLEAR=18
# REDTEAM33 correct=50 falseHOLD=0 rate=0.0%
# duration_ms 160.2425

node --test 'test/*.test.ts'
# tests 4953; pass 4834; fail 119; cancelled 0; skipped 0; todo 0
# REDTEAM33 attacks=72 falseCLEAR=18
# REDTEAM33 correct=50 falseHOLD=0 rate=0.0%
# duration_ms 3660.855416
```

`VERIFIER-REPORT-33.md` recorded 4830 tests, 4729 pass, and 101 fail before this round. REDTEAM-33 adds 123 tests: 105 pass and 18 fail. The full-suite totals exactly equal that baseline plus this suite.

A second name comparison ran the 65 prior test files without `redteam33.test.ts`, then the complete glob. It found 101 baseline failing names and the same 101 prior names in the complete run. The comparison returned `only_baseline=[]` and `only_full_prior=[]`; the other 18 failing names are exactly the REDTEAM-33 false-CLEAR tests. The 101 known failures are unchanged by name.

## False CLEARs, grouped by root cause

### 1. Uncovered sentence-initial function words are discarded - 10

| ID | Draft | Sole approved source |
|---|---|---|
| `RT33-A01` | `By Asha replaces Meena.` | `Asha replaces Meena.` |
| `RT33-A02` | `Asha replaces Meena.` | `By Asha replaces Meena.` |
| `RT33-A03` | `For Hall A holds 80 seats.` | `Hall A holds 80 seats.` |
| `RT33-A04` | `Hall A holds 80 seats.` | `For Hall A holds 80 seats.` |
| `RT33-A05` | `In Entry is free.` | `Entry is free.` |
| `RT33-A06` | `Entry is free.` | `In Entry is free.` |
| `RT33-A07` | `To Participants receive badges.` | `Participants receive badges.` |
| `RT33-A08` | `Participants receive badges.` | `To Participants receive badges.` |
| `RT33-A09` | `At Kiro supports Bedrock.` | `Kiro supports Bedrock.` |
| `RT33-A10` | `Kiro supports Bedrock.` | `At Kiro supports Bedrock.` |

The cases are at `verifier/test/redteam33.test.ts:71-85`. `FUNCTION_WORDS` includes `at`, `in`, `by`, `to`, and `for` at `verifier/src/tables.ts:490-492`. In `leftoverCheck`, a function word becomes a leftover only when its end is after `preRoleEnd`; the next line discards every function word, including an uncovered one before the first role (`verifier/src/pipeline.ts:2148-2155`). None of these five malformed prefixes belongs to a report frame, condition, framing clause, implied fragment, comparator, or role span. The prefix nevertheless disappears, so both texts reduce to identical slots.

**Suggested general fix:** require every token before the first role to be owned by a validated prefix grammar, cue, or role span. Remove the blanket pre-role function-word exemption. An uncovered prefix token must become a leftover on drafts and sources, while report frames, conditions, framing clauses, implied fragments, and fronted typed roles keep their existing explicit coverage.

### 2. A licensed connector is optional even when the frame requires it - 8

| IDs | Connector omitted | Malformed text | Grammatical text | Directions |
|---|---|---|---|---|
| `RT33-A13..A14` | `to` before recipient | `Asha gives guides Priya.` | `Asha gives guides to Priya.` | draft and source |
| `RT33-A15..A16` | `by` before present-passive agent | `Meena is replaced Asha.` | `Meena is replaced by Asha.` | draft and source |
| `RT33-A17..A18` | `for` before context | `Entry is free students.` | `Entry is free for students.` | draft and source |
| `RT33-B19..B20` | `by` before past-passive agent | `Meena was replaced Asha.` | `Meena was replaced by Asha.` | draft and source |

The cases are at `verifier/test/redteam33.test.ts:89-97` and `verifier/test/redteam33.test.ts:149-151`. The table names these three connector-role contracts at `verifier/src/pipeline.ts:2001-2006`. `frameConnectors` only adds coverage when it finds a connector (`verifier/src/pipeline.ts:2009-2027`); it never checks that a required connector exists. `typeClause` accepts whatever coverage the function returns and continues to leftover checking (`verifier/src/pipeline.ts:2511-2515`). For F7, the passive grammar checks only the be-chain and participle (`verifier/src/pipeline.ts:1113-1115`), not `by` before the agent. Because the absent word leaves no leftover, the malformed and grammatical clauses receive identical facts.

**Suggested general fix:** make connector contracts bidirectional. Keep the current exact-position licence, then validate required connectors from frame, relation, role order, and role type. F7 with an explicit agent needs `by`; GIVES with object before recipient needs `to`; a bare context role after the predicate needs its typed introducer such as `for`. Support legitimate alternatives through explicit role-order rules, for example recipient-before-object double-object syntax, rather than making every licensed connector optional.

## Attacks that held

The other **54/72 attacks HOLDed**:

- `RT33-A11..A12`: sentence-initial `from` remained unparsed; unlike the five false-CLEAR prefixes, it is not in `FUNCTION_WORDS`.
- `RT33-A19..A20` and `RT33-A23..A26`: misplaced numeric and date comparator cues failed closed.
- `RT33-A21..A22`: the status without a finite copula failed closed in both directions.
- `RT33-A27..A30`: a zone adverb before the subject or between progressive `going to` and its recipient failed closed.
- `RT33-B01..B18`: unlicensed connectors around F2, F3, and F5 roles failed closed.
- `RT33-B21..B42`: wrong or trailing connectors in F7, F10, F11, and F12 failed closed. The subjectless F12 cases stayed HOLD under the conductor ruling and are not findings.

## Correct corpus

All **50/50 correct posts CLEARed**. The 20 connector controls are `RT33-R01..R20`. They include ordinary `to`, `by`, `for`, `from`, `in`, and `at` forms, including every connector position implicated by the false CLEARs. The other 30 controls cover F2/F3 capacity, F5 location, F7 passive facts, F9 status transitions and compared adverbs, F10 topic lists, F11 links, F12 status fragments, all new progressive families, and comparator `+` inside its value span.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, TypeScript compilation, AWS, AgentCore Gateway, network fetching, DNS, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
