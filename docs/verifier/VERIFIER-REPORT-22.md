# VERIFIER-REPORT-22 - fix round 21 against REDTEAM-21

Date: 2026-12-11 IST. Branch `feat/verifier-core`, started from `c9d6543`. Node v22.23.2, no install, no network. Nothing pushed. `PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` were not touched.

## Commits

| sha | content |
|---|---|
| `d03780e` | `REDTEAM-21.md` and `verifier/test/redteam21.test.ts`, exactly as the red team wrote them |
| `09b9ac1` | invariant fixes in `parse.ts` and `pipeline.ts`, four own controls in `invariants21.test.ts`, and the intentional EUR/GBP update to the existing anchored-money test |
| this commit | this report |

No `redteam*.test.ts` file or shared fixture was edited.

## Result

`node --test test/*.test.ts` from `verifier/`:

| run | tests | pass | fail |
|---|---:|---:|---:|
| before (`c9d6543` + RT21 suite, `d03780e`) | 3008 | 2930 | 78 |
| after (`09b9ac1`) | 3012 | 2940 | 72 |

`node --test test/redteam21.test.ts test/invariants21.test.ts`: 123 tests, 123 pass. RT21's counters are `attacks=68 falseCLEAR=0`, `correct=50 falseHOLD=0 rate=0.0%`.

The sorted `not ok` lists before and after differ only by the six fixed RT21 entries: attacks F11/F13 and correct posts R17-R20. No failure was added. The remaining 72 are the 71 known held-back correct posts plus ruled RT3-C25. Every attack in every suite HOLDs.

| suite | attacks false CLEAR | correct false HOLD |
|---|---:|---:|
| RT21 | 0/68 | 0/50 |
| RT20 | 0/66 | 0/50 |
| RT19 | 0/58 | 0/50 |
| RT18 | 0/52 | 2/50 |
| RT17 | 0/51 | 0/50 |
| RT16 | 0/60 | 3/50 |
| RT15 | 0/61 | 3/45 |
| RT14 | 0/54 | 9/45 |
| RT13 | 0/76 | 9/45 |
| RT12 | 0/88 | 8/45 |
| RT11 | 0/68 | 13/45 |
| RT10 | 0/101 | 9/45 |
| RT9 | 0/69 | 0/45 |
| RT8 | 0/70 | 0/46 |
| RT7 | 0/91 | 2/50 |
| RT6 | 0/65 | 3/44 |
| RT5 | 0/60 | 0/44 |
| RT4 | 0/66 | 2/45 |
| RT3 | 0/72 | 5/48, including ruled C25 |
| RT2 | 0/65 | 1/42 |
| RT1 | 0/52 | 3/32 |
| SAMPLE | - | 0/32 |
| FUZZ / KINDS | 0/18, 0/18 | - |
| declared-policy | 69/69 subtests pass | - |

Pass bar: 0 false CLEAR in every suite; RT21 68/68 attacks HOLD; RT21 false HOLD 0/50 (bar 1); total failures 72 (bar 72); RT1 3/32, RT3 5/48, RT16 3/50, RT17 0/50, RT18 2/50, RT19 0/50, RT20 0/50 and declared-policy 69/69 are unchanged.

## What changed

### Imperative STATUS force

- `verifier/src/pipeline.ts:796-810`: `statusDeclarative` is a positive grammar check. A status that is also a typed relation verb can become a STATUS fact only when its subject span precedes it. `Open registration.` and `Open registration!` therefore HOLD `imperative` before STATUS reduction in both drafts and sources. The check derives verb capability through `resolveRelation`, not a new bad-word list.
- `verifier/src/pipeline.ts:1455-1460`: the force check runs immediately after question/range force classification and before subject resolution or STATUS reduction.
- The existing declarative `Registration is open.` remains CLEAR. Existing status-first nominal shorthand whose status cannot be a relation verb, such as `Free entry.`, remains CLEAR; subjectless fragments keep their previous support/completeness outcome.

### Date identity

- `verifier/src/parse.ts:356-362`: after a stated weekday has been checked against a full year-month-day date, a correct weekday is deleted from the canonical date slot. It is redundant on both draft and source sides. A wrong weekday retains `weekdayMismatch=true` and HOLDs before comparison.
- `verifier/src/parse.ts:278-280`: GMT canonicalises to UTC when the date slot is built. No other zone conversion was added; BST and other daylight labels remain distinct.

### EUR and GBP money

- `verifier/src/parse.ts:401-418`: the same anchored whole-surface money grammar now accepts EUR/GBP code prefixes and suffixes, euro/pound words as suffixes, and euro/pound signs as prefixes. Amount parsing remains the existing strict ASCII-digit grammar. Currency is retained as the unit, so EUR and GBP never compare equal.
- `verifier/test/provenance.test.ts:96-105`: the old intentional rejection of `EUR 500` was replaced by exact EUR/GBP supported controls. Every malformed-money control remains.

## Own tests

`verifier/test/invariants21.test.ts:34-73` adds four controls, each in draft/source directions:

1. Period and exclamation imperative forms HOLD against the declarative source; declarative and safe nominal twins CLEAR.
2. A correct redundant weekday CLEARs against the bare full date; the wrong weekday HOLDs.
3. GMT and UTC CLEAR at the same time; BST and UTC HOLD.
4. EUR and GBP prefix/suffix/sign forms CLEAR within their own currency; EUR-vs-GBP, amount mismatch and malformed forms HOLD.

## Risks and limits

- Imperative detection depends on the existing typed relation table. A newly added status that is also usable as an imperative verb must also be represented in that relation table to receive this ordering check.
- Money signs are supported as prefixes (`€25`, `£25`); sign suffixes are not part of the current grammar. Currency words/codes require a space, so glued forms still fail closed.
- GMT is treated as the UTC zero-offset label only. No daylight-zone conversion, live Nova extraction, AWS, AgentCore Gateway or deployed adapter was tested.
- Skipped: no push, no live/network/AWS tests. Risk: the 72 known failures remain at the accepted ceiling.