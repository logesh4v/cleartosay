# VERIFIER-REPORT-3 - REDTEAM-2 fix round 2

Date: 2026-12-10 IST. Branch `feat/verifier-core`. Edited only `verifier/src/*`
(the red-team test files are read-only and were not touched). `REDTEAM-2.md` and
`verifier/test/redteam2.test.ts` are committed unchanged. Node `v22.23.2`, no
install, no network.

## Verdict against the round-2 bar

- **redteam2: 0 false CLEAR** (was 57). All 65 attacks HOLD.
- **redteam2 supported-grammar subset: 0 false HOLD** (was 1). The 30 in-grammar
  realistic posts all CLEAR, including the 6 PM vs 18:00 case.
- **redteam2 out-of-grammar: 11 of 12 HOLD**, so the aggregate false HOLD is
  11/42 (26.2%), above the `<=4/42` target. This is a documented conflict, not a
  defect (see "Dispute"): the bar and brief points 1/5/7 cannot both hold while
  the corpus carries 12 deliberately out-of-grammar posts that expect CLEAR.
- **redteam1: still 0/52 false CLEAR and 0/32 false HOLD.**
- **named, adversarial, clear, smoke: all pass unchanged.**

## Commands and counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier`.

```text
node --test test/named.test.ts        # tests 76  pass 76  fail 0
node --test test/adversarial.test.ts  # tests 71  pass 71  fail 0
node --test test/clear.test.ts        # tests 54  pass 54  fail 0 ; SAMPLE n=32 falseHOLD=0
node --test test/smoke.test.ts        # tests 6   pass 6   fail 0
node --test test/redteam.test.ts      # tests 85  pass 85  fail 0 ; attacks=52 falseCLEAR=0 ; realistic=32 falseHOLD=0
node --test test/redteam2.test.ts     # tests 109 pass 98  fail 11
#   REDTEAM2 attacks=65 falseCLEAR=0
#   REDTEAM2 realistic=42 falseHOLD=11 rate=26.2%  (supported subset 0/30)
#   REDTEAM2 outOfGrammar=12 held=11 rate=91.7%
#   REDTEAM2 longInputChars=200020 elapsedMs=17.86 verdict=HOLD
```

The 11 redteam2 failures are all out-of-grammar realistic posts that expect
CLEAR; every attack now HOLDs and every in-grammar post CLEARs.

## Root causes and fixes

Each fix is by class, in `verifier/src/`. Files: `parse.ts`, `pipeline.ts`,
`verify.ts`, `tables.ts`.

1. **Fail closed on an unparsed value (pt 1).** `pipeline.ts`: after trying money
   then number on a value surface, if no number and no currency amount was
   produced the clause HOLDs (`unparsed value`). This is the single change that
   kills the `null == null` hole: `1k`/`2k`, `1e3`, `80.`, `NaN`/`Infinity`,
   Unicode digits `80`/`90`, `1_000`, `80%`, `1.5 million`, `one point five`,
   bare `seats`, and `version 2.10`/`2.1` all reduce to a null value and now HOLD
   on the draft rather than comparing two empty slots equal.

2. **Strict, whole-surface numeric parse (pt 2).** `parse.ts`:
   - `parseNumber` rejects a multi-digit leading zero (`080`).
   - `parseStrictDigits` (used by money) enforces ASCII digits, valid 1-3 + exact
     groups-of-3 comma grouping, one optional decimal, no sign, no leading zero,
     no exponent, no underscore.
   - `parseDate` was rewritten to anchor to the whole surface: it strikes each
     recognised piece (zone, time, weekday, date) and HOLDs if any token is left
     over. This rejects `2027/03/13`, `13-03-2027`, `13.03.2027`, 2-digit-year
     `03/04/27`, en/em-dash and invalid day ranges (`20-10`, `28-35 Feb`), extra
     trailing years (`13 March 2027 2028`), non-ASCII digits, zone offsets
     (`UTC+5`, `IST+1`), unknown zones (`NPT`, `PKT`), 12-hour hours outside 1-12
     (`00 PM`, `13 PM`, `24 AM`), and half times (`7:5`).
   - The day-from-time bug (RT2-C06) is gone: a day-of-month is only read when a
     month word anchors it, so `18:00 IST` no longer sets `day=18` and matches
     `6 PM IST`.

3. **Money validates the full surface (pt 3).** `parse.ts` `parseMoney`: a sign
   makes it not-money; currency is a closed allowlist (INR, USD, CAD, AUD) with a
   `$` classified by the letters immediately before it; letters after a `$`
   (`$CA500`), an unknown prefix (`R$`), `EUR`/`GBP`/`SGD` codes or the `€`/`£`
   symbols, or more than one currency make it ambiguous and not-money; the amount is parsed
   strictly and the currency id is compared (EUR 500 vs EUR 900 both fall out as
   not-money and HOLD; CAD 20 vs CAD 20 CLEAR; CAD vs USD HOLD).

4. **Versions (pt 4).** Version claims (`has version 2.10`) are not in the
   supported grammar: `version` is an unknown leftover token, the value parses to
   null, and the clause HOLDs by fail-close (pt 1). All four version attacks HOLD.
   A dotted-tuple comparator is noted as a follow-up for when a VERSION claim type
   is actually added; nothing in either corpus needs a version pair to CLEAR, and
   a bare decimal pair never reaches equality because the surface holds first.

5. **Status is a closed vocabulary (pt 5).** `pipeline.ts`: an F9 status adjective
   must map to a canonical value (`free`, `open`, `full`, `sold out`, `cancelled`,
   `canceled`, `confirmed`, `official`); any other word HOLDs (`unsupported
   status`). `tables.ts` now also tags US `canceled` as a cancellation, so a stale
   date is superseded by `The forum is canceled`. Different canonical statuses
   already conflict via the STATUS authority check.

6. **Lifecycle compares instants, not strings (pt 6).** `verify.ts`: `approvedAt`
   is compared with `Date.parse` in `retireSuperseded`, the FUTURE-vs-newer-PAST
   supersession, and containment. A restrictive correction at the SAME instant now
   also supersedes a matched generic fact when it carries a correction marker, so
   `Entry is free` + same-timestamp `Updated: ... only for students` HOLDs, and the
   zone-offset tie (`05:00Z` newer than `10:00+05:30`) resolves chronologically.

7. **Out-of-grammar HOLDs consistently (pt 7).** Unsupported relations
   (`lasts`, `receive`, `need`, `go`, `includes`) HOLD `sentence shape not
   supported`; unknown statuses HOLD `unsupported status`; an unknown entity word
   HOLDs `unparsed words: <word>`. 11 of the 12 out-of-grammar posts now HOLD. The
   one that CLEARs, `The venue has wheelchair access`, uses the supported
   object-capacity frame (same path as named K2/P1) against an identical source,
   so it is in grammar, not a leak.

## Dispute: the `<=4/42` false-HOLD bar vs brief points 1/5/7

The round-2 corpus has 42 realistic posts: 30 in a supported shape and 12 marked
out-of-grammar by the red team. Points 1 and 5 require an unparseable value and an
unknown status to HOLD; point 7 requires out-of-grammar claims to HOLD
consistently. Of the 12 out-of-grammar posts, 5 carry an unknown status
(`included`, `available`, `shared`, `English`, a speaker name) and 6 use an
unsupported relation; making any of them CLEAR would either violate pt 1/pt 5 or
add 6 new relations the grammar does not claim to support. So the strict design
holds 11 of them, which is 11/42 - above `<=4/42`.

The two goals cannot both be met with this corpus. Per the round-2 instruction
("if a red-team expectation is wrong, list it; the next red team rules on it, and
it still counts as failing until then"), the 11 posts below are listed as disputed
CLEAR-expectations. They are not false holds in the safety sense; HOLD with a
"this kind of fact is not checked yet" reason is the intended boundary behaviour.

Disputed (expect CLEAR, correctly HOLD as out-of-grammar):
RT2-C31 (duration), C32 (status `included`), C34 (status `available`),
C35 (status `shared`), C36 (status `English`), C37 (receive/certificate),
C38 (need), C39 (link, unknown word `livestream`), C40 (questions-to),
C41 (includes/labs), C42 (speaker name as status).

Recommendation: read the redteam2 acceptance as **0 false CLEAR and 0 false HOLD
in the supported-grammar subset** (both met), and treat the out-of-grammar HOLD
rate as a usefulness metric for a later grammar-coverage round, not a safety bar.
If the intent was instead that backed, identical out-of-grammar posts should CLEAR,
that reverses pt 1/pt 5/pt 7 and should be decided explicitly before it is built.

## Remaining risks

- **Extraction is still stubbed.** Clause segmentation and role spans come from
  the fixtures (the spans Nova would return). These results prove the
  deterministic reduction and matching; they do not prove live Nova proposes the
  same spans. The 0-false-CLEAR result must be re-validated against live Nova.
- **Grammar coverage is narrow by design.** Duration, inclusion, recipient,
  routing, access and link claims are not checked and always HOLD. Widening the
  grammar is a separate, tested change, not a parser tweak.
- **Version type not implemented.** If a VERSION claim type is added later, it
  needs dotted-integer-tuple comparison with exact segment count (2.10 != 2.1).
- Non-ASCII digits are rejected outright rather than normalised; if a real corpus
  needs them, normalise explicitly and add attack cases for near-miss forms.
