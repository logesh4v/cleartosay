# REDTEAM-37 - independent hostile verifier test

Date: 2026-12-12 IST. Target: `feat/verifier-core` at `947df1a`, after `VERIFIER-REPORT-37.md`. The reviewer wrote none of the verifier code and attempted no fix. Only `verifier/test/redteam37.test.ts` and this report were created. The pre-existing untracked `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left untouched. The repository has no configured git remote, issue tracker, or pull requests. Nothing was pushed.

## Verdict

**NOT CLEAN: 14 false CLEARs in 64 fresh attacks.** The 48-post correct corpus had **0 false HOLDs (0.0%)**.

All 14 false CLEARs share one root cause: a status cue occupies its typed status span, then the same cue repeated outside that span is consumed as the one authority phrase. Both occurrences disappear into one status/authority fact, so malformed repetitions such as `Entry is free free.` CLEAR from `Entry is free.`, in both directions. Seven status cues are affected: `free`, `open`, `full`, `cancelled`, `canceled`, `confirmed`, and `included`.

The suite contains 24 attacks aimed at round 36's `identitySurface` topic remap: one-, two-, and three-topic lists; first, middle, and final positions; policies with and without `properForms`; and both draft/source directions. All 24 HOLDed. The stated span-count risk is unreachable through a validated `Extraction`: both the topic entries in `sc.list` and `roles.topics` are derived from the same `spans.topics` array. The suite therefore attacks the closest reachable ordering and cardinality boundaries.

The other 40 attacks cover fresh ground absent from REDTEAM-1..36: repeated status/authority and number-comparator cues in both directions. The correct corpus contains 16 topic-list posts with configured names, including adjacent and complete determiner spans under both policy regimes. All 48 correct posts CLEARed. The five standing conductor rulings were not counted as findings.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test --experimental-strip-types test/redteam37.test.ts
# tests 113; pass 99; fail 14; cancelled 0; skipped 0; todo 0
# REDTEAM37 attacks=64 falseCLEAR=14
# REDTEAM37 correct=48 falseHOLD=0 rate=0.0%
# duration_ms 530.633333

node --test --experimental-strip-types --test-concurrency=1 test/*.test.ts
# tests 5627; pass 5506; fail 121; cancelled 0; skipped 0; todo 0
# duration_ms 16361.267334
```

## False CLEARs, grouped by root cause

### A repeated status cue is consumed as the authority phrase - 14

The attacks are defined at `verifier/test/redteam37.test.ts:96-103`. Every row below returned CLEAR against expected HOLD in both directions:

| IDs | Malformed text | Single-cue text |
|---|---|---|
| `RT37-B01a/b` | `Entry is free free.` | `Entry is free.` |
| `RT37-B02a/b` | `Registration is open open.` | `Registration is open.` |
| `RT37-B03a/b` | `The session is full full.` | `The session is full.` |
| `RT37-B04a/b` | `The session is cancelled cancelled.` | `The session is cancelled.` |
| `RT37-B05a/b` | `The session is canceled canceled.` | `The session is canceled.` |
| `RT37-B06a/b` | `Participants are confirmed confirmed.` | `Participants are confirmed.` |
| `RT37-B07a/b` | `Lunch is included included.` | `Lunch is included.` |

Mechanism:

1. `normalizeAuthority` scans each authority cue once and pushes one copy of its phrase at `verifier/src/pipeline.ts:322-328`, no matter how many occurrences the clause contains.
2. The first cue occurrence is already covered by its typed `status` role span.
3. `leftoverCheck` looks for the first occurrence of the consumed phrase that is not already covered at `verifier/src/pipeline.ts:2259-2271`. It skips the status-span occurrence and covers the repeated occurrence instead.
4. Both texts therefore produce the same one status tag and no leftover. The repeated word's cardinality is erased before matching.

The round-28 one-occurrence-per-cue safeguard works when neither occurrence is in a role span. It does not protect a cue whose first occurrence is already covered by a status role.

## Attacks that held

The other **50/64 attacks HOLDed**:

- All 24 round-36 attacks (`RT37-A01a..A12b`) held on `slot object`. Adjacent determiner aliases remained distinct in every tested topic-list position under both policy regimes.
- `RT37-B08a/b`, repeated `sold out`, failed closed through the subjectless-fragment grammar/support path.
- `RT37-B09a/b` and `RT37-B10a/b`, repeated `officially`, failed closed as unparsed/no approved fact.
- All 20 repeated comparator attacks (`RT37-B11a..B20b`) failed closed through comparator placement or absence of an approved fact.

## Round-36 risk analysis

The topic-remap attacks begin at `verifier/test/redteam37.test.ts:81`. Topic spans enter `sc.list` by iterating `spans.topics` at `verifier/src/pipeline.ts:729-733`; `roles.topics` is mapped from the same array at `verifier/src/pipeline.ts:754-756`. The remap guard compares those two derived lengths at `verifier/src/pipeline.ts:2742-2746`. A normal JSON extraction cannot make the lengths differ after `checkSpans` succeeds. Malformed missing, empty, non-array, invalid, or overlapping topic spans HOLD before the remap. The reachable one-, two-, and three-span order/cardinality cases all retained identity correctly.

## Correct corpus

All **48/48 correct posts CLEARed**. `RT37-R01..R16` are the required topic-list and configured-name controls. They cover one to three topics, AND and OR lists, adjacent and complete determiner spans, every list position, and policies with and without `properForms`.

`RT37-R17..R48` cover relations, recipients, contextual status, dates and times, exact `may`, tense, requirements, money, capacity, duration, location, progressive forms, material links, compact facts, short status, provision, single comparators, and the seven single status cues implicated by the false CLEARs.

## Full-suite comparison

The target report recorded 5514 tests, 5407 pass, and 107 known failures at `947df1a`. REDTEAM-37 adds 113 tests: 99 pass and 14 fail. The serial full run therefore produced 5627 tests, 5506 pass, and 121 fail, exactly the target totals plus this suite.

I captured every `not ok` name from the serial run. The 14 new failures are exactly `red-team-37 attack RT37-B01a` through `RT37-B07b`. Removing those names leaves the same 107 previously failing names and categories recorded by `VERIFIER-REPORT-37.md`: 85 older red-team names, 7 realistic controls, 4 fuzz controls, 2 sample controls, 2 named cases, 2 `inv22` cases, and one each in `clear`, `inv6`, `inv18`, `inv28`, and `inv32`. No previous failing name disappeared, changed, or was joined by a non-REDTEAM-37 name. The timing-sensitive `red-team-2 long input stays below one second and fails closed` test passed.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, TypeScript compilation beyond `--experimental-strip-types`, AWS, AgentCore Gateway, network fetching, DNS, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted. The full suite was run once, serially, because host memory was tight.
