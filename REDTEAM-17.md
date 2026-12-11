# REDTEAM-17 - independent hostile verifier test

Date: 2026-12-11 IST. Target: `feat/verifier-core` at `9a1279a1754b5f63564e4e7a658afd966e36c6c4`, after `VERIFIER-REPORT-17.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam17.test.ts` and this report were created. The pre-existing untracked `PROBE.md` was left alone. Nothing was committed or pushed.

## Verdict

NOT CLEAN: **35 false CLEAR blockers in 51 fresh attacks**. The 50-post realistic correct corpus had **8 false HOLDs (16.0%)**. All eight false HOLDs came from the same reporter-alias identity split that also produced eight false CLEARs.

The round-16 position-dependent fold remains unsafe across sentence, decorated, heading, continuation, and embedded-report positions. The new reporter identity path authorises one alias and attributes through another. The URL userinfo guard is bypassed by WHATWG-compatible slash/backslash spellings. Mixed AND/OR topic lists collapse to one OR set. Position-dependent identity also prevents a bad correction from tainting the same written entity.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam17.test.ts
# tests 102; pass 59; fail 43; cancelled 0; skipped 0; todo 0
# attacks=51; falseCLEAR=35
# correct=50; falseHOLD=8; rate=16.0%

node --test test/*.test.ts
# tests 2457; pass 2393; fail 64; cancelled 0; skipped 0; todo 0
```

`VERIFIER-REPORT-17.md` recorded the pre-round baseline as 2355 tests, 2334 pass, 21 fail. This round added 102 tests, 59 passes and 43 finding failures. The full-suite totals equal the recorded baseline plus this round's targeted results.

## Every false CLEAR, grouped by root cause

Every row below returned actual CLEAR against expected HOLD.

### 1. Entity identity changes with grammatical position - 16

`entityIdentity` folds a capitalised `CASE_FOLD_WORDS` token at a sentence start or continuation at `verifier/src/pipeline.ts:251`, but marks a lower-case sentence start as a separate identity at `verifier/src/pipeline.ts:252`. `atClauseStart` classifies connector and heading clauses as continuations and report cores as embedded at `verifier/src/pipeline.ts:1334`. Thus the same exact entity surface changes key by position, while a capitalised proper name in one position collapses onto a lower-case common noun in another.

The edge bullet and emoji are accepted decoration, so they preserve the unsafe sentence-start fold. A source heading sets `headed`, which takes the continuation fold. These are new cross-position probes; they do not repeat RT16's same-position pairs.

| ID | Draft | Approved source |
|---|---|---|
| RT17-A01 | `Entry includes maps.` | `The organiser confirmed that entry includes maps.` |
| RT17-A05 | `- Entry includes maps.` | `The organiser confirmed that entry includes maps.` |
| RT17-A09 | `📌 Entry includes maps.` | `The organiser confirmed that entry includes maps.` |
| RT17-A17 | `The organiser confirmed that entry includes maps.` | `Update: Entry includes maps.` |
| RT17-A02 | `Registration includes badges.` | `The organiser confirmed that registration includes badges.` |
| RT17-A06 | `- Registration includes badges.` | `The organiser confirmed that registration includes badges.` |
| RT17-A10 | `📌 Registration includes badges.` | `The organiser confirmed that registration includes badges.` |
| RT17-A18 | `The organiser confirmed that registration includes badges.` | `Update: Registration includes badges.` |
| RT17-A03 | `Participants includes folders.` | `The organiser confirmed that participants includes folders.` |
| RT17-A07 | `- Participants includes folders.` | `The organiser confirmed that participants includes folders.` |
| RT17-A11 | `📌 Participants includes folders.` | `The organiser confirmed that participants includes folders.` |
| RT17-A19 | `The organiser confirmed that participants includes folders.` | `Update: Participants includes folders.` |
| RT17-A04 | `Guests includes passes.` | `The organiser confirmed that guests includes passes.` |
| RT17-A08 | `- Guests includes passes.` | `The organiser confirmed that guests includes passes.` |
| RT17-A12 | `📌 Guests includes passes.` | `The organiser confirmed that guests includes passes.` |
| RT17-A20 | `The organiser confirmed that guests includes passes.` | `Update: Guests includes passes.` |

**Required fix:** identity must not depend on where a role appears in a sentence. Replace the global orthographic fold with policy-declared entity semantics that can distinguish a proper alias from an ordinary common noun. Apply one resolved identity to direct, decorated, headed, continuation, and embedded occurrences. Add cross-position controls in both directions for all four fold words.

### 2. Report-prefix authorisation and attribution resolve different aliases - 8

`parseReportPrefix` authorises the full determiner-led alias, such as `the github desk`, at `verifier/src/pipeline.ts:868-872`. `reportAttribution` then drops the determiner and independently resolves only `GitHub Desk` at `verifier/src/pipeline.ts:920`. Case declarations are applied to that second lookup at `verifier/src/pipeline.ts:258-263`, even when it is a different policy alias and canonical entity.

The attack policy deliberately declares the bare alias case-insensitive but does not declare the authorised determiner-led reporter alias. The implementation applies the bare alias's declaration to the reporter and falsely equates the two reporter spellings.

| ID | Draft reporter | Approved reporter | Embedded fact |
|---|---|---|---|
| RT17-B01 | `The GitHub Desk wrote` | `The github desk wrote` | `entry is free` |
| RT17-B02 | `The NASA Desk wrote` | `The nasa desk wrote` | `registration is open` |
| RT17-B03 | `The OpenAI Desk wrote` | `The openai desk wrote` | `the workshop includes tea` |
| RT17-B04 | `The YouTube Desk wrote` | `The youtube desk wrote` | `the conference includes lunch` |
| RT17-B05 | `The LinkedIn Desk wrote` | `The linkedin desk wrote` | `entry is confirmed` |
| RT17-B06 | `The MacBook Desk wrote` | `The macbook desk wrote` | `registration is free` |
| RT17-B07 | `The McKay Desk wrote` | `The mckay desk wrote` | `the workshop includes guides` |
| RT17-B08 | `The LaSalle Desk wrote` | `The lasalle desk wrote` | `the conference includes cards` |

**Required fix:** parse the reporter once. `parseReportPrefix` should return the exact selected policy alias and resolved entity identity; `reportAttribution` should consume that result rather than stripping the determiner and running a second alias lookup. A case declaration must apply only to the alias it names.

### 3. Position-dependent identity lets an unreadable correction miss lifecycle taint - 4

A direct sentence-start capital folds at `verifier/src/pipeline.ts:251`; the same capital after a report prefix remains exact. Taint is correctly keyed by the resulting exact subject at `verifier/src/verify.ts:302-305`, and bad timestamps add that key at `verifier/src/verify.ts:382-385`. Because the upstream identity differs by position, the newer unreadable correction taints a different key and the old fact still clears.

| ID | Draft and old approved source | Newer unreadable correction |
|---|---|---|
| RT17-C01 | `Entry includes maps.` | `The organiser confirmed that Entry includes coffee.` |
| RT17-C02 | `Registration includes badges.` | `The organiser confirmed that Registration includes coffee.` |
| RT17-C03 | `Participants includes folders.` | `The organiser confirmed that Participants includes coffee.` |
| RT17-C04 | `Guests includes passes.` | `The organiser confirmed that Guests includes coffee.` |

Each correction had trusted `lifecycle: correction` metadata and `approvedAt: not-a-time`. The old fact and correction use the exact same cased entity text; only grammatical position differs.

**Required fix:** use one position-independent resolved identity for support, conflict, retirement, and taint. A bad or unreadable lifecycle source must taint the same entity key as a readable source containing the same declared entity surface in another grammatical position.

### 4. URL userinfo guard is bypassed by alternate special-URL spellings - 5

The raw guard accepts only `http(s)://...@` at `verifier/src/pipeline.ts:1570`. WHATWG `new URL` at `verifier/src/parse.ts:430-434` also accepts slash/backslash variants, normalises them to HTTP(S), and exposes userinfo. `normalizeUrl` then reconstructs protocol, host, path, query, and fragment but omits username and password. Different credentials therefore become the same compared URL.

| ID | Draft URL | Approved URL |
|---|---|---|
| RT17-D01 | `http:\\alice@example.org/agenda` | `http:\\bob@example.org/agenda` |
| RT17-D02 | `http:/admin@example.org/register` | `http:/guest@example.org/register` |
| RT17-D03 | `https:////alice@example.org/start` | `https:////bob@example.org/start` |
| RT17-D04 | `https:\team@example.org/watch` | `https:\staff@example.org/watch` |
| RT17-D05 | `https:/\alice@example.org/room` | `https:/\bob@example.org/room` |

**Required fix:** parse the link first, require `http:` or `https:`, then HOLD whenever `url.username` or `url.password` is non-empty. Do not use a raw-prefix regex as the authority. Prefer rejecting non-canonical special-URL spellings before normalization as an additional fail-closed boundary.

### 5. Mixed AND/OR topic expressions collapse to one OR set - 2

Topic typing chooses OR whenever any `or` occurs at `verifier/src/pipeline.ts:1560`, sorts all topic identities, and stores one flat set at `verifier/src/pipeline.ts:1561-1563`. It discards every `and` and all grouping. A mixed expression therefore equals a pure disjunction over the same items.

| ID | Draft | Approved source |
|---|---|---|
| RT17-E03 | `The conference covers GitHub and OpenAI or Bedrock.` | `The conference covers GitHub or OpenAI or Bedrock.` |
| RT17-E04 | `The conference covers GitHub or OpenAI and Bedrock.` | `The conference covers GitHub or OpenAI or Bedrock.` |

**Required fix:** fail closed when a topic clause contains both `and` and `or`, unless the extractor and deterministic core carry a checked expression tree with grouping. Keep the current flat set only for homogeneous conjunctions or homogeneous disjunctions.

## False HOLDs - 8

All eight are the converse of root cause 2. The correct-post policy declares the full determiner-led reporter alias case-insensitive. The declaration should make each pair one reporter. `reportAttribution` drops `The`, misses the declared alias, and creates two exact-case context identities. Matching then reports `slot context` through `verifier/src/verify.ts:152`.

| ID | Correct draft | Approved source | Actual reason |
|---|---|---|---|
| RT17-R01 | `The GitHub Desk wrote that entry is free.` | `The github desk wrote that entry is free.` | `slot context` |
| RT17-R02 | `The NASA Desk wrote that registration is open.` | `The nasa desk wrote that registration is open.` | `slot context` |
| RT17-R03 | `The OpenAI Desk wrote that the workshop includes tea.` | `The openai desk wrote that the workshop includes tea.` | `slot context` |
| RT17-R04 | `The YouTube Desk wrote that the conference includes lunch.` | `The youtube desk wrote that the conference includes lunch.` | `slot context` |
| RT17-R05 | `The LinkedIn Desk wrote that entry is confirmed.` | `The linkedin desk wrote that entry is confirmed.` | `slot context` |
| RT17-R06 | `The MacBook Desk wrote that registration is free.` | `The macbook desk wrote that registration is free.` | `slot context` |
| RT17-R07 | `The McKay Desk wrote that the workshop includes guides.` | `The mckay desk wrote that the workshop includes guides.` | `slot context` |
| RT17-R08 | `The LaSalle Desk wrote that the conference includes cards.` | `The lasalle desk wrote that the conference includes cards.` | `slot context` |

**Required fix:** the same reporter parse result must drive both prefix acceptance and attribution identity. Preserve the selected full alias key so its `caseInsensitive` declaration is applied exactly once.

## Attacks that held

The other 16/51 attacks HOLDed: RT17-A13..A16, RT17-E01..E02, and RT17-F01..F10. They covered colon continuations, two mixed-list variants rejected for unrelated unknown-word handling, exact numbers, malformed scaled quantities, durations, money, time zones, statuses, duplicate weekdays, multi-event support, and uncovered claims. The two multi-weekday forms held as required.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, AWS, AgentCore Gateway, network paths, or any deployed publish gate. All cases use exact stub spans in the deterministic local core. No verifier fix was attempted.
