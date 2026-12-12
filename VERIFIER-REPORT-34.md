# VERIFIER-REPORT-34 - fix round 33 (closes REDTEAM-33)

Date: 2026-12-12 IST. Branch `feat/verifier-core`, from `328ff57`. Nothing pushed.
`PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` were left untracked and untouched.
`REDTEAM-33.md` and `verifier/test/redteam33.test.ts` were already committed in `328ff57` and were not edited.
No existing test or fixture was edited, and no guard-list line was needed (no new consume site in `typeClause`).

## Commits

| Commit | What |
|---|---|
| `0b3019c` | fix: `verifier/src/pipeline.ts`, `verifier/src/types.ts`, `verifier/src/verify.ts` |
| `2da393d` | test: `verifier/test/invariants33.test.ts` (76 tests) |
| this commit | this report |

## Result against the pass bar

Run from `verifier/` on Node v22.23.2: `node --test 'test/*.test.ts'`

```text
# tests 5029; pass 4922; fail 107; cancelled 0; skipped 0; todo 0
# REDTEAM33 attacks=72 falseCLEAR=0
# REDTEAM33 correct=50 falseHOLD=0 rate=0.0%
# REDTEAM23 attacks=60 falseCLEAR=5   (the 5 ruled hedge cases RT23-E19..E23)
```

Before this round (same command at `328ff57`, this host): 4953 tests, 4833 pass, 120 fail. That is the 101 known
failures, the 18 RT33 false CLEARs, and the timing test `red-team-2 long input stays below one second` (1280.98 ms
under host memory pressure in that run; see Timing).

| Bar | Result |
|---|---|
| 0 false CLEAR in redteam33 and every other suite, apart from the 5 ruled RT23 hedge cases | Met. Every `falseCLEAR=` aggregate is 0 except `REDTEAM23 attacks=60 falseCLEAR=5`. The only `FALSE CLEAR` messages in the run are RT23-E19..E23. |
| redteam33 correct posts held at most 2 of 50 | Met: 0 of 50 held, including all 20 natural-connector posts R01..R20. All 72 attacks HOLD. |
| The 101 known failures may not grow except for named, stricter-only additions | 101 + 6 = 107. Compared by test name (`comm`) with the `328ff57` run: all 18 RT33 failures fixed, none of the 101 fixed or changed, 6 new failures, each named below. Every one is stricter-only: 5 are a HOLD where there was a CLEAR, 1 is the same HOLD with a different reason. |
| No existing test edited except one consume-site line per guard list | Met. No existing test was edited at all. |

### The six new failures

All six come from rule A (no pre-role discard). No new failure comes from rule B.

1. `realistic correct RT-C28 expects CLEAR` (`verifier/test/redteam.test.ts:401`),
2. `inv22 fragment CLEARs: The college workshop starts at 11 AM.` and
3. `inv22 fragment CLEARs: The college workshop starts at 11 AM!` (`verifier/test/invariants22.test.ts:79`).
   These three share one clause. The fixture labels the subject `the workshop`, which does not occur in the text, so the
   span check leaves the subject implied (`THIS_EVENT`). Before this round the fact was "THIS_EVENT starts at 11 AM",
   with `college workshop` as compared residue and the leading `The` dropped as a pre-role function word. Now `The`
   has no owner: no role span, connector or validated zone covers it. The clause HOLDs `unparsed words: the`. Owning it
   would need a new rule that lets a determiner open an untyped noun phrase, which is the shape of the RT33-A prefix
   class. It would CLEAR again once the extractor's subject span covers `The college workshop`.
4. `realistic correct RT-C18 expects CLEAR` (`verifier/test/redteam.test.ts:351`) and
5. `inv32 B controls: ...` (`verifier/test/invariants32.test.ts:115`, the line
   `self("The update installs when registration is open.")`; the other assertions in that test pass).
   The only role spans are `registration` and `open`, both inside the condition. The main clause, `The update
   installs`, is untyped residue, and its `The` was the dropped pre-role word. It now HOLDs `unparsed words: the`.
   This is the same reasoning as 1-3. Against a different source the post HOLDed before too, so no protection is lost.
6. `inv18 topics: an and/or outside every topic gap fails closed` (`verifier/test/invariants18.test.ts:135`).
   "And the summit covers Kiro or Bedrock." still HOLDs both ways. The reason is now `unparsed words: and` instead of
   `mixed and/or`, because the leftover check runs before `listConnectors` and the leading `And` is no longer
   discarded. The test's own `both(stray, plain, "HOLD")` assertion is unchanged in outcome.

### Per-suite counts that changed (tests / pass / fail, each file run alone)

| Suite | Before (`328ff57`) | After |
|---|---|---|
| `redteam33.test.ts` | 123 / 105 / 18 | 123 / 123 / 0 |
| `redteam.test.ts` | 85 / 80 / 5 | 85 / 78 / 7 (new failures 1, 4) |
| `invariants18.test.ts` | 12 / 12 / 0 | 12 / 11 / 1 (new failure 6) |
| `invariants22.test.ts` | 164 / 164 / 0 | 164 / 162 / 2 (new failures 2, 3) |
| `invariants32.test.ts` | 75 / 75 / 0 | 75 / 74 / 1 (new failure 5) |
| `invariants33.test.ts` | (new) | 76 / 76 / 0 |

All other suites have the same failing names as at `328ff57`. That includes the four source-walk guards (10, 24, 25, 26)
and the round-32 `inv32 C guard`, all passing.

## Causes and changes

### A. Function words before the first role were discarded (10 false CLEARs, RT33-A01..A10)

Cause: `leftoverCheck` treated an uncovered function word before the first role span as sentence grammar and skipped
it, so "By Asha replaces Meena" typed the same as "Asha replaces Meena".

Change:

- `typeClause` now calls `leftoverCheck(..., policy, 0)`. With `preRoleEnd` 0 the existing line
  `if (FUNCTION_WORDS.has(t) && tk.end > preRoleEnd) leftovers.push(t);` fires for every uncovered function word, so
  the skip after it never discards one, in any position (prefix, between roles, tail). The round-32 line and default
  are kept as they were, so the round-32 source guard still reads the same code. The new guard in invariants33 pins
  the explicit `0` at the one call site.
- A probe over the full suite at `328ff57` listed every pre-role function word that was being discarded: 833 distinct
  (word, clause) pairs. Apart from the five RT33 attack prefixes and eight other clauses, all of them were one shape:
  the link clause lead-in ("The slides link is on the event page", "The agenda link is https://..."). The eight are
  "Save the date, entry is free", "Join us, entry is free", "Tell us whether entry is free", "The organiser asks
  whether ...", "The organiser wonders whether ...", "And the summit covers ...", which their tests already expect
  to HOLD, plus RT-C28 and RT-C18, named above.
  Report prefixes, conditions and the invitation opener were already covered by their own grammars, and none of them
  appeared in the probe.
- The link lead-in is now one closed grammar inside `linkMaterial`, using the existing `covered.push(...lm.ranges)` site
  (no new consume site): `[the|a|an] MATERIAL/LINK+ (is|are) [on|in] [the|a|an] LINK`. It is owned only when it is the
  whole uncovered text before the link span and no other role ends before the link. The copula must agree with the
  head noun (`is` after a singular head, `are` after one ending in s). EVENT_VOCAB modifiers ("livestream") stay
  uncovered, compared residue. Any other token before a link ("By the slides link ...", "The slides link with is ...",
  "is at the event page", a doubled word) stays a leftover and HOLDs.

### B. A required connector could be missing (8 false CLEARs, RT33-A13..A18, B19..B20)

Cause: `frameConnectors` licensed a connector where present but never required one, so "Asha gives guides Priya",
"Meena is replaced Asha" and "Entry is free students" typed the same slots as their grammatical forms.

Change:

- `FRAME_CONNECTORS` is two-way. A row may name `at`, the one position where its connector is allowed, and `required`,
  meaning that position must carry it. One shared function, `connectorPosition`, decides the position for both the
  licence (`frameConnectors`) and the requirement (`connectorContract`), so a connector is allowed exactly where it is
  required:
  - `to` before a GIVES recipient that follows the object (`postObject`). The double object "gives Priya guides" takes
    no connector, and "gives to Priya guides" is no longer licensed.
  - `to` before a ROUTES_TO recipient after the verb (`postVerb`), unless the verb span already ends in `to`
    ("go to Priya", "going to Priya"). "Questions go Priya" and "go to to Priya" HOLD.
  - `by` before the F7 agent after the verb (`postVerb`), all tenses.
  - `for` before a context span after the predicate (`postPredicate`) whose own first word is not a context lead word
    (`for, in, at, on, with, during, ..., as, to, near, beside`). "free in Hall B" leads itself; "free for in Hall B"
    is not licensed.
  - `on`/`at` before a date, `and`/`or` before topics, and `in` before a language status stay optional and
    position-free, as in round 32.
- `connectorContract` (one call in `typeClause`, after `frameConnectors`, before `leftoverCheck`) reads the coverage
  only and covers nothing. A required position whose connector is missing or wrong HOLDs `missing connector: <word>`.
  A role inside a validated condition or report prefix belongs to that grammar and has no frame requirement
  ("Entry becomes free when the student card is shown" stays CLEAR).
- The connectors are a compared slot, `Slots.connectors` ("role:word", sorted), checked in `diffSlots` as `connector`.
  Only optional connectors enter it. A required connector is fixed by the frame and role order, which are already
  typed, so comparing it would break the tested active/passive paraphrase ("Meena is replaced by Asha" backs "Asha
  replaces Meena", RT30-R25..R32, inv30). Its exact word is enforced by the contract instead. So "starts at 9:30"
  carries `date:at` and is distinct, in both directions, from any typed form with another connector or none.

### invariants33.test.ts (76 tests, both directions)

- Every FUNCTION_WORDS word inserted as the first token, between two roles and after the last role of four clean
  clauses (F6, F1, F9, F8) HOLDs as the draft, as the only source and against itself. The exceptions are words a typed
  slot owns: a determiner before a role is typed into `quant`, and verb-group words such as `being` are typed into
  `verbGroup`. Each of those must differ from the bare clause both ways. The one fold allowed is noted under Risks.
- 21 sentence-initial words before a link lead-in, plus 8 malformed lead-ins, each HOLD both ways. Five correct link
  shapes CLEAR.
- 8 missing-connector pairs (gives/gave, go, is/was/has been replaced, free + context) HOLD both ways with the reason
  `missing connector: to|by|for`. 7 misplaced-connector pairs HOLD both ways. The controls cover carried and required
  connectors, the passive/active paraphrase in both directions, and a context inside a condition.
- The optional connector is in the slot (`date:at`) and required ones are not.
- Source guards: one `leftoverCheck` call, with `0`; the round-32 leftover line still directly precedes the only
  FUNCTION_WORDS skip, and no other early exit can take a function word (FUNCTION_WORDS and EVENT_VOCAB share no word);
  the link lead-in is pushed only through `linkMaterial`'s ranges; one `connectorContract` call between
  `frameConnectors` and `leftoverCheck`; licence and requirement share `connectorPosition`; the four required rows are
  in the table; `verify.ts` compares `connector`.
- Run against the pre-fix code (`328ff57`), invariants33 fails 33 of 76. Pre-fix, sentence-initial `of`, `with`,
  `as`, `but`, `it`, `we`, `us`, `you`, `there`, `here`, `and`, `or` and `on` were also dropped, beyond the five
  prefixes REDTEAM-33 used.

## Timing

`red-team-2 long input stays below one second` (`verifier/test/redteam2.test.ts:290`):

| Run | `328ff57` | after |
|---|---|---|
| file alone, three runs (test duration_ms) | 212.8 / 215.4 / 215.4 | 213.6 / 207.5 / 207.2 / 213.7 |
| full parallel suite | 1280.98 (fail, host memory pressure) | 851.84 (elapsedMs), pass |

This host was under memory pressure (about 2.8 GB free), so the full-run numbers swing by several hundred ms between
runs: an intermediate full run of the fix measured 984.86 ms. Run alone, the fix is no slower. The first version was
about 6% slower alone (225-244 ms) because `connectorContract` re-tokenised the clause; it now reuses `typeClause`'s
token list. The new scans are linear in tokens times role spans, the same order as `frameConnectors`. RT3 and RT4
long inputs: 455.87 ms and 344.95 ms in the final full run.

## Risks and limits

- **A subject's plain article is typed but not compared.** This is the pre-existing REDTEAM4 fold: `nounRole` owns the
  determiner and only strong quantifiers enter `quant` for subjects. So "The Asha replaces Meena" and "This Asha
  replaces Meena" still CLEAR against "Asha replaces Meena". The word is owned, not discarded, so it is outside rule
  A, but it is a seam a red team can probe. Changing it would split "The workshop" from "workshop" across many correct
  posts, so it was left for a ruling.
- The link lead-in grammar is closed. A correct link post shaped differently ("Slides: https://...", "The link for the
  slides is ...", "The slides link was on ...") now HOLDs `unparsed words`. Each new shape needs its own grammar row
  and test.
- Correct posts whose subject span the extractor did not label (RT-C28 style) now HOLD on the leading determiner.
  With live Nova spans this needs the extractor to cover the whole noun phrase.
- `postPredicate` exempts context spans that start with a lead word, including `as`, `to`, `near` and `beside`. Those
  spans are compared exactly, so the exemption only allows a clause to match itself.
- `Slots.connectors` also takes part in marked-correction retirement (`correctedValue` uses `diffSlots`). A marked newer
  fact that differs from an older one only in an optional connector now retires the older fact. No test covers that
  case.

## Not checked

- Live Nova extraction and production adapter offsets: all runs use the local deterministic core with stub spans.
- `tsc` type-check: Node runs the TypeScript directly with type stripping.
- AWS, AgentCore Gateway, network, the deployed publish gate.
- No independent red-team round has been run against this commit.
