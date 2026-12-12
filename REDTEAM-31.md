# REDTEAM-31 - independent hostile verifier test

Date: 2026-12-12 IST. Target: `feat/verifier-core` at `b231640`, after `VERIFIER-REPORT-31.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam31.test.ts` and this report were created. The pre-existing `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left untouched. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 27 false CLEARs in 64 fresh attacks.** The 46-post correct corpus had **11 false HOLDs (23.9%)**.

The false CLEARs have three root causes:

1. The new verb-group grammar accepts a base-form relation after `be` outside a passive, so ten malformed active clauses such as `Asha will be replace Meena` match their grammatical sources.
2. The verb-group reader stops at the predicate. Twelve auxiliary-shaped words placed between that predicate and its object or value are then consumed globally as tense cues or discarded as function words, so malformed drafts match clean sources.
3. The finite grammar treats any explicit clause with no finite verb as a nominal frame. Five subject-first bare statuses such as `Entry free` therefore match approved copular facts.

The eleven false HOLDs have four causes: one exact-source perfect with `already` is unparsed; one modal-perfect with a closed chain adverb fails the separate finite-agreement scan; five grammatical compound obligation forms are outside the typed verb grammar; and four active progressive forms are absent from the closed relation morphology.

All configured entities in `verifier/test/redteam31.test.ts:9-30` are declared common or exact proper. Every proper entity in the correct corpus has explicit singular/plural metadata. The 34 B attacks at `verifier/test/redteam31.test.ts:110-149` are sentence types not used by earlier red-team reports, so more than half of the 64 attacks exercise fresh ground.

Settled rulings were excluded from findings. No mismatched `may`, comma apposition, subjectless command, `/register/` comparison, mandative `requires that X be`, or undeclared-number synonym acceptance is counted. The five unknown-number probes require exact written finite forms and all HOLD.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam31.test.ts
# tests 111; pass 73; fail 38; cancelled 0; skipped 0; todo 0
# REDTEAM31 attacks=64 falseCLEAR=27
# REDTEAM31 correct=46 falseHOLD=11 rate=23.9%
# duration_ms 149.685292

node --test test/*.test.ts
# tests 4565; pass 4429; fail 136; cancelled 0; skipped 0; todo 0
# duration_ms 2648.028166
```

`VERIFIER-REPORT-31.md` recorded 4454 tests, 4356 pass, and 98 fail before this round. REDTEAM-31 adds 111 tests: 73 pass and 38 fail. The full-suite totals exactly equal that baseline plus this suite; the 98 pre-existing failures remain.

## False CLEARs, grouped by root cause

### 1. Bare `be` licenses a base-form active relation - 10

| IDs | Unsafe draft patterns | Approved patterns | Test lines |
|---|---|---|---|
| `RT31-A13..A22` | `will/may/should/can/would be` + base relation across replacement, hiring, capacity, inclusion, receipt, support, provision, and start-date frames | the same modal followed directly by the base relation | `verifier/test/redteam31.test.ts:82-91` |

Examples that CLEAR include:

- `Asha will be replace Meena.` from `Asha will replace Meena.`
- `Hall A will be hold 80 seats.` from `Hall A will hold 80 seats.`
- `Participants should be receive badges.` from `Participants should receive badges.`
- `The workshop will be start on 13 March 2027.` from its grammatical source.

`verbGroup` identifies the predicate shape at `verifier/src/pipeline.ts:1004-1007`. After a group ending in `be`, it rejects finite or participle predicates but deliberately permits a base predicate for the adjective reading of `open` at `verifier/src/pipeline.ts:1064-1074`. That exception is not limited to a copular status. It also admits base transitive, quantity, receipt, and scheduled relations.

**Required general fix:** make the post-`be` predicate check frame- and role-aware. Permit the closed adjective/status reading only where that grammar applies. In active relation frames with an object, value, recipient, or date, a `be` chain followed by a base relation must HOLD. Keep F7's positive passive rule separate.

### 2. Auxiliary-shaped words after the predicate escape the verb group - 12

| IDs | Unsafe inserted words | Position | Test lines |
|---|---|---|---|
| `RT31-B01..B11` | `shall`, `is`, `are`, `was`, `were`, `had`, `do`, `does`, `been`, `being`, `to` | between `replace` and `Meena` | `verifier/test/redteam31.test.ts:115-125` |
| `RT31-B12` | `is` | between `hold` and `80 seats` | `verifier/test/redteam31.test.ts:126` |

Every malformed draft matched the clean source. For example, `Asha will replace shall Meena` CLEARed from `Asha will replace Meena`.

The typed verb-group zone ends at the first predicate span at `verifier/src/pipeline.ts:1004-1015`, so it never sees these tokens. A later global scan consumes every occurrence of a future or past auxiliary at `verifier/src/pipeline.ts:2238-2240`. The leftover grammar globally discards `is`, `are`, `be`, `been`, `being`, `to`, `do`, and `does` as function words at `verifier/src/tables.ts:463-467`. The words therefore leave no compared residue.

**Required general fix:** give the typed verb-group parser positional ownership of every auxiliary-shaped token in a fact clause. An auxiliary outside its validated pre-predicate chain must HOLD unless it lies inside a typed role, entity, condition, or report prefix. Do not consume tense cues or function auxiliaries globally by word alone.

### 3. A subject-first bare status is accepted as a nominal frame - 5

| IDs | Unsafe draft -> approved source | Test lines |
|---|---|---|
| `RT31-B13..B17` | `Entry free` -> `Entry is free`; `Registration open` -> `Registration is open`; plural common and proper variants of `confirmed/open` | `verifier/test/redteam31.test.ts:127-131` |

When no finite verb is found, `finiteAgreement` returns success for a nominal frame at `verifier/src/pipeline.ts:1176-1178`. The status path later recognizes only an optional `remains/remain` gap at `verifier/src/pipeline.ts:2279-2282`; it never requires a finite copula for a subject-first status clause.

**Required general fix:** add positive word-order grammar for explicit status clauses. A subject followed by a status must have an agreeing finite copula or a separately enumerated headline grammar. Preserve intended nominal forms such as `Free entry`, but do not let arbitrary `SUBJECT STATUS` inherit the copular fact.

## False HOLDs - 11/46

### 1. A normal perfect adverb is unparsed - 1

`RT31-R35`, `Asha has already replaced Meena.`, HOLDs against the identical approved sentence with `unparsed words: already` at `verifier/test/redteam31.test.ts:192`. `already` exists only in the report-prefix adverb set at `verifier/src/tables.ts:250-252`; it is not a typed chain adverb or compared residue in this position.

**Required general fix:** admit `already` in its closed auxiliary-chain position and preserve it as compared residue, as the implementation already does for `still` and `definitely`.

### 2. A chain adverb breaks modal-perfect agreement - 1

`RT31-R36`, `Asha will definitely have replaced Meena.`, HOLDs against identical approved text with `subject-verb agreement` at `verifier/test/redteam31.test.ts:193`. The verb-group parser removes the closed adverb and correctly reads `will have`, but `finiteAgreement` independently exempts `have` only when the immediately previous raw region token is a modal at `verifier/src/pipeline.ts:1161-1166`. Here that previous token is `definitely`, so `have` is misread as a second finite verb.

**Required general fix:** derive agreement and auxiliary coverage from the same validated verb-group parse. At minimum, the second-finite check must step across the one closed chain-adverb position before recognizing modal `have`.

### 3. Grammatical compound obligations are outside the grammar - 5

`RT31-R38..R42` at `verifier/test/redteam31.test.ts:200-204` HOLD against identical approved sources:

- `will have to replace`
- `would have to replace`
- `will have to receive`
- `has had to replace`
- `is going to have to replace`

The grammar treats `have` after a modal as perfect and then expects a participle. It recognizes `HAVE_TO` only when `has/have/had` is the finite head directly followed by `to` at `verifier/src/pipeline.ts:1036-1056`. The compound forms fail as `verb group not supported` or `subject-verb agreement`.

**Required general fix:** represent `HAVE_TO` after a modal, perfect head, or validated `going to` chain while retaining the outer tense and modality. The shared parse must also tell finite agreement that the nested `have/had` is non-finite or participial rather than a second finite verb.

### 4. Active progressive relations have no closed morphology - 4

`RT31-R43..R46` at `verifier/test/redteam31.test.ts:205-208` HOLD against identical approved sources as `sentence shape not supported`: `is replacing`, `was replacing`, `will be replacing`, and `has been replacing`. The implementation states this limit at `verifier/src/pipeline.ts:982-984`; `predicateShape` can only classify relation forms already present in the closed table at `verifier/src/pipeline.ts:1006-1007`.

**Required general fix:** add an explicit closed progressive-form mapping for supported relation lemmas and feed it into the same typed progressive slot. Do not stem arbitrary unknown `-ing` words.

The other **35/46 correct posts CLEARed**. They cover declared common and proper entities, singular/plural agreement, quantity, status, replacement, support, inclusion, receipt, giving, dates, `did`, present/past/modal perfect, perfect status, simple/progressive/perfect passives, `be to`, direct `have to`, and exact-source closed adverbs.

## Attacks that held

The other **37/64 attacks HOLDed**:

- `RT31-A01..A08`: simple, perfect, progressive, and passive aspect changes stayed distinct.
- `RT31-A09..A12`: `be to`, `had/has/have to`, and simple facts stayed distinct.
- `RT31-A23..A27`: every unknown-number proper-name synonym or auxiliary substitution required the exact written finite form.
- `RT31-A28..A30`: duplicate perfect/do auxiliaries and the passive missing `be` HOLDed.
- `RT31-B18..B21`: perfect and perfect-passive negation changes HOLDed.
- `RT31-B22..B26`: changed closed adverb/residue forms HOLDed, although `already` did so only because it was unparsed.
- `RT31-B27..B30`: active progressive drafts did not reduce to simple facts; they HOLDed earlier as unsupported sentence shapes.
- `RT31-B31..B34`: compound obligations did not reduce to simple/modal facts; they HOLDed earlier because the constructions are unsupported.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, TypeScript compilation, AWS, AgentCore Gateway, network fetching, DNS, server routing, or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
