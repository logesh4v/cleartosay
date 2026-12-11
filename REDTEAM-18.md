# REDTEAM-18 - independent hostile verifier test

Date: 2026-12-11 IST. Target: `feat/verifier-core` at `34155dcf2bd8706c1121e6b2c468b44be652fac0`, after `VERIFIER-REPORT-18.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam18.test.ts` and this report were created. The pre-existing untracked `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left alone. Nothing was committed or pushed.

## Verdict

NOT CLEAN: **12 false CLEAR blockers in 52 fresh attacks**. The 50-post declared-policy correct corpus had **13 false HOLDs (26.0%)**.

All 12 false CLEARs are malformed URL-shaped links accepted as approved destinations. The false HOLDs expose four separate seams: two aliases mapped to one canonical entity do not match, communication-report attribution keeps a determiner outside the resolved reporter identity, URL normalization misses equivalent percent/host forms, and mixed-list detection scans words inside approved topic names rather than only list connectors.

Every configured alias in this suite is classified. `caseInsensitive` lists common nouns; every other configured alias is a proper name. No finding is caused by an undeclared alias.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam18.test.ts
# tests 103; pass 78; fail 25; cancelled 0; skipped 0; todo 0
# attacks=52; falseCLEAR=12
# correct=50; falseHOLD=13; rate=26.0%

node --test test/*.test.ts
# tests 2639; pass 2545; fail 94; cancelled 0; skipped 0; todo 0
```

`VERIFIER-REPORT-18.md` recorded 2536 tests, 2467 pass, and 69 fail before this round. Round 18 added 103 tests: 78 pass and 25 finding failures. The full-suite totals exactly equal that baseline plus this suite.

## Every false CLEAR, grouped by root cause

### 1. URL-shaped parse failures fall through as plain material locations - 10

`linkReason` catches a `new URL` exception and returns no error at `verifier/src/pipeline.ts:385-387`. The caller therefore accepts the role at `verifier/src/pipeline.ts:1569-1573`; `normalizeUrl` also catches and lower-cases it as though it were a phrase such as "Event Page" at `verifier/src/parse.ts:430-437`. An approved source repeating the same malformed port, host, bracket, or Punycode surface then equals the draft and returns CLEAR.

| ID | Malformed approved destination |
|---|---|
| RT18-C01 | `https://example.org:65536/agenda` |
| RT18-C02 | `https://example.org:99999/register` |
| RT18-C03 | `https://example.org:abc/watch` |
| RT18-C04 | `https://example.org:-1/room` |
| RT18-C05 | `https://exa%mple.org/guide` |
| RT18-C06 | `https://%65xample%.org/start` |
| RT18-C07 | `https://[::1/agenda` |
| RT18-C08 | `https://[2001:db8::1/register` |
| RT18-C09 | `https://xn--/agenda` |
| RT18-C10 | `https://xn--a.example/agenda` |

All ten surfaces throw in Node 22 `new URL`. The test cases are at `verifier/test/redteam18.test.ts:115-135`.

**Required fix:** distinguish a non-URL material phrase from a URL-shaped parse failure. If a link role begins with a URI scheme, especially `http:` or `https:`, a `new URL` exception must return `url form` and HOLD. Keep the material-location fallback only for a surface that is not URL-shaped.

### 2. Invalid percent escapes are accepted as valid paths - 2

WHATWG `new URL` accepts invalid path escapes literally. `linkReason` checks protocol, slash form, and userinfo at `verifier/src/pipeline.ts:385-391`, but never validates each percent sign. `normalizeUrl` then preserves the malformed path at `verifier/src/parse.ts:430-434`. Identical invalid escapes in draft and source return CLEAR.

| ID | Malformed approved destination |
|---|---|
| RT18-C11 | `https://example.org/%zz` |
| RT18-C12 | `https://example.org/%0G` |

**Required fix:** before normalization, require every `%` in a parsed URL to be followed by exactly two hexadecimal digits. HOLD malformed escapes as `url form`. Add controls for valid mixed-case escapes and encoded UTF-8.

## False HOLDs, grouped by cause

### 1. Proper aliases lose canonical synonym identity - 2

RT18-R07 maps both `community hub` and `member centre` to canonical id `community-hub`. RT18-R08 maps both `main auditorium` and `auditorium alpha` to `auditorium`. Every alias is declared proper and each surface keeps the same case in draft and source. Both pairs should therefore resolve to the same configured entity.

`aliasIdentity` includes the alias lookup text and surface in every proper key at `verifier/src/pipeline.ts:235-243`. Two explicitly configured aliases with the same singleton canonical id become different compared identities and both posts HOLD `no approved fact`.

| ID | Draft alias | Approved alias | Actual reason |
|---|---|---|---|
| RT18-R07 | `Community Hub` | `Member Centre` | `no approved fact` |
| RT18-R08 | `Main Auditorium` | `Auditorium Alpha` | `no approved fact` |

The controls are at `verifier/test/redteam18.test.ts:201-208`.

**Required fix:** retain exact-case protection while preserving the canonical alias family. Two configured aliases whose only id is the same canonical entity must compare as that entity when each written form is valid. If the current policy cannot state each proper alias's canonical capitalization, add that explicit metadata rather than discarding either case safety or alias synonymy.

### 2. Communication attribution keeps the determiner outside reporter identity - 4

The policy maps `the release desk` and `our release desk` to the same `release-desk` entity and declares both aliases common. `parseReportPrefix` correctly resolves the selected full alias. `reportAttribution` then serializes `parse.det` separately at `verifier/src/pipeline.ts:917-922`. The resulting contexts differ only as `attributed: the ...` versus `attributed: our ...`, causing `slot context` even though policy says both complete aliases are the same reporter.

| ID | Correct draft prefix | Approved prefix | Actual reason |
|---|---|---|---|
| RT18-R09 | `The Release Desk wrote that` | `Our Release Desk wrote that` | `slot context` |
| RT18-R10 | `Our Release Desk wrote that` | `The Release Desk wrote that` | `slot context` |
| RT18-R11 | `The Release Desk wrote that` | `Our Release Desk wrote that` | `slot context` |
| RT18-R12 | `Our Release Desk wrote that` | `The Release Desk wrote that` | `slot context` |

The controls are at `verifier/test/redteam18.test.ts:210-221`.

**Required fix:** once the complete determiner-led alias resolves to a canonical reporter, build attribution from that resolved reporter identity and the communication tail. Do not append the determiner a second time as an independent identity component. Keep distinct determiners only when policy resolves the complete aliases to different entities.

### 3. Equivalent URL forms remain different compared objects - 3

`normalizeUrl` lower-cases protocol and host but otherwise uses `url.pathname` and `url.host` verbatim at `verifier/src/parse.ts:430-434`. It therefore misses three standard equivalences:

| ID | Draft URL | Approved URL | Actual reason |
|---|---|---|---|
| RT18-R20 | `%2Fagenda` | `%2fagenda` | `slot object` |
| RT18-R21 | `/%7Eteam` | `/~team` | `slot object` |
| RT18-R22 | `example.org.` | `example.org` | `slot object` |

Percent-escape hexadecimal digits are case-insensitive. Percent-encoded unreserved `~` is equivalent to its literal form. A terminal DNS root dot names the same host. The controls are at `verifier/test/redteam18.test.ts:229-235`.

**Required fix:** canonicalize valid percent escapes to uppercase, decode percent-encoded unreserved characters, and normalize a terminal root dot on DNS hostnames. Do not decode reserved path separators such as `%2F`. Keep query and fragment content under the same conservative rules.

### 4. Mixed-list detection reads words inside approved topic aliases - 4

The detector searches all of `lowText` for both words at `verifier/src/pipeline.ts:1552-1555`. It cannot distinguish a list connector from `and` or `or` inside an approved multi-word topic. These homogeneous two-topic lists all HOLD `mixed and/or` even against identical approved sources:

| ID | Correct topic list |
|---|---|
| RT18-R23 | `Research and Development or Nova` |
| RT18-R24 | `Design or Delivery and Strands` |
| RT18-R25 | `Research and Development or Gateway` |
| RT18-R26 | `Design or Delivery and Nova` |

The aliases `research and development` and `design or delivery` are configured proper names. The controls are at `verifier/test/redteam18.test.ts:238-244`.

**Required fix:** classify list operators only from uncovered text between adjacent topic spans. Words inside topic spans, the subject, or a report prefix must not count as list connectors. HOLD only when those positional connector gaps contain both AND and OR.

## Attacks that held

The other **40/52 attacks HOLDed**. They covered:

- per-event common/proper declarations, overlapping aliases, and a multi-word alias whose shorter component alone is case-insensitive;
- an overlapping long reporter alias whose shorter reporter is declared common;
- changed facts under accepted communication-report prefixes;
- valid URLs with different non-default ports, IDNs, encoded separators, queries, and fragments;
- six new mixed AND/OR list shapes;
- exact number, unit, duration, money, time-zone, and status mismatches;
- an uncovered third sentence and support from the wrong event.

## Correct posts that cleared

The other **37/50 correct posts CLEARed**. They included common nouns declared case-insensitive in multiple positions, one word common in one policy but proper in another, valid IDN/Punycode and default-port URL equivalence, numbers, units, money, dates, statuses, homogeneous lists, and complete two- and three-sentence event posts.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, AWS, AgentCore Gateway, network fetching, DNS resolution, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
