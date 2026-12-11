# VERIFIER-REPORT-21 - fix round 20 against REDTEAM-20

Date: 2026-12-11 IST. Branch `feat/verifier-core`, started from `fd88369`. Node v22.23.2, no install, no network. Nothing pushed. `PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` were not touched.

## Commits

| sha | content |
|---|---|
| `32cd8e8` | `REDTEAM-20.md` and `verifier/test/redteam20.test.ts`, exactly as the red team wrote them |
| `4de0d72` | the fix: `verifier/src/pipeline.ts` only (+13 lines) |
| `4ab57cf` | own tests: `verifier/test/invariants20.test.ts` (4 tests) |
| this commit | this report |

No `redteam*.test.ts`, no shared fixture, no `src/parse.ts` code, and no earlier `invariants*.test.ts` file was edited.

## Result

`node --test test/*.test.ts` from `verifier/`:

| run | tests | pass | fail |
|---|---|---|---|
| before (`fd88369` + RT20 suite, `32cd8e8`) | 2885 | 2790 | 95 |
| after (`4ab57cf`) | 2889 | 2817 | 72 |

`node --test test/redteam20.test.ts`: 117 tests, 117 pass. Its own counters: `attacks=66 falseCLEAR=0`, `correct=50 falseHOLD=0 rate=0.0%`.

The sorted `not ok` lists before and after differ only by the 23 removed `red-team-20 attack` entries: none added. The remaining 72 are the 71 known held-back correct posts plus the ruled RT3-C25, all false HOLDs on correct posts; no attack fails anywhere, so every suite has 0 false CLEAR.

| suite | attacks false CLEAR | correct false HOLD | before this round |
|---|---|---|---|
| RT20 | 0/66 | 0/50 | 23/66, 0/50 |
| RT19 | 0/58 | 0/50 | same |
| RT18 | 0/52 | 2/50 | same |
| RT17 | 0/51 | 0/50 | same |
| RT16 | 0/60 | 3/50 | same |
| RT15 | 0/61 | 3/45 | same |
| RT14 | 0/54 | 9/45 | same |
| RT13 | 0/76 | 9/45 | same |
| RT12 | 0/88 | 8/45 | same |
| RT11 | 0/68 | 13/45 | same |
| RT10 | 0/101 | 9/45 | same |
| RT9 | 0/69 | 0/45 | same |
| RT8 | 0/70 | 0/46 | same |
| RT7 | 0/91 | 2/50 | same |
| RT6 | 0/65 | 3/44 | same |
| RT5 | 0/60 | 0/44 | same |
| RT4 | 0/66 | 2/45 | same |
| RT3 | 0/72 | 5/48 (incl. ruled C25) | same |
| RT2 | 0/65 | 1/42 | same |
| RT1 | 0/52 | 3/32 | same |
| SAMPLE | - | 0/32 | same |
| FUZZ / KINDS | 0/18, 0/18 | - | same |
| declared-policy | 69/69 subtests pass | | same |

"same" rows are taken from VERIFIER-REPORT-20 and confirmed by the identical `not ok` list for every suite other than RT20.

Pass bar check: 0 false CLEAR in every suite (yes); RT20 66/66 attacks HOLD (yes); RT20 false HOLD 0/50 (bar 2); total failures 72 (bar 72); RT1 3/32, RT3 5/48, RT16 3/50, RT17 0/50, RT18 2/50, RT19 0/50, declared-policy 69/69 (all at their stated values).

## What changed

All 23 false CLEARs had one cause: `linkReason` returned `null` for any scheme-less surface that the `networkShaped` bad-shape grammar missed, and `normalizeUrl`'s fallback (`parse.ts:463-466`) then compared it as a lower-cased material location.

- `pipeline.ts:456-459`: new `MATERIAL_PHRASE = /^\p{L}+(?: \p{L}+)*$/u` and exported `materialPhrase(link)`. A material location is one or more words of Unicode letters separated by single ASCII spaces. Determiners ("the", "our") are letter words, so `the shared folder` passes with no separate determiner list. Digits were not needed: no previously passing test uses a digit in a material location, so digit words are rejected (`page 2` now HOLDs `url form`).
- `pipeline.ts:462`: second rule of `linkReason`: `if (!URI_SCHEME.test(link) && !materialPhrase(link)) return "url form";`. Any scheme-less surface with a character outside the allowlist (`. / \ : @ ~ _ # ? % ( ) [ ] < >`, a hyphen, an apostrophe, a digit, a double space, a non-breaking space) HOLDs on either side. The scheme-less `return null` at `pipeline.ts:463` is now reachable only for allowlisted phrases.
- `pipeline.ts:461`: the round-19 `networkShaped` rule is kept as the first line, unchanged and not extended, because the inv19 source scan pins it there. The allowlist subsumes it: every token it matches contains `.`, `/` or `:`.
- Surfaces with a URI scheme are unchanged: they still go through `new URL`, http(s)-only, canonical `scheme://host`, no backslash, valid `%` escapes, no userinfo (`pipeline.ts:464-472`). `normalizeUrl` (`parse.ts:445-467`) is unchanged, so the round 18-19 URL rules hold: component preservation, trailing slash distinct, empty `?`/`#` marks, scheme/host case, default port, IDN/Punycode, percent-hex case, unreserved decoding, DNS root dot. The only LINK comparison (`pipeline.ts:1692-1696`) still builds its object only behind the `linkReason` gate.

## Own tests (`verifier/test/invariants20.test.ts`, 4 tests, words RT20 does not use)

1. 26 scheme-less surfaces (digit and one-letter TLDs, `_srv` labels, underscores and edge hyphens in hosts, bracketed and bare IPv6, an email, an `@handle`, `localhost/` and `wiki/` single-label hosts, `()`/`<>`/`go(...)` wrappers, absolute, `./`, `../`, `~/` and UNC paths, `page 2`, `sign-up page`, `map_page`, a double space, a tab, a trailing `?`, `100%`) HOLD against themselves (reason `url form`; the tab HOLDs one rule earlier as `unsafe text`) and against their explicit https twin, in both directions.
2. Every https twin CLEARs against itself; `Lantern Page`, `the crew folder`, `map page`, `Kartenseite`, `our lantern map` CLEAR; `Lantern Page` vs `lantern page` CLEARs (case-insensitive material, REDTEAM3 C26); `Lantern Page` vs `Beacon Page` and `the crew folder` vs `the crew folders` HOLD.
3. `materialPhrase` accepts only the allowlist shape: 25 rejects, including leading/trailing/double spaces, newline, NBSP, digit words, apostrophe and hyphen.
4. Source scan: the `MATERIAL_PHRASE` regex is the exact allowlist; in `linkReason` the first `return null` is the scheme-less one and the line right before it is the `materialPhrase` rejection; every other `return null` comes after `new URL(link)`; `linkReason` has one definition and one call; `normalizeUrl` has one call site, behind the `linkReason` gate and its HOLD return.

Red check: with `fd88369`'s `pipeline.ts` plus a stub `materialPhrase` that returns true, tests 1, 3 and 4 fail and test 2 passes; with the fix all 4 pass.

## Risks

- Material locations are now strictly letter words. A real post naming a material location with a digit, hyphen or apostrophe (`Hall 2 page`, `sign-up page`, `Asha's folder`) HOLDs `url form` (fails closed). No current correct post does this; if real posts need it, a later round can add whole digit words to the allowlist.
- `networkShaped` is now redundant code kept only for the inv19 scan; a later round can remove it together with that scan line.
- RT3-C25 stays a ruled false HOLD (`/register/` vs `/register`).
- Live Nova extraction, production offsets, `tsc`, AWS and the AgentCore Gateway were not tested. All cases use stub spans.
