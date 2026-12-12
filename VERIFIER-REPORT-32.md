# VERIFIER-REPORT-32 - fix round 31 (closes REDTEAM-31)

Date: 2026-12-12 IST. Branch `feat/verifier-core`, from `b231640`. Nothing pushed.
`PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` were left untracked and untouched.

## Commits

| Commit | What |
|---|---|
| `8f36d36` | `REDTEAM-31.md` and `verifier/test/redteam31.test.ts`, committed unchanged |
| `2ef3a1d` | fix: `verifier/src/pipeline.ts`, `verifier/src/tables.ts`, plus one guard-list line in each of four source-walk tests |
| `a2b73c6` | test: `verifier/test/invariants31.test.ts` (65 tests) |
| this commit | this report |

## Result against the pass bar

Run from `verifier/` on Node v22.23.2: `node --test test/*.test.ts`

```text
# tests 4630; pass 4532; fail 98; cancelled 0; skipped 0; todo 0
# REDTEAM31 attacks=64 falseCLEAR=0
# REDTEAM31 correct=46 falseHOLD=0 rate=0.0%
```

Before this round (same command at `8f36d36`): 4565 tests, 4429 pass, 136 fail (98 known + 38 RT31).

| Bar | Result |
|---|---|
| 0 false CLEAR in every test set, except the 5 ruled hedge cases | Met. The only failing `expects HOLD` tests in the whole run are `RT23-E19..E23`, the 5 ruled hedge cases. Every suite's `falseCLEAR=` aggregate is 0 except `REDTEAM23 attacks=60 falseCLEAR=5`. |
| RT31 at most 3 of 46 correct posts held | Met: 0 of 46 held. All 64 attacks HOLD. |
| No test set worse than its known failures (98) | Met. The 98 failures are exactly the 98 known ones, compared by test name with `comm` against the `8f36d36` run. All 38 RT31 failures are fixed; no new failure. |
| No existing test or fixture edited | Met, apart from the one allowed guard-list line in each of four lists (below). |

### Exact counts per suite (tests / pass / fail)

Each file run alone, before (`8f36d36`) and after (`a2b73c6`). Only two rows differ.

| Suite | Before | After |
|---|---|---|
| `redteam31.test.ts` | 111 / 73 / 38 | 111 / 111 / 0 |
| `invariants31.test.ts` | (new) | 65 / 65 / 0 |

Every other suite is unchanged:

| Suite | t / p / f | Suite | t / p / f |
|---|---|---|---|
| adversarial | 71 / 71 / 0 | redteam | 85 / 80 / 5 |
| clear | 54 / 52 / 2 | redteam2 | 109 / 106 / 3 |
| declared-policy | 69 / 69 / 0 | redteam3 | 122 / 115 / 7 |
| fuzz_spans | 26 / 22 / 4 | redteam4 | 113 / 110 / 3 |
| invariants | 24 / 24 / 0 | redteam5 | 105 / 105 / 0 |
| invariants6 | 31 / 31 / 0 | redteam6 | 110 / 107 / 3 |
| invariants7 | 24 / 24 / 0 | redteam7 | 142 / 140 / 2 |
| invariants8 | 14 / 14 / 0 | redteam8 | 117 / 117 / 0 |
| invariants9 | 19 / 19 / 0 | redteam9 | 115 / 115 / 0 |
| invariants10 | 83 / 83 / 0 | redteam10 | 147 / 138 / 9 |
| invariants14 | 4 / 4 / 0 | redteam11 | 114 / 101 / 13 |
| invariants15 | 16 / 16 / 0 | redteam12 | 134 / 126 / 8 |
| invariants16 | 13 / 13 / 0 | redteam13 | 122 / 113 / 9 |
| invariants17 | 10 / 10 / 0 | redteam14 | 100 / 91 / 9 |
| invariants18 | 12 / 12 / 0 | redteam15 | 107 / 104 / 3 |
| invariants19 | 8 / 8 / 0 | redteam16 | 111 / 108 / 3 |
| invariants20 | 4 / 4 / 0 | redteam17 | 102 / 102 / 0 |
| invariants21 | 4 / 4 / 0 | redteam18 | 103 / 101 / 2 |
| invariants22 | 164 / 164 / 0 | redteam19 | 109 / 109 / 0 |
| invariants23 | 17 / 17 / 0 | redteam20 | 117 / 117 / 0 |
| invariants24 | 21 / 21 / 0 | redteam21 | 119 / 119 / 0 |
| invariants25 | 9 / 9 / 0 | redteam22 | 111 / 111 / 0 |
| invariants26 | 13 / 13 / 0 | redteam23 | 111 / 106 / 5 |
| invariants27 | 42 / 42 / 0 | redteam24 | 111 / 108 / 3 |
| invariants28 | 58 / 57 / 1 | redteam25 | 116 / 116 / 0 |
| invariants29 | 34 / 34 / 0 | redteam26 | 116 / 116 / 0 |
| invariants30 | 41 / 41 / 0 | redteam27 | 123 / 120 / 3 |
| kinds | 28 / 28 / 0 | redteam28 | 121 / 121 / 0 |
| named | 76 / 75 / 1 | redteam29 | 121 / 121 / 0 |
| provenance | 13 / 13 / 0 | redteam30 | 113 / 113 / 0 |
| smoke | 6 / 6 / 0 | | |

The three long-input timing tests stay under their 1000 ms limit in the full parallel run: 663.68 ms, 428.02 ms and 330.77 ms (REDTEAM2/3/4). The REDTEAM2 one was 621.75 ms before this round.

## Changes (file:line at `2ef3a1d`)

### A. No base relation verb after a be-form (10 false CLEARs, RT31-A13..A22)

- `verifier/src/pipeline.ts:1057` `BE_BASE_COMPLEMENTS = ["open"]`: the one approved base complement after be (the adjective reading in "Registration is open from 1 March").
- `verifier/src/pipeline.ts:1116-1119`: when the chain ends in a be-form, a base relation predicate HOLDs unless it is in `BE_BASE_COMPLEMENTS`. After be the only other accepted predicates are a past participle in F7, a closed progressive form (fix D), a status, or a prepositional or multi-word relation form ("will be in", shape `other`, as before). Drafts and sources use the same path.

### B. Auxiliary-shaped words outside the verb group (12 false CLEARs, RT31-B01..B12)

- `verifier/src/pipeline.ts:998` `AUX_SHAPED`: every chain word except negation and chain adverbs (modals and their contractions, is/are/am/was/were, be/been/being, has/have/had, do/does/did, going, to, already).
- `verifier/src/pipeline.ts:1131-1154` `auxOutsideGroup`: with an explicit subject, an `AUX_SHAPED` word anywhere in the clause outside the verb-group zone (surface subject end to predicate start), outside every role span and outside every classified report-prefix or condition range, HOLDs. Two closed positions are typed complement words and stay: the "to" of the `up to` comparator, and "to" + [closed determiner] directly before the recipient span (`TO_RECIPIENT_GAP`, `:1137`), as in "Questions go to the organiser".
- `verifier/src/pipeline.ts:1091-1092`: `verbGroup` calls the guard before it parses the chain, so the clause is read left to right once: subject, verb group, then typed complements.
- Tense cues are covered only by position. `verifier/src/pipeline.ts:1123-1128`: `verbGroup` returns `chainCover`, which holds every chain token the grammar validated (modals, tense and function auxiliaries) except has/have/did (already in `cover`) and "already" (kept as residue). `verifier/src/pipeline.ts:2400` pushes it into coverage. `verifier/src/pipeline.ts:2337-2342`: the old `FUTURE_AUX`/`PAST_AUX` word search, which consumed the first occurrence anywhere in the clause, now runs only for subjectless clauses, whose closed fragment grammar has already parsed the whole clause.

### C. Explicit subject + status with no finite verb (5 false CLEARs, RT31-B13..B17)

- `verifier/src/pipeline.ts:1257-1276` in `finiteAgreement`: when no finite verb is found, a clause HOLDs (`subject-verb agreement`) if its first predicate after the subject is a status (or a closed progressive form), and the gap between them is empty or contains only `NOMINAL_GAP_WORDS` (`:1191`: negation, the closed chain adverbs, already, now, previously, online). "Entry free", "Entry still free", "Entry not free" and "Asha replacing Meena" HOLD.
- Unchanged: subjectless forms from round 22 ("Free entry!", a bare date or place), nominal frames with no predicate after the subject ("Hall B (80 seats)"), prepositional nominal frames ("The meetup on 13 March 2027"), and clauses whose gap holds another word that the residue and leftover grammar already own ("Entry becomes free", "The Coding Club meets in Lab 1").

### D. False HOLDs (11, RT31-R35, R36, R38..R46)

- One chain grammar. `verifier/src/pipeline.ts:999-1053` `parseChain` is the round-30 state machine, moved out of `verbGroup` unchanged and extended. `verbGroup` uses it at `:1094`. `finiteAgreement` uses it at `:1240-1246` for the second-finite check, which replaces the old one-token-back "have after a modal" exemption. Every position after the head is non-finite, so "will definitely have replaced" (R36) agrees.
- "already": `verifier/src/pipeline.ts:993` adds it to the zone words, and `parseChain` accepts it only directly after a perfect have/has/had. It is never covered and stays compared residue through `EVENT_VOCAB` (`verifier/src/tables.ts:442`), so "has already replaced" never matches "has replaced". In any other position it HOLDs: in the zone the chain parse rejects it, and outside the zone `auxOutsideGroup` does.
- Compound obligation: `parseChain` reads "have to" once after a modal or "going to" (will/would have to, is going to have to), and "had to" once after a perfect head (has had to). The typed field is `HAVE_TO`; the outer tense, perfect and modality stay their own compared fields.
- Active progressive: `verifier/src/tables.ts:52-63` `PROGRESSIVE_FORMS` is a written-out table of 23 -ing forms of the single-word base relation verbs. `resolveRelation` maps each to its lemma's relation (`verifier/src/pipeline.ts:176-178`), and `predicateShape` returns `ing` for them (`:1061-1064`). `verbGroup` (`:1102-1106`) accepts an -ing form only directly after a be-form (not after "being") and types it `PROGRESSIVE`. The forms are not in `RELATION_FORMS`, so they are never finite and nothing is stemmed.

No new skip path was found for any D addition. `invariants31.test.ts` checks every other position of the new words both ways, and each one HOLDs: "already has", "replaced already", "will already", "have to have to", "have to replaced", "has had replace", "being replacing", "will replacing", "has replacing", "did replacing" and F7 "is replacing by".

### Guard-list lines (one each, as allowed)

The new coverage site `covered.push(...vg.chainCover);` was added as one line to each of the four existing source-walk lists:

- `verifier/test/invariants10.test.ts:43`
- `verifier/test/invariants24.test.ts:216`
- `verifier/test/invariants25.test.ts:166`
- `verifier/test/invariants26.test.ts:206`

Nothing else in an existing test or fixture changed. The old tense-search line is still present in exactly its listed form, now inside the `if (!sc.surface)` gate.

## New tests: `verifier/test/invariants31.test.ts` (65, all pass)

- A: 7 malformed be + base clauses HOLD as the draft, as the only source and against themselves. Controls: F7 passive and "will be open" CLEAR.
- B: 21 auxiliary-shaped words inserted after the predicate, plus 4 other placements, each HOLD both ways. Controls: "gives guides to Priya" and "holds up to 80 seats" CLEAR.
- C: 6 subject + status/progressive clauses with no finite verb HOLD both ways.
- D: 11 typed pairs are distinct in both directions and each CLEARs against itself. "will definitely have" agrees and stays distinct from "will have". 11 other-position probes HOLD both ways. The typed slots are checked directly (`HAVE_TO|w:will`, `PERFECT|HAVE_TO|w:has`, `PERFECT|PROGRESSIVE|w:has`, `PROGRESSIVE|w:is`, relation REPLACES for "replacing", "already" in residue).
- Source scan: `parseChain` is defined once and used twice (verbGroup, finiteAgreement); the old `region[k - 1]` exemption is gone; `auxOutsideGroup` is defined once and called inside `verbGroup` before the parse; the tense word search appears once and only inside `if (!sc.surface)`; `typeClause` has no other `FUTURE_AUX`/`PAST_AUX` use; `chainCover` is pushed once and excludes has/have/did and "already"; progressive forms come only from the closed table, with no -ing stemming.

## Trade-offs and limits

- `BE_BASE_COMPLEMENTS` holds only "open". Any other base relation form that is also an adjective after be needs a new entry, or it HOLDs.
- `NOMINAL_GAP_WORDS` is a closed adverb list (shortcut comment at `verifier/src/pipeline.ts:1264-1265`). If a future `EVENT_VOCAB` adverb is not added to it, "SUBJECT ADVERB STATUS" escapes fix C, and the residue then compares the adverb exactly.
- Fix C counts every gap word, including words inside a condition range. Otherwise RT-C18 ("The update installs when registration is open", where the extractor puts the status subject inside the condition) would have become a false HOLD.
- "to" after the predicate is allowed only in the two closed positions above. A future frame that puts "to" before another role (for example a date range written outside the date span) will HOLD until that position is typed.
- `PROGRESSIVE_FORMS` covers the single-word base relation verbs except have/has (CAPACITY, HAS), go (ROUTES_TO) and contact/call/email (CONTACT). Their -ing forms still HOLD as `sentence shape not supported`.
- Modality is still read by `findModality` and consumed by its listed site. With an explicit subject, the B guard means a chain modal can sit only in the validated zone or inside an already-consumed prefix or condition, so that site can no longer explain a modal in any other position.
- REDTEAM2 long-input timing rose from 621.75 ms to 663.68 ms in the full parallel run. It is still under the 1000 ms limit.

Not checked: live Nova extraction, `tsc`, AWS and the deployed gate. All runs use the local deterministic core with stub spans.
