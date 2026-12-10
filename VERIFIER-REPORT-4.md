# VERIFIER-REPORT-4 - REDTEAM-3 fix round 3

Date: 2026-12-10 IST. Branch `feat/verifier-core`. Edited only `verifier/src/*`
and added one new test file I own, `verifier/test/fuzz_spans.test.ts`. The
red-team files (`redteam.test.ts`, `redteam2.test.ts`, `redteam3.test.ts`) and
`REDTEAM-3.md` were not edited; `redteam3.test.ts` and `REDTEAM-3.md` are
committed unchanged. `PROBE.md` was left untouched. Node `v22.23.2`, no install,
no network.

## Verdict against the round-3 bars

- **0 false CLEAR everywhere.** redteam3 0/72, redteam2 0/65, redteam1 0/52, and
  every named/adversarial/kinds attack HOLDs. The role-span integrity gate below
  restores the promise that a corrupted Nova proposal can only cause HOLD.
- **redteam3 false HOLD: 3/48 (6.3%)**, within `<=4/48`. All 3 are out-of-grammar
  posts; every in-grammar post now CLEARs.
- **redteam2 false HOLD: 2/42 (4.8%)**, within `<=4/42` (improved from 4/42).
- **redteam1 false HOLD: 0/32**, within `<=3/32`.
- **named, adversarial, clear, smoke, kinds, fuzz_spans: all pass.**

Both bars are met together; no safety was traded for usefulness. The 3 remaining
redteam3 holds are posts outside the closed grammar: `The workshop language is
Tamil` (a language value, not a status), `Live captions are provided`, and
`Project Atlas supports Python 3.13` (unknown verb). The 2 remaining redteam2
holds are the language post `The session is in English` and the proper-name post
`The speaker is Asha`.

## Commands and counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier`.

```text
node --test test/named.test.ts        # tests 76  pass 76  fail 0
node --test test/adversarial.test.ts  # tests 71  pass 71  fail 0
node --test test/clear.test.ts        # tests 54  pass 54  fail 0 ; SAMPLE n=32 falseHOLD=0
node --test test/smoke.test.ts        # tests 6   pass 6   fail 0
node --test test/kinds.test.ts        # tests 28  pass 28  fail 0
node --test test/fuzz_spans.test.ts   # tests 26  pass 26  fail 0 ; FUZZ corruptions=18 falseCLEAR=0
node --test test/redteam.test.ts      # tests 85  pass 85  fail 0 ; attacks=52 falseCLEAR=0 ; realistic=32 falseHOLD=0
node --test test/redteam2.test.ts     # tests 109 pass 107 fail 2 ; attacks=65 falseCLEAR=0 ; realistic=42 falseHOLD=2 rate=4.8%
node --test test/redteam3.test.ts     # tests 122 pass 119 fail 3 ; attacks=72 falseCLEAR=0 ; realistic=48 falseHOLD=3 rate=6.3%
#   REDTEAM3 outOfGrammar=5 held=3
#   REDTEAM3 longInputChars=360026 elapsedMs~19 verdict=HOLD
# combined 9 files                    # tests 577 pass 572 fail 5
```

The 5 combined failures are the 2 redteam2 + 3 redteam3 out-of-grammar posts
above, which HOLD by design. Every attack HOLDs and every in-grammar post CLEARs.

## P0 safety fixes (the 8 false CLEARs)

Files: `verifier/src/pipeline.ts`, `parse.ts`, `verify.ts`, `types.ts`.

1. **Role-span integrity (6 blockers: A11, A23, A33, A43, A50, A59).**
   `pipeline.ts` `spanIntegrity()` is the last gate before a clause becomes a
   typed fact. Every content role surface Nova proposes - object, recipient,
   value, date, link, status, each topic, each context phrase - must be a
   present, non-overlapping exact substring of its own sentence. A fabricated or
   shifted span (value `2 hours` over `2 sessions`, object `certificate` over
   `snacks`, recipient `moderators` over `guests`, link `event page` over
   `newsletter`) is absent and HOLDs; two distinct surfaces that claim the same
   characters overlap and HOLD. Presence is checked against the whole sentence,
   not the single clause, so a location split into a sibling clause (`The Data
   Club meetup - 40 seats in Room 101`) still resolves. The subject (often the
   implied `THIS_EVENT`, not literally present) and the relation verb (matched by
   lemma, so `opens` stands for `open`) are validated by resolution and matching,
   not by span. A relation whose meaning lives in a role also cannot drop that
   role: INCLUDES/REQUIRES/RECEIVES/REPLACES/HIRES/LOCATED_AT/HAS require an
   object, ROUTES_TO/GIVES a recipient, so a stripped proposal cannot leave a
   content noun hidden in `EVENT_VOCAB` and match an equally stripped source.

2. **Lossless URL/number normalization (A46, A61).** `parse.ts`:
   - `normalizeUrl` now keeps `url.hash`, so `/watch#room-a` and `/watch#room-b`
     stay distinct; scheme and host are still compared case-insensitively and a
     bare trailing path slash is still dropped (`EXAMPLE.org/register/` ==
     `example.org/register`). A plain material location (`Event Page`) is
     lower-cased so `Event Page` == `event page`.
   - `parseNumber` rejects internal whitespace between digits (`1 000` is
     malformed, not 1000). Word numbers have no digit-space-digit run and are
     unaffected.

3. **Malformed `approvedAt` fails closed (fix 3).** `types.ts`/`verify.ts`: a
   source whose `approvedAt` does not parse is flagged `badTimestamp`; a draft
   claim that would otherwise match it HOLDs with `source error` instead of the
   timestamp silently becoming epoch zero. Retirement/supersession still use the
   parsed instant, so this only blocks a dependent claim, it does not let a
   broken-timestamp correction vanish.

### Fuzz coverage

`verifier/test/fuzz_spans.test.ts` (I own it) fuzzes proposals across seven base
facts: 18 corruptions - invented object/value/recipient/link/date/topic, shifted
partial spans, swapped subject/object, overlapping spans, dropped roles, and an
invented subject - all HOLD (0 false CLEAR), and 7 honest controls CLEAR, proving
each HOLD is corruption-caused, not an unmatched source.

## Usefulness fixes (the 12 in-grammar false HOLDs)

4. **Duration unit conversion (C03, C04; fix 4).** `verify.ts` `durationSeconds()`
   converts second/minute/hour to seconds for exact equality, never rounded:
   `1.5 hours` == `90 minutes` == `5400 seconds`. `diffSlots` compares the base
   unit for two durations and the literal unit+number otherwise. Comparators are
   still compared separately, so `up to 45 minutes` still differs from
   `45 minutes`.

5. **Light, closed inflection and determiners (C09, C14, C16, C22, C31; fix 5).**
   `tables.ts` adds a closed `NOUN_SINGULAR` plural->singular table and
   `OBJECT_DETERMINERS`; `pipeline.ts` `normalizeNoun()` lower-cases an
   object/recipient surface, drops one leading determiner, and singularises each
   word only through the table - never numbers, statuses or negation, and an
   unknown plural keeps its surface and fails closed. `guides`==`guide`,
   `certificates`==`certificate`, `IDs`==`ID`, `organizers`==`organizer`.
   `each`/`every`/`all` are added as closed determiners so `Each participant`
   stops tripping the leftover rule; the acronym check allows a plural `IDs`.

6. **Link-descriptor nouns (C23, C24, C25, C26; fix 6).** A closed set of
   material-link nouns - slides, recording, signup, handbook, guide, form, agenda
   (plus plurals) - is added to `EVENT_VOCAB`, so `The slides link is on the event
   page` types with `event page` as the compared destination instead of HOLDing
   on `slides`.

7. **Q and A vocabulary (C06; fix 7).** `q`/`q&a`/`qanda` are added to
   `EVENT_VOCAB` so `The Q and A lasts 30 minutes` no longer HOLDs on an unknown
   capitalised token; `Q and A` is not role-bearing here beyond being the subject.

### Out-of-grammar gap closed by two strict statuses

Per the owner's ruling (close the gap by adding strict typed kinds, keep
fail-closed, judge the bar overall), two more binary event statuses were added as
closed canonical values: `available` and `shared`. They are added to
`STATUS_VOCAB` only; the canonical tag is taken from the status role itself (not a
whole-text scan), so a plain adjective in a capacity claim (`Only 80 seats are
available`) is untouched. This CLEARs redteam3 C43/C44 and redteam2 C34/C35. An
unknown status (`active`, `shut`, `waitlisted`, `called off`, `unavailable`,
`pending`) still fails closed, and a changed status still conflicts.

## Disputes

None. No red-team expectation was judged wrong, and no red-team test was edited.
The red team's own round-3 ruling (REDTEAM-3 "Rulings" section) is accepted as
written. The 5 posts the red team itself labelled out-of-grammar remain the only
failing realistic assertions; they are counted in the totals above and are within
both bars.

## Remaining risks and limits

- **Extraction is still stubbed.** Clause segmentation and role spans come from
  the fixtures. The role-span integrity gate now rejects a corrupted proposal,
  but the 0-false-CLEAR result must still be re-validated against live Nova: Nova
  must return spans that are exact substrings of the clause, which the gate now
  requires. A Nova that paraphrases a span (returns `two` for a drafted `2`, or a
  lemma `open` for `opens` in a non-verb role) would HOLD a true post; the verb is
  exempt from the span check for exactly this reason, other roles are not.
- **3 redteam3 / 2 redteam2 posts still HOLD** (language value, `provided`
  passive, unknown `supports` verb, proper-name speaker). Bringing these in needs
  new strict kinds (a LANGUAGE value, a SUPPORTS relation, a speaker-name
  relation); each is a separate, independently fuzzed change, not a safe blind
  add. `Live captions are provided` also trips the `provided` subordinator before
  the status check; fixing that alone would still leave `provided` an unsupported
  status.
- **Duration** supports minute/hour/second only; other units fail closed and are
  not converted. Cross-unit duration *conflict* in a source library (two facts of
  different time units) is not detected as a conflict, only as a non-match; no
  corpus case needs it.
- **Non-overlap** treats two identical role surfaces as one span (a reflexive
  subject that is also the recipient); genuinely distinct surfaces must be
  disjoint.
- Non-ASCII digits are still rejected outright rather than normalised; malformed
  timestamps block dependent claims but do not themselves retire older facts.
