# VERIFIER-REPORT-40 - close REDTEAM-39 (RT39-F06)

Date: 2026-12-12 IST. Branch `feat/verifier-core`, from commit `fc5589c`. Node v22.23.2, no install, no network. Nothing pushed.

## Finding closed

REDTEAM-39 reported one false CLEAR, **RT39-F06**: two active sources, `Entry is free.` and `Entry costs EUR 20.`, neither marked as a correction, let the draft `Entry is free.` CLEAR. Free and priced entry are exclusive values of one fact, so an unresolved contradiction could publish.

Root cause: `matchClaim` built its candidate/conflict set `K` only from facts whose relation id equals the draft relation (`verifier/src/verify.ts:362`), and `slotsConflict` returns false as soon as the two relation ids differ (`verifier/src/verify.ts:206-207`). The STATUS FREE draft therefore never saw the PRICE fact. The code already grouped PRICE and STATUS FREE into one correction family (`correctionFamily`, `verifier/src/verify.ts:267-271`), but that mapping was used only for marked-correction retirement, not for ordinary active-source conflict.

## What changed

All changes are in `verifier/src/verify.ts`. No existing test file was edited. No guard list needed a consume-site line.

1. **New `familyValue` helper** (after `correctionFamily`, `verify.ts:273-289`). Within a correction family that spans more than one relation, it returns the exclusive value a fact asserts. For the PRICE family: a STATUS FREE fact asserts `free` unless negated; any stated PRICE fact, and a negated free (`not free`), assert `priced`.

2. **New `famConflicts` set in `matchClaim`** (`verify.ts:364-378`). Additive, next to the existing `conflicts` set (which is untouched). It reads the one existing `correctionFamily` table and flags a conflict when another usable (non-retired, independent) fact has a **different** relation id, the **same** correction family, the same subject/event and the same context, and a **different** `familyValue`. A new branch returns `HOLD` when `famConflicts` is non-empty (`verify.ts:397`).

Because the comparison requires a different relation id in the same family, and `correctionFamily` joins relations only for PRICE (PRICE relation + STATUS FREE), the new rule fires **only** for the PRICE/FREE crossing. Same-relation conflicts are unchanged (`slotsConflict`), and every other relation is its own singleton family, so unrelated facts (venue, start time, capacity) still coexist. The `familyValue` check keeps a negated free in agreement with a stated price, so `Entry is not free.` plus `Entry costs EUR 20.` still CLEAR.

### Families the correctionFamily table defines

- **PRICE** - the only multi-relation family: the `PRICE` relation and `STATUS` with authority `FREE`. The fix applies here, both directions.
- **Singleton families**, each its own relation, with no cross-relation member and so untouched by the fix: CAPACITY, CONTACT, DURATION, ENDS, GIVES, HAS, HIRES, INCLUDES, LINK, LOCATED_AT, ON_DATE, PROVIDES, RECEIVES, REG_DEADLINE, REPLACES, REQUIRES, ROUTES_TO, STARTS, STATUS (non-free), SUPPORTS, TOPIC.

## New test

`verifier/test/invariants39.test.ts` (9 tests, all pass): the PRICE family in both directions (free draft vs active free + active price source; price draft vs active price + active free source; plus the contradicting price source both older and newer), and three controls - a negated free agrees with a stated price and CLEARs (both directions), an unrelated same-subject fact (start time) coexists and CLEARs (free and priced), and a marked correction across the family retires the older fact so the corrected draft CLEARs (both directions).

## Exact totals

RT39 targeted (`node --test --experimental-strip-types test/redteam39.test.ts`):

```text
REDTEAM39 attacks=64 falseCLEAR=0
REDTEAM39 correct=48 falseHOLD=0 rate=0.0%
tests 113; pass 113; fail 0
```

invariants39 targeted: `tests 9; pass 9; fail 0`.

Full suite, serial (`node --test --experimental-strip-types --test-concurrency=1 test/*.test.ts`):

| | tests | pass | fail |
|---|---|---|---|
| baseline `fc5589c` (before fix, redteam39 present) | 5885 | 5777 | 108 |
| after fix, with invariants39 | 5894 | 5787 | 107 |

The 9 extra tests are invariants39. The one failure removed is RT39-F06 (now passes).

## Failing-name comparison with `fc5589c`

Captured both failing-name lists (sorted) and diffed them:

- **Newly passing** vs baseline: `red-team-39 attack RT39-F06 [conflicts] expects HOLD - Free and priced entry are conflicting active facts.`
- **New failures** vs baseline: none.

The remaining **107 failing test names are unchanged by name** from `fc5589c`. No previously passing test failed; no stricter-only change was needed, so none is listed.

## Risks and what was not checked

- The fix touches only the PRICE/FREE crossing; no other family is multi-relation today. A `shortcut:` comment on `familyValue` notes that a future multi-relation family must extend it, else its cross-relation members would not conflict (fail open).
- A negated PRICE (`does not cost EUR 20`) is treated as `priced` (fail closed): it HOLDs against a free fact. No corpus case exercises this; it errs toward HOLD.
- Not tested: live Nova extraction, production adapter offsets, TypeScript compilation beyond `--experimental-strip-types`, AWS, AgentCore, network, or any deployed publish gate. All cases use the local deterministic core with stub spans. The 107 pre-existing known failures are the same settled/ruled cases as before and were not addressed here.
