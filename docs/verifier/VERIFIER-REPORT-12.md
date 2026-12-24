# VERIFIER-REPORT-12 - fix round 11 against REDTEAM-11

Date: 2026-12-10 IST. Branch `feat/verifier-core`, base `bfa9a99`. Not pushed, no PR.

| Commit | What |
|---|---|
| `cbd2308` | `REDTEAM-11.md` and `verifier/test/redteam11.test.ts` committed unchanged (Sol's untracked files) |
| `2d6a3b9` | `verifier/src/pipeline.ts`, `verifier/src/tables.ts`, `verifier/src/parse.ts`: every condition slot closed, quantity guard, communication verbs typed as attribution |
| `3ad02ea` | `verifier/test/invariants10.test.ts`: round-10 design test extended with the REDTEAM-11 "no slot accepts an arbitrary token" block |

No `redteam*.test.ts`, `fixtures.ts` or `sample.ts` file was edited. `PROBE.md` (untracked, not mine) was left alone.

## Result

Run from `verifier/` on Node 22.23.2, no npm, no network: `node --test test/*.test.ts`

```text
before (cbd2308 = bfa9a99 + RT11 files): tests 1690, pass 1639, fail 51
after  (3ad02ea):                        tests 1736, pass 1718, fail 18
```

Failure-list comparison by test name (`comm` against the baseline list): 35 baseline failures now pass (all 35 RT11 false CLEARs); 2 tests fail that passed before (RT11-R11, RT11-R13, both by design, see section 1); the other 16 failures are the 15 known false HOLDs from `VERIFIER-REPORT-11.md` plus RT11-R10, all unchanged. The 46 new tests are the inv11 block in `invariants10.test.ts`; all pass.

| Suite | Attacks false CLEAR | Realistic false HOLD | Bar |
|---|---|---|---|
| RT11 | 0/68 (was 35) | 3/45 (was 1): report 3/15, condition 0/15, plain 0/15 | <=4/45 |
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

Every pass bar in the brief is met: 0 false CLEAR on every suite, RT11 68/68 HOLD, RT11 false HOLD 3/45.

RT11 false HOLDs:

| ID | Draft | Reason | Why |
|---|---|---|---|
| RT11-R10 | `The website has already verified that Hall B has 120 seats.` | `slot subject` | unchanged from RT11: the stub binds `has` from the prefix (`has already verified`), so the verb span precedes the subject |
| RT11-R11 | `The schedule also notes that registration is open.` | `slot context` | `notes` is now attribution; the source is the bare fact |
| RT11-R13 | `The team recently wrote that Hall A holds 80 people.` | `slot context` | `wrote` is now attribution; the source is the bare fact |

R11 and R13 are the price of closing RT11-C01-C14 and F01-F02. Their drafts use the same verbs as the attacks with a bare-fact source, so no rule can CLEAR them and still HOLD the attacks.

## What changed

REDTEAM-11's three causes all came from round-10 grammar slots that accepted any word that was not on a denylist. Every slot now reads from a closed table.

### 1. Report verbs (cause 1, 16 false CLEARs)

`tables.ts:192` `REPORT_VERB_LEMMAS` no longer has `mention`, `note` or `write`. A prefix reduces to its embedded fact only with a verb that commits the reporter to the complement being true:

- factive: confirm, verify, document, show, clarify
- official commitment, kept as a documented policy (an approved reporter's announcement, statement, declaration or reiteration counts as its own assertion): announce, state, declare, reiterate

Every other verb (say, tell, post, share, add, suggest, hint, imply ...) is not in the grammar, so the prefix is unparsed and HOLDs on both sides (inv11 tests `unlisted report verb HOLDs`).

`mention`, `note` and `write` would have broken the RT1 bar if they simply HOLD: RT-C23 (`The organiser wrote that Hall B has 80 seats.`, backed by the same sentence as the approved source) would become RT1's 4th false HOLD against a bar of 3/32. So these three are typed the way REDTEAM-11 proposes as its alternative fix, as an attribution claim (`tables.ts:209` `COMMUNICATION_VERB_LEMMAS`, `pipeline.ts:807` `reportAttribution`, `pipeline.ts:1315`). The prefix still has to parse through `parseReportPrefix` (`pipeline.ts:767`). The clause then carries the compared context `attributed: <prefix>`, for example `attributed: the email wrote`. The embedded fact is never asserted on its own:

- draft `The email wrote that entry is free.` vs source `Entry is free.`: context differs -> HOLD (C01-C14)
- draft `Entry is free.` vs source `The email mentioned that entry is free.`: context differs -> HOLD (F01, F02)
- draft and source both `The organiser wrote that Hall B has 80 seats.`: same attribution -> CLEAR (RT-C23)
- a different reporter or verb form gives a different attribution string -> HOLD

A newer approved source that carries an attribution counts as context-bearing in the existing containment rule (`verify.ts:245`), so it can only make a matched bare fact HOLD, never CLEAR.

### 2. Quantities in conditions (cause 2, 9 false CLEARs)

`pipeline.ts:844` `conditionQuantity`: a condition range is unparsed (HOLD) when any token is a digit run (except a name ID right after a closed name head, `Room 2`), a number word or relative quantity word (`parse.ts:169` `isNumberWord`), an ordinal (`tables.ts:290`), a unit word (`UNITS`, except a word that is also a condition noun such as `volunteers`), or a currency marker. The condition noun table also has no quantity nouns (capacity, attendance, quota, stock, cost), so `when capacity is full` HOLDs too.

The one digit exception: `Room 2` is a name, compared exactly as part of the condition string, and `Room 2` never equals `Room 3`. A number word as an ID (`Room two`) HOLDs.

### 3. Closed condition verbs, nouns, complements and agreement (cause 3, 10 false CLEARs)

`pipeline.ts:858` `parseConditionRange` now reads only closed tables (`tables.ts:250-290`):

```text
when  NP VP   |   who|which VP   (subject = antecedent noun before the range)
NP = [DET] NOUN | DET MOD NOUN | HEAD ID
VP = COP (STATE | NP)                 copula agrees: is/was sg, are/were pl
   | (can|will) VERB-base [PARTICLE]
   | VERB-form [PARTICLE | NP]        3sg with sg subject, base with pl, past any
```

- VERB: register, open, close, start, begin, end, finish, arrive, attend, join, clear, sell (only `sell out`). There are no epistemic, evidential or hedging verbs, so seem, appear, look, feel, risk and suggest cannot fill the slot.
- NOUN: 31 condition nouns, each with a grammatical number. MOD: 11 closed modifiers, and a modifier needs a determiner. HEAD: Hall, Room, Track, Stage, Gate, Door, Lab, Block, followed by one capital letter or a digit run. STATE: open, closed, ready, full, free, live, available, confirmed, shown, over, complete.
- Agreement is enforced: `Participants who seems ready`, `who registers`, `when doors opens`, `when registration open` and `when doors is open` all HOLD.

The old `openWord`/`nameWord` helpers and the `CLOSED_CLASS` denylist are deleted.

## Design test (`invariants10.test.ts:189` onward, 46 new tests)

- Ten condition controls (copular state, name complement, `Room 2`, modifier NP, base verb + particle, 3sg verb + object, participle state, who + verb, who + modal, which + NP) CLEAR self-backed.
- **Closed-slot property:** each of 19 arbitrary tokens (made-up words `quux`, `zorbs`, `zorbed`, `Blarg`, `Qx`; epistemic verbs `seems`, `appears`, `looks`, `feels`, `risks`, `suggests`, `seem`; quantities `eighty`, `80`, `seats`, `percent`, `dollars`, `first`, `fifty`) is inserted before, and substituted for, every token of every control's range. Every mutant must HOLD, and the test asserts at least 1000 mutants. The one skipped substitution is a digit run replacing a name ID (`Room 2` -> `Room 80`), which is a different name in the ID slot's own class.
- 12 agreement and edge probes (`sell` without `out`, `capacity`, `Room two`, plural/singular copula and verb).
- A static check: `parseConditionRange` must use every closed table and `conditionQuantity`, and no open-word regex or `openWord`/`nameWord`/`CLOSED_CLASS` may exist in `pipeline.ts`.
- Report verbs: the reducing lemma set is pinned to exactly the 9 entailing verbs. Each entailing verb CLEARs on both sides. Each communication verb HOLDs against a bare fact on both sides, HOLDs against another reporter, and CLEARs against the same attribution. Nine unlisted verbs HOLD on both sides.

Checked against the old code: with this test file copied onto `cbd2308` (old `src/`), 13 of the new tests fail: the closed-slot property, 7 agreement/edge probes, the static check, the pinned verb set, and all 3 communication-verb tests. So the test catches a slot that accepts an arbitrary token.

## Not tested

- Live Nova extraction and production adapter offsets. Every case uses exact stub spans in the deterministic local core. RT11-R10 shows that the stub can bind a relation verb inside the report prefix, and real offsets may behave differently.
- AWS, AgentCore Gateway, network paths, any deployed publish gate.
- The closed condition tables were sized to the red-team and SAMPLE corpora. A real post with an unlisted condition noun or verb (`when the bus arrives`, `when lunch is served`) will HOLD, which is fail-closed but adds false HOLDs on live data. Grow the tables only with a semantic class and tests.
- The "announce/state/declare/reiterate reduce" policy is a product choice, not a logical entailment. It is documented here and pinned by a test; dropping those four would add 5 RT11 and 4 RT10 false HOLDs.
