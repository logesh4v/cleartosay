# REDTEAM-35 - independent hostile verifier test

Date: 2026-12-12 IST. Target: `feat/verifier-core` at `e37eed8`, after `VERIFIER-REPORT-35.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam35.test.ts` and this report were created. The pre-existing untracked `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left untouched. The repository has no configured git remote, issue tracker, or pull requests. Nothing was pushed.

## Verdict

**NOT CLEAN: 16 false CLEARs in 64 fresh attacks.** The 48-post correct corpus had **0 false HOLDs (0.0%)**.

The false CLEARs have two related root causes:

1. Two different aliases whose approved forms each begin with a determiner collapse after that determiner is removed. This affects subject, object, recipient, and topic identity in both directions: 8 false CLEARs.
2. A configured alias with no `properForms` row is proper-by-default elsewhere in the verifier, but the new determiner guard treats it as outside the guard. Two undeclared determiner forms then collapse in subject, object, recipient, and topic roles: 8 false CLEARs.

The suite contains 24 attacks aimed at fix-round-34 behavior. It tests destination-side F11 articles, declared determiner-led aliases that map to different entities, and configured proper-by-default aliases with no form declaration. The other 40 attacks use ground absent from the earlier red-team files: possessives proposed inside and immediately outside common-noun spans, proper-name determiners in context spans, and destination possessives inside and outside F11 link spans. The fixture records one reason for every expected result.

The correct corpus contains 16 ordinary article and possessive controls, exceeding the required 10. All 48 correct posts CLEARed. The five standing conductor rulings were excluded as findings.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test --experimental-strip-types test/redteam35.test.ts
# tests 113; pass 97; fail 16; cancelled 0; skipped 0; todo 0
# REDTEAM35 attacks=64 falseCLEAR=16
# REDTEAM35 correct=48 falseHOLD=0 rate=0.0%
# duration_ms about 178

node --test --experimental-strip-types --test-concurrency=1 test/*.test.ts
# tests 5360; pass 5237; fail 123; cancelled 0; skipped 0; todo 0
# duration_ms 12103.317833
```

The target report's suite has 5247 tests and 107 stable known failing names when the intermittent one-second timing guard passes. REDTEAM-35 adds 113 tests: 97 pass and the 16 false CLEARs fail. The serial full run therefore has 107 prior failures plus exactly the 16 new names `red-team-35 attack RT35-A05a` through `RT35-A12b`. No previously failing test name changed. The intermittent `red-team-2 long input stays below one second and fails closed` name passed under `--test-concurrency=1`; it was the 108th failure in the target report's parallel run, where that report already classified it as host load.

## False CLEARs, grouped by root cause

### 1. Distinct declared determiner-led aliases collapse in every entity role - 8

The fixture explicitly maps `the north desk` to `north-the` and `our north desk` to `north-our`, with both exact approved forms and singular number metadata (`verifier/test/redteam35.test.ts:29-32`). These are two entities, not synonyms.

| IDs | Role | Draft/source pair |
|---|---|---|
| `RT35-A05a`, `RT35-A05b` | subject | `The North Desk supports Kiro.` / `Our North Desk supports Kiro.` |
| `RT35-A06a`, `RT35-A06b` | object | `Asha supports The North Desk.` / `Asha supports Our North Desk.` |
| `RT35-A07a`, `RT35-A07b` | recipient | `Questions go to The North Desk.` / `Questions go to Our North Desk.` |
| `RT35-A08a`, `RT35-A08b` | topic | `The summit covers The North Desk.` / `The summit covers Our North Desk.` |

The cases are at `verifier/test/redteam35.test.ts:84-95`. `properDeterminer` finds each complete declared form and allows it at `verifier/src/pipeline.ts:1648-1652`. Later, `entityIdentity` removes the leading role determiner before alias lookup at `verifier/src/pipeline.ts:239-245`. It therefore looks up bare `North Desk`, which is not either configured alias. Both surfaces fall back to the same unconfigured identity and CLEAR against each other.

**Required general fix:** resolve and retain the complete alias selected by `properDeterminer`. Pass that canonical identity into subject, object, recipient, and topic typing instead of stripping the determiner and performing a second lookup. A validated determiner-led alias must keep its configured canonical id.

### 2. Proper-by-default aliases without `properForms` bypass the guard - 8

`Hall C` is a configured alias with singular number metadata at `verifier/test/redteam35.test.ts:14-18`, but it intentionally has no `properForms` entry. The policy therefore exercises the exact limit recorded in `VERIFIER-REPORT-35.md`.

| IDs | Role | Draft/source pair |
|---|---|---|
| `RT35-A09a`, `RT35-A09b` | subject | `The Hall C supports Kiro.` / `Our Hall C supports Kiro.` |
| `RT35-A10a`, `RT35-A10b` | object | `Asha supports The Hall C.` / `Asha supports Our Hall C.` |
| `RT35-A11a`, `RT35-A11b` | recipient | `Questions go to The Hall C.` / `Questions go to Our Hall C.` |
| `RT35-A12a`, `RT35-A12b` | topic | `The summit covers The Hall C.` / `The summit covers Our Hall C.` |

The cases are at `verifier/test/redteam35.test.ts:99-110`. `declaredProperForm` returns a form only when `properForms` contains the alias (`verifier/src/pipeline.ts:1618-1621`). With no form, `properDeterminer` takes `if (!proper) continue` at `verifier/src/pipeline.ts:1648-1650`. `entityIdentity` then strips both `The` and `Our` at `verifier/src/pipeline.ts:239-245`; both facts become the configured `hall-c` identity. Using two plain `DEF` determiners also proves that object and recipient quantifier comparison cannot repair the skipped validation.

**Required general fix:** apply the determiner guard to every configured alias that is not declared common. Treat a missing `properForms` entry as no determiner-led form being approved, rather than as an exemption. If the product intends to require forms for every proper alias, reject an incomplete policy before checking drafts; either approach must fail closed in all entity roles.

## Attacks that held

The other **48/64 attacks HOLDed**:

- `RT35-A01a..A04b`: malformed or different destination-side F11 articles failed closed.
- `RT35-B01..B12`: `your`, `its`, and `their` immediately outside common subject, object, recipient, and topic spans were not discarded.
- `RT35-B13a..B16b`: determiners inside proper-name context spans remained compared context meaning.
- `RT35-B17a..B20b`: possessives immediately outside F11 destination spans failed closed.
- `RT35-B21a..B26b`: different possessives inside object, recipient, topic, context, and link spans remained different.

## Correct corpus

All **48/48 correct posts CLEARed**. `RT35-R01..R16` are normal article and possessive controls across link lead-ins and destinations, common objects, recipients, topics, contexts, and event subjects. `RT35-R17..R20` prove that each exact determiner-led declared form still works in every entity role. The remaining controls cover scheduled facts, values, status contexts, replacement, support, routing, provision, topics, links, tense, the settled exact hedge, progressives, and compact facts.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, TypeScript compilation, AWS, AgentCore Gateway, network fetching, DNS, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted. The full suite was run once, serially, because the host was under memory pressure.
