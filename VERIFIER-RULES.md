# VERIFIER-RULES.md - the exact rules the ClearToSay verifier core codes

Scope: the deterministic CLEAR/HOLD fact-check core, local only, no AWS, no network. Nova extraction is stubbed behind the
`Extractor` interface (`verifier/src/extractor.ts`); the live Nova call plugs in later with no change to the decision logic.
Source spec: `amplify-your-ideas/DECISION-GENERIC.md` sections 5 and 9. Findings: `REJUDGE-{OPUS,SOL}-V{4,5}.md`.

## 0. What is code and what is stubbed

- **Stubbed (the Nova boundary, `Extractor`):** clause segmentation and, per fact clause, the frame plus the surface spans
  for each role (subject, relation verb, object, recipient, value, date, link, status, topics, context) and the coordinate
  connector that joined a clause to its left sibling. This is "the typed slots Nova would return". `StubExtractor` replays
  checked-in JSON keyed by exact draft/source text.
- **Deterministic code (what this core is):** re-deriving every cue from the clause text, the complexity/taint/framing
  classification, the leftover-word and unknown-word checks, number/date/money/unit parsing and normalisation, subject
  resolution with event scope and alias ambiguity, and all matching, conflict, supersession, containment and the coverage
  gate. Nothing here calls a model. A corrupted Nova proposal can only cause a HOLD, never a CLEAR.

## 1. The typed fact

One slot schema for draft claims and source facts (`verifier/src/types.ts`, spec section 9): `subject`, `relation`,
`object`, `recipient`, `number`, `numberHigh`, `unit`, `comparator`, `negation`, `date` (year/month/day/hour/minute/weekday),
`authority` (set of `{tag,target}`), `context` (set), `tense`, `modality`, `eventId`. The same schema is what a receipt would
store and replay (Sol V4 M8).

## 2. Cutting, framing, complexity, pronouns (code, per clause text)

- **Framing clause:** every token in the closed framing vocabulary and no digit => not checked as a fact.
- **too_complex (fail closed, Opus V4 B1):** a clause whose text carries a subordinator (`if, unless, because, although,
  though, which, who, that, when, provided, whenever`), a report/denial verb (`say/said/reports/denied/claims/rumoured/
  alleged...`), or an evaluative predicate (`true, false, correct, wrong, likely, unlikely`) is HOLD `too_complex` on a draft
  and `unreduced` (supports nothing) on a source. Covers SB2-SB5.
- **Pronoun subject** (`it/they/this/he/she...`) => HOLD `pronoun subject`, except the implicit `THIS_EVENT` of an imperative.
- **Double negation:** two negation cues in one clause => HOLD `double negation`.

## 3. Coordinate taint (brief rule c; Opus V5 B1, attacks 21-27)

A clause reduced from a coordinate split (`;`, `:`, ` - `, `but`, `or`) is **tainted** (cannot back a CLEAR; `unreduced` on a
source) when a sibling in the same sentence is unreduced/HOLD **or** the connector is `but`/`or` (a contrast or disjunction
means the clause is not independently asserted). Adjunct-split facts (connector `null`, e.g. "... on 13 March at Hall B") are
**not** tainted. So "Hall B has 120 seats; it now has 80.", "... but 40 are blocked", "... or Hall C has 120 seats" all stop
supporting a CLEAR.

## 4. Cue re-derivation (code re-scans the text; mismatch or leftover => HOLD)

Negation, comparator (number cues and date cues), modality/modal, tense (auxiliaries and past verb forms), and scope
tags are found by code from the clause text, not taken from Nova. Every content word must be consumed by a role span, a
recognised cue, or the closed function-word list; anything left over is HOLD `unparsed words: X`. There is **no
neutral-modifier shortcut** (Opus V4 M3, Sol V4 B1-a): "80 comfortable seats" HOLDs on the leftover "comfortable" (MOD-N1/2).

- **Unknown word** (Sol V2 B1): a camel-case brand (`eBay`) or a title-case proper noun used mid-clause that is not in the
  policy entity/alias list and is not a month/weekday => HOLD `unknown word` (L1, K4). All proper nouns a post relies on must
  be approved entities.
- **Relative numbers** (`half, twice, double, several, hundreds, thousands...`): HOLD `relative number`, never a value (W2-W4,
  SW1).
- **Weekday vs date:** code computes the weekday of a full date and HOLDs `weekday mismatch` on disagreement, no source needed
  (W5: 13 March 2027 is a Saturday; K3).

## 5. Matching (code, spec 5.3)

Candidate set K = approved, non-retired, non-unreduced source facts with the same resolved `subject` and `relation`, event
compatible (`eventId` equal or either side `ORG_WIDE`). A draft claim is CLEAR only if exactly one K fact equals it in **every**
slot and no K fact conflicts, supersedes or contains it. Unit is a compared slot, not a key (see 7a).

- **Subject / event scope (Opus V3 M1):** generic nouns are keyed to the check's event; generic event nouns (`the meetup,
  the session, this event...`) resolve to `THIS_EVENT`; an ORG_WIDE entity (sponsor/product) matches in any event. A February
  fact is not in K for a March check (XE1, XE2).
- **Comparator conflict as intervals (Sol V4 B1-b):** `EQ 80`=[80,80], `GT 80`=(80,inf), `GE 80`=[80,inf), `LT/LE` the mirror,
  `RANGE` [a,b]. Two facts conflict when their intervals cannot both hold one value, so `EQ 80` conflicts with `GT 80` (K7) and
  stays compatible with `GE 80` (K7c). `APPROX`/`NEAR_BELOW` are treated as the point for conflict (shortcut: no band width,
  upgrade when the corpus needs fuzzy bands).
- **Value conflict:** same subject/relation/unit/context with a differing number interval, date, object, negation, folded
  tense or modality => HOLD `conflict`, whatever the `authority` tags (K1, K6).

## 6. Tense, supersession, containment

- **NONPAST (Opus V4 M1):** for scheduled relations (`ON_DATE, LOCATED_AT, STARTS, ENDS, REG_DEADLINE, PRICE`) PRESENT and
  FUTURE fold to one class; PAST stays distinct. So a FUTURE source matches a PRESENT/imperative draft (TN4), while REPLACES
  stays equality-compared (TN1, TN5). A present passive reads PRESENT from its auxiliary, not PAST from the participle (TN6).
- **Supersession (brief rule a; Sol V5 attack 11):** a scheduled FUTURE fact that a matched draft relies on is **stale** when a
  newer PAST fact for the same event fact exists => HOLD `superseded`. A completed event retires its own future statement; this
  overrides the spec's "progression, not a conflict". (Reconciliation A.)
- **Context containment (brief rule b; Sol V5 attack 18):** a matched **generic** fact (empty context) is in conflict with a
  **newer restrictive** fact for the same subject/relation that adds a context ("free" vs newer "free only for students") =>
  HOLD `conflict`. Genuinely disjoint contexts ("for students" vs "for staff", neither generic) do not conflict.
- **STATUS value:** two STATUS facts with the same subject/relation/context but different self-authority tags conflict
  ("open" vs "full", "confirmed" vs "cancelled").

## 7. Reconciliations where a spec named case contradicted these rules

Recorded as (case, old expected, new expected, why). Driven by Opus V5 M3 and the brief's settle list.

- **A. Supersession / containment** (brief a, b): see section 6. New named cases SUP1, CON1 assert them; control CON2 (disjoint
  contexts) stays CLEAR.
- **B. Subordinator list narrowed** (Opus V5 M3). `as` (role marker in F6 `as ROLE`), `until`/`till`/`by`/`from`/`since`/
  `before`/`after` (date comparators), and `while`/`whereas` (coordinate cut words) are **not** subordinators.
  - TN3 ("Asha replaced Meena **as** speaker"): old expected HOLD-then-CLEAR control was unreachable (flagged `too_complex`);
    new expected **CLEAR** (clean F6). R1/TN1/TN5 keep their asserted `slot subject`/`slot tense` (no longer `too_complex`).
  - C7 ("open **until** 13 March" vs "from 13 March"): new expected stays `slot comparator` (LE vs GE); `until` is the date
    comparator, not a subordinator.
- **C. F6 passive/scheduled "held" (TN4).** Old: source "will be **held** in Hall B on 13 March" was `too_complex`/unparseable
  ("held" absent from the relation table, F7 needs a `by`). New: `held in/at`=>`LOCATED_AT`, `held on`=>`ON_DATE` as scheduled
  locative/temporal predicates needing no agent. TN4 => **CLEAR** via NONPAST.
- **D. Fragment vs attributive precedence (FR1/T11).** Old: F12 made "Free entry." subject `THIS_EVENT` while F9 made
  "Entry is free." subject `entry`, so the two could not match. New: an attributive status with its own noun ("free entry")
  takes subject = that generic noun (`entry`, event-scoped), so FR1 and T11 both match the source "Entry is free." => CLEAR.
- **E. value-mismatch reason labelling.** The spec labels a value mismatch inconsistently ("slot number", "slot subject",
  "slot unit"...). The core reports: when K has a nearest fact differing in **exactly one** slot, reason = `slot <that slot>`;
  otherwise `no approved fact` with the nearest fact and the differing-slot list. K lookup keys on subject+relation only, so a
  unit mismatch surfaces as `slot unit` (L2). K5's asserted `slot subject` is corrected to `slot number` (nearest "Hall A 80"
  shares the subject and differs only in number).

## 8. Reason codes (closed)

`too_complex`, `pronoun subject`, `double negation`, `relative number`, `relative date`, `weekday mismatch`, `unknown word`,
`unparsed words: X`, `sentence shape not supported`, `no agent`, `ambiguous alias`, `tainted: coordinate sibling ...`,
`slot <name>` (negation/comparator/number/unit/object/recipient/date/scope/context/tense/modality), `no approved fact`,
`conflict`, `superseded`.

## 9. Known limits (shortcuts)

- No bundled 20k dictionary; a lowercase alphabetic token is "known" and the leftover rule carries the weight.
- `APPROX`/`NEAR_BELOW` conflict uses the point value, no band.
- Cross-unit facts (seats vs people) never conflict (spec m9); the card would say so.
- Cutting/role-span proposal is stubbed; the live path needs Nova plus a code cutter behind the same interface, then the full
  span/frame-order check of spec 5.2 step 1 runs on real spans.
