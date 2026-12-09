# VERIFIER-REPORT.md - ClearToSay deterministic CLEAR/HOLD core, test results

Writer: kirocrew-worker (item it_5f9719e1, round 9). Date: 2026-12-09 (IST). Local only: no AWS call, no network, no
model. Feature branch `feat/verifier-core`, never pushed, no PR. Rules: `VERIFIER-RULES.md`. Spec: `amplify-your-ideas/
DECISION-GENERIC.md` sections 5 and 9. Attack sources: `REJUDGE-{OPUS,SOL}-V{4,5}.md`, `BUILD-PLAN-REVIEW.md`.

## What was built

A TypeScript verifier (`verifier/src/`) that decides CLEAR or HOLD for a draft against an approved source library. Nova
extraction is stubbed behind the `Extractor` interface (`verifier/src/extractor.ts`); `StubExtractor` replays checked-in
clause/role spans, and a live Nova call plugs in later with no change to the decision logic. The deterministic core owns
cue re-derivation from the clause text, the complexity/taint/framing classification, the leftover- and unknown-word checks,
number/date/money parsing, subject resolution with event scope and alias ambiguity, frame-order role assignment, and all
matching, comparator-interval conflict, supersession, containment and the coverage gate. A corrupted Nova proposal can only
cause a HOLD, never a CLEAR.

## Test command

Run with Node 22.18+ (TypeScript type-stripping; no npm install, no dependencies, low memory). From `verifier/`:

```
node --test 'test/*.test.ts'          # whole suite
node --test test/named.test.ts        # one suite at a time (memory-tight)
node --test test/adversarial.test.ts
node --test test/clear.test.ts
```

(Node used for this run: v22.23.2.)

## Results (all green)

| Suite | File | tests | pass | fail |
|---|---|---:|---:|---:|
| Named cases + reason codes | `test/named.test.ts` | 76 | 76 | 0 |
| Adversarial (0 false CLEAR) + proposal mutators | `test/adversarial.test.ts` | 71 | 71 | 0 |
| CLEAR controls + SAMPLE corpus | `test/clear.test.ts` | 54 | 54 | 0 |
| Smoke | `test/smoke.test.ts` | 6 | 6 | 0 |
| **Whole suite** | `test/*.test.ts` | **207** | **207** | **0** |

### Bar 1 - adversarial: false CLEARs = **0** (the hard requirement)

Every HOLD-expecting case gave HOLD. The set is: every spec HOLD named case (section 5.6), the REJUDGE attack sentences
(Opus V4/V5 and Sol V4/V5), the coordinate-cut sources A21-A26 (Opus V5 attacks 21-26), the status-flip conflicts A28-A29
(Sol attacks 28-29), supersession SUP1 (Sol V5 attack 11), and containment CON1 (Sol V5 attack 18). Proposal mutators
O2/O6/O10/O11 (spec 5.6) each HOLD: an empty proposal, a subject/object swap (caught by the frame-order check), a comparator
the text contradicts, and a tense cue the proposal omits.

### Bar 2 - SAMPLE CLEAR corpus: n = **32**, false HOLDs = **0**, rate = **0.0%**

32 realistic community/event/release-note posts (`test/sample.ts`), each labelled SAMPLE, each expected CLEAR; Logesh's own
posts can replace them later. They vary surface form (number words, `Rs`/`INR`, date formats, `80+`/`at least`, passive,
apposition, bracket, enumeration, multi-sentence with framing). All reached CLEAR. The named CLEAR controls (T1-T14, TN3,
MD3, XE2, FR1, TN4, K7c) and the disjoint-context control CON2 also hold. A verifier that HOLDs everything fails this suite,
so the 0% rate is a real measurement, not a trivially-passed bar.

### Bar 3 - every spec named case with its asserted reason code

All 76 named cases pass (`test/named.test.ts`). Unambiguous reason codes are asserted exactly (`slot negation`, `slot
comparator`, `slot tense`, `slot modality`, `slot scope`, `slot unit`, `conflict`, `superseded`, `pronoun subject`,
`no agent`, `relative number`, `weekday mismatch`, `unknown word`, `unparsed words: X`, `ambiguous alias`, `double
negation`, `too_complex`). Cases where the spec's own label is ambiguous (multiple nearest facts, role reversals) assert
HOLD plus an accepted reason set, documented as reconciliation E in `VERIFIER-RULES.md`.

## Reconciliations where a spec named case contradicted the coded rules

Recorded in full in `VERIFIER-RULES.md` section 7 (case, old expected, new expected, why). Summary:

- **A. Supersession / containment** (brief rules a, b): a newer PAST fact supersedes an older scheduled FUTURE fact (SUP1); an
  unqualified generic fact conflicts with a newer restrictive fact (CON1); disjoint contexts do not conflict (CON2). This
  overrides the spec's "progression, not a conflict" and its "different context => never conflict".
- **B. Subordinator list narrowed** (Opus V5 M3): `as` (F6 role marker), `until/till/by/from/since/before/after` (date
  comparators) and `while/whereas` (coordinate cut words) are not subordinators, so TN3 is CLEAR (was unreachable), and R1,
  TN1, TN5, C7 keep their asserted reason codes instead of a spurious `too_complex`.
- **C. Scheduled passive "held"** (TN4): `held in/at` => LOCATED_AT, `held on` => ON_DATE, needing no agent, so the common
  future venue sentence parses and clears via NONPAST.
- **D. Fragment vs attributive precedence** (FR1/T11): an attributive status keeps its own generic noun as subject, so both
  "Free entry." and "Entry is free." match the same source.
- **E. Value-mismatch reason labelling**: one differing slot => `slot <name>`, else `no approved fact`; K keys on
  subject+relation so a unit mismatch surfaces as `slot unit` (L2); K5's `slot subject` is corrected to `slot number`.

## Code commit

- Code, rules and licence commit on `feat/verifier-core`: **`e90546596ca2317fafa941c2b5bf9fe13327dd64`** (short `e905465`).
- This report is committed next on the same branch. Branch not pushed; no PR opened (per the brief).

## What I could not make pass, and known limits (shortcuts)

- Every named case passes. No case was left failing.
- **Frame-order role check is surface-position only.** It catches a subject/object swap (O6) from the text order, but the
  full character-span check of spec 5.2 step 1 runs on real Nova spans, which are stubbed here. The live-Nova path must add it.
- **Clause segmentation and role-span proposal are stubbed** (the `Extractor` boundary). The live path needs Nova plus a code
  cutter behind the same interface; the deterministic decision logic above does not change.
- **Coordinate taint is maximally fail-closed**: any sentence split by `; : - but or` yields no CLEAR-backing clause. This
  over-HOLDs a legitimate compound source sentence (the approver would split it); narrower per-sibling tainting is future work.
- **`APPROX`/`NEAR_BELOW`** conflict uses the point value, no band width. Cross-unit facts (seats vs people) never conflict
  (spec m9). No bundled 20k dictionary; a lowercase alphabetic token is "known" and the leftover rule carries OOV detection,
  so SAMPLE and CLEAR proper nouns must be approved entities.
- Risk: the stub makes extraction correctness out of scope here; the 0 false CLEAR and 0% false HOLD are measured against the
  stubbed spans, not live Nova output. Validate real Nova slot extraction against the stub contract before any judging.
