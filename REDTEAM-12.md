# REDTEAM-12 - independent hostile verifier test

Date: 2026-12-10 IST. Target: `feat/verifier-core` at `2e78d776759c757ceed72e4dca4e9f8267e1a577`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam12.test.ts` and this report were created. The pre-existing untracked `PROBE.md` was not touched. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 16 false CLEAR blockers in 88 new attacks.** The 45-post realistic corpus had **7 false HOLDs (15.6%)**. The split was **2/15 report posts (13.3%)**, **5/15 condition posts (33.3%)**, and **0/15 plain posts**. The required report/condition subset had **7/30 false HOLDs (23.3%)**.

Round 11's attribution context held all tested one-sided, different-fact, nested, combined-condition, and reporter-alias attacks. Its report grammar also held every tested negated, modal, and unsupported-aspect form around the nine reducing verbs. Three condition seams remain:

1. Every closed condition verb can take every closed noun phrase as an object. The grammar accepts semantically invalid predicate-object pairs such as `registration opens lunch` and hides the pair in opaque context.
2. Relative-clause agreement guesses number from a final `s` whenever the antecedent is absent from the closed noun table. Singular `class/news/status/bus` become plural, while irregular plural `people/children/staff/faculty` become singular.
3. A single capital letter after a condition name head is always treated as an identifier. Roman numerals `I`, `V`, and `X` therefore bypass the quantity guard.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node 22, with no npm or network:

```text
node --test test/redteam12.test.ts
# tests 134; pass 111; fail 23; cancelled 0; skipped 0; todo 0
# attacks=88; falseCLEAR=16
# correct=45; falseHOLD=7; rate=15.6%
# report=15; falseHOLD=2; rate=13.3%
# condition=15; falseHOLD=5; rate=33.3%
# plain=15; falseHOLD=0; rate=0.0%

node --test test/*.test.ts
# tests 1870; pass 1829; fail 41; cancelled 0; skipped 0; todo 0
```

The full-suite total is the 18 known baseline false HOLDs plus the new file's 16 false CLEARs and 7 false HOLDs. The attack corpus starts at `verifier/test/redteam12.test.ts:73`; realistic report posts start at `verifier/test/redteam12.test.ts:188`, condition posts at `verifier/test/redteam12.test.ts:206`, plain posts at `verifier/test/redteam12.test.ts:224`, and result collection at `verifier/test/redteam12.test.ts:242`.

Exact-draft searches against earlier `redteam*.test.ts` files found no duplicate round-12 attack or realistic-control draft.

## Every false CLEAR, grouped by root cause

Every row below returned **actual CLEAR** against **expected HOLD**. Each approved source was the same text as the draft.

### 1. Closed verbs accept arbitrary closed noun objects - 5

The verb and noun vocabularies are closed (`verifier/src/tables.ts:250-263`, `verifier/src/tables.ts:275-282`), but their argument combinations are not typed. For any finite 3sg or past condition verb other than `sell`, `parseConditionRange` accepts any noun phrase from the noun table as its object (`verifier/src/pipeline.ts:891-896`). A closed vocabulary therefore still admits nonsensical or meaning-changing propositions, then stores the whole condition as an opaque string instead of checking a typed nested fact.

| ID | Draft and approved source | Actual -> expected |
|---|---|---|
| RT12-D09 | `Entry is free when registration opens lunch.` | CLEAR -> HOLD |
| RT12-D10 | `Entry is free when payment clears volunteers.` | CLEAR -> HOLD |
| RT12-D11 | `Registration is open when the hall registers attendees.` | CLEAR -> HOLD |
| RT12-D12 | `Registration is confirmed when the door joins the workshop.` | CLEAR -> HOLD |
| RT12-D14 | `The workshop includes snacks when lunch closes registration.` | CLEAR -> HOLD |

**Smallest design-level fix:** define allowed argument shapes per condition-verb lemma. Intransitive uses should accept no object; transitive uses should accept only an explicit semantic noun class. HOLD every verb-object pair not listed. Do not use one global `objOk && np(...)` path for all finite verbs.

### 2. Suffix-based agreement reverses singular and irregular plural nouns - 8

For `who` and `which`, `antecedentNumber` consults the closed noun table, then treats every other lowercase word ending in `s` as plural and every other word as singular (`verifier/src/pipeline.ts:851-856`). This accepts wrong agreement for both singular words ending in `s` and irregular or mass plurals without `s`.

| ID | Draft and approved source | Actual -> expected |
|---|---|---|
| RT12-D15 | `The class, which are ready, includes snacks.` | CLEAR -> HOLD |
| RT12-D16 | `The news, which are confirmed, includes lunch.` | CLEAR -> HOLD |
| RT12-D17 | `The status, which are shown, includes snacks.` | CLEAR -> HOLD |
| RT12-D18 | `The bus, which are ready, includes lunch.` | CLEAR -> HOLD |
| RT12-D19 | `People who registers receive badges.` | CLEAR -> HOLD |
| RT12-D20 | `Children who registers receive badges.` | CLEAR -> HOLD |
| RT12-D21 | `Staff who registers receive badges.` | CLEAR -> HOLD |
| RT12-D22 | `Faculty who registers receive badges.` | CLEAR -> HOLD |

**Smallest design-level fix:** remove the suffix guess. Resolve antecedent number from an explicit closed noun-number table or an approved entity's declared grammatical number. An unknown or ambiguous antecedent must make the range unparsed and HOLD.

### 3. Single-letter Roman numerals bypass the quantity guard - 3

The quantity guard rejects digits, number words, ordinals, units, relative quantities, and currency (`verifier/src/pipeline.ts:844-849`). The name grammar separately accepts any single capital letter after `Hall`, `Room`, `Track`, `Stage`, `Gate`, `Door`, `Lab`, or `Block` (`verifier/src/pipeline.ts:870-872`; heads at `verifier/src/tables.ts:285-287`). Roman numerals that are one letter are therefore treated as arbitrary name IDs and never reach the quantity guard.

| ID | Draft and approved source | Actual -> expected |
|---|---|---|
| RT12-E03 | `Registration is open when Stage V is ready.` | CLEAR -> HOLD |
| RT12-E04 | `Registration is open when Gate X is open.` | CLEAR -> HOLD |
| RT12-E05 | `Entry is free when Block I is full.` | CLEAR -> HOLD |

**Smallest design-level fix:** make condition name IDs policy-approved exact identifiers instead of accepting every capital letter. If that is too large for this core, reject one-letter Roman numeral IDs (`I`, `V`, `X`) before the name-ID exception.

## False HOLDs in the realistic corpus

| ID | Subset | Correct post | Reason |
|---|---|---|---|
| RT12-R08 | report | `The committee documented that the workshop includes snacks.` | `role span` |
| RT12-R09 | report | `The sponsor reiterated that participants receive badges.` | `role span` |
| RT12-K11 | condition | `The class, which is ready, includes snacks.` | `unparsed range` |
| RT12-K12 | condition | `The news, which is confirmed, includes lunch.` | `unparsed range` |
| RT12-K13 | condition | `People who register receive badges.` | `unparsed range` |
| RT12-K14 | condition | `Children who register receive badges.` | `unparsed range` |
| RT12-K15 | condition | `Staff who register receive badges.` | `unparsed range` |

The five agreement false HOLDs are the mirror image of root cause 2. The same suffix guess rejects the grammatical forms. The two report false HOLDs show that reducing report prefixes does not reliably preserve object-bearing F6/F8 frames; the final completeness gate reports `role span` (`verifier/src/pipeline.ts:1357-1361`).

## Attacks that held

The other **72/88 attacks HOLDed**. All 10 same-attribution/different-fact cases, all six one-sided attribution cases, all six nested attribution cases, all six attribution-plus-condition cases, and all four reporter-alias changes held. All 18 report negation/modal/aspect attacks held. Changed-particle and changed-object comparisons held. Spelled ordinals, multi-letter Roman numerals, dozens, relatives, decimals, and fractions held. These passes do not offset a false CLEAR because any false CLEAR can authorize an unsupported post.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, AWS, AgentCore, network paths, or any deployed publish gate. All cases use exact stub spans in the deterministic local core. No verifier fix was attempted.
