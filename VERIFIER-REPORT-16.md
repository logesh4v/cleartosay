# VERIFIER-REPORT-16 - fix round 15 against REDTEAM-15

Date: 2026-12-11 IST. Branch `feat/verifier-core`, started at `f69f13e`. Nothing pushed. The untracked `PROBE.md` was left alone.

## Result

All 50 REDTEAM-15 false CLEARs now HOLD (RT15 61/61 attacks held). RT15 false HOLD is 0/45. Every other suite has exactly the false HOLDs it had before this round, and no suite has a false CLEAR.

Command, from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier`, Node v22.23.2, no network:

```text
node --test test/*.test.ts
# tests 2231; pass 2213; fail 18; cancelled 0; skipped 0
```

Before this round the same command gave 2215 tests, 2147 pass, 68 fail (the 50 RT15 false CLEARs plus 18 known false HOLDs). The 18 failures now are the same 18 test names as the baseline's false HOLDs (compared by name with `comm`), and no new test fails. The 16 extra tests are the new `test/invariants15.test.ts`.

## Commits

| Commit | Content |
|---|---|
| `3d28810` | `REDTEAM-15.md` and `verifier/test/redteam15.test.ts`, added unchanged |
| `18b331e` | The fix: `verifier/src/pipeline.ts`, `verifier/src/tables.ts`, `verifier/src/verify.ts` |
| `046854c` | `verifier/test/invariants15.test.ts`: two-direction controls and the source-scan guard |
| (this report) | `VERIFIER-REPORT-16.md` |

No existing red-team test file or fixture was edited.

## The invariant

Every entity slot gets its compared identity from one function, `entityIdentity` (`verifier/src/pipeline.ts:212`). The slots are subject, object, recipient, the F5 location (venue ids such as `Hall 2B`) and each F10 topic item.

- A lower-cased key is used only to find alias candidates (policy keys are lower case) and to name the canonical entity id.
- The compared identity is `<alias id>|case:<exact surface>`. The function runs after `textUnsafe`, so the surface is already NFC and Latin-only, with no invisible code point. `GitHub`, `Github` and `GITHUB` are three identities, and so are `Hall 2B` and `Hall 2b`, `NASA` and `nasa`, `ẞeta` and `ßeta`.
- One case fold is allowed: the clause-initial capital (`Entry`, `The`) of a word in the closed identity table `CASE_FOLD_WORDS` (`verifier/src/tables.ts:348-353`). The fold applies to a capital first letter followed by lower case, so `ENTRY` is not folded. A clause start is the text start, or the start of the embedded clause after an accepted report prefix (`foldAt`).
- `CASE_FOLD_WORDS` holds the five role determiners plus `entry`, `registration`, `participants` and `guests`. These four are the only nouns any existing correct post needed. I found them by logging every clause-initial word that did not fold during a full run. `NOUN_NUMBER` is a grammar table and identity code never reads it. `class`, `news`, `status`, `campus`, `series`, `police`, `data`, `media`, `team`, `panel`, `jury`, `staff`, `guest` and `member` are deliberately absent, and a test asserts that.
- Currency and unit labels, time-zone labels, and URL scheme and host are value slots. Their own parsers in `parse.ts` fold them, and identity code does not touch them.

### Changes with file:line

- `verifier/src/pipeline.ts:189-235`: new `entityIdentity` and `entityScope`, with the invariant comment. `entityScope` returns the folded candidate key, which is the part before `|case:`.
- `verifier/src/pipeline.ts:171-186`: `resolveSubject` takes `atClauseStart` and gets its key from `entityIdentity` (`:180`). The generic-event check now reads the case-preserving folded surface (`:183`), so `The Workshop` (a name) is no longer mapped to this event the way `the workshop` is. The old `caseTag` was removed.
- `verifier/src/pipeline.ts` (old `:518-519`): `foldableWord`, which folded every `NOUN_NUMBER` key, was removed. The `spanReason` comment now points at `entityIdentity`.
- `verifier/src/pipeline.ts` (old `:1154-1161`): `nounCanon` was removed. It lower-cased objects and recipients and returned only the alias id.
- `verifier/src/pipeline.ts:1278-1280`: the subject's clause-start position is computed from its span, at the text start or at `foldAt`.
- `verifier/src/pipeline.ts:1474-1479`: object and recipient identities come from `entityIdentity`. An ambiguous alias HOLDs as before.
- `verifier/src/pipeline.ts:1501-1503`: F10 topic items come from `entityIdentity`. They were lower-cased before.
- `verifier/src/pipeline.ts:1538`: `correctsSame` (sibling correction) compares subjects by `entityScope`.
- `verifier/src/verify.ts:128`: `subjectMatch` uses `entityScope`. It decides candidate finding, conflict, retirement, cancellation and containment.
- `verifier/src/verify.ts:135`: `diffSlots` reports `subject` when the exact keys differ, so support still requires the exact-case identity.
- `verifier/src/verify.ts:301`: `taintKey` uses `entityScope`, so a taint covers every case variant.

### Why the scope uses the folded key

A finer identity on the lifecycle side would fail open. The first run without this change turned RT2-A60 and RT2-A61 into false CLEARs, because the correction `Updated: entry is free only for students` no longer retired `Entry is free` once `entry` and `Entry` had different keys. The folded `entityScope` is therefore used only where it can add a HOLD or retire a fact. Support itself compares the exact key.

## Tests added (`verifier/test/invariants15.test.ts`, 16 tests)

- `:44-56`: `Class`, `News` and `Data` as subject and as object. Each exact-case pair CLEARs, and the case variant HOLDs in both directions (lower-case draft against exact-case source, and the reverse).
- `:58-66`: `GitHub` against `github`, `Github` and `GITHUB`, in subject and object, both directions.
- `:68-74`: venue id `Hall 2B` against `Hall 2b` both ways, and `hall 2B` against `Hall 2B`.
- `:76-86`: recipient (`Asha gives badges to GitHub.`). It asserts that the frame CLEARs on the exact pair first, then that `GitHub`/`Github` and `Data`/`data` HOLD both ways.
- `:88-101`: sentence-initial common words still fold. `Entry` and `entry` match in both directions. `registration` after a report prefix matches `Registration`. `The workshop` and `the workshop` match in both directions, and `The Workshop` HOLDs.
- `:103-110`: the fold is clause-initial and first-capital only (`ENTRY` does not fold, and neither does a mid-sentence `Entry` or `Class`). Case variants share one `entityScope`.
- `:112-119`: a lower-case correction still retires an exact-case fact.
- `:133-177`: source scan. It checks that `nounCanon`, `caseTag` and `foldableWord` are gone. Every `subject`, `object` and `recipient` assignment in `typeClause` must match a closed allowlist of right-hand sides, all built from `entityIdentity` keys, `null`, or the link identity. Object, recipient, topic and subject keys must come from `entityIdentity` calls. No role surface may be lower-cased inside `typeClause`. `entityIdentity` must not reference `NOUN_NUMBER` or `CONDITION_NOUNS` and must use `CASE_FOLD_WORDS`. The 14 RT15 proper-name words must not be in `CASE_FOLD_WORDS`. `verify.ts` must use the exact subject in `diffSlots` and the folded scope in `subjectMatch` and `taintKey`.

Run against the pre-fix `f69f13e` sources, with stub exports so the file loads, 15 of the 16 tests fail. The retirement control passes on both versions, as it should.

## Per-suite numbers (full run, after fix)

| Suite | Attacks held | False CLEAR | False HOLD |
|---|---|---|---|
| RT1 (`redteam.test.ts`) | 52/52 | 0 | 3/32 (limit, unchanged) |
| RT2 | 65/65 | 0 | 1/42 (unchanged) |
| RT3 | 72/72 | 0 | 4/48 (limit, unchanged) |
| RT4 | 66/66 | 0 | 2/45 (unchanged) |
| RT5 | 60/60 | 0 | 0/44 |
| RT6 | 65/65 | 0 | realistic 3/44, decorated 3/24 (unchanged) |
| RT7 | 91/91 | 0 | realistic 2/50, decorated 2/28 (unchanged) |
| RT8 | 70/70 | 0 | realistic 0/46, decorated 0/21 |
| RT9 | 69/69 | 0 | 0/45 |
| RT10 | 101/101 | 0 | 0/45 |
| RT11 | 68/68 | 0 | 3/45 (report 3/15, unchanged) |
| RT12 | 88/88 | 0 | 0/45 |
| RT13 | 76/76 | 0 | 0/45 |
| RT14 | 54/54 | 0 | 0/45 |
| RT15 | **61/61** (was 11/61) | **0** (was 50) | **0/45** (bar <= 4/45) |

The 18 remaining failures are the known false HOLDs: RT-C09/C16/C22, RT11-R10/R11/R13, RT2-C42, RT3-C09/C16/C22/C31, RT4-C40/C42, RT6-X17/X18/X24 and RT7-X27/X28. The RT6 and RT7 realistic counts printed by those suites include their decorated cases.

## Risks

- `CASE_FOLD_WORDS` is a fixed list of four nouns plus the determiners. A real post that opens a sentence with any other common noun in a different case from its approved source now HOLDs. For example, `Attendees receive maps.` would HOLD against `attendees receive maps.`. No suite measures that rate. A per-policy marker that makes an alias case-insensitive would be the proper upgrade. The `shortcut:` comment is at `tables.ts:341-347`.
- Alias synonyms with different spellings (`acme` and `acme cloud`) still resolve to one id, but the exact surface is part of the key, so `Acme` no longer matches `Acme Cloud`. No suite exercises this. It fails closed.
- `The Workshop` and a sentence-initial `Workshop` are no longer treated as this event. A post that writes `Workshop starts at 9` against a source saying `The workshop starts at 9` now HOLDs. No suite exercises this either.
- Context phrases (`for students`, condition phrases, report attribution) are still compared lower-cased. They are phrase slots outside the entity slots this round covered. A case-only name difference inside a context phrase (`for NASA staff` against `for nasa staff`) is untested. Because the phrase is lower-cased before comparison, it is expected to CLEAR, and it is the most likely next red-team target.
- `tsc`, live Nova extraction and AWS were not run. All cases use exact stub spans.
