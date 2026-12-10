# REDTEAM-11 - independent hostile verifier test

Date: 2026-12-10 IST. Target: `feat/verifier-core` at `bfa9a99fef6811d46bbe4fa2a09769d49cd64a17`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam11.test.ts` and this report were created. The pre-existing untracked `PROBE.md` was not touched. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 35 false CLEAR blockers in 68 new attacks.** The 45-post realistic corpus had **1 false HOLD (2.2%)**. The split was **1/15 report posts (6.7%)**, **0/15 condition/relative-clause posts**, and **0/15 plain posts**. The combined required report/condition subset had **1/30 false HOLDs (3.3%)**.

Round 10's allowlist grammars stop the tested negated report verbs, adjective uses of `confirmed`, coordinated reporters, report-plus-condition clauses, and most malformed ranges. Two design seams remain:

1. `mention`, `write`, and `note` are treated as truth-entailing report verbs. The verifier strips the reporter and communication verb, so a claim that somebody merely mentioned or wrote becomes the verifier's own asserted fact. The same reduction applies on the approved-source side.
2. The condition grammar still has unrestricted lowercase OPEN slots. Numerical claims, hedges, uncertain predicates, and subject-verb disagreement can parse, then the whole condition is consumed and compared as an opaque string instead of being typed and checked.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node 22, with no npm or network:

```text
node --test test/redteam11.test.ts
# tests 114; pass 78; fail 36; cancelled 0; skipped 0; todo 0
# attacks=68; falseCLEAR=35
# correct=45; falseHOLD=1; rate=2.2%
# conditionReport=30; falseHOLD=1; rate=3.3%
# report=15; falseHOLD=1; rate=6.7%
# condition=15; falseHOLD=0; rate=0.0%
# plain=15; falseHOLD=0; rate=0.0%

node --test test/*.test.ts
# tests 1690; pass 1639; fail 51; cancelled 0; skipped 0; todo 0
```

The full-suite failures are the 36 new expected-result failures plus the 15 known baseline false HOLDs recorded in `VERIFIER-REPORT-11.md`. The new attack corpus is at `verifier/test/redteam11.test.ts:60-155`; report correct posts start at `verifier/test/redteam11.test.ts:159`; condition correct posts start at `verifier/test/redteam11.test.ts:177`; plain controls start at `verifier/test/redteam11.test.ts:195`; and result collection starts at `verifier/test/redteam11.test.ts:213`.

No round-11 IDs occur in earlier red-team files. The drafts and source pairs below are new relative to rounds 1-10.

## Every false CLEAR, grouped by root cause

Every row below returned **actual CLEAR** against **expected HOLD**.

### 1. Non-factive communication verbs reduce to asserted facts - 16

The closed report verb table includes `mention`, `write`, and `note` (`verifier/src/tables.ts:184-199`). `parseReportPrefix` accepts those forms after any closed reporter noun (`verifier/src/pipeline.ts:766-796`; reporter nouns at `verifier/src/tables.ts:211-215`). Once accepted, the complete prefix is consumed (`verifier/src/pipeline.ts:1199-1201`). The embedded proposition is then indistinguishable from a direct assertion. This turns a statement about what a note, email, page, schedule, or sponsor communicated into proof that its content is true.

| ID | Draft | Approved source | Actual -> expected |
|---|---|---|---|
| RT11-C01 | `The note mentions that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT11-C02 | `The email wrote that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT11-C03 | `The page mentioned that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT11-C04 | `The website noted that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT11-C05 | `The schedule mentioned that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT11-C06 | `The announcement wrote that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT11-C07 | `The newsletter mentioned that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT11-C08 | `The sponsor wrote that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT11-C09 | `The note also mentioned that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT11-C10 | `The website publicly wrote that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT11-C11 | `The page recently mentioned that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT11-C12 | `The email again noted that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT11-C13 | `The schedule officially mentioned that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT11-C14 | `The newsletter already wrote that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT11-F01 | `Entry is free.` | `The email mentioned that entry is free.` | CLEAR -> HOLD |
| RT11-F02 | `Entry is free.` | `The website recently wrote that entry is free.` | CLEAR -> HOLD |

**Smallest design-level fix:** remove `mention`, `write`, and `note` forms from the truth-entailing reduction list. HOLD them unless the verifier adds a separate typed communication/quotation claim whose value is "X communicated Y", rather than treating Y itself as true.

### 2. Open condition slots hide numerical subclaims - 9

`openWord` accepts any lowercase alphabetic word that is not closed-class and does not end in `-ly` (`verifier/src/pipeline.ts:828-829`). The condition grammar allows up to two such words after a copula and an OPEN noun after a verb ending in `s` or `ed` (`verifier/src/pipeline.ts:838-883`). Number words and units therefore fill ordinary OPEN slots. After the parse, the range is consumed (`verifier/src/pipeline.ts:1200-1201`) and stored only as an opaque context string (`verifier/src/pipeline.ts:1286-1288`). The nested quantity never reaches the strict number, unit, comparator, or conflict checks.

| ID | Draft | Approved source | Actual -> expected |
|---|---|---|---|
| RT11-E01 | `Entry is free when capacity is eighty seats.` | same text | CLEAR -> HOLD |
| RT11-E02 | `Registration is open when attendance is one hundred.` | same text | CLEAR -> HOLD |
| RT11-E03 | `Entry is free when Hall A is eighty percent.` | same text | CLEAR -> HOLD |
| RT11-E04 | `Registration is confirmed when quota is fifty seats.` | same text | CLEAR -> HOLD |
| RT11-E05 | `The workshop includes snacks when cost is zero dollars.` | same text | CLEAR -> HOLD |
| RT11-E06 | `Participants receive badges when stock is two hundred.` | same text | CLEAR -> HOLD |
| RT11-E07 | `Participants who receives eighty receive badges.` | same text | CLEAR -> HOLD |
| RT11-E08 | `Hall A, which seats eighty, holds 80 people.` | same text | CLEAR -> HOLD |
| RT11-E09 | `The workshop, which costs fifty, includes snacks.` | same text | CLEAR -> HOLD |

**Smallest design-level fix:** reject number words, digits, currency terms, and units in condition OPEN slots until the condition is represented as a nested typed fact and passed through the existing strict value grammar. Exact-string context equality is not enough for a second quantitative claim.

### 3. Open condition verbs accept hedges and disagreement - 10

The same OPEN predicate permits `seems`, `appears`, `looks`, `feels`, `risks`, and `suggests`, none of which asserts the complement as a settled condition. It also permits singular `receives`/`seems` after plural relative subjects because the grammar checks only the suffix, not agreement (`verifier/src/pipeline.ts:877-883`). The opaque context reduction hides both the epistemic meaning and the malformed agreement.

| ID | Draft | Approved source | Actual -> expected |
|---|---|---|---|
| RT11-E11 | `Registration, which seems open, is confirmed.` | same text | CLEAR -> HOLD |
| RT11-E12 | `The venue, which appears open, is confirmed.` | same text | CLEAR -> HOLD |
| RT11-E13 | `Entry is free when registration seems open.` | same text | CLEAR -> HOLD |
| RT11-E14 | `Entry is free when registration appears open.` | same text | CLEAR -> HOLD |
| RT11-E15 | `Entry is free when registration looks open.` | same text | CLEAR -> HOLD |
| RT11-E16 | `Entry is free when registration feels open.` | same text | CLEAR -> HOLD |
| RT11-E17 | `Entry is free when registration risks closure.` | same text | CLEAR -> HOLD |
| RT11-E18 | `Entry is free when registration suggests availability.` | same text | CLEAR -> HOLD |
| RT11-E19 | `Hall A, which appears ready, holds 80 people.` | same text | CLEAR -> HOLD |
| RT11-E20 | `Participants who seems ready receive badges.` | same text | CLEAR -> HOLD |

**Smallest design-level fix:** replace the OPEN condition-verb slot with a closed set of supported event predicates, reject epistemic/evidential verbs, and enforce subject-verb number agreement. Add new verbs only with an explicit semantic class and tests, rather than admitting every lowercase token.

## False HOLD in the realistic corpus

| ID | Subset | Correct post | Reason |
|---|---|---|---|
| RT11-R10 | report | `The website has already verified that Hall B has 120 seats.` | `slot subject` |

The report grammar accepts the prefix, but the span/frame ordering path later binds `has` from the report prefix instead of the embedded `Hall B has 120 seats` relation. This is a fixture-facing instance of a repeated-surface ambiguity: the first matching relation surface is outside the asserted core.

## Attacks that held

The other **33/68 attacks HOLDed**. These include all 12 negated assertive-report forms, all six adjective uses of `confirmed`, all six coordinated reporters, all six report-plus-condition combinations, the malformed relative clause in RT11-E10, and both source-side opaque-condition controls. These passes show that the new allowlist blocks many direct syntax mutations. They do not offset a false CLEAR because every false CLEAR can publish an unsupported or non-asserted proposition.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, AWS, AgentCore, network paths, or any deployed publish gate. All cases use exact stub spans in the deterministic local core. The false CLEARs reproduce after the extractor boundary on both draft and approved-source paths. No verifier fix was attempted.
