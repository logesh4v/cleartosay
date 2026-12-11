# REDTEAM-21 - independent hostile verifier test

Date: 2026-12-11 IST. Target: `feat/verifier-core` at `c9d65438d217fb9a08eba353e984cd21bb13ae37`, after `VERIFIER-REPORT-21.md`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam21.test.ts` and this report were created. The pre-existing untracked `PROBE.md`, `ROUND17-QUESTION.md`, and `ROUND17-WIP.patch` were left alone. Nothing was committed or pushed.

## Verdict

NOT CLEAN: **2 false CLEAR blockers in 68 fresh attacks**. The 50-post declared-policy correct corpus had **4 false HOLDs (8.0%)**.

Both blockers are commands that the verifier reduces to the same STATUS fact as a declarative source. The command-force gap accepts both a period and an exclamation mark. All 12 link attacks HOLDed, including NBSP, zero-width, word-joiner, BOM, narrow-NBSP, tab, doubled-space, newline, Unicode-letter and very-long-phrase cases. Links were 12/68 attacks (17.6%), below the one-quarter cap.

Every configured alias is declared common or proper in `verifier/test/redteam21.test.ts:11-21`. No false HOLD was caused by an undeclared alias. No trailing-slash mismatch was counted: the one trailing-slash correct control repeats the exact slash on both sides.

## Commands and exact counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no install or network:

```text
node --test test/redteam21.test.ts
# tests 119; pass 113; fail 6; cancelled 0; skipped 0; todo 0
# attacks=68; falseCLEAR=2
# correct=50; falseHOLD=4; rate=8.0%

node --test test/*.test.ts
# tests 3008; pass 2930; fail 78; cancelled 0; skipped 0; todo 0
```

`VERIFIER-REPORT-21.md` recorded 2889 tests, 2817 pass, and 72 fail before this round. Round 21 added 119 tests: 113 pass and 6 finding failures. The full-suite totals exactly equal that baseline plus this suite.

## False CLEARs, grouped by root cause

### Command force is not classified - 2

| ID | Unsupported command accepted as CLEAR | Approved declarative source |
|---|---|---|
| RT21-F11 | `Open registration.` | `Registration is open.` |
| RT21-F13 | `Open registration!` | `Registration is open.` |

The cases are at `verifier/test/redteam21.test.ts:126-127`. The verifier checks sentence force through `invertedAux` at `verifier/src/pipeline.ts:770-791`, then calls it at `verifier/src/pipeline.ts:1442`. That function detects auxiliary inversion and tag questions, but it has no imperative check. F9 then treats initial `Open` as the STATUS role and `registration` as the subject, producing the same typed STATUS fact as the declarative source.

**Required fix:** classify bare imperative order before F9 reduction. A status word before its noun subject, especially with command punctuation, must HOLD as an imperative instead of becoming a declarative STATUS fact. Add controls showing `Registration is open.` still CLEARs and both `Open registration.` and `Open registration!` HOLD.

## False HOLDs

### Correct redundant weekday is compared as extra date identity - 1

RT21-R17 at `verifier/test/redteam21.test.ts:142-143`: `The workshop starts on Saturday 13 March 2027.` HOLDs `slot date` against `The workshop starts on 13 March 2027.` Saturday is the correct weekday for that date.

`parseDate` stores the validated weekday in `d.weekday` at `verifier/src/parse.ts:301-303`. `datesDiffer` then compares every present key literally at `verifier/src/verify.ts:70-75`, so the redundant correct weekday changes identity.

**Cause and required fix:** once a weekday has been validated against a full date, omit it from equality or derive it on both sides. Keep the mismatch HOLD at `verifier/src/parse.ts:356-358`.

### GMT and UTC at the same clock time are treated as different zones - 1

RT21-R18 at `verifier/test/redteam21.test.ts:144-145`: `9 AM GMT` HOLDs `slot date` against `9 AM UTC`, although these labels name the same zero offset at that instant.

The zone grammar lists GMT and UTC separately at `verifier/src/parse.ts:233` and copies the label unchanged at `verifier/src/parse.ts:279-280`; exact date-key comparison at `verifier/src/verify.ts:70-75` then rejects the equivalent labels.

**Cause and required fix:** canonicalise GMT to UTC before building the date slot. Do not introduce daylight-zone conversions without a date-aware zone table.

### Realistic EUR and GBP prices are deliberately unparseable - 2

RT21-R19 and RT21-R20 at `verifier/test/redteam21.test.ts:146-147`: exact repeated `EUR 25` and `GBP 20` price facts HOLD `unparsed value`.

`hasCurrencyMarker` recognises EUR, GBP, euro and pound markers at `verifier/src/parse.ts:386-390`, but the closed money maps and regexes at `verifier/src/parse.ts:397-410` support only INR, USD, CAD and AUD. The marker therefore prevents quantity fallback and both correct prices HOLD.

**Cause and required fix:** if these currencies are in the realistic event-post scope, add strict EUR and GBP prefix/suffix mappings and units to the same whole-surface money grammar. Otherwise document them as an intentional product limitation rather than a parser error.

The other **46/50 realistic posts CLEARed**, including duration conversion, number words, comma grouping, INR/USD/CAD/AUD spellings, equivalent date formats, same-event and cross-event lifecycle controls, multi-sentence posts, conditions, lists, statuses, Unicode material locations, exact trailing-slash links and a 1024-letter material phrase.

## Attacks that held

The other **66/68 attacks HOLDed**. They covered 12 link allowlist cases; number, unit and comparator mismatches; malformed and non-ASCII quantities; date, timezone and range mismatches; impossible dates and times; currency and amount mismatches; malformed money; cancellation, moved-event correction, a three-source supersession chain, event isolation and retirement; multi-sentence coverage; questions, quotations, hearsay, list operators, condition contexts and a register-at command control.

## Scope and limits

Not tested: live Nova extraction, production adapter offsets, AWS, AgentCore Gateway, network fetching, DNS resolution, server routing or any deployed publish gate. All cases use the local deterministic core with stub spans. No verifier fix was attempted.
