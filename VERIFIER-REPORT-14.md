# VERIFIER-REPORT-14 - fix round 13 against REDTEAM-13

Date: 2026-12-11 IST. Branch `feat/verifier-core`, base `1307392`. Not pushed, no PR.

| Commit | What |
|---|---|
| `7d20569` | `REDTEAM-13.md` and `verifier/test/redteam13.test.ts` committed unchanged (Sol's untracked files) |
| `219d486` | `verifier/src/pipeline.ts`, `verifier/src/tables.ts`, `verifier/src/verify.ts`: the five REDTEAM-13 seams and the R13 false HOLD |
| `5a60b22` | `verifier/test/invariants10.test.ts`: inv13 design block (8 tests) plus updates to inv10/inv12; `verifier/test/invariants.test.ts`: INV5 control split and reversed for source quarantine |

No `redteam*.test.ts`, `fixtures.ts` or `sample.ts` file was edited. `PROBE.md` (untracked, not mine) was left alone.

## Result

Run from `verifier/` on Node 22.23.2, no npm, no network: `node --test test/*.test.ts`

```text
before (7d20569 = 1307392 + RT13 files): tests 1996, pass 1942, fail 54
after  (5a60b22):                        tests 2004, pass 1986, fail 18
```

Failure-list comparison by test name (sorted `not ok` names, `comm` against the baseline list): 36 baseline failures now pass (all 35 RT13 false CLEARs and the RT13-R13 false HOLD). No test fails that passed before. The 18 remaining failures are exactly the 18 known false HOLDs from `VERIFIER-REPORT-13.md` (RT1 C09/C16/C22, RT11 R10/R11/R13, RT2 C42, RT3 C09/C16/C22/C31, RT4 C40/C42, RT6 X17/X18/X24, RT7 X27/X28). The 8 new tests are the inv13 block plus the split INV5 control; all pass.

| Suite | Attacks false CLEAR | Realistic false HOLD | Bar |
|---|---|---|---|
| RT13 | 0/76 (was 35) | 0/45 (was 1): report 0/15, condition 0/15, plain 0/15 | <=4/45 |
| RT12 | 0/88 | 0/45 | <=4/45 |
| RT11 | 0/68 | 3/45 (unchanged): report 3/15 | <=4/45 |
| RT10 | 0/101 | 0/45 | <=4/45 |
| RT9 | 0/69 | 0/45 | <=4/45 |
| RT8 | 0/70 | 0/46 | <=4/46 |
| RT7 | 0/91 | 2/50 (unchanged) | <=5/50 |
| RT6 | 0/65 | 3/44 (unchanged) | <=4/44 |
| RT5 | 0/60 | 0/44 | <=4/44 |
| RT4 | 0/66 | 2/45 (unchanged) | <=4/45 |
| RT3 | 0/72 | 4/48 (unchanged, no new holds) | <=4/48 |
| RT2 | 0/65 | 1/42 (unchanged) | <=4/42 |
| RT1 | 0/52 | 3/32 (unchanged, no new holds) | <=3/32 |
| SAMPLE | n/a | 0/32 | 0/32 |
| FUZZ / KINDS | 0/18, 0/18 | n/a | 0 |

Named, adversarial, clear, smoke, provenance and invariant suites: all pass. Every pass bar in the brief is met. Source quarantine broke no false-HOLD bar, so no trade-off question is open.

## What changed

### 1. Relative clauses bind to the subject span (6 false CLEARs, A13-A18)

`pipeline.ts` new `boundSubject(text, start, list)`: `who`/`which` binds to the role span that ends nearest before the marker, with only whitespace and commas between. That span must be the clause's subject role; a context span (or any non-subject role) ending there leaves no bound subject. `antecedent` now takes that span and reads number and class only from the span's own head token (NOUN_NUMBER or a condition name). `parseConditionRange(text, range, subject)` returns false for a who/which range without a bound subject. `classifyCondition`, `conditionRange` and `forceExclusions` pass the clause's span list through.

So `The class, with participants, which are ready, includes snacks` is unparsed (HOLD); `The class, which is ready, includes dinner` still parses. A relative clause after an object (`... lunch for students who register`) also HOLDs, a deliberate fail-closed cost.

### 2. Particles live on each VerbShape (10 false CLEARs, B01-B10)

`tables.ts` `VerbShape` replaces `particle?: "out"` with `particles?: ReadonlySet<string>` (none by default) and `particleRequired?: boolean`. Listed meaning-preserving pairs, each needed by a realistic corpus post:

- register, arrive: early, late, online
- attend, join: online
- open, close, start, begin, end, finish (intransitive shape): early, late
- clear: none
- sell: out, required

`CONDITION_PARTICLES` is now only the vocabulary; `parseConditionRange` accepts a trailing particle only when the matched shape lists it. `clears out`, `register out`, `starts out`, `arrive up`, `join up`, `open out`, `ends up`, `begins out`, `attend up`, `register up` HOLD.

### 3. Event-verb participles are not settled states (1 false CLEAR, B12)

New `pipeline.ts` `eventParticiple(w)`: true for any past form in `CONDITION_VERB_FORMS` (closed, opened, registered, ...). The copular branch accepts a `CONDITION_STATES` word only when it is not an event participle, so `when doors are closed` HOLDs. `open`, `ready`, `full`, `confirmed`, `shown` and the other states still parse. No typed-status path exists in the condition grammar, so there is no exception.

### 4. Proper-name-capable subjects keep their case (8 false CLEARs, C01-C08)

`resolveSubject` appends a case tag to the subject key for every word that is not a closed common role word (`foldableWord`: a determiner in `tables.ts` `ROLE_DETERMINERS` or a `NOUN_NUMBER` noun). `May` and `may` resolve to `may|case:U` and `may|case:l`, so they are different subjects and HOLD. Common words (`the workshop`, `participants`, `entry`, `Hall A`) carry no tag and still fold, which keeps the RT12/RT13 report posts CLEAR.

`spanReason` keeps its offset-level first-letter fold. A first attempt also restricted that fold to the common set, but it held 24 correct fixtures (SAMPLE-14, KINDS K-RTE, clear/named FR1 and T11, RT1 C24, RT2 2, RT3 7, RT4 5, RT5 3) (stub surfaces such as `free` for `Free entry`, `questions` for `Questions go ...`). Role values are read from the text slice, so the fold never sets a typed value; the case comparison now happens once, in the subject key.

### 5. Source quarantine (10 false CLEARs, E01-E10)

`verify.ts` new `quarantined(typed)`: true when any typed clause of a bound approved source is `hold`. In `buildSourceFacts`, a quarantined source pushes no fact at all, marked or not, correction or not. When it is not retired it taints the subject of every non-framing clause; a clause with no resolved subject (`It holds 41 people`, pronoun subject) taints the whole event, so a separate clean source cannot back the claim either.

To keep the existing reason contract, a taint now overturns only a claim that would otherwise CLEAR. A claim that HOLDs anyway keeps its own reason (for example `no approved fact` in named SB1-SB5 and S1b). The verdict logic is unchanged: tainted and matched still means HOLD.

`invariants.test.ts`: the old INV5 control "an unmarked untypable source does not taint" asserted the behaviour REDTEAM-13 reverses. It is split into the readable-update control (still CLEAR) and a new test asserting the unmarked untypable source now HOLDs with `tainted source`.

### 6. Tense and modality from the asserted core (false HOLD R13)

`typeClause` reads `findModality`, `findTense` and the tense-auxiliary cues from `coreForNeg` (the text after an accepted report prefix), the same slice negation already used. `The venue had formally stated that Hall B has 120 seats` is PRESENT and CLEARs against `Hall B has 120 seats`. The prefix grammar admits only has/have/had/did as its auxiliary (no modals), and the prefix is consumed whole, so no prefix word can leak into or be dropped from the core.

### 7. Design test (`invariants10.test.ts`, inv13 block)

- Static: `parseConditionRange` reads `s.particles?.has(`, has no shape-free particle path, returns false without a bound subject; `antecedent` reads the bound subject span, not the last raw token before the marker.
- inv12 exhaustive test updated: every condition verb form x every condition noun subject x every particle (plus away, off, in) parses exactly when a listed shape covers that subject and particle.
- Per-particle who/which: for every person-subject lemma and every particle, `Participants who <verb> <p> receive badges` CLEARs exactly when the shape lists it.
- Relative binding: context span between subject and who/which HOLDs for both numbers; adjacent subject CLEARs; relative after an object HOLDs.
- Every `CONDITION_STATES` word parses after `are` exactly when it is not an event participle.
- Case: 7 proper-name-capable words HOLD against their lower-case form, with lower-case and exact surfaces; `the workshop` still folds.
- Tense: reporter perfect/emphatic auxiliary leaves the fact present (CLEAR); past, future or modal inside the core HOLDs.
- Quarantine: 5 unreadable second sentences (pronoun subject, unsupported verb, approximate value, hedge verb, eventive passive condition). Each must type as `hold`, `quarantined` must be true, the readable sentence must not back the claim, and a separate clean source must not back it either. Control: the readable sentence alone CLEARs.

Mutation check (run by hand, then reverted): disabling the quarantine branch fails the inv13 quarantine test; accepting any particle regardless of shape fails the inv12 exhaustive test and the inv13 particle test.

## Not tested

- Live Amazon Nova extraction. Every case uses exact stub spans; real extractor offsets and surfaces (in particular the case of subject surfaces) are unverified.
- AWS, AgentCore Gateway, network paths and any deployed publish gate.
- `tsc` type check (no npm install in this round); Node 22 strips types at run time.

## Risks

- Quarantine is wholesale: one unreadable sentence in a long approved source (an FAQ page, a schedule with a hedged line) makes every fact in it unusable and taints its subjects or the event. No current corpus post breaks a bar, but real sources are longer than fixtures.
- The case tag applies to the subject only; object and recipient case handling is unchanged from round 12.
- Particle and common-word lists are closed tables, not a grammar. Unlisted pairs (for example `attend early`) HOLD.
- A relative clause can bind only to the subject; relatives on objects or recipients HOLD.

Skipped: tsc, live Nova and AWS. Fixes were checked only against stubbed spans.
