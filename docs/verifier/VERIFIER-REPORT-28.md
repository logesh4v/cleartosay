# VERIFIER-REPORT-28 - fix round 27, closes REDTEAM-27

Date: 2026-12-12 IST. Branch `feat/verifier-core`. Start `0d0a3e1`. Commits:

- `0f6316a` test(verifier): REDTEAM-27 report and attacks, committed unchanged
- `08b7834` fix(verifier): REDTEAM-27 fixes (`verifier/src/pipeline.ts`, `verifier/src/tables.ts`)
- `97b6223` test(verifier): `verifier/test/invariants27.test.ts`
- this report

Nothing was pushed. No existing test or fixture was edited. No code-scan guard list needed a new line: the `inv10` and `inv26` source walks pass unchanged, because the fix adds no consume or skip site. `PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` stay untracked and untouched.

## Result

REDTEAM-27: **0/72 false CLEAR** (was 14), **3/50 false HOLD** (was 6). The 3 held posts are RT27-R25..R27, the mandative `that X be` frames, which stay held under ruling D (see below). That meets the bar of at most 3/50 held.

Full suite: **3966 tests, 3881 pass, 85 fail.** The 85 are the 82 known failures, unchanged suite by suite, plus RT27-R25..R27. No test newly fails.

## Changes

### A. An abbreviation period never joins a predicate-shaped word (13 false CLEARs)

`verifier/src/pipeline.ts:993-995` (`abbreviationPeriods`). When an accepted abbreviation period sits INSIDE a declared proper span, the next word of the span must not be predicate-shaped. If it is, the period is not neutralised, so the internal-terminator gate (`verifier/src/pipeline.ts:1735`) sees a sentence boundary and the clause HOLDs with `sentence terminator in clause`.

`predicateShaped` (`verifier/src/pipeline.ts:914`) is true when any closed verb table lists the word in any form: `RELATION_FORMS` (finite and base, so `Holds`, `Provides`, `Supports`, `Gives`, `Covers`, `Replaces`), `CONDITION_VERB_FORMS`, `REPORT_VERB_FORMS`, `COMMUNICATION_VERB_FORMS`, or an auxiliary-chain word (modal, copula, `going`, `to`, `do/did/has/had`, negation, chain adverbs). The round-26 `baseFormVerb` check stays as it was.

The rule runs in `typeClause`, so it applies to drafts and sources alike, in subject, object, recipient and topic roles, after an accepted `X confirmed that` prefix (RT27-B01) and before an F3 bracket (RT27-B06).

### B. An auxiliary chain is parsed as written (1 false CLEAR)

`verifier/src/pipeline.ts:832-885` (`CHAIN_WORDS`, `chainConstructions`, `auxChainOk`, `licensedBe`). `licensedBe` used to check only the token right before `be`. It now collects every maximal run of chain words after the subject. Entity and link spans break a run. Two rules apply to each run:

1. A run holds at most one modal or future construction (a modal, `cannot`/`can't`, or `going to`). `is going to will be`, `will can be` and also `Hall A is going to will hold` (no `be` at all) HOLD. A malformed chain is never normalised into a valid one, so cue consumption can no longer erase the extra construction.
2. A run that contains `be` must end in that single `be`, and the words before it must be one complete chain from a closed grammar: `MODAL [not | ADV]`, `cannot | can't`, or `[is/are/am/was/were] [not] going to [not]` with at most one `not`.

### C. Adverb and cannot licensors (false HOLDs R22-R24)

- `CHAIN_ADVERBS` = `certainly, still, definitely, also` (`verifier/src/pipeline.ts:829`). A chain adverb is allowed once, directly after a modal (`will certainly be`, `may still be`). It is never allowed before the modal, after `not`, or after `cannot`, so negation never has two possible scopes (`will not certainly` vs `certainly will not`).
- The adverb is never consumed. `certainly`, `definitely` and `also` were added to `EVENT_VOCAB` (`verifier/src/tables.ts:415`; `still` was already there). An uncovered adverb is therefore position-anchored residue, a compared slot. `Entry will certainly be free` CLEARs only against the same words in the source. It never proves `Entry will be free` or `Entry is free`, in either direction. This is the same exact-match rule as the `may` hedge ruling.
- `NEG_BE_LICENSORS` = `cannot, can't` (`verifier/src/pipeline.ts:823`) license `be`. `cannot` was already a negation cue. `cannot: "CAN"` and `"can't": "CAN"` were added to `MODALITY_CUES` (`verifier/src/tables.ts:143-144`). Without them, `cannot` matched no modality cue, because `\bcan\b` does not match inside `cannot`, and `Entry cannot be free` would have typed the same as `Entry is not free`. `Entry cannot be free` now differs from `is not free`, `is free`, `can be free` and `will not be free` in both directions, and equals `Entry can not be free`.

### D. Mandative `requires/suggested that X be`, `It is essential that X be` (R25-R27): left held

I did not support these. Two routes would have done it:

- Reducing the frame to its embedded fact would turn the prefix into a consumed range. That is a new text-skipping path, which the ruling forbids, and it would be one step from proving `X is free`.
- A whole-claim exact match would need a new fact kind (for example a `MANDATE` relation whose object is the exact clause text). That kind would then pass through every relation-keyed rule in `verify.ts`: correction families, conflict, retirement and quarantine. Doing that safely is more than a clean change.

Under the ruling, they stay held with `too_complex` (`verifier/src/pipeline.ts:1708`, before the `be` gate). `inv27-D` pins this in both directions.

## Trade-offs and deviations

- **End-of-span periods keep the round-26 rule.** The predicate check applies to a period INSIDE a declared span. A post-nominal period that ENDS the span (`Acme Inc. provides the badge.`) is part of the name and is still accepted when a lower-case word follows. That word may be a verb. Applying the brief's rule literally to the end-of-span period would hold every correct `Acme Inc. provides ...` / `Ravi Jr. replaces ...` post (RT26-R10/R11, RT27-R06/R07). A lower-case word after a period cannot open a new sentence under the existing casing rule, so no boundary is hidden there.
- **Fail-closed names.** A declared title name whose next word is a listed verb or auxiliary (`Dr. Will Smith`, `St. Call`) now HOLDs until an admin declares it differently. No correct post in any suite changed verdict.
- **Adverbs outside a chain.** Because `certainly`, `definitely` and `also` are now `EVENT_VOCAB`, a clause such as `Entry is also free.` is exact-match residue rather than an unparsed-word HOLD. It still CLEARs only against a source with the same word in the same position. A capitalised `Also`/`Certainly` inside an entity span also passes the unknown-word check now, but the span must still resolve to a declared alias.
- **Stricter `be` position.** A run where `be` is not last (`Entry will be still free`) now HOLDs. Before this round it could CLEAR on exact residue. No test used this form.
- **RT2 timing test.** `red-team-2 long input stays below one second` failed once on the pre-fix baseline (1079.94 ms on a loaded host, load 3.5/core) and passed in both post-fix runs. It is a wall-clock test, not a verdict; the recorded known count of 82 excludes it.

## invariants27 tests

`verifier/test/invariants27.test.ts` has 42 tests:

- 10 boundary-swallowing alias forms HOLD as draft and as source, with reason `sentence terminator in clause`. They cover subject (finite relation, post-nominal, modal, report verb), object, object with a post-nominal at clause end, recipient, topic, report frame and bracket.
- 5 valid declared abbreviations CLEAR.
- 8 malformed chains HOLD as draft, as source and against an identical source. One of them has no `be`, and one has a doubled `be`.
- 5 valid chains CLEAR.
- For each of the 4 adverbs: the adverb form CLEARs only against itself and HOLDs against the bare modal and the bare fact, both ways. 4 more tests HOLD the misplaced adverb forms.
- `cannot` and `can't` each keep negation and CAN modality, both ways, and `cannot` = `can not`.
- 2 mandative frames stay held both ways.
- A source-scan guard pins: the `predicateShaped` use in `abbreviationPeriods` and its tables; the construction-count and chain-grammar lines in `licensedBe`; the adverb and negative-licensor sets; the `EVENT_VOCAB` and `MODALITY_CUES` additions; and that `typeClause` never consumes a chain adverb.

Against the pre-fix code (`0f6316a`, temporary worktree, now removed), 24 of 42 fail. The 18 that pass there are HOLD- or CLEAR-preservation tests, as expected.

## Results: `node --test test/*.test.ts`, Node v22.23.2, from `verifier/`

Totals: **3966 tests, 3881 pass, 85 fail.** Baseline before this round (`0f6316a`): 3924 / 3821 / 103 (82 known, 20 RT27 findings, 1 RT2 timing flake). The new failing set equals the baseline set minus 17 RT27 findings and the RT2 timing test. Nothing was added to it.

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
| RT23 | 5/60 (RT23-E19..E23, ruled hedges) | 0/50 | 5 |
| RT24 | 0/60 | 3/50 (RT24-R05..R07 apposition, ruled) | 3 |
| RT25 | 0/65 | 0/50 | 0 |
| RT26 | 0/65 | 0/50 | 0 |
| **RT27** | **0/72** (was 14) | **3/50** (was 6; R25-R27 mandative, ruling D) | **3** (was 20) |

Every other file passes in full, including invariants, invariants6-27, kinds, adversarial, clear, declared-policy, fuzz_spans, named, provenance and smoke. The inv10 and inv26 source walks pass unchanged.

Bar check: 0 false CLEAR in every suite except the 5 ruled RT23 hedges. RT27 holds 3/50, which is within the bar of 3. No suite is worse than its known failures.

## Risks and what was not checked

- Word classes are still closed lists, not a grammar. A verb missing from every table (`Dr. Moves`) is not predicate-shaped. Such a hostile alias can only be written by an admin who declares that exact proper form, which is how every RT27 attack was built.
- The new tests are my own. A fresh red team should probe the chain grammar with unlisted adverbs and with chains split by a context span, plus end-of-span post-nominals followed by lower-case verbs.
- Not tested: live Nova extraction, production span offsets, `tsc`, AWS, AgentCore Gateway.
