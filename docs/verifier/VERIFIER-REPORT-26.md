# VERIFIER-REPORT-26 - fix round 25 against REDTEAM-25

Date: 2026-12-11 IST. Branch `feat/verifier-core`, started from `e955a23`. Node v22.23.2. Nothing pushed. `PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` were not touched.

## Commits

| Commit | What |
|---|---|
| `442ee7e` | `REDTEAM-25.md` and `verifier/test/redteam25.test.ts`, committed exactly as received |
| `a2e1f66` | Fix in `verifier/src/pipeline.ts` (55 lines added, 2 changed) |
| `b8897c5` | `verifier/test/invariants25.test.ts` (9 tests) |
| this commit | this report |

No existing test or fixture was edited. No consume site was added, so the allowed `CONSUME_SITES` row was not used.

## Fixes (each an invariant, both directions)

Draft and source clauses share `typeClause`, so every gate below HOLDs a draft and quarantines the same text in a source.

1. **Untyped delimiters HOLD (RT25-B03, B04, B08, B10, B31, B32, B33).** `tokensOf` still trims edge brackets for word coverage, but a new gate, `untypedDelimiter`, runs before `leftoverCheck` and reads every `( ) [ ] { }` outside a validated link span. The only frame that types brackets is F3 `SUBJ ( VALUE UNIT )`. It requires exactly one `(` as the whole gap between the subject span and the value span, exactly one `)` as the whole tail, no other role, and no bracket in the subject or value. Any other bracket anywhere HOLDs with `untyped delimiter`. This covers non-command forms too, such as `Hall A holds (80 seats)`, `(Hall A) holds 80 seats`, `Hall A (holds 80 seats)` and `Hall A holds 80 seats (today)`.
2. **Bracketed command (same IDs).** `vocativeCommand` also accepts `BRACKET_COMMAND_GAP = /^\s*[([{]+\s*$/` as the subject-to-verb gap. An explicit subject, then opening brackets at any nesting depth, then a base-form relation verb gives `vocative command` in verb and status frames (`Entry ((be free))`, `Asha (((replace Meena)))`).
3. **Terminator rule outside validated declared-proper spans (RT25-R06..R09).** Before the `INTERNAL_TERMINATOR` gate, `maskDeclaredProper` masks an entity-role span (subject, object, recipient, topics) with same-length filler only when its text is exactly the declared `properForms` value of an alias with one id, and the form does not end in a terminator. The link span stays excluded as before. Every other period keeps the fail-closed HOLD: an undeclared `Dr. Asha`, a configured alias with no declared form (`St. Ravi`), a case variant (`dr. Asha`), a title outside the role span, and `Dr. Asha. Replace Meena.` / `Dr. Asha replaces Meena. Hold 80 seats.` all still HOLD with `sentence terminator in clause`.

The question-mark and hashtag gates still read the unmasked text.

## invariants25 tests

`verifier/test/invariants25.test.ts` has 9 tests. They cover bracketed commands as the draft and as the source, untyped brackets as the draft and as the source, F3 still CLEARing both ways, six malformed F3 forms HOLDing both ways, declared-proper periods CLEARing as subject and object, and undeclared, case-variant or outside-span periods HOLDing both ways. A source-scan guard checks that the consume-site list is unchanged from round 24, that the delimiter gate sits after the command gate and before `leftoverCheck`, that the terminator gate reads the masked text, that each helper has one definition and one use, and that the bracket regexes and the F3-only rule are pinned. Against the pre-fix `pipeline.ts`, 6 of the 9 fail. The 3 that pass there are the F3-kept test and two HOLD-preservation tests, which is expected.

## Results: `node --test test/*.test.ts`, Node 22

Totals: **3672 tests, 3590 pass, 82 fail.** The baseline was 3663 / 3570 / 93 (82 known plus 11 RT25 findings). The new failing set equals the baseline minus the 11 RT25 findings. No test newly fails.

The counts come from each suite's aggregate log line. In RT6 and RT7 the log prints decorated and realistic false HOLDs on separate lines, while the files have 3 and 2 failing tests. Both are unchanged from the baseline.

| Suite | False CLEAR | False HOLD | Failing tests |
|---|---|---|---|
| RT1 (redteam) | 0/52 | 5/32 (bar 5) | 5 |
| RT2 | 0/65 | 1/42 | 1 |
| RT3 | 0/72 | 5/48 | 5 |
| RT4 | 0/66 | 2/45 | 2 |
| RT5 | 0/60 | 0/44 | 0 |
| RT6 | 0/65 | 3/44 realistic, 3/24 decorated | 3 |
| RT7 | 0/91 | 2/50 realistic, 2/28 decorated | 2 |
| RT8 | 0/70 | 0/46, 0/21 decorated | 0 |
| RT9 | 0/69 | 0/45, 0/20 CTA | 0 |
| RT10 | 0/101 | 9/45 | 9 |
| RT11 | 0/68 | 13/45 | 13 |
| RT12 | 0/88 | 8/45 | 8 |
| RT13 | 0/76 | 9/45 | 9 |
| RT14 | 0/54 | 9/45 | 9 |
| RT15 | 0/61 | 3/45 | 3 |
| RT16 | 0/60 | 3/50 | 3 |
| RT17 | 0/51 | 0/50 | 0 |
| RT18 | 0/52 | 2/50 | 2 |
| RT19 | 0/58 | 0/50 | 0 |
| RT20 | 0/66 | 0/50 | 0 |
| RT21 | 0/68 | 0/50 | 0 |
| RT22 | 0/60 | 0/50 | 0 |
| RT23 | 5/60 (RT23-E19..E23, ruled) | 0/50 | 5 |
| RT24 | 0/60 | 3/50 (RT24-R05..R07 apposition, ruled) | 3 |
| **RT25** | **0/65** (was 7) | **0/50** (was 4) | **0** (was 11) |

Every other file passes in full: adversarial 71, clear 54, declared-policy 69, fuzz_spans 26, invariants 24, invariants6-25, kinds 28, named 76, provenance 13, smoke 6.

Bar check: there are 0 false CLEARs in every suite except the 5 ruled RT23 failures, RT25 false HOLD is 0/50, total failing is 82 (at most 82), and no suite got worse.

## Risks

- Any bracket outside F3 and outside a link span now HOLDs. Real posts with a parenthetical aside such as `Hall A holds 80 seats (ground floor)` or `(UTC)` HOLD until a frame types them. No correct post in any existing suite changed verdict because of this gate.
- The mask trusts the exact declared `properForms` string. A declared form such as `Dr. Asha` is a policy decision, and an admin could declare a form with an internal `.` followed by command text. The mask only skips forms that end in a terminator.
- Word classes are still fixed lists, not a grammar. Live Nova extraction, production span offsets, `tsc`, AWS and AgentCore Gateway were not tested.
- These tests are self-written. A fresh red team should probe brackets inside other roles (context, date, link-adjacent) and titled aliases in topic lists.
