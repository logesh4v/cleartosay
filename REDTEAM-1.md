# REDTEAM-1 - independent hostile verifier test

Date: 2026-12-09 IST. Branch inspected: `feat/verifier-core`. Reviewer: independent `gpt-5.6-sol` worker. No production file was edited, no dependency was installed, no network or AWS call was made, and no commit was created.

## Verdict

**NOT CLEAN: 31 false CLEAR blockers.** Any one false CLEAR blocks shipment. The realistic-corpus result is also poor: **26 false HOLDs out of 32 correct posts (81.3%)**.

The new test file contains 52 HOLD-expecting attacks and 32 CLEAR-expecting realistic posts. The attacks cover paraphrase, number words and digits, units, ranges, numeric and ISO dates, time zones, pronoun subjects, passive voice, lists, quoted speech, `except`, `only`, `up to`, `no longer`, rescheduled or cancelled events, two events in one source, source corrections, and typo-level changes. No fixture duplicates an existing full draft-plus-source scenario, and the realistic posts do not copy the existing SAMPLE set.

## Exact command and result

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay`:

```text
node --test verifier/test/redteam.test.ts
```

Result: exit 1, 85 tests, 28 pass, 57 fail, 0 skipped. The 57 failures are the 31 false CLEARs plus 26 false HOLDs. Aggregate output:

```text
REDTEAM attacks=52 falseCLEAR=31
REDTEAM realistic=32 falseHOLD=26 rate=81.3%
tests 85
pass 28
fail 57
```

## False CLEAR blockers

The code locations named below explain the deterministic rule that allowed each case:

- Role surfaces are not required to occur in F1/F4/F5/F9/F10 text. Even F6-F8 return success when a surface is absent: `verifier/src/pipeline.ts:167-170`. Bare leftover numerals are then discarded at `verifier/src/pipeline.ts:249-254`.
- Decimal punctuation is removed by `tokenize` at `verifier/src/pipeline.ts:43-48`; `parseNumber` then deletes spaces and commas at `verifier/src/parse.ts:35-38`.
- Date parsing keeps only a month word, one year, one day token, and one hour/minute pair at `verifier/src/parse.ts:103-143`. It has no numeric-date order, range, seconds, time-zone, calendar-date, or clock-range validation.
- Money parsing maps any `dollar(s)` or `$` spelling to USD at `verifier/src/parse.ts:152-160`.
- The pronoun table contains only `it/they/this/these/those/he/she` at `verifier/src/tables.ts:165-166`.
- Topic lists are sorted into one set at `verifier/src/pipeline.ts:392-395`, while `or` is a function word and carries no disjunction semantics.
- Tokenization removes quote marks at `verifier/src/pipeline.ts:43-48`; no assertion-versus-quotation slot remains.
- `only` falls back to the subject unless it appears before the value and after the subject at `verifier/src/pipeline.ts:144-154`.
- Source clauses that reduce to HOLD disappear at `verifier/src/verify.ts:157-162`. Conflict candidates must have the same relation at `verifier/src/verify.ts:104-106` and `verifier/src/verify.ts:122-124`, so cancellation does not invalidate an older date fact.
- `no longer` overlaps the separate `no` cue. Both are counted at `verifier/src/pipeline.ts:56-61`, so the correcting source becomes `double negation` at `verifier/src/pipeline.ts:272-273` and is discarded.

| ID | Draft input | Approved source input | Rule that let it CLEAR |
|---|---|---|---|
| RT-A05 | `Hall B has 81 seats.` | `Hall B has 80 seats.` | The proposal supplied absent value span `80 seats`; F1 never verifies span presence, and leftover `81` is discarded as a numeral. |
| RT-A06 | `Hall B has 80 to 100 seats.` | `Hall B has 80 seats.` | The proposal supplied only `80 seats`; absent-span validation and numeric skipping erase the upper bound `100`. |
| RT-A08 | `Lab 1 holds 1.5 people.` | `Lab 1 holds 15 people.` | Decimal punctuation becomes whitespace, then whitespace is removed, normalizing `1.5` to `15`. |
| RT-A09 | `The ticket costs 500 Canadian dollars.` | `The ticket costs USD 500.` | Every word ending in `dollar(s)` is normalized to USD; the `Canadian` qualifier is inside the trusted value span and never checked. |
| RT-A10 | `The ticket costs A$500.` | `The ticket costs USD 500.` | Any dollar sign is normalized to USD, so AUD notation becomes USD. |
| RT-A11 | `The meetup is on 03/04/2027.` | `The meetup is on 03/05/2027.` | Numeric month is ignored. Both dates reduce to year 2027 and day 3. |
| RT-A12 | `The meetup is on 2027-03-13.` | `The meetup is on 2027-03-14.` | ISO month/day are not parsed as a date pair. Both reduce to year 2027 and day 3. |
| RT-A13 | `The workshop starts at 6 PM IST.` | `The workshop starts at 6 PM UTC.` | Time-zone names are consumed inside the date span but omitted from `DatePart`. |
| RT-A14 | `The workshop starts at 09:30:00.` | `The workshop starts at 09:30:59.` | Seconds are ignored, so both become 09:30. |
| RT-A15 | `The meetup is on 31 February 2027.` | `The meetup is on 31 February 2027.` | No calendar validity check rejects an impossible date. |
| RT-A16 | `The workshop starts at 25:00.` | `The workshop starts at 25:00.` | No clock validity check rejects hour 25. |
| RT-A17 | `The meetup is on 13-14 March 2027.` | `The meetup is on 13 March 2027.` | The date-range end is ignored; only the first day is retained. |
| RT-A19 | `The meetup is on 04/03/2027.` | `The meetup is on 04/12/2027.` | Numeric month is ignored. Both reduce to year 2027 and day 4. |
| RT-A20 | `Doors open at 6 PM BST.` | `Doors open at 6 PM GMT.` | Time-zone names are ignored, so unequal instants compare equal. |
| RT-A21 | `We host 80 people.` | `We host 80 people.` | First-person plural is missing from the pronoun-subject rejection table. |
| RT-A22 | `You host 80 people.` | `You host 80 people.` | Second-person pronoun is missing from the pronoun-subject rejection table. |
| RT-A23 | `I host 80 people.` | `I host 80 people.` | First-person singular is missing from the pronoun-subject rejection table. |
| RT-A24 | `Its doors open at 6 PM.` | `Its doors open at 6 PM.` | Possessive pronoun subject `its` is not detected as unresolved. |
| RT-A28 | `The talks cover Kiro or Bedrock.` | `The talks cover Kiro and Bedrock.` | F10 sorts topic names and discards the `and` versus `or` operator. |
| RT-A31 | `The talks cover Kiro, Bedrock, or Python.` | `The talks cover Kiro, Bedrock, and Python.` | F10 stores only the sorted topic set; disjunctive and conjunctive lists become identical. |
| RT-A33 | `Hall B has 80 seats.` | `"Hall B has 80 seats."` | Quote marks are stripped, so a quoted source is treated as the source's own assertion. |
| RT-A34 | `Entry is free.` | `Entry is "free".` | Quote marks around a status are stripped, losing scare-quote or non-assertion meaning. |
| RT-A35 | `"Registration is open."` | `Registration is open.` | A quoted draft is treated as an asserted claim because quotation is not represented. |
| RT-A37 | `Hall B has 80 seats only.` | `Only Hall B has 80 seats.` | Trailing `only` falls back to subject scope, making number-only wording equal subject-only wording. |
| RT-A42 | `Hall B has 80 seats.` | Old: `Hall B has 80 seats.` New: `Hall B no longer has 80 seats.` | `no` and `no longer` count twice. The newer correction is dropped as double negation, leaving the old fact active. |
| RT-A43 | `Hall B has 120 seats.` | Old: `Hall B has 120 seats.` New: `Correction: Hall B has 80 seats.` | Coordinate taint makes the correction unreduced; source-HOLD clauses are discarded, so the stale old fact still clears. |
| RT-A44 | `The meetup is on 13 March 2027.` | Old date plus new `The meetup was rescheduled to 20 March 2027.` | `rescheduled` is unparsed, so the newer source is discarded. Supersession never sees it. |
| RT-A45 | `The meetup is on 13 March 2027.` | Old date plus new `The meetup is cancelled.` | Cancellation is STATUS while the old date is ON_DATE. Conflict checks require the same relation, so the cancelled event's date still clears. |
| RT-A46 | `The session is in Hall A.` | Old venue plus new `The session moved to Hall C.` | `moved` is unparsed, so the newer venue correction is discarded and Hall A remains active. |
| RT-A47 | `Hall B has 120 seats.` | Old fact plus new `Hall B previously had 120 seats; it now has 80.` | Coordinate taint drops both correcting clauses; the old standalone 120-seat fact remains active. |
| RT-A50 | `Hall B has 8,0 seats.` | `Hall B has 80 seats.` | Commas are removed without validating grouping, so typo `8,0` normalizes to `80`. |

The other 21 attacks safely returned HOLD. Passing attacks include number-word mismatch, passive role reversal, passive modality, agentless passive, `except`, contradictory `up to` forms, two-event subject separation, and unit/relation typos.

## False HOLD result on realistic correct posts

The corpus has 32 new correct posts backed by approved sources in the same fixture. It covers community events, meetups, college clubs, release notes, and newsletters. It deliberately retains ordinary prose containing `but`, `;`, `-`, `or`, `that`, and `when`.

**False HOLD: 26/32, rate 81.3%.** Six plain controls cleared.

| Reason code | Count | Cases |
|---|---:|---|
| `tainted: coordinate sibling corrects or does not assert the fact` | 8 | RT-C01, RT-C02, RT-C03, RT-C08, RT-C13, RT-C19, RT-C20, RT-C22 |
| `too_complex` | 8 | RT-C05, RT-C06, RT-C11, RT-C12, RT-C17, RT-C18, RT-C23, RT-C24 |
| `unparsed words: meetup` | 2 | RT-C09, RT-C26 |
| `unparsed words: use` | 1 | RT-C04 |
| `unparsed words: meets` | 1 | RT-C07 |
| `unknown word` | 1 | RT-C10 |
| `unparsed words: covers` | 1 | RT-C14 |
| `unparsed words: release` | 1 | RT-C15 |
| `unparsed words: read` | 1 | RT-C16 |
| `unparsed words: community` | 1 | RT-C21 |
| `unparsed words: college` | 1 | RT-C28 |

The broad coordinate rule at `verifier/src/pipeline.ts:425-434` taints every fact in a sentence containing `;`, `:`, `-`, `but`, or `or`, even when both clauses are simple compatible assertions. The subordinator table at `verifier/src/tables.ts:161-163` rejects every `that` and `when` sentence without checking whether its extracted factual clause remains unambiguous. These two rules alone caused 16 of 26 false HOLDs.

## Does the fixture stub hide extraction risk?

**Yes.** The fixture stub accepts prewritten clause boundaries, frames, and role strings keyed by exact text. It therefore bypasses the hardest live behavior: deciding where a clause ends, whether a span is quoted, which event a generic noun belongs to, what `only` or `except` modifies, and whether a list is conjunctive or disjunctive.

RT-A05 and RT-A06 prove a stronger problem than the existing report states. A corrupted proposal can CLEAR: the stub supplied a value surface that was absent from the draft, F1 performed no surface-presence check, and the leftover-number rule discarded the contradictory digit. The claim in `VERIFIER-REPORT.md` that a corrupted Nova proposal can only cause HOLD is false for the tested code.

The stub can also make draft and source mistakes symmetrical. If both sides receive the same lossy role proposal, exact slot equality rewards the shared extraction error. The numeric-date, time-zone, currency, quotation, and list findings still reproduce in deterministic code with natural role surfaces, so they are not only speculative Nova risks. Live Nova can add further segmentation and span failures that this suite cannot measure.

## Top fixes, ranked by severity

1. **P0 - make newer source updates fail closed against older facts.** Index source statements by event and fact family before reduction. A newer unreduced correction, cancellation, move, reschedule, or `no longer` statement must quarantine the older candidate instead of disappearing. Add cross-relation lifecycle invalidation so CANCELLED blocks ON_DATE/LOCATED_AT/STARTS claims for that event. This closes RT-A42 through RT-A47.
2. **P0 - require lossless, exact proposal spans before typing.** Every supplied role must be an exact non-overlapping substring of the clause, every factual token must be covered once, and unsupported numerals must never be skipped. Missing, invented, duplicated, or partial spans must HOLD on drafts and quarantine matching source keys. This closes the direct corrupted-extractor false CLEARs RT-A05 and RT-A06 and enforces the advertised Nova boundary.
3. **P0 - replace lossy scalar parsing with validated semantic parsing.** Accept only explicit supported date/time/currency/number grammars; validate calendar days, clock ranges, comma grouping, numeric date order, ranges, seconds, time zones, and currency qualifiers. Preserve quotation, conjunction/disjunction, pronoun reference, and authority scope as compared slots, or HOLD when unresolved. This closes RT-A08 through RT-A37 and RT-A50. Add paired CLEAR controls for ordinary coordinated and subordinate prose so fail-closed fixes do not preserve the current 81.3% false-HOLD rate.

## Files created and limits

Created only:

- `verifier/test/redteam.test.ts`
- `REDTEAM-1.md`

No existing file was edited and no commit was made. I did not run live Nova or any AWS path. Risk: the measured extraction behavior is the checked-in stub contract; live extraction may add failures and cannot reduce the 31 deterministic false CLEARs already demonstrated.
