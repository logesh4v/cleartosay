# REDTEAM-3 - independent hostile verifier test

Date: 2026-12-10 IST. Branch inspected: `feat/verifier-core` at `d8c1850`. Reviewer wrote none of the verifier code. Only `verifier/test/redteam3.test.ts` and this report were created. No source or existing test was edited; nothing was committed or pushed.

## Verdict

**NOT CLEAN: 8 false CLEAR blockers in 72 fresh attacks.** Any false CLEAR blocks shipment. The realistic corpus had **17 false HOLDs out of 48 correct posts (35.4%)**. All 5 deliberately out-of-grammar posts HOLDed (100.0%); within the 43 in-grammar posts, 12 HOLDed (27.9%).

Six false CLEARs show that an extractor can still invent a role surface and get CLEAR when the real draft word is in `EVENT_VOCAB`. One false CLEAR drops a URL fragment, and one treats digits separated by whitespace as one number. The advertised rule that a corrupted Nova proposal can only cause HOLD is therefore still false.

## Commands and results

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay`, with Node `v22.23.2`, no install and no network:

```text
node --test verifier/test/redteam3.test.ts
# exit 1; tests 122; pass 97; fail 25; duration 144.50 ms
# attacks=72 falseCLEAR=8
# realistic=48 falseHOLD=17 rate=35.4%
# outOfGrammar=5 held=5 rate=100.0%
# longInputChars=360026 elapsedMs=19.40 verdict=HOLD

node --test verifier/test/*.test.ts
# exit 1; tests 551; pass 522; fail 29; duration 259.61 ms

node --test verifier/test/adversarial.test.ts verifier/test/clear.test.ts verifier/test/kinds.test.ts verifier/test/named.test.ts verifier/test/redteam.test.ts verifier/test/redteam2.test.ts verifier/test/smoke.test.ts
# exit 1; tests 429; pass 425; fail 4
# the four pre-existing failures are the REDTEAM-2 out-of-grammar correct posts recorded in VERIFIER-REPORT-3.md
```

The 25 new failures are exactly 8 false CLEAR assertions plus 17 false HOLD assertions. The final full-suite run has those 25 plus the 4 known REDTEAM-2 correct-post failures.

## False CLEAR blockers

Each row is a separate blocker. Inputs are exact.

| ID | Draft input | Approved source input |
|---|---|---|
| RT3-A11 | `The keynote lasts 2 sessions.` | `The keynote lasts 2 hours.` |
| RT3-A23 | `The workshop includes snacks.` | `The workshop includes a certificate.` |
| RT3-A33 | `Attendees receive snacks.` | `Attendees receive a badge.` |
| RT3-A43 | `Children need a ticket.` | `Children need a guardian.` |
| RT3-A46 | `The link is https://example.org/watch#room-a.` | `The link is https://example.org/watch#room-b.` |
| RT3-A50 | `The link is in the newsletter.` | `The link is on the event page.` |
| RT3-A59 | `Feedback goes to guests.` | `Feedback goes to moderators.` |
| RT3-A61 | `Community Center has 1 000 seats.` | `Community Center has 1000 seats.` |

## Why the blockers happen

1. **Role surfaces are still not required to occur in the clause.** `verifier/src/pipeline.ts:208` and `:219` return success when an F6/F8 role surface is absent. The leftover pass then discards ordinary event words at `pipeline.ts:336`. The hostile fixture can propose `2 hours` over the actual `2 sessions`, `certificate` over `snacks`, `badge` over `snacks`, `guardian` over `ticket`, `event page` over `newsletter`, or `moderators` over `guests`. All six drafts CLEAR against the invented slots.
2. **URL normalization drops fragments.** `verifier/src/parse.ts:314` rebuilds protocol, host, path and query but omits `url.hash`. `#room-a` and `#room-b` therefore compare equal.
3. **Count parsing deletes internal whitespace.** `verifier/src/parse.ts:46` removes every whitespace character before validating digits, so `1 000` becomes `1000`. This is inconsistent with the strict whole-surface claim and with rejecting malformed grouping.

## False HOLD results

Overall false HOLD: **17/48 (35.4%)**. In-grammar false HOLD: **12/43 (27.9%)**. Out-of-grammar HOLD: **5/5 (100.0%)**.

| Cases | Count | Reasons |
|---|---:|---|
| Equivalent durations: 1.5 hours/90 minutes; 5400 seconds/90 minutes | 2 | `no approved fact` because unit and number are compared literally (`verify.ts:98-99`) |
| Ordinary wording: Q and A; each participant | 2 | `unknown word`; `unparsed words: each` |
| Singular/plural equivalents: migration guide(s), certificate(s), ID(s), organizer(s) | 4 | `slot object`, `unknown word`, `slot recipient` |
| Link wording: slides, recording, signup, handbook | 4 | `unparsed words` before the LINK destination can match |
| Out of grammar: availability, future sharing, language, provided captions, product support | 5 | 3 `unsupported status`, 1 `too_complex`, 1 `sentence shape not supported` |

The new kinds improve the old 42-post corpus to its stated 4/42 bar, but they do not generalize across equivalent duration units, basic inflection, determiners, or ordinary link nouns. The round-3 overall rate is above the stated 10% ceiling.

## Rulings on VERIFIER-REPORT-3 disputes and reason changes

1. **Four REDTEAM-2 correct posts reclassified as outside the closed grammar:** classification accepted, expectation unchanged. They are still correct realistic posts and still count as false HOLDs in the overall rate. The report does not erase them; its 4/42 result is exactly the allowed maximum.
2. **VERSION claims treated as out of grammar instead of implementing dotted tuples:** accepted for this scope. REDTEAM-2 expected those attacks to HOLD, so this does not weaken any expectation.
3. **Unknown status synonyms treated as `unsupported status`:** accepted. REDTEAM-2 expected unknown statuses to HOLD. A stable reason change does not turn a HOLD into a pass.
4. **Unknown verbs use `sentence shape not supported`, and unparsed entities use `unparsed words`:** accepted as reason labels only. REDTEAM-2 assertions are verdict-based; no attack expectation is weakened.
5. **The five new typed kinds replace six prior out-of-grammar HOLDs:** accepted only where slot equality is real. Cross-kind and near-miss-verb cases must still HOLD. Round 3 confirms those boundaries generally hold, but the six fabricated-span CLEARs bypass them.
6. **Lifecycle timestamp and US `canceled` fixes:** accepted. Fresh offset-ordering attacks HOLDed. A malformed `approvedAt` remains a risk because `instant()` maps it to epoch zero, but the fresh malformed-timestamp case did not produce CLEAR.

No VERIFIER-REPORT-3 dispute justifies weakening a REDTEAM-2 HOLD expectation. The new round refutes only the report's broader claim of 0 false CLEAR everywhere.

## Top three fixes

1. **P0 - enforce exact role-span integrity before typing.** Every subject, verb, object, recipient, value, date, link and status surface must be a present, non-overlapping substring of the clause. Require complete factual-token coverage. Do not let `EVENT_VOCAB` hide a token that occupies a claimed role. This closes six blockers and restores the Nova-boundary guarantee.
2. **P0 - make normalization lossless and grammar-specific.** Preserve URL fragments in LINK identity. Reject internal numeric whitespace unless it is an explicitly supported grouping format. Add mutation tests for every removed character and separator.
3. **P1 - canonicalize only proven semantic equivalents for the five kinds.** Convert second/minute/hour durations to one base unit; normalize safe singular/plural nouns and approved contact aliases; allow ordinary link-head nouns without discarding destination words. Keep unknown verbs, statuses, recommendation/requirement ambiguity, negation and modality fail closed.

## Files and limits

Created only `verifier/test/redteam3.test.ts` and `REDTEAM-3.md`. The test corpus contains 72 fresh HOLD attacks and 48 fresh realistic correct posts. No live Nova or AWS path was run. Risk: the checked-in stub still supplies clause boundaries and roles, so live extraction can add failures; round 3 already proves favorable stub proposals can produce false CLEARs when their spans are not validated.
