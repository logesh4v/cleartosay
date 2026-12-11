# REDTEAM-16 - independent hostile verifier test

Date: 2026-12-11 IST. Target: `feat/verifier-core` at `d6cd644235c56d154aa805e9a1019011587948ff`, after `VERIFIER-REPORT-16.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam16.test.ts` and this report were created. The pre-existing untracked `PROBE.md` was left alone. Nothing was committed or pushed.

## Verdict

NOT CLEAN: 50 false CLEAR blockers in 60 fresh attacks. The 50-post realistic corpus had 15 false HOLDs (30.0%). All 15 false HOLDs came from the new folded `entityScope` lifecycle/conflict behavior. The other 35 correct value, event, report, context, status, list, link, and multi-sentence posts had 0 false HOLDs.

The round-15 fix closed its direct exact-case entity-slot probes, but six broader seams remain:

1. The four nouns in `CASE_FOLD_WORDS` still lose exact case even when a policy configures them as proper entity names.
2. Explicit context spans are lower-cased wholesale, so case-sensitive names inside them collapse.
3. Communication-report attribution is lower-cased wholesale, so case-sensitive reporter aliases collapse.
4. Generic event recognition uses substring containment, so distinct compound entities containing `workshop`, `session`, `conference`, or `meetup` all become `THIS_EVENT`.
5. URL normalization omits userinfo, so different approved destinations with usernames or passwords compare equal.
6. Date parsing consumes every weekday and retains only the last one, so a contradictory extra weekday disappears.

The new folded `entityScope` also causes false HOLDs by merging distinct case-sensitive entities for conflict, retirement, and taint.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam16.test.ts
# tests 111; pass 46; fail 65; cancelled 0; skipped 0; todo 0
# attacks=60; falseCLEAR=50
# correct=50; falseHOLD=15; rate=30.0%
# scope=15; falseHOLD=15; rate=100.0%
# value=15; falseHOLD=0; rate=0.0%
# prose=20; falseHOLD=0; rate=0.0%

node --test test/*.test.ts
# tests 2342; pass 2259; fail 83; cancelled 0; skipped 0; todo 0
```

The full-suite failures are the 18 known baseline false HOLDs from `VERIFIER-REPORT-16.md`, plus this round's 50 false CLEARs and 15 false HOLDs. The ten fresh attack controls for exact numbers, durations, money, clock seconds, time zones, URL paths, statuses, topic lists, multi-sentence coverage, and event scope all HOLDed.

## Every false CLEAR, grouped by root cause

Every row below returned actual CLEAR against expected HOLD.

### 1. Closed clause-initial fold nouns can be proper names - 12

`entityIdentity` folds a clause-initial word whenever it appears in the fixed set at `verifier/src/pipeline.ts:216`. The set unconditionally contains `entry`, `registration`, `participants`, and `guests` at `verifier/src/tables.ts:348-352`. Policy aliases can still configure each spelling as an entity. Direct clauses and embedded report clauses therefore lose a real name/common-word case distinction in both directions.

| ID | Draft | Approved source |
|---|---|---|
| RT16-A01 | `Entry includes maps.` | `entry includes maps.` |
| RT16-A05 | `entry includes maps.` | `Entry includes maps.` |
| RT16-A09 | `The organiser confirmed that Entry includes maps.` | `The organiser confirmed that entry includes maps.` |
| RT16-A02 | `Registration includes badges.` | `registration includes badges.` |
| RT16-A06 | `registration includes badges.` | `Registration includes badges.` |
| RT16-A10 | `The organiser confirmed that Registration includes badges.` | `The organiser confirmed that registration includes badges.` |
| RT16-A03 | `Participants includes folders.` | `participants includes folders.` |
| RT16-A07 | `participants includes folders.` | `Participants includes folders.` |
| RT16-A11 | `The organiser confirmed that Participants includes folders.` | `The organiser confirmed that participants includes folders.` |
| RT16-A04 | `Guests includes passes.` | `guests includes passes.` |
| RT16-A08 | `guests includes passes.` | `Guests includes passes.` |
| RT16-A12 | `The organiser confirmed that Guests includes passes.` | `The organiser confirmed that guests includes passes.` |

Required fix: replace the global word list with explicit per-policy case-insensitive alias metadata, or reject a policy that configures a case-sensitive entity on a folded spelling. Support, lifecycle, and source parsing must use the same declared identity rule. Add proper-name and common-noun controls for all four words in both directions and after a report prefix.

### 2. Context normalization discards proper-name case - 12

Every explicit context surface is converted to lower case at `verifier/src/pipeline.ts:1421-1423`. Context is a compared slot, but it bypasses `entityIdentity` and has no typed identity for a name inside `for ...`. The source-scan guard does not cover this path.

| ID | Draft context | Approved context |
|---|---|---|
| RT16-B01 | `for NASA staff` | `for nasa staff` |
| RT16-B02 | `for GitHub members` | `for github members` |
| RT16-B03 | `for OpenAI guests` | `for openai guests` |
| RT16-B04 | `for YouTube creators` | `for youtube creators` |
| RT16-B05 | `for LinkedIn members` | `for linkedin members` |
| RT16-B06 | `for MacBook owners` | `for macbook owners` |
| RT16-B07 | `for McKay students` | `for mckay students` |
| RT16-B08 | `for LaSalle alumni` | `for lasalle alumni` |
| RT16-B09 | `for DeVito volunteers` | `for devito volunteers` |
| RT16-B10 | `for NASA speakers` | `for nasa speakers` |
| RT16-B11 | `for GitHub sponsors` | `for github sponsors` |
| RT16-B12 | `for OpenAI organisers` | `for openai organisers` |

Required fix: parse context into a closed relation plus typed entity or role slots. Preserve exact entity identity through `entityIdentity`; fold only declared common-role words. Until that exists, a context containing a policy alias whose exact identity cannot be preserved should HOLD rather than matching a lower-cased string.

### 3. Communication attribution discards reporter case - 8

`reportAttribution` lower-cases the complete accepted prefix at `verifier/src/pipeline.ts:867-870`, and the resulting attribution is lower-cased again with all contexts at `verifier/src/pipeline.ts:1421-1423`. A configured reporter called `GitHub` therefore matches a different configured surface `github`.

| ID | Draft reporter | Approved reporter | Embedded fact |
|---|---|---|---|
| RT16-C01 | `The GitHub wrote` | `The github wrote` | `Entry is free.` |
| RT16-C02 | `The NASA wrote` | `The nasa wrote` | `Registration is open.` |
| RT16-C03 | `The OpenAI wrote` | `The openai wrote` | `the workshop includes tea.` |
| RT16-C04 | `The YouTube wrote` | `The youtube wrote` | `the conference includes lunch.` |
| RT16-C05 | `The LinkedIn wrote` | `The linkedin wrote` | `Entry is free.` |
| RT16-C06 | `The MacBook wrote` | `The macbook wrote` | `Registration is open.` |
| RT16-C07 | `The McKay wrote` | `The mckay wrote` | `the workshop includes maps.` |
| RT16-C08 | `The LaSalle wrote` | `The lasalle wrote` | `the conference includes badges.` |

Required fix: make attribution a typed slot with reporter identity and communication relation. Resolve the reporter through `entityIdentity` and preserve exact case; do not store the whole prefix as a lower-cased opaque string.

### 4. Generic event substring matching collapses distinct entities - 8

`resolveSubject` maps a subject to `THIS_EVENT` when the folded surface equals or merely contains any generic event phrase at `verifier/src/pipeline.ts:181-183`. The containment branch erases the rest of a compound identity. Distinct policy aliases such as `workshop alpha` and `workshop beta` therefore become the same subject.

| ID | Draft subject | Approved subject |
|---|---|---|
| RT16-D01 | `workshop alpha` | `workshop beta` |
| RT16-D02 | `session east` | `session west` |
| RT16-D03 | `conference red` | `conference blue` |
| RT16-D04 | `meetup north` | `meetup south` |
| RT16-D05 | `the workshop alpha` | `the workshop beta` |
| RT16-D06 | `the conference red` | `the conference blue` |
| RT16-D07 | `our meetup north` | `our meetup south` |
| RT16-D08 | `this event alpha` | `this event beta` |

Required fix: recognize a generic event only by an exact closed shape after allowed determiner normalization. A longer configured alias must resolve through policy identity and must never become `THIS_EVENT` because it contains a generic noun.

### 5. URL normalization drops userinfo - 4

`normalizeUrl` reconstructs only protocol, host, path, query, and fragment at `verifier/src/parse.ts:429-431`. `URL.username` and `URL.password` are omitted. Different approved URLs therefore produce the same compared object.

| ID | Draft URL | Approved URL |
|---|---|---|
| RT16-E01 | `https://alice@example.org/agenda` | `https://bob@example.org/agenda` |
| RT16-E02 | `https://admin@example.org/register` | `https://guest@example.org/register` |
| RT16-E03 | `https://alice:one@example.org/start` | `https://alice:two@example.org/start` |
| RT16-E04 | `https://team@example.org/watch?room=A` | `https://staff@example.org/watch?room=A` |

Required fix: fail closed on any HTTP URL with non-empty username or password. If userinfo must be supported later, preserve it exactly in the normalized identity and prohibit password material from receipts and logs.

### 6. Multiple weekdays collapse to the last weekday - 6

The weekday loop at `verifier/src/parse.ts:299-300` strikes every weekday it finds and overwrites `statedWeekday` each time. Each attack contains an extra contradictory weekday followed by the weekday that matches the date, so the contradiction disappears and the malformed date supports CLEAR.

| ID | Draft and approved date |
|---|---|
| RT16-F01 | `Sunday Monday 14 June 2027` |
| RT16-F02 | `Monday Tuesday 15 June 2027` |
| RT16-F03 | `Tuesday Wednesday 16 June 2027` |
| RT16-F04 | `Wednesday Thursday 17 June 2027` |
| RT16-F05 | `Thursday Friday 18 June 2027` |
| RT16-F06 | `Friday Saturday 19 June 2027` |

Required fix: count weekday tokens before consuming them and reject any date surface with more than one weekday. Keep the existing calendar consistency check for the single-weekday case.

## False HOLDs

All 15 false HOLDs came from treating the lower-cased alias base as lifecycle identity. `subjectMatch` compares `entityScope` at `verifier/src/verify.ts:127-129`; marked conflicts then retire facts through `slotsConflict` at `verifier/src/verify.ts:210-212`; and taint keys also use `entityScope` at `verifier/src/verify.ts:299-301`.

### Folded conflict scope merges distinct proper entities - 8

Each case had an exact supporting fact for the draft plus a different fact for a separately cased proper entity. The exact support was found, but the second entity was treated as a conflict.

| ID | Correct draft | Other entity fact | Actual reason |
|---|---|---|---|
| RT16-S01 | `GitHub includes tea.` | `Github includes coffee.` | `conflict` |
| RT16-S02 | `NASA includes maps.` | `Nasa includes folders.` | `conflict` |
| RT16-S03 | `OpenAI includes badges.` | `Openai includes passes.` | `conflict` |
| RT16-S04 | `YouTube includes lunch.` | `Youtube includes dinner.` | `conflict` |
| RT16-S05 | `LinkedIn includes guides.` | `Linkedin includes cards.` | `conflict` |
| RT16-S06 | `MacBook includes adapters.` | `Macbook includes cables.` | `conflict` |
| RT16-S07 | `McKay includes stickers.` | `Mckay includes notebooks.` | `conflict` |
| RT16-S08 | `LaSalle includes radios.` | `Lasalle includes lanyards.` | `conflict` |

### Folded retirement scope removes another entity's exact fact - 4

Each correct draft had an exact old source. A newer marked correction described a separately cased proper entity. Folded scope treated the correction as the same subject and retired the exact source.

| ID | Correct draft | Unrelated correction | Actual reason |
|---|---|---|---|
| RT16-S9 | `GitHub is open.` | `Updated: Github is full.` | `no approved fact` |
| RT16-S10 | `NASA is open.` | `Updated: Nasa is cancelled.` | `no approved fact` |
| RT16-S11 | `OpenAI is free.` | `Updated: Openai is full.` | `no approved fact` |
| RT16-S12 | `YouTube is confirmed.` | `Updated: Youtube is cancelled.` | `no approved fact` |

### Folded taint scope propagates another entity's unreadable source - 3

Each exact source was valid. A separate source for the differently-cased entity contained an unreadable pronoun clause and should have quarantined only that entity.

| ID | Correct draft | Unreadable source subject | Actual reason |
|---|---|---|---|
| RT16-S13 | `GitHub includes tea.` | `Github` | `tainted source` |
| RT16-S14 | `NASA includes maps.` | `Nasa` | `tainted source` |
| RT16-S15 | `OpenAI includes badges.` | `Openai` | `tainted source` |

Required fix for all 15: lifecycle scope needs an explicit identity family declared by policy. Do not derive that family by removing the exact-case suffix from every alias. Proper entities with different exact identities must remain separate for candidate selection, conflict, cancellation, containment, retirement, and taint. If aliases intentionally denote the same entity across case variants, the policy must declare that relationship rather than the verifier inferring it from lower-casing.

## Attacks that held

The other 10/60 attacks HOLDed. They covered a 30-digit number mismatch, a duration mismatch, an AUD/CAD mismatch, clock-second and time-zone mismatches, an encoded-path URL mismatch, a status mismatch, an exact-case topic-list mismatch, and two multi-sentence posts whose second fact was approved only for another event.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, AWS, AgentCore Gateway, network paths, or any deployed publish gate. All cases use exact stub spans in the deterministic local core. No verifier fix was attempted.
