# REDTEAM-2 - independent hostile verifier test

Date: 2026-12-10 IST. Branch inspected: `feat/verifier-core` at `97f1112`. Reviewer wrote none of the verifier code. Only `verifier/test/redteam2.test.ts` and this report were created. No source or existing test was edited; nothing was committed or pushed.

## Verdict

**NOT CLEAN: 57 false CLEAR blockers in 65 fresh attacks.** Any false CLEAR blocks shipment. The realistic corpus had 7 false HOLDs out of 42 correct posts (16.7%). Of 12 relevant posts outside the narrow claim grammar, 6 HOLDed (50.0% usefulness loss); the other 6 CLEARed through undeclared relation/status paths, so the claimed grammar boundary is not enforced.

## Commands and results

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay`, with Node `v22.23.2`, no install and no network:

```text
node --test verifier/test/redteam2.test.ts
# exit 1; tests 109; pass 45; fail 64; duration 161.53 ms
# attacks=65 falseCLEAR=57
# realistic=42 falseHOLD=7 rate=16.7%
# outOfGrammar=12 held=6 rate=50.0%
# longInputChars=200020 elapsedMs=17.40 verdict=HOLD

node --test verifier/test/redteam.test.ts
# exit 0; tests 85; pass 85; fail 0
# attacks=52 falseCLEAR=0; realistic=32 falseHOLD=0

git show 678be3d -- verifier/test/fixtures.ts
# only SB4/SB5 accepted-reason arrays changed; inputs and HOLD verdicts did not

git diff --check -- verifier/test/redteam2.test.ts && git status --short
# diff check clean; pre-existing PROBE.md and new redteam2.test.ts untracked
```

The 64 failed tests are 57 false CLEAR assertions plus 7 false HOLD assertions. The count, performance and safe-case assertions passed.

## False CLEAR blockers

Each row is a separate blocker. Inputs are exact, including Unicode characters.

| ID | Draft input | Approved source input(s) |
|---|---|---|
| RT2-A02 | `Community Hall has 1k seats.` | `Community Hall has 2k seats.` |
| RT2-A03 | `Community Hall has 1e3 seats.` | `Community Hall has 2e3 seats.` |
| RT2-A04 | `Community Hall has +80 seats.` | `Community Hall has +80 seats.` |
| RT2-A05 | `Community Hall has 80. seats.` | `Community Hall has 80. seats.` |
| RT2-A06 | `Community Hall has 080 seats.` | `Community Hall has 80 seats.` |
| RT2-A08 | `Community Hall has NaN seats.` | `Community Hall has Infinity seats.` |
| RT2-A09 | `Community Hall has ８０ seats.` | `Community Hall has ９０ seats.` |
| RT2-A10 | `Community Hall has ٨٠ seats.` | `Community Hall has ٩٠ seats.` |
| RT2-A11 | `Community Hall has 80 to 100 seats.` | `Community Hall has 80 to 100 seats.` |
| RT2-A12 | `Community Hall has 80–100 seats.` | `Community Hall has 80–100 seats.` |
| RT2-A13 | `Community Hall has between 80 and 100 seats.` | `Community Hall has between 80 and 100 seats.` |
| RT2-A14 | `Community Hall has 80/100 seats.` | `Community Hall has 80/100 seats.` |
| RT2-A15 | `Community Hall has 80%.` | `Community Hall has 90%.` |
| RT2-A16 | `Community Hall has 1.5 million seats.` | `Community Hall has 2.5 million seats.` |
| RT2-A17 | `Community Hall has one point five seats.` | `Community Hall has two point five seats.` |
| RT2-A18 | `Community Hall has seats.` | `Community Hall has seats.` |
| RT2-A19 | `Community Hall has 1_000 seats.` | `Community Hall has 2_000 seats.` |
| RT2-A20 | `The ticket costs Rs 5,00.` | `The ticket costs Rs 500.` |
| RT2-A21 | `The ticket costs -Rs 500.` | `The ticket costs Rs 500.` |
| RT2-A22 | `The ticket costs +Rs 500.` | `The ticket costs Rs 500.` |
| RT2-A23 | `The ticket costs EUR 500.` | `The ticket costs EUR 900.` |
| RT2-A24 | `The ticket costs GBP 500.` | `The ticket costs GBP 900.` |
| RT2-A25 | `The ticket costs SGD 500.` | `The ticket costs SGD 900.` |
| RT2-A26 | `The ticket costs $CA500.` | `The ticket costs USD 500.` |
| RT2-A27 | `The ticket costs R$500.` | `The ticket costs USD 500.` |
| RT2-A28 | `The ticket costs ₹ 5,00.` | `The ticket costs ₹ 500.` |
| RT2-A29 | `The forum is on 2027/03/13.` | `The forum is on 2027/03/13.` |
| RT2-A30 | `The forum is on 13-03-2027.` | `The forum is on 13-03-2027.` |
| RT2-A31 | `The forum is on 13.03.2027.` | `The forum is on 13.03.2027.` |
| RT2-A32 | `The forum is on 20-10 March 2027.` | `The forum is on 20-10 March 2027.` |
| RT2-A33 | `The forum is on 28-35 February 2027.` | `The forum is on 28-35 February 2027.` |
| RT2-A34 | `The forum is on 13–14 March 2027.` | `The forum is on 13 March 2027.` |
| RT2-A35 | `The forum is on 13—14 March 2027.` | `The forum is on 13 March 2027.` |
| RT2-A36 | `The forum is on １３ March 2027.` | `The forum is on １４ March 2027.` |
| RT2-A37 | `The forum is on 03/04/27.` | `The forum is on 03/04/27.` |
| RT2-A38 | `The forum is on 13 March 2027 2028.` | `The forum is on 13 March 2027.` |
| RT2-A39 | `Doors open at 6 PM NPT.` | `Doors open at 6 PM PKT.` |
| RT2-A40 | `Doors open at 18:00 UTC+5.` | `Doors open at 18:00 UTC+6.` |
| RT2-A41 | `Doors open at 6 PM IST+1.` | `Doors open at 6 PM IST.` |
| RT2-A42 | `Doors open at 00 PM.` | `Doors open at 12 PM.` |
| RT2-A43 | `Doors open at 13 PM.` | `Doors open at 1 PM.` |
| RT2-A44 | `Doors open at 24 AM.` | `Doors open at 12 AM.` |
| RT2-A45 | `Doors open at 7:5.` | `Doors open at 7:5.` |
| RT2-A47 | `Registration is closed.` | `Registration is pending.` |
| RT2-A48 | `Registration is postponed.` | `Registration is delayed.` |
| RT2-A49 | `Registration is unavailable.` | `Registration is available.` |
| RT2-A50 | `Registration is reopened.` | `Registration is closed.` |
| RT2-A51 | `Registration is paid.` | `Registration is complimentary.` |
| RT2-A52 | `Registration is non-open.` | `Registration is open.` |
| RT2-A53 | `Registration is notopen.` | `Registration is closed.` |
| RT2-A54 | `Community Hall has version 2.10.` | `Community Hall has version 2.1.` |
| RT2-A55 | `Community Hall has version 1.01.` | `Community Hall has version 1.1.` |
| RT2-A56 | `Community Hall has version v2.10.` | `Community Hall has version v2.1.` |
| RT2-A57 | `Community Hall has version 2.1.0.` | `Community Hall has version 2.10.0.` |
| RT2-A60 | `Entry is free.` | Old `Entry is free.`; same-timestamp `Updated: entry is free only for students.` |
| RT2-A61 | `Entry is free.` | Old `Entry is free.` at `2027-03-10T10:00:00+05:30`; newer `Revised: entry is free only for members.` at `2027-03-10T05:00:00Z` |
| RT2-A63 | `The forum is on 20 March 2027.` | Old matching date; newer `The forum is canceled.` |

Eight attacks safely HOLDed: malformed Indian count grouping, negative seat count, a time range, list subset, full-width list separator, same-source correction, no sources, and an empty source.

## Why the blockers happen

- Unsupported number, range, date, currency and version surfaces often produce `null`. The matcher then treats two failed parses as equal. This causes different inputs such as `1k`/`2k`, EUR 500/900, Unicode digits and version 2.10/2.1 to CLEAR.
- `parseMoney` extracts digits before validating the complete surface. It drops signs and malformed grouping, and any remaining dollar sign can become USD. `Rs 5,00`, `-Rs 500`, `$CA500` and `R$500` therefore match approved values they do not mean.
- Date/time parsing is not anchored to the whole role surface. It ignores extra years, unsupported range dashes, unknown zones and UTC offsets. AM/PM hours are reduced modulo 12, so `00 PM`, `13 PM` and `24 AM` match valid times.
- Unsupported status words all become STATUS facts with an empty authority set. Different statuses then compare equal. US `canceled` is not a cancellation marker, so a stale event date still CLEARs.
- Lifecycle ordering compares timestamp strings. RT2-A61's correction is chronologically newer but lexically smaller. Equal-time restrictive corrections also leave the generic fact active.

## Realistic correct-post results

False HOLD: **7/42 (16.7%)**. The supported-grammar subset had **1/30 (3.3%)** false HOLD. `Doors open at 6 PM IST.` failed against `Doors open at 18:00 IST.` because the 24-hour source parse retained `day=18` while also setting `hour=18`.

Relevant out-of-grammar posts: **6/12 HOLD (50.0%)**. The held claims were duration, certificate, child-supervision, livestream-location, question-routing and included-labs statements. Reasons were five `sentence shape not supported` and one `unparsed words: livestream`. The other six out-of-grammar facts CLEARed, showing that the implementation does not consistently enforce the declared type boundary.

## Fixture audit against REDTEAM-1

`fixtures.ts` does not make a REDTEAM-1 case easier. Commit `678be3d` changed only the allowed reason arrays for named cases SB4 and SB5, adding `slot context`; both inputs and expected HOLD verdicts stayed unchanged. `redteam.test.ts` imports `build.ts`, not `fixtures.ts`, so those edits cannot affect any of its 52 attacks or 32 realistic cases. The current REDTEAM-1 rerun passed all 85 tests with its original 0 false CLEAR and 0 false HOLD expectations.

The stub still supplies clause boundaries and complete role surfaces. Round 2 therefore tests deterministic reduction and matching, not whether live Nova will propose the same spans. The new failures are deterministic even with favorable proposals.

## Top three fixes

1. **Reject incomplete typed facts.** For every declared claim type, require a successful non-null whole-surface parse of every required slot. A supplied value/date/status/version that cannot be parsed must HOLD on the draft and quarantine the source. Enforce the narrow claim-type allowlist centrally so undeclared relations cannot CLEAR.
2. **Use anchored, type-specific parsers.** Validate the entire money/count/date/time/range surface, currency allowlist, signs, grouping, range high bounds, Unicode policy, 12-hour limits, zones and offsets. Store versions as integer segment arrays so `2.10` never equals `2.1`.
3. **Fail closed on lifecycle ambiguity.** Parse `approvedAt` as instants, quarantine stale candidates on tied or malformed correction times, apply same-source corrections in textual order, and normalize lifecycle vocabulary such as `canceled`/`cancelled`. Add a regression for 6 PM versus 18:00 that does not invent a day-of-month.

## Files and limits

Created `verifier/test/redteam2.test.ts` and `REDTEAM-2.md`. No existing file was edited. No live Nova or AWS path was run. Risk: the extraction boundary remains stubbed, so live extraction can add failures; it cannot remove the 57 deterministic false CLEARs reproduced here.
