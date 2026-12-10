# REDTEAM-10 - independent hostile verifier test

Date: 2026-12-10 IST. Target: `feat/verifier-core` at `c042e7a9c6a375da60e916e1481673199430a223`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam10.test.ts` and this report were created. No source, fixture, or existing test was edited. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 51 false CLEAR blockers in 101 new attacks.** The 45-post new realistic corpus had **12 false HOLDs (26.7%)**. All 12 came from the required condition/report subset: **9/12 report posts (75.0%)** and **3/12 condition posts (25.0%)**, or **12/24 combined (50.0%)**. The 21 plain controls had **0 false HOLDs**.

Round 9 closed the exact request and inversion forms it targeted, but its replacement classifiers still infer grammar from closed token lists. Two design seams remain:

1. a report prefix treats every non-blocked token before the final allowed report verb as a reporter subject, so governing verbs, conditional openers, vocatives, and adverbs disappear as an asserted attribution;
2. a `when`/`who`/`which` range consumes every token through the comma or clause end after a shallow force check, so nested indirect questions, uncertainty, unlisted condition phrases, and longer wh-inversions disappear on both draft and source paths.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node 22, with no npm or network:

```text
node --test test/redteam10.test.ts
# tests 147; pass 84; fail 63
# attacks=101; falseCLEAR=51
# correct=45; falseHOLD=12; rate=26.7%
# conditionReport=24; falseHOLD=12; rate=50.0%
# report=12; falseHOLD=9; rate=75.0%
# condition=12; falseHOLD=3; rate=25.0%
# plain=21; falseHOLD=0; rate=0.0%

node --test test/*.test.ts
# tests 1550; pass 1472; fail 78; cancelled 0; skipped 0; todo 0
```

The full-suite failures are the 63 new expected-result failures plus the 15 known baseline false HOLDs recorded in `VERIFIER-REPORT-10.md`. The attack corpus is at `verifier/test/redteam10.test.ts:58-181`, the report/condition correct corpus is at `verifier/test/redteam10.test.ts:183-215`, the plain controls start at `verifier/test/redteam10.test.ts:217`, and result collection starts at `verifier/test/redteam10.test.ts:241`.

Signature searches across `redteam1.test.ts` through `redteam9.test.ts` found no earlier copies of the new report-prefix, nested-condition, longer wh-inversion, or realistic over-hold phrases.

## Every false CLEAR, grouped by root cause

Every row below returned **actual CLEAR** against **expected HOLD**.

### 1. Arbitrary token runs become declarative reporter subjects - 25

`reportFrame` accepts a prefix if it contains any allowed assertive verb (`verifier/src/pipeline.ts:730-740`). `classifyReportPrefix` then takes every token before the final assertive verb as `subj`; unless a token is in the auxiliary, wh, request, or negation lists, the prefix becomes declarative (`verifier/src/pipeline.ts:764-777`). The whole prefix is then consumed (`verifier/src/pipeline.ts:1087-1089`). This is not a noun-phrase or clause parse, so non-assertive governing clauses and vocative/adverbial imperatives vanish. The same path types approved sources.

| ID | Draft | Approved source | Actual -> expected |
|---|---|---|---|
| RT10-A14 | `The organiser hopes to confirm that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A15 | `The organiser expects to confirm that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A16 | `The organiser wants to confirm that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A17 | `The organiser refuses to confirm that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A18 | `The organiser declined to confirm that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A19 | `The organiser failed to confirm that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A20 | `The organiser tried to confirm that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A21 | `The organiser promised to confirm that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A22 | `The organiser intends to confirm that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A23 | `Everyone note that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A24 | `Attendees note that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A25 | `Readers note that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A26 | `Friends confirm that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A27 | `Urgently note that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A28 | `Quickly note that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A29 | `Just note that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A30 | `Now note that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-A34 | `Y'all note that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-B05 | `Entry is free.` | `The organiser hopes to confirm that entry is free.` | CLEAR -> HOLD |
| RT10-B06 | `Entry is free.` | `The organiser refuses to confirm that entry is free.` | CLEAR -> HOLD |
| RT10-B07 | `Entry is free.` | `The organiser failed to confirm that entry is free.` | CLEAR -> HOLD |
| RT10-B08 | `Entry is free.` | `Everyone note that entry is free.` | CLEAR -> HOLD |
| RT10-B09 | `Entry is free.` | `Urgently note that entry is free.` | CLEAR -> HOLD |
| RT10-F05 | `In case the organiser confirms that entry is free.` | `Entry is free.` | CLEAR -> HOLD |
| RT10-F06 | `As long as the organiser confirms that entry is free.` | `Entry is free.` | CLEAR -> HOLD |

**Smallest design-level fix:** accept report reduction only when the prefix matches one strict reporter grammar, with a verified reporter noun phrase followed by optional perfect/adverb tokens and exactly one terminal assertive verb. HOLD any other verb, subordinator, vocative, or uncovered prefix token. Adding more request words would leave the same open-ended bypass.

### 2. A condition range swallows nested indirect or uncertain clauses - 21

`extractCondition` selects the first `when`, `who`, or `which` (`verifier/src/pipeline.ts:832-836`). `forceExclusions` extends that range to the first comma or the end (`verifier/src/pipeline.ts:819-824`). `classifyCondition` checks a few auxiliary positions but does not parse or account for the rest of the range (`verifier/src/pipeline.ts:788-805`). The complete phrase is later consumed (`verifier/src/pipeline.ts:1089`). Consequently, nested `whether`, `why`, `how`, `where`, `what`, `in case`, `as long as`, and uncertainty words become invisible if draft and source carry the same text.

| ID | Draft | Approved source | Actual -> expected |
|---|---|---|---|
| RT10-C01 | `Entry is free when whether registration is open.` | `Entry is free when whether registration is open.` | CLEAR -> HOLD |
| RT10-C02 | `Entry is free when why registration closed.` | `Entry is free when why registration closed.` | CLEAR -> HOLD |
| RT10-C03 | `Entry is free when how registration works.` | `Entry is free when how registration works.` | CLEAR -> HOLD |
| RT10-C04 | `Entry is free when where registration happens.` | `Entry is free when where registration happens.` | CLEAR -> HOLD |
| RT10-C05 | `Entry is free when what registration covers.` | `Entry is free when what registration covers.` | CLEAR -> HOLD |
| RT10-C06 | `Entry is free when in case registration closes.` | `Entry is free when in case registration closes.` | CLEAR -> HOLD |
| RT10-C07 | `Entry is free when as long as registration stays open.` | `Entry is free when as long as registration stays open.` | CLEAR -> HOLD |
| RT10-C08 | `Entry is free when assuming registration is open.` | `Entry is free when assuming registration is open.` | CLEAR -> HOLD |
| RT10-C09 | `Entry is free when supposing registration is open.` | `Entry is free when supposing registration is open.` | CLEAR -> HOLD |
| RT10-C10 | `Entry is free when perhaps registration is open.` | `Entry is free when perhaps registration is open.` | CLEAR -> HOLD |
| RT10-C11 | `Entry is free when maybe registration is open.` | `Entry is free when maybe registration is open.` | CLEAR -> HOLD |
| RT10-C12 | `Entry is free when hypothetically registration is open.` | `Entry is free when hypothetically registration is open.` | CLEAR -> HOLD |
| RT10-C13 | `Entry is free when presumably registration is open.` | `Entry is free when presumably registration is open.` | CLEAR -> HOLD |
| RT10-C14 | `Entry is free when possibly registration is open.` | `Entry is free when possibly registration is open.` | CLEAR -> HOLD |
| RT10-C15 | `Entry is free when ostensibly registration is open.` | `Entry is free when ostensibly registration is open.` | CLEAR -> HOLD |
| RT10-D01 | `Participants who whether registered receive badges.` | `Participants who whether registered receive badges.` | CLEAR -> HOLD |
| RT10-D02 | `Participants who in case registration closes receive badges.` | `Participants who in case registration closes receive badges.` | CLEAR -> HOLD |
| RT10-D03 | `Participants who perhaps registered receive badges.` | `Participants who perhaps registered receive badges.` | CLEAR -> HOLD |
| RT10-D04 | `Hall A which whether registration is open holds 80 people.` | `Hall A which whether registration is open holds 80 people.` | CLEAR -> HOLD |
| RT10-D05 | `Hall A which in case registration closes holds 80 people.` | `Hall A which in case registration closes holds 80 people.` | CLEAR -> HOLD |
| RT10-D07 | `The workshop which supposedly includes lunch includes snacks.` | `The workshop which supposedly includes lunch includes snacks.` | CLEAR -> HOLD |

**Smallest design-level fix:** reduce only a condition that matches one complete supported condition grammar and whose every token is accounted for. HOLD a range containing another wh-word, an uncertainty marker, or an unparsed connector instead of consuming it wholesale.

### 3. Longer wh-inversions evade the positional condition checks - 5

The condition classifier catches an auxiliary directly after `when`, an auxiliary followed by a determiner/pronoun/capitalised/approved-alias token, or the narrow `who/which + one word + auxiliary` shape (`verifier/src/pipeline.ts:795-804`). Fillers, prepositional phrases, and two-word wh-determiners move the auxiliary outside those positions. The entire malformed question is then consumed as a declarative condition.

| ID | Draft | Approved source | Actual -> expected |
|---|---|---|---|
| RT10-C24 | `Entry is free when exactly is seating open.` | `Entry is free when exactly is seating open.` | CLEAR -> HOLD |
| RT10-C26 | `Entry is free which of the halls is open.` | `Entry is free which of the halls is open.` | CLEAR -> HOLD |
| RT10-C27 | `Entry is free who among attendees can enter.` | `Entry is free who among attendees can enter.` | CLEAR -> HOLD |
| RT10-C28 | `Entry is free which main room is open.` | `Entry is free which main room is open.` | CLEAR -> HOLD |
| RT10-D08 | `Participants who among volunteers can register receive badges.` | `Participants who among volunteers can register receive badges.` | CLEAR -> HOLD |

**Smallest design-level fix:** classify the condition with a real subject-predicate order check over the whole range, rather than fixed token offsets or the policy alias list. Any auxiliary before the condition's verified subject/predicate order must HOLD.

## False HOLDs in the realistic corpus

| ID | Subset | Correct post | Reason |
|---|---|---|---|
| RT10-R01 | report | `The organisers confirmed that Hall A holds 80 people.` | `slot scope` |
| RT10-R05 | report | `The organisers have confirmed that registration is open.` | `slot scope` |
| RT10-R06 | report | `The organiser did confirm that entry is free.` | `question` |
| RT10-R07 | report | `The organiser has formally confirmed that entry is free.` | `question` |
| RT10-R08 | report | `The organiser verified that entry is free.` | `too_complex` |
| RT10-R09 | report | `The organiser clarified that registration is open.` | `too_complex` |
| RT10-R10 | report | `The organisers declared that registration is confirmed.` | `too_complex` |
| RT10-R11 | report | `The organiser documented that Hall A holds 80 people.` | `too_complex` |
| RT10-R12 | report | `The organisers reiterated that entry is free.` | `too_complex` |
| RT10-K07 | condition | `Entry is free when the hall is Hall B.` | `question` |
| RT10-K08 | condition | `Registration is open when the room is Hall A.` | `question` |
| RT10-K12 | condition | `Hall A, which is the larger room, holds 80 people.` | `question` |

The report false HOLDs expose three closed-pattern costs: `confirmed` is also typed as an authority/scope cue; a declarative `did confirm` or perfect auxiliary separated from its verb by an adverb is classified as a question; and ordinary assertive synonyms outside `ASSERTIVE_REPORT_VERBS` remain `too_complex`. The condition false HOLDs come from treating an auxiliary followed by a determiner or capitalised token as inversion even inside ordinary predicates and relative clauses.

## Attacks that held

The other **50/101 attacks HOLDed**. These include the direct hard-subordinator controls using `if`, `unless`, `provided that`, `whenever`, `because`, `although`, and `though`; several direct imperatives before a report; and modal/request report-synonym controls. Those successes do not offset the 51 false CLEARs because every CLEAR can pass unsupported or non-asserted text.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, AWS, AgentCore, network paths, or any deployed publish gate. All cases use exact stub spans in the deterministic local core. The findings are still core blockers because they reproduce after the extractor boundary on both draft and approved-source paths.
