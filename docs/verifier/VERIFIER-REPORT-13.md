# VERIFIER-REPORT-13 - fix round 12 against REDTEAM-12

Date: 2026-12-10 IST. Branch `feat/verifier-core`, base `2e78d77`. Not pushed, no PR.

| Commit | What |
|---|---|
| `b028f9f` | `REDTEAM-12.md` and `verifier/test/redteam12.test.ts` committed unchanged (Sol's untracked files) |
| `8536363` | `verifier/src/tables.ts`, `verifier/src/pipeline.ts`: per-lemma condition verb shapes, closed noun-number table, one-letter Roman ids rejected, case fold at the embedded-clause start |
| `c8f6e0a` | `verifier/test/invariants10.test.ts`: design test extended with the inv12 block |

No `redteam*.test.ts`, `fixtures.ts` or `sample.ts` file was edited. `PROBE.md` (untracked, not mine) was left alone.

## Result

Run from `verifier/` on Node 22.23.2, no npm, no network: `node --test test/*.test.ts`

```text
before (b028f9f = 2e78d77 + RT12 files): tests 1870, pass 1829, fail 41
after  (c8f6e0a):                        tests 1874, pass 1856, fail 18
```

Failure-list comparison by test name (`diff` of sorted `not ok` names against the baseline list): 23 baseline failures now pass (all 16 RT12 false CLEARs and all 7 RT12 false HOLDs). No test fails that passed before. The 18 remaining failures are exactly the 18 known false HOLDs listed in `VERIFIER-REPORT-12.md` (RT1 C09/C16/C22, RT11 R10/R11/R13, RT2 C42, RT3 C09/C16/C22/C31, RT4 C40/C42, RT6 X17/X18/X24, RT7 X27/X28). The 4 new tests are the inv12 block; all pass.

| Suite | Attacks false CLEAR | Realistic false HOLD | Bar |
|---|---|---|---|
| RT12 | 0/88 (was 16) | 0/45 (was 7): report 0/15, condition 0/15, plain 0/15 | <=4/45 |
| RT11 | 0/68 | 3/45 (unchanged): report 3/15, condition 0/15, plain 0/15 | <=4/45 |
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

Named, adversarial, clear, smoke, provenance and invariant suites: all pass. Every pass bar in the brief is met: 0 false CLEAR on every suite, RT12 88/88 HOLD, RT12 false HOLD 0/45.

## What changed

### 1. Condition verb objects (5 false CLEARs: D09-D12, D14)

The round-11 grammar had one object path for every finite 3sg or past verb (`objOk && np(...)`), so any closed noun could be any verb's object. It is gone.

- `tables.ts` `CONDITION_NOUNS` now carries a semantic class per noun as well as its number: `person`, `organiser`, `place`, `access`, `process`, `payment`, `ticket`. Each name head (`Hall`, `Room`, ...) has a class in `CONDITION_NAME_CLASS`.
- `tables.ts` `CONDITION_VERB_SHAPES` lists the allowed shapes per lemma:
  - register, arrive, attend, join: intransitive, subject person or organiser.
  - open, close: intransitive with a place, access or process subject; transitive only with an organiser subject and an access or place object ("the organiser opens registration").
  - start, begin, end, finish: intransitive, access or process subject.
  - clear: intransitive, payment subject.
  - sell: ticket subject, particle `out` required.
- `pipeline.ts` `parseConditionRange`: a verb use parses only when one listed shape matches the subject class and, for a transitive shape, the object class. An object is read only on a finite 3sg/past form. The who/which subject class is the antecedent's class.

So `registration opens lunch` (no transitive shape for an access subject), `payment clears volunteers` (clear is intransitive), `the hall registers attendees` (register is intransitive, and a hall is not a person), `the door joins the workshop` and `lunch closes registration` (a process cannot open or close something) are all unparsed and HOLD.

### 2. Agreement (8 false CLEARs D15-D22, and false HOLDs K11-K15)

`antecedentNumber` and its final-`s` guess are deleted. The new `antecedent` reads the number only from `tables.ts` `NOUN_NUMBER` (every condition noun, plus irregular and mass nouns such as people, children, staff, men, women, news, class, status, bus, information, equipment) or from a condition name (`Hall A`, always singular). Collectives that take either number (faculty, team, committee, audience, group, crew, data, media, series, ...) are marked `ambiguous`. An ambiguous or unlisted antecedent returns null, the range is unparsed and the clause HOLDs.

`people`, `children` and `staff` were added to `CONDITION_NOUNS` as plural `person` nouns, so `People who register receive badges` parses and `People who registers` does not. `Faculty who registers` HOLDs as ambiguous; `Faculty who register` would HOLD too (a deliberate fail-closed cost).

### 3. Roman numerals (3 false CLEARs E03-E05)

New `pipeline.ts` `nameId`: a name id is a digit run or one capital letter that is not in `tables.ts` `ROMAN_LETTER_IDS` (I, V, X, L, C, D, M). It is checked before the name-id exception in both the NP grammar and the who/which antecedent. `Stage V`, `Gate X`, `Block I` (and `Hall C`, `Room D`) inside a condition HOLD. `Hall C` as a main-clause subject is unaffected, since that path does not use the condition name grammar. shortcut noted in the code: other capital letters are still accepted as ids; policy-approved exact ids are the upgrade.

### 4. Report false HOLDs R08, R09

The cause was not the reduction of `documented`/`reiterated`. Every entailing report verb gave `role span` with an F6/F8 frame in these fixtures, because the fixture surface is `The workshop` / `Participants` while the text after `that` reads `the workshop` / `participants`. `spanReason` allowed a first-letter case fold only at the sentence start. It now also allows it at `foldAt`, the start of the embedded clause after an accepted report prefix, which is a clause start in the same sense. Only the first letter may differ and the rest must be identical; role values are read from the text slice, never from the surface, so no typed value changes. FUZZ (18 span corruptions) and every attack suite still have 0 false CLEAR.

### 5. Design test (`invariants10.test.ts`, inv12 block)

- Static: `parseConditionRange` and `antecedent` contain no suffix pattern (`s$/`, `endsWith("s")`, `[a-z]{2,}s`, `slice(-1)`); `antecedentNumber` is gone; `antecedent` reads `NOUN_NUMBER`; `parseConditionRange` has no `objOk` and reads `CONDITION_VERB_SHAPES`; `nameId` reads `ROMAN_LETTER_IDS`.
- Exhaustive: every 3sg/past condition verb form x every condition noun subject x (no object, particle `out`, every condition noun object). The range must parse exactly when a listed shape covers that subject and object class. Over 5,000 combinations.
- Agreement: for every `NOUN_NUMBER` word and 10 unlisted words (glass, campuses, alumni, kids, ...), `which is ready` parses only for `sg` and `which are ready` only for `pl`.
- Roman: every name head with I, V, X, L, C, D, M fails; A, B, 2 parse.

Mutation check (run, then reverted): letting a transitive shape take any object class fails the exhaustive test; restoring a final-`s` guess fails the static and agreement tests; dropping the Roman check fails the static and Roman tests.

## Not tested

- Live Nova extraction. All cases still use the stub span builder in `test/build.ts`. The case-fold change assumes a span model may capitalise the first word of an embedded clause; a live model that returns the exact slice is unaffected.
- AWS, AgentCore Gateway, the publish path, network, production adapter offsets.
- Condition verbs, nouns and shapes outside the closed tables. Any realistic post that uses an unlisted verb-object pair, an unlisted antecedent noun or a collective noun with who/which will HOLD; the corpus size for that cost is only the suites above.
