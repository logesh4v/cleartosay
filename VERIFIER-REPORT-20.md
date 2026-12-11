# VERIFIER-REPORT-20 - fix round 19 against REDTEAM-19

Date: 2026-12-11 IST. Branch `feat/verifier-core`, started from `dcc1bd7`. Node v22.23.2, no install, no network. Nothing pushed. `PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` were not touched.

## Commits

| sha | content |
|---|---|
| `ad7760c` | `REDTEAM-19.md` and `verifier/test/redteam19.test.ts`, exactly as the red team wrote them |
| `98937e3` | the fix: `verifier/src/pipeline.ts`, `verifier/src/parse.ts` |
| `4e3b414` | own tests: `verifier/test/invariants19.test.ts` (8 tests) |
| this commit | this report |

No `redteam*.test.ts`, no shared fixture, and no earlier `invariants*.test.ts` file was edited.

## Result

`node --test test/*.test.ts` from `verifier/`:

| run | tests | pass | fail |
|---|---|---|---|
| before (dcc1bd7 + RT19 suite) | 2760 | 2672 | 88 |
| after (`4e3b414`) | 2768 | 2696 | 72 |

The 72 failures are the 71 known held-back correct posts from round 18 plus RT3-C25 (see "Conflict" below). The 17 RT19 failures are all closed. The 8 new invariants19 tests all pass. No other test changed state (diff of the sorted `not ok` lists before and after: one added, RT3-C25; 17 removed, all `red-team-19`).

| suite | attacks false CLEAR | correct false HOLD | before this round |
|---|---|---|---|
| RT19 | 0/58 | 0/50 | 10/58, 7/50 |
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
| RT3 | 0/72 | **5/48** | 4/48 |
| RT2 | 0/65 | 1/42 | same |
| RT1 | 0/52 | 3/32 | same |
| SAMPLE | - | 0/32 | same |
| FUZZ / KINDS | 0/18, 0/18 | - | same |
| declared-policy | 69/69 subtests pass; 317/320 correct CLEAR; 448/448 RT10-RT15 attacks HOLD; RT17 held 39/51 | | same |

### Conflict: RT3-C25 versus RT19-B10

RT3-C25 (`redteam3.test.ts:183`) expects `https://EXAMPLE.org/register/` and `https://example.org/register` to CLEAR as the same link. RT19-B10 expects `https://clear.example/team/` and `https://clear.example/team` to HOLD, because a server may route the two paths differently. No single URL rule satisfies both. The conductor ruled: keep the trailing slash distinct and accept RT3-C25 as a ruled false HOLD (RT3 5/48, total failure bar 72). `redteam3.test.ts` was not edited.

## What changed

### False CLEAR cause 1: scheme-less network destinations (RT19-A01..A07)

- `pipeline.ts:425-447`: new `networkShaped(link)`. A link surface is network-shaped when any whitespace token is scheme-relative (`//host`), a URL inside a longer phrase (`see https://...`), a bare dotted DNS host with a letter TLD (`clear.example`), a `www.` host, an IPv4 host, a host with a Punycode `xn--` label, a dotted host with a non-ASCII letter (IDN), or a dotted DNS-like host followed by `/`, `?` or `#` (optional `:port`).
- `pipeline.ts:449`: the first rule of `linkReason` is `if (!URI_SCHEME.test(link) && networkShaped(link)) return "url form";`. A scheme-less network destination therefore HOLDs `url form` on the draft side and the source side, and never reaches the material-location fallback in `normalizeUrl` (`parse.ts:463-466`).
- The only LINK comparison (`pipeline.ts:1679-1683`) still builds its object only after the `linkReason` gate. Plain material phrases with no such token (`Event Page`, `visitor page`, `page 2`, `Hall 2.5`) remain material locations.
- `harbour.test:8080/map` already reads as the URI scheme `harbour.test:` and HOLDs `url scheme` one rule later; that is unchanged.

### False CLEAR cause 2: URL components erased (RT19-B10..B12)

- `parse.ts:450`: the path is `canonPercent(url.pathname)` with no trailing-slash removal. WHATWG still writes an empty http(s) path as `/`, so `https://host` == `https://host/`.
- `parse.ts:458-462`: WHATWG returns `""` for both an absent and an empty query or fragment. Their presence is read from `url.href` and appended as ` empty-query` / ` empty-fragment`. The marks start with a space, which no serialized URL can contain, so they cannot collide with a real query or fragment (for example `?#frag` versus a fragment ending in `|?`).
- Kept folds: scheme and host case, default ports, IDN/Punycode host spelling, percent-escape hex case, unreserved decoding, DNS root dot. All RT18 and RT19 equivalence controls still CLEAR.

### False HOLD cause (a): determiner-led proper reporter forms (RT19-R35)

- `pipeline.ts:949`: `parseReportPrefix` passes the full written alias, determiner included (`exact.slice(0, best)`), to `aliasIdentity`.
- `pipeline.ts:243-247, 269-271`: `foldLeadDet` lower-cases only a lead determiner on both the declared form and the written alias before `form === exact`, so the determiner's position-dependent capital is grammar and every other word keeps exact case. `The Lead Organiser` and `Our Lead Organiser` both validate, then share the canonical key.

### False HOLD cause (b): determiners on closed reporter nouns (RT19-R37, R38)

- `pipeline.ts:935-938`: for a closed reporter noun, `det` is set to `""`, so `reportAttribution` compares reporter identity (noun and number) plus the communication tail only. `The/Our/This organiser noted that` are one reporter; `organiser` vs `organisers` and `noted` vs `wrote` still HOLD. `ReportParse.det` is now always `""`; the field and the `parse.det ?` branch in `reportAttribution` stay because the inv18 source scan pins them.

### False HOLD cause (c): common and proper synonyms of one id (RT19-R41, R42, R45, R46)

- `pipeline.ts:253, 259, 272`: one `canonKey(base)` = `<id>|canon|` is returned for a declared common alias and for a proper alias written in its declared form. The common/proper metadata now only validates each written alias. A proper alias in any other casing (`Welcome kiosk`, `WELCOME KIOSK`) still falls through to the exact per-alias key and HOLDs before canonicalisation. Ambiguous aliases and undeclared proper aliases are unchanged.

## Own tests (`verifier/test/invariants19.test.ts`, 8 tests, words not used by RT19)

1. 13 network-shaped surfaces HOLD on their own and against their explicit `https://` twin, in both directions.
2. The http(s) twins and plain material phrases CLEAR; a different material phrase HOLDs.
3. Six trailing-slash / empty `?` / empty `#` pairs HOLD `slot object` both ways.
4. Eight safe-fold pairs CLEAR both ways, including an identical empty delimiter and `https://host` vs `https://host/`.
5. Determiner-led proper reporters: synonyms CLEAR; a different reporter id or a wrong proper casing HOLDs.
6. Closed reporter noun: the/our/this CLEAR; number, verb, or a bare fact against an attribution HOLDs.
7. Common/proper synonym pairs CLEAR as subject and object; a wrong proper spelling or a different id HOLDs.
8. Source scan: the first line of `linkReason` is the network-shape check; `normalizeUrl` has one call site, right after the `linkReason` gate and its HOLD return; `linkReason` has one definition and one call; `normalizeUrl` does not strip the path slash and carries both empty marks; `aliasIdentity` has no `*declared*` / `proper-form` key and two `canonKey(base)` returns; `parseReportPrefix` passes the full alias.

On pre-fix code the file fails to load (it imports the new `networkShaped`), so it shows no per-test red/green split; the RT19 suite is the pre-fix red evidence (17 failures at `dcc1bd7`).

## Risks

- `networkShaped` is a fixed token grammar, not a resolver. A destination written in a form it does not list (for example a dotted token with a digit-only TLD, or an IPv6 host without brackets and scheme) would still be a material location. It fails closed on dotted file-like tokens such as `notes.txt` in a link role.
- RT3-C25 is now a ruled false HOLD: `/register/` and `/register` no longer match.
- `ReportParse.det` is dead state kept for the inv18 scan; a later round can remove it together with that scan line.
- Merging common and proper synonyms trusts the admin's alias map: two aliases mapped to one id are one entity whatever their case declarations.
- Live Nova extraction, production offsets, `tsc`, AWS and the AgentCore Gateway were not tested. All cases use stub spans.
