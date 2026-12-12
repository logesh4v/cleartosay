# REDTEAM-30 - independent hostile verifier test

Date: 2026-12-12 IST. Target: `feat/verifier-core` at `9785a83`, after `VERIFIER-REPORT-30.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam30.test.ts` and this report were created. The pre-existing `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left untouched. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 23 false CLEARs in 64 fresh attacks.** The 48-post correct corpus had **10 false HOLDs (20.8%)**.

The false CLEARs have four root causes:

1. Unknown-number entities compare only the number marked by the finite verb, despite the settled requirement that the written finite form match exactly. Eight synonym or auxiliary changes therefore CLEAR.
2. F7 checks for a `by` agent but has no positive passive grammar. Eight missing, malformed, or progressive passive constructions match the simple passive source.
3. Past perfect is reduced to simple past. Five `had` constructions CLEAR against sources that make only the simple-past claim.
4. `be to` arrangement constructions are reduced to simple present. Two future/arranged actions CLEAR against sources that assert the action as present fact.

The ten false HOLDs share one coverage defect. The finite-verb grammar validates `did`, `has`, and `have`, but positional coverage later leaves those auxiliaries unconsumed. Two grammatical `did`-support posts and eight exact-source perfect, passive-perfect, modal-perfect, or `has to` posts HOLD as `unparsed words`.

All configured entities in `verifier/test/redteam30.test.ts:10-34` are declared either common or exact proper. Every proper entity has explicit singular/plural metadata in the correct corpus. The 32 B attacks at `verifier/test/redteam30.test.ts:118-150` use perfect, modal-perfect, and semi-modal sentence types not covered by earlier red-team reports.

Settled rulings were excluded from findings. No comma apposition, subjectless command, `/register/` comparison, mandative `requires that X be`, or mismatched `may` case is counted. The unknown-number attacks specifically test the stated exact-finite-form rule.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam30.test.ts
# tests 113; pass 80; fail 33; cancelled 0; skipped 0; todo 0
# REDTEAM30 attacks=64; falseCLEAR=23
# REDTEAM30 correct=48; falseHOLD=10; rate=20.8%
# duration_ms 186.992083

node --test test/*.test.ts
# tests 4413; pass 4288; fail 125; cancelled 0; skipped 0; todo 0
# duration_ms 3685.494917
```

`VERIFIER-REPORT-30.md` recorded 4300 tests, 4208 pass, and 92 fail before this round. REDTEAM-30 adds 113 tests: 80 pass and 33 fail. The full-suite totals exactly equal that baseline plus this suite; the 92 pre-existing failures remain.

## False CLEARs, grouped by root cause

### 1. Unknown number compares agreement marking, not the exact finite form - 8

| IDs | Unsafe draft -> approved source | Test lines |
|---|---|---|
| RT30-A09..A14 | `has` -> `holds`; `needs` -> `requires`; `offers` -> `provides`; `starts` -> `begins`; `ends` -> `finishes`; plural `have` -> `hold` | `verifier/test/redteam30.test.ts:79-85` |
| RT30-A16 | plural `offer` -> `provide` | `verifier/test/redteam30.test.ts:87` |
| RT30-A17 | `will replace` -> `shall replace` | `verifier/test/redteam30.test.ts:88` |

Each proper name is exact-declared but has no `entityNumber` in `UNKNOWN_POLICY`. `finiteAgreement` stores only `?sg`, `?pl`, or `?any` at `verifier/src/pipeline.ts:1063-1065`. `finiteDiffers` then removes the prefix and compares only that marking at `verifier/src/verify.ts:168-171`. Written forms with the same marking become interchangeable.

**Required general fix:** for unknown-number subjects, carry and compare the normalized written finite form, not only `sg`/`pl`/`any`. Preserve the agreement marking for diagnostics, but a different written form must HOLD unless a future ruling explicitly licenses that equivalence.

### 2. F7 has no positive passive morphology - 8

| IDs | Unsafe patterns | Approved pattern | Test lines |
|---|---|---|---|
| RT30-A19..A24 | `will/shall replace by`, `will/can replaced by`, `is/was replace by` | the same auxiliary plus `be replaced by`, or the inflected passive | `verifier/test/redteam30.test.ts:94-100` |
| RT30-A25..A26 | `is/are being replaced by` | `is/are replaced by` | `verifier/test/redteam30.test.ts:101-102` |

The only explicit F7 gate requires an agent at `verifier/src/pipeline.ts:2003-2004`. `licensedBe` skips a run that contains no literal base-form `be` at `verifier/src/pipeline.ts:918-922`. The auxiliary gate rejects an inflected post-auxiliary relation only when it is singular or a short explicit list, so base and past forms survive at `verifier/src/pipeline.ts:1053-1057`. Relation forms then collapse to one relation id at `verifier/src/pipeline.ts:170-174`. For the progressive cases, `being` is a discardable function word at `verifier/src/tables.ts:463-465`, so progressive aspect disappears.

**Required general fix:** give F7 one positive passive grammar. Require a valid passive auxiliary chain and an allowed past participle before `by AGENT`; reject a missing `be`, a base verb in participle position, and any unsupported chain in both drafts and sources. Type progressive aspect as a compared slot, or HOLD it until that slot exists, rather than discarding `being`.

### 3. Past perfect collapses to simple past - 5

| IDs | Unsafe draft -> approved source | Test lines |
|---|---|---|
| RT30-B03..B04 | `had been open/confirmed` -> `was/were open/confirmed` | `verifier/test/redteam30.test.ts:121-122` |
| RT30-B13, B16, B19 | `had replaced/hired/handed` -> simple-past `replaced/hired/handed` | `verifier/test/redteam30.test.ts:131,134,137` |

`findTense` maps any `PAST_AUX` occurrence, including `had`, to `PAST` at `verifier/src/pipeline.ts:155-165`. The same table is consumed without recording aspect at `verifier/src/pipeline.ts:2114-2116`. The perfect and simple clauses therefore have identical tense, modality, and fact slots.

**Required general fix:** type perfect aspect separately from tense and compare it in support/conflict logic. Consume `had` only after recording `PERFECT`; until aspect is represented, HOLD perfect constructions rather than treating them as simple past.

### 4. `be to` arrangement collapses to simple present - 2

| IDs | Unsafe draft -> approved source | Test lines |
|---|---|---|
| RT30-B31..B32 | `Asha is to replace Meena` -> `Asha replaces Meena`; `Participants are to receive badges` -> simple present | `verifier/test/redteam30.test.ts:149-150` |

The modality table has planned forms such as `plans to` but no `be to` construction at `verifier/src/tables.ts:133-159`. `to` is discarded as a function word at `verifier/src/tables.ts:463-465`, while `finiteAgreement` allows a base relation after an auxiliary at `verifier/src/pipeline.ts:1053-1057`. The arrangement is therefore typed as the simple-present fact.

**Required general fix:** parse `be to + base verb` as a distinct planned/arranged modality and compare it, or HOLD the construction until that meaning is represented. Do not let function-word removal erase the only marker that distinguishes arrangement from actuality.

## False HOLDs - 10/48

| IDs | Correct posts and exact approved sources | Cause | Test lines |
|---|---|---|---|
| RT30-R13..R14 | `Asha did replace Meena`; `Cloud Builders did provide guides` | `did` passes the positive do-support grammar but later remains uncovered. Both return `unparsed words: did`. | `verifier/test/redteam30.test.ts:172-173` |
| RT30-R23..R24 | singular/plural present-perfect passives | `has`/`have` remain uncovered. | `verifier/test/redteam30.test.ts:182-183` |
| RT30-R33..R34, R36, R38..R40 | present perfect status, present/modal perfect relation, and exact-source `has to` | `has`/`have` remain uncovered. | `verifier/test/redteam30.test.ts:198-205` |

`FINITE_AUX_NUMBER` and `DO_SUPPORT` recognize `has`, `have`, and `did` at `verifier/src/pipeline.ts:987-993`; `finiteAgreement` validates the chain at `verifier/src/pipeline.ts:1038-1055`. Coverage does not consume that validated finite region. The function table contains only `do` and `does`, not `did`, `has`, or `have`, at `verifier/src/tables.ts:463-467`, and `leftoverCheck` rejects the residue at `verifier/src/pipeline.ts:1751-1841`.

**Required general fix:** have the successful finite/auxiliary parser return the exact validated token ranges and add those ranges to positional coverage. That fixes grammatical `did` immediately. For `has`/`have`, first type perfect aspect or obligation as described above, then cover only the construction that supplied that typed meaning.

The other **38/48 correct posts CLEARed**. They cover explicit singular/plural proper-name metadata, plain status and relation agreement, present `do/does`, negated `does not`, simple present/past/future passives, active/passive paraphrases, exact-source past perfect, quantities, dates, inclusion, giving, support, and requirements.

## Attacks that held

The other **41/64 attacks HOLDed**:

- `RT30-A01..A08`: every declared-number disagreement held. Copula, relation, do-support, capacity, and passive surface-subject agreement all rejected the mismatched form.
- `RT30-A15` and `RT30-A18`: two unknown-number synonym probes held through incidental tense/comparator differences. They do not prove the exact-written-form invariant.
- `RT30-A27..A32`: all malformed `do/does + inflected verb` and `do/does + be` constructions held.
- `RT30-B01..B02`, `B05..B08`, `B12`, `B14..B15`, `B17..B18`, `B20..B26`, and `B29..B30`: present/future/modal perfect or `has/have to` attacks held because `has` or `have` remained unparsed.
- `RT30-B09..B11` and `B27..B28`: perfect forms of relations whose participle is absent from the closed relation table held as `sentence shape not supported`.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, TypeScript compilation, AWS, AgentCore Gateway, network fetching, DNS, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
