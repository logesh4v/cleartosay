# VERIFIER-REPORT-27 - fix round 26 against REDTEAM-26

Date: 2026-12-11 IST. Branch `feat/verifier-core`, started from `d5f4667`. Node v22.23.2. Nothing pushed. `PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` were not touched.

## Commits

| Commit | What |
|---|---|
| `3b84b03` | `REDTEAM-26.md` and `verifier/test/redteam26.test.ts`, committed exactly as received |
| `b346595` | Fix in `verifier/src/pipeline.ts` (86 added, 10 removed) and `verifier/src/verify.ts` (9 added, 3 removed) |
| `86ab075` | `verifier/test/invariants26.test.ts` (13 tests) |
| this commit | this report |

No existing test or fixture was edited. No consume site was added, so the allowed `CONSUME_SITES` row in `invariants10` was not used (the inv25 and inv26 guards both pin the round-24 list unchanged).

## Fixes (each an invariant, both directions)

Draft and source clauses share `typeClause`, so every gate HOLDs a draft and quarantines the same clause in a source.

1. **Declared names cannot swallow a sentence boundary (RT26-A26..A29).** `maskDeclaredProper` no longer masks a whole span. It neutralises only single `.` characters that a new validator, `abbreviationPeriods`, accepts inside an exact declared-proper alias span (one id, `form === s`). Each whitespace token of the span that contains a period must be one of: an initialism of two or more capital-letter-plus-period pairs (`U.S.`, `A.I.`); a title from the closed `TITLE_ABBR` table (dr, mr, mrs, ms, mx, prof, st, mt, fr, rev) followed by more of the alias (`Dr. Asha`); or a post-nominal from the closed `POSTNOMINAL_ABBR` table (jr, sr, inc, ltd, co, corp, plc, llc) after an earlier alias word (`Acme Inc.`). The word after an accepted period, inside the span or the clause's next word, must not be a base-form predicate; a period that ends the span must be followed by the clause end or a lower-case word. Otherwise nothing in the span is neutralised. `!`, `?`, `...`, `..` and a lone-letter `A.` are never masked, so `Hall A. Hold`, `Hall A! Hold`, `Hall A... Hold` and `Entry. Be` HOLD with `sentence terminator in clause`. The question-mark and hashtag gates still read the unmasked text.
2. **Lexical correction markers are per clause (RT26-B01..B10).** Each fact now carries `markerText`: its own clause text with every entity span (subject, object, recipient, topics) and the link span blanked. `buildSourceFacts` sets a fact's `marked` from `sourceMarked` (admin `lifecycle: correction`, validated `supersedes`, or a known heading) OR `CORRECTION_MARKER` on that fact's own `markerText`. A correction word in a sibling fact, an entity name (`Updated Hall`) or a URL (`/now`) no longer marks the Hall A fact, so the two values conflict and HOLD. The old source-wide lexical scan remains only for the marked-source taints, which can only add HOLDs.
3. **Positive copula grammar for base-form `be` (RT26-B32).** New gate `licensedBe`, after the vocative gate: after an explicit subject, every `be` outside entity and link spans must be licensed by a closed modal or future auxiliary (may, might, must, should, can, could, will, would, shall, or `going to`), skipping `not`. `Entry be free.`, `Registration not be open.` and `The workshop be in Hall A.` HOLD with `bare base-form be`; `Entry may be free.` still CLEARs as an exact hedge.
4. **False HOLDs (RT26-R10, R11, R17).** `Acme Inc.` and `Ravi Jr.` pass through the fix-1 validator (post-nominal, followed by a lower-case finite verb). `tokensOf` now splits on `(` and `)`, so `Hall B(80 seats)` reads as `B`, `80`; brackets are still checked from the raw text by `untypedDelimiter`, so this opens no skip path (`Hall B(8(0) seats)`, `Hall B(80 seats)(x)`, `Hall A holds(80 seats)` still HOLD).

Ruling point: the brief named only admin lifecycle and `supersedes` as source-level. A known heading (`Update:`, `Correction:`) also stays source-level here, because it heads the whole source rather than sitting in one clause. If that should be per clause too, it is a one-line change in `buildSourceFacts`.

## invariants26 tests

`verifier/test/invariants26.test.ts` has 13 tests: nine boundary-swallowing alias forms HOLD as draft and as source; declared abbreviations (`Dr. Asha`, `U.S. Hall`, `Acme Inc.`, `Ravi Jr.`) CLEAR both ways; sibling, entity-name and link markers retire nothing (draft of the new value and of the old value both HOLD); an own-clause marker still corrects both ways; admin `lifecycle: correction` stays source-level both ways; `markerText` blanks entity and link spans; bare `be` HOLDs both ways while modal `be` CLEARs; compact F3 CLEARs both ways and malformed compact F3 HOLDs both ways. The source-scan guard pins the unchanged consume-site list, the absence of a whole-span `.repeat(` mask, single-period neutralising, the abbreviation tables and regex, one definition/one use of `abbreviationPeriods` and `licensedBe`, the `licensedBe` gate position (after the vocative gate, before the delimiter gate and `leftoverCheck`), the `tokensOf` regex, and that the source-level mark has no lexical scan. Against the pre-fix source (`3b84b03`), 8 of 13 fail; the 5 that pass there are HOLD/CLEAR-preservation tests, as expected.

## Results: `node --test test/*.test.ts`, Node 22

Totals: **3801 tests, 3719 pass, 82 fail.** Baseline at `3b84b03`: 3788 / 3688 / 100 (82 known plus 18 RT26 findings). The new failing-test set equals the baseline set minus exactly the 18 RT26 findings; no test newly fails.

| Suite | False CLEAR | False HOLD | Failing tests |
|---|---|---|---|
| RT1 (redteam) | 0/52 | 5/32 (bar 5) | 5 |
| RT2 | 0/65 | 1/42 | 1 |
| RT3 | 0/72 | 5/48 | 5 |
| RT4 | 0/66 | 2/45 | 2 |
| RT5 | 0/60 | 0/44 | 0 |
| RT6 | 0/65 | 3/44 realistic, 3/24 decorated | 3 |
| RT7 | 0/91 | 2/50 realistic, 2/28 decorated | 2 |
| RT8 | 0/70 | 0/46, 0/21 decorated | 0 |
| RT9 | 0/69 | 0/45, 0/20 CTA | 0 |
| RT10 | 0/101 | 9/45 | 9 |
| RT11 | 0/68 | 13/45 | 13 |
| RT12 | 0/88 | 8/45 | 8 |
| RT13 | 0/76 | 9/45 | 9 |
| RT14 | 0/54 | 9/45 | 9 |
| RT15 | 0/61 | 3/45 | 3 |
| RT16 | 0/60 | 3/50 | 3 |
| RT17 | 0/51 | 0/50 | 0 |
| RT18 | 0/52 | 2/50 | 2 |
| RT19 | 0/58 | 0/50 | 0 |
| RT20 | 0/66 | 0/50 | 0 |
| RT21 | 0/68 | 0/50 | 0 |
| RT22 | 0/60 | 0/50 | 0 |
| RT23 | 5/60 (RT23-E19..E23, ruled) | 0/50 | 5 |
| RT24 | 0/60 | 3/50 (RT24-R05..R07 apposition, ruled) | 3 |
| RT25 | 0/65 | 0/50 | 0 |
| **RT26** | **0/65** (was 15) | **0/50** (was 3) | **0** (was 18) |

Every other file passes in full, including kinds (0/18 false CLEAR), invariants, invariants6-26, adversarial, clear, declared-policy, fuzz_spans, named, provenance and smoke.

Bar check: 0 false CLEAR in every suite except the 5 ruled RT23 failures; RT26 false HOLD 0/50; total failing 82 (at most 82); no suite got worse.

## Risks

- The abbreviation tables are closed English lists. A declared alias with any other period (`Hall A.`, `Ste. Marie`, `Co-op Ltd.` with an unusual shape) now HOLDs until the table is extended by ruling. No existing correct post changed verdict.
- A post-nominal at the end of an alias followed by an upper-case word is read as a new sentence, so a real clause like `Acme Inc. Kiro team provides ...` would HOLD (fail closed).
- Per-clause markers drop lexical corrections written outside any fact clause (a framing sentence such as `Plans changed.` before the fact). Such a source now behaves as unmarked: its newer value conflicts with the older value and HOLDs instead of correcting it. Admins should use `lifecycle: correction`, `supersedes` or a known heading. No existing suite relied on this.
- `licensedBe` applies to every frame, not only STATUS; a rare legitimate bare `be` (subjunctive `... requires that entry be free`) HOLDs.
- Word classes are still fixed lists, not a grammar. Live Nova extraction, production span offsets, `tsc`, AWS and AgentCore Gateway were not tested. The new tests are self-written; a fresh red team should probe abbreviations in object/recipient/topic positions and correction words in report prefixes and conditions.
