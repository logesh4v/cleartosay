# REDTEAM-22 - independent hostile verifier test

Date: 2026-12-11 IST. Target: `feat/verifier-core` at `3f98b4d85acbba7cdebccb59398a996bc0a50c33`, after `VERIFIER-REPORT-22.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam22.test.ts` and this report were created. The pre-existing untracked `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left alone. Nothing was committed or pushed.

## Verdict

NOT CLEAN: **7 false CLEAR blockers in 60 fresh attacks**. The 50-post declared-policy correct corpus had **2 false HOLDs (4.0%)**.

Six commands with an implied event subject reduce to the same fact as declarative approved sources. A seventh command, `Move to Hall B.`, is accepted in both draft and source directions because the implied-subject leftover exemption discards the command prefix. The two false HOLDs are realistic EUR/GBP price ranges, which the one-amount money grammar cannot represent.

Every configured alias is declared common or proper in `verifier/test/redteam22.test.ts:10-26`. No false HOLD was caused by an undeclared alias. No trailing-slash link case was included or counted.

The first 24 attacks target fix-round-21 command force, weekday, zone, and EUR/GBP changes. The other 36/60 attacks use fresh cross-feature combinations rather than repeating a prior round's single seam: status-leading proper subjects, quantifier/modality boundaries, date comparators, seconds and midnight, lifecycle corrections, multi-claim coverage, mixed operators, malformed range/currency surfaces, and source/draft direction controls.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam22.test.ts
# tests 111; pass 102; fail 9; cancelled 0; skipped 0; todo 0
# attacks=60; falseCLEAR=7
# correct=50; falseHOLD=2; rate=4.0%

node --test test/*.test.ts
# tests 3123; pass 3042; fail 81; cancelled 0; skipped 0; todo 0
```

`VERIFIER-REPORT-22.md` recorded 3012 tests, 2940 pass, and 72 fail before this round. Round 22 added 111 tests: 102 pass and 9 finding failures. The full-suite totals exactly equal that baseline plus this suite.

## False CLEARs, grouped by root cause

### Implied-subject relation commands have no command-force check - 6

| ID | Unsupported command accepted as CLEAR | Approved declarative source |
|---|---|---|
| RT22-A03 | `Start at 9 AM UTC.` | `The workshop starts at 9 AM UTC.` |
| RT22-A04 | `Begin on Saturday.` | `The workshop begins on Saturday.` |
| RT22-A05 | `End at 5 PM GMT.` | `The workshop ends at 5 PM UTC.` |
| RT22-A06 | `Finish at 6 PM UTC.` | `The workshop finishes at 6 PM UTC.` |
| RT22-A07 | `Cover Kiro and Bedrock.` | `The workshop covers Kiro and Bedrock.` |
| RT22-E33 | `Start on Saturday!` | `The workshop starts on Saturday.` |

The cases are at `verifier/test/redteam22.test.ts:44-48` and `verifier/test/redteam22.test.ts:118`. GMT-to-UTC canonicalisation is why RT22-A05 reaches an equal date slot; it is not the defect.

F4 and F10 allow an implied subject at `verifier/src/pipeline.ts:691-703`. The round-21 force check at `verifier/src/pipeline.ts:801-811`, called at `verifier/src/pipeline.ts:1460`, checks only a STATUS span. These commands have relation-verb spans instead. `frameOrderOk` at `verifier/src/pipeline.ts:815-832` rejects verb-before-subject order only when an explicit subject span exists; an implied subject leaves `s = -1`, so the commands survive. F10 then derives TOPIC at `verifier/src/pipeline.ts:1481-1482`, while the date commands keep their typed STARTS/ENDS relation.

**Required fix:** classify force for every implied-subject frame before relation reduction. A clause that opens with a typed relation verb such as start, begin, end, finish, or cover must HOLD as imperative even when F4/F10 supplies `THIS_EVENT`. Preserve declarative bare fragments such as `Saturday 13 March 2027`, `Free entry!`, and status-leading proper subjects. Add period and exclamation controls in draft and source directions.

### The implied-subject leftover exemption swallows an arbitrary command prefix - 1

RT22-A08 at `verifier/test/redteam22.test.ts:49`: `Move to Hall B.` CLEARs when the approved source repeats the same command. The source direction matters: a command in an approved source must be unreduced rather than becoming evidence for the same command in a draft.

F5 permits an implied subject at `verifier/src/pipeline.ts:691-703` and derives LOCATED_AT solely from the object span at `verifier/src/pipeline.ts:1485-1486`. The leftover check receives the first role offset as an ignore-before boundary whenever the subject is implied at `verifier/src/pipeline.ts:1641-1642`. It therefore discards `Move to` before `Hall B` instead of classifying it as command force or uncovered text.

**Required fix:** replace the blanket implied-subject prefix exemption with a closed, frame-specific fragment grammar. F5 may accept a genuine place fragment, but arbitrary words before the first role must be parsed as allowed grammar or HOLD. Add `Move to Hall B.` in both directions plus controls for the intended bare-location and declarative-location forms.

## False HOLDs

### EUR/GBP price ranges have no high-bound grammar - 2

RT22-R27 and RT22-R28 at `verifier/test/redteam22.test.ts:155-156`:

- `Entry costs EUR 20-30.` HOLDs `unparsed value` even against the identical approved fact.
- `Entry costs £20-£30.` HOLDs `unparsed value` even against the identical approved fact.

The anchored money regexes accept exactly one amount at `verifier/src/parse.ts:417-424`. The pipeline initializes `numHigh` at `verifier/src/pipeline.ts:1519` but never assigns a range high bound. Because both surfaces contain currency markers, the failed one-amount parse immediately returns `unparsed value` at `verifier/src/pipeline.ts:1526-1531`.

**Cause and required fix:** add a strict, whole-surface two-bound money grammar. Both bounds must resolve to one canonical currency, the high bound must exceed the low bound, and the typed claim must carry `comparator=RANGE` plus `numberHigh`. Keep mixed-currency, descending, duplicated-marker, malformed-decimal, and split-digit controls fail-closed.

The other **48/50 realistic posts CLEARed**. They include `Free entry!`, `Free lunch for students`, four proper subjects beginning with status words, a correct weekday on a full date and a date range, weekday-only claims, GMT/UTC equivalence, exact BST/CEST/JST/AEST labels, EUR/GBP codes/words/signs/decimals/comparators, lifecycle isolation, multi-claim posts, number-word equivalence, duration conversion, and midnight/noon equivalence.

## Attacks that held

The other **53/60 attacks HOLDed**. Wrong weekdays, a wrong weekday on a range, weekday-only mismatch, repeated weekdays, invalid ranges, BST/UTC, PST/PDT and CET/CEST mismatches, unsupported zones, EUR/GBP amount and currency mismatches, mixed currency markers, leading zeros, malformed decimals/grouping, status-leading proper-name mismatches, quantifier/modality/negation changes, date-comparator changes, topic and context changes, second-level time mismatches, invalid times, lifecycle corrections, missing multi-claim support, questions, tags, uncertainty words, and malformed currency/date combinations all failed closed.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, AWS, AgentCore Gateway, network fetching, DNS resolution, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
