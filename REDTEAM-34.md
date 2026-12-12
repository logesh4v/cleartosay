# REDTEAM-34 - independent hostile verifier test

Date: 2026-12-12 IST. Target: `feat/verifier-core` at `ee715b2`, after `VERIFIER-REPORT-34.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam34.test.ts` and this report were created. The pre-existing untracked `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left untouched. The repository has no configured git remote, issue tracker, or pull requests. Nothing was pushed.

## Verdict

**NOT CLEAN: 12 false CLEARs in 68 fresh attacks.** The 48-post correct corpus had **0 false HOLDs (0.0%)**.

The false CLEARs have two root causes:

1. The round-33 closed link lead-in accepts `a`, `an`, or `the` without checking the article against the material head. Malformed `A slides link` and `A agenda link` therefore type like their grammatical forms: 4 false CLEARs.
2. A plain subject determiner is stripped from entity identity, and only strong subject quantifiers are compared. A determiner placed before a declared proper entity therefore disappears: 8 false CLEARs.

All configured proper entities in `verifier/test/redteam34.test.ts:12-22` have an exact approved form and number metadata. The suite has 28 attacks aimed at fix-round-33 behavior: two-way required and optional frame connectors, all four new context self-leads (`as`, `to`, `near`, `beside`), the closed link lead-in, and four marked-correction chains that differ only by an optional connector. The 40 remaining attacks use fresh cross-feature sentence shapes across declared proper subjects, scheduled facts, values, provision relations, recipients, tense, modality, status context, and progressives. Paired attacks exercise both draft and sole-source directions.

The connector-only correction gap listed in `VERIFIER-REPORT-34.md` is covered by `RT34-A25..A28` and `RT34-R45..R48` at `verifier/test/redteam34.test.ts:104-115,236-247`. All four stale facts HOLD, and all four newer marked corrections CLEAR. The correct corpus includes 20 ordinary connector controls (`RT34-R01..R20`); all 48 correct posts CLEARed.

Standing conductor rulings were excluded. Exact hedges, unknown-number verb agreement, mandative `requires that`, trailing-slash links, subject-less commands, relation-labelled `Registration is open from/until DATE`, and leading `The` outside every labelled span are not findings here.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam34.test.ts
# tests 117; pass 105; fail 12; cancelled 0; skipped 0; todo 0
# REDTEAM34 attacks=68 falseCLEAR=12
# REDTEAM34 correct=48 falseHOLD=0 rate=0.0%
# duration_ms 181.948209

node --test 'test/*.test.ts'
# tests 5146; pass 5027; fail 119; cancelled 0; skipped 0; todo 0
# REDTEAM34 attacks=68 falseCLEAR=12
# REDTEAM34 correct=48 falseHOLD=0 rate=0.0%
# duration_ms 3377.500625
```

The target baseline at `ee715b2`, before adding this suite, was 5029 tests, 4922 pass, and 107 fail. REDTEAM-34 adds 117 tests: 105 pass and 12 fail. The full totals equal that baseline plus this suite.

A name comparison removed only the REDTEAM-34 failures from the complete run and compared the remaining names with the baseline. It found 107 baseline failing names and the same 107 prior names in the complete run. The name diff was empty. The 107 known failures are unchanged by name; the other 12 failures are exactly the false CLEARs below.

## False CLEARs, grouped by root cause

### 1. The closed link lead-in does not validate article agreement - 4

| ID | Draft | Sole approved source |
|---|---|---|
| `RT34-A21` | `A slides link is on the event page.` | `The slides link is on the event page.` |
| `RT34-A22` | `The slides link is on the event page.` | `A slides link is on the event page.` |
| `RT34-A23` | `A agenda link is in the newsletter.` | `The agenda link is in the newsletter.` |
| `RT34-A24` | `The agenda link is in the newsletter.` | `A agenda link is in the newsletter.` |

The cases are at `verifier/test/redteam34.test.ts:92-97`. `linkMaterial` accepts any of `the`, `a`, or `an` as the first lead-in token and covers it at `verifier/src/pipeline.ts:2271-2273`. Its agreement check covers only whether a head ending in `s` takes `are`; it does not connect that number to the article and does not distinguish `a agenda` from `an agenda` (`verifier/src/pipeline.ts:2277-2280`). The material identity itself is the same in each pair, so the malformed article leaves no compared slot or leftover.

**Suggested general fix:** validate the article as part of the closed grammar before covering it. `a` and `an` must reject plural material heads. For the closed singular `MATERIAL_NOUNS` vocabulary, encode the accepted `a`/`an` form per head, rather than guessing English pronunciation. Keep `the` valid for singular and plural heads. An invalid article must stay uncovered and HOLD on both drafts and sources.

### 2. Plain determiners disappear before declared proper subjects - 8

| ID | Draft | Sole approved source |
|---|---|---|
| `RT34-B01` | `The Asha replaces Meena.` | `Asha replaces Meena.` |
| `RT34-B02` | `Asha replaces Meena.` | `The Asha replaces Meena.` |
| `RT34-B03` | `This Asha supports Kiro.` | `Asha supports Kiro.` |
| `RT34-B04` | `Asha supports Kiro.` | `This Asha supports Kiro.` |
| `RT34-B05` | `Our Hall A holds 80 seats.` | `Hall A holds 80 seats.` |
| `RT34-B06` | `Hall A holds 80 seats.` | `Our Hall A holds 80 seats.` |
| `RT34-B07` | `A Meena hires Priya.` | `Meena hires Priya.` |
| `RT34-B08` | `Meena hires Priya.` | `A Meena hires Priya.` |

The cases are at `verifier/test/redteam34.test.ts:121-132`. `entityIdentity` removes any leading role determiner before alias resolution (`verifier/src/pipeline.ts:239-245`). `nounRole` correctly classifies these words as `DEF` or `INDEF` (`verifier/src/pipeline.ts:1564-1567,1589-1600`), but subject quantification records only `STRONG_QUANT`; plain `DEF` and `INDEF` are omitted at `verifier/src/pipeline.ts:2584-2585`. Each malformed subject therefore receives the same canonical proper-entity key and slots as the bare approved form.

**Suggested general fix:** validate a determiner-led declared proper subject against `Policy.properForms` before stripping the determiner. If the approved proper form does not itself contain that determiner, HOLD. This keeps ordinary/generic subjects such as `the workshop` on their existing path and allows a genuinely determiner-bearing proper name only when the admin declared that exact form. Add both draft and source controls for every role determiner.

## Attacks that held

The other **56/68 attacks HOLDed**:

- `RT34-A01..A06`: optional date and language connectors differ through `slot connector` in both directions.
- `RT34-A07..A12`: topic operators and all four context self-leads preserve their meaning and differ.
- `RT34-A13..A20`: missing `to`, `by`, and `for` connectors fail closed in new quantified, verb-group, passive, and status forms, in both directions.
- `RT34-A25..A28`: a newer marked fact that differs only in an optional connector retires the old fact.
- `RT34-B09..B40`: scheduled-relation, comparator, number, location, object, recipient, tense, modality, context, and progressive mismatches all HOLD in both directions.

## Correct corpus

All **48/48 correct posts CLEARed**. The 20 ordinary connector controls use `at`, `on`, `in`, `and`, `or`, `to`, `by`, `for`, `near`, `beside`, and `as` in date, language, topic, recipient, passive, status-context, role-context, place, registration-deadline, and duration positions. The remaining controls cover the attacked proper entities without malformed determiners, prices, durations, provision relations, tense, modality, progressives, links, F2/F3 capacity, F12 status, and all four newer marked corrections.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, TypeScript compilation, AWS, AgentCore Gateway, network fetching, DNS, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted. Host memory pressure was present, but the final full run completed in 3.38 seconds and the timing guard did not add a failure.
