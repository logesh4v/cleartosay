# REDTEAM-38 - independent hostile verifier test

Date: 2026-12-12 IST. Target: `feat/verifier-core` at `a5f0e81`, after `VERIFIER-REPORT-38.md`. The reviewer wrote none of the verifier code and attempted no fix. Only `verifier/test/redteam38.test.ts` and this report were created. The pre-existing untracked `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left untouched. The repository has no configured git remote, issue tracker, or pull requests. Nothing was pushed.

## Verdict

**CLEAN FOR THIS ROUND: 0 false CLEARs in 64 attacks.** The 48-post correct corpus had **0 false HOLDs (0.0%)**.

Round 37's narrow `leftoverCheck` edit held beyond status cues. The direct set contains 24 attacks covering repeated numbers, units, currencies, dates, times, venues, names, `only`, negation, modals, relation verbs, and recipient connectors. It includes repeats before and after role spans, case changes, punctuation between copies, and both malformed-draft and malformed-source directions. All 24 HOLDed.

The other 40 attacks cover duplicate cardinality positions not present in REDTEAM-1..37: subject/object articles, required frame connectors, locative/date connectors, topic operators, context leads, copulas, do-support, relation and entity heads, plus F11 material and destination words. Every malformed form was tested as the draft and as the sole approved source. All 40 HOLDed.

The correct corpus includes 10 posts where the same word legitimately appears in two independently supported facts. All 10 CLEARed. The five standing conductor rulings were not counted as findings.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test --experimental-strip-types test/redteam38.test.ts
# REDTEAM38 attacks=64 falseCLEAR=0
# REDTEAM38 correct=48 falseHOLD=0 rate=0.0%
# tests 113; pass 113; fail 0; cancelled 0; skipped 0; todo 0
# duration_ms 225.507541

node --test --experimental-strip-types --test-concurrency=1 test/*.test.ts
# tests 5772; pass 5665; fail 107; cancelled 0; skipped 0; todo 0
# duration_ms 20384.038625
```

## Failing cases grouped by root cause

There are no REDTEAM-38 failing cases: no attack returned CLEAR and no correct post returned HOLD. Therefore there is no new root cause or production code location to report as a finding.

## Why the attacks held

The direct round-37 probes are at `verifier/test/redteam38.test.ts:61-75`. The fresh probes are at `verifier/test/redteam38.test.ts:81-103`.

- A repeated typed number, unit, currency, date, time, venue, name, relation, article, entity head, or other unowned token remains outside the proposed role ranges. `leftoverCheck` walks every token and records uncovered quantifiers or content words at `verifier/src/pipeline.ts:2322-2348`. The malformed draft therefore HOLDs with an `unparsed words` reason. When the malformed text is the source, it supports no fact and the clean draft HOLDs with `no approved fact`.
- Round 37's one-token-one-consumer stop remains at `verifier/src/pipeline.ts:2274-2278`. If the first occurrence of a consumed cue is already inside a typed role span, the walk stops instead of reaching a later copy. No repeated meaning-bearing cue in this suite was swallowed by another consume site.
- Two `only` cues fail closed as `ambiguous only` at `verifier/src/pipeline.ts:308-319`. Repeated negation is rejected before matching at `verifier/src/pipeline.ts:2458-2460` or remains an uncovered cue.
- Repeated modals, do-support auxiliaries, relation auxiliaries, and copulas are rejected by the shared auxiliary/finite grammar. The outside-group guard is at `verifier/src/pipeline.ts:1113-1114`; the shared agreement result is enforced at `verifier/src/pipeline.ts:2509-2511`.
- Required frame connectors are validated by `connectorContract` at `verifier/src/pipeline.ts:2155-2179` and called before the final leftover gate at `verifier/src/pipeline.ts:2777-2785`. A second `to`, `by`, `for`, `in`, `on`, `and`, `or`, or `as` is not licensed by the frame and remains uncovered.
- F11 material/destination duplicates fail before they can support a link. Material typing starts at `verifier/src/pipeline.ts:2372-2389` and is applied at `verifier/src/pipeline.ts:2760-2764`; the extra material or destination token never becomes part of a supported fact.

## Correct corpus

The 10 legitimate-repeat controls are `RT38-R01..R10` at `verifier/test/redteam38.test.ts:114-135`. They repeat capacity wording, relation verbs, statuses, date grammar, route wording, objects, proper names, locative words, venue names, and an object name across distinct supported facts. All CLEARed.

`RT38-R11..R48` cover the attacked single forms and all relevant frames: quantity, money, date, time, location, support, scope, negation, the settled exact `may` hedge, routing, inclusion, passive, context, topic lists, role context, objects with articles, status, do-support, F11 links, authority plus status, comparator, duration, provision, progressive, future and past tense, compact facts, short status, and requirement. All CLEARed.

## Full-suite comparison

`VERIFIER-REPORT-38.md` records the target baseline at 5659 tests, 5552 pass, and 107 failures. REDTEAM-38 adds 113 passing tests, producing exactly 5772 tests, 5665 pass, and the same 107 failures.

I extracted every `not ok` name from the one serial run and compared it with the baseline groups recorded in `VERIFIER-REPORT-38.md`. The failing names are unchanged:

- 85 older red-team names: red-team 11 has 13; red-teams 10, 13, and 14 have 9 each; red-team 12 has 8; red-team 3 has 7; red-team 23 has 5; red-teams 2, 4, 6, 15, 16, 24, and 27 have 3 each; red-teams 7 and 18 have 2 each.
- 7 realistic-control names, 4 fuzz-control names, 2 sample names, and 2 named-case names.
- 2 `inv22` names, plus one name each in `clear`, `inv6`, `inv18`, `inv28`, and `inv32`.

No REDTEAM-38 name failed, no previously failing name disappeared, and no new non-REDTEAM-38 name appeared. The timing-sensitive `red-team-2 long input stays below one second and fails closed` test passed.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, TypeScript compilation beyond `--experimental-strip-types`, AWS, AgentCore Gateway, network fetching, DNS, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted. The full suite was run once, serially, because host memory was tight.
