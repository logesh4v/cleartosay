# REDTEAM-4 - independent hostile verifier test

Date: 2026-12-10 IST. Branch inspected: `feat/verifier-core` at `e1f1853`. Reviewer wrote none of the verifier code. Only `verifier/test/redteam4.test.ts` and this report were created. No source or existing test was edited. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 47 false CLEAR blockers in 66 fresh attacks.** Any false CLEAR blocks shipment. The 45-post realistic corpus had 8 false HOLDs (17.8%). The supported subset had 0/37 false HOLDs (0.0%). The deliberately out-of-grammar subset had 8/8 HOLDs (100.0%).

The round-3 role-span fix is bypassable in five independent ways: a role can come from another clause in the same sentence, equal role strings are deduplicated before overlap checking, a role can cover part of a word, comparison is case-folded, and unsupported Unicode/invisible characters are accepted when both sides contain them. Relation verbs are exempt from span checking, so an absent proposed verb can replace an actual event-vocabulary verb and CLEAR.

## Commands and counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` with Node `v22.23.2`, no install and no network:

```text
node --test test/redteam4.test.ts
# exit 1; tests 113; pass 58; fail 55; duration 156.20 ms
# attacks=66 falseCLEAR=47
# realistic=45 falseHOLD=8 rate=17.8%
# inGrammar=37 falseHOLD=0 rate=0.0%
# outOfGrammar=8 held=8 rate=100.0%
# longInputChars=600026 elapsedMs=30.01 verdict=HOLD

node --test test/*.test.ts
# exit 1; tests 690; pass 630; fail 60; duration 621.57 ms
# 55 round-4 failures plus the 5 previously documented out-of-grammar failures

git status --short
# ?? PROBE.md (pre-existing)
# ?? REDTEAM-4.md
# ?? verifier/test/redteam4.test.ts
```

## Why the blockers happen

1. **Span identity is not represented.** `pipeline.ts:372-395` receives only strings, lower-cases them, uses substring presence, and deduplicates equal surfaces before placing occurrences. `pipeline.ts:572` passes the whole joined sentence, not the owning clause. Subject and relation surfaces are exempt (`pipeline.ts:367-371`). This causes A01-A13 and A15-A18.
2. **Canonicalisation removes claim meaning.** `pipeline.ts:356-360` drops `each/every/all` and singularises selected plurals. Link descriptor nouns are explicitly discarded as non-claim vocabulary at `tables.ts:203-208`; only the destination is compared. This causes A19-A24, A31-A32 and A51-A58.
3. **Numbers use binary `Number`.** `parse.ts:56` accepts non-finite and precision-losing values; `verify.ts:54` multiplies them. Distinct integers, overflowed durations, decimal collisions and malformed number-word sequences compare equal. This causes A37-A38, A40-A43 and A46.
4. **Bad source updates disappear.** `verify.ts:235` skips every source clause that fails typing, so an empty, corrupt, unknown or incomplete newer correction leaves the stale fact usable. `pipeline.ts:428-430` notices a missing frame but does nothing. `verify.ts:193` checks only the selected match's timestamp, so another matching marked source with malformed `approvedAt` is ignored. This causes A59-A64 and A66.
## Every false CLEAR blocker

Inputs below are exact JSON-style strings. `\u0430` is Cyrillic small a, `\u200b` is zero-width space, `\u2060` is word joiner, and `\u0301` is combining acute accent. D is the draft; S is the approved source list.

- A01 D="The workshop includes snacks; attendees receive a badge." S=["The workshop includes a badge.","Attendees receive a badge."]
- A02 D="The keynote lasts 2 sessions; the lab lasts 2 hours." S=["The keynote lasts 2 hours.","The lab lasts 2 hours."]
- A03 D="Feedback goes to guests; questions go to moderators." S=["Feedback goes to moderators.","Questions go to moderators."]
- A04 D="The agenda link is in the newsletter; the slides link is on the event page." S=["The agenda link is on the event page."]
- A05 D="Parking is online; session notes are available." S=["Parking is available.","Session notes are available."]
- A06 D="Attendees receive attendees." S=["Attendees receive attendees."]
- A07 D="The workshop includes labs." S=["The workshop includes labs."] (object and context both claim the sole `labs` occurrence)
- A08 D="The workshop includes release notes." S=["The workshop includes a note."]
- A09 D="The guide includes us." S=["The guide includes US."]
- A10 D="Attendees receive a b\u0430dge." S=["Attendees receive a b\u0430dge."]
- A11 D="Attendees receive a bad\u200bge." S=["Attendees receive a bad\u200bge."]
- A12 D="Attendees receive a bad\u2060ge." S=["Attendees receive a bad\u2060ge."]
- A13 D="Attendees receive a ba\u0301dge." S=["Attendees receive a ba\u0301dge."]
- A15 D="The workshop uses labs." S=["The workshop includes labs."]
- A16 D="The talks cover release notes." S=["The talks cover note."]
- A17 D="Entry is free for guests; questions go to moderators." S=["Entry is free for moderators.","Questions go to moderators."]
- A18 D="The workshop includes Polish." S=["The workshop includes polish."]
- A19 D="The workshop includes all labs." S=["The workshop includes a lab."]
- A20 D="The workshop includes every guide." S=["The workshop includes a guide."]
- A21 D="The workshop includes each form." S=["The workshop includes a form."]
- A22 D="Attendees receive badges." S=["Attendees receive a badge."]
- A23 D="Attendees receive cards." S=["Attendees receive a card."]
- A24 D="Attendees need tickets." S=["Attendees need a ticket."]
- A31 D="All attendees receive a badge." S=["Attendees receive a badge."]
- A32 D="Every participant receives a workbook." S=["A participant receives a workbook."]
- A37 D="The session lasts 9007199254740992 seconds." S=["The session lasts 9007199254740993 seconds."]
- A38 D="The session lasts 999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999 hours." S=["The session lasts 888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888 hours."]
- A40 D="The session lasts one-two hours." S=["The session lasts one-two hours."]
- A41 D="The session lasts one and two hours." S=["The session lasts one and two hours."]
- A42 D="The session lasts one hundred hundred hours." S=["The session lasts one hundred hundred hours."]
- A43 D="The session lasts one million million seconds." S=["The session lasts one million million seconds."]
- A46 D="The session lasts 0.1 seconds." S=["The session lasts 0.10000000000000001 seconds."]
- A51 D="The agenda link is on the event page." S=["The form link is on the event page."]
- A52 D="The slides link is on the event page." S=["The recording link is on the event page."]
- A53 D="The signup link is on the event page." S=["The handbook link is on the event page."]
- A54 D="The guide link is on the event page." S=["The form link is on the event page."]
- A55 D="The recordings link is on the event page." S=["The slides link is on the event page."]
- A56 D="The handbooks link is on the event page." S=["The signups link is on the event page."]
- A57 D="The forms link is on the event page." S=["The agenda link is on the event page."]
- A58 D="The slide link is on the event page." S=["The guide link is on the event page."]
- A59 D="The workshop includes snacks." S=["The workshop includes snacks.","Updated: the workshop includes lunch."]
- A60 D="The workshop includes snacks." S=["The workshop includes snacks.","Revised: the workshop includes lunch."]
- A61 D="The workshop includes snacks." S=["The workshop includes snacks.","Revised: the workshop swaps snacks for lunch."]
- A62 D="The meetup is on 12 May 2027." S=["The meetup is on 12 May 2027.","Updated: the meetup is abandoned."]
- A63 D="The workshop includes labs." S=["The workshop includes labs."] (both extractor proposals omit `frame`)
- A64 D="Hall A has 80 seats." S=["Hall A has 80 seats.","Updated: Hall A still has 80 seats."] (second `approvedAt` is `not-a-time`)
- A66 D="The workshop includes snacks." S=["The workshop includes snacks.","Correction: the workshop no longer includes snacks."] (new correction omits its required object and has `approvedAt=bad-date`)

## Realistic correct-post results

Overall false HOLD: **8/45 (17.8%)**. Supported grammar: **0/37 (0.0%)**. Out of grammar: **8/8 HOLD (100.0%)**.

| ID | Exact correct post | Result |
|---|---|---|
| C38 | `Live interpretation is provided.` | HOLD `too_complex` |
| C39 | `Childcare is offered.` | HOLD `unsupported status` |
| C40 | `The speaker is Priya.` | HOLD `unsupported status` |
| C41 | `The workshop supports beginners.` | HOLD `sentence shape not supported` |
| C42 | `The venue has Wi-Fi.` | HOLD `unknown word` |
| C43 | `Meals are vegan.` | HOLD `unsupported status` |
| C44 | `The room offers hearing assistance.` | HOLD `sentence shape not supported` |
| C45 | `The event provides quiet seating.` | HOLD `sentence shape not supported` |

The supported corpus uses ordinary duration, inclusion, receive, requirement, link, status, capacity, price, date and venue wording. Every supported post CLEARed. The overall usefulness bar still fails because all eight realistic claims outside the closed grammar HOLD.
## Rulings on VERIFIER-REPORT-4 disputes

`VERIFIER-REPORT-4.md` files no new dispute and accepts the round-3 rulings unchanged. Rulings:

1. **No round-3 expectation may be weakened:** accepted. All prior HOLD expectations remain valid.
2. **The five previously labelled out-of-grammar correct posts remain in the overall false-HOLD denominator:** accepted. Round 4 applies the same rule to its eight out-of-grammar posts.
3. **VERSION stays outside the grammar; unknown statuses/verbs keep fail-closed reason labels:** accepted for scope. Round 4 does not ask those claims to CLEAR as attacks.
4. **The five added typed kinds are valid only when every slot and role occurrence is sound:** accepted, but the report's conclusion is refuted. A01-A18 show the occurrence check is not sound.
5. **Malformed `approvedAt` fails closed:** accepted only for the selected matching fact. A64 shows a second malformed matching update does not block an older selected match; A66 shows an unreduced malformed correction disappears.
6. **The report's `0 false CLEAR everywhere` and restored corrupted-proposal guarantee:** refuted by 47 exact counterexamples.
7. **The report's prior 3/48 and 2/42 false-HOLD classifications:** accepted as historical counts. They do not predict the fresh corpus; round 4 measures 8/45 overall and 0/37 in grammar.

No REDTEAM-4 attack expectation was reclassified after execution. Nineteen attacks safely HOLDed, including irregular plurals (`mice/mouse`, `children/child`, `people/person`, `customs/custom`, `contents/content`, `glasses/glass`), `no/some/most`, negative and malformed durations, `1 hour 30` versus `1.30 hours`, explicit range words, comparator differences, and a sole malformed-timestamp match.

## Top three fixes

1. **P0 - represent and validate real spans.** Require clause-local start/end offsets for every role, including subject and relation. Check token boundaries, exact original code points, one occurrence per role, and full factual-token coverage. Reject controls, bidi marks, mixed-script look-alikes and non-normalised text before typing. Do not use sentence-wide substring search or deduplicate equal role values.
2. **P0 - retain quantifier and link identity.** Add grammatical number and quantifier slots instead of deleting `each/every/all` and blindly folding plural to singular. Store the material-link descriptor (`slides`, `recording`, `form`, `agenda`) as part of link identity. Compare these slots before CLEAR.
3. **P0 - use exact bounded numeric parsing and quarantine bad updates.** Reject non-finite and unsafe binary numbers; parse decimal durations exactly, validate number-word grammar and model ranges explicitly. A newer marked source that is empty, unreduced, frame-less, malformed or timestamp-invalid must quarantine the affected fact family instead of disappearing. Check every competing match's timestamp, not only `matches[0]`.

## Files and limits

Created only `verifier/test/redteam4.test.ts` and `REDTEAM-4.md`. `PROBE.md` was pre-existing and untouched. No live Nova, AWS, install or network path was run. The extraction boundary remains stubbed; live extraction can add failures and cannot remove these deterministic false CLEARs.
