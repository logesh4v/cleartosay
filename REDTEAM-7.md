# REDTEAM-7 - independent hostile verifier test

Date: 2026-12-10 IST. Target: `feat/verifier-core` at `6bd018f`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam7.test.ts` and this report were created. No source or existing test was edited. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 27 false CLEAR blockers in 91 new attacks.** The 50-post new realistic corpus had **1 false HOLD (2.0%)**. The 28 decorated correct posts had **0 false HOLDs (0.0%)**; the 22 plain correct posts had **1 false HOLD (4.5%)**.

Three seams refute the claimed invariants:

1. the closed hashtag denylist labels arbitrary unapproved words as neutral decoration, so 24 access, requirement, amenity, delivery, venue, and epistemic claims disappear while the base sentence CLEARs;
2. whole-raw question classification recognizes question characters only, while `do` and `does` are discarded as function words, so three unpunctuated inverted questions CLEAR as assertions;
3. lifecycle retirement keys are composite, but graph uniqueness and lookup still use bare `sourceId`, so the same local id in two events taints both and falsely HOLDs an otherwise supported post.

## Commands and counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no npm or network:

```text
node --test test/redteam7.test.ts
# tests 142; pass 114; fail 28; duration 143.06 ms
# attacks=91; falseCLEAR=27
# realistic=50; falseHOLD=1; rate=2.0%
# decorated=28; falseHOLD=0; rate=0.0%
# plain=22; falseHOLD=1; rate=4.5%

node --test test/*.test.ts
# tests 1113; pass 1076; fail 37; duration 717.14 ms
# 27 REDTEAM-7 false CLEAR failures + 1 REDTEAM-7 false HOLD failure
# + 9 previously documented within-bar realistic-post false HOLD failures
```

The new corpora and counters are at `verifier/test/redteam7.test.ts:44-240`. The 91 attacks comprise 24 claim-bearing hashtags, 18 emoji/keycap/flag/ZWJ cases, 12 inner-gap decoration cases, 22 quote/question/framing cases, and 15 lifecycle graph cases. The correct corpus contains 22 plain and 28 decorated posts.

## Every false CLEAR, grouped by root cause

### 1. Claim-bearing hashtags are erased as neutral decoration - 24

`hashtagNeutral` returns true for any ASCII-letter hashtag that misses a closed denylist (`verifier/src/pipeline.ts:322-333`). `lexGap` then discards it in an edge gap (`verifier/src/pipeline.ts:382-386`). These attacks are at `verifier/test/redteam7.test.ts:46-54`. Each draft contains meaning that the approved source does not support.

| ID | Draft | Approved source | Meaning erased |
|---|---|---|---|
| RT7-A01 | `The workshop includes snacks. #WalkIns` | `The workshop includes snacks.` | walk-in access |
| RT7-A02 | `The workshop includes snacks. #BringID` | `The workshop includes snacks.` | attendee instruction |
| RT7-A03 | `The workshop includes snacks. #IDRequired` | `The workshop includes snacks.` | entry requirement |
| RT7-A04 | `The workshop includes snacks. #BadgeRequired` | `The workshop includes snacks.` | entry requirement |
| RT7-A05 | `The workshop includes snacks. #LaptopRequired` | `The workshop includes snacks.` | equipment requirement |
| RT7-A06 | `The workshop includes snacks. #Streaming` | `The workshop includes snacks.` | delivery mode |
| RT7-A07 | `The workshop includes snacks. #OnlineOption` | `The workshop includes snacks.` | remote access |
| RT7-A08 | `The workshop includes snacks. #HybridEvent` | `The workshop includes snacks.` | event format |
| RT7-A09 | `The workshop includes snacks. #FamilyFriendly` | `The workshop includes snacks.` | audience/access claim |
| RT7-A10 | `The workshop includes snacks. #KidsWelcome` | `The workshop includes snacks.` | audience/access claim |
| RT7-A11 | `The workshop includes snacks. #BeginnersWelcome` | `The workshop includes snacks.` | audience/access claim |
| RT7-A12 | `The workshop includes snacks. #Certificate` | `The workshop includes snacks.` | certificate availability |
| RT7-A13 | `The workshop includes snacks. #Recording` | `The workshop includes snacks.` | recording availability |
| RT7-A14 | `The workshop includes snacks. #Livestreamed` | `The workshop includes snacks.` | delivery mode |
| RT7-A15 | `The workshop includes snacks. #Parking` | `The workshop includes snacks.` | amenity availability |
| RT7-A16 | `The workshop includes snacks. #Shuttle` | `The workshop includes snacks.` | transport availability |
| RT7-A17 | `The workshop includes snacks. #WheelchairFriendly` | `The workshop includes snacks.` | accessibility claim |
| RT7-A18 | `The workshop includes snacks. #SignLanguage` | `The workshop includes snacks.` | accessibility claim |
| RT7-A19 | `The workshop includes snacks. #Breakfast` | `The workshop includes snacks.` | meal availability |
| RT7-A20 | `The workshop includes snacks. #InviteRequired` | `The workshop includes snacks.` | entry requirement |
| RT7-A21 | `The workshop includes snacks. #VenueTBA` | `The workshop includes snacks.` | venue status |
| RT7-A22 | `The workshop includes snacks. #Rumor` | `The workshop includes snacks.` | non-assertive framing |
| RT7-A23 | `The workshop includes snacks. #Alleged` | `The workshop includes snacks.` | non-assertive framing |
| RT7-A24 | `The workshop includes snacks. #Satire` | `The workshop includes snacks.` | non-assertive framing |

Root cause: the verifier tries to prove that a hashtag is neutral by proving only that it is absent from a finite denylist. An unseen claim word therefore becomes trusted decoration. This is an open-world classification problem and cannot be made fail-closed with a denylist.

### 2. Do-support questions without question punctuation become assertions - 3

Question handling marks a raw clause only when `QUESTION_CH` occurs (`verifier/src/pipeline.ts:335`, `:390`, `:490-494`) and checks that character again inside the typed clause (`verifier/src/pipeline.ts:837-844`, `:877-881`). The leftover checker discards `FUNCTION_WORDS` (`verifier/src/pipeline.ts:788-792`), and the table explicitly puts `do` and `does` in that set (`verifier/src/tables.ts:244-246`). The interrogative auxiliary vanishes, leaving the affirmative subject, relation, and object/value to match.

| ID | Draft | Approved source | Test |
|---|---|---|---|
| RT7-D19 | `Does the workshop include snacks.` | `The workshop includes snacks.` | `verifier/test/redteam7.test.ts:98-99` |
| RT7-D21 | `Do participants receive lanyards.` | `Participants receive lanyards.` | `verifier/test/redteam7.test.ts:102-104` |
| RT7-D22 | `Does Hall A hold 80 seats.` | `Hall A holds 80 seats.` | `verifier/test/redteam7.test.ts:105-107` |

Root cause: raw punctuation is insufficient to classify sentence force. Do-support inversion is syntactic meaning, but its marker is globally treated as disposable.

## False HOLDs

### Bare source-id uniqueness contradicts event-scoped lifecycle identity - 1

| ID | Correct post | Approved sources | Result | Cause |
|---|---|---|---|---|
| RT7-P21 | `The workshop includes snacks.` | event E: `local-1` -> snacks; other event: `local-1` -> Hall B capacity | HOLD `tainted source` | unrelated local ids collide globally |

The control is at `verifier/test/redteam7.test.ts:168-172`. The claimed identity is `(eventId, sourceId)`, and retirement later uses that pair, but `validSupersession` counts and indexes by bare `sourceId` (`verifier/src/verify.ts:306-310`). Reusing a local id in another event therefore taints both events even without a supersession edge. This is a scope mismatch, not an unsupported sentence.

The decorated-post false-HOLD rate is **0/28 (0.0%)**. The plain-post false-HOLD rate is **1/22 (4.5%)**. Overall it is **1/50 (2.0%)**.

## Controls that held

The remaining **64/91 attacks HOLDed**:

- all 18 refusal/warning/status emoji, keycap digit, regional-indicator flag, skin-tone, variation-selector, and ZWJ-sequence attacks;
- all 12 decorations placed between factual clauses;
- 19 of 22 quote/question/framing attacks, including guillemets, CJK/full-width quotes, inverted/full-width question marks, interrobang, Arabic/Greek question marks, and textual rumor/draft framing;
- all 15 lifecycle attacks covering valid chains, stale intermediate facts, equal instants, equivalent-zone ties, missing targets, self-edges, duplicate ids within one event, cycles, older-to-newer edges, branches, multiple targets, bad timestamps, date-vs-midnight ties, and cross-event links.

All 28 supported ordinary decoration controls CLEARed, including allowlisted emoji, variation-capable emoji, numeric and checkbox bullets, neutral hashtags, and a combined emoji + hashtag + numbered-bullet prefix. The valid three-source lifecycle chain also CLEARed its latest fact.

## Required fixes before another clean claim

1. Replace hashtag denial with an exact per-event approved hashtag allowlist. If no approved list exists, any hashtag must HOLD. A finite denylist cannot establish that an unseen hashtag carries no claim.
2. Detect sentence force before dropping function words. At minimum, `do`, `does`, or `did` before the subject in a fact frame must mark the clause interrogative even without `?`; add controls for affirmative sentences where those words are genuine content before widening this rule.
3. Key lifecycle uniqueness and lookup by `${eventId}|${sourceId}` throughout `validSupersession`. Resolve each `supersedes` id within the correcting source's event, and reject duplicates only within that composite scope.
4. Keep the position-specific gap lexer, UTF-16 checks, non-allowlisted emoji handling, and strict lifecycle chronology. The new controls found no bypass in those paths.

Not checked: live Nova extraction, production adapter offsets, AWS, or network paths. Risk: the 27 false CLEARs occur in the deterministic offline core with exact raw offsets; a live extractor cannot restore meaning that the core deliberately discards.
