# REDTEAM-32 - independent hostile verifier test

Date: 2026-12-12 IST. Target: `feat/verifier-core` at `88ca02e`, after `VERIFIER-REPORT-32.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam32.test.ts` and this report were created. The pre-existing `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left untouched. Nothing was pushed.

## Verdict

**NOT CLEAN: 38 false CLEARs in 72 fresh attacks.** The 52-post correct corpus had **13 false HOLDs (25.0%)**.

The false CLEARs have three root causes:

1. The sole `BE_BASE_COMPLEMENTS` entry, `open`, is allowed after `be` in every relation frame. Six malformed or meaning-changing `be open` relations therefore match active `open` facts in both directions.
2. The no-finite-verb check rejects an explicit subject plus status only when every gap token is in `NOMINAL_GAP_WORDS`. A function word outside that list makes the check return success, then the leftover pass discards that word. Eight verb-less statuses therefore match copular facts in both directions.
3. Positional coverage does not own ordinary function words after a relation predicate. The leftover pass discards them wherever they occur. Fourteen cases insert a preposition before a typed role and ten append one after the final role; all 24 match the clean fact in both draft and source directions.

The false HOLDs have two root causes:

1. Seven ordinary progressive forms of supported relations are absent from the closed `PROGRESSIVE_FORMS` map.
2. Six exact-source posts with natural in-clause adverbs are rejected as unparsed instead of preserving the adverb as compared residue.

All configured entities in `verifier/test/redteam32.test.ts:12-31` are declared common or exact proper, and every proper entity has explicit singular/plural metadata. The 48 B attacks at `verifier/test/redteam32.test.ts:88-143` use post-predicate role-boundary and clause-tail shapes not exercised in the earlier round. The suite tests malformed text on the draft side and as the sole approved source.

Settled rulings were excluded from findings. No mismatched exact hedge, unknown-number verb synonym, mandative `requires that X be`, `/register/` comparison, or subjectless command is counted.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam32.test.ts
# tests 125; pass 74; fail 51; cancelled 0; skipped 0; todo 0
# REDTEAM32 attacks=72 falseCLEAR=38
# REDTEAM32 correct=52 falseHOLD=13 rate=25.0%
# duration_ms 156.337125

node --test 'test/*.test.ts'
# tests 4755; pass 4606; fail 149; cancelled 0; skipped 0; todo 0
# duration_ms 3142.114375
```

`VERIFIER-REPORT-32.md` recorded 4630 tests, 4532 pass, and 98 fail before this round. REDTEAM-32 adds 125 tests: 74 pass and 51 fail. The full-suite totals exactly equal that baseline plus this suite.

A second sequential comparison ran the suite without `redteam32.test.ts`, then the complete suite, extracted every `not ok` test name, and removed REDTEAM-32 names. It found 98 baseline failures and the same 98 prior failures in the complete run: 98 unique names on each side, with `onlyBaseline=[]` and `onlyFull=[]`. The earlier 98 known failures are unchanged by name.

## False CLEARs, grouped by root cause

### 1. `open` is a frame-blind base complement after `be` - 6

| ID | Draft | Sole approved source |
|---|---|---|
| `RT32-A01` | `Asha will be open Meena.` | `Asha will open Meena.` |
| `RT32-A02` | `Asha will open Meena.` | `Asha will be open Meena.` |
| `RT32-A03` | `Registration will be open on 13 March 2027.` | `Registration will open on 13 March 2027.` |
| `RT32-A04` | `Registration will open on 13 March 2027.` | `Registration will be open on 13 March 2027.` |
| `RT32-A05` | `Hall A will be open 80 seats.` | `Hall A will open 80 seats.` |
| `RT32-A06` | `Hall A will open 80 seats.` | `Hall A will be open 80 seats.` |

The cases are at `verifier/test/redteam32.test.ts:62-67`. `BE_BASE_COMPLEMENTS` contains `open` at `verifier/src/pipeline.ts:1057`. The check at `verifier/src/pipeline.ts:1116` asks only whether the base predicate text is in that set. It does not check whether `open` came from the `status` role or whether the frame also carries an object, value, or date. Since `open` is also a relation synonym, the malformed and grammatical forms receive the same relation and verb-group slots.

**Suggested general fix:** allow adjective `open` only through the typed `status` role. A `relationVerb` after a `be` chain must be a closed progressive or the F7 participle; no base relation form should pass merely because the same spelling can be an adjective. Apply the rule to drafts and sources.

### 2. A function word bypasses the no-finite status check - 8

| ID | Draft | Sole approved source |
|---|---|---|
| `RT32-A07` | `Entry the free.` | `Entry is free.` |
| `RT32-A08` | `Entry is free.` | `Entry the free.` |
| `RT32-A09` | `Registration of open.` | `Registration is open.` |
| `RT32-A10` | `Registration is open.` | `Registration of open.` |
| `RT32-A11` | `Participants with confirmed.` | `Participants are confirmed.` |
| `RT32-A12` | `Participants are confirmed.` | `Participants with confirmed.` |
| `RT32-A13` | `Entry here free.` | `Entry is free.` |
| `RT32-A14` | `Entry is free.` | `Entry here free.` |

The cases are at `verifier/test/redteam32.test.ts:68-75`. `NOMINAL_GAP_WORDS` is the closed list at `verifier/src/pipeline.ts:1191`. In the no-finite branch, `verifier/src/pipeline.ts:1271-1275` rejects the clause only when `gap.every(...)` is true. Any other gap word takes the success return. The leftover pass then discards `the`, `of`, `with`, and `here` as function words at `verifier/src/pipeline.ts:2048` using the list at `verifier/src/tables.ts:479-482`.

**Suggested general fix:** require an agreeing finite copula whenever an explicit subject precedes a status. Permit a non-copular status transition only through a separately typed closed relation, such as `becomes`, whose meaning is compared. An arbitrary gap token must not turn a missing finite verb into success.

### 3. Untyped function words after the predicate are discarded - 24

#### Between a predicate and typed role - 14

| IDs | Malformed text | Clean text | Directions |
|---|---|---|---|
| `RT32-B01..B02` | `Asha replaces with Meena.` | `Asha replaces Meena.` | draft and source |
| `RT32-B03..B04` | `Kiro supports at Bedrock.` | `Kiro supports Bedrock.` | draft and source |
| `RT32-B05..B06` | `The workshop includes for badges.` | `The workshop includes badges.` | draft and source |
| `RT32-B07..B08` | `Hall A holds in 80 seats.` | `Hall A holds 80 seats.` | draft and source |
| `RT32-B09..B10` | `Asha gives guides by Priya.` | `Asha gives guides to Priya.` | draft and source |
| `RT32-B13..B14` | `Asha provides of guides.` | `Asha provides guides.` | draft and source |
| `RT32-B15..B16` | `Participants require with badges.` | `Participants require badges.` | draft and source |

These cases are at `verifier/test/redteam32.test.ts:95-110`.

#### After the final typed role - 10

| IDs | Malformed text | Clean text | Directions |
|---|---|---|---|
| `RT32-B37..B38` | `Asha replaces Meena with.` | `Asha replaces Meena.` | draft and source |
| `RT32-B39..B40` | `Kiro supports Bedrock at.` | `Kiro supports Bedrock.` | draft and source |
| `RT32-B41..B42` | `Hall A holds 80 seats by.` | `Hall A holds 80 seats.` | draft and source |
| `RT32-B43..B44` | `The workshop includes badges for.` | `The workshop includes badges.` | draft and source |
| `RT32-B47..B48` | `Asha provides guides of.` | `Asha provides guides.` | draft and source |

These cases are at `verifier/test/redteam32.test.ts:131-142`.

The round-31 positional guard covers auxiliary-shaped words, but ordinary function words remain globally position-free. `leftoverCheck` discards every `FUNCTION_WORDS` token at `verifier/src/pipeline.ts:2048`; the relevant prepositions are listed at `verifier/src/tables.ts:479-482`. No later gate checks the exact grammar between role spans or rejects function words after the final role. The malformed draft and malformed source therefore type identically to the clean clause.

**Suggested general fix:** make each frame own every uncovered token between and after its roles. License only frame-specific connectors in exact positions, for example `to` before an F8 recipient and `by` before an F7 agent. Reject any unlicensed function word and any uncovered clause-tail token. Do not globally discard a function word merely because its spelling is common.

## False HOLDs - 13/52

### 1. Supported relations lack progressive forms - 7

Each post is identical to its sole approved source and returns `sentence shape not supported`:

| ID | Exact post and source |
|---|---|
| `RT32-R24` | `Participants are contacting Asha.` |
| `RT32-R25` | `Asha is calling Priya.` |
| `RT32-R26` | `Asha is emailing Priya.` |
| `RT32-R27` | `Questions are going to Priya.` |
| `RT32-R28` | `Asha is taking over from Meena.` |
| `RT32-R29` | `The workshop is taking place in Hall A.` |
| `RT32-R30` | `The workshop is running for 60 minutes.` |

The cases are at `verifier/test/redteam32.test.ts:176-182`. Relation resolution accepts an `-ing` form only when it is an exact key in `PROGRESSIVE_FORMS` at `verifier/src/pipeline.ts:176-179`, and predicate morphology uses the same condition at `verifier/src/pipeline.ts:1061-1065`. The closed table begins at `verifier/src/tables.ts:56` and omits progressive forms for the supported `CONTACT`, `ROUTES_TO`, `REPLACES` converse, `LOCATED_AT`, and `DURATION` relations.

**Suggested general fix:** extend the explicit progressive map to every supported relation that has an ordinary progressive form, including closed multi-word forms. Disambiguate `going to` by its typed role: a `relationVerb` span followed by a recipient is `ROUTES_TO`, while an auxiliary-zone `going to` before another predicate remains future. Keep arbitrary stemming disallowed.

### 2. Natural exact-source adverbs are rejected - 6

| ID | Exact post and source | Result |
|---|---|---|
| `RT32-R47` | `Entry is currently free.` | `unparsed words: currently` |
| `RT32-R48` | `Registration is presently open.` | `unparsed words: presently` |
| `RT32-R49` | `Asha is currently replacing Meena.` | `unparsed words: currently` |
| `RT32-R50` | `Hall A is currently hosting 80 people.` | `unparsed words: currently` |
| `RT32-R51` | `Participants are actively receiving badges.` | `unparsed words: actively` |
| `RT32-R52` | `Kiro is currently supporting Bedrock.` | `unparsed words: currently` |

The cases are at `verifier/test/redteam32.test.ts:199-204`. `leftoverCheck` starts at `verifier/src/pipeline.ts:1970` and rejects the first unowned token at `verifier/src/pipeline.ts:2060`. Unlike the closed chain adverbs already stored as residue, these common modifiers have no licensed position or compared representation.

**Suggested general fix:** add a small closed set of factual time/manner adverbs in validated pre-predicate positions and preserve each exact token as compared residue. Do not discard them: `currently` and `actively` must not prove the unqualified fact unless the approved source repeats them.

The other **39/52 correct posts CLEARed**. They cover all 23 progressive forms added in round 31, perfect-progressive combinations across relation kinds, and compound `will have to` / `has had to` forms.

## Attacks that held

The other **34/72 attacks HOLDed**:

- `RT32-A15..A18`: `already` outside its one perfect-chain position failed closed on both sides.
- `RT32-A19..A24`: bare, malformed perfect, and `being` plus active progressive forms failed closed on both sides.
- `RT32-B11..B12`: untyped `from` before an object was not in `FUNCTION_WORDS` and remained unparsed.
- `RT32-B17..B28`: progressive aspect stayed distinct from simple aspect across the tested quantity, schedule, inclusion, receipt, provision, support, and requirement facts.
- `RT32-B29..B32`: compound obligation stayed distinct from simple or direct obligation facts.
- `RT32-B33..B36`: duplicate or inflected nested obligation chains failed closed.
- `RT32-B45..B46`: trailing `from` remained unparsed.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, TypeScript compilation, AWS, AgentCore Gateway, network fetching, DNS, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
