# VERIFIER-REPORT-17 - fix round 16 against REDTEAM-16

Date: 2026-12-11 IST. Branch `feat/verifier-core`, from `d6cd644`. Nothing pushed. The untracked `PROBE.md` was left alone.

## Result

All bars met.

- 0 false CLEAR on every suite. RT16: 60/60 attacks HOLD (was 50 false CLEAR).
- RT16 false HOLD: 3/50 (was 15/50; bar 5/50).
- Every other suite's per-suite line is identical to the pre-fix run. RT1 3/32 and RT3 4/48 did not move.
- No red-team test file or fixture was edited.

## Commits

| Commit | Content |
|---|---|
| `c400f13` | `REDTEAM-16.md` and `verifier/test/redteam16.test.ts`, unchanged |
| `ea999f1` | Fix (`src/pipeline.ts`, `src/verify.ts`, `src/parse.ts`, `src/extractor.ts`), plus the inv14/inv15 controls that encoded the retired rule |
| `364951f` | New controls `verifier/test/invariants16.test.ts` (13 tests) |
| (this file) | Report |

## The invariant

Identity is never inferred from case-folding. Every entity, reporter, context entity, event alias and lifecycle scope uses the exact `entityIdentity` key. Two case variants share an identity only when the policy declares the alias case-insensitive.

## Changes (file:line at `364951f`)

1. **Declared case equivalence only.** `Policy.caseInsensitive` (`verifier/src/pipeline.ts:32-36`) lists alias keys whose case variants are one entity. `entityIdentity` gives such an alias a case-free key (`pipeline.ts:262`). Every other alias keeps `<id>|case:<exact surface>` (`pipeline.ts:263`).

2. **Folded lifecycle scope removed.** `entityScope` no longer exists. Exact keys are now used in these places:
   - `subjectMatch` (`verifier/src/verify.ts:128-131`), which covers candidates, conflict (`slotsConflict`), cancellation, containment and retirement;
   - `taintKey` (`verify.ts:302`);
   - the sibling correction check `correctsSame` (`pipeline.ts:1601`).

   This closes RT16-S01..S12.

3. **The clause-initial fold depends on position** (`pipeline.ts:229-253`, `ClausePosition`). Only a `CASE_FOLD_WORDS` word folds, and only in its normal written form for the position:
   - At a sentence start the capital folds ("Entry" becomes "entry"). A lower-case sentence start keeps its own identity (`|initial-lower`, `pipeline.ts:252`), which closes RT16-A01..A08.
   - After an accepted report prefix ("... that entry") the normal form is lower case. A capital there is exact case and does not fold, which closes RT16-A09..A12.
   - For a clause joined by a connector, or one that follows a source "Heading:", either case is normal writing. The capital folds and lower case is unmarked.

   `atClauseStart` returns `true` / `"continuation"` / `"embedded"` (`pipeline.ts:1334`). The `headed` flag is code-derived in `bindProvenance` (`pipeline.ts:519, 537, 553`). Any value an extractor sends is overwritten (`verifier/src/extractor.ts:72-75`). Determiners still fold at any clause start, because they are typed by `nounRole` and are never identity.

4. **Typed attribution** (`pipeline.ts:913-925`). `reportAttribution` splits the prefix DET REPORTER [AUX] [ADV] VERB. The closed function words fold. The reporter noun phrase goes through `entityIdentity` (`pipeline.ts:920`), so case is kept. An ambiguous reporter alias HOLDs (`pipeline.ts:1477`). This closes RT16-C01..C08.

5. **Context keeps exact case** (`pipeline.ts:898-906`, `contextItem`; used at `pipeline.ts:1481-1482`). Only a closed lead preposition or subordinator folds ("For" becomes "for"). Names inside the phrase stay exact. Condition phrases use the same function. This closes RT16-B01..B12.

6. **The generic event is an exact closed shape** (`pipeline.ts:191`). `GENERIC_EVENT_NOUNS.includes(folded)` replaces the substring containment. This closes RT16-D01..D08.

7. **URL userinfo HOLDs** (`pipeline.ts:1570`). Any http(s) URL whose authority contains `@` gets reason `url userinfo`. That includes an empty userinfo (`https://@host`). An `@` in the path is unaffected. This closes RT16-E01..E04.

8. **More than one weekday HOLDs** (`verifier/src/parse.ts:298-301`). Weekday tokens are counted before any is consumed, and a count above 1 makes the date invalid. This closes RT16-F01..F06.

### Existing controls updated (not red-team files or fixtures)

- `verifier/test/invariants14.test.ts:45-54`: "Guests receive badges." vs "guests receive badges." (both sentence-initial, `guests` configured) now expects HOLD. This is RT16-A04/A08's exact shape.
- `verifier/test/invariants15.test.ts`:
  - The `entityScope` import was removed.
  - The sentence-initial "Entry" vs "entry" pair now expects HOLD (RT16-A01/A05).
  - `id("Entry", true)` now equals `id("entry", false)`, not `id("entry", true)`.
  - The GitHub/Github shared-scope assertion is now `notEqual`.
  - The folded-scope source scan was replaced by the invariants16 scan.
  - The lower-case-correction retirement control still expects HOLD, and still passes.

### New controls: `verifier/test/invariants16.test.ts`, 13 tests

All 13 fail on the pre-fix `src` and pass after the fix. They run in both directions and use inputs the RT16 suite does not:

- the orthographic fold;
- the three positions;
- declared vs undeclared case equivalence;
- retirement following the declaration;
- exact taint scope;
- exact-case context;
- exact-case and ambiguous reporters;
- the exact generic-event shape;
- userinfo variants including an empty one, plus `@` in a path still CLEARing;
- extra weekdays in any order;
- three source scans. They check that no `entityScope` exists, that `subjectMatch`, `taintKey`, `slotsConflict` and `correctsSame` compare exact keys and verify.ts lower-cases no subject, that `reportAttribution` calls `entityIdentity` without lower-casing the prefix, that the context build has no `toLowerCase`, that there is no `GENERIC_EVENT_NOUNS.some`, and that the userinfo and weekday guards exist.

## Per-suite numbers

Command: `cd verifier && node --test test/*.test.ts`, Node v22.23.2.

- Before: tests 2342, pass 2259, fail 83 (18 known false HOLDs + RT16's 50 false CLEARs and 15 false HOLDs).
- After: **tests 2355, pass 2334, fail 21.** The 21 are the same 18 known false HOLDs plus RT16-S13, S14, S15. No failure is new outside RT16.

| Suite | False CLEAR | False HOLD |
|---|---|---|
| RT16 | 0/60 (was 50/60) | 3/50 (was 15/50): scope 3/15, value 0/15, prose 0/20 |
| RT15 | 0/61 | 0/45 |
| RT14 | 0/54 | 0/45 |
| RT13 | 0/76 | 0/45 |
| RT12 | 0/88 | 0/45 |
| RT11 | 0/68 | 3/45 |
| RT10 | 0/101 | 0/45 |
| RT9 | 0/69 | 0/45 |
| RT8 | 0/70 | 0/46, decorated 0/21 |
| RT7 | 0/91 | 2/50, decorated 2/28 |
| RT6 | 0/65 | 3/44, decorated 3/24 |
| RT5 | 0/60 | 0/44 |
| RT4 | 0/66 | 2/45 |
| RT3 | 0/72 | 4/48 (at limit, unchanged) |
| RT2 | 0/65 | 1/42 |
| RT1 | 0/52 | 3/32 (at limit, unchanged) |
| SAMPLE | - | 0/32 |
| FUZZ / KINDS | 0/18, 0/18 | - |

## Remaining RT16 false HOLDs (3)

RT16-S13, S14 and S15 HOLD with `tainted source`. The other source ("Github includes coffee. It includes juice.") contains a pronoun clause with no resolved subject. Under the REDTEAM-13 invariant, such a clause taints the whole event. The cause is that invariant, not case folding. Scoping it to "Github" would mean guessing the pronoun's referent, so it stays fail-closed.

## Deviation from the brief

The brief said clause-initial capitals of common words may fold only when the word is not a configured alias. Applied literally, this broke about 50 correct report posts in RT9-RT15 and inv9-inv11. Those suites configure `entry` / `registration` / `participants` as aliases and expect "The organiser confirmed that entry is free." to match "Entry is free." That would have violated the "no other suite gets more false HOLDs" bar.

So I used a fold that depends on position (change 3). It still closes all 12 RT16-A attacks, because the cased word sits in the same position on both sides of each attack. A configured word folds only from its sentence-start capital to the normal lower-case form.

## Risks

- **Sentence-initial proper name that is also a fold word.** If a policy means "Entry" as a proper name, "Entry includes maps." at a sentence start still equals "... that entry includes maps." Lower-case alias keys carry no case, so a sentence-start capital cannot be told apart from normal capitalisation. Declaring per-alias case-sensitivity in policy would close it. This is limited to the 4 `CASE_FOLD_WORDS` nouns.
- **Undeclared case variants are separate entities for lifecycle.** "Updated: Github is full." no longer retires "GitHub is open." unless the admin declares `github` case-insensitive. RT16-S09..S12 require this. An admin who leaves out a declaration gets a correction that does not reach the other spelling.
- **More HOLDs on real posts in some shapes.** Real posts that start a sentence in lower case ("entry is free!"), vary a name's case in a context ("for kiro users"), or vary a reporter's case now HOLD. No suite other than RT16 measures this.
- **Material locations still fold.** A non-URL link location ("Event Page") is still compared case-insensitively in `normalizeUrl` (`parse.ts`, REDTEAM3 C26). RT3 is at its limit, so I left it.
- **Timing tests under load.** The RT2/RT3/RT4 long-input timing tests went over 1 s once while a run was under machine memory pressure. They ran in 99-304 ms on reruns, and the final run passed.
- **Not checked.** `tsc`, live Nova extraction, AWS and AgentCore are untested. The fix tests are self-written and need a fresh red team.
