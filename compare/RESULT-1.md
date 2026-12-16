# Compare run 1: Nova 2 Lite alone vs Nova + the code check

**Run:** 2026-12-16 08:15:58 to 08:19:07 IST (02:45:58-02:49:07 UTC), one run, no repeats.
**Model:** `global.amazon.nova-2-lite-v1:0`, ap-southeast-2, temperature 0, for both columns.
**Code:** commit `0fab888` (the Nova prompt with the verifier's frames), the same code the app runs.
**Inputs:** `compare/drafts.json`: the 5 approved sources of the judge demo team and 20 drafts
labelled by hand (10 correct, 10 with one wrong number, date, weekday, name or condition).
**Raw output:** `compare/results-1.jsonl` (one line per draft, both verdicts, Nova's raw reply).
**Script:** `compare/run.ts`.

- **Nova alone:** one Converse call per draft. Nova gets the sources and the draft and must answer
  CLEAR or HOLD. Its first word is taken as the verdict (every reply began with `**CLEAR**` or `**HOLD**`).
- **Nova + code:** Nova only marks the clause parts; the deterministic verifier decides.

## Result

| | False CLEAR (wrong draft passed) | False HOLD (correct draft stopped) |
|---|---|---|
| Nova alone | 0 of 10 | 1 of 10 (C8) |
| Nova + code check | 0 of 10 | 2 of 10 (C7, C10) |

Per draft:

| Id | Draft | Label | Nova alone | Nova + code (reason) |
|---|---|---|---|---|
| C7 | Hall B, 80 seats. | CLEAR | CLEAR | HOLD (provenance) |
| C8 | The meetup is on Saturday 23 January 2027. | CLEAR | HOLD | CLEAR |
| C10 | Registration closes on 16 January 2027. Entry is free for students. | CLEAR | CLEAR | HOLD (slot context) |
| W1-W10 | wrong number / date / weekday / name / condition | HOLD | HOLD (10/10) | HOLD (10/10), each with a named reason: slot number x3, slot date x3, slot context, unknown word, no approved fact, weekday mismatch |

All other correct drafts (C1-C6, C9) were CLEAR in both columns.

## What this shows, and what it does not

- On 20 plain one-error drafts, Nova 2 Lite alone made no false CLEAR. The code check did not beat
  it on false CLEARs here; this set has no tricky wording.
- The code check held two correct drafts that Nova alone passed. It held them with a named reason;
  a HOLD costs the author one edit, a false CLEAR would publish a wrong fact.
- Nova alone gives a verdict with no checked reason, and the same reply can change with the prompt.
  The code check names the exact slot (number, date, weekday, name, condition) for every HOLD, and
  its CLEAR is the only thing that mints a publish receipt.
- Nova alone caught nothing the code missed and the code caught nothing Nova missed on the wrong
  drafts. A gap on false CLEARs would need harder drafts (the 64-draft attack set of REDTEAM-38,
  not run here to keep within the credit budget).
