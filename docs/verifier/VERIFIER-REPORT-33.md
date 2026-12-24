# VERIFIER-REPORT-33 - fix round 32 (closes REDTEAM-32)

Date: 2026-12-12 IST. Branch `feat/verifier-core`, from `109ffb6`. Nothing pushed.
`PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` were left untracked and untouched.
`REDTEAM-32.md` and `verifier/test/redteam32.test.ts` were already committed in `109ffb6` and were not edited.

## Commits

| Commit | What |
|---|---|
| `1278747` | fix: `verifier/src/pipeline.ts`, `verifier/src/tables.ts`, plus one guard-list line in each of four source-walk tests |
| `7117e2d` | test: `verifier/test/invariants32.test.ts` (75 tests) |
| this commit | this report |

## Result against the pass bar

Run from `verifier/` on Node v22.23.2: `node --test 'test/*.test.ts'`

```text
# tests 4830; pass 4729; fail 101; cancelled 0; skipped 0; todo 0
# REDTEAM32 attacks=72 falseCLEAR=0
# REDTEAM32 correct=52 falseHOLD=0 rate=0.0%
```

Before this round (same command at `109ffb6`): 4755 tests, 4605 pass, 150 fail. That is the 98 known failures,
the 51 RT32 failures, and one timing failure (`red-team-2 long input stays below one second`) caused by host memory
pressure during that run. REDTEAM-32's own run of the same commit had 149 failures without it, and it passes in every
run after the fix.

| Bar | Result |
|---|---|
| 0 false CLEAR in redteam32 and every other suite, apart from the 5 ruled RT23 hedge cases | Met. The only failing `expects HOLD` tests in the whole run are `RT23-E19..E23`. Every `falseCLEAR=` aggregate is 0 except `REDTEAM23 attacks=60 falseCLEAR=5`. |
| redteam32 correct posts held at most 2 of 52 | Met: 0 of 52 held. All 72 attacks HOLD. |
| The 98 known failures may not grow except for named, stricter-only additions | 98 + 3 = 101. Compared by test name (`comm`) with the `109ffb6` run: all 51 RT32 failures fixed, none of the 98 fixed or changed, 3 new failures, each named and justified below. |
| No existing test edited except one consume-site line per guard list | Met (four lists, one line each, below). |

### The three new failures (all stricter-only: a HOLD where there was a CLEAR, or a different HOLD reason)

1. `inv6 same residue both sides expects CLEAR` (`verifier/test/invariants6.test.ts:60`). Draft and source are both
   "Attendees receive badges for guests." This now HOLDs `unparsed words: for`. Rule C requires a HOLD for every function
   word after the last role that no frame licenses. "for guests" is an untyped adjunct with the same shape as the
   RT32-B43 attack ("The workshop includes badges for."); the only difference is a residue noun after the preposition.
   Letting a residue word license the function word before it would reopen B37..B48 for any EVENT_VOCAB word. Only the
   identical-text match is lost. Against a clean source the post HOLDed before too, so no protection is lost.
2. `named HOLD C7` (`verifier/test/fixtures.ts:32`). "Registration is open until 13 March 2027." with `open` labelled
   as the relation verb. The verdict is still HOLD. The reason is now `verb group not supported` instead of
   `slot comparator`, because rule A no longer accepts base `open` as a relation after `is`. The same shape is attack
   RT32-A03/A04.
3. `sample CLEAR SAMPLE-31` (`verifier/test/sample.ts`). "Registration is open from 1 March 2027." with `open` as the
   relation verb and a date span. It is now HOLD `verb group not supported`. The conductor's rule A says adjective
   `open` is allowed only through the status role, "never with an object, value or date". It is the A03/A04 shape with
   a different date cue. It would CLEAR again if the extractor labels `open` as `status` and a status-with-date frame is
   typed; neither exists today.

### Per-suite counts that changed (tests / pass / fail, each file run alone)

| Suite | Before (`109ffb6`) | After |
|---|---|---|
| `redteam32.test.ts` | 125 / 74 / 51 | 125 / 125 / 0 |
| `invariants6.test.ts` | 31 / 31 / 0 | 31 / 30 / 1 (new failure 1) |
| `named.test.ts` | 76 / 75 / 1 | 76 / 74 / 2 (new failure 2) |
| `clear.test.ts` | 54 / 52 / 2 | 54 / 51 / 3 (new failure 3) |
| `invariants32.test.ts` | (new) | 75 / 75 / 0 |

Every other suite has the same tests, passes and failures as in VERIFIER-REPORT-32. That includes the four guard suites
(10, 24, 25, 26) and `invariants30`/`invariants31` (65/65), all still at 0 failures.

Timing: the three long-input tests passed in the final full parallel run at 862.75 ms (RT2), 467.33 ms (RT3) and
409.77 ms (RT4), against their 1000 ms limit. Run alone, RT2 took 227-259 ms after the fix and 199-201 ms before it.

## Causes and changes

### A. `open` was a base complement after `be` in every frame (6 false CLEARs, RT32-A01..A06)

- `BE_BASE_COMPLEMENTS` is deleted. In `verbGroup` (`verifier/src/pipeline.ts`, the `shape === "base"` branch after
  a be-form) any base relation form now HOLDs `verb group not supported`. After a be chain a relation verb can only be
  the F7 participle or a closed progressive form, plus the existing multi-word prepositional forms ("will be in",
  shape `other`). Adjective `open` reaches a fact only as the `status` role ("Registration will be open"), which has
  no object, value or date slot. The rule is the same for drafts and sources.

### B. A gap word bypassed the no-finite status check (8 false CLEARs, RT32-A07..A14)

- `NOMINAL_GAP_WORDS` and the `gap.every(...)` success path are deleted. In `finiteAgreement`'s no-finite branch, a
  status or progressive predicate now needs exactly one finite word in the subject-to-predicate gap. That word must be
  an agreeing copula (`is/are/was/were`, `remains/remain`) or the closed transition `becomes`/`become`. The branch is
  reached only when that word sits inside a condition range the auxiliary region skips (RT-C18 "The update installs
  when registration is open"). Anything else ("Entry the free", "Registration of open", "Entry here free") HOLDs
  `subject-verb agreement`. Other gap words are left to their owners (verbGroup, frameConnectors, residue). Under C,
  an unowned function word there is a leftover.
- `becomes`/`become` were already EVENT_VOCAB residue. They stay compared exactly, so "Entry becomes free" CLEARs only
  against itself and never backs "Entry is free" (RT-C12 stays CLEAR; tested both ways in invariants32).

### C. Function words after the predicate were discarded everywhere (24 false CLEARs, RT32-B01..B16, B37..B48)

- `leftoverCheck` discards a `FUNCTION_WORDS` token only before the first role span. That covers sentence-initial
  grammar such as connectors, framing and the implied-subject fragments, each of which has its own gate. The new line
  `if (FUNCTION_WORDS.has(t) && tk.end > preRoleEnd) leftovers.push(t);` sits directly before the unchanged
  `if (FUNCTION_WORDS.has(t)) continue;`. From the first role span on, a function word is a leftover unless an owner
  already covered it by position. Owners: the role's determiner (nounRole, typed into `quant`), the verb-group chain,
  consumed cues, or the new frame connectors.
- `FRAME_CONNECTORS` / `frameConnectors` (one closed table, one call site in `typeClause`). A connector is covered only
  when it is the exact word directly before the named role span, with only already-covered tokens between, and no
  punctuation between:
  - `to` before a recipient (GIVES, ROUTES_TO)
  - `by` before the F7 agent
  - `on`/`at` before a date
  - `and`/`or` before a topic (placement still checked by `listConnectors`)
  - `for` before a context span
  - `in` before a language status ("The session is in English")
  - the one F5 place-fragment tail: `for` + a closed generic event noun phrase as the whole rest of the clause
    ("Hall B for the meetup"; the event noun stays residue)

  I collected this list from every function-word discard in the full suite at `109ffb6`: 59 distinct (word, frame,
  relation, neighbour) contexts. Each licence above is one of those contexts that a correct post uses. No attack
  context was licensed.
- Comparator cues are connectors of their own span too. The cue search still types the comparator. A new check,
  `comparatorPlaced`, then requires every uncovered whole-word occurrence of the cue to sit directly before a value or
  date span, or directly after one for the postposed cues (`or more`, `or fewer`, `minimum`, `maximum`). Otherwise the
  clause HOLDs `comparator position`. Without this, "Registration closes on 13 March 2027 by." would type the same LE
  comparator as "Registration closes by 13 March 2027." This rule broke no existing test.
- The guard test `inv32 C guard` proves:
  - The FUNCTION_WORDS skip is preceded by the post-role leftover line, and `leftoverCheck` has no other FUNCTION_WORDS
    use apart from the unknown-word entity check.
  - `typeClause` never reads FUNCTION_WORDS and calls `frameConnectors` once.
  - `FRAME_CONNECTORS` is defined once.
  - `BE_BASE_COMPLEMENTS` and `NOMINAL_GAP_WORDS` are gone.

  The behavioural guard inserts every FUNCTION_WORDS word after the predicate and after the final role of six clean
  clauses (F6, F1, F8, F4, F8 route, F9). Each one HOLDs as the draft, as the only source and against itself. The one
  exception is a determiner directly before a role span: it is typed by nounRole and asserted distinct from the bare
  role both ways.

### D. Missing progressive forms (7 false HOLDs, RT32-R24..R30)

- `PROGRESSIVE_FORMS` (`verifier/src/tables.ts`) gains `contacting`, `calling`, `emailing`, `going to`,
  `taking over from`, `taking place in/at/on`, `running for` and `lasting`. Each maps to a listed synonym, multi-word
  forms whole, with no stemming. The verbGroup rule is unchanged: an -ing form only directly after a be-form, typed
  `PROGRESSIVE`.
- `going to` is ROUTES_TO only as the relation-verb span directly before a recipient span (a closed determiner may sit
  between, `TO_RECIPIENT_GAP`). Otherwise it HOLDs. An auxiliary `going to` in the verb-group zone before another
  predicate stays the FUTURE chain.
- For a progressive predicate, the fallback tense is read with the relation-verb span blanked. "Questions are going to
  Priya" is therefore PRESENT and stays distinct from "Questions will go to Priya" and "Questions are going to go to
  Priya" (both ways, invariants32).

### E. Natural adverbs rejected (6 false HOLDs, RT32-R47..R52)

- `currently`, `presently`, `actively` are a closed `ZONE_ADVERBS` set and are EVENT_VOCAB residue. In `verbGroup`
  they are valid only inside the verb-group zone (subject end to predicate start, outside role spans and
  prefix/condition ranges), at most once. Anywhere else (after the predicate, after the last role, before the subject,
  doubled, in a subjectless clause) the clause HOLDs `adverb position`. As residue each must match the source exactly:
  "Entry is currently free" never backs "Entry is free" and differs from "Entry is presently free" (both ways,
  invariants32).

### Guard-list lines (one each, as allowed)

The new coverage site
`covered.push(...frameConnectors(text, sc.list, covered, c.frame, relationId, roles.status));` was added as one line
to each of the four existing source-walk lists, directly after the round-31 `vg.chainCover` line:

- `verifier/test/invariants10.test.ts:44`
- `verifier/test/invariants24.test.ts:217`
- `verifier/test/invariants25.test.ts:167`
- `verifier/test/invariants26.test.ts:207`

Nothing else in an existing test or fixture changed. The inv10 `LEFTOVER_SKIPS` list still matches exactly: the new
leftover line has no `continue`, so it adds a HOLD path, not a skip.

## Risks and limits

- `FRAME_CONNECTORS` is closed. A correct post that uses a connector in a position the table does not list will HOLD
  `unparsed words: <word>`. Examples are "receives badges from the organiser" (already held, since `from` was never a
  function word) and "free with registration". Each new licence needs a word, a role, a relation and a test.
- The table licenses `on`/`at` before a date for every relation and `for` before any context span. Those positions are
  meaning-neutral today because the date and context slots are compared. A frame that ever gives "on"/"at" a meaning
  of its own needs its own row.
- Words in the verb-group zone that are neither chain words nor function words (EVENT_VOCAB such as "becomes", "now")
  are still compared residue, not grammar. "Entry becomes is free" CLEARs only against an identical source and HOLDs
  against "Entry is free" both ways.
- Rule A loses "Registration is open from/until DATE" when the extractor labels `open` as a relation (SAMPLE-31, C7).
  The status reading has no date slot yet.
- REDTEAM2's long-input test is about 15-25% slower alone (frameConnectors and comparatorPlaced each scan tokens
  against spans). It passed at 862.75 ms in the full parallel run on this memory-constrained host, so the margin to
  the 1000 ms limit is smaller than before. The pre-fix run on this host failed that test once from memory pressure.

## Not checked

- Live Nova extraction and production adapter offsets: all runs use the local deterministic core with stub spans.
- `tsc` type-check: Node runs the TypeScript directly with type stripping.
- AWS, AgentCore Gateway, network, the deployed publish gate.
- No independent red-team round has been run against this commit.
