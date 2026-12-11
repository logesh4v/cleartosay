# VERIFIER-REPORT-23 - fix round 22 against REDTEAM-22

Date: 2026-12-11 IST. Branch `feat/verifier-core`, started from `3f98b4d`. Nothing pushed. `PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` were not touched. No `redteam*.test.ts` file and no shared fixture was edited.

## Result

All 7 REDTEAM-22 false CLEARs and both false HOLDs are closed: RT22 60/60 attacks HOLD and 0/50 correct posts HOLD. Every suite has 0 false CLEAR.

**One bar is not met.** RT1 goes from 3/32 to 5/32 false HOLD, so total failures are 74 against a bar of 72. The two new holds are commands that the brief's invariant requires to HOLD:

- RT-C04 `Use Hall A or Hall B for the meetup.` (F5, no subject; reason `implied subject shape`)
- RT-C10 `Choose Python or TypeScript for the club workshop.` (F10, no subject; reason `implied subject shape`)

Both open with a verb form and have no explicit subject, the same class as RT22-A08 `Move to Hall B.`. Before this round they CLEARed only because `use` sat in EVENT_VOCAB and `choose` was swallowed by the implied-subject leftover exemption. Any rule that CLEARs `Use Hall A` would also CLEAR `Move to Hall B` or `Book Hall B` unless it lists allowed command verbs, which is the list pattern the brief rules out. They were not exempted. This needs a ruling (see the last section).

## Commits

| sha | content |
|---|---|
| `dfe619d` | `REDTEAM-22.md` and `verifier/test/redteam22.test.ts`, exactly as written by the red team |
| `95e6a88` | fix: `verifier/src/pipeline.ts`, `verifier/src/parse.ts`, `verifier/src/verify.ts`, plus the source-walk table in `verifier/test/invariants10.test.ts` |
| `57e75b4` | `verifier/test/invariants22.test.ts` (163 tests) |
| this report | `VERIFIER-REPORT-23.md` |

## Commands and counts

Run from `verifier/` on Node v22.23.2: `node --test test/*.test.ts`

```text
before (dfe619d, RT22 added): tests 3123; pass 3042; fail 81
after  (57e75b4):             tests 3286; pass 3212; fail 74
```

The 74 failures are the 72 known (71 plus ruled RT3-C25) and RT-C04 and RT-C10. Compared to the baseline failure list, 9 failures went away (RT22-A03..A08, E33, R27, R28) and those 2 were added. Nothing else changed.

Load note: under host load (load average about 20), `red-team-2/3/4 long input stays below one second` failed on two of four full runs, taking 1.1 to 1.4 s. All three pass when run alone (`--test-name-pattern="long input"`), and they passed on the final full run. The changed code is not on their path: they use F9 with an explicit subject, and `impliedFragment` runs only for implied subjects.

| suite | false CLEAR | false HOLD |
|---|---|---|
| RT22 | 0/60 | 0/50 (bar 1) |
| RT21 | 0/68 | 0/50 |
| RT20 | 0/66 | 0/50 |
| RT19 | 0/58 | 0/50 |
| RT18 | 0/52 | 2/50 |
| RT17 | 0/51 | 0/50 |
| RT16 | 0/60 | 3/50 |
| RT15 | 0/61 | 3/45 |
| RT14 | 0/54 | 9/45 |
| RT13 | 0/76 | 9/45 |
| RT12 | 0/88 | 8/45 |
| RT11 | 0/68 | 13/45 |
| RT10 | 0/101 | 9/45 |
| RT9 | 0/69 | 0/45 |
| RT8 | 0/70 | 0/46 |
| RT7 | 0/91 | 2/50 |
| RT6 | 0/65 | 3/44 |
| RT5 | 0/60 | 0/44 |
| RT4 | 0/66 | 2/45 |
| RT3 | 0/72 | 5/48, including ruled C25 |
| RT2 | 0/65 | 1/42 |
| RT1 | 0/52 | **5/32 (bar 3): C04, C10 new; C09, C16, C22 known** |
| declared-policy | 69/69 subtests pass | - |
| invariants22 | 163/163 pass | - |

The other suites (named, SAMPLE, FUZZ/KINDS, invariants*) all pass, except the known failures listed in REPORT-22.

## What changed

### 1. Implied subject only through a closed fragment grammar

`impliedFragment` at `verifier/src/pipeline.ts:866`, grammar tables at `:850-865`, called once in `typeClause` at `verifier/src/pipeline.ts:1653-1654`.

When a clause has no subject span, the function rewrites the clause as a symbol sequence: role spans become `<date>`, `<object>`, `<topics>`, `<link>`, `<value>`, `<status>` or `<context>`, and every other word stays as itself. That whole sequence must match the frame's closed regex in `IMPLIED_FRAGMENT` (`:855`):

- F4: optional `Join us`, optional `on`/`at`, then `<date>`, then optional `<context>`
- F5: optional `Join us`, optional `in`/`at`, then `<object>`, then optional `for the meetup|event|workshop|session`
- F10: a topic list joined by `and` or `or`
- F11: `the|a [material] link|slides|recording is|are [on|in] [the] <link>`
- F12: a bare `<date>`, `<status>`, or `<value> [of seats]`

A relation-verb span is allowed only as the frame's own preposition (`IMPLIED_PREPOSITIONS`, `:850`). Any other relation-verb span counts as a verb form. A verb form with no subject before it returns `imperative` (`:906`). Every other shape that does not match returns `implied subject shape` (`:914`). This is a positive grammar, so an unlisted verb such as `Relocate`, `Book`, `Use` or `Meet` HOLDs without being named anywhere.

The one subject form the grammar accepts is a generic event noun phrase written before the verb: a closed determiner, closed modifiers and a closed event head (`EVENT_NP_*`, `:863-865`). It keeps RT-C28 `The college workshop starts at 11 AM.` declarative. Its modifier words stay uncovered and are still compared as residue.

`typeClause` is used for draft and source clauses alike, so a command in an approved source never becomes a fact and supports nothing. The call sits after the value and date grammars, so named reasons such as W2/W4 `relative number` still come first. It runs before the comparator, leftover check and fact construction.

### 2. Blanket leftover exemption removed

`leftoverCheck` no longer takes `invitationEnd` (old `pipeline.ts:1641-1642` and the skip at old `:1359`). The only implied-subject words it now accepts are the two `Join us` tokens, and only after `impliedFragment` has parsed the whole clause (`verifier/src/pipeline.ts:1735`). `See you in Hall B`, `Please join us in Hall B`, `Come join us in Hall B` and `Join us all in Hall B` now HOLD.

`verifier/test/invariants10.test.ts:37-39` registers the new covered site in place of the removed skip. That file is the round-10 source-walk table, not a red-team test or fixture.

### 3. Strict two-bound money range

`parseMoneyRange` at `verifier/src/parse.ts:434-466`. The surface must be exactly `CUR LOW-[CUR]HIGH` (`EUR 20-30`, `£20-£30`, `₹500-800`, `A$20-A$30`) or `LOW-HIGH CUR` (`20-30 euros`), using the existing INR/USD/CAD/AUD/EUR/GBP marker tables. If a second marker appears, it must be the same written marker as the first. Both bounds go through `parseStrictDigits`, and high must be greater than low.

Pipeline use: `verifier/src/pipeline.ts:1608-1611` (`num`, `numHigh`, `unit`), `:1661-1662` (comparator `RANGE`; a second comparator cue such as `at least EUR 20-30` HOLDs). Comparison: `verifier/src/verify.ts:146` now treats `numberHigh` as part of the number, so `EUR 20-30` does not match `EUR 20-35`. Mixed currency, descending or equal bounds, duplicated markers (`EUR EUR 20-30`, `€20-€30 euros`), malformed decimals, split digits, a leading zero, three bounds and a glued word code all HOLD.

### 4. Tests: `verifier/test/invariants22.test.ts`

- 12 commands (start, begin, end, finish, cover, move, book, relocate, close, cancel, `Please join us`, `See you`), each with `.` and `!`. Each is tested as a draft against a declarative source, as a declarative draft against the command as source, and as a command on both sides. Each has a safe declarative twin that CLEARs.
- 7 fragment forms that CLEAR (bare date, `On <date>`, `Join us on <date>`, bare place, `Join us in Hall B`, `Hall B for the meetup`, the event-noun-phrase subject), plus 6 unparsed prefixes that HOLD, each with `.` and `!`.
- A source scan checks the following. The implied marker is read only in `checkSpans`, and `checkSpans` has one caller. `typeClause` calls `impliedFragment` exactly once, gated on `sc.implied`, and the failure HOLDs. The call comes before `leftoverCheck` and before `kind: "fact"`. `THIS_EVENT` appears only at the two known subject defaults. `invitationEnd` is gone, and each of F4, F5, F10, F11 and F12 has a grammar with no catch-all.
- Money: 15 range forms CLEAR against themselves, plus equivalent written forms (`EUR 20-30` matches `€20-€30`, `£20-£30` matches `20-30 pounds`). 16 malformed forms HOLD. A different bound, currency or single amount HOLDs in both directions, and so does a range with a comparator.

Against pre-fix code (`dfe619d`), the command, unparsed-prefix, source-scan and range-CLEAR tests fail, so they test the change. The malformed-range HOLD controls already held there and guard against widening.

## Risks

- RT1 is 5/32 (bar 3), as described above.
- The fragment grammar is closed. An implied-subject post shape the grammar does not list (for example `Saturday 13 March 2027 in Hall B`, or a topic list with an intro word) now HOLDs. No suite lost a correct post this way except C04 and C10.
- The event-noun-phrase subject lets the closed modifiers `college`, `community` and `club` pass. Those words stay compared as residue, so they narrow a match but never widen it.
- The money range accepts `-` and en dash only. `EUR 20 to 30` and `between EUR 20 and 30` still HOLD.
- Live Nova span output, AWS and `tsc` were not run. All cases use stub spans.

## Ruling needed

Recommendation: rule RT-C04 and RT-C10 correctly held, the way RT3-C25 was ruled, and set the RT1 bar to 5/32 and the total bar to 74. They are commands with no subject. CLEARing them would need a list of allowed command verbs, and the same rule would then let `Move to Hall B` through in both directions. The alternative is an exception for `use` and `choose`, which reopens the class REDTEAM-22 found.
