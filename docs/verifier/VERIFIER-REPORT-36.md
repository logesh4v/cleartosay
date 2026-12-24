# VERIFIER-REPORT-36 - fix round 35 (close REDTEAM-35)

Date: 2026-12-12 IST. Branch `feat/verifier-core`, from `991f70c`. Node v22.23.2,
no install, no network. Nothing pushed. Only production `verifier/src/pipeline.ts`
and a new `verifier/test/invariants35.test.ts` were written; no existing test
file (including `redteam35.test.ts`) was edited.

## Result

REDTEAM-35 is closed.

```text
node --test --experimental-strip-types test/redteam35.test.ts
# REDTEAM35 attacks=64 falseCLEAR=0
# REDTEAM35 correct=48 falseHOLD=0 rate=0.0%
# tests 113; pass 113; fail 0
```

Both of REDTEAM-35's root causes are fixed as general rules across every entity
role (subject, object, recipient, topic) and both directions.

## The two causes and the fixes

### Cause 1 - a determiner-led declared alias collapsed after the determiner was stripped

Two configured aliases whose approved forms each begin with a determiner
(`the north desk` -> `north-the`, `our north desk` -> `north-our`) resolved to
the same identity: the guard `properDeterminer` validated the full form, then
`entityIdentity` stripped the leading determiner and looked up the bare
`north desk`, so both surfaces fell back to one unconfigured identity and
CLEARed against each other.

Fix - carry the complete alias, no second lookup after stripping, in two places:

- `entityIdentity` (`verifier/src/pipeline.ts`, the determiner branch): before
  stripping, if the whole determiner-led surface is itself a configured alias,
  it is resolved as that alias through `aliasIdentity` on the full form. This
  covers subject and topic identity.
- `typeClause`'s `nounOf` helper: when the whole object/recipient role span is a
  configured alias, the identity noun is the complete span form (determiner
  included). `objId`/`recId` still read `entityIdentity(objNoun.noun, ...)` /
  `entityIdentity(recNoun.noun, ...)` unchanged, so the `invariants15` entity-slot
  source scan still holds. The quantifier (`nr.det`) is untouched, so quantifier
  comparison is unchanged.

"The North Desk" and "Our North Desk" now keep `north-the` and `north-our`;
their exact declared forms still CLEAR against themselves in every role
(RT35-R17..R20).

### Cause 2 - a configured proper alias with no `properForms` row bypassed the guard

`Hall C` is a configured, non-common alias with no `properForms` entry. The
round-34 guard used `declaredProperForm`, which returns a form only when
`properForms` has the alias, so `Hall C` was treated as outside the guard and
`The Hall C` / `Our Hall C` were stripped to `hall-c` and CLEARed.

Fix - in `properDeterminer`, a configured alias that is not declared common is a
proper name whether or not it has a `properForms` row. This is applied when the
policy uses the proper-form regime (any `Policy.properForms` is declared): a
missing row then means no determiner-led form is approved, so `The Hall C` /
`Our Hall C` HOLD in every role. A missing row is never an exemption.

Regime gate: a policy with no `properForms` regime at all keeps a determiner as
strippable grammar (unchanged round-34 behaviour). This is required so a
no-regime policy that configures a generic alias such as `"the workshop"` does
not start holding ordinary "The workshop ..." posts. Without the gate, the
round-34 behaviour would regress 158 previously-passing control CLEARs across
`redteam10-15`, `invariants14/15` and `declared-policy` (verified by a full-suite
run). The gate keeps cause-2 strictly scoped to the policies REDTEAM-35 exercises
(its `NO_FORM_POLICY` declares `properForms` for its other aliases) and matches
the report's own framing that a missing row is only an incomplete declaration
inside a policy that uses forms.

## Full-suite totals

Serial run under memory pressure, one worker:

```text
node --test --experimental-strip-types --test-concurrency=1 test/*.test.ts
# 991f70c (baseline): tests 5360; pass 5237; fail 123   (107 known + 16 REDTEAM-35 false CLEARs)
# fix round 35:        tests 5383; pass 5276; fail 107   (+23 new invariants35, all pass)
```

### Failing names compared with 991f70c

Comparing the sorted failing-name sets:

- Newly failing vs baseline (`comm -13`): **none**. No test that passed at
  991f70c fails now. No stricter-only exceptions were needed.
- Newly passing vs baseline (`comm -23`): exactly the **16** REDTEAM-35 false
  CLEARs, `red-team-35 attack RT35-A05a/A05b/A06a/A06b/A07a/A07b/A08a/A08b`
  (cause 1) and `RT35-A09a/A09b/A10a/A10b/A11a/A11b/A12a/A12b` (cause 2).
- The remaining **107 failures are the known failures, unchanged by name**. By
  suite: red-team 85 (mostly `redteam6/7` decorated and `redteam4` realistic),
  realistic 7, fuzz 4, sample 2, named 2, `inv22` 2, and one each in `inv6`,
  `inv18`, `inv28`, `inv32`, `clear`. These are the long-standing known-failing
  names recorded by the preceding reports; none changed.

The intermittent `red-team-2 long input stays below one second and fails closed`
timing guard passed under `--test-concurrency=1` in both runs (it is host-load
dependent, as earlier reports note).

## New test

`verifier/test/invariants35.test.ts` (23 tests, all pass). It covers both causes
in subject, object, recipient and topic roles and both directions, with controls
that each exact declared determiner-led form (cause 1) and the bare exact proper
alias (cause 2) still CLEAR, plus a regime-gate lock: with no `properForms`
regime a determiner before a configured alias stays grammar and still CLEARs.

## Risks and what was not checked

- The cause-2 guard is scoped to policies that declare `properForms`. A policy
  that intends its aliases to be proper names but declares no `properForms` at
  all would still treat a leading determiner as strippable grammar; such a policy
  should declare forms (or `caseInsensitive`) for its aliases.
- `entityIdentity`'s new full-form branch and `nounOf`'s override fire only when
  the whole determiner-led surface is a literal key in `policy.aliases`, so they
  change nothing for ordinary determiner-led spans; this is policy-opt-in by
  configuration.
- Not checked: live Nova extraction, production adapter offsets, TypeScript
  compilation beyond `--experimental-strip-types`, AWS, AgentCore, network. All
  cases use the local deterministic core with stub spans.
