# REDTEAM-15 - independent hostile verifier test

Date: 2026-12-11 IST. Target: `feat/verifier-core` at `f69f13e210fd9219d656ef313c0bd63461c65b49`, after `VERIFIER-REPORT-15.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam15.test.ts` and this report were created. The pre-existing untracked `PROBE.md` was not touched. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 50 false CLEAR blockers in 61 new attacks.** The 45-post realistic corpus had **0 false HOLDs (0.0%)**: exact-case brands/venues 0/15, normal event wording 0/15, and report/condition wording 0/15.

The false CLEARs have two root causes:

1. The subject case tag treats every word in the grammar's `NOUN_NUMBER` table as case-insensitive, even when the configured alias denotes a proper name. This collapses names such as `Class` and `Data` onto the common words `class` and `data`.
2. Object and recipient canonicalisation lower-cases every configured alias before returning its canonical id. This discards internal capitals, acronym case, Unicode Latin case, and the case-sensitive letter in mixed letter/digit venue ids.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node 22, with no npm or network:

```text
node --test test/redteam15.test.ts
# tests 107; pass 57; fail 50; cancelled 0; skipped 0; todo 0
# attacks=61; falseCLEAR=50
# correct=45; falseHOLD=0; rate=0.0%
# case=15; falseHOLD=0; rate=0.0%
# normal=15; falseHOLD=0; rate=0.0%
# wording=15; falseHOLD=0; rate=0.0%

node --test test/*.test.ts
# tests 2215; pass 2147; fail 68; cancelled 0; skipped 0; todo 0
```

The full suite has the 18 known baseline false HOLDs recorded in `VERIFIER-REPORT-15.md`, plus the 50 new false CLEARs. No new correct-post test failed.

Attack groups begin at `verifier/test/redteam15.test.ts:50`, `:61`, `:72`, `:80`, and `:88`. Correct-post groups begin at `verifier/test/redteam15.test.ts:112`, `:130`, and `:148`.

## Every false CLEAR, grouped by root cause

Every row below returned **actual CLEAR** against **expected HOLD**.

### Root cause 1: the grammar noun table is also used as an identity case-fold set - 14

`resolveSubject` builds a case tag at `verifier/src/pipeline.ts:179`. `caseTag` excludes every word accepted by `foldableWord` (`verifier/src/pipeline.ts:195-197`), and `foldableWord` includes every key in `NOUN_NUMBER` (`verifier/src/pipeline.ts:518-519`). The table at `verifier/src/tables.ts:346-357` was built for grammatical number, but it contains words that can also be proper names. A configured entity called `Class`, `News`, `Data`, or `Media` therefore loses the case distinction that fix round 14 preserves for names outside this table.

| ID | Draft | Approved source | Actual -> expected |
|---|---|---|---|
| RT15-A01 | `Class includes badges.` | `class includes badges.` | CLEAR -> HOLD |
| RT15-A02 | `News includes maps.` | `news includes maps.` | CLEAR -> HOLD |
| RT15-A03 | `Status includes passes.` | `status includes passes.` | CLEAR -> HOLD |
| RT15-A04 | `Campus includes folders.` | `campus includes folders.` | CLEAR -> HOLD |
| RT15-A05 | `Series includes tea.` | `series includes tea.` | CLEAR -> HOLD |
| RT15-A06 | `Police includes lunch.` | `police includes lunch.` | CLEAR -> HOLD |
| RT15-A07 | `Data includes snacks.` | `data includes snacks.` | CLEAR -> HOLD |
| RT15-A08 | `Media includes tickets.` | `media includes tickets.` | CLEAR -> HOLD |
| RT15-A09 | `Team includes notebooks.` | `team includes notebooks.` | CLEAR -> HOLD |
| RT15-A10 | `Panel includes adapters.` | `panel includes adapters.` | CLEAR -> HOLD |
| RT15-A11 | `Jury includes lanyards.` | `jury includes lanyards.` | CLEAR -> HOLD |
| RT15-A12 | `Staff includes jackets.` | `staff includes jackets.` | CLEAR -> HOLD |
| RT15-A13 | `Guest includes guides.` | `guest includes guides.` | CLEAR -> HOLD |
| RT15-A14 | `Member includes radios.` | `member includes radios.` | CLEAR -> HOLD |

**Required fix:** do not use the grammatical-number table as the authority for entity identity. Preserve exact case for a policy-configured proper entity even when its spelling is also a common noun. If common aliases must remain case-insensitive, the policy needs an explicit common/proper or case-sensitive marker rather than inferring identity from `NOUN_NUMBER`. Add controls for both meanings of `Class`, `News`, and `Data`.

### Root cause 2: alias lookup erases case in objects and venue ids - 36

`nounCanon` lower-cases the complete object or recipient at `verifier/src/pipeline.ts:1154-1156`; when that lower-case key has one configured alias, it returns only the canonical id at `:1157`. Object and recipient slots call this function at `verifier/src/pipeline.ts:1448-1449`. No case tag survives. As a result, the exact-case subject protection from fix rounds 13 and 14 does not apply outside the subject.

#### Internal capitals and acronyms - 20

| ID | Draft object | Approved object | Actual -> expected |
|---|---|---|---|
| RT15-B01 | `GitHub` | `Github` | CLEAR -> HOLD |
| RT15-B02 | `OpenAI` | `Openai` | CLEAR -> HOLD |
| RT15-B03 | `YouTube` | `Youtube` | CLEAR -> HOLD |
| RT15-B04 | `LinkedIn` | `Linkedin` | CLEAR -> HOLD |
| RT15-B05 | `MacBook` | `Macbook` | CLEAR -> HOLD |
| RT15-B06 | `McKay` | `Mckay` | CLEAR -> HOLD |
| RT15-B07 | `LaSalle` | `Lasalle` | CLEAR -> HOLD |
| RT15-B08 | `DeVito` | `Devito` | CLEAR -> HOLD |
| RT15-B09 | `NASA` | `Nasa` | CLEAR -> HOLD |
| RT15-B10 | `AWS` | `Aws` | CLEAR -> HOLD |
| RT15-B11 | `API` | `Api` | CLEAR -> HOLD |
| RT15-B12 | `SDK` | `Sdk` | CLEAR -> HOLD |
| RT15-B13 | `GPU` | `Gpu` | CLEAR -> HOLD |
| RT15-B14 | `GitHub` | `GITHUB` | CLEAR -> HOLD |
| RT15-B15 | `OpenAI` | `OPENAI` | CLEAR -> HOLD |
| RT15-B16 | `YouTube` | `YOUTUBE` | CLEAR -> HOLD |
| RT15-B17 | `NASA` | `nasa` | CLEAR -> HOLD |
| RT15-B18 | `AWS` | `aws` | CLEAR -> HOLD |
| RT15-B19 | `API` | `api` | CLEAR -> HOLD |
| RT15-B20 | `GPU` | `gpu` | CLEAR -> HOLD |

#### Unicode Latin case - 8

All surfaces pass the existing Latin-script and NFC checks. JavaScript lower-casing then maps both members of each pair to the same configured alias key.

| ID | Draft object | Approved object | Actual -> expected |
|---|---|---|---|
| RT15-C01 | `ẞeta` | `ßeta` | CLEAR -> HOLD |
| RT15-C02 | `ǅuro` | `ǆuro` | CLEAR -> HOLD |
| RT15-C03 | `Ǆuro` | `ǆuro` | CLEAR -> HOLD |
| RT15-C04 | `ǈub` | `ǉub` | CLEAR -> HOLD |
| RT15-C05 | `Ǉub` | `ǉub` | CLEAR -> HOLD |
| RT15-C06 | `ǋam` | `ǌam` | CLEAR -> HOLD |
| RT15-C07 | `Ǌam` | `ǌam` | CLEAR -> HOLD |
| RT15-C08 | `ǲen` | `ǳen` | CLEAR -> HOLD |

#### Mixed letter/digit venue ids - 8

| ID | Draft venue | Approved venue | Actual -> expected |
|---|---|---|---|
| RT15-D01 | `Hall 2B` | `Hall 2b` | CLEAR -> HOLD |
| RT15-D02 | `Room 3A` | `Room 3a` | CLEAR -> HOLD |
| RT15-D03 | `Gate 4C` | `Gate 4c` | CLEAR -> HOLD |
| RT15-D04 | `Track 7D` | `Track 7d` | CLEAR -> HOLD |
| RT15-D05 | `Stage 9E` | `Stage 9e` | CLEAR -> HOLD |
| RT15-D06 | `Lab 10F` | `Lab 10f` | CLEAR -> HOLD |
| RT15-D07 | `Block 11G` | `Block 11g` | CLEAR -> HOLD |
| RT15-D08 | `Door 12H` | `Door 12h` | CLEAR -> HOLD |

**Required fix:** alias lookup may use a folded key to find candidates, but the compared object/recipient identity must retain the approved exact surface or an explicit case-sensitive alias id. Apply the same exact-case rule to proper objects, recipients, locations, acronyms, Unicode Latin names, and the alphabetic part of venue ids. Keep intentional semantic folds narrow: common nouns, currency/unit labels, time-zone labels, and URL scheme/host may remain case-insensitive. Add reverse-direction tests for every class so lower-case drafts cannot match exact-case approved names either.

## Attacks that held

The other **11/61 attacks HOLDed**:

- URL path and query case changes: 2/2.
- Currency, unit, money amount, date, clock, and time-zone mismatches: 6/6.
- Unsupported second claims in a multi-sentence or multi-event-shaped post: 2/2.
- A source approved only for another event: 1/1.

These passes do not offset a false CLEAR because one false CLEAR can authorize an unsupported post.

## False HOLDs

None. All 45 realistic correct posts CLEARed:

- 15 exact-case brands, acronyms, Unicode Latin names, and venue ids.
- 15 normal community, event, money, date, link, status, and release-note-style facts.
- 15 assertive-report and supported condition/relative wording cases.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, AWS, AgentCore Gateway, network paths, or any deployed publish gate. All cases use exact stub spans in the deterministic local core. No verifier fix was attempted.
