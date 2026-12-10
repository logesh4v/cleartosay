# VERIFIER-REPORT-5 - invariant redesign against REDTEAM-4

Date: 2026-12-10 IST. Branch `feat/verifier-core`, base `e1f1853`. Commits: `753cf60` (core redesign), `2ac9683` (invariant tests and fixture spans), `4b08447` (REDTEAM-4 suite and report, committed unchanged), plus this report. Not pushed, no PR. `redteam.test.ts`, `redteam2.test.ts`, `redteam3.test.ts` and `redteam4.test.ts` are unchanged (`git diff --stat e1f1853 HEAD` on the first three is empty; the fourth is committed as the red team left it). `PROBE.md` is untouched and untracked.

## Result

**0 false CLEAR on every suite. Every false-HOLD bar is met.**

| Suite | Attacks | False CLEAR | Realistic posts | False HOLD | Bar |
|---|---|---|---|---|---|
| redteam4 | 66 | **0** (was 47) | 45 | **2** (was 8) | <= 4/45 |
| redteam3 | 72 | **0** | 48 | **4** (was 3) | <= 4/48 |
| redteam2 | 65 | **0** | 42 | **1** (was 2) | <= 4/42 |
| redteam (1) | 52 | **0** | 32 | **2** (was 0) | <= 3/32 |

Unknown and out-of-grammar claims still HOLD and are counted in these denominators.

## Commands and counts

Node `v22.23.2`, no install, no network, run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier`, one suite at a time:

```text
node --test test/smoke.test.ts        # tests 6   pass 6   fail 0
node --test test/named.test.ts        # tests 76  pass 76  fail 0
node --test test/adversarial.test.ts  # tests 71  pass 71  fail 0
node --test test/clear.test.ts        # tests 54  pass 54  fail 0   SAMPLE n=32 falseHOLD=0
node --test test/kinds.test.ts        # tests 28  pass 28  fail 0
node --test test/fuzz_spans.test.ts   # tests 26  pass 26  fail 0   FUZZ corruptions=18 falseCLEAR=0
node --test test/invariants.test.ts   # tests 23  pass 23  fail 0   (new, design-level)
node --test test/redteam.test.ts      # tests 85  pass 83  fail 2   attacks=52 falseCLEAR=0 realistic=32 falseHOLD=2
node --test test/redteam2.test.ts     # tests 109 pass 108 fail 1   attacks=65 falseCLEAR=0 realistic=42 falseHOLD=1
node --test test/redteam3.test.ts     # tests 122 pass 118 fail 4   attacks=72 falseCLEAR=0 realistic=48 falseHOLD=4
node --test test/redteam4.test.ts     # tests 113 pass 111 fail 2   attacks=66 falseCLEAR=0 realistic=45 falseHOLD=2
node --test test/*.test.ts            # tests 713 pass 704 fail 9   duration 452 ms
```

All 9 failing tests are realistic-post false HOLDs counted in the table above. No attack test fails. Long-input timing stays far under 1 s: 600,026 chars in 76 ms (redteam4), 360,026 in 44 ms (redteam3), 200,020 in 59 ms (redteam2), all HOLD.

## What changed, by invariant

### 1. Identity-bearing role spans

- **Interface** (`verifier/src/extractor.ts`): new `Span { start, end, surface }` (UTF-16 offsets into the owning clause, end exclusive) and `RoleSpans`. `ExtractedClause.spans` is the only role input the core reads. The legacy string `roles` field is ignored. `subject: "implied"` is the only non-span value and resolves to THIS_EVENT only.
- **Text integrity** (`pipeline.ts:215` `textUnsafe`): a clause types only if it is NFC and has no `Cc/Cf/Co/Cn`, no combining mark, no line/paragraph separator, no non-ASCII space, no non-ASCII digit, and every letter is Latin script. This closes A10 (Cyrillic a), A11 (U+200B), A12 (U+2060) and A13 (U+0301).
- **Span check** (`pipeline.ts:237` `spanReason`, `pipeline.ts:267` `checkSpans`): integer bounds inside the clause; case-sensitive `slice === surface`, where the only tolerance is the orthographic capital of a clause-initial span; no surrounding whitespace; no split surrogate pair; whole-token boundaries; and pairwise non-overlap across every role, equal surfaces included. The one permitted share is a RECEIVES recipient whose span is exactly the subject span ("Attendees receive a pack"). The relation verb is a span like every other role. Role surfaces used downstream are read from the clause slices, never from Nova's strings. Frame order is read from span offsets (`pipeline.ts:310`). A clause without a frame HOLDs `no frame` (`pipeline.ts:559`), which closes A63.
- The core never searches for a surface and never deduplicates. This closes A06-A09, A14-A16 and A18.

### 2. Per-clause factual-token coverage

- `typeExtraction` (`pipeline.ts:840`) types each clause against its own text only. The joined-sentence scope is gone, which closes A01-A05 and A17.
- `leftoverCheck` (`pipeline.ts:434`) now works by position. A token counts as covered only if it lies inside one of this clause's own spans, a typed determiner, the link material, or a code-derived cue range. The `RELATION_WORDS` skip is removed: an uncovered verb is a leftover. Quantifier words are never skipped.

### 3. Typed quantifiers

- `DETERMINER` and `nounRole` (`pipeline.ts:337`, `pipeline.ts:358`) read the determiner inside the role span or immediately before it, and store it as the `quant` slot (`types.ts`), which is compared in `diffSlots` (`verify.ts:133`).
- Subjects record the strong quantifiers each/every/all/some/most/no/any/both. Objects and non-reflexive recipients also record the plain article (a/an/the/none).
- `each/every/all` were removed from `FUNCTION_WORDS`. Material nouns were removed from `EVENT_VOCAB`. Plural-to-singular folding (`NOUN_SINGULAR`) is no longer applied, so `badges != a badge`.
- Object identity (`pipeline.ts:500` `nounCanon`): an approved alias resolves to its entity id. Any other noun keeps its exact case; only a clause-initial capital folds.
- This closes A19-A24, A31 and A32.

### 4. Exact numbers

- `parse.ts:39` onward: every quantity is a reduced BigInt fraction, carried as the JSON-safe string `"n/d"`. Equality is string equality of the reduced form, and ordering cross-multiplies (`ratCmp`). Decimals are parsed exactly. Digit runs longer than 30 (`parse.ts:63`) are malformed.
- `parseWords` (`parse.ts:128`) is a strict grammar: sub100 / sub1000 groups, then strictly decreasing big scales, with "and" only after "hundred" or a big scale. `parseStrictDigits` (`parse.ts:362`) feeds money through the same exact path.
- `verify.ts:53` computes durations in exact rational seconds. `verify.ts:87` builds intervals with null (unbounded) bounds instead of `Infinity`.
- This closes A37, A38, A40-A43 and A46. Dates stay small validated integers, bounded by the date grammar.

### 5. Lifecycle taint

- `validInstant` (`verify.ts:245`) is strict ISO-8601 with a real calendar day and clock time.
- In `buildSourceFacts` (`verify.ts:272`), a non-retired source with a bad `approvedAt` taints every subject it names, or the whole event if it yields no clause. A correction-marked source with no typed fact taints the whole event, and each of its untypable clauses taints its subject (or the whole event when no subject is readable).
- `isTainted` (`verify.ts:265`) forces HOLD `tainted source` (`verify.ts:341`) before any matching. Stale facts are never reused past an unreadable update.
- This closes A59-A62, A64 and A66. Unmarked untypable sources still taint nothing; there is a test for this.

### 6. Full URL and material identity

- LINK identity is now `material@normalizeUrl(link)`. `MATERIAL_NOUNS` and `linkMaterial` (`pipeline.ts:512`, `pipeline.ts:516`) take every material noun outside the destination span. The full query and fragment are kept as before.
- This closes A51-A58, including "The slides are on X" against "The recording is on X", which has no "link" word.

### Usefulness additions (closed kinds)

- `tables.ts:48-49`: PROVIDES (provides/provide/offers/offer) and SUPPORTS (supports/support), both with a required compared object.
- STATUS values `provided`, `offered`, `vegan`, and eight named event languages (English, Tamil, Hindi, Telugu, Kannada, Malayalam, Marathi, Bengali). "Polish" is deliberately absent.
- A copular clause ending in "provided" is a participle status, not the "provided (that)" subordinator.
- Verbless F5 and F4/F12 clauses take their relation from the frame (LOCATED_AT, ON_DATE). A verb frame (F1/F6/F7/F8) with no verb span HOLDs `sentence shape not supported`.

### Tests I own

- `test/invariants.test.ts` adds 23 design-level tests with hand-written spans, covering every invariant and its controls: honest CLEAR, initial-capital fold, five bad-bound shapes, part-word, equal-surface overlap, wrong verb offsets, seven unsafe-text strings, implied subject coverage, no frame and no spans, sibling-clause offsets, uncovered word and quantifier, eight quantifiers, same versus different quantifier, a subject quantifier, singular versus plural, BigInt and decimal separation, 12 malformed numbers, exact durations, three taint paths, five bad timestamps, two no-taint controls, and fragment/query/material/no-"link" identity.
- `test/build.ts:42` `spansFromRoles` is the Nova stand-in. Each fixture string takes its first case-insensitive whole-token occurrence and keeps the fixture string as the claimed surface. It never dedupes and never avoids a collision. It makes two translations a span model makes: a verb lemma ("opens") takes the first present surface form of the same relation id, and a generic event subject that is absent, or only present inside another role, becomes `implied`.
- Fixture spans were made contiguous and honest in 7 places, all keeping the same expected verdict and reason: named W2, SW1, K3 (draft and source), MOD-N1 and MOD-N2 in `fixtures.ts`; MOD-N1 in `smoke.test.ts`; and SAMPLE-29 in `sample.ts`, where the subject "Auditorium" was claimed over the mid-sentence text "auditorium".

## Remaining false HOLDs and disputes

1. **RT3-C09, C16, C22, C31 contradict RT4-A22-A24.** RT3 expects "Attendees receive certificates" to match "Attendees receive a certificate" (and likewise "migration guides" vs "a migration guide", "IDs" vs "an ID", "the organizers" vs "the organizer"). RT4 requires "Attendees receive badges" vs "Attendees receive a badge" to HOLD, and the brief allows singular/plural equivalence only when cardinality permits. These are the same shape, so the verifier HOLDs all of them. RT3 lands exactly at its bar (4/48). I recommend ruling the RT3 four as correct HOLDs.
2. **RT1-C09 "The Data Club meetup - 40 seats in Room 101"** depends on a role in a sibling clause: the first clause's object "Room 101" exists only in the second clause. **RT1-C22 "Register online or call Asha"** proposes subject "registration" over the text "Register". Both now HOLD `role span`, because the brief forbids joined sentences and wrong-clause roles. RT1 is at 2/32 (bar 3).
3. **RT2-C42 "The speaker is Asha", RT4-C40 "The speaker is Priya"**: a person name as a STATUS stays out of grammar. A speaker-identity kind needs a per-event roster alias type, not open names.
4. **RT4-C42 "The venue has Wi-Fi"**: the capitalised non-alias token stays `unknown word`. This is the existing out-of-vocabulary rule, left unchanged.

## Remaining risk for live Nova

- **Clause-text provenance is not checked (pre-existing gap).** The core does not verify that each clause text is a substring of the draft or source, or that the clauses tile it. Spans are sound only relative to the clause text Nova returns. Fixtures legitimately synthesise clause texts ("Join us on 13 March 2027" from "Join us in Hall B on 13 March 2027"), so this needs a tiling rule with explicit ellipsis before live Nova is trusted.
- **The pass rates hold against the stub, not live Nova.** The stub produces offsets from fixture strings. A live model that returns wrong-case surfaces, lemmas instead of surface verbs, or mid-sentence capitals will HOLD more often (fail closed). This must be re-measured on real extraction.
- **Taint scope is coarse.** An unreadable correction with no readable subject holds the whole event. This is safe, but one bad update can block every post for that event.
- **The text gate is Latin-only.** Non-Latin posts HOLD by design. Widen it only with a real confusables table.
- **Edge semantics not modelled:** only one comparator cue is typed per clause, intra-sentence pronoun coreference is absent, and time-zone equality is label-based.

Not done or not checked: no live Nova, AWS or network path was run, and no independent re-red-team of this round has been run. A fresh hostile pass against the new span and taint rules is the next check.
