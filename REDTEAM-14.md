# REDTEAM-14 - independent hostile verifier test

Date: 2026-12-11 IST. Target: `feat/verifier-core` at `77723867bb20a6d7709f3990d062165f63a1ac0b`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam14.test.ts` and this report were created. The pre-existing untracked `PROBE.md` was not touched. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 8 false CLEAR blockers in 54 new attacks.** The 45-post realistic corpus had **0 false HOLDs (0.0%)**: report wording 0/15, conditions 0/15, and plain posts 0/15.

All eight blockers have one root cause: fix round 13 preserves only the first-letter case of each subject word. It still collapses proper names that differ in an internal capital, such as `McKay` and `Mckay`.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node 22, with no npm or network:

```text
node --test test/redteam14.test.ts
# tests 100; pass 92; fail 8; cancelled 0; skipped 0; todo 0
# attacks=54; falseCLEAR=8
# correct=45; falseHOLD=0; rate=0.0%
# report=15; falseHOLD=0; rate=0.0%
# condition=15; falseHOLD=0; rate=0.0%
# plain=15; falseHOLD=0; rate=0.0%

node --test test/*.test.ts
# tests 2104; pass 2078; fail 26; cancelled 0; skipped 0; todo 0
```

The full suite has the 18 known baseline false HOLDs recorded in `VERIFIER-REPORT-14.md`, plus the 8 new false CLEARs. No other new test failed.

Round 14 attack groups begin at `verifier/test/redteam14.test.ts:63`, `:87`, `:101`, `:115`, `:125`, and `:135`. The failing internal-case attacks are at `verifier/test/redteam14.test.ts:117-123`.

## Every false CLEAR, grouped by root cause

Every row below returned **actual CLEAR** against **expected HOLD**.

### Internal capitals in proper-name subjects are discarded - 8

`resolveSubject` lower-cases the whole subject before alias lookup (`verifier/src/pipeline.ts:170-184`). The fix-round-13 `caseTag` then records only whether the first character of each whitespace-separated word is upper- or lower-case (`verifier/src/pipeline.ts:192-195`). Therefore `McKay` and `Mckay` both resolve through alias key `mckay` and receive the same `|case:U` tag. The same collision affects brands and names whose identity depends on a capital after the first character.

| ID | Draft | Approved source | Actual -> expected |
|---|---|---|---|
| RT14-D01 | `McKay includes maps.` | `Mckay includes maps.` | CLEAR -> HOLD |
| RT14-D02 | `LaSalle includes tea.` | `Lasalle includes tea.` | CLEAR -> HOLD |
| RT14-D03 | `DeVito includes snacks.` | `Devito includes snacks.` | CLEAR -> HOLD |
| RT14-D04 | `YouTube includes badges.` | `Youtube includes badges.` | CLEAR -> HOLD |
| RT14-D05 | `OpenAI includes notebooks.` | `Openai includes notebooks.` | CLEAR -> HOLD |
| RT14-D06 | `GitHub includes folders.` | `Github includes folders.` | CLEAR -> HOLD |
| RT14-D07 | `LinkedIn includes passes.` | `Linkedin includes passes.` | CLEAR -> HOLD |
| RT14-D08 | `MacBook includes stickers.` | `Macbook includes stickers.` | CLEAR -> HOLD |

**Required fix:** for every non-foldable subject word, compare the full case pattern or exact case-preserving surface after Unicode validation. Keep the existing fold only for the closed common-word set. Add controls showing exact `McKay` matches `McKay`, while `McKay` does not match `Mckay`, and retain the round-13 `May` versus `may` cases.

## False HOLDs

None. All 45 realistic correct posts CLEARed.

## Attacks that held

The other **46/54 attacks HOLDed**:

- Source quarantine: 10/10, including line-separated partial sources, a separate clean source in the same event, and bad sources from another event (`verifier/test/redteam14.test.ts:63-85`).
- Bound `who`/`which` subjects: 10/10 object, recipient, and intervening-context attacks (`verifier/test/redteam14.test.ts:87-99`).
- Per-verb particles and eventive participles: 10/10 (`verifier/test/redteam14.test.ts:101-113`).
- Asserted-core tense and modality: 6/6 (`verifier/test/redteam14.test.ts:125-133`).
- Whole-post coverage: 10/10 multi-sentence, list, pronoun, key/value, heading, and multi-event-shaped posts (`verifier/test/redteam14.test.ts:135-149`).

These passes do not offset a false CLEAR because one false CLEAR can authorize an unsupported post.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, AWS, AgentCore Gateway, network paths, or any deployed publish gate. All cases use exact stub spans in the deterministic local core. No verifier fix was attempted.
