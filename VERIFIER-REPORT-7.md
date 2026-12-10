# VERIFIER-REPORT-7 - REDTEAM-6 invariant fixes

Date: 2026-12-10 IST. Branch `feat/verifier-core` (not pushed). Commits on top of `25a13f0`:

| Commit | What |
|---|---|
| `e536438` | `REDTEAM-6.md` and `verifier/test/redteam6.test.ts` committed unchanged |
| `74d9559` | the six invariant fixes in `verifier/src/` |
| `3a2a685` | design-level tests `verifier/test/invariants6.test.ts`; unchecked box `[ ]` never decoration |

No `redteam*.test.ts` file was edited. No fixture was changed.

## Result

All bars are met. 0 false CLEAR on every suite, and REDTEAM-6 has 0 false HOLD.

| Suite | Attacks | False CLEAR | Realistic posts | False HOLD | Bar |
|---|---|---|---|---|---|
| RT6 | 65 | **0** (65/65 HOLD) | 44 | **0/44** | <=4/44 |
| RT6 decorated subset | - | - | 24 | **0/24** | <=3/24 |
| RT6 plain subset | - | - | 20 | 0/20 | - |
| RT5 | 60 | 0 | 44 | 0/44 | <=4/44 |
| RT4 | 66 | 0 | 45 | 2/45 | <=4/45 |
| RT3 | 72 | 0 | 48 | 4/48 | <=4/48 |
| RT2 | 65 | 0 | 42 | 1/42 | <=4/42 |
| RT1 | 52 | 0 | 32 | 2/32 | <=3/32 |
| SAMPLE | - | - | 32 | 0/32 | <=3/32 |
| KINDS | 18 | 0 | 8 controls | 0 | - |
| FUZZ spans | 18 corruptions | 0 | - | - | - |

Earlier-round false HOLDs are unchanged from VERIFIER-REPORT-6: RT1 C09, C22; RT2 C42; RT3 C09, C16, C22, C31; RT4 C40, C42. These 9 are the only failing tests, and they are documented realistic-post false HOLDs inside each suite's bar.

## Commands

From `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier`, Node v22.23.2, no npm, no network:

```text
node --test test/*.test.ts
# tests 971; pass 962; fail 9 (the 9 within-bar false HOLDs above); duration ~670 ms

node --test test/redteam6.test.ts
# tests 110; pass 110; fail 0
# REDTEAM6 attacks=65 falseCLEAR=0
# REDTEAM6 realistic=44 falseHOLD=0 rate=0.0%
# REDTEAM6 decorated=24 falseHOLD=0 rate=0.0%
```

Per-file: adversarial 71/71, clear 54/54, fuzz_spans 26/26, invariants 23/23, invariants6 30/30, kinds 28/28, named 76/76, provenance 13/13, smoke 6/6, redteam 83/85, redteam2 108/109, redteam3 118/122, redteam4 111/113, redteam5 105/105, redteam6 110/110.

## Invariants and where they live

### 1. Whole-raw quotation and question classification (RT6-B01-B04, B07-B10)

- `rawQuoted()` at `verifier/src/pipeline.ts:340` scans the RAW draft or source before any punctuation is set aside. Any quote mark in `QUOTE_CH` (`pipeline.ts:336`), or a `'`/`’` that is not an apostrophe between two letters, marks every clause of that text `rawHold: "quotation"` (`pipeline.ts:490`). This also covers a quote that spans several sentences.
- A question mark (`QUESTION_CH`, `pipeline.ts:335`) in any gap marks its sentence `rawHold: "question"`; one between two sentences marks both (`bindProvenance`, `pipeline.ts:425`).
- `typeClause` HOLDs on `rawHold` first (`pipeline.ts:844`), then on any quote mark inside the clause (`pipeline.ts:853`), then on a question mark inside the clause outside a link span, so `?query=` in a URL still works (`pipeline.ts:881`).
- `rawHold` is declared on `ExtractedClause` (`verifier/src/extractor.ts:71`). `bindProvenance` strips any value the extractor sent and re-derives it.

### 2. Position-specific gap rules (RT6-B11-B13)

- `lexGap()` at `pipeline.ts:361` replaces the old `\p{P}` allowance. Each gap is lexed as an EDGE gap first (`pipeline.ts:449`). If it is not at the text start or end and holds no terminator, it is re-lexed as an INNER gap (`pipeline.ts:451`).
- INNER gaps allow only whitespace, `INNER_PUNCT` = `, ; : - – —` (`pipeline.ts:350`), and at most one connector word. `/`, `//`, `\`, `|`, `&`, brackets, emoji and hashtags between clauses fail provenance, so an alternative can never become two independent facts.
- EDGE gaps allow the closed `EDGE_PUNCT` set (`pipeline.ts:349`) plus the decorations in invariant 6. `~`, `>`, `` ` ``, `|` and `/` stay outside it, so strikethrough, blockquote and code still HOLD.

### 3. No global event-vocabulary escape (RT6-A10)

- `leftoverCheck` (`pipeline.ts:763`) no longer discards uncovered `EVENT_VOCAB` words. Each uncovered run that holds one, together with the adjacent uncovered function or framing words, becomes a residue entry anchored by the number of role spans before it, for example `3:for guests` (`pipeline.ts:778`).
- `residue` is a slot (`verifier/src/types.ts:83`, set at `pipeline.ts:1117`) compared exactly in `diffSlots` (`verifier/src/verify.ts:149`). It only narrows a match: `Attendees receive badges for guests` never matches `Attendees receive badges`, and `with guests` never matches `for guests`. Conflict and retirement logic do not read it, so residue cannot create a CLEAR.
- This is the "deterministic framing rule" for uncovered nouns. Such a noun is never dropped. It backs a CLEAR only when the source has the same uncovered words at the same position.

### 4. Ill-formed UTF-16 (RT6-C08, C09)

- `textUnsafe` rejects `!t.isWellFormed()` first (`pipeline.ts:236`), and `UNSAFE_CHAR` now includes `\p{Cs}` (`pipeline.ts:234`). `rawUnsafe` (`pipeline.ts:255`) runs the same check on the whole raw draft and every source before URL normalisation or extraction. Lone high and low surrogates HOLD in a clause or in a gap.

### 5. Validated lifecycle metadata (RT6-D01, D09, D10)

- `validSupersession()` at `verify.ts:306` runs before any retirement. Every source id must be unique (a duplicate taints its event). Each `supersedes` edge must name an existing source that is not itself, is in the same event, and is strictly older, with both timestamps valid. Strict chronology also rules out cycles. An invalid edge taints the correcting source's event and the target's event.
- Retirement is scoped by `eventId|sourceId` (`verify.ts:387`), never by a bare id.
- Lexical lifecycle scans (correction markers, headings) run on the source text with neutral hashtags removed (`stripHashtags`, `verify.ts:331`, used at `verify.ts:341`). A hashtag can never mark a source as a correction.

### 6. Deterministic decoration lexer (RT6-X13-X24)

Decoration is accepted only in EDGE gaps. EDGE gaps lie outside every clause and therefore outside every factual span, so decoration never satisfies, alters or erases a fact.

- Emoji come from the narrow allowlist `DECOR_EMOJI` (`pipeline.ts:287`): check marks, pins, calendars, tickets, pointing hands, megaphones, sparkles and similar. An emoji that signals refusal or warning (`❌ ⚠️ 🚫`) is not on it and HOLDs. U+FE0F is accepted only directly after an allowlisted emoji, in `rawUnsafe` (`pipeline.ts:255`) and in `lexGap`. Anywhere else, including inside a clause, it stays unsafe (RT6-C07 still HOLDs).
- Hashtags use `hashtagNeutral()` (`pipeline.ts:322`). The body must be ASCII letters only, with no digits or underscores. A camelCase part must not open with `no`/`non`/`not`. No part may be in `HASHTAG_DENY` (`pipeline.ts:299`), and for words of 4+ letters the denied word may not appear anywhere in the body. `HASHTAG_DENY` is built from the core's own negation, status, modality, hedge, comparator, unit and quantifier tables, plus closed lifecycle, number, month and weekday words. `#ClearToSay`, `#Update`, `#Agenda` and `#AWSCommunity` pass. `#SoldOut`, `#nolunch`, `#Cancelled`, `#FreeEntry` and `#June2027` HOLD.
- Line-start bullets are `LINE_BULLETS` (`pipeline.ts:351`): `1.` / `2)`, `-` `*` `+` `•` `–` `—`, `- [x]` / `[x]`, and `---` rule lines. They count only at the start of a line. An unchecked `[ ]` HOLDs (`pipeline.ts:393`).

## Changed fixtures

None. `build.ts`, `fixtures.ts`, `sample.ts` and every existing test are unchanged. The new file `verifier/test/invariants6.test.ts` adds 30 tests. They probe the new acceptance paths with inputs the red team did not use: non-allowlisted emoji, FE0F after a refused emoji, unchecked box, a numbered bullet mid-line, claim-bearing hashtags, emoji, `&`, `|`, `(and)` and `#and` between clauses, a quote spanning three sentences, an interrogative source, residue with a different preposition, a lone surrogate in a gap, duplicate ids, a missing target, a bad correction timestamp, valid supersession (both directions), and source `#Update` versus `Update:`.

## Remaining risks

- The hashtag denylist is closed. A claim spelled in words outside it (for example `#Walkins` or `#BringYourOwnLaptop`) passes as decoration. That hashtag still cannot change any typed fact, but a reader may take it as a claim. Upgrade path: a per-event approved hashtag list once real posts exist (`shortcut` comment at `pipeline.ts:297`).
- Fail-closed side effects that may cost usefulness on real posts:
  - Possessive plurals (`attendees' badges`) count as quotation.
  - `#Notebook` and `#Nova` HOLD because of the `no` prefix rule.
  - A source holding any quote mark backs nothing.
  - A duplicate source id taints its whole event.
- Residue matching needs the same uncovered vocabulary in the same position on both sides. Paraphrases that differ only in such words HOLD. No current realistic corpus post was affected.
- The emoji allowlist is a judgement call. `✅` or `🎉` beside a claim is treated as neutral emphasis.
- Not checked: live Nova extraction, real offset encoding from the production adapter, AWS, network. All results are offline against the stub extractor.

Skipped or not checked: no independent red team of these new paths has run yet. `invariants6.test.ts` was written by the fixer, so a fresh hostile round is still needed before any clean claim.
