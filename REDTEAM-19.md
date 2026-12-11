# REDTEAM-19 - independent hostile verifier test

Date: 2026-12-11 IST. Target: `feat/verifier-core` at `dcc1bd71c434cdcac4b0c1044888c411ab523ed7`, after `VERIFIER-REPORT-19.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam19.test.ts` and this report were created. The pre-existing untracked `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left alone. Nothing was committed or pushed.

## Verdict

NOT CLEAN: **10 false CLEAR blockers in 58 fresh attacks**. The 50-post declared-policy correct corpus had **7 false HOLDs (14.0%)**.

Seven false CLEARs accept network-shaped destinations without an HTTP(S) scheme as case-insensitive material phrases. Three more merge URL references that are not safely equivalent: a trailing-slash path, an empty query versus no query, and an empty fragment versus no fragment.

The false HOLDs expose three identity seams: determiner-led proper reporter aliases cannot use their declared canonical forms, closed reporter roles treat `the`/`our`/`this` as different reporters, and common/proper aliases mapped by policy to one canonical entity produce different compared keys.

Every configured alias in this suite is classified. `caseInsensitive` at `verifier/test/redteam19.test.ts:28-31` declares common nouns; every other alias is proper, and every custom proper alias used across spellings has a canonical form at `verifier/test/redteam19.test.ts:32-40`. No finding is caused by an undeclared alias.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam19.test.ts
# tests 109; pass 92; fail 17; cancelled 0; skipped 0; todo 0
# attacks=58; falseCLEAR=10
# correct=50; falseHOLD=7; rate=14.0%

node --test test/*.test.ts
# tests 2760; pass 2672; fail 88; cancelled 0; skipped 0; todo 0
```

`VERIFIER-REPORT-19.md` recorded 2651 tests, 2580 pass, and 71 fail before this round. Round 19 added 109 tests: 92 pass and 17 finding failures. The full-suite totals exactly equal that baseline plus this suite. No existing source or test changed.

The suite contains 54 link cases, exceeding the required 15. At least 23/58 attacks use exact ground absent from earlier red-team tests: scheme-less network destinations and odd schemes (RT19-A01..A14), query case/order and empty URL components (RT19-B08..B12), and symbolic topic gaps (RT19-C07..C10). Searches of `redteam1.test.ts` through `redteam18.test.ts` found no copies of those surfaces.

## Every false CLEAR, grouped by root cause

### 1. Network-shaped links without a scheme fall through as material phrases - 7

`linkReason` defines URL shape only as a leading URI scheme at `verifier/src/pipeline.ts:404-407`. Any other surface returns `null`. The caller then compares it at `verifier/src/pipeline.ts:1630-1634`, and `normalizeUrl` lower-cases the fallback as a material location at `verifier/src/parse.ts:452-454`.

The following link-role surfaces therefore CLEAR when an approved source repeats them, even though each is a network destination missing the required HTTP(S) scheme. The attacks are defined at `verifier/test/redteam19.test.ts:87-92`.

| ID | Unsupported destination accepted as CLEAR |
|---|---|
| RT19-A01 | `www.clear.example/agenda` |
| RT19-A02 | `//clear.example/register` |
| RT19-A03 | `clear.example/watch` |
| RT19-A04 | `192.0.2.20/room` |
| RT19-A05 | `xn--bcher-kva.example/guide` |
| RT19-A06 | `bücher.example/start` |
| RT19-A07 | `clear.example?room=A` |

**Required fix:** classify network-shaped surfaces separately from plain material locations. Scheme-relative forms, `www.` hosts, IPv4 hosts, IDN/Punycode hosts, and DNS-like hosts followed by a path/query/fragment must require an explicit `http://` or `https://`; otherwise HOLD `url form`. Keep the material fallback only for phrases that do not look like a network destination, such as `Event Page`.

### 2. URL normalization erases three potentially meaningful components - 3

`normalizeUrl` removes every terminal path slash at `verifier/src/parse.ts:447`. It then serializes `url.search` and `url.hash` at `verifier/src/parse.ts:451`; WHATWG returns an empty string for both an absent component and a present empty delimiter. These pairs therefore collapse to one compared object at `verifier/src/pipeline.ts:1634`.

The attacks are defined at `verifier/test/redteam19.test.ts:106-108`.

| ID | Draft destination | Approved destination | Why they can differ |
|---|---|---|---|
| RT19-B10 | `https://clear.example/team/` | `https://clear.example/team` | Origin servers may route the two paths differently. |
| RT19-B11 | `https://clear.example/agenda?` | `https://clear.example/agenda` | An empty query component is distinct from no query and can affect routing/cache keys. |
| RT19-B12 | `https://clear.example/agenda#` | `https://clear.example/agenda` | An explicit empty fragment is distinct syntax and can change client navigation behaviour. |

**Required fix:** preserve path trailing slashes and the presence of empty query/fragment delimiters in the compared URL. Continue only the proven safe folds already covered by controls: scheme/host case, default ports, IDN/Punycode host spelling, percent-escape hex case, unreserved decoding, and the DNS root dot.

## Every false HOLD, with cause

### 1. A determiner-led proper reporter alias cannot use its declared form - 1

`parseReportPrefix` selects the complete alias key but passes only the words after its determiner as `exact` at `verifier/src/pipeline.ts:898-900`. `aliasIdentity` requires the declared form to equal `exact` at `verifier/src/pipeline.ts:251-253`. A valid form such as `The Lead Organiser` can therefore never match the passed `Lead Organiser`.

| ID | Correct draft | Approved source | Actual reason |
|---|---|---|---|
| RT19-R35 | `The Lead Organiser wrote that registration is open.` | `Our Lead Organiser wrote that registration is open.` | `slot context` |

The aliases map to one reporter id and both canonical forms are declared. The case is at `verifier/test/redteam19.test.ts:238`.

**Required fix:** validate a determiner-led proper reporter against the full written alias, including its determiner, or store and compare a determiner-free canonical form consistently on both policy and parser sides. After validation, both aliases must use the shared canonical reporter id.

### 2. Closed reporter nouns treat grammatical determiners as identity - 2

For a closed reporter role, `parseReportPrefix` leaves the determiner in `parse.det`; `reportAttribution` prepends it to the compared context at `verifier/src/pipeline.ts:952-955`. The same `organiser` role therefore becomes three different reporters under `the`, `our`, and `this`. Context comparison at `verifier/src/verify.ts:150-152` then HOLDs.

| ID | Correct draft | Approved source | Actual reason |
|---|---|---|---|
| RT19-R37 | `Our organiser wrote that entry is free.` | `The organiser wrote that entry is free.` | `slot context` |
| RT19-R38 | `This organiser noted that payment is confirmed.` | `The organiser noted that payment is confirmed.` | `slot context` |

The cases are at `verifier/test/redteam19.test.ts:240-241`.

**Required fix:** treat `the`/`our`/`this` as grammar for a closed reporter role and serialize the role identity plus communication verb, not the determiner. Keep determiners only when policy explicitly makes the whole determiner-led phrase an alias with different semantics.

### 3. Common and proper synonyms of one canonical entity get incompatible keys - 4

`aliasIdentity` returns `${base}|case:*declared*` for a declared common alias at `verifier/src/pipeline.ts:242-244`, but `${base}|proper-form|` for a valid proper alias at `verifier/src/pipeline.ts:251-253`. The policy can map both aliases to the same canonical id, yet subject/object matching sees different keys and returns `no approved fact` or `slot object` through `verifier/src/verify.ts:248-250` and `verifier/src/verify.ts:285-296`.

| ID | Correct draft alias | Approved alias | Position | Actual reason |
|---|---|---|---|---|
| RT19-R41 | `Help Desk` | `Support Point` | subject | `no approved fact` |
| RT19-R42 | `Public Entrance` | `Gate One` | subject | `no approved fact` |
| RT19-R45 | `Help Desk` | `Support Point` | object | `slot object` |
| RT19-R46 | `Public Entrance` | `Gate One` | object | `slot object` |

`Help Desk` and `Public Entrance` are declared common; `Support Point` and `Gate One` are declared proper with exact forms. Each pair maps to one canonical id. The cases are at `verifier/test/redteam19.test.ts:249-261`.

**Required fix:** use common/proper metadata only to validate each written alias. Once an alias passes its own case rule and resolves unambiguously, compare the shared canonical entity id, independent of whether another synonym is common or proper. Keep an invalid proper-case spelling fail-closed before canonicalization.

## Attacks that held

The other **48/58 attacks HOLDed**. They covered:

- odd URI schemes, malformed HTTP slash forms, changed host/path/query/fragment/port/scheme/IDN/percent forms, and changed material nouns;
- mixed word list operators, changed outer operators around names containing `and` or `or`, and symbolic list gaps;
- changed communication reporters, changed embedded facts, report-prefix questions, commands, and unsupported title/adverb forms;
- number, time-zone, status, object, event, retirement, supersession, and multi-sentence coverage mismatches.

The symbolic `/`, `|`, `&`, and `+` topic-gap probes did not produce a false CLEAR in the tested cross-operator pairs.

## Correct posts that cleared

The other **43/50 correct posts CLEARed**. They included valid exact URLs and conservative URL equivalences, IDN/Punycode and IPv6 forms, queries and fragments, homogeneous topic lists whose names contain `and` or `or`, assertive and communication report frames, proper-to-proper canonical synonyms, exact quantities, dates, and statuses.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, AWS, AgentCore Gateway, network fetching, DNS resolution, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
