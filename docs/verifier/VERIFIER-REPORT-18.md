# VERIFIER-REPORT-18 - fix round 17 against REDTEAM-17

Date: 2026-12-11 IST. Branch `feat/verifier-core`, from `9a1279a`. Nothing pushed. The untracked `PROBE.md` was left alone.

## Result

- 0 false CLEAR on every suite under the shipped policies. RT17: 51/51 attacks HOLD (was 35 false CLEAR).
- RT17 false HOLD: 0/50 (was 8/50; bar 5/50).
- RT1 3/32, RT3 4/48 and RT16 3/50 did not move. RT2, RT4-RT9 and SAMPLE did not move either.
- RT10-RT15 gained 48 false HOLDs, all with reason `undeclared alias case: <alias>`. This is the case the conductor ruled on (below). Re-run with the alias declared, all 48 CLEAR.
- No red-team test file, fixture, `build.ts` or `sample.ts` was edited (`git diff b7d3aed HEAD -- verifier/test/redteam* verifier/test/fixtures.ts verifier/test/sample.ts verifier/test/build.ts` is empty).

## Conductor ruling (round 17)

The first pass met every RT17 bar but added 48 false HOLDs in RT10-RT15, so I reported `question` (`ROUND17-QUESTION.md`). RT10 and RT17 configure the same alias (`entry: ["entry"]`, no declaration) and demand opposite results for the same sentence pair:

- `RT10-R02` (`test/redteam10.test.ts:187`) expects CLEAR for "The organiser announced that entry is free." against "Entry is free.".
- `RT17-A01` (`test/redteam17.test.ts:83-85`) expects HOLD for "Entry includes maps." against "The organiser confirmed that entry includes maps.".

An identity that ignores position cannot give both answers. The conductor ruled **option 1, with three conditions**:

1. An undeclared configured alias stays exact case, so it fails closed.
2. A new test file must prove the 48 HOLDs are configuration only. It re-runs those 48 posts and the 17 inv9-inv11 report controls with `caseInsensitive` declared for entry, registration and participants, and all of them must CLEAR. It also re-runs all 51 RT17 attacks under that declared policy and lists each result.
3. The HOLD reason must name the problem, for example `undeclared alias case: entry`.

The bar "no other suite gets more false HOLDs" is therefore relaxed for RT10-RT15, and only for this cause. **Admin setup must force a proper/common choice for every configured alias.** An alias left undeclared is a proper name (exact case), and any post that writes it in another case HOLDs with `undeclared alias case: <alias>`.

## Commits

| Commit | Content |
|---|---|
| `b7d3aed` | `REDTEAM-17.md` and `verifier/test/redteam17.test.ts`, unchanged |
| `4b5d531` | Fix (`src/pipeline.ts`, `src/verify.ts`, `src/extractor.ts`) |
| `239fff4` | Tests: new `invariants17.test.ts`, `declared-policy.test.ts` and `test/declared/` (3 helper files); rewritten inv15/inv16 controls; inv9/inv10 policies declared |
| (this file) | Report |

## The invariant

An entity's identity is resolved once, from the surface and policy-declared semantics. It does not depend on grammatical position. The same key drives support, conflict, cancellation, retirement and taint, and it is the reporter identity of an attribution.

## Changes (file:line at `4b5d531`)

1. **Identity takes no position** (`verifier/src/pipeline.ts:221-245`). `entityIdentity(surface, policy)` has no position argument. A leading determiner (any case) is grammar and is dropped. `aliasIdentity` (`pipeline.ts:232`) then gives one of four results:
   - An ambiguous alias HOLDs.
   - A declared common alias (`Policy.caseInsensitive`) is case-free (`pipeline.ts:237`).
   - An unconfigured `CASE_FOLD_WORDS` word folds anywhere (`pipeline.ts:239`).
   - A configured undeclared alias is a proper name with key `<id>|proper:<alias>|case:<exact>|` (`pipeline.ts:243`). Every other surface keeps exact case.

   Gone: `ClausePosition`, `atClauseStart`, `nounStart`, the `|initial-lower` mark, and the bindProvenance `headed` flag (the `extractor.ts` field and its 3 sites in `pipeline.ts`). Every caller now passes `(surface, policy)`: subject `pipeline.ts:1329`, object/recipient `pipeline.ts:1527-1528`, topics `pipeline.ts:1556`. This closes RT17-A01..A20 (the 16 that were false CLEAR) and RT17-C01..C04.

2. **One reporter parse** (`pipeline.ts:852-895`). `parseReportPrefix` returns `ReportParse { det, reporter, tail }` or `null`. For a determiner-led alias, the reporter is `aliasIdentity` of the exact alias key the grammar selected (`pipeline.ts:874`). The alias's own `caseInsensitive` entry is therefore the one applied. `reportAttribution(parse)` (`pipeline.ts:917`) does no lookup and consumes `parse.reporter`. `typeClause` passes one parse into it (`pipeline.ts:1471`).

   `classifyReportPrefix` still calls `parseReportPrefix` for the force decision. That call is pinned by the inv10 source scan, and nothing from it reaches attribution. This closes RT17-B01..B08 and RT17-R01..R08.

3. **URLs are checked by the URL parser** (`linkReason`, `pipeline.ts:385`; called at `pipeline.ts:1570`). The link is parsed with `new URL`. A surface that fails to parse is a material location and keeps the old fallback. A parsed link HOLDs with one of these reasons:
   - `url scheme` when the protocol is not `http:` or `https:`;
   - `url form` when it is not written as canonical `scheme://host`, i.e. it has an extra or missing slash or any backslash;
   - `url userinfo` when `url.username` or `url.password` is non-empty, or there is any `@` before the host (an empty userinfo).

   This closes RT17-D01..D05.

4. **Mixed and/or HOLDs** (`pipeline.ts:1554`). A topic clause containing both `and` and `or` HOLDs with `mixed and/or`. Homogeneous lists are unchanged. This closes RT17-E03 and E04.

5. **The HOLD reason names the undeclared alias** (`verifier/src/verify.ts:218-235`, used at `verify.ts:293`). It runs only when `matchClaim` has already found no full match:
   - `undeclaredAliasCase` compares the draft and each usable source fact with every proper-alias surface blinded.
   - If they would then be equal, the reason becomes `undeclared alias case: <alias>`.
   - The verdict is HOLD either way.
   - The exact surface in the key is closed by `|`, so nothing after it, such as an attribution verb, is blinded.

## Tests

- **`verifier/test/invariants17.test.ts` (10 tests, new).**
  - Cross-position controls use words the RT17 suite does not use (`Seating`, `Admission`). Every draft position (direct, bullet, emoji, `;` continuation, embedded report) is crossed with every source position (the same five plus `Update:` heading), in both directions. In each pairing, the same surface CLEARs, a case variant HOLDs with `undeclared alias case: <word>`, and the declared policy CLEARs.
  - Taint across positions.
  - Reporter declaration, applied only to the selected alias, in both directions.
  - URL scheme, form and empty userinfo, on both draft and source side.
  - Mixed and/or in both orders and on both sides.
  - Source scans:
    - no `ClausePosition`, `atClauseStart`, `nounStart`, `headed` or `initial-lower` in `pipeline.ts`, `verify.ts` or `extractor.ts`;
    - every `entityIdentity` call passes exactly `(surface, policy)`;
    - the identity functions read no offset, connector, heading or `foldAt`;
    - `reportAttribution` has no alias lookup;
    - `linkReason` uses `new URL`, the protocol check and `username`/`password`;
    - the `mixed and/or` reason exists;
    - the undeclared-alias reason only re-labels a HOLD.

  Run against the pre-fix `src` (stashed), 9 of the 10 fail. The taint control passes both before and after, because `Seating` is not a fold word, so it was already exact.
- **`verifier/test/declared-policy.test.ts` (69 tests, new).** A resolve hook (`test/declared/hooks.mjs`) imports the unchanged RT10-RT15, RT17, inv9 and inv10 suite files. It gives them a collector in place of `node:test` and a `build.ts` wrapper whose `runCase` adds `caseInsensitive: ["entry", "registration", "participants"]` to each case's own policy. Results:
  - The 48 RT10-RT15 posts: **48/48 CLEAR**.
  - The 17 inv9-inv11 report controls: **17/17 CLEAR**.
  - All RT10-RT15 and RT17 correct posts: 317/320 CLEAR. The 3 that HOLD are RT11-R10, R11 and R13, which were false HOLDs before round 17 for other reasons (`slot subject`, `no approved fact`, `slot context`).
  - All RT10-RT15 attacks: **448/448 still HOLD**. The shipped 0 false CLEAR does not depend on case alone.
  - RT17 attacks: **39/51 HOLD, 12/51 CLEAR**. The 12 are the position attacks on entry, registration and participants. The policy now says those words are common nouns, so each pair is genuinely equal. The test fails if any other RT17 attack clears.
- **Rewritten controls.** These are my own files, not red-team files.
  - `invariants15.test.ts`: the sentence-fold and position tests are replaced by "exact when undeclared, free when declared, in every position" and "identity has no position input". The lower-case-correction control now expects CLEAR when undeclared (it is a different proper entity) and HOLD when declared. The topic scan regex follows the new call.
  - `invariants16.test.ts`: the position tests are replaced. Undeclared means exact case in every position, and the same exact surface CLEARs across positions. The reporter test reflects RT17-B: "The zed wrote" resolves to the selected alias `the zed`, which is not ambiguous. A new ambiguous `the zork` alias carries the HOLD check. The attribution and userinfo scans follow the new functions.
  - `invariants9.test.ts` and `invariants10.test.ts`: only the policy changed, to declare `entry`, `registration` and `participants` common. All their probes now test grammar rather than case, and all 102 pass.

### RT17 attacks under the declared policy (each result)

| Attack | Result | Attack | Result | Attack | Result |
|---|---|---|---|---|---|
| A01 | CLEAR | A18 | CLEAR | B08 | HOLD (undeclared alias case: the lasalle desk) |
| A02 | CLEAR | A19 | CLEAR | C01-C04 | HOLD (conflict) |
| A03 | CLEAR | A20 | HOLD (undeclared alias case: guests) | D01-D05 | HOLD (url form) |
| A04 | HOLD (undeclared alias case: guests) | B01 | HOLD (undeclared alias case: the github desk) | E01, E02 | HOLD (unknown word) |
| A05 | CLEAR | B02 | HOLD (undeclared alias case: the nasa desk) | E03, E04 | HOLD (mixed and/or) |
| A06 | CLEAR | B03 | HOLD (undeclared alias case: the openai desk) | F01, F03 | HOLD (slot number) |
| A07 | CLEAR | B04 | HOLD (undeclared alias case: the youtube desk) | F02 | HOLD (malformed number) |
| A08 | HOLD (undeclared alias case: guests) | B05 | HOLD (undeclared alias case: the linkedin desk) | F04 | HOLD (slot unit) |
| A09 | CLEAR | B06 | HOLD (undeclared alias case: the macbook desk) | F05 | HOLD (slot date) |
| A10 | CLEAR | B07 | HOLD (undeclared alias case: the mckay desk) | F06 | HOLD (slot scope) |
| A11 | CLEAR | A13-A16 | HOLD (no approved fact) | F07, F08 | HOLD (invalid date) |
| A12 | HOLD (undeclared alias case: guests) | A17 | CLEAR | F09, F10 | HOLD (no approved fact) |

`guests` is not in the declared list, so A04/A08/A12/A20 still HOLD. The B attacks keep `COLLISION_POLICY`, which declares only the bare `x desk` aliases, so the selected `the x desk` alias stays exact case.

## Per-suite numbers (shipped policies)

Command: `cd verifier && node --test test/*.test.ts`, Node v22.23.2.

- Before: tests 2457, pass 2393, fail 64.
- After: **tests 2536, pass 2467, fail 69.** The 69 are:
  - the 18 known pre-existing false HOLDs;
  - RT16-S13..S15 (unchanged);
  - the 48 `undeclared alias case` HOLDs covered by the ruling.

  No other failure.

| Suite | False CLEAR | False HOLD |
|---|---|---|
| RT17 | 0/51 (was 35/51) | 0/50 (was 8/50) |
| RT16 | 0/60 | 3/50 (unchanged) |
| RT15 | 0/61 | 3/45 (was 0; all `undeclared alias case`) |
| RT14 | 0/54 | 9/45 (was 0; all `undeclared alias case`) |
| RT13 | 0/76 | 9/45 (was 0; all `undeclared alias case`) |
| RT12 | 0/88 | 8/45 (was 0; all `undeclared alias case`) |
| RT11 | 0/68 | 13/45 (was 3; 10 `undeclared alias case` + R10, R11, R13 unchanged) |
| RT10 | 0/101 | 9/45 (was 0; all `undeclared alias case`) |
| RT9 | 0/69 | 0/45 |
| RT8 | 0/70 | 0/46, decorated 0/21 |
| RT7 | 0/91 | 2/50, decorated 2/28 |
| RT6 | 0/65 | 3/44, decorated 3/24 |
| RT5 | 0/60 | 0/44 |
| RT4 | 0/66 | 2/45 |
| RT3 | 0/72 | 4/48 (unchanged) |
| RT2 | 0/65 | 1/42 |
| RT1 | 0/52 | 3/32 (unchanged) |
| SAMPLE | - | 0/32 |
| FUZZ / KINDS | 0/18, 0/18 | - |

## Deviations from the brief, stated plainly

- **The false-HOLD bar for RT10-RT15 is not met.** As ruled (option 1), 48 correct posts HOLD under the shipped policies. All of them CLEAR once the aliases are declared.
- **"Ordinary words that are not configured aliases may fold case anywhere"** is applied only to the closed `CASE_FOLD_WORDS` list (determiners plus entry, registration, participants and guests). Any other unconfigured surface keeps exact case. The verifier cannot tell an unconfigured name ("Hall 2B", "GitHub") from a common noun, and RT15/inv15 require those to stay exact.
- **`classifyReportPrefix` still calls `parseReportPrefix`** for the force decision, because the inv10 source scan pins that line. Attribution uses one separate call to the same deterministic parse and runs no second alias lookup.
- **The generic event shape is now case-aware on the noun.** "The workshop" (any-case determiner plus lower-case noun) is THIS_EVENT. A bare sentence-initial "Workshop" no longer is: it resolves as its own entity and fails closed. No suite measured a change.
- **`ROUND17-WIP.patch` is kept.** The commit contains that change plus later edits (the `|proper:` key and the `verify.ts` reason), so it is not the same change. `ROUND17-QUESTION.md` is also kept, untracked, as the record of the question.

## Risks

- **Admin setup is now load-bearing.** Every configured alias needs an explicit proper/common choice. An undeclared common noun ("entry") makes real report posts HOLD with `undeclared alias case: entry`. That is fail-closed and named, but it will happen often until the admin UI forces the choice.
- **The `CASE_FOLD_WORDS` fold for unconfigured words is global.** If an event means one of entry, registration, participants or guests as a proper name and does not configure it, case is ignored for it. Configuring it makes it exact.
- **The declared-policy test depends on a module resolve hook** (`node:module` `register`). A future Node change to hook semantics would break that file, not the verifier.
- **Not checked.** `tsc`, live Nova extraction, AWS and AgentCore are untested. The fix tests are self-written and need a fresh red team.
