# REDTEAM-20 - independent hostile verifier test

Date: 2026-12-11 IST. Target: `feat/verifier-core` at `fd883698ca9f643fd3ac2f60ab86c0786e8e1642`, after `VERIFIER-REPORT-20.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam20.test.ts` and this report were created. The pre-existing untracked `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left alone. Nothing was committed or pushed.

## Verdict

NOT CLEAN: **23 false CLEAR blockers in 66 fresh attacks**. The 50-post declared-policy correct corpus had **0 false HOLDs (0.0%)**.

All 23 blockers are LINK-role surfaces that the fixed `networkShaped` token grammar does not recognise. `linkReason` therefore treats them as material locations, and a repeated unsupported destination CLEARs. The misses cover unusual or malformed dotted hosts, scheme-less IPv6, email addresses and handles, internal single-label hosts, wrappers around scheme-less hosts, and local/relative/UNC file paths.

The round-19 fixes for URL component preservation, determiner-led reporter aliases, closed reporter determiners, and common/proper canonical keys survived the new controls. No two different reporters or entity ids merged in this suite, invalid proper-case spellings HOLDed, and all ten unequal URL-component pairs HOLDed. RT3-C25's `/register/` versus `/register` case was not counted as a false HOLD; the only trailing-slash correct control used the same slash on both sides.

Every configured alias used by the suite is declared common or proper at `verifier/test/redteam20.test.ts:13-47`. No HOLD in the correct corpus came from an undeclared alias.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam20.test.ts
# tests 117; pass 94; fail 23; cancelled 0; skipped 0; todo 0
# attacks=66; falseCLEAR=23
# correct=50; falseHOLD=0; rate=0.0%

node --test test/*.test.ts
# tests 2885; pass 2790; fail 95; cancelled 0; skipped 0; todo 0
```

`VERIFIER-REPORT-20.md` recorded 2768 tests, 2696 pass, and 72 fail before this round. Round 20 added 117 tests: 94 pass and 23 finding failures. The full-suite totals exactly equal that baseline plus this suite.

The suite has 54 link cases: 34 attacks and 20 correct posts. The 24 RT20-A attacks are fresh ground, 36.4% of all 66 attacks: scheme-less IPv6; email/handle surfaces; single-label/internal hosts; unusual or malformed DNS-shaped tokens; wrapped hosts; and local, relative, home-relative, and UNC paths. The remaining attacks cover URL component inequality, reporter isolation, canonical alias isolation, case validation, event scope, retirement, supersession, coverage, negation, and comparators.

## Every false CLEAR, grouped by root cause

All six groups reach the same unsafe fallback. `NETWORK_TOKEN` is an allowlist of recognised network forms at `verifier/src/pipeline.ts:432-441`; `networkShaped` checks only whitespace-delimited tokens against it at `verifier/src/pipeline.ts:444-446`. A miss returns `null` from `linkReason` at `verifier/src/pipeline.ts:448-450`, after which `normalizeUrl` lower-cases the surface as a material location at `verifier/src/parse.ts:463-465`. The attack surfaces are defined at `verifier/test/redteam20.test.ts:85-94`.

### 1. Unusual or malformed dotted host shapes fall outside the DNS token grammar - 7

| ID | Unsupported LINK surface accepted as CLEAR |
|---|---|
| RT20-A01 | `clear.1` |
| RT20-A02 | `clear.x` |
| RT20-A03 | `clear.123` |
| RT20-A11 | `_service._tcp.clear.example` |
| RT20-A12 | `clear_example.org/path` |
| RT20-A13 | `-clear.example/path` |
| RT20-A14 | `clear-.example/path` |

`DNS_LABEL` requires an alphanumeric first and last character, while the bare-host branch requires a letter TLD of at least two characters. That makes both unusual network-looking destinations and invalid DNS-looking destinations fall through as ordinary material text.

**Required fix:** make LINK validation fail closed on address-shaped dotted tokens, including unusual TLD spelling and invalid DNS punctuation. A malformed or unsupported host must HOLD `url form`; only an explicit allowlisted material phrase should reach the material-location comparison.

### 2. Scheme-less IPv6 is not recognised - 2

| ID | Unsupported LINK surface accepted as CLEAR |
|---|---|
| RT20-A04 | `[2001:db8::1]/agenda` |
| RT20-A05 | `2001:db8::1/agenda` |

Neither the bracketed nor unbracketed IPv6 form matches `NETWORK_TOKEN`. The scheme-relative bracketed control `//[2001:db8::1]/agenda` correctly HOLDed.

**Required fix:** classify bracketed and unbracketed IPv6 destination shapes as network-shaped before the material fallback. Without explicit `http://` or `https://`, HOLD `url form`.

### 3. Email addresses and social handles become material locations - 3

| ID | Unsupported LINK surface accepted as CLEAR |
|---|---|
| RT20-A06 | `events@clear.example` |
| RT20-A07 | `user+tag@clear.example` |
| RT20-A08 | `@clear-events` |

The grammar has no email or handle branch. An email destination needs an explicit supported scheme, and a social handle is not a supported HTTP(S) link.

**Required fix:** reject `local@host` and leading-`@` handle shapes in a LINK role unless a separately specified link type supports them. Under the current HTTP(S)-or-material contract, HOLD `url form`.

### 4. Internal single-label hosts with paths become material locations - 2

| ID | Unsupported LINK surface accepted as CLEAR |
|---|---|
| RT20-A09 | `localhost/agenda` |
| RT20-A10 | `intranet/register` |

The host-and-path branch requires at least one dot, so internal hostnames are accepted as case-insensitive material phrases.

**Required fix:** recognise single-label host/path forms as network-shaped in LINK roles, or replace heuristic recognition with a closed material-location allowlist. Require an explicit supported scheme for the host forms.

### 5. Wrappers hide a scheme-less host from start-anchored patterns - 4

| ID | Unsupported LINK surface accepted as CLEAR |
|---|---|
| RT20-A15 | `(clear.example/agenda)` |
| RT20-A16 | `[clear.example/agenda]` |
| RT20-A17 | `<clear.example/agenda>` |
| RT20-A18 | `see(clear.example/agenda)` |

The token patterns are start-anchored and `networkShaped` does not strip or reject wrappers. Because the whole LINK span is not one valid URL, these surfaces should not be compared as material locations.

**Required fix:** require a LINK span to be either one strict HTTP(S) URL or one explicitly allowed material phrase. Reject enclosing wrappers or embedded URL-shaped substrings as `url form`; punctuation belongs outside the LINK span.

### 6. Local, relative, home-relative, and UNC paths become material locations - 5

| ID | Unsupported LINK surface accepted as CLEAR |
|---|---|
| RT20-A19 | `/tmp/event/agenda.html` |
| RT20-A20 | `./agenda.html` |
| RT20-A21 | `../register/index.html` |
| RT20-A22 | `~/event/agenda` |
| RT20-A23 | `\\clear.example\share` |

These paths have no URI scheme and do not match `networkShaped`, so the verifier approves machine-local destinations as if they were named event pages.

**Required fix:** reject absolute, dot-relative, home-relative, Windows drive, and UNC path shapes in LINK roles. The current verifier supports HTTP(S) URLs and plain named material locations, not filesystem paths.

## False HOLDs

None. All **50/50 realistic correct posts CLEARed**. The corpus begins at `verifier/test/redteam20.test.ts:188` and includes 20 valid links, 8 reporter cases, 8 common/proper synonym cases across subject and object positions, and 14 ordinary quantity/date/status/object posts.

The link controls at `verifier/test/redteam20.test.ts:193-216` include exact empty `?`, empty `#`, and combined `?#` forms; repeated slashes; host/scheme case; default ports; IDN/Punycode; safe percent folds; IPv6 equivalence; dot-segment resolution; reserved escapes; and an exact trailing-slash pair. Reporter controls at `verifier/test/redteam20.test.ts:218-232` use policy-declared determiner-led synonyms and closed reporters. Alias controls at `verifier/test/redteam20.test.ts:234-252` confirm common/proper synonyms share one id only when policy maps them together.

## Attacks that held

The other **43/66 attacks HOLDed**. They include the scheme-relative IPv6 control, all ten unequal URL component pairs, all ten changed reporter identity/number/verb pairs, all twelve different-entity or invalid-proper-case alias pairs, and all ten general trust-boundary mismatches.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, AWS, AgentCore Gateway, network fetching, DNS resolution, filesystem access, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
