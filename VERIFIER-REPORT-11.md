# VERIFIER-REPORT-11 - fix round 10 against REDTEAM-10

Date: 2026-12-10 IST. Branch `feat/verifier-core`, base `c042e7a`. Not pushed, no PR.

| Commit | What |
|---|---|
| `f6f05b0` | `REDTEAM-10.md` and `verifier/test/redteam10.test.ts` committed unchanged |
| `c0bdc3e` | `verifier/src/pipeline.ts`, `verifier/src/tables.ts`: report prefixes and condition ranges reduce only through an allowlist grammar |
| `8b111fd` | `verifier/test/invariants10.test.ts`: design test (consume/skip site walk, allowlist mutation probes, shape probes) |

No `redteam*.test.ts`, `fixtures.ts` or `sample.ts` file was edited.

## Result

Run from `verifier/` on Node 22.23.2, no npm, no network: `node --test test/*.test.ts`

```text
before (c042e7a + RT10 files): tests 1550, pass 1472, fail 78
after  (8b111fd):              tests 1576, pass 1561, fail 15
```

The 15 remaining failures are exactly the 15 known false HOLDs listed in `VERIFIER-REPORT-10.md` (same test names, checked with `comm` against the baseline failure list). No test that passed before fails now. The 26 new tests are `invariants10.test.ts`, all passing.

| Suite | Attacks false CLEAR | Realistic false HOLD | Bar |
|---|---|---|---|
| RT10 | 0/101 (was 51) | 0/45 (was 12): report 0/12, condition 0/12, plain 0/21 | <=4/45 |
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

Every pass bar in the brief is met.

## What changed

Rounds 9 and 10 showed the same pattern: the report-prefix and condition-range code accepted a range unless it found a listed bad word, and each red team found words that were not on the list. This round replaces both with grammars that accept a range only when every token fills a slot. A token that fits no slot makes the clause HOLD, so an unlisted word can no longer pass by default.

### 1. Report prefix grammar (`pipeline.ts:766` `parseReportPrefix`)

The text before `that` reduces to its embedded fact only when the whole prefix is:

```text
DET REPORTER [AUX] [ADV] VERB
```

- DET is `the`, `this` or `our`. A determiner is required, so bare plurals (`Attendees note`, `Friends confirm`, `Everyone note`) read as vocatives and HOLD.
- REPORTER is one closed reporter noun, singular or plural (`tables.ts:211` `REPORTER_NOUNS`: organiser, team, venue, speaker, host, club, committee, sponsor, newsletter, note, website, page, announcement, schedule, email), or the rest of a determiner-led approved alias.
- AUX is `has`/`have`/`had`, which needs a past participle, or emphatic `did`, which needs the base form.
- ADV is at most one closed adverb (`tables.ts:219`: formally, officially, publicly, already, also, again, recently).
- VERB is exactly one assertive verb form. The list is wider now (`tables.ts:184`): confirm, announce, state, note, mention, show, write, verify, clarify, declare, document, reiterate, each with base, 3sg, past and participle forms. It must agree with the reporter's number (`The organisers confirms` and `The organiser confirm` HOLD).
- The prefix may contain only letters, apostrophes, hyphens and single spaces. A comma or colon (`FYI,`, `Reminder:`) fails the parse.

The same function types approved sources, so the source side is covered by the same code. `classifyReportPrefix` (`pipeline.ts:803`) returns `declarative` only through this parse. A leading auxiliary gives `interrogative`, and anything else gives `unparsed`, which HOLDs with reason `unparsed range` (`pipeline.ts:1145`).

A parsed prefix is attribution, not scope. Its characters are blanked, with offsets kept, before authority cues are read (`pipeline.ts:1281`), so `The organisers confirmed that ...` no longer adds a CONFIRMED tag. This fixed RT10-R01 and R05. A report clause must also contain exactly one `that` (`pipeline.ts:1104`). Otherwise a second `that` in the core would be skipped as a function word.

### 2. Condition range grammar (`pipeline.ts:838` `parseConditionRange`)

A `when`/`who`/`which` range reduces only when all of it parses as one declarative clause:

```text
when NP VP | who VP | which VP
NP = [DET] OPEN | DET OPEN OPEN | [DET] Name [Name] [Name]
VP = is|are|was|were [DET] X [X]     (copular complement, X = OPEN or Name)
   | can|will OPEN [PARTICLE]
   | OPEN-s|OPEN-ed [NP | PARTICLE]
   | OPEN [PARTICLE]
```

- OPEN is a lowercase word made of letters and hyphens. It cannot be a closed-class word (`tables.ts:225` `CLOSED_CLASS`: wh-words, subordinators, prepositions, determiners, pronouns, auxiliaries, modals, negation, uncertainty and focus words, hypothetical verbs) and cannot end in `-ly`.
- Name is a capitalised word, followed by more Names or by a single capital or number (`Hall A`, `Room 2`).
- PARTICLE is closed (`early`, `late`, `online`, `up`, `out`).
- A two-word compound noun needs a determiner, so `when suppose registration is open` never reads as a noun phrase.
- Punctuation inside the range fails the parse.

This one grammar closes RT10 root causes 2 and 3 together. A second wh-word, `whether`, `if`, `in case`, `as long as`, `assuming`, `supposing`, an uncertainty adverb, a preposition after the subordinator, or an auxiliary before the subject cannot fill any slot, so the range is `unparsed` and HOLDs. Inside an ordinary predicate, an auxiliary followed by a determiner or Name is the copula and its complement (`when the hall is Hall B`, `which is the larger room`). The old positional inversion heuristic is removed, which fixed RT10-K07, K08 and K12. A fronted `who`/`which` range still classifies as interrogative.

### 3. Condition range boundary (`pipeline.ts:905` `conditionRange`)

Before this round, the condition phrase ran from the subordinator to the end of the clause, and all of it was consumed. Now the range ends at the first non-context role span after the subordinator (`Participants who register | receive badges`), or else at the first comma or the clause end. If the role-bounded range does not parse, the comma/end range is tried. RT1 RT-C18 needs this fallback, because Nova marked the condition's own words as roles there. Only the returned range is consumed and compared as context, and it has already passed the grammar. Text after the range must be covered like any other clause text.

### 4. Design test (`verifier/test/invariants10.test.ts`, 26 tests)

- **Source walk.** The test lists every `consumedCues.push` and `covered.push` site in `typeClause` with the gate that admits it, and every `continue` in the `leftoverCheck` token loop. A new or changed site fails the test. It asserts that the report-prefix and condition pushes come after the `unparsed` gate, and that the consumed condition text is the same range that was classified. It also asserts that each classifier can return `declarative` only through its grammar, and that the old `REQUEST_WORDS`/`WH_WORDS` denylist helpers are gone.
- **Report allowlist property.** Four declarative controls CLEAR on both draft and source sides. Three made-up words (on no list) are each inserted at every word position of the prefix, or replace any word there. Every mutation HOLDs on both sides (>=60 mutations).
- **Condition allowlist property.** Three declarative controls CLEAR. A condition has open slots, so `when quux is open` is grammatical. The property therefore inserts never-slot words at every position: an unknown `-ly` adverb plus closed words of each class the red team used. Every mutation HOLDs (>=150 mutations).
- **Shape probes the red team did not use.** These cover agreement, wrong participle, `did` + past, two adverbs, a bare plural reporter, two verbs, a comma in the prefix, a hypothetical verb as a noun, a bare compound, negation and apostrophes in the range, and `might`. There are also CLEAR controls for an alias reporter, a determiner compound, and a finite verb with an object.

## Trade-offs and known limits

- **Stricter grammars.** Report or condition shapes outside the grammars now HOLD. Examples: a reporter noun not on the list (`The college confirmed`), `The team confirm` (British collective plural), two adverbs, `had confirmed` (PAST tense vs a present source), a negated condition (`when registration is not open`), contractions inside a condition, and modals other than `can`/`will` in a condition. None of these appears as a correct post in any suite. Widening any of them means adding a closed entry, never removing a check.
- **Open slots are open.** Any lowercase non-closed word can fill a noun, verb or adjective slot of a condition. Nonsense text like `who is register early` therefore parses. Self-backed nonsense can only CLEAR against an approved source with the identical condition text, because the condition is a compared context.
- **`CLOSED_CLASS` and the `-ly` rule.** They only narrow what may fill an open slot, and the grammar's structure catches most out-of-place words by itself. A non-`-ly` uncertainty word that is on no list (e.g. a new coinage) could still fill a noun slot. Example: `when frob registration is open` fails the parse (a compound needs a determiner), but `when the frob registration is open` parses. The second form is still a declarative shape and needs identical approved text.
- The plural/singular question from earlier rounds (RT3 C09/C16/C22/C31 vs RT4 A22-A24) is still open. Those four RT3 posts still HOLD and are counted in RT3's 4/48.

## Not tested

Live Nova extraction (all cases use stubbed exact spans), production adapter offsets, AWS, AgentCore Gateway, network paths, and any deployed publish gate. No independent red team has yet run against this grammar. The pattern in rounds 2-10 says a fresh hostile pass aimed at the new grammars is needed before the gateway step.
