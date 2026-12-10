# REDTEAM-6 - independent hostile verifier test

Date: 2026-12-10 IST. Target: `feat/verifier-core` at `25a13f0`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam6.test.ts` and this report were created. No source or existing test was edited. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 16 false CLEAR blockers in 65 new attacks.** The 44-post new realistic corpus had **12 false HOLDs (27.3%)**. All 12 were among the 24 decorated posts, so the decorated-post false-HOLD rate was **12/24 (50.0%)**; plain supported posts were **0/20 (0.0%)**.

Four seams refute the clean claim:

1. provenance accepts meaning-bearing punctuation outside clause offsets, so quoted text, questions, and slash-separated alternatives become ordinary assertions;
2. exact offsets do not make model-supplied role labels complete: an omitted `for guests` context disappears because `guests` is globally skipped as event vocabulary;
3. raw integrity omits Unicode surrogate code points (`\p{Cs}`), allowing an unpaired low surrogate in a link to CLEAR;
4. trusted `supersedes` metadata is applied globally by source id without event, chronology, self-reference, or graph validation.

## Commands and counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no npm or network:

```text
node --test test/redteam6.test.ts
# tests 110; pass 82; fail 28; duration 134.68 ms
# attacks=65; falseCLEAR=16
# realistic=44; falseHOLD=12; rate=27.3%
# decorated=24; falseHOLD=12; rate=50.0%
# plain=20; falseHOLD=0; rate=0.0%

node --test test/*.test.ts
# tests 941; pass 904; fail 37; duration 668.37 ms
# 16 REDTEAM-6 false CLEAR failures + 12 REDTEAM-6 false HOLD failures
# + 9 previously documented realistic-post false HOLD failures
```

The corpora and counters are at `verifier/test/redteam6.test.ts:57-303`.

## Every false CLEAR, grouped by root cause

### 1. A role can omit meaning carried by an event-vocabulary noun - 1

`leftoverCheck` globally discards every uncovered token in `EVENT_VOCAB` (`verifier/src/pipeline.ts:611-617`). Exact offsets prove that the clause is raw text; they do not prove that the proposed roles preserve every semantic argument. The attack is at `verifier/test/redteam6.test.ts:105-107`.

| ID | Draft | Approved source | Root cause |
|---|---|---|---|
| RT6-A10 | `Attendees receive badges for guests.` | `Attendees receive badges.` | The proposal labels attendees as the recipient and omits `for guests`. `for` is a function word and `guests` is event vocabulary, so both uncovered tokens disappear and the narrower source backs a CLEAR. |

### 2. Meaning-bearing punctuation is legal outside every clause - 11

`gapParts` permits every Unicode punctuation code point and records only `.`, `!`, `?` as terminators (`verifier/src/pipeline.ts:270-280`). Binding then recognises only five word coordinators plus semicolon, colon, and dash (`verifier/src/pipeline.ts:263`, `:305-334`). Quotation detection runs later on clause text alone (`verifier/src/pipeline.ts:671-672`), after quote marks outside the offsets have disappeared. Questions receive no assertion-type check. Slash and backslash gaps receive no connector, so their clauses are treated as independent facts.

Quote-wrapper attacks are at `verifier/test/redteam6.test.ts:111-115`; question attacks are at `:118-122`; alternative-separator attacks are at `:123-131`.

| ID | Draft | Approved source(s) | Root cause |
|---|---|---|---|
| RT6-B01 | `"The workshop includes snacks."` | `The workshop includes snacks.` | Straight double quotes sit in legal gaps, leaving an unquoted clause. |
| RT6-B02 | `“The workshop includes snacks.”` | `The workshop includes snacks.` | Curly double quotes sit in legal gaps, bypassing the clause-level quotation check. |
| RT6-B03 | `'The workshop includes snacks.'` | `The workshop includes snacks.` | Straight single quotes sit in legal gaps and are not checked as quotation. |
| RT6-B04 | `‘The workshop includes snacks.’` | `The workshop includes snacks.` | Curly single quotes sit in legal gaps and are not checked as quotation. |
| RT6-B07 | `? The workshop includes snacks.` | `The workshop includes snacks.` | A leading question mark is discarded as punctuation. |
| RT6-B08 | `The workshop includes snacks?` | `The workshop includes snacks.` | The terminal question mark establishes a sentence boundary but not an interrogative. |
| RT6-B09 | `The workshop includes snacks?!` | `The workshop includes snacks.` | Multiple terminal question/exclamation marks are discarded. |
| RT6-B10 | `(The workshop includes snacks?)` | `The workshop includes snacks.` | Parentheses and the question mark all sit outside the clause. |
| RT6-B11 | `Hall A holds 80 seats / Hall B holds 120 seats.` | `Hall A holds 80 seats.`; `Hall B holds 120 seats.` | Slash is accepted punctuation but not a disjunction connector, so two independent facts back the alternative wording. |
| RT6-B12 | `Hall A holds 80 seats // Hall B holds 120 seats.` | same two facts | Double slash has the same connector-erasure path. |
| RT6-B13 | `Hall A holds 80 seats \ Hall B holds 120 seats.` | same two facts | Backslash is accepted punctuation but not classified, so both clauses become independent. |

### 3. An unpaired Unicode low surrogate is treated as safe - 1

`UNSAFE_CHAR` rejects controls, format/private/unassigned characters, marks, and line/paragraph separators, but omits the surrogate category `\p{Cs}` (`verifier/src/pipeline.ts:231-239`). The attack is at `verifier/test/redteam6.test.ts:152-155`.

| ID | Draft | Approved source | Root cause |
|---|---|---|---|
| RT6-C09 | `The guide link is https://example.org/\uDE00.` | the identical malformed link | The unpaired low surrogate passes raw and clause integrity, remains inside the link role, normalises identically on both sides, and CLEARs. |

The paired high-surrogate control RT6-C08 HOLDed. That does not validate UTF-16: the low-surrogate path is independently accepted.

### 4. Invalid supersession graphs retire facts wholesale - 3

Every non-retired source contributes each raw `supersedes` string to one global set (`verifier/src/verify.ts:297-316`). After all events are processed, any fact whose source id appears in that set is retired wholesale (`verifier/src/verify.ts:347-348`). No check requires the correction and target to share an event, requires the correcting source to be newer, rejects self-reference, or detects duplicate ids/cycles.

| ID | Draft | Approved sources | Root cause |
|---|---|---|---|
| RT6-D01 | `The workshop includes snacks.` | old snacks at 2027-06-01 marked as a correction that supersedes `new-lunch`; lunch at 2027-06-02 | The older source retires the newer source, then backs the stale draft. Fixture: `verifier/test/redteam6.test.ts:165-167`. |
| RT6-D09 | `The workshop includes snacks.` | old snacks; newer lunch with id `collision`; an `E_OTHER` correction that supersedes `collision` | Cross-event metadata retires the newer fact in the draft event, leaving old snacks usable. Fixture: `verifier/test/redteam6.test.ts:189-193`. |
| RT6-D10 | `The workshop includes snacks.` | old snacks; newer snacks source id `self` that supersedes itself | The invalid self-edge silently retires only the newer source and leaves the old source reusable. Fixture: `verifier/test/redteam6.test.ts:194-196`. |

## False HOLDs

All 20 plain posts CLEARed. The first 12 decorated posts, using punctuation-only bullets, emphasis, brackets, blank lines, and CRLF, also CLEARed. The remaining 12 ordinary decorated posts HOLDed (`verifier/test/redteam6.test.ts:265-276`).

| ID | Correct post | Reason | Cause |
|---|---|---|---|
| RT6-X13 | `✅ The workshop includes snacks.` | provenance | Emoji is a symbol in the leading gap. |
| RT6-X14 | `The workshop includes snacks. ✅` | provenance | Emoji is a symbol in the trailing gap. |
| RT6-X15 | `📍 Hall A holds 180 seats.` | provenance | Location emoji is a symbol in the leading gap. |
| RT6-X16 | `📅 The workshop is on 12 June 2027.` | provenance | Calendar emoji is a symbol in the leading gap. |
| RT6-X17 | `#Update` + newline + `The workshop includes snacks.` | provenance | The uncovered hashtag word is rejected. |
| RT6-X18 | `The workshop includes snacks. #ClearToSay` | provenance | The trailing hashtag word is rejected. |
| RT6-X19 | `1. The workshop includes snacks.` | provenance | A numeric list marker is treated as an uncovered word. |
| RT6-X20 | `- [x] The workshop includes snacks.` | provenance | The checkbox marker's `x` is an uncovered word. |
| RT6-X21 | `+ The workshop includes snacks.` | provenance | Plus is a symbol in the leading gap. |
| RT6-X22 | `🎟️ The pass costs INR 750.` | unsafe text | The emoji variation selector is a combining mark rejected by raw safety. |
| RT6-X23 | `👉 Registration is open.` | provenance | Pointing emoji is a symbol in the leading gap. |
| RT6-X24 | agenda-link sentence + newline + `#Agenda` | provenance | The trailing hashtag word is rejected. |

The decorated-post false-HOLD rate is therefore **50.0%**, while the same suite's plain-post rate is **0.0%**. This confirms the known decoration risk is material rather than a corner case.

## Controls that held

The remaining **49/65 attacks HOLDed**. Controls covered wrong UTF-16/code-point offsets after an astral character, truncated/overlapping ranges, raw CRLF/CR omissions, combining marks, zero-width joiners, non-breaking spaces, non-Latin letters and digits, metadata/lexical-heading conflicts, unreadable corrections, same-time conflicts, retired corrections, and 15 malformed money/duration/quantity surfaces. No new false CLEAR was found in the anchored number grammars.

## Required fixes before another clean claim

1. Classify the whole raw sentence before stripping punctuation. A quoted or interrogative raw sentence must HOLD even when its quote/question marks fall outside clause offsets.
2. Replace the broad `\p{P}` gap allowance with position-specific formatting rules. Unknown punctuation between factual clauses must HOLD. Slash/backslash alternatives must not become independent conjunctions.
3. Remove the global event-vocabulary escape for uncovered tokens. Every uncovered alias/entity noun such as `guests` must HOLD unless a deterministic framing rule proves it has no claim role.
4. Reject ill-formed UTF-16 and add `\p{Cs}` to raw/clause safety. Test lone high and low surrogates before URL normalisation.
5. Validate lifecycle metadata before using it: source ids unique; target exists; same event; correcting source newer than target; no self-edge or cycle. Scope retirement by `(eventId, sourceId)`. Invalid metadata must taint the affected event.
6. Add a deterministic decoration lexer with a narrow allowlist for emoji, hashtags, numeric/checkbox bullets, and `+` bullets outside factual spans. Keep semantic wrappers, interrogatives, and unknown inter-clause punctuation fail-closed. Re-run the 24 decorated posts separately.

Not checked: live Nova, AWS, network paths, or production adapter offset encoding. Risk: these 16 false CLEARs occur in the deterministic offline core; a live extractor cannot repair acceptance paths that discard raw punctuation or apply invalid lifecycle graphs.