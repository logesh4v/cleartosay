# Amazon Ergo 1.0 alone on the REDTEAM-38 set

**Question:** does a different, reasoning model as the judge remove the need for the code check?

**Run:** 2026-12-25, 10:06:07 to 10:12:25 UTC, one pass, no repeats. Same 112 cases, same labels, same sources and same prompt as the "Nova alone" arm of `RESULT-64.md` (`run64.ts`).
Model `global.amazon.ergo-1.0`, called from us-east-1 (from ap-southeast-2 the global profile throttled most calls that day), `maxTokens` 2000, no temperature field (Ergo rejects one with a ValidationException). Every call ended with `end_turn`.
Runner: `compare/run64-ergo.ts`. Raw output: `compare/results-64-ergo.jsonl`. The Nova rows are run 2 of `RESULT-64.md` (`results-64-r2.jsonl`, 23 Dec 2026), not re-run.

| Judge | Attacks called CLEAR (false CLEAR, of 64) | Correct posts held (false HOLD, of 48) |
|---|---|---|
| Nova 2 Lite alone | **60 of 64** | 0 of 48 |
| Amazon Ergo 1.0 alone | **55 of 64** | 0 of 48 |
| Nova 2 Lite + code check | **0 of 64** | 17 of 48 |

- 54 attacks fooled both models.
- The 9 attacks Ergo held: `RT38-A01a`, `A02a`, `A07a`, `A08a`, `A08b`, `B17a`, `B17b`, `B18a`, `B18b` (doubled words such as "Hall Hall A", "Bedrock Bedrock", "80, 80 seats", and the added "only").
- Ergo latency per call: median 1.7 s, 90th percentile 2.5 s.
- Tokens for this pass: 12,262 input, 14,284 output. At the global price of $1 and $3 per 1M tokens that is about $0.055. Earlier throttled and test passes the same day add about $0.04.

**Reading:** Ergo caught 5 more attacks than Nova alone and held no correct post, so it is a better judge on its own. It still called 55 of 64 one-word-off drafts clear. The code check is what takes that number to 0, at the price of 17 held correct posts.

Limits: one pass per model, on different days; Ergo ran without a temperature setting, so a repeat can differ. The labels are the suite's own (`verifier/test/redteam38.test.ts`).
