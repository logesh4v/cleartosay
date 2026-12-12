# REDTEAM-36 - independent hostile verifier test

Date: 2026-12-12 IST. Target: `feat/verifier-core` at `e50633c`, after `VERIFIER-REPORT-36.md`. The reviewer wrote none of the verifier code and attempted no fix. Only `verifier/test/redteam36.test.ts` and this report were created. The pre-existing untracked `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left untouched. The repository has no configured git remote, issue tracker, or pull requests. Nothing was pushed.

## Verdict

**NOT CLEAN: 26 false CLEARs in 64 fresh attacks.** The 48-post correct corpus had **2 false HOLDs (4.2%)**.

One adjacent-determiner boundary causes all 26 false CLEARs. A configured alias such as `The North Desk` is present in the text, but the extractor proposes `North Desk` as the entity span and leaves `The` as the adjacent determiner. The verifier validates the complete determiner-led form, then resolves only the bare span. Distinct configured entities therefore become one bare entity.

The same boundary causes both false HOLDs in topic lists. The verifier validates the adjacent determiner but neither adds it to topic identity nor covers it as grammar, so exact-source posts HOLD with `unparsed words: our`.

The suite contains 24 attacks aimed directly at fix-round-35 behavior. It checks complete determiner-led alias identity with and without a `properForms` regime, plus a configured proper alias with a missing form row. All 24 HOLDed. The other 40 attacks use fresh ground absent from REDTEAM-1..35: the determiner sits immediately outside the proposed entity role span. This is tested in subject, object, recipient, and topic roles, both directions, under policies with and without `properForms`, including a separately configured bare alias.

The correct corpus contains 16 determiner-before-configured-name controls: 8 with `properForms` and 8 without it. The five standing conductor rulings were not counted as findings.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test --experimental-strip-types test/redteam36.test.ts
# tests 113; pass 85; fail 28; cancelled 0; skipped 0; todo 0
# REDTEAM36 attacks=64 falseCLEAR=26
# REDTEAM36 correct=48 falseHOLD=2 rate=4.2%
# duration_ms about 170

node --test --experimental-strip-types --test-concurrency=1 test/*.test.ts
# tests 5496; pass 5361; fail 135; cancelled 0; skipped 0; todo 0
# duration_ms 11688.037416
```

The target report recorded 5383 tests, 5276 pass, and 107 fail. REDTEAM-36 adds 113 tests: 85 pass and 28 fail. The full totals equal that baseline plus this suite exactly.

I extracted every `not ok` name from the serial run. Removing the 28 REDTEAM-36 names leaves 107 names, the same retained set recorded at the target: the same clear/sample/fuzz/named/invariant names, realistic controls, ruled RT23 hedge cases, and older red-team correct controls. No prior failure name disappeared or changed, and the timing-sensitive `red-team-2 long input stays below one second and fails closed` test passed. The other 28 failures are exactly the 26 false-CLEAR and 2 false-HOLD names below.

## False CLEARs, grouped by root cause

### Adjacent determiner is validated, then omitted from alias identity - 26

The fixture declares five separate entities: bare `North Desk`, `The North Desk`, `Our North Desk`, `This North Desk`, and `A North Desk`. Their canonical ids and forms are distinct at `verifier/test/redteam36.test.ts:17-33`. Policies with and without `properForms` are defined at `verifier/test/redteam36.test.ts:34-42`. In the fresh cases, the text contains the complete configured alias while the proposed entity span begins at `North Desk` (`verifier/test/redteam36.test.ts:73-81`, `verifier/test/redteam36.test.ts:112-130`).

| IDs | Policy and role | Result |
|---|---|---|
| `RT36-B01a..B03b` | `The` vs `Our`, with `properForms`, subject/object/recipient, both directions | 6 false CLEARs |
| `RT36-B05a..B07b` | `The` vs `Our`, no `properForms`, subject/object/recipient, both directions | 6 false CLEARs |
| `RT36-B09a..B11b` | `This` vs `Our`, with `properForms`, subject/object/recipient, both directions | 6 false CLEARs |
| `RT36-B13a..B15b` | `This` vs `Our`, no `properForms`, subject/object/recipient, both directions | 6 false CLEARs |
| `RT36-B17a`, `RT36-B17b` | configured `The North Desk` vs separately configured bare `North Desk`, subject, both directions | 2 false CLEARs |

Mechanism:

1. `properDeterminer` sees the adjacent token and reconstructs the full lookup. When that full form is approved, `verifier/src/pipeline.ts:1674-1675` continues without returning which alias it selected.
2. `nounRole` records the adjacent determiner only as `detRange` and returns the bare role span as `noun` at `verifier/src/pipeline.ts:1597-1604`.
3. The round-35 complete-alias restoration explicitly runs only when `!nr.detRange` at `verifier/src/pipeline.ts:2694-2695`. It therefore cannot restore an alias whose determiner is adjacent to the span.
4. Subjects resolve from the bare `roles.subject` at `verifier/src/pipeline.ts:2490-2492`. Objects and recipients resolve the bare `noun` at `verifier/src/pipeline.ts:2753-2755`. `the`, `this`, and `our` all normalize to `DEF` at `verifier/src/pipeline.ts:1572-1574`, so quantifier comparison does not distinguish them.

The topic versions (`B04`, `B08`, `B12`, `B16`) fail closed instead of CLEARing because their adjacent determiner is left unparsed. The configured-full-versus-bare object and recipient versions (`B18`, `B19`) HOLD on the quantifier difference, while `B20` also fails closed. These 14 cases account for the remaining fresh attacks that HOLDed.

A complete configured alias must retain its canonical identity whether the extractor includes the determiner in the role span or leaves the grammatical determiner immediately adjacent to it. Validation alone is insufficient because the selected alias is discarded before slot construction.

## False HOLDs, grouped by root cause

### Adjacent determiner on a topic is validated but never covered - 2

- `RT36-R08`: `The summit covers Our North Desk.` under a `properForms` policy.
- `RT36-R16`: the same exact-source post under a policy with no `properForms` property.

Both posts are backed by an identical approved source and use a configured alias. Both HOLD with `unparsed words: our`.

`properDeterminer` accepts the complete adjacent form at `verifier/src/pipeline.ts:1674-1675`, but the `covered` ranges begin with the proposed role spans at `verifier/src/pipeline.ts:2676-2680`. Topic identity later maps only `roles.topics` through `entityIdentity` at `verifier/src/pipeline.ts:2788-2791`; topics do not pass through `nounRole`, so the adjacent determiner is neither attached to identity nor added to coverage. The leftover gate then rejects a correct exact-source post.

## Attacks that held

The other **38/64 attacks HOLDed**:

- All 24 direct round-35 attacks (`RT36-A01a..A12b`) held. Complete determiner-led spans stayed distinct with and without `properForms`, and the missing-form-row policy rejected the undeclared `The Hall C` form.
- The 8 adjacent-determiner topic attacks (`RT36-B04a/b`, `B08a/b`, `B12a/b`, `B16a/b`) failed closed on the uncovered determiner.
- `RT36-B18a/b` and `B19a/b` held on object/recipient quantifier differences between `The North Desk` and bare `North Desk`.
- `RT36-B20a/b` failed closed rather than collapsing the topic alias.

## Correct corpus

**46/48 correct posts CLEARed.** `RT36-R01..R08` use configured determiner-led names under a `properForms` regime; `RT36-R09..R16` repeat the coverage with no `properForms` property. These include full role spans and noun-only spans across subject, object, recipient, and topic roles. `R08` and `R16` are the two false HOLDs above.

The remaining 32 controls cover proper and common names, status and context, scheduled dates and times, missing-form-row bare names, the settled exact hedge, tense, price, capacity, duration, location, progressives, links, compact facts, an approved short form, and provision.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, TypeScript compilation beyond Node type stripping, AWS, AgentCore Gateway, network fetching, DNS, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted. The full suite was run once, serially, because host memory was tight.
