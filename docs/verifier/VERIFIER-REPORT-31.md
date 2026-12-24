# VERIFIER-REPORT-31 - fix round 30 (closes REDTEAM-30)

Date: 2026-12-12 IST. Branch `feat/verifier-core`, from `9785a83`. Nothing pushed.
`PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` were left untracked and untouched.

## Commits

| Commit | What |
|---|---|
| `906ca88` | `REDTEAM-30.md` and `verifier/test/redteam30.test.ts`, committed unchanged |
| `d6ee5fe` | fix: the typed verb-group construction (`src/pipeline.ts`, `src/types.ts`, `src/verify.ts`) plus one guard-list line in each of four source-walk tests |
| `5397051` | test: `verifier/test/invariants30.test.ts` (41 tests) |
| this commit | this report |

## Result against the pass bar

Run from `verifier/` on Node v22.23.2: `node --test test/*.test.ts`

```text
# tests 4454; pass 4356; fail 98; cancelled 0; skipped 0; todo 0
# REDTEAM30 attacks=64 falseCLEAR=0
# REDTEAM30 correct=48 falseHOLD=0 rate=0.0%
```

| Bar | Result |
|---|---|
| 0 false CLEAR in every test set, except the 5 ruled hedge cases | Met. The only failing `expects HOLD` tests in the whole run are `RT23-E19..E23`, the 5 ruled hedge cases. |
| RT30 at most 2 of 48 correct posts held | Met: 0 of 48 held. All 64 attacks HOLD. |
| No test set worse than its known failures (92) | **Not met for 4 suites, by 6 tests.** All 6 are the trade-off brief item A names ("if this holds back correct synonym posts, report the count; safety wins"). They are listed below. The other 92 failures are exactly the 92 known ones (same test names, compared by diff). |

The 6 correct posts now held. Each one has a subject whose number the closed noun table does not give (`the forum`, `the demo`, `the briefing`, `the practical lab`, `the keynote`) and a source that writes a different relation synonym. Under the ruling, an unknown-number subject needs the exact written finite form, so these HOLD with `slot verb group`:

| Test | Draft | Source |
|---|---|---|
| `redteam2` RT2-C05 | The forum takes place on 21 March 2027. | The forum is on March 21, 2027. |
| `redteam2` RT2-C12 | The forum takes place at Community Hall. | The forum is at Community Hall. |
| `redteam3` RT3-C04 | The demo runs for 5400 seconds. | The demo lasts 90 minutes. |
| `redteam3` RT3-C05 | The briefing lasts one hour. | The briefing runs for 1 hour. |
| `redteam4` RT4-C02 | The practical lab lasts 2 hours. | The practical lab runs for 120 minutes. |
| `fuzz_spans` DUR control | The keynote lasts 45 minutes. | The keynote runs for 45 minutes. |

These suites go from 1 to 3 failures (`redteam2`), 5 to 7 (`redteam3`), 2 to 3 (`redteam4`) and 3 to 4 (`fuzz_spans`). Two ways to restore them without weakening the exact-form rule for names: (1) an admin declares the noun's number (Policy `entityNumber` for a configured alias), or (2) a ruling that licenses relation-synonym equivalence for unconfigured common nouns only. The red-team attacks this round all use configured proper names, so option 2 would leave RT30-A09..A17 held. Option 2 would also reopen the same synonym class for common nouns ("The forum has 80 seats" from "The forum holds 80 seats"), which is why this round did not take it without a ruling.

### Per-suite counts (exact)

| Suite | Tests | Pass | Fail | Fail at 9785a83 + RT30 |
|---|---:|---:|---:|---:|
| `adversarial.test.ts` | 71 | 71 | 0 | 0 |
| `clear.test.ts` | 54 | 52 | 2 | 2 |
| `declared-policy.test.ts` | 69 | 69 | 0 | 0 |
| `fuzz_spans.test.ts` | 26 | 22 | 4 | 3 |
| `invariants.test.ts` | 24 | 24 | 0 | 0 |
| `invariants10.test.ts` | 83 | 83 | 0 | 0 |
| `invariants14.test.ts` | 4 | 4 | 0 | 0 |
| `invariants15.test.ts` | 16 | 16 | 0 | 0 |
| `invariants16.test.ts` | 13 | 13 | 0 | 0 |
| `invariants17.test.ts` | 10 | 10 | 0 | 0 |
| `invariants18.test.ts` | 12 | 12 | 0 | 0 |
| `invariants19.test.ts` | 8 | 8 | 0 | 0 |
| `invariants20.test.ts` | 4 | 4 | 0 | 0 |
| `invariants21.test.ts` | 4 | 4 | 0 | 0 |
| `invariants22.test.ts` | 164 | 164 | 0 | 0 |
| `invariants23.test.ts` | 17 | 17 | 0 | 0 |
| `invariants24.test.ts` | 21 | 21 | 0 | 0 |
| `invariants25.test.ts` | 9 | 9 | 0 | 0 |
| `invariants26.test.ts` | 13 | 13 | 0 | 0 |
| `invariants27.test.ts` | 42 | 42 | 0 | 0 |
| `invariants28.test.ts` | 58 | 57 | 1 | 1 |
| `invariants29.test.ts` | 34 | 34 | 0 | 0 |
| `invariants30.test.ts` | 41 | 41 | 0 | new |
| `invariants6.test.ts` | 31 | 31 | 0 | 0 |
| `invariants7.test.ts` | 24 | 24 | 0 | 0 |
| `invariants8.test.ts` | 14 | 14 | 0 | 0 |
| `invariants9.test.ts` | 19 | 19 | 0 | 0 |
| `kinds.test.ts` | 28 | 28 | 0 | 0 |
| `named.test.ts` | 76 | 75 | 1 | 1 |
| `provenance.test.ts` | 13 | 13 | 0 | 0 |
| `redteam.test.ts` | 85 | 80 | 5 | 5 |
| `redteam10.test.ts` | 147 | 138 | 9 | 9 |
| `redteam11.test.ts` | 114 | 101 | 13 | 13 |
| `redteam12.test.ts` | 134 | 126 | 8 | 8 |
| `redteam13.test.ts` | 122 | 113 | 9 | 9 |
| `redteam14.test.ts` | 100 | 91 | 9 | 9 |
| `redteam15.test.ts` | 107 | 104 | 3 | 3 |
| `redteam16.test.ts` | 111 | 108 | 3 | 3 |
| `redteam17.test.ts` | 102 | 102 | 0 | 0 |
| `redteam18.test.ts` | 103 | 101 | 2 | 2 |
| `redteam19.test.ts` | 109 | 109 | 0 | 0 |
| `redteam2.test.ts` | 109 | 106 | 3 | 1 |
| `redteam20.test.ts` | 117 | 117 | 0 | 0 |
| `redteam21.test.ts` | 119 | 119 | 0 | 0 |
| `redteam22.test.ts` | 111 | 111 | 0 | 0 |
| `redteam23.test.ts` | 111 | 106 | 5 | 5 |
| `redteam24.test.ts` | 111 | 108 | 3 | 3 |
| `redteam25.test.ts` | 116 | 116 | 0 | 0 |
| `redteam26.test.ts` | 116 | 116 | 0 | 0 |
| `redteam27.test.ts` | 123 | 120 | 3 | 3 |
| `redteam28.test.ts` | 121 | 121 | 0 | 0 |
| `redteam29.test.ts` | 121 | 121 | 0 | 0 |
| `redteam3.test.ts` | 122 | 115 | 7 | 5 |
| `redteam30.test.ts` | 113 | 113 | 0 | 33 |
| `redteam4.test.ts` | 113 | 110 | 3 | 2 |
| `redteam5.test.ts` | 105 | 105 | 0 | 0 |
| `redteam6.test.ts` | 110 | 107 | 3 | 3 |
| `redteam7.test.ts` | 142 | 140 | 2 | 2 |
| `redteam8.test.ts` | 117 | 117 | 0 | 0 |
| `redteam9.test.ts` | 115 | 115 | 0 | 0 |
| `smoke.test.ts` | 6 | 6 | 0 | 0 |
| **total** | 4454 | 4356 | 98 | 125 |

Baseline column: each file run alone at `906ca88` (9785a83 plus the committed RT30 files). 125 = the 92 known failures + 33 RT30 failures. 98 = the same 92 + the 6 synonym holds above.

## Changes

### The one typed verb-group construction

`verifier/src/pipeline.ts:962-1080`, `function verbGroup` at `:1000`. Every typed clause, draft or source, goes through it once (`:2237`). It reads the words between the surface subject (F7: the object) and the predicate span (status or relation verb), outside every other role span and outside the report-prefix and condition ranges. Words are read exactly as written. The positive grammar is:

```text
[FINITE-HEAD] [have] [been | be] [being]  PREDICATE
FINITE-HEAD = modal (will, shall, may, ...) | do/does/did (alone, before a base verb)
            | has/have/had (perfect, or "has to") | is/are/am/was/were (+ "going to" | + "to")
```

The typed fields are tense, perfect, progressive, voice, arrangement (`BE_TO`, `HAVE_TO`) and the written finite form. Negation and modality keep their existing slots. A group the grammar does not accept HOLDs with `verb group not supported` or `passive grammar`, in drafts and in sources (a source that HOLDs backs nothing).

- Tense comes from the head that marks it (`had`/`did` are PAST, `has`/`have`/`do`/`does` are PRESENT), else from `findTense` as before. `findTense` is now called only inside `verbGroup` (`:1078`), and `typeClause` reads `let tense: Tense = vg.tense;` (`:2239`).
- The compared slot is `Slots.verbGroup` (`verifier/src/types.ts:93`), written at `pipeline.ts:2390`, built at `:1076`.
- Support compares it in `diffSlots` (`verifier/src/verify.ts:159`) through `verbGroupDiffers` (`verify.ts:169`). Perfect, progressive and arrangement must be identical on both sides.

**A. Unknown number (RT30-A09..A14, A16, A17).** `finiteAgreement` now also returns the exact written finite form: the auxiliary, else the whole relation verb (`pipeline.ts:1186`). `verbGroup` carries it as `w:<form>`. When the draft subject's number is unknown (`finite` starts with `?`), the source must carry the same written form (`verify.ts:169-177`). A draft with no finite verb ("Hall C (100 seats)") commits to no form, as in round 29. A declared or noun-table number keeps the round-29 marking comparison, so "Hall A has 80 seats" is still backed by "Hall A holds 80 seats".

**B. Passive (RT30-A19..A26).** For F7, the group must end in a be-form directly before an allowed past participle (`pipeline.ts:1061-1063`). "will replace by", "will replaced by", "is replace by", "was replace by", "replaced by" with no auxiliary, and "has replaced by" all HOLD. "is being replaced" is typed `PROGRESSIVE` and never matches the simple passive. Outside F7, a copula followed by a finite or participle relation form ("is replaces", "is replaced Meena") HOLDs (`:1070-1074`). A base form after a copula stays allowed, because the relation table types that adjective reading ("Registration is open from 1 March 2027", SAMPLE and `named` C7).

**C. Past perfect and "be to" (RT30-B03, B04, B13, B16, B19, B31, B32).** `had` + participle and `had been` are typed `PERFECT` with PAST tense, so they never match simple past. "is to" / "are to" is typed `BE_TO` and "has to" / "have to" is typed `HAVE_TO`. Neither matches the simple present, and they do not match each other.

**D. Coverage (RT30-R13, R14, R23, R24, R33, R34, R36, R38..R40).** `verbGroup` returns `cover`: exactly the `has`, `have` and `did` tokens its grammar consumed (`VG_COVER`, `pipeline.ts:988`; filter in `:1077`). `typeClause` adds them at one new consume site, `covered.push(...vg.cover);` (`pipeline.ts:2296`). Auxiliaries that another cue site already types (`will`, `had`, `was`, the modals) are deliberately not covered here. If they were, the round-28 rule that a cue consumes only its first uncovered occurrence would move to a second copy ("will ... will").

### Guard-list upkeep

The new consume site needed one line in each of the four source-walk guard lists. Each got exactly the line `"covered.push(...vg.cover);"` and nothing else:

- `verifier/test/invariants10.test.ts:42` (with its description, as round 24 did)
- `verifier/test/invariants24.test.ts:215`
- `verifier/test/invariants25.test.ts:165`
- `verifier/test/invariants26.test.ts:205`

No other existing test or fixture was edited.

### New tests

`verifier/test/invariants30.test.ts`, 41 tests, all pass. Each rule is tested as the draft and as the source:

- perfect versus simple (9 pairs: had/has/will have/may have, had been/has been/will have been, perfect passive);
- `BE_TO` / `HAVE_TO` versus simple and versus each other (6 pairs);
- progressive passive versus simple passive;
- malformed passives (6 cases) and other unaccepted groups (6 cases), each of which HOLDs as the draft, as the only source and against itself;
- unknown-number exact form (3 pairs), plus a declared-number control where synonyms still CLEAR;
- coverage controls for `did`, `has`, `will have`, `has to`, `have been`, `has been ... by`;
- the voice paraphrase still CLEARs, but not across perfect or progressive;
- the slot contents;
- a source scan: one `verbGroup` definition and one use, placed after `finiteAgreement` and before `leftoverCheck`; `findTense` called only from `verbGroup`; tense read from `vg.tense`; one `vg.cover` site limited to `has`/`have`/`did`; the zone starts at `sc.surface`; the written form comes from `finiteAgreement`; the slot is compared in `diffSlots`.

## Trade-offs and limits

- **Voice is validated, not compared.** F7 is by definition the passive paraphrase of its active fact, and RT30-R25..R32 require "Orion is replaced by Asha" to be backed by "Asha replaces Orion". Every other field must still match across the paraphrase, so "Meena has been replaced by Asha" is not backed by "Asha replaced Meena".
- **"going to" keeps its round-28 typing as FUTURE tense.** It is not a separate arrangement value, because an existing test requires "are going to be confirmed" to be backed by "will be confirmed" (`invariants29`). "be to" is typed separately.
- **Emphatic do is not a compared field.** "Asha did replace Meena" is backed by "Asha replaced Meena" (both PAST). For an unknown-number subject the written forms differ, so it HOLDs.
- **Strict in both directions.** A past-perfect source does not back a simple-past draft either.
- **Synonym holds.** The 6 holds listed above.
- **Skipped inside the group.** "not", "never" and the closed chain adverbs are skipped by the group grammar. `licensedBe` and the negation and residue slots still own them.
- **Not tested.** Live Nova extraction, TypeScript compilation (`tsc`), and anything deployed. A contracted "hasn't" is not in the chain table and still HOLDs as `unparsed words`.
