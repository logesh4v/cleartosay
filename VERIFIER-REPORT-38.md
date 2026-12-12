# VERIFIER-REPORT-38 - fix round 37 (close REDTEAM-37)

Date: 2026-12-12 IST. Branch `feat/verifier-core`, from `2518b4b`. Node
v22.23.2, no install, no network. Nothing pushed. Only production
`verifier/src/pipeline.ts` and a new `verifier/test/invariants37.test.ts` were
written; no existing test file (including `redteam37.test.ts` and the
`invariants10/24/25/26/28` guard scans) was edited, and no guard consume-site
line was touched.

## Result

REDTEAM-37 is closed.

```text
node --test --experimental-strip-types test/redteam37.test.ts
# REDTEAM37 attacks=64 falseCLEAR=0
# REDTEAM37 correct=48 falseHOLD=0 rate=0.0%
# tests 113; pass 113; fail 0
```

## The cause and the fix

### Cause - a repeated status cue was consumed as the authority phrase

Seven status cues (`free`, `open`, `full`, `cancelled`, `canceled`,
`confirmed`, `included`) are also `AUTHORITY_CUES`. On a status clause the cue
is typed twice over: once as the `status` role span, once as an authority
phrase pushed into `consumedCues` by `normalizeAuthority`
(`pipeline.ts:322-337`). The leftover walk in `leftoverCheck`
(`pipeline.ts:2259-2271`) explains each consumed cue by its first whole-word
occurrence that no role span already covers. For `Entry is free free.` the
first `free` is inside the status span, so the walk skipped it (`continue`) and
covered the **second** `free` instead. Both copies were then covered, no
leftover remained, and the malformed draft CLEARed against `Entry is free.` in
both directions. Fourteen false CLEARs (`RT37-B01..B07`, both directions).

The round-28 one-occurrence-per-cue safeguard protected a cue whose copies were
both outside role spans (`officially officially` HOLDs), but not a cue whose
first copy was already owned by a status role.

### Fix - one token, one consumer

In the `consumedCuePhrases` walk, when a cue's first whole-word occurrence is
already inside another consume site (a typed role span such as a status cue),
the cue is already explained there, so the walk now stops (`break`) instead of
skipping on (`continue`) to swallow a duplicate copy outside that span:

```ts
if (covered.some(([s, e]) => i >= s && j <= e)) break;   // was: continue
ranges.push([i, j]);
break;
```

So the second `free` in `Entry is free free.` stays uncovered and is caught as
a leftover (`unparsed words: free`), and the clause HOLDs. A single status cue
is unaffected (its one occurrence is in the status span, nothing else is
consumed). A legitimate combined phrase of two **distinct** cues
(`Entry is confirmed free.`, `Entry is officially free.`) is unaffected: each
cue is a different phrase explained by its own consume site, so it still CLEARs
and still differs from the bare status. The change is one edited line (plus
comments); the `ranges.push([i, j]); break;` shape the `inv28` source-scan
guard anchors is preserved, so no guard list or existing test needed editing.

### Number-comparator cues (Sol's held cases) stay held

The 20 doubled number-comparator attacks (`RT37-B11..B20`) never reach the
authority walk; they HOLD on comparator placement / no-approved-fact, unchanged.

## Full-suite totals

Serial run under memory pressure, one worker:

```text
node --test --experimental-strip-types --test-concurrency=1 test/*.test.ts
# 2518b4b (baseline): tests 5627; pass 5506; fail 121  (107 known + 14 RT37 false CLEAR)
# fix round 37:       tests 5659; pass 5552; fail 107  (+32 new invariants37, all pass)
```

### Failing names compared with 2518b4b

Comparing the sorted failing-name sets (serial runs):

- Newly failing vs baseline (`comm -13`): **none**. No test that passed at
  `2518b4b` fails now. No stricter-only exceptions were needed.
- Newly passing vs baseline (`comm -23`): exactly the **14** REDTEAM-37 false
  CLEARs (`RT37-B01a/b` .. `RT37-B07a/b`).
- The remaining **107 failures are the known failures, unchanged by name**. By
  suite: red-team 85 (`red-team-11` 13, `-13`/`-14`/`-10` 9 each, `-12` 8, `-3`
  7, `-23` 5, `-2`/`-4`/`-6`/`-15`/`-16`/`-24`/`-27` 3 each, `-7`/`-18` 2 each),
  realistic 7, fuzz 4, sample 2, named 2, `inv22` 2, and one each in `inv6`,
  `inv18`, `inv28`, `inv32`, `clear`. These are the long-standing known-failing
  names recorded by `VERIFIER-REPORT-37.md`; none changed. The one `inv28`
  failure is the pre-existing `inv28-A ... Asha are going to replace Meena`
  copula case, not the source-scan guard (which passes).

## New test

`verifier/test/invariants37.test.ts` (32 tests, all pass). For each of the
seven status cues it asserts: the single cue CLEARs; the cue doubled in the
draft HOLDs (draft-to-source); the cue doubled in the source HOLDs
(source-to-draft); and a doubled cue HOLDs even against an identically doubled
copy (the second copy is always an uncovered leftover on both sides). Four
controls on distinct combined authority phrases: `confirmed free` and
`officially free` CLEAR against themselves, a combined phrase still differs from
the bare status, and a doubled authority cue outside any role span
(`officially officially`) HOLDs.

## Risks and what was not checked

- The fix narrows coverage in exactly one direction (more HOLDs): it only stops
  an authority phrase from reaching a duplicate copy once the cue's first
  occurrence is already consumed by a role span. It never makes a clause CLEAR
  that did not before.
- A legitimate clause that repeats the same meaning-bearing cue for emphasis is
  now held; this is the intended safe behaviour (a repeated cue no rule explains
  gives HOLD), and no corpus post exercised such a case.
- Not checked: live Nova extraction, production adapter offsets, TypeScript
  compilation beyond `--experimental-strip-types`, AWS, AgentCore, network. All
  cases use the local deterministic core with stub spans. The full suite was run
  serially because host memory was tight.
