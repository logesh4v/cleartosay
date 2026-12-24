# VERIFIER-REPORT-19 - fix round 18 against REDTEAM-18

Date: 2026-12-11 IST. Branch `feat/verifier-core`, from `34155dc`. Nothing pushed. The untracked `PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` were left alone.

## Result

- 0 false CLEAR on every suite. RT18: 52/52 attacks HOLD (was 12 false CLEAR).
- RT18 false HOLD: 2/50 (was 13/50; bar 5/50). The 2 are RT18-R07 and RT18-R08, explained under "Deviations".
- RT1 3/32, RT3 4/48, RT16 3/50 and RT17 0/50 did not move. No other suite moved (every `falseHOLD=` / `falseCLEAR=` line except the two RT18 lines is byte-identical to the pre-fix run).
- `declared-policy.test.ts`: 69/69 pass.
- No red-team test file or fixture was edited. `git diff 6a2d9a5 HEAD --stat` lists only `verifier/src/parse.ts`, `verifier/src/pipeline.ts` and the new `verifier/test/invariants18.test.ts`.

## Commits

| Commit | Content |
|---|---|
| `6a2d9a5` | `REDTEAM-18.md` and `verifier/test/redteam18.test.ts`, unchanged |
| `95e28cd` | Fix (`verifier/src/pipeline.ts`, `verifier/src/parse.ts`) |
| `9742585` | Tests: new `verifier/test/invariants18.test.ts` (12 tests) |
| (this file) | Report |

## Changes (file:line at `95e28cd`)

1. **A link is a strictly valid URL or HOLD** (`verifier/src/pipeline.ts:397-416`, `linkReason`). Closes RT18-C01..C12.
   - `URI_SCHEME` (`pipeline.ts:404`) marks any surface that begins with a URI scheme (`[A-Za-z][A-Za-z0-9+.-]*:`) as URL-shaped.
   - A surface that is not URL-shaped returns `null` and keeps the material-location fallback (`pipeline.ts:407`).
   - A URL-shaped surface that `new URL` rejects returns `url form` (`pipeline.ts:409`). It never reaches `normalizeUrl`'s fallback.
   - After the existing scheme and slash-form checks, any `%` not followed by two hex digits returns `url form` (`BAD_PERCENT`, `pipeline.ts:405`, checked at `pipeline.ts:412`). This covers path, query, fragment and host.
   - The caller is unchanged (`const lr = linkReason(roles.link.trim())`), so draft and source are both checked.

2. **URL equivalence** (`verifier/src/parse.ts:430-456`, `canonPercent` and `normalizeUrl`). Closes RT18-R20..R22.
   - Each valid escape is upper-cased; an escape of an unreserved character (`A-Z a-z 0-9 - . _ ~`) is decoded (`parse.ts:437-443`).
   - A reserved escape such as `%2F`, `%3F`, `%23` or `%26` is never decoded, so `/a%2Fb` still differs from `/a/b`.
   - The same rule is applied to path, query and fragment (`parse.ts:447`, `parse.ts:451`).
   - A terminal root dot on a non-IPv6 host is dropped (`parse.ts:448-449`). The port is kept (`parse.ts:450`). IPv4 and IDN forms are already canonical from the WHATWG parser.

3. **List connectors only from topic gaps** (`listConnectors`, `pipeline.ts:1138-1159`; used at `pipeline.ts:1614-1616`). Closes RT18-R23..R26.
   - Every role span, the accepted report prefix `[0, prefixEnd)` and the condition range are blanked.
   - An `and`/`or` left between two adjacent topic spans is a list connector and sets the operator.
   - An `and`/`or` left anywhere else cannot be placed and HOLDs `mixed and/or` (fail closed). Before this round such a word also HOLDed, because it was read from the whole clause text.
   - A gap with both `and` and `or` still HOLDs `mixed and/or`, so RT17-E03/E04 and RT18-D01..D06 still HOLD.
   - The unused `lowText` in `typeClause` was removed.

4. **Reporter attribution from the resolved identity** (`parseReportPrefix`, `pipeline.ts:886-903`; `reportAttribution`, `pipeline.ts:946-956`). Closes RT18-R09..R12.
   - `ReportParse.det` is now the determiner outside the reporter identity. For a determiner-led alias the determiner is part of the selected alias key, so `det` is `""` (`pipeline.ts:903`).
   - Attribution is `attributed: <reporter.key> <tail>`, with the determiner prefixed only for a closed reporter noun such as "the organiser" (`pipeline.ts:954`).
   - Distinct reporters still differ, because their keys differ: different ids, or proper aliases with exact per-alias keys.

5. **Declared proper-alias forms** (`Policy.properForms`, `pipeline.ts:37-43`; `aliasIdentity`, `pipeline.ts:247-254`).
   - New optional policy metadata `properForms: Record<aliasKey, string>` gives the one canonical written form of a proper alias, e.g. `"community hub": "Community Hub"`.
   - When a configured alias with a single id is written exactly in its declared form, its key is the canonical entity `<id>|proper-form|`. Two synonyms of one id therefore compare equal.
   - With no declared form, any other casing, or a form whose lower case is not its alias key, the existing exact per-alias key `<id>|proper:<alias>|case:<exact>|` applies. Nothing is inferred and exact case is not loosened.

## Tests (`verifier/test/invariants18.test.ts`, 12 tests)

Each control runs in both directions, with the bad or changed surface first on the draft side and then on the source side. The controls use words the RT18 suite does not use.

- **URL strictness.** Ten malformed URL-shaped surfaces (bad port, open bracket, `%` in host, empty Punycode label, `%g1`, `%4`, `%zz` in query, lone `%` in fragment, a space in the host) HOLD `url form` against themselves and HOLD against a valid URL. A material location with no scheme ("Event Page") still CLEARs against itself and HOLDs against "Venue Page".
- **URL equivalence.** These CLEAR:
  - escape case in path and query (`caf%C3%A9` = `caf%c3%a9`, `%2Fdocs` = `%2fdocs`);
  - unreserved decoding (`%41`, `%7e`, `%2D`, `%7E` in query, `%2e` in fragment);
  - the root dot, with and without a port.

  These still HOLD:
  - reserved escapes (`%2F`, `%3F`, `%23`, `%26`) against their literal characters;
  - `%41` against lower-case `a`;
  - a changed UTF-8 escape;
  - a different host or port behind a root dot.
- **Topic connectors.**
  - `and`/`or` inside a topic alias, the subject, or after an accepted report prefix is not a connector; the same list CLEARs.
  - The gap connector still sets the operator (`... or Kiro` against `... and Kiro` HOLDs).
  - A real mixed gap HOLDs `mixed and/or`.
  - A stray leading "And" outside every gap HOLDs `mixed and/or`.
  - A comma-only gap is an AND list.
- **Reporter.**
  - `The Quay Desk` and `Our Quay Desk` (one id, declared common) CLEAR.
  - A changed fact HOLDs, a different reporter id HOLDs, and the bare fact HOLDs.
  - Under a policy that leaves those aliases undeclared (proper), different aliases and a case variant both HOLD.
  - A closed reporter noun ("The organiser") still CLEARs against itself.
- **Proper synonyms.**
  - With `properForms`, `Harbour Hall` and `Pier Hall` CLEAR in subject and object position.
  - These still HOLD: no forms; `HARBOUR HALL` (not the declared form); `harbour hall` against `Harbour Hall`; a different entity (`Dock Hall`); a form that does not match its key; only one side declared.
- **Source scan.** It pins the `URI_SCHEME` gate, the `catch { return "url form"; }`, the `BAD_PERCENT` check, `listConnectors` replacing `lowText`, the conditional determiner in `reportAttribution`, `det = ""` in `parseReportPrefix`, the `form === exact` check, and `canonPercent` on path, query and fragment.

Run against the pre-fix `src` (`git stash` of the two source files), 7 of the 12 fail. The 5 that pass are the negative controls ("still HOLD" and the stray-connector test), which held before as well.

## Per-suite numbers

Command: `cd verifier && node --test test/*.test.ts`, Node v22.23.2.

- Before (at `6a2d9a5`, RT18 committed): **tests 2639, pass 2545, fail 94.**
- After (at `9742585`): **tests 2651, pass 2580, fail 71.** The 71 failures are:
  - the 18 known pre-existing false HOLDs;
  - RT16-S13..S15 (unchanged);
  - the 48 `undeclared alias case` HOLDs covered by the round-17 ruling (unchanged);
  - RT18-R07 and RT18-R08.

  No test that passed before fails now (diff of the `not ok` lists is empty in that direction). 23 previously failing tests now pass: 12 RT18 attacks and 11 RT18 correct posts.

| Suite | False CLEAR | False HOLD |
|---|---|---|
| RT18 | 0/52 (was 12/52) | 2/50 (was 13/50) |
| RT17 | 0/51 | 0/50 |
| RT16 | 0/60 | 3/50 |
| RT15 | 0/61 | 3/45 |
| RT14 | 0/54 | 9/45 |
| RT13 | 0/76 | 9/45 |
| RT12 | 0/88 | 8/45 |
| RT11 | 0/68 | 13/45 |
| RT10 | 0/101 | 9/45 |
| RT9 | 0/69 | 0/45 |
| RT8 | 0/70 | 0/46, decorated 0/21 |
| RT7 | 0/91 | 2/50, decorated 2/28 |
| RT6 | 0/65 | 3/44, decorated 3/24 |
| RT5 | 0/60 | 0/44 |
| RT4 | 0/66 | 2/45 |
| RT3 | 0/72 | 4/48 |
| RT2 | 0/65 | 1/42 |
| RT1 | 0/52 | 3/32 |
| SAMPLE | - | 0/32 |
| FUZZ / KINDS | 0/18, 0/18 | - |
| declared-policy | 69/69 pass | |

Every row except RT18 is identical to the pre-fix run.

## Deviations from the brief, stated plainly

- **RT18-R07 and RT18-R08 still HOLD (`no approved fact`).** The brief allowed explicit canonical-capitalisation metadata, and I added it as `Policy.properForms`. The RT18 suite's policy cannot be edited and declares no forms. Without a declared form the verifier has no ground truth for which casing of "Community Hub" or "Member Centre" is valid. Accepting any casing on both sides would loosen exact case for proper names. These two posts therefore stay held under the shipped RT18 policy. The same shape CLEARs once forms are declared (`invariants18` "declared forms written exactly"). RT18 is 2/50, inside the 5/50 bar.
- **A determiner-led alias cannot yet carry a declared form.** `parseReportPrefix` passes the alias key with its determiner ("the release desk") and the written form without it. A `properForms` entry for such a key never matches, so that alias stays exact per-alias (fail closed). RT18 does not need it; the reporter synonyms there are declared common.
- **A stray `and`/`or` outside the topic gaps HOLDs `mixed and/or`.** The brief says to read connectors only from the gaps. I did that, and also kept a word the grammar cannot place as fail-closed rather than ignored. The behaviour matches the pre-fix code for those clauses, so no suite moved.

## Risks

- **`properForms` is new admin configuration.** Synonym support for proper names depends on the admin declaring the exact form of every alias. Until the admin UI asks for it, proper synonyms HOLD, as in RT18-R07/R08.
- **The URI-scheme rule is broad.** Any link role that begins with `word:` with no space (e.g. "note:page") is now URL-shaped and HOLDs unless it is a valid http(s) URL. No suite measured a change.
- **Percent decoding follows RFC 3986 unreserved only.** Sub-delims (`!$&'()*+,;=`) stay encoded and compare as different from their literal form. This is conservative and may hold a rare correct post.
- **Not checked.** `tsc`, live Nova extraction, AWS and AgentCore are untested. The new controls are self-written and need a fresh red team.
