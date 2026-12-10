# VERIFIER-REPORT-9 - REDTEAM-8 fix round

Date: 2026-12-10 IST. Branch `feat/verifier-core` (local only, not pushed). Base `a019f54`.

## Commits

| Commit | What |
|---|---|
| `0814890` | `REDTEAM-8.md` and `verifier/test/redteam8.test.ts` committed unchanged |
| `e197535` | The five invariant fixes (`verifier/src/pipeline.ts`, `verifier/src/verify.ts`) |
| `4d3cde6` | `verifier/test/invariants8.test.ts`: 14 design-level probes not in the red-team corpus |

No `redteam*.test.ts` file was edited. **No fixture changed**: `test/fixtures.ts`, `test/sample.ts`, `test/build.ts` and every earlier test file are byte-identical to `a019f54`.

## Command and result

From `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier`, Node v22.23.2, no npm, no network:

```text
node --test test/*.test.ts
# tests 1269; pass 1254; fail 15
```

All 15 failures are realistic-post false HOLDs counted below; no attack, named case, control, fuzz or invariant test fails.

| Suite | False CLEAR | False HOLD | Bar | Before (a019f54) |
|---|---|---|---|---|
| REDTEAM-8 | 0 / 70 | 0 / 46 (0 / 21 decorated, 0 / 25 plain) | <= 4/46 | 12 false CLEAR, 1/46 |
| REDTEAM-7 | 0 / 91 | 2 / 50 | <= 5/50 | 0, 2/50 |
| REDTEAM-6 | 0 / 65 | 3 / 44 | <= 4/44 | 0, 3/44 |
| REDTEAM-5 | 0 / 60 | 0 / 44 | <= 4/44 | 0, 0/44 |
| REDTEAM-4 | 0 / 66 | 2 / 45 | <= 4/45 | 0, 2/45 |
| REDTEAM-3 | 0 / 72 | 4 / 48 | <= 4/48 | 0, 4/48 |
| REDTEAM-2 | 0 / 65 | 1 / 42 | <= 4/42 | 0, 1/42 |
| REDTEAM-1 | 0 / 52 | 3 / 32 | <= 3/32 | 0, 2/32 |
| SAMPLE | - | 0 / 32 | <= 3/32 | 0/32 |
| FUZZ | 0 / 18 | - | 0 | 0 |
| KINDS | 0 / 18 | controls 8/8 CLEAR | 0 | 0 |
| invariants8 (new) | 11/11 HOLD for the intended reason | 3/3 CLEAR | - | - |

The 15 remaining false HOLDs: RT-C09, RT-C16, RT-C22, RT2-C42, RT3-C09, RT3-C16, RT3-C22, RT3-C31, RT4-C40, RT4-C42, RT6-X17, RT6-X18, RT6-X24, RT7-X27, RT7-X28. Fourteen are the ones documented in VERIFIER-REPORT-8. **RT-C16 is new**: `Read the release notes or join the meetup in Hall A.` now HOLDs with `unparsed words: join`, because "join" is an imperative inside a clause that has its own subject ("the meetup"). That is invariant 4 working as specified; it puts REDTEAM-1 exactly at its bar (3/32). REDTEAM-3 stays exactly at its bar (4/48).

## Invariants, with file:line

### 1. No hashtag inside a clause
- `verifier/src/pipeline.ts:312` `HASH_CH` matches `#`, full-width `＃` (U+FF03) and small `﹟` (U+FE5F).
- `verifier/src/pipeline.ts:934` any hash sign in the clause text outside the LINK span HOLDs `hashtag in clause`. This covers every bound role (subject, object, value, ...) and uncovered clause text alike.
- `verifier/src/pipeline.ts:935-937` a hash sign inside the LINK span is allowed only when the whole span is one http(s) URL (`isHttpUrl`, `verifier/src/pipeline.ts:315`). A plain material location such as `page #devday` HOLDs.
- Approved hashtags stay edge-gap decoration only (`lexGap`, unchanged).
- Closes RT8-A22, A23, A24.

### 2. Sentence force from raw token order, both sides
- `verifier/src/pipeline.ts:603-626` `invertedAux` no longer deletes role-span tokens first. A token can be an auxiliary if it is outside every role span or inside the relation-verb span (`:605`), so `Has` in `Has Hall A 80 seats` is read as an auxiliary.
- Anchor (`:611-618`): the subject span, the object span on the F7 passive, or, with an implied subject, the first content token. **Any** auxiliary before the anchor marks a question (`:619`), not just the first token or the token next to the subject. So `Please can all participants ...` is caught: `can` comes before the whole noun phrase `all participants`.
- Report-frame prefixes (`X confirmed that ...`) are exempt via `floor` (`:943`).
- `verifier/src/pipeline.ts:644` subject/verb order: on every frame except F7, a relation verb before the subject fails frame order (`slot subject`).
- Source side: `typeClause` types draft and source clauses the same way, so an interrogative source clause HOLDs and backs nothing (RT8-D01, D02).
- Closes RT8-B12, B13, B18, D01.

### 3. Tag questions after the final role
- `verifier/src/pipeline.ts:620-622` any auxiliary after the end of the last role span HOLDs (`does it`, `is it`, `isn't it`, `has it`, `do they`, `can they`). `INVERTING_AUX` (`:584`) now accepts both `n't` and `n’t`.
- `verifier/src/pipeline.ts:588`, `:623-624`: closed tag words (`right, correct, yes, yeah, no, ok, okay, eh, true, innit`) after a comma that follows the last role HOLD.
- A code-derived `when/who/which` condition is excluded only up to the first comma after it (`:942`), so `Entry is free when registration is open` stays CLEAR and a tag after the condition is still read.
- Closes RT8-B21, B22.

### 4. Framing/CTA words are residue inside a fact clause
- `verifier/src/pipeline.ts:833-841` the global `FRAMING_WORDS` discard is gone. An uncovered framing word in a fact clause is a leftover and HOLDs (`unparsed words: join`).
- One exception, `verifier/src/pipeline.ts:840` and `:1111`: in an implied-subject clause (F4/F5/F10/F11/F12 with no subject span), framing words before the first role span are allowed. That is the spec's invitation frame (`Join us in Hall B on 13 March 2027`, named CLEAR cases TN4, T12, T14 and SAMPLE-16, SAMPLE-20). A clause with its own subject never gets the exception, so `Join us, entry is free` HOLDs.
- Fully separate framing clauses (`Join us!`) still take the unchanged `isFraming` path.
- Closes RT8-C09, C10, C11.

### 5. Collision-free lifecycle identity
- `verifier/src/verify.ts:294` `tupleKey = JSON.stringify([...parts])`.
- `verifier/src/verify.ts:295` taint keys and `:316` source keys both use it. All 14 `taintKey(`/`srcKey(` call sites (counts, duplicate taint, `byKey` lookup, supersedes edges, retirement at `:401`) go through these two functions.
- `verifier/src/verify.ts:149` residue comparison uses `JSON.stringify` instead of `join("|")`.
- Closes RT8-P25. `invariants8` adds a retirement-edge collision (event `E|a`, source `b` vs event `E`, source `a|b`). It was checked to fail on the old `verify.ts` and pass on the new one.

## Remaining risks

- The auxiliary-before-anchor rule is broad on purpose. A declarative that fronts an auxiliary-spelled word that is outside every role span will HOLD. None of the 383 realistic posts do this.
- Any auxiliary after the last role HOLDs (for example `..., as it was`). This is fail-closed by design.
- The condition exemption runs up to the first comma. An auxiliary inside a `when ...` phrase before that comma is not read as force. The condition phrase is still a compared context, so it must match the source exactly.
- The invitation exception lets imperative framing sit in front of an implied-subject place, date, topic or link role (`Join us at Hall B`). Its fact content is the event's own place or date. A negated CTA is still counted by the negation check.
- REDTEAM-1 (3/32) and REDTEAM-3 (4/48) are exactly at their false-HOLD bars, so any further strictness there needs a matching relief.
- Not checked: live Nova extraction, production adapter offsets, AWS and network paths. All results use exact fixture offsets.
