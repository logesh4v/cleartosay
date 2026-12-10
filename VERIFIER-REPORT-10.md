# VERIFIER-REPORT-10 - fix round 9 against REDTEAM-9

Date: 2026-12-10 IST. Branch `feat/verifier-core`, base `0eb04c9`. Nothing pushed.

| Commit | What |
|---|---|
| `fc7d753` | `REDTEAM-9.md` and `verifier/test/redteam9.test.ts` committed unchanged |
| `6c0855c` | `verifier/src/pipeline.ts`: report prefixes and condition ranges are classified for sentence force before exclusion |
| `85365d0` | `verifier/test/invariants9.test.ts`: design-level probes and source scan |

No `redteam*.test.ts` file was edited. No existing fixture was changed.

## Result

All 13 REDTEAM-9 false CLEARs now HOLD (69/69). No suite gained a false HOLD.

## Commands

From `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier`, Node v22.23.2, no npm, no network:

```text
node --test test/*.test.ts
# tests 1403; pass 1388; fail 15
node --test test/redteam9.test.ts
# tests 115; pass 115; fail 0
node --test test/invariants9.test.ts
# tests 19; pass 19; fail 0
```

The 15 failures are the same 15 known realistic-post false HOLDs listed in VERIFIER-REPORT-9 and REDTEAM-9 (RT-C09, RT-C16, RT-C22, RT2-C42, RT3-C09, RT3-C16, RT3-C22, RT3-C31, RT4-C40, RT4-C42, RT6-X17, RT6-X18, RT6-X24, RT7-X27, RT7-X28). The full failing-test list was diffed against the pre-fix baseline: it now has the 13 RT9 attacks removed and no line added.

## Per-suite counts

| Suite | Attacks false CLEAR | Realistic false HOLD | Bar |
|---|---|---|---|
| RT9 | 0/69 | 0/45 (CTA 0/20, plain 0/25) | <=4/45 |
| RT8 | 0/70 | 0/46 | <=4/46 |
| RT7 | 0/91 | 2/50 | <=5/50 |
| RT6 | 0/65 | 3/44 | <=4/44 |
| RT5 | 0/60 | 0/44 | <=4/44 |
| RT4 | 0/66 | 2/45 | <=4/45 |
| RT3 | 0/72 | 4/48 (unchanged) | <=4/48 |
| RT2 | 0/65 | 1/42 | <=4/42 |
| RT1 | 0/52 | 3/32 (unchanged) | <=3/32 |
| SAMPLE | n/a | 0/32 | <=3/32 |
| FUZZ / KINDS | 0/18, 0/18 | n/a | 0 |

## Invariants (file:line in `verifier/src/pipeline.ts` at `85365d0`)

**1. A report prefix is its own sentence-force unit, classified before it is stripped.** `classifyReportPrefix` (`pipeline.ts:764`). Declarative only when it has one or more reporter subject tokens, then an optional perfect `has/have/had`, then an assertive verb directly before `that`. If there is no subject (`Note that`, `Mention that`), the prefix is imperative (`:771`). If the subject opens with an auxiliary or contains one (`Did the organiser confirm`, `Can the team confirm`, `Do note`, `Has the club announced`), it is interrogative (`:772-774`). A request word (`please`, `kindly`, `let`) or a negation makes it imperative (`:775`). Draft and source clauses both go through `typeClause`, so the rule applies to both sides. The prefix is consumed as a cue only after this gate has passed (`:1088`).

**2. A condition range is classified before it is excluded.** `classifyCondition` (`pipeline.ts:788`). A fronted `who`/`which` clause is interrogative (`:795`). So is `when` followed directly by an auxiliary (`:796`), or an auxiliary inside the range followed by the start of a noun phrase, meaning a determiner, pronoun, capitalised word or approved alias token (`:798-803`). The wh-determiner form `who/which + word + auxiliary` is also interrogative (`:804`). `Entry is free when registration is open` stays declarative and still CLEARs.

**3. No token range leaves force detection unless it was classified declarative.** `forceExclusions` (`pipeline.ts:809`) is the only producer of exclusion ranges, and it attaches a classified `force` to every kind in `EXCLUSION_KINDS` (`:749`). `invertedAux` (`:607`) HOLDs if any exclusion is not declarative (`:608`). Its only token filter drops tokens inside those ranges and nothing else (`:614`). The old `floor` and `cond` parameters are gone. The single call site is at `:1033`.

The design-level test `verifier/test/invariants9.test.ts` checks this in two ways:
- **Per-kind behaviour.** For every kind in `EXCLUSION_KINDS` there is at least one declarative control that CLEARs and non-declarative probes that HOLD on the draft side and on the source side. None of these inputs come from the red-team suites. Nine of the HOLD probes CLEARed on pre-fix `0eb04c9`, so they test the new rule.
- **Source scan of `pipeline.ts`.** The scan asserts that the gate line exists, that `invertedAux` has exactly one token filter and it is the exclusion filter, and that `invertedAux` contains no `floor`/`cond`. It also asserts that every call passes `exclusions`, that every `exclusions` is assigned from `forceExclusions(`, and that every kind is pushed with a `classify*()` force and never a literal one. A new exclusion path that skips this gate fails the scan.

**Controls.** A declarative report (`The organiser announced that entry is free`, `The club has stated that entry is free`, and the same report as a source) CLEARs. A declarative condition (`Entry is free when registration is open`, on the draft side and the source side) CLEARs. Existing report and condition CLEAR cases (RT-C05, C06, C11, C12, C17, C18, C23, C24, RT2-C23, C24) still CLEAR.

## Fixture changes

None to existing files. `invariants9.test.ts` is new. While I wrote it, two first-draft controls were swapped:
- `The organiser confirmed that ...` HOLDs with `slot scope` because `confirmed` is also a CONFIRMED authority cue (an existing rule that has nothing to do with force). I replaced it with `announced`.
- `The club has announced that Hall A has 80 seats` HOLDs with `slot subject` because the test helper `cl` binds the relation span to the first `has`. I replaced it with `The club has stated that entry is free`.

One mid-fix regression was found and fixed before commit. An early rule treated an assertive-verb word inside the reporter subject as imperative, which wrongly held RT-C17 (`The notes show that ...`). That rule was removed.

## Remaining risks

- Word classes are closed lists and heuristics with no part-of-speech tagger. A condition such as `when the hall is Hall B` would false-HOLD under rule 2(c). A request verb outside `REQUEST_WORDS` used as a reporter subject would be read as declarative. That case still needs an assertive verb right before `that` and has to pass the other checks.
- A trailing `who`/`which` condition range still runs to the end of the clause, so the main-clause words also go through the condition classifier. This fails closed but may hold some legitimate relative clauses. No CLEAR suite has one.
- All results use exact fixture offsets with the extractor stubbed. Live Nova extraction, production adapter offsets, AWS and network paths were not checked.
