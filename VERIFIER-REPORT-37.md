# VERIFIER-REPORT-37 - fix round 36 (close REDTEAM-36)

Date: 2026-12-12 IST. Branch `feat/verifier-core`, from `262a085`. Node
v22.23.2, no install, no network. Nothing pushed. Only production
`verifier/src/pipeline.ts` and a new `verifier/test/invariants36.test.ts` were
written; no existing test file (including `redteam36.test.ts` and the
`invariants10/24/25/26` guard scans) was edited.

## Result

REDTEAM-36 is closed.

```text
node --test --experimental-strip-types test/redteam36.test.ts
# REDTEAM36 attacks=64 falseCLEAR=0
# REDTEAM36 correct=48 falseHOLD=0 rate=0.0%
# tests 113; pass 113; fail 0
```

The one root cause is fixed as a single general rule in every entity role
(subject, object, recipient, topic), both directions, with and without a
`properForms` regime.

## The cause and the fix

### Cause - identity re-derived from the bare span after a longer form was validated

A configured alias such as `The North Desk` was present in the text, but the
extractor proposed `North Desk` as the entity span and left `The` as an adjacent
determiner. The proper-name guard (`properDeterminer`) validated the complete
determiner-led surface, then identity resolved only the bare span. So the four
distinct configured entities (`north desk`, `the north desk`, `our north desk`,
`this north desk`) collapsed into one bare id, and distinct declared aliases
CLEARed against each other (26 false CLEARs). The same adjacent determiner on a
topic was validated but never covered, so a correct exact-source topic post HOLD
with `unparsed words: our` (2 false HOLDs, RT36-R08/R16).

Round 35 had fixed this only when the determiner sat INSIDE the role span
(`!nr.detRange`); a determiner left just outside the span was still dropped.

### Fix - one identity-surface function, used by every role, span-boundary-independent

`identitySurface(text, sp, nr, policy)` in `pipeline.ts` decides the compared
surface once, from the validated text:

- if the determiner is inside the span, the span text is the identity surface
  (unchanged);
- if a determiner sits just outside the span (`nr.detRange`) and the full
  `determiner + name` surface is a configured alias, that full surface is the
  identity surface, so `entityIdentity` resolves it as that alias
  (`the north desk` -> `north-the`, `our north desk` -> `north-our`);
- otherwise the bare span is the identity surface and the leading determiner
  stays plain grammar (the round-35 no-regime ruling), covered by the caller.

Every role now resolves identity through it, and no role re-derives identity
from the bare span after a longer form was validated:

- **subject**: `resolveSubject` is called with the subject span's
  `identitySurface` instead of the raw role string. `entityIdentity(raw, ...)`
  inside `resolveSubject` is unchanged (its `raw` is now the validated surface).
- **object / recipient**: the per-span helper `nounOfSpan` sets the identity
  noun to `identitySurface(...)`, so `objId = objNoun ? entityIdentity(objNoun.noun, ...)`
  and the recipient line are textually unchanged (the `invariants15` entity-slot
  source scan still holds). The quantifier (`nr.det`) is untouched, so the
  `a/the/none` quantifier comparison on objects and recipients is unchanged.
- **topic**: topics do not pass through `nounOf`, so the topic loop maps each
  topic span through the same `nounOfSpan`, which both gives the topic its
  identity surface and covers the adjacent determiner. `roles.topics` is remapped
  in place, so `items = roles.topics.map((t) => entityIdentity(t, policy))` is
  textually unchanged.

The B-series object/recipient attacks now HOLD on the entity slot itself
(`slot object` / `slot recipient` from `verify.ts`, both sides typed, one
differing slot), not on a coincidental coverage failure; the subject and topic
versions HOLD on `no approved fact` / the topic object key. The Hall-C
missing-form-row attacks (RT36-A09..A12) still HOLD in `properDeterminer` as in
round 35.

### No new consume site; no guard-list edit

Covering the topic's adjacent determiner needed the determiner-coverage consume
site, not a second one. Topic coverage was routed through the single existing
`if (nr.detRange) covered.push(nr.detRange);` line inside `nounOfSpan` (shared by
object, recipient and topic spans), so the set of consume sites in `typeClause`
is unchanged. The `invariants10/24/25/26` source scans pass without edits.

## Full-suite totals

Serial run under memory pressure, one worker:

```text
node --test --experimental-strip-types --test-concurrency=1 test/*.test.ts
# 262a085 (baseline): tests 5496; pass 5361; fail 135  (107 known + 26 false CLEAR + 2 false HOLD)
# fix round 36:        tests 5514; pass 5407; fail 107  (+18 new invariants36, all pass)
```

### Failing names compared with 262a085

Comparing the sorted failing-name sets (serial runs):

- Newly failing vs baseline (`comm -13`): **none**. No test that passed at
  `262a085` fails now. No stricter-only exceptions were needed.
- Newly passing vs baseline (`comm -23`): exactly the **28** REDTEAM-36
  failures - the 26 false CLEARs (`RT36-B01..B20`, `RT36-B17`) and the 2 false
  HOLDs (`RT36-R08`, `RT36-R16`).
- The remaining **107 failures are the known failures, unchanged by name**. By
  suite: red-team 85 (`red-team-11` 13, `-13`/`-14`/`-10` 9 each, `-12` 8, `-3`
  7, `-23` 5, `-15`/`-16`/`-2`/`-24`/`-27`/`-4`/`-6` 3 each, `-7`/`-18` 2 each),
  realistic 7, fuzz 4, sample 2, named 2, `inv22` 2, and one each in `inv6`,
  `inv18`, `inv28`, `inv32`, `clear`. These are the long-standing known-failing
  names recorded by the preceding reports; none changed.

The intermittent `red-team-2 long input stays below one second and fails closed`
timing guard passed under `--test-concurrency=1` (it is host-load dependent, as
earlier reports note).

## New test

`verifier/test/invariants36.test.ts` (18 tests, all pass). For each role
(subject, object, recipient, topic) and both directions it asserts the same
draft/source pair gives the same verdict whether the determiner is inside the
proposed span or just outside it: distinct configured aliases HOLD both ways,
and an exact declared determiner form (`The`/`Our`/`This North Desk`) CLEARs both
ways. It runs under a `properForms` regime and the no-regime gate. Two no-regime
grammar controls show the article form clears and is boundary-independent in
every role, and that a leading article resolves to the bare id across the span
boundary on the roles with no determiner quant (subject, topic).

## Risks and what was not checked

- On objects and recipients a leading article is a compared quantifier slot
  (`a`/`the`/`none`, REDTEAM4 invariant 3), so `The North Desk` and a bare
  `North Desk` rightly differ there; this is identity-independent and unchanged.
  The identity-surface fix only governs which configured alias id a role
  resolves to, never the quantifier.
- `identitySurface` extends to the adjacent determiner only when the full
  `determiner + name` surface is a literal key in `policy.aliases`, so it changes
  nothing for ordinary determiner-led spans; it is policy-opt-in by configuration.
- The topic remap aligns `roles.topics[i]` with the i-th `topics` span by index,
  which holds because both are built from the extractor's `spans.topics` array in
  the same order; a guard (`topicSpans.length === roles.topics.length`) skips the
  remap if they ever diverge.
- Not checked: live Nova extraction, production adapter offsets, TypeScript
  compilation beyond `--experimental-strip-types`, AWS, AgentCore, network. All
  cases use the local deterministic core with stub spans.
