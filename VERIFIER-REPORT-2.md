# VERIFIER-REPORT-2.md - fix round 1 against REDTEAM-1

Scope: the deterministic CLEAR/HOLD fact-check core (`verifier/`), local only, no AWS, no network. Nova extraction stays
stubbed behind the `Extractor` interface. This round answers the independent red team's REDTEAM-1.md (52 HOLD-expecting
attacks, 32 CLEAR-expecting realistic posts) that broke the earlier "0 false CLEAR / 0% false HOLD" result.

`verifier/test/redteam.test.ts` is red-team owned: it was not edited, deleted or weakened, and its expectations are unchanged.
Everything else under `verifier/` plus this report is owned by this round.

## Result against the bars

| Bar | Target | Result |
|---|---|---|
| redteam false CLEAR | 0 | **0** |
| redteam realistic false HOLD | <= 3 / 32 | **0 / 32 (0.0%)** |
| earlier suites (named, adversarial, clear, smoke) | all green | **all green** |

Every REDTEAM-1 case passes. No redteam case is still failing.

## Exact commands and per-suite counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier`, Node 22.23.2, no dependencies installed, suites run one
at a time:

```text
node --test test/named.test.ts          # tests 76  pass 76  fail 0
node --test test/adversarial.test.ts     # tests 71  pass 71  fail 0   (0 false CLEAR)
node --test test/clear.test.ts           # tests 54  pass 54  fail 0   SAMPLE n=32 falseHOLD=0 rate=0.0%
node --test test/smoke.test.ts           # tests 6   pass 6   fail 0
node --test test/redteam.test.ts         # tests 85  pass 85  fail 0
```

Red-team aggregate line:

```text
REDTEAM attacks=52 falseCLEAR=0
REDTEAM realistic=32 falseHOLD=0 rate=0.0%
```

## What each REDTEAM-1 finding is closed by

The red team's 31 false CLEARs and 26 false HOLDs are all fixed. The mechanism per family:

### False CLEARs now HOLD

- **A05, A06 (corrupted / invented value span).** The leftover-word rule no longer discards a numeral a value span did not
  cover: `Hall B has 81 seats` with a proposed value `80 seats` leaves `81` (A05) and `80 to 100 seats` leaves `100` (A06)
  as unparsed words, so a corrupted proposal fails closed. (`pipeline.ts` leftoverCheck: the `/^\d+$/ continue` skip removed.)
- **A08 (decimal destroyed).** Number extraction stopped pre-tokenising the value with the punctuation-stripping `tokenize`,
  which had turned `1.5` into `15`. It now splits on whitespace only and `parseNumber` keeps the decimal, so `1.5 != 15`.
- **A09, A10 (currency qualifier).** `parseMoney` recognises `Canadian`/`C$`/`CAD` as CAD and `Australian`/`A$`/`AUD` as AUD;
  neither folds to USD.
- **A11, A12, A19 (numeric and ISO dates).** `parseDate` parses ISO `yyyy-mm-dd` and numeric `d/m/y` (order fixed per team
  setting, default day-first), so `03/04` vs `03/05` and `2027-03-13` vs `2027-03-14` differ.
- **A13, A20 (time zone).** A stated zone (IST/UTC/BST/GMT...) is parsed into `DatePart.tz` and compared.
- **A14 (seconds).** `hh:mm:ss` is parsed into `DatePart.second` and compared.
- **A15, A16 (impossible calendar / clock).** `parseDate` validates day-in-month (leap aware) and hour/minute/second ranges;
  `31 February` and `25:00` are `invalid` => HOLD even when draft equals source.
- **A17 (date range).** `13-14 March` captures `dayHigh`, which a single `13 March` lacks => differ => HOLD.
- **A21, A22, A23 (first/second person subjects).** `we`/`you`/`i`/`us`/`me` added to the pronoun-subject table.
- **A24 (possessive subject).** A subject led by `its`/`their`/`his`/`her`/`your`/`my` is an unresolved referent => HOLD.
- **A28, A31 (and vs or).** The topic set folds with its operator (`OR:` vs `AND:`), so `Kiro or Bedrock` != `Kiro and Bedrock`.
- **A33, A34, A35 (quotation).** A fact clause containing a quote mark is not the author's or source's own assertion => HOLD.
- **A37 (only-scope).** Trailing `only` after the value targets the quantity, not the subject, so `80 seats only` !=
  `Only Hall B has 80 seats`.
- **A42 (no longer double count).** `no longer` counts as one negation, not two, so the correcting source is a real negated
  fact (not a dropped double negation) that conflicts with / retires the stale fact.
- **A43 (correction label), A44 (rescheduled), A46 (moved), A47 (previously / now).** Cross-source lifecycle in `verify.ts`:
  a newer source statement carrying a correction marker (`correction`, `rescheduled`, `moved`, `no longer`, `previously`,
  `now`...) that conflicts with an older fact retires the older; the reschedule/move verbs are recognised vocabulary so the
  new statement reduces. A43 also HOLDs directly as a conflict (draft 120 vs correction 80).
- **A45 (cancellation).** A newer `cancelled` STATUS for the event blocks any scheduled (date/venue/time) claim about it.
- **A50 (comma grouping).** `parseNumber` rejects invalid thousands grouping (`8,0`) as malformed instead of normalising to 80.

### False HOLDs now CLEAR

- **Coordinate prose (C01, C02, C03, C08, C13, C19, C20).** The blanket coordinate taint is replaced by clause-level
  dependency: a fact clause is dependent only when a sibling is unreduced, a hedge label, joined by `but`/`or`, or corrects
  the same fact. Plain `;`/`-` lists of compatible facts type normally.
- **Disjunctions (C04, C16, C22).** A dependent (disjunction) draft clause may be backed by a dependent source fact, and a
  disjunction alternative never counts as a conflict, so `Use Hall A or Hall B` and `Register online or call Asha` clear.
- **Report frames (C05, C11, C17, C23).** `<reporter> confirms/announced/shows/wrote that <fact>` with no negation or denial
  reduces to its embedded fact; denial/hearsay/negated attributions still HOLD (SB2, SB3 kept).
- **Conditions (C06, C12, C18, C24).** `when/who/which` subordinates become a code-derived compared condition slot: identical
  conditions on both sides clear, a condition on only one side mismatches (SB4, SB5 kept as HOLD).
- **Vocabulary / lemmas (C07, C09, C10, C14, C15, C16, C21, C26, C28).** Ordinary event-post words (meetup, meets, covers,
  release, community, college, use, read, club, workshop, ticket...) are recognised so plain prose types; a leftover verb
  whose lemma differs from the proposal (`covers` vs `cover`) is consumed via the relation table; an approved alias token is
  checked before the camel-case brand rule, so `TypeScript` is allowed while `eBay` still HOLDs.

## Rule / table changes (code)

- `parse.ts`: `parseNumber` (malformed comma grouping, decimals preserved); `parseMoney` (CAD/AUD/INR/USD qualifiers);
  `parseDate` rewritten (ISO, numeric order, seconds, time zone, day range, calendar + clock validity, `invalid` flag).
- `types.ts`: `DatePart` += `dayHigh`, `second`, `tz`; `SourceFact` += `dependent`, `marked`.
- `pipeline.ts`: non-destructive number extraction; report-frame and condition handling before `tooComplex`; `HARD_SUBORDINATORS`
  (when/who/which/that handled separately); quotation HOLD; first/second-person and possessive pronoun subjects; only-scope on
  quantity; topic and/or operator; `EVENT_VOCAB` and relation-lemma leftover; entity-alias check before the camel-case rule;
  `applyTaint` rewritten to clause-level dependency with a `correctsSame` sibling check.
- `tables.ts`: `PRONOUN_SUBJECTS` + we/you/i/us/me; `POSSESSIVE_DETERMINERS`; `ASSERTIVE_REPORT_VERBS` /
  `HEARSAY_REPORT_VERBS`; `HEDGE_LABELS`; `EVENT_VOCAB`; framing title words (community/meetup/release/notes/read).
- `verify.ts`: `slotsConflict` extracted; `retireSuperseded` (marker-gated cross-source retirement); cancellation blocks
  scheduled claims; disjunction (dependent) facts excluded from conflicts.

## Earlier-suite test changes (brief pt 6)

Only two earlier HOLD cases changed, both still HOLD, reason only:

- **SB4** (`Entry is free` vs source `Entry is free when you register before 1 March`) and **SB5** (`Entry is free for members`
  vs source `... who register online`): reason was `no approved fact`, now `slot context`. Reason: a `when`/`who` subordinate
  is no longer a blanket `too_complex` HOLD; it is a code-derived compared condition. The source carries the condition and the
  draft does not, so the claim differs in the context slot. `fixtures.ts` `reasonAny` for SB4/SB5 extended to
  `["no approved fact", "slot context"]`. No CLEAR/HOLD verdict changed anywhere else; no attack was weakened.

## New reason codes

`quotation`, `invalid date`, `malformed number` were added to the closed reason set (attacks assert the verdict, not the
reason). All other reasons are unchanged.

## Limits / what was not done (shortcuts)

- Numeric date order is a single team setting (default day-first, `policy.dateOrder`); a per-source locale was not added.
- Intra-sentence pronoun coreference is not implemented; A47 is closed via the `previously`-marked PAST clause conflict, not by
  resolving "it now has 80" to Hall B. A bare pronoun correction with no sibling marker and an omitted unit would not retire.
- Time-zone equality is label equality (IST != UTC); offsets are not computed, so two labels naming the same instant would be
  treated as different (fail-closed, acceptable here).
- The Nova boundary is still stubbed; clause segmentation and role-span proposal must be re-validated against live Nova before
  these pass rates are trusted (unchanged from VERIFIER-REPORT.md).

## Commit

Feature branch `feat/verifier-core`, commit `678be3d` (code + fixtures + the unchanged red-team test). Not pushed, no PR.
This report is committed separately as the last step.
