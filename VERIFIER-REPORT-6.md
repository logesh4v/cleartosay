# VERIFIER-REPORT-6 - fix round 5 against REDTEAM-5

Branch `feat/verifier-core`, not pushed. Commits:

- `3169a66` test(redteam): REDTEAM-5 suite and report, committed unchanged
- `4971274` fix(verifier): the five invariants below plus honest fixture fixes
- `61edbc3` test(verifier): design-level tests for the REDTEAM-5 invariants (`verifier/test/provenance.test.ts`, 13 tests)

No `redteam*.test.ts` file was edited.

## Commands

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier`, Node v22.23.2, no npm, no network:

```text
node --test test/*.test.ts
# tests 831; pass 822; fail 9; duration ~556 ms
node --test test/redteam5.test.ts
# REDTEAM5 attacks=60 falseCLEAR=0; realistic=44 falseHOLD=0
```

The 9 failing tests are the realistic-post false HOLDs already counted before this round (RT1 C09/C22, RT2 C42, RT3 C09/C16/C22/C31, RT4 C40/C42). They are the same 9 test names as at `b47e02b`. Every other test passes.

## Per-suite counts

| Suite | False CLEAR | False HOLD | Bar | Before (b47e02b) |
|---|---|---|---|---|
| REDTEAM-5 | 0/60 | 0/44 | 0 CLEAR, <=4/44 | 38/60, 0/44 |
| REDTEAM-4 | 0/66 | 2/45 | <=4/45 | 0/66, 2/45 |
| REDTEAM-3 | 0/72 | 4/48 | <=4/48 | 0/72, 4/48 |
| REDTEAM-2 | 0/65 | 1/42 | <=4/42 | 0/65, 1/42 |
| REDTEAM-1 | 0/52 | 2/32 | <=3/32 | 0/52, 2/32 |
| SAMPLE | - | 0/32 | <=3/32 | 0/32 |
| named, adversarial, clear, smoke, kinds, fuzz_spans, invariants | 0 | all pass | all pass | all pass |
| provenance (new) | 13/13 pass | | | |

The RT3 4/48 stays as counted false HOLD, per the plural/singular ruling. No distributive equivalence was added.

## The invariants and where they live

### 1. Raw-text provenance and tiling (RT5-A01-A15, A30, A31)

- Every `ExtractedClause` carries raw-text `start`/`end` (`verifier/src/extractor.ts:52-62`). The extractor's `sentenceId` and `connector` are documented as ignored.
- `bindProvenance` (`verifier/src/pipeline.ts:286`) slices the raw text itself and requires exact equality with the clause text. Clauses must be strictly increasing and non-overlapping. Gaps may hold only whitespace and `\p{P}` punctuation. Inside a sentence a gap may also hold at most one coordinator from `CONNECTOR_WORDS` (`pipeline.ts:263`). A `Heading:` (`pipeline.ts:285`) is allowed only at a SOURCE sentence start, and the heading is returned to the caller. Any other uncovered word, symbol or emoji fails the whole extraction. An empty extraction of non-empty raw text also fails.
- Sentence identity (a `.`, `!`, `?` or line break in a gap) and the connector are derived from the raw gap and overwrite the extractor's values. A coordinator that opens a clause's own text counts as the connector too.
- Raw safety: `rawUnsafe` (`pipeline.ts:247`) runs `textUnsafe` on the whole raw draft or source, with only line breaks and tabs allowed, before any extraction is trusted. The draft path is `verifier/src/verify.ts:362-365`, which HOLDs with `unsafe text` or `provenance`. The source path is `verify.ts:301-315`: an unsafe or unbound source backs nothing and taints its whole event.
- Disjunction: a sentence whose raw-derived connector is `or` marks its clauses `disjunct` (`pipeline.ts:966`). A disjunct draft claim is backed only by a disjunct source fact (`verify.ts:222`). This closed A06/A15. Once the connector was derived from raw text, both became `or` claims that two independent facts still CLEARed.
- Test double: `withRawOffsets` (`extractor.ts:105`) is used only by `StubExtractor`. It gives each clause the first exact occurrence of its text at or after the previous clause end, which is how an honest offset-emitting model behaves. Reworded, fabricated or substituted clause text gets -1/-1. Offsets a fixture already supplies are kept, and fixtures are copied, never mutated.

### 2. Missing subject HOLDs (RT5-A17, A18)

- `checkSpans` (`pipeline.ts:401-402`): an absent subject field HOLDs with `missing subject`, or `no agent` on F7. The explicit `"implied"` marker is accepted only on `IMPLIED_SUBJECT_FRAMES` = F4, F5, F10, F11, F12 (`pipeline.ts:391`). A verb frame such as F6 never resolves to THIS_EVENT.

### 3. Per-occurrence `only` (RT5-A21, A22, A32, A33)

- `onlyScope` (`pipeline.ts:188`) finds every `only` by position. More than one occurrence HOLDs with `ambiguous only`. A single occurrence is scoped only when it sits directly before the subject span (subject), directly before a `for ...` context span (context), directly before the value span (number), or at the clause end after every role span (number, the legacy tag). Any other position HOLDs. Wired in at `pipeline.ts:829`.

### 4. Anchored value grammars (RT5-A36-A44)

- Money: `parseMoney` (`verifier/src/parse.ts:398`) accepts exactly `CURRENCY AMOUNT` or `AMOUNT CURRENCY` (`parse.ts:396-397`). AMOUNT must be one strict digit token. A word currency glued to its amount (`INR500`) is rejected. `hasCurrencyMarker` (`parse.ts:375`) makes any surface with a currency marker money-only, so a failed money parse HOLDs and never falls through to the quantity path (`pipeline.ts:765`). The old strip-to-digits parser was deleted.
- Quantity and duration (`pipeline.ts:774`): at most one unit token, which must be the last token. Every token before it must parse whole as one number. `1 hour minutes`, `1 hour hour` and `60 seconds minutes` HOLD.

### 5. Trusted correction metadata (RT5-A51-A55, A60)

- `SourceInput.lifecycle` (`"correction"`) and `SourceInput.supersedes` (source ids) are admin-set at approval (`verify.ts:17-24`). They are the primary signal. `supersedes` retires the named sources' facts wholesale, with no slot conflict needed (`verify.ts:348`). Either field marks the source (`verify.ts:307`).
- Lexical backup: `CORRECTION_MARKER` (`verify.ts:179`) now also covers update(s), revision(s), amended/amendment(s), changed/change(s) and erratum/errata. `KNOWN_HEADINGS` (`verify.ts:185`) and `rawHeadings` (`verify.ts:192`) scan every source sentence start. A known heading marks the source. An unknown `Word:` heading taints the whole event (`verify.ts:312`), as does any unbound source (newer or not).
- `SrcSpec` in `verifier/test/build.ts` passes the two metadata fields through.

## Changed fixtures and harness

- `verifier/test/fixtures.ts` TN4 and `verifier/test/sample.ts` SAMPLE-20, the same post `Join us in Hall B on 13 March 2027.`: the second clause was the fabricated text `Join us on 13 March 2027`, which is not in the raw draft. It is now the real raw slice `on 13 March 2027` (F4, same relation and date). Expected verdict is unchanged (CLEAR). Invariant 1 exists to reject exactly this kind of rewritten clause.
- `verifier/test/invariants.test.ts` `run()`: the draft side bypassed the stub and so carried no offsets. It now applies `withRawOffsets(draft, draftEx)`, the same as the source side. No spans or expectations changed.
- `verifier/test/build.ts`: (a) `spansFromRoles` takes the frame, and a fixture with no subject on an implied-subject frame (F4/F5/F10/F11/F12) gets the explicit `"implied"` marker. On every other frame the subject stays absent and the core HOLDs. This keeps the fixtures `Join us at Hall B`, `Sold out`, `Use Hall A or Hall B` and `Choose Python or TypeScript ...` reaching their intended checks. RT5-A17/A18 (F6) still HOLD. (b) It passes the `lifecycle` and `supersedes` fields through.

## Remaining risks

- The live Nova extractor does not exist yet. It must return raw offsets itself. `withRawOffsets` is a test double, and production code must never call it on model output. If a live adapter "repaired" offsets by searching, it would only reproduce what the stub does. That is safe, because the core still requires exact slices and tiling, but a reworded clause will then HOLD. Expect some false HOLD from imperfect segmentation until this is measured on live Nova.
- The tiling gap rule is strict. Emoji, `#hashtags`, `+` and other `\p{S}` symbols left outside clauses fail the whole draft. A real post with decoration HOLDs unless the extractor covers it with a framing clause.
- An unknown source heading (`Venue:`, `Note:`, `Doors:`) taints the whole event, by design. Real source libraries that use labelled lines will see event-wide HOLDs until those headings are added to a reviewed allowlist or the admin sets lifecycle metadata.
- Heading and sentence detection are ASCII/Latin and punctuation based. `Dr. Asha` splits a sentence, which is fail-closed.
- Only `only` got per-occurrence scoping. Other authority cues (`free`, `first`, `official`) are still set-valued per clause.
- `while`/`whereas` connectors are raw-derived but, as before, do not make a clause dependent. Only `but` and `or` do.

Not checked: live Nova, AWS and network paths. No independent red team has run against this commit yet.
