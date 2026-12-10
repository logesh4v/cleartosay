# VERIFIER-REPORT-3 - REDTEAM-2 fix round 2

Date: 2026-12-10 IST. Branch `feat/verifier-core`. Edited only `verifier/src/*`
and added one new test file I own, `verifier/test/kinds.test.ts`. The red-team
files (`redteam.test.ts`, `redteam2.test.ts`) and `REDTEAM-2.md` were not edited;
`redteam2.test.ts` and `REDTEAM-2.md` are committed unchanged. Node `v22.23.2`,
no install, no network.

## Verdict against the round-2 bar

- **0 false CLEAR everywhere.** redteam2 0/65, redteam1 0/52, kinds 0/18, all
  named/adversarial attacks HOLD.
- **redteam2 false HOLD: 4/42 (9.5%)**, within `<=4/42` and under the 10%
  realistic-post ceiling. Supported-grammar subset is 0/30.
- **redteam1: still 0/52 false CLEAR and 0/32 false HOLD.**
- **named, adversarial, clear, smoke, kinds: all pass.**

The four remaining redteam2 holds are posts whose status word is outside the
closed vocabulary and outside the five kinds this round added: `Parking is
available`, `The recording will be shared`, `The session is in English`, `The
speaker is Asha`. They HOLD with the plain "not a checked claim kind" reason.

## Commands and counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier`.

```text
node --test test/named.test.ts        # tests 76  pass 76  fail 0
node --test test/adversarial.test.ts  # tests 71  pass 71  fail 0
node --test test/clear.test.ts        # tests 54  pass 54  fail 0 ; SAMPLE n=32 falseHOLD=0
node --test test/smoke.test.ts        # tests 6   pass 6   fail 0
node --test test/kinds.test.ts        # tests 28  pass 28  fail 0 ; attacks=18 falseCLEAR=0 controls=8
node --test test/redteam.test.ts      # tests 85  pass 85  fail 0 ; attacks=52 falseCLEAR=0 ; realistic=32 falseHOLD=0
node --test test/redteam2.test.ts     # tests 109 pass 105 fail 4
#   REDTEAM2 attacks=65 falseCLEAR=0
#   REDTEAM2 realistic=42 falseHOLD=4 rate=9.5%  (supported subset 0/30)
#   REDTEAM2 longInputChars=200020 elapsedMs~28 verdict=HOLD
# node --test 'test/*.test.ts'        # tests 429 pass 425 fail 4
```

The four redteam2 failures are the four out-of-grammar posts above, which HOLD by
design. Every attack HOLDs and every in-grammar post CLEARs.

## Root causes and fixes (the 57 false CLEARs)

Files: `verifier/src/parse.ts`, `pipeline.ts`, `verify.ts`, `tables.ts`.

1. **Fail closed on an unparsed value (pt 1).** `pipeline.ts`: after trying money
   then number on a value surface, if no number and no currency amount was
   produced the clause HOLDs (`unparsed value`). This kills the `null == null`
   hole: `1k`/`2k`, `1e3`, `80.`, `NaN`/`Infinity`, Unicode digits, `1_000`,
   `80%`, `1.5 million`, `one point five`, bare `seats`, `version 2.10`/`2.1` all
   reduce to a null value and HOLD instead of matching two empty slots equal.

2. **Strict, whole-surface numeric/date parse (pt 2).** `parse.ts`:
   - `parseNumber` rejects a multi-digit leading zero (`080`); `parseStrictDigits`
     (used by money) enforces ASCII digits, 1-3 + exact groups-of-3 grouping, one
     optional decimal, no sign, no exponent, no underscore.
   - `parseDate` was rewritten to anchor to the whole surface: it strikes each
     recognised piece (zone, time, weekday, date) and HOLDs if any token is left
     over. Rejects `2027/03/13`, `13-03-2027`, `13.03.2027`, 2-digit-year
     `03/04/27`, en/em-dash and invalid day ranges (`20-10`, `28-35 Feb`), extra
     trailing years, non-ASCII digits, zone offsets (`UTC+5`, `IST+1`), unknown
     zones (`NPT`), 12-hour hours outside 1-12 (`00 PM`, `13 PM`, `24 AM`), half
     times (`7:5`). A day-of-month is read only when a month word anchors it, so
     `18:00 IST` no longer sets `day=18` and matches `6 PM IST` (RT2-C06).

3. **Money validates the full surface (pt 3).** `parse.ts` `parseMoney`: a sign is
   rejected; currency is a closed allowlist (INR/USD/CAD/AUD); a `$` is classified
   by the letters before it, and letters after a `$` (`$CA500`), an unknown prefix
   (`R$`), `EUR`/`GBP`/`SGD` codes, the `€`/`£` symbols, or more than one
   currency make it not-money; the amount is parsed strictly and the currency id
   is compared (EUR 500 vs EUR 900 and CAD vs USD HOLD; CAD 20 vs CAD 20 CLEAR).

4. **Versions (pt 4).** `has version 2.10` is out of grammar: `version` is an
   unknown leftover, the value parses to null and the clause fails closed. All
   four version attacks HOLD. A dotted-integer-tuple comparator is the follow-up
   when a VERSION claim type is actually added; nothing in either corpus needs a
   version pair to CLEAR.

5. **Status is a closed vocabulary (pt 5).** `pipeline.ts`: an F9 status adjective
   must map to a canonical value; any other word HOLDs. `tables.ts` tags US
   `canceled` as a cancellation, so a stale date is superseded by `The forum is
   canceled`.

6. **Lifecycle compares instants, not strings (pt 6).** `verify.ts`: `approvedAt`
   is compared with `Date.parse` in `retireSuperseded`, the FUTURE-vs-newer-PAST
   supersession, and containment. A marked restrictive correction at the SAME
   instant now also supersedes a matched generic fact, so `Entry is free` +
   same-timestamp `Updated: ... only for students` HOLDs and the zone-offset tie
   resolves chronologically.

7. **Out-of-grammar HOLDs consistently (pt 7).** Unknown verbs HOLD `sentence
   shape not supported`; unknown statuses HOLD `unsupported status`; an unknown
   entity word HOLDs `unparsed words: <word>`. These stable reason codes are the
   "this kind of fact is not checked yet" message; the strings were left unchanged
   because the named suite asserts them (renaming would break 76 passing tests).

## Round-2 ruling: five strict typed kinds added

Per the ruling the bar stays `<=4/42`. The gap was closed by adding a small set of
strict, typed claim kinds that real event posts use, each a closed verb list with
the ordinary slot-by-slot comparison (number/object/recipient, negation, modality,
tense, scope) against one approved fact. An unknown verb or status still HOLDs.

- **duration** - `DURATION` relation, verbs `lasts` / `runs for`, number+unit
  (minute/hour/second added to the unit table). Covers "lasts 90 minutes".
- **inclusion** - `INCLUDES` relation, verbs `includes` / `include`, object
  compared ("includes hands-on labs"); and the `included` status value (with an
  `INCLUDED` authority tag) for "Lunch is included".
- **offer / receive** - `RECEIVES` relation, verbs `receive` / `receives`,
  recipient+object compared ("Participants receive a certificate"). A reflexive
  recipient (subject == recipient) no longer trips the F8 frame-order check.
- **requirement** - `REQUIRES` relation, verbs `need` / `needs` / `require` /
  `requires`, object compared ("Children need an adult"), with negation and
  modality ("may need", "do not need") handled by the shared slot comparison.
- **link / material location** - the existing `LINK` relation now compares the
  link/location surface as its object, so "the link is on the event page" never
  matches a different destination; `livestream` added to the event vocabulary.
- **contact routing** - `ROUTES_TO` relation, verbs `go` / `goes` / `go to`,
  recipient compared ("Questions go to the organiser").

Attack coverage is in `verifier/test/kinds.test.ts` (I own it): 18 attacks - near-miss
verbs (`runs`, `comprises`, `obtain`, `belong`, `spans`), swapped subject, different
object/recipient/destination/amount/unit, negated and modal variants, an extra
qualifier, and a different/unknown status - all HOLD; 8 controls (the seven
newly-covered posts plus a duration-in-hours case) CLEAR. 0 false CLEAR.

## Remaining risks and limits

- **Extraction is still stubbed.** Clause segmentation and role spans come from the
  fixtures; these results prove the deterministic reduction and matching, not that
  live Nova proposes the same spans. The 0-false-CLEAR result must be re-validated
  against live Nova.
- **Four realistic posts still HOLD** (availability, future "shared", language, a
  speaker name). They are outside the five added kinds and the closed status
  vocabulary; widening coverage further is a separate, tested change.
- **Version type not implemented.** A future VERSION claim type needs
  dotted-integer-tuple comparison with exact segment count (2.10 != 2.1).
- Duration supports minute/hour/second units only; other units fail closed. Link
  comparison normalises a URL but compares a free-text location verbatim.
- Non-ASCII digits are rejected outright rather than normalised.
