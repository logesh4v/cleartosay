# REDTEAM-29 - independent hostile verifier test

Date: 2026-12-12 IST. Target: `feat/verifier-core` at `d6068ec`, after `VERIFIER-REPORT-29.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam29.test.ts` and this report were created. The pre-existing `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left untouched. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 46 false CLEARs in 72 fresh attacks.** The 48-post declared-policy correct corpus had **8 false HOLDs (16.7%)**.

The false CLEARs have five root causes:

1. The documented proper-name shortcut treats every unlisted capitalised head as singular. Eight exact plural proper names therefore accept singular `is going to` and reject grammatical `are going to`.
2. The one-region auxiliary check starts after the semantic `subject` role. In passive F7, that role is the agent after `by`, so the pre-predicate auxiliary region is empty. Two different modal constructions split into separate valid runs and CLEAR.
3. `do` and `does` are discarded as function words without a positive do-support grammar. Twelve malformed combinations of auxiliary agreement or auxiliary plus inflected verb normalize to the grammatical source.
4. Finite copula agreement is checked only for `going to`. Twelve wrong `is/are/was/were` choices in ordinary STATUS clauses normalize to the grammatical source.
5. Relation synonyms normalize base and third-person forms to one relation id without subject-verb agreement. Twelve malformed relation clauses CLEAR, including six cases where the malformed clause is the approved source.

The eight false HOLDs are the grammatical `are going to` controls for the same eight exact plural proper names. All fail with `bare base-form be`.

Every configured entity in `verifier/test/redteam29.test.ts:11-29` is declared either common or exact proper, as a real admin would configure it. No false HOLD came from an undeclared alias.

Settled rulings were excluded from findings. `RT29-R21` repeats its source's exact `may` hedge and CLEARs. No comma apposition, subjectless command, `/register/` link comparison, or mandative `that X be` case is counted as a finding.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam29.test.ts
# tests 121; pass 67; fail 54; cancelled 0; skipped 0; todo 0
# REDTEAM29 attacks=72; falseCLEAR=46
# REDTEAM29 correct=48; falseHOLD=8; rate=16.7%
# duration_ms 183.761875

node --test test/*.test.ts
# tests 4266; pass 4127; fail 139; cancelled 0; skipped 0; todo 0
# duration_ms 2816.73075
```

`VERIFIER-REPORT-29.md` recorded 4145 tests, 4060 pass, and 85 fail before this round. REDTEAM-29 adds 121 tests: 67 pass and 54 fail. The full-suite totals exactly equal that baseline plus this suite; the 85 pre-existing failures remain.

## False CLEARs, grouped by root cause

### 1. Exact plural proper names are forced singular - 8

| IDs | Unsafe drafts | Approved sources | Test lines |
|---|---|---|---|
| RT29-A01..A08 | `The DevOps Ninjas is going to be confirmed.` through `Data Scientists is going to be confirmed.` | The same exact proper subject with `will be confirmed` | `verifier/test/redteam29.test.ts:60-63` |

`subjectNumber` uses `NOUN_NUMBER` only when the proper name's final word is already in that closed table. Otherwise, any capitalised or numeric head becomes singular at `verifier/src/pipeline.ts:947-955`. Each plural name above has an unlisted capitalised head, so singular `is` passes the `going to` agreement check at `verifier/src/pipeline.ts:931-938`. The typed FUTURE fact then matches the source's `will` FUTURE fact.

**Required general fix:** carry grammatical number as explicit policy metadata for exact proper entities and use it wherever agreement is checked. An exact proper name with no declared number must fail closed for an agreement-sensitive construction instead of defaulting to singular. Apply the same rule to drafts and sources.

### 2. Passive F7 has no whole auxiliary region - 2

| ID | Unsafe draft | Approved source | Test line |
|---|---|---|---|
| RT29-A17 | `Meena will and shall be replaced by Asha.` | `Meena will be replaced by Asha.` | `verifier/test/redteam29.test.ts:74` |
| RT29-A18 | `Meena won't and will be replaced by Asha.` | `Meena won't be replaced by Asha.` | `verifier/test/redteam29.test.ts:75` |

For F7, the semantic `subject` span is the agent `Asha`, after the predicate. `licensedBe` defines its whole region only from the end of that span to the first later predicate span at `verifier/src/pipeline.ts:888-902`, so `predStart` is `-1` and the region is empty. The older maximal-run loop then checks `will` and `shall`, or `won't` and `will`, as separate runs at `verifier/src/pipeline.ts:912-918`; each run has at most one construction. Because the cue words differ, single-occurrence consumption also consumes each once.

**Required general fix:** make the auxiliary region frame-aware. For passive F7, use the surface grammatical subject (`object` role, `Meena`) as the region and agreement anchor, then validate one complete region through the passive predicate. Reject a second construction across separators in both drafts and sources.

### 3. Malformed do-support is discarded - 12

| IDs | Unsafe patterns | Approved pattern | Test lines |
|---|---|---|---|
| RT29-B01..B06 | singular subject + `do` or plural subject + `does`, followed by a base verb | agreeing simple present | `verifier/test/redteam29.test.ts:105-110` |
| RT29-B07..B12 | `does`/`do` followed by an already inflected relation verb | agreeing simple present | `verifier/test/redteam29.test.ts:111-116` |

`do` and `does` are function words at `verifier/src/tables.ts:465-467`. They are also chain words, but `chainConstructions` counts only modals, `cannot`/`can't`, and `going to` at `verifier/src/pipeline.ts:856-862`. A relation clause with no base-form `be` therefore gets no positive do-support validation, and the auxiliary is discarded. The remaining relation form normalizes to the same relation id.

**Required general fix:** parse do-support as a closed auxiliary construction before leftover removal. Require `does` for a third-person singular present subject, `do` for a plural present subject, and `did` for past; require a base-form relation verb after it. Reject a disagreeing auxiliary and `does/do/did` followed by an inflected finite verb, in drafts and sources.

### 4. Plain finite copulas have no agreement check - 12

| IDs | Unsafe patterns | Approved pattern | Test lines |
|---|---|---|---|
| RT29-B13..B20 | plural/common subjects with `is`, and singular subjects with `are` | agreeing present copula | `verifier/test/redteam29.test.ts:119-126` |
| RT29-B21..B24 | plural subjects with `was`, and singular subjects with `were` | agreeing past copula | `verifier/test/redteam29.test.ts:127-130` |

`statusDeclarative` checks only that the subject span precedes the status span at `verifier/src/pipeline.ts:805-814`. `auxRegionOk` explicitly returns true when the region has no `going to` construction at `verifier/src/pipeline.ts:931-938`. The wrong and right copulas therefore produce the same subject, status, and tense slots.

**Required general fix:** apply finite-copula number agreement to every STATUS and passive construction, not only `going to`. Use the frame's surface grammatical subject and validate `is/was` versus `are/were` before typing either drafts or sources.

### 5. Relation forms normalize without subject-verb agreement - 12

| IDs | Unsafe direction | Examples | Test lines |
|---|---|---|---|
| RT29-B25..B30 | malformed draft, grammatical source | `Asha replace`, `Participants requires`, `Hall A hold`, `Volunteers receives` | `verifier/test/redteam29.test.ts:133-138` |
| RT29-B31..B36 | grammatical draft, malformed approved source | the same six agreement errors in the source direction | `verifier/test/redteam29.test.ts:139-144` |

The relation tables deliberately list base and third-person forms together, for example `replace/replaces`, `include/includes`, `receive/receives`, `require/requires`, and `support/supports` at `verifier/src/tables.ts:24,42-49`. `resolveRelation` maps any listed form directly to one id at `verifier/src/pipeline.ts:166-170`; no subject-number check runs first.

**Required general fix:** validate the written finite relation form against the explicit subject's grammatical number before relation-id normalization. Distinguish base/plural present forms from third-person singular forms, while preserving past forms. Apply the gate identically to drafts and approved sources.

## False HOLDs - 8/48

| IDs | Correct posts and identical approved sources | Cause | Test lines |
|---|---|---|---|
| RT29-R01..R08 | exact plural proper names with `are going to be confirmed` | Each unlisted capitalised head is forced singular, so grammatical `are` fails `COPULA_NUMBER` and returns `bare base-form be`. | `verifier/test/redteam29.test.ts:150-153` |

The other **40/48 realistic correct posts CLEARed**. They cover all six negative modal contractions, `never`, `probably`, grammatical emphatic do-support, exact source-matching `may`, plain and past statuses, quantities, dates and times, replacement, inclusion, requirement, receipt, support, valid present and past `going to`, the four earlier chain adverbs, `cannot`/`can't`, and modal relation clauses.

## Attacks that held

The other **26/72 attacks HOLDed**:

- `RT29-A09..A16`: second modal/future constructions before ordinary STATUS and relation predicates, including negative contractions, `probably`, and `going to`.
- `RT29-A19..A26`: ASCII negative modal contractions mismatched against their positive counterparts in both draft and source directions.
- `RT29-A27`: a typographic-apostrophe `won’t` form did not become a positive fact.
- `RT29-A28..A33`: `never` negation and `probably` residue mismatched against positive or differently qualified sources in both directions.
- `RT29-A34..A36`: misplaced or combined `never`/`probably` forms failed closed.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, TypeScript compilation, AWS, AgentCore Gateway, network fetching, DNS resolution, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
