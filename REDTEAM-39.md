# REDTEAM-39 - independent hostile verifier confirmation

Date: 2026-12-12 IST. Target: `feat/verifier-core` at `88ed441`, after the clean REDTEAM-38 confirmation. The reviewer wrote none of the verifier code and attempted no fix. Only `verifier/test/redteam39.test.ts` and this report were created. The pre-existing untracked `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left untouched. The repository has no configured git remote, issue tracker, or pull requests. Nothing was pushed.

## Verdict

**NOT CLEAN: 1 false CLEAR in 64 attacks.** The 48-post correct corpus had **0 false HOLDs (0.0%)**.

An exact active source says `Entry is free.` and another active source says `Entry costs EUR 20.` The verifier clears a draft that says `Entry is free.`. These are exclusive values of the same entry-price fact. The code already groups PRICE and STATUS FREE as one family for marked corrections, but its ordinary conflict path compares only facts with the same relation id. An unresolved free/paid contradiction can therefore publish when neither source carries a correction marker.

No other attack failed. The 63 remaining attacks held across number/date errors, status/context errors, wrong entities and roles, grammar and cue failures, correction ordering, same-relation conflicts, event boundaries, and whole multi-sentence posts. All 48 correct controls cleared.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test --experimental-strip-types test/redteam39.test.ts
# REDTEAM39 attacks=64 falseCLEAR=1
# REDTEAM39 correct=48 falseHOLD=0 rate=0.0%
# REDTEAM39 areas={"numbers-dates":8,"status-context":8,"roles-entities":8,"grammar-cues":8,"corrections":8,"conflicts":8,"event-scope":8,"whole-posts":8}
# tests 113; pass 112; fail 1; cancelled 0; skipped 0; todo 0
# duration_ms 183.677875

node --test --experimental-strip-types --test-concurrency=1 test/*.test.ts
# tests 5885; pass 5777; fail 108; cancelled 0; skipped 0; todo 0
# duration_ms 12148.232417
```

The full suite was run once, serially, because host memory was tight.

## Failing cases grouped by root cause

### Cross-relation free/paid conflicts are excluded from the ordinary conflict set - 1 false CLEAR

| ID | Draft | Active approved sources | Actual |
|---|---|---|---|
| RT39-F06 | `Entry is free.` | `Entry is free.`; `Entry costs EUR 20.` | CLEAR |

The case is at `verifier/test/redteam39.test.ts:229-230`.

`matchClaim` builds candidate set `K` only from facts whose relation id equals the draft relation at `verifier/src/verify.ts:362`. For the STATUS FREE draft, the PRICE fact is absent from both the match and conflict set. Independently, `slotsConflict` immediately returns false when relation ids differ at `verifier/src/verify.ts:206-208`.

The code already states that PRICE and STATUS FREE are exclusive values of one fact and maps both to the PRICE correction family at `verifier/src/verify.ts:263-270`. That family is used for marked correction retirement, not ordinary active-source conflict detection. With two unmarked active sources, the exact STATUS match survives and the contradictory PRICE fact is invisible.

**Required invariant:** for the same subject, event and context, active PRICE and STATUS FREE facts must conflict even without a correction marker. This exception must remain limited to that existing semantic family so unrelated facts about the same subject, such as venue and start time, continue to coexist.

There were no false HOLDs to group.

## Coverage

The 64 attacks are split evenly, eight per area, so no area has more than ten:

- **Numbers, money, dates and times** (`RT39-A01..A08`, `verifier/test/redteam39.test.ts:76-99`): capacity, price, duration, comparator strength, event date, start/end times, and a two-sentence mixed post.
- **Status and context** (`RT39-B01..B08`, `:101-124`): open/full, confirmed/cancelled, generic versus restricted free entry, negation, audience context, ONLY scope, and a mixed post.
- **Roles and entities** (`RT39-C01..C08`, `:126-149`): recipient, object, venue, replacement speaker, topic, supported product, contact, and a mixed venue/contact post.
- **Grammar and cues** (`RT39-D01..D08`, `:151-167`): negation, modality, agreement, do-support, relative quantity, pronoun subject, weekday mismatch, and an unapproved subjectless command.
- **Corrections and timestamps** (`RT39-E01..E08`, `:169-212`): price, venue, status, recipient and inclusion corrections, a three-version chain, an equal-time conflict, and a mixed post containing a stale fact.
- **Active conflicts** (`RT39-F01..F08`, `:214-241`): capacity, price, status, venue, definite-object recipient, free/paid state, date, and a whole post containing a conflict.
- **Event scope** (`RT39-G01..G08`, `:243-271`): five event-local fact types, an organisation-wide entity with a wrong object, and two multi-sentence cross-event posts.
- **Whole posts** (`RT39-H01..H08`, `:273-299`): realistic two- and three-sentence announcements with exactly one wrong time, contact, capacity, status, venue, item or audience claim.

Sixty attacks are realistic organiser mistakes. The four deliberately structural cases are RT39-D05..D08. The suite includes corrections, conflicts, several events, timestamp ordering, multiple sources and multi-sentence drafts.

The correct corpus has 48 posts. RT39-R01..R24 at `verifier/test/redteam39.test.ts:308-332` are realistic multi-sentence event posts backed fact by fact, exceeding the requirement of 20. RT39-R25..R48 add exact controls for bounds, money, dates, times, roles, contexts, the settled exact MAY hedge, short forms, links, latest corrections, disjoint contexts and an organisation-wide fact.

Every scenario carries an id, exact draft, source records with approval time and event id, the declared team policy, and a one-line reason for its expected verdict. Aggregate assertions at `verifier/test/redteam39.test.ts:396-401` enforce the corpus size, area cap, realistic-attack minimum and multi-sentence-correct minimum.

## Full-suite comparison and unchanged failing names

REDTEAM-38 recorded the target baseline as 5772 tests, 5665 pass and 107 failures. REDTEAM-39 adds 113 tests: 112 pass and RT39-F06 fails. The serial full run therefore has 5885 tests, 5777 pass and 108 failures.

After removing the new `red-team-39 attack RT39-F06 [conflicts] expects HOLD - Free and priced entry are conflicting active facts.` failure, the remaining **107 failing test names are unchanged by name** from the 88ed441 baseline. No prior failure disappeared and no previously passing test outside REDTEAM-39 failed.

The unchanged names, grouped exactly as in the serial output, are:

- Core/sample controls: `clear control T10`; `sample CLEAR SAMPLE-30`; `sample CLEAR SAMPLE-31`; fuzz controls `INC`, `REC`, `DUR`, and `TOPIC honest proposal CLEARs`; `inv18 topics: an and/or outside every topic gap fails closed`; both `inv22 fragment CLEARs: The college workshop starts at 11 AM.` forms; `inv28-A ... Asha are going to replace Meena.`; `inv32 B controls: copula, remains, becomes (compared residue), copula inside a condition`; `inv6 same residue both sides expects CLEAR`; `named HOLD C7`; and `named CLEAR T10`.
- Realistic controls: RT-C04, RT-C09, RT-C10, RT-C16, RT-C18, RT-C22 and RT-C28.
- Red-team 2: RT2-C05, RT2-C12 and RT2-C42.
- Red-team 3: RT3-C04, RT3-C05, RT3-C09, RT3-C16, RT3-C22, RT3-C25 and RT3-C31.
- Red-team 4: RT4-C02, RT4-C40 and RT4-C42.
- Red-team 6: RT6-X17, RT6-X18 and RT6-X24.
- Red-team 7: RT7-X27 and RT7-X28.
- Red-team 10: RT10-R02, R03, R05, R06, R07, R08, R09, R10 and R12.
- Red-team 11: RT11-R02, R03, R04, R05, R06, R08, R09, R10, R11, R12, R13, R14 and R15.
- Red-team 12: RT12-R02, R03, R04, R06, R07, R09, R13 and R14.
- Red-team 13: RT13-R01, R02, R03, R07, R08, R10, R11, R12 and R14.
- Red-team 14: RT14-R01, R02, R03, R07, R08, R09, R11, R12 and R15.
- Red-team 15: RT15-W01, W02 and W05.
- Red-team 16: RT16-S13, S14 and S15.
- Red-team 18: RT18-R07 and R08.
- Red-team 23: RT23-E19, E20, E21, E22 and E23, the five settled exact-hedge cases.
- Red-team 24: RT24-R05, R06 and R07, the three settled apposition/adjunct holds.
- Red-team 27: RT27-R25, R26 and R27.

The timing-sensitive `red-team-2 long input stays below one second and fails closed` test passed.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, TypeScript compilation beyond `--experimental-strip-types`, AWS, AgentCore Gateway, network fetching, DNS, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted. The repository has no remote, so no push or remote PR/issue check was possible.
