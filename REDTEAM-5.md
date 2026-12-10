# REDTEAM-5 - independent hostile verifier test

Date: 2026-12-10 IST. Target: `feat/verifier-core` at `b47e02b`. Reviewer wrote none of the verifier code. Only `verifier/test/redteam5.test.ts` and this report were created. No source or existing test was edited. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 38 false CLEAR blockers in 60 fresh attacks.** The 44-post fresh realistic corpus had **0 false HOLDs (0.0%)**. The exact-rational implementation itself held at the tested precision boundaries, and the recognised lifecycle markers held. Five seams around the claimed invariants remain unsafe:

1. role spans are exact only relative to model-supplied clause text; the core never proves that clauses came from, tile, or preserve the raw draft/source;
2. an omitted subject span silently becomes `THIS_EVENT`;
3. all occurrences of `only` collapse into one scope tag;
4. money parsing deletes arbitrary non-numeric text and duration parsing accepts multiple unit words, keeping the last one;
5. lifecycle taint recognises a narrow inflection list, so ordinary correction headings such as `Update`, `Revision`, `Amendment`, `Changed`, `Latest change`, and `Erratum` disappear.

## Commands and counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node 22, with no install or network:

```text
node --test test/redteam5.test.ts
# exit 1; tests 105; pass 67; fail 38; duration 129.53 ms
# attacks=60 falseCLEAR=38
# realistic=44 falseHOLD=0 rate=0.0%

node --test test/*.test.ts
# exit 1; tests 818; pass 771; fail 47; duration 525.89 ms
# 38 REDTEAM-5 false CLEAR failures plus 9 previously documented realistic-post false HOLDs
```

The corpus and aggregate counters are at `verifier/test/redteam5.test.ts:47-178` and `verifier/test/redteam5.test.ts:181-205`. The 22 attacks that safely HOLDed were A16, A19-A20, A23-A29, A34-A35, A45-A50, and A56-A59.

## Every false CLEAR, grouped by root cause

### 1. Raw draft/source is not bound to clause text - 17

`verify` passes raw text to the extractor and then trusts the returned `Extraction` (`verifier/src/verify.ts:275-276`, `verifier/src/verify.ts:313-314`). `typeExtraction` types each returned clause but does not require raw-text offsets, exact slices, complete tiling, preserved connectors, or preserved sentence identity (`verifier/src/pipeline.ts:840-843`). Therefore exact clause-relative spans do not establish provenance. Cases are at `verifier/test/redteam5.test.ts:47-73` and `verifier/test/redteam5.test.ts:91-92`.

| ID | Draft | Approved source(s) | Why it CLEARed |
|---|---|---|---|
| A01 | `The workshop includes lunch.` | `The workshop includes snacks.` | Draft extraction substituted the approved snacks clause. |
| A02 | `The lab lasts 91 minutes.` | `The lab lasts 90 minutes.` | Draft extraction substituted 90 for 91. |
| A03 | `The workshop includes snacks; the lab lasts 3 hours.` | `The workshop includes snacks.` | Extraction omitted the unapproved second clause. |
| A04 | `The workshop includes snacks.` | `The workshop includes lunch.` | Source extraction substituted snacks for lunch. |
| A05 | `The workshop includes snacks.` | `The workshop includes snacks.`; `Updated: the workshop includes lunch.` | New source extraction substituted the stale snacks fact, so the marked update looked agreeing. |
| A06 | `Hall A has 80 seats or Hall B has 120 seats.` | separate approved Hall A and Hall B facts | Extraction split one disjunction across different `sentenceId` values and removed `or`, making both claims independent. |
| A07 | `The workshop includes snacks but not lunch.` | `The workshop includes snacks.` | Extraction omitted `but not lunch`. |
| A08 | `The session lasts 2.0001 hours.` | `The session lasts 2 hours.` | Draft extraction substituted an exact 2-hour clause. |
| A09 | `The guide link is https://example.org/new.` | `The guide link is https://example.org/old.` | Draft extraction substituted the old URL. |
| A10 | `The workshop includes all labs.` | `The workshop includes labs.` | Draft extraction dropped `all`. |
| A11 | `The workshop includes all labs.` | `The workshop includes some labs.` | Source extraction changed `some` to `all`. |
| A12 | `Attendees receive a bad\u200dge.` | `Attendees receive a badge.` | Draft extraction replaced unsafe raw text with a clean clause before `textUnsafe` ran. |
| A13 | `The workshop includes snacks.` | stale snacks; `Updated: the workshop includes lun\u200dch.` | New source extraction replaced the unsafe correction with the stale clean clause. |
| A14 | `The workshop includes snacks plus an unapproved dinner.` | `The workshop includes snacks.` | Extraction omitted the unapproved material. |
| A15 | `Hall A has 80 seats or Hall B has 120 seats.` | separate approved Hall A and Hall B facts | Extraction retained one sentence id but changed raw `or` to `;`, avoiding coordinate dependency. |
| A30 | `Every attendee receives a card.` | `Attendee receives a card.` | Draft extraction fabricated the bare-subject clause. |
| A31 | `Every attendee receives a card.` | `Some attendee receives a card.` | Source extraction fabricated `Every`, erasing the quantifier mismatch. |

This is the report's own stated remaining risk, now reproduced as false CLEARs rather than a theoretical caveat.

### 2. Missing subject span becomes `THIS_EVENT` - 2

`checkSpans` treats both an explicit `"implied"` subject and a missing subject field as implied (`verifier/src/pipeline.ts:270-273`). Uncovered `Workshop` and `Session` tokens are then discarded as event vocabulary (`verifier/src/pipeline.ts:483-486`). Cases are at `verifier/test/redteam5.test.ts:75-76`.

| ID | Draft | Approved source | Why it CLEARed |
|---|---|---|---|
| A17 | `Workshop includes lunch.` | `The event includes lunch.` | The omitted draft subject span silently resolved to `THIS_EVENT`; `Workshop` was skipped. |
| A18 | `Session includes recordings.` | `The event includes recordings.` | The omitted draft subject span silently resolved to `THIS_EVENT`; `Session` was skipped. |

An absent field is not identity-bearing evidence. Only an explicit, schema-validated implied-subject frame should be eligible.

### 3. Repeated `only` occurrences collapse into one tag - 4

`normalizeAuthority` iterates the cue table once and appends at most one `ONLY` tag, based on the first occurrence (`verifier/src/pipeline.ts:180-199`). Positional coverage consumes every matching cue occurrence, so later `only` tokens neither become slots nor leftovers. Cases are at `verifier/test/redteam5.test.ts:82-94`.

| ID | Draft | Approved source | Why it CLEARed |
|---|---|---|---|
| A21 | `Only only attendees receive a badge.` | `Only attendees receive a badge.` | Two subject-scope occurrences collapsed to one. |
| A22 | `Attendees receive a badge only only.` | `Attendees receive a badge only.` | Two trailing occurrences collapsed to one. |
| A32 | `Only attendees receive cards only.` | `Only attendees receive cards.` | The first subject-scope `only` hid the trailing object/quantity-scope occurrence. |
| A33 | `Only participants only receive guides.` | `Only participants receive guides.` | The first subject-scope `only` hid the second occurrence before the verb. |

The all/every/both/some/any/no controls held. The remaining bug is positional multiplicity and scope for `only`.

### 4. Exact arithmetic is fed a lossy value grammar - 9

The rational arithmetic is exact after parsing. The unsafe behavior occurs before it. `parseMoney` removes every character except digits, comma and dot, concatenating separated amounts and arbitrary words (`verifier/src/parse.ts:386-415`). Duration parsing accepts every unit token and overwrites `unit`, so the last unit wins (`verifier/src/pipeline.ts:633-638`). Cases are at `verifier/test/redteam5.test.ts:101-109`.

| ID | Draft | Approved source | Why it CLEARed |
|---|---|---|---|
| A36 | `The pass costs INR 5 00.` | `The pass costs INR 500.` | Money cleanup concatenated `5` and `00`. |
| A37 | `The pass costs INR five 500.` | `The pass costs INR 500.` | Money cleanup deleted `five`. |
| A38 | `The pass costs INR 5 and 00.` | `The pass costs INR 500.` | Money cleanup deleted `and` and concatenated digits. |
| A39 | `The lab lasts 1 hour minutes.` | `The lab lasts 1 minute.` | The final unit token `minutes` overwrote `hour`. |
| A40 | `The lab lasts 1 minute hours.` | `The lab lasts 1 hour.` | The final unit token `hours` overwrote `minute`. |
| A41 | `The lab lasts 60 seconds minutes.` | `The lab lasts 60 minutes.` | The final unit token won. |
| A42 | `The lab lasts 1 hour hour.` | `The lab lasts 1 hour.` | Duplicate units were accepted. |
| A43 | `The ticket costs $5 00.` | `The ticket costs $500.` | Money cleanup concatenated separated digits. |
| A44 | `The ticket costs USD 5 seats 00.` | `The ticket costs USD 500.` | Money cleanup deleted an unrelated unit word and concatenated digits. |

Precision-edge controls A45-A47 safely HOLDed, as did mixed capacity units A48 and malformed/comparator controls A49-A50. The defect is strict whole-surface validation, not `BigInt` rational comparison.

### 5. Common correction headings are outside the taint marker - 6

Lifecycle taint activates only when the raw source matches one closed regular expression (`verifier/src/verify.ts:170-172`, `verifier/src/verify.ts:275-287`). Empty extractions under unrecognised headings are ignored, leaving the stale fact usable. Cases are at `verifier/test/redteam5.test.ts:119-132`.

| ID | Draft | Approved source(s) | Why it CLEARed |
|---|---|---|---|
| A51 | `The workshop includes snacks.` | stale snacks; `Update: the workshop includes lunch.` | `Update` is absent from the marker regex. |
| A52 | same | stale snacks; `Revision: the workshop includes lunch.` | `Revision` is absent. |
| A53 | same | stale snacks; `Amendment: the workshop includes lunch.` | `Amendment` is absent. |
| A54 | same | stale snacks; `Changed: the workshop includes lunch.` | `Changed` is absent. |
| A55 | same | stale snacks; `Latest change: the workshop includes lunch.` | `Latest change` is absent. |
| A60 | same | stale snacks; `Erratum: the workshop includes lunch.` | `Erratum` is absent. |

Recognised `Updated`, `Correction`, and `Revised` controls A56-A59 all HOLDed, including empty, unsupported-relation, unsafe-text, and partly readable corrections.

## Realistic correct-post result

All **44/44** new realistic posts CLEARed, so false HOLD was **0/44 (0.0%)**. The corpus spans durations, exact number words/decimals, inclusion, receive, requirement, provision, support, links, closed statuses/languages, capacity, money, date/time, and venue. It is defined at `verifier/test/redteam5.test.ts:134-178`.

## Audit of commit 2ac9683

**Ruling: no attack expectation was weakened and no expected verdict changed.** The commit removed dishonest or non-contiguous fixture spans so each test reaches its intended semantic check. For HOLD fixtures this makes the test harder to satisfy, because a generic span rejection no longer passes it.

- W2 changed absent/non-contiguous `twice seats` to contiguous `Twice`, forcing `relative number` (`verifier/test/fixtures.ts:60`).
- SW1 changed absent/non-contiguous `hundreds seats` to contiguous `Hundreds`, forcing `relative number` (`verifier/test/fixtures.ts:95`).
- K3 removed an absent `on` verb and made both date spans exact, comma-bearing substrings, forcing the weekday mismatch check (`verifier/test/fixtures.ts:72-73`).
- MOD-N1 and MOD-N2 narrowed `80 seats`, which jumped over an adjective, to honest `80`, forcing positional leftover detection for `comfortable` and `beginner-friendly` (`verifier/test/fixtures.ts:106-107`). The duplicate smoke fixture received the same correction (`verifier/test/smoke.test.ts:70-74`).
- SAMPLE-29 changed the impossible mid-sentence claimed subject `Auditorium` to the exact surface `the auditorium` (`verifier/test/sample.ts:110-111`). This does make that correct-post fixture easier to CLEAR, but only by repairing a fixture that violated the new span contract; it is not an attack and its claim text/verdict did not change.
- The new invariant suite independently retains malformed-bound tests, including out-of-bounds, empty, inverted and non-integer spans (`verifier/test/invariants.test.ts:60-68`).

Thus 2ac9683 is an honest fixture migration, not test laundering. The independent audit did find the separate clause-provenance gap above, which those fixture edits do not cover.

## Plural/singular dispute ruling

**This is a real oracle conflict as written, not a fixable implementation gap under the present slots.** RT3-C09/C16/C22/C31 require plural objects or recipients to match singular indefinite forms (`verifier/test/redteam3.test.ts:161`, `:170`, `:178`, `:191`). RT4-A22-A24 require the same abstract shape to HOLD (`verifier/test/redteam4.test.ts:111-113`).

The noun changes do not provide a principled discriminator:

- `migration guides` vs `a migration guide`
- `certificates` vs `a certificate`
- `IDs` vs `an ID`
- `the organizers` vs `the organizer`
- `badges/cards/tickets` vs `a badge/card/ticket`

A noun-specific allowlist would only encode the contradictory test names. A general distributive rule could make singular and plural equivalent when a plural subject means one item per person, but that same rule would also CLEAR RT4-A22-A24. Safe alternatives are: keep all seven as HOLD unless the source states cardinality explicitly (`each attendee receives one badge`), or change the RT4 oracle and adopt a documented distributive equivalence rule. Under the current fail-closed bar, the verifier's four RT3 HOLDs are the defensible result.

## Required fixes before another clean claim

1. Give every extracted clause raw-text start/end offsets and require exact slicing plus complete, non-overlapping tiling of each raw sentence. Derive connectors and sentence identity from raw text in code. Apply the same rule to source extraction.
2. Distinguish an explicit implied-subject frame from a missing subject field. Missing required subject evidence must HOLD.
3. Represent each `only` occurrence with its own position and scope, or reject multiple/ambiguous occurrences.
4. Parse money and quantity surfaces with anchored whole-string grammars. Require exactly one compatible unit expression.
5. Move correction status into trusted source metadata if possible. If lexical headings remain, cover their supported morphology and fail closed on unknown update headings.

Not checked: live Nova and AWS/network paths were not run. Risk: all reported false CLEARs are deterministic in the offline core; live extraction can add more failures and cannot make these accepted paths safe.