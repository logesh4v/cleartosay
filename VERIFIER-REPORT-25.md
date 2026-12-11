# VERIFIER-REPORT-25 - fix round 24 against REDTEAM-24

Date: 2026-12-11 IST. Branch `feat/verifier-core`, started from `1f66a6d`. Not pushed. `PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` were not touched. No existing test or fixture was edited.

## Result

- REDTEAM-24: **0/60 false CLEAR** (was 24), **3/50 false HOLD** (was 7). The 3 left are the apposition/adjunct posts RT24-R05, R06, R07.
- 0 false CLEAR in every other suite except the 5 ruled RT23-E19..E23 hedge-equality failures, which are unchanged.
- Full run: 3547 tests, 3464 pass, **83 fail** = 79 known + 3 RT24 holds + **1 new failure in `invariants10.test.ts`** (see "Bar conflict" below). No other suite changed.

## Bar conflict (needs a ruling)

The brief asks for "remains" as a STATUS copula and for the source-scan guard to be extended for every new consume site. The fixture `RT24-R08` (`Registration remains open.`) gives no verb span, so the word can only be accepted by covering it in `typeClause`. That is a new consume site. The existing guard `inv10 source walk: every consume/skip site is listed and allowlist-gated` (`verifier/test/invariants10.test.ts:28-41`, `:48-52`) compares the site list exactly and cannot be edited under this round's rules. So the two bars cannot both hold:

| HEAD state | RT24 false HOLD | `invariants10` |
|---|---|---|
| with `4142913` (current) | 3/50, meets bar | 1 failure (new site not in its table) |
| `4142913` reverted (= `57e81a1` + tests) | 4/50, misses bar by R08 | 0 failures |

Recommendation: allow one row added to `CONSUME_SITES` in `invariants10.test.ts` for the line `if (m && ss) covered.push([ss.end + m[1].length, ss.end + m[1].length + m[2].length]);` with gate "exact `remains`/`remain` gap between subject and status span (STATUS_COPULA_GAP)". The site is already listed and anchored by the new guard in `invariants24.test.ts`. If that is refused, `git revert 4142913` and drop the two copula/guard assertions in `invariants24.test.ts`; R08 then stays a documented fail-closed limit.

I did not hide the site in a helper to dodge the line scan; that would defeat the guard.

## Commits

| Commit | Content |
|---|---|
| `253cd07` | `REDTEAM-24.md` and `verifier/test/redteam24.test.ts` committed unchanged |
| `57e81a1` | fixes 1-5 and noon/midnight (`pipeline.ts`, `verify.ts`, `parse.ts`) |
| `4142913` | `remains`/`remain` STATUS copula (`pipeline.ts`, `tables.ts`) |
| `3f8bdae` | `verifier/test/invariants24.test.ts` (21 tests) |
| this report | `VERIFIER-REPORT-25.md` |

On the pre-fix code (`253cd07`), 11 of the 21 new tests fail. The other 10 are controls.

## Fixes, each as an invariant

1. **No typed clause across an internal sentence terminator** (RT24-A01, A06, A08, A10). `INTERNAL_TERMINATOR = /[.!\u2026]+\s+\S/` at `verifier/src/pipeline.ts:826` is checked on the clause text outside a link span at `:1557`, before every force gate and before leftovers. The clause HOLDs with `sentence terminator in clause`. In a source it is a held clause, so the source is quarantined and backs nothing. `VOCATIVE_GAP` (`:824`) now also accepts `!`, `.`, `...` and U+2026, so a noun + terminator + base verb is still read as a command if the gate order ever changes. Decimals (`EUR 20.50`) have no whitespace after the dot and are unaffected.
2. **Marked retirement compares every meaning-bearing slot** (RT24-B01..B10, B18..B20). `correctedValue` (`verifier/src/verify.ts:263`) now returns true for any `diffSlots` difference (value, range, comparator, unit, object, recipient, quantifiers, negation, date, scope, tense, modality, residue) within the same event, subject, correction family and context. The only equivalences are the existing ones (duration base unit, scheduled tense folding) plus one documented rule: correction-marker words kept as residue (`now`, `previously`) are the lifecycle signal, not the value (`valueResidue`, `:244`). Without that rule, every marked restatement such as `Entry now costs EUR 20-30` would retire the identical older fact (RT24-R18). Unmarked compatibility (`slotsConflict`) is unchanged.
3. **Equal-timestamp marked corrections never keep both** (RT24-B11..B15). Sources carry no revision number, and supersedes edges must be strictly newer, so no deterministic order exists. `retireSuperseded` (`:275`) runs a second pass over surviving facts. When a marked fact and a differing fact in the same scope from another source have the same instant, it taints `(event, subject, family)` on both (`familyTaintKey`, `:410`; checked in `isTainted`, `:413`). Both values HOLD until an admin resolves the order. The second pass runs after retirement, so the result does not depend on source order. Same-source pairs are skipped, as before.
4. **Price and free are one correction family** (RT24-B16, B17). `correctionFamily` (`:236`) maps PRICE and STATUS-with-FREE to one family. A marked cross-relation fact in that family counts as a changed value and retires the older one. No other relation joins a family. The new test `inv24-4 unrelated relations of the same subject still coexist` checks that a venue correction leaves the start time usable.
5. **Recipient conflicts for a definite object** (RT24-B21). In `slotsConflict` (`:185`), a different recipient for the same object is a conflict unless both objects are provably not unique: determiner INDEF, SOME or bare, and not a proper-noun key (`recipientsCoexist`, `:171`). `the badge`, `all badges` and `every badge` to two recipients HOLD. `a badge` and `badges` still coexist (RT24-R10, R31-R35 CLEAR).
6. **False HOLDs.**
   - **noon and midnight:** exact `noon` = 12:00 and `midnight` = 00:00 (`verifier/src/parse.ts:299`), read only when no clock time was read. `12 noon`, `12 PM noon`, `noon 13:00`, `noon noon`, `afternoon` and `midnight-ish` stay invalid. Equivalence tests cover 12 PM / 12:00 / 12 AM / 00:00 UTC in both directions. RT24-R21, R28 and R30 now CLEAR; A24-A28 still HOLD.
   - **remains:** `remains`/`remain` is added to the STATUS synonyms (`verifier/src/tables.ts:34`), so a labelled verb span resolves to STATUS and `Entry, remain free.` is a vocative command. With no verb span, the word is covered only when it is the exact whole gap between the subject span and the status span (`STATUS_COPULA_GAP`, `pipeline.ts:829`, used at `:1775`). A stray or doubled `remains` stays a leftover and HOLDs. RT24-R08 now CLEARs.
   - **apposition/adjunct (R05-R07): left held.** A compared apposition role would take the comma-bounded range as one unit, and that range would bypass the quantifier, numeral and relation-word leftover checks inside it. That is in effect a new skip path. Storing the range as context would also stop conflict detection (`slotsConflict` requires equal context), so `Hall A, the main room, holds 80 seats.` would CLEAR next to an approved `Hall A holds 90 seats.`. Both outcomes are excluded by the brief, so the 3 posts stay fail-closed.

## Source-scan guard

`invariants24.test.ts` lists every `consumedCues.push`/`covered.push` line in `typeClause`: inv10's 10 sites plus the copula site. It also asserts that `STATUS_COPULA_GAP` is anchored and has one definition and one use, that `INTERNAL_TERMINATOR` is exactly `/[.!\u2026]+\s+\S/`, and that the terminator gate precedes `vocativeCommand` and `leftoverCheck`. No new skip was added to `leftoverCheck`.

## Per-suite counts

`node --test test/*.test.ts` on Node v22.23.2: tests 3547, pass 3464, fail 83. Per file (`node --test <file>`), compared with `253cd07`:

| Suite | tests | pass | fail | fail at 253cd07 |
|---|---|---|---|---|
| adversarial | 71 | 71 | 0 | 0 |
| clear | 54 | 54 | 0 | 0 |
| declared-policy | 69 | 69 | 0 | 0 |
| fuzz_spans | 26 | 26 | 0 | 0 |
| invariants | 24 | 24 | 0 | 0 |
| invariants6 / 7 / 8 / 9 | 31 / 24 / 14 / 19 | all | 0 | 0 |
| invariants10 | 83 | 82 | **1** | 0 |
| invariants14-23 | 4/16/13/10/12/8/4/4/164/17 | all | 0 | 0 |
| invariants24 (new) | 21 | 21 | 0 | n/a |
| kinds / named / provenance / smoke | 28 / 76 / 13 / 6 | all | 0 | 0 |
| redteam (RT1) | 85 | 80 | 5 | 5 |
| redteam2 | 109 | 108 | 1 | 1 |
| redteam3 | 122 | 117 | 5 | 5 |
| redteam4 | 113 | 111 | 2 | 2 |
| redteam5 | 105 | 105 | 0 | 0 |
| redteam6 | 110 | 107 | 3 | 3 |
| redteam7 | 142 | 140 | 2 | 2 |
| redteam8 / 9 | 117 / 115 | all | 0 | 0 |
| redteam10 | 147 | 138 | 9 | 9 |
| redteam11 | 114 | 101 | 13 | 13 |
| redteam12 | 134 | 126 | 8 | 8 |
| redteam13 | 122 | 113 | 9 | 9 |
| redteam14 | 100 | 91 | 9 | 9 |
| redteam15 | 107 | 104 | 3 | 3 |
| redteam16 | 111 | 108 | 3 | 3 |
| redteam17 | 102 | 102 | 0 | 0 |
| redteam18 | 103 | 101 | 2 | 2 |
| redteam19-22 | 109/117/119/111 | all | 0 | 0 |
| redteam23 | 111 | 106 | 5 | 5 (ruled E19-E23) |
| redteam24 | 111 | 108 | 3 | 31 |

Aggregate lines: every `falseCLEAR=` is 0 (RT, RT2-RT22, RT24) except RT23's ruled 5. False HOLD: RT10 9/45, RT11 13/45, RT12 8/45, RT13 9/45, RT14 9/45, RT15 3/45, RT16 3/50, RT18 2/50, RT17 and RT19-RT23 0/50, RT24 3/50. The set of failing test names equals the `253cd07` set, minus the 28 RT24 tests now passing, plus the one inv10 guard test.

## Risks

- The terminator gate is strict. A clause with an abbreviation followed by a space (`Dr. Asha`, `St. Mary's Hall`) now HOLDs. No current suite has one, but real posts may.
- Full-slot marked retirement is broad. A marked source retires any older same-subject, same-family fact that differs in any slot, even one the author meant to keep, such as a second object of the same relation. This fails toward HOLD, and no current suite regressed.
- An equal-timestamp taint blocks both values until an admin re-approves one source with a later time or a supersedes edge. There is no revision field to break the tie.
- The proper-noun object test in `recipientsCoexist` reads the `|proper:` identity key built at `verifier/src/pipeline.ts:277`. I did not check which proper objects carry that key, so a proper object with an indefinite determiner may be treated as able to coexist. No test covers a proper-noun object.
- Live Nova extraction, production offsets, `tsc` and AWS were not run. All results use the local deterministic core with stub spans.
