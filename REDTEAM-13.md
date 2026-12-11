# REDTEAM-13 - independent hostile verifier test

Date: 2026-12-10 IST. Target: `feat/verifier-core` at `1307392056d7d1ad1e0a279562e9d80d81f7165b`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam13.test.ts` and this report were created. The pre-existing untracked `PROBE.md` was not touched. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 35 false CLEAR blockers in 76 new attacks.** The 45-post realistic corpus had **1 false HOLD (2.2%)**. The split was **1/15 report posts (6.7%)**, **0/15 condition posts**, and **0/15 plain posts**. All 76 attack drafts were checked against rounds 1-12 for exact duplicates; none repeated.

Round 12 closed the direct wrong-agreement, compound-noun, multi-letter Roman, ordinary passive/gerund, and extra-object probes tested here. Five broader seams remain:

1. Relative-clause agreement uses the last token before `who` or `which`, even when that token belongs to an intervening context phrase rather than the modified subject.
2. Every intransitive condition-verb shape accepts every global condition particle, so unsupported phrasal verbs become opaque matching context.
3. The copular-state branch treats the participle `closed` as an unambiguous state and accepts an eventive passive.
4. Embedded-clause case folding plus lower-cased subject resolution collapses proper names onto different common words.
5. An unmarked approved source can contain an unreadable contradictory sentence; the core silently drops that sentence and still uses another sentence from the same source.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node 22, with no npm or network:

```text
node --test test/redteam13.test.ts
# tests 122; pass 86; fail 36; cancelled 0; skipped 0; todo 0
# attacks=76; falseCLEAR=35
# correct=45; falseHOLD=1; rate=2.2%
# report=15; falseHOLD=1; rate=6.7%
# condition=15; falseHOLD=0; rate=0.0%
# plain=15; falseHOLD=0; rate=0.0%

node --test test/*.test.ts
# tests 1996; pass 1942; fail 54; cancelled 0; skipped 0; todo 0
```

The full-suite failures are the 18 known baseline false HOLDs plus round 13's 35 false CLEARs and 1 false HOLD. Round 13 attacks begin at `verifier/test/redteam13.test.ts:61`; the first false-CLEAR groups begin at lines 92, 102, 128, and 155. Realistic controls begin at line 202, with conditions at line 222 and plain posts at line 240.

## Every false CLEAR, grouped by root cause

Every row below returned **actual CLEAR** against **expected HOLD**.

### 1. Relative clauses bind agreement to an intervening context noun - 6

`antecedent` selects the last token before the relative marker (`verifier/src/pipeline.ts:870-872`). It does not require that token to belong to the subject span modified by `who` or `which`. An explicit context span can therefore insert a noun with the opposite number and make malformed agreement parse.

| ID | Draft | Approved source | Actual -> expected |
|---|---|---|---|
| RT13-A13 | `The class, with participants, which are ready, includes snacks.` | `The class, with participants, which are ready, includes snacks.` | CLEAR -> HOLD |
| RT13-A14 | `The news, beside attendees, which are confirmed, includes lunch.` | `The news, beside attendees, which are confirmed, includes lunch.` | CLEAR -> HOLD |
| RT13-A15 | `The buses, near the organiser, which is ready, include snacks.` | `The buses, near the organiser, which is ready, include snacks.` | CLEAR -> HOLD |
| RT13-A16 | `People, beside the organiser, who registers receive badges.` | `People, beside the organiser, who registers receive badges.` | CLEAR -> HOLD |
| RT13-A17 | `Children, near the volunteer, who arrives receive lanyards.` | `Children, near the volunteer, who arrives receive lanyards.` | CLEAR -> HOLD |
| RT13-A18 | `The campuses, beside Hall A, which is open, include lunch.` | `The campuses, beside Hall A, which is open, include lunch.` | CLEAR -> HOLD |

**Smallest design-level fix:** bind `who` or `which` to the immediately preceding subject role span, allowing only punctuation and whitespace between the span and marker. Reject a relative condition when another role or context span intervenes. Read number and class from that bound subject, not from the last raw token.

### 2. One global particle set is accepted by every intransitive verb - 10

For any shape with `obj === null`, `parseConditionRange` accepts any token in the global `CONDITION_PARTICLES` set (`verifier/src/pipeline.ts:921-923`). The verb shape does not say which particles preserve that lemma's event meaning. This admits `clears out`, `ends up`, `register out`, and similarly unsupported combinations.

| ID | Draft | Approved source | Actual -> expected |
|---|---|---|---|
| RT13-B01 | `Entry is free when payment clears out.` | `Entry is free when payment clears out.` | CLEAR -> HOLD |
| RT13-B02 | `Registration is open when attendees register out.` | `Registration is open when attendees register out.` | CLEAR -> HOLD |
| RT13-B03 | `The workshop includes snacks when the session starts out.` | `The workshop includes snacks when the session starts out.` | CLEAR -> HOLD |
| RT13-B04 | `Hall A holds 80 people when volunteers arrive up.` | `Hall A holds 80 people when volunteers arrive up.` | CLEAR -> HOLD |
| RT13-B05 | `Participants receive badges when organisers join up.` | `Participants receive badges when organisers join up.` | CLEAR -> HOLD |
| RT13-B06 | `Entry is free when doors open out.` | `Entry is free when doors open out.` | CLEAR -> HOLD |
| RT13-B07 | `Registration is confirmed when the event ends up.` | `Registration is confirmed when the event ends up.` | CLEAR -> HOLD |
| RT13-B08 | `The workshop includes lunch when the workshop begins out.` | `The workshop includes lunch when the workshop begins out.` | CLEAR -> HOLD |
| RT13-B09 | `Entry is free when students attend up.` | `Entry is free when students attend up.` | CLEAR -> HOLD |
| RT13-B10 | `Registration is open when speakers register up.` | `Registration is open when speakers register up.` | CLEAR -> HOLD |

**Smallest design-level fix:** move allowed particles onto each `VerbShape`. No particle should be accepted by default. Keep `sell out` explicit and list only meaning-preserving lemma-particle combinations needed by the realistic corpus.

### 3. Copular state grammar accepts an eventive passive - 1

The copular branch accepts any closed `CONDITION_STATES` token after an agreeing copula (`verifier/src/pipeline.ts:910-913`). Because `closed` is both an adjective and a past participle, `doors are closed` passes without a rule that distinguishes a settled state from a passive closing event.

| ID | Draft | Approved source | Actual -> expected |
|---|---|---|---|
| RT13-B12 | `Registration is open when doors are closed.` | `Registration is open when doors are closed.` | CLEAR -> HOLD |

**Smallest design-level fix:** fail closed on participial condition states that are also event-verb forms unless the condition is supplied as an explicitly typed status. Keep unambiguous adjectives in the direct copular-state path.

### 4. Embedded case fold collapses proper names onto common words - 8

`spanReason` permits a first-letter mismatch at the embedded-clause start (`verifier/src/pipeline.ts:508-512`). `resolveSubject` then lower-cases the actual surface before alias resolution (`verifier/src/pipeline.ts:170-171`). A proposed lower-case common-word span can therefore bind a capitalized proper-name surface, and both sides become the same subject.

| ID | Draft | Approved source | Actual -> expected |
|---|---|---|---|
| RT13-C01 | `The organiser confirmed that May includes snacks.` | `The organiser confirmed that may includes snacks.` | CLEAR -> HOLD |
| RT13-C02 | `The organiser confirmed that March includes lunch.` | `The organiser confirmed that march includes lunch.` | CLEAR -> HOLD |
| RT13-C03 | `The organiser confirmed that Will includes dinner.` | `The organiser confirmed that will includes dinner.` | CLEAR -> HOLD |
| RT13-C04 | `The organiser confirmed that Polish includes tea.` | `The organiser confirmed that polish includes tea.` | CLEAR -> HOLD |
| RT13-C05 | `The organiser confirmed that Turkey includes notebooks.` | `The organiser confirmed that turkey includes notebooks.` | CLEAR -> HOLD |
| RT13-C06 | `The organiser confirmed that Rose includes badges.` | `The organiser confirmed that rose includes badges.` | CLEAR -> HOLD |
| RT13-C07 | `The organiser confirmed that August includes lanyards.` | `The organiser confirmed that august includes lanyards.` | CLEAR -> HOLD |
| RT13-C08 | `The organiser confirmed that Bill includes certificates.` | `The organiser confirmed that bill includes certificates.` | CLEAR -> HOLD |

**Smallest design-level fix:** restrict embedded first-letter folding to a closed set of common role surfaces, such as determiners and declared common nouns. Require exact case for proper-name-capable aliases, or add case-sensitivity metadata to policy entities before canonicalization.

### 5. HOLD clauses in unmarked approved sources are discarded - 10

Source taint for typed HOLD clauses runs only when the source is marked as a correction (`verifier/src/verify.ts:376-379`). The later fact loop skips every non-fact clause (`verifier/src/verify.ts:381-382`). An ordinary approved source can therefore state a supported fact in one sentence and an unreadable contradiction through `it`, `they`, or `this` in another; the first sentence still backs CLEAR.

| ID | Draft | Approved source | Actual -> expected |
|---|---|---|---|
| RT13-E01 | `Hall A holds 131 people.` | `Hall A holds 131 people. It holds 41 people.` | CLEAR -> HOLD |
| RT13-E02 | `Hall B has 132 seats.` | `Hall B has 132 seats. It has 62 seats.` | CLEAR -> HOLD |
| RT13-E03 | `The workshop includes croissants.` | `The workshop includes croissants. It includes porridge.` | CLEAR -> HOLD |
| RT13-E04 | `Participants receive umbrellas.` | `Participants receive umbrellas. They receive raincoats.` | CLEAR -> HOLD |
| RT13-E05 | `Seating is available.` | `Seating is available. It is full.` | CLEAR -> HOLD |
| RT13-E06 | `Payment is confirmed.` | `Payment is confirmed. This is provisional.` | CLEAR -> HOLD |
| RT13-E07 | `The conference includes soup.` | `The conference includes soup. It excludes bread.` | CLEAR -> HOLD |
| RT13-E08 | `Attendees receive totebags.` | `Attendees receive totebags. They may receive nothing.` | CLEAR -> HOLD |
| RT13-E09 | `The workshop supports apprentices.` | `The workshop supports apprentices. It excludes trainees.` | CLEAR -> HOLD |
| RT13-E10 | `The workshop provides supper.` | `The workshop provides supper. It omits dessert.` | CLEAR -> HOLD |

**Smallest design-level fix:** quarantine an approved source wholesale when any non-framing clause HOLDs. If source-level quarantine is too costly, taint every resolved subject in that source and taint the whole event when an unreadable clause has a pronoun or no resolvable subject. Do this for all approved sources, not only corrections.

## False HOLD in the realistic corpus

| ID | Subset | Correct post | Approved source | Reason |
|---|---|---|---|---|
| RT13-R13 | report | `The venue had formally stated that Hall B has 120 seats.` | `Hall B has 120 seats.` | `slot tense` |

`findTense` scans the entire report text (`verifier/src/pipeline.ts:137-139`), so the reporter's perfect auxiliary `had` incorrectly makes the embedded fact PAST. Negation already uses the stripped asserted core at `verifier/src/pipeline.ts:1167-1169`.

**Smallest design-level fix:** derive tense and modality from the asserted core after the accepted report prefix, as the negation logic already does. The reporter's auxiliary must not become a slot on the embedded fact.

## Attacks that held

The other **41/76 attacks HOLDed**: all 12 direct wrong-number and compound-noun probes (A01-A12), 9 passive/gerund/extra-object or unlisted-particle probes (B11, B13-B20), all 10 multi-letter or malformed Roman identifiers (D01-D10), and all 10 draft-side heading, list, and cross-sentence-pronoun probes (F01-F10). These passes do not offset a false CLEAR because one false CLEAR can authorize an unsupported post.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, AWS, AgentCore Gateway, network paths, or any deployed publish gate. All cases use exact stub spans in the deterministic local core. No verifier fix was attempted.
