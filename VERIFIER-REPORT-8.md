# VERIFIER-REPORT-8 - fix round 7 against REDTEAM-7

Date: 2026-12-10 IST. Branch `feat/verifier-core`, never pushed. Node v22.23.2, no npm, no network.

## Commits

| Commit | What |
|---|---|
| `450ac4c` | `REDTEAM-7.md` and `verifier/test/redteam7.test.ts` added unchanged, in their own commit |
| `b5adae0` | fix: the three REDTEAM-7 invariants in `verifier/src/pipeline.ts` and `verifier/src/verify.ts` |
| `dec7525` | tests: `verifier/test/invariants7.test.ts` (24 new probes), `invariants6.test.ts` hashtag cases moved to allowlist semantics, `build.ts` passes `hashtags` through |

No `redteam*.test.ts` file was edited.

## Command and result

```text
cd /Users/logesh/.kiro/crew/workspace/cleartosay/verifier
node --test test/*.test.ts
# tests 1138; pass 1124; fail 14; duration ~750 ms
```

All 14 failures are realistic-post false HOLDs, each inside its suite's bar (table below). Every other test passes, including all attack, fuzz, kinds, named, provenance, invariant and smoke tests.

| Suite | False CLEAR | False HOLD | Bar | Change vs 6bd018f |
|---|---|---|---|---|
| REDTEAM-7 | 0/91 (was 27) | 2/50 | <=5/50 | P21 fixed; X27, X28 now HOLD (unapproved hashtag) |
| REDTEAM-6 | 0/65 | 3/44 | <=4/44 | X17 `#Update`, X18 `#ClearToSay`, X24 `#Agenda` now HOLD (no allowlist) |
| REDTEAM-5 | 0/60 | 0/44 | <=4/44 | none |
| REDTEAM-4 | 0/66 | 2/45 | <=4/45 | none (C40, C42 as before) |
| REDTEAM-3 | 0/72 | 4/48 | <=4/48 | none (C09, C16, C22, C31 as before; at the bar) |
| REDTEAM-2 | 0/65 | 1/42 | <=4/42 | none (C42) |
| REDTEAM-1 | 0/52 | 2/32 | <=3/32 | none (C09, C22) |
| SAMPLE | - | 0/32 | <=3/32 | none |
| FUZZ / KINDS | 0/18, 0/18 | - | 0 | none |

The five new false HOLDs all have reason `provenance`: a hashtag with no admin allowlist. That is the specified behaviour, and the red-team policies set no list.

## Invariants

### 1. Hashtags: exact per-event admin allowlist (RT7-A01-A24)

- `Policy.hashtags?: Record<eventId, string[]>` holds trusted admin config, like lifecycle metadata: `verifier/src/pipeline.ts:24-26`.
- `approvedHashtags(policy, eventId)` returns the exact set, or an empty set when there is no list: `verifier/src/pipeline.ts:297-309`.
- The closed `HASHTAG_DENY` list and `hashtagNeutral` are deleted. `lexGap` accepts a hashtag only in an edge gap and only on an exact, case-sensitive body match: `verifier/src/pipeline.ts:359`. Anything else fails provenance and HOLDs. A source with an unapproved hashtag fails binding and taints its event.
- The allowlist is threaded through `bindProvenance` (`verifier/src/pipeline.ts:400`, `:424-426`). The draft uses the draft event's list (`verifier/src/verify.ts:412`) and each source uses its own event's list (`verifier/src/verify.ts:349`).
- An approved hashtag never sits inside a clause, so it cannot satisfy or alter a fact. It is still stripped before the lexical lifecycle scan, so `#Update` never marks a correction (`verifier/src/verify.ts:338-340`; the strip regex now matches the lexer's `[A-Za-z0-9_]` body).

### 2. Sentence force before function words drop (RT7-D19, D21, D22)

- `invertedAux` is at `verifier/src/pipeline.ts:568-591` and is called in `typeClause` right after span checks, before relation, leftover or function-word handling: `verifier/src/pipeline.ts:883-886`.
- Only tokens outside every role span count, so content spelled like an auxiliary is never read as one ("Will" as a subject name, "May" inside a date span).
- A clause is a question when (a) its first token, after at most one coordinator, is an auxiliary placed before every role span, or (b) on a subject-first frame (not F7), an auxiliary sits directly before the subject span.
- The auxiliary set is `do|does|did|is|are|am|was|were|has|have|had|can|could|will|would|shall|should|may|might|must`, each optionally followed by `n't` (`verifier/src/pipeline.ts:577`).
- The controls in `invariants7.test.ts` CLEAR: emphatic "The workshop does include snacks.", "Will receives badges." with "Will" as the subject, "Hall A has 80 seats." and "Registration is open.". The attacks HOLD: Is/Will/Can/Doesn't inversions, an inverted second clause after "and", and an inverted source, which backs nothing.

### 3. Lifecycle identity is `eventId|sourceId` everywhere (RT7-P21)

- `srcKey` and `validSupersession` are at `verifier/src/verify.ts:306-334`. Uniqueness counts, the lookup map, the self-edge test and the returned edges all use the composite key.
- A `supersedes` id is resolved only as `srcKey(correcting.eventId, id)` (`verifier/src/verify.ts:322`). A target in another event is therefore missing and taints the correcting event (RT7-E05 still HOLDs).
- Duplicates are rejected only within one composite scope (`:325`). Retirement uses the same key (`verifier/src/verify.ts:396`).

These are unchanged: the gap lexer positions, UTF-16 and raw-safety checks, the emoji allowlist and FE0F handling, and the lifecycle chronology. All their RT6 and RT7 controls still pass.

## Fixture and test changes

- `verifier/test/build.ts`: `defaultPolicy` passes an explicit `hashtags` field through. It sets no default list.
- `verifier/test/invariants6.test.ts` changed in three places:
  - "neutral hashtag" CLEAR became "hashtag with no allowlist" HOLD, plus a new "allowlisted hashtag" CLEAR under a policy that approves `CommunityDay`.
  - "source #Update is not a correction" now runs with `Update` approved, so it still tests what it was written for. Without that, it would HOLD only because of provenance.
  - The `hashtagNeutral` lexicon test was replaced by an exact, per-event `approvedHashtags` test.
- `verifier/test/invariants7.test.ts` is new, with 24 probes, all passing.
- No red-team or SAMPLE fixture was changed.

## Remaining risks

- **Hashtag usefulness depends on admin config.** With no list, every hashtagged post HOLDs. That is 5 of the realistic false HOLDs above. The product needs an admin UI or config that sets the list per event (or per team mapped to events).
- **The inversion rule is positional, not a parser.** A question with fronted material before the auxiliary, such as "On Saturday does the workshop include snacks.", is caught only by rule (b) when the auxiliary sits directly before the subject span. An inversion separated from the subject by an adverb, such as "does really the workshop", is caught by neither rule. That case still leaves "really" as an unparsed leftover, which HOLDs, but no test pins it. A wh-question without "?" ("What does the workshop include.") is caught by rule (b), because "does" sits directly before the subject span, but no test pins it either.
- **REDTEAM-3 is at its bar** (4/48). Any new false HOLD there breaks it.
- **Cross-event bad edges taint only the correcting event.** The unrelated other event is no longer tainted by an edge that cannot resolve. This is deliberate under the composite scope.
- Not checked: live Nova extraction, production adapter offsets, AWS, network paths, `tsc` type checking (Node type stripping only).
