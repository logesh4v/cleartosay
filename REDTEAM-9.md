# REDTEAM-9 - independent hostile verifier test

Date: 2026-12-10 IST. Target: `feat/verifier-core` at `0eb04c9b42bb46697a1180ec88920ac7037192f3`. The reviewer wrote none of the verifier code. Only `verifier/test/redteam9.test.ts` and this report were created. No source or existing test was edited. Nothing was committed or pushed.

## Verdict

**NOT CLEAN: 13 false CLEAR blockers in 69 new attacks.** The 45-post new realistic corpus had **0 false HOLDs (0.0%)**. Its 20 ordinary CTA posts, each with the CTA in a separate framing clause, had **0 false HOLDs (0.0%)**. The 25 plain posts also had **0 false HOLDs (0.0%)**.

Two fresh force-erasure seams remain:

1. an assertive-report prefix is accepted by word presence, skipped by sentence-force detection, and then consumed wholesale; this lets `Did ... confirm that`, `Please confirm that`, `Please note that`, `Do note that`, and a source-side request reduce to a bare approved fact;
2. every token in a `when`, `who`, or `which` condition range is excluded from sentence-force detection and the whole phrase is consumed; an interrogative condition therefore types and can match an identical interrogative source.

The round-8 fixes themselves held against the new direct probes: all 12 glued-hashtag attacks HOLDed, all five direct negative-imperative attacks HOLDed, cross-sentence pronouns and split/crowded-number clauses HOLDed, and the JSON tuple identity had no regression in the full suite.

## Commands and counts

Run from `/Users/logesh/.kiro/crew/workspace/cleartosay/verifier` on Node v22.23.2, with no npm or network:

```text
node --test test/redteam9.test.ts
# tests 115; pass 102; fail 13; duration 138.29 ms
# attacks=69; falseCLEAR=13
# realistic=45; falseHOLD=0; rate=0.0%
# CTA=20; falseHOLD=0; rate=0.0%
# plain=25; falseHOLD=0; rate=0.0%

node --test test/*.test.ts
# tests 1384; pass 1356; fail 28; duration 995.67 ms
# 13 REDTEAM-9 false CLEARs
# + 15 previously documented realistic-post false HOLDs from VERIFIER-REPORT-9
```

The new attack corpus starts at `verifier/test/redteam9.test.ts:45`. The realistic corpus is at `verifier/test/redteam9.test.ts:145-200`, and the result collectors, diagnostic output, and count assertions are at `verifier/test/redteam9.test.ts:202-229`.

## Every false CLEAR, grouped by root cause

### 1. Assertive-report prefixes erase question and imperative force - 7

`reportFrame` checks only whether the text before `that` contains a hearsay, evaluative, negative, or assertive vocabulary item (`verifier/src/pipeline.ts:725-737`). It does not require a declarative reporter subject and verb. Once any assertive word is found, `typeClause` marks the prefix handled (`verifier/src/pipeline.ts:904-910`). Sentence-force detection then starts at the end of that prefix (`verifier/src/pipeline.ts:942-943`), and leftover validation consumes the entire prefix (`verifier/src/pipeline.ts:996-998`).

This combination drops `Did`, subjectless imperatives, `Please`, and `Do note`. The same path runs on approved sources, so a request can back a declarative draft.

| ID | Draft | Approved source | Why it CLEARed |
|---|---|---|---|
| RT9-A08 | `Did the organiser confirm that entry is free.` | `Entry is free.` | `Did ... confirm that` is treated as an assertive prefix; `Did` is before the force-detection floor. |
| RT9-A10 | `Please confirm that entry is free.` | `Entry is free.` | The subjectless request is accepted as an assertive report and consumed. |
| RT9-A11 | `Please note that registration is open.` | `Registration is open.` | `note` is assertive; `Please note that` disappears before leftovers are checked. |
| RT9-A12 | `Do note that entry is free.` | `Entry is free.` | `Do` and `note` are both inside the consumed prefix. |
| RT9-C06 | `Please note that Hall A has 80 seats.` | `Hall A has 80 seats.` | The request prefix is erased from a capacity fact. |
| RT9-C07 | `Note that Hall A has 80 seats.` | `Hall A has 80 seats.` | The bare imperative is indistinguishable from a declarative report. |
| RT9-E09 | `Registration is open.` | `Please note that registration is open.` | Source-side request reduction lets a non-assertive source back a declarative draft. |

The draft-side cases are at `verifier/test/redteam9.test.ts:62-66` and `:99-100`; the source-side asymmetry is at `verifier/test/redteam9.test.ts:139`.

### 2. Condition exclusion hides interrogative force - 6

`extractCondition` accepts the first `when`, `who`, or `which` phrase without classifying its internal sentence force (`verifier/src/pipeline.ts:742-748`). `condRange` extends from that word to the first comma or end of clause, and `invertedAux` removes every token in that range (`verifier/src/pipeline.ts:609`, `:942-943`). The same entire phrase is consumed as a cue and retained only as an exact context string (`verifier/src/pipeline.ts:996-998`, `:1080-1082`). An identical malformed/question source therefore matches.

| ID | Draft | Approved source | Hidden force |
|---|---|---|---|
| RT9-B01 | `Entry is free when is registration open.` | identical | Inverted `is registration` lies inside the excluded `when` range. |
| RT9-B02 | `Entry is free when does registration open.` | identical | Inverted `does registration` lies inside the excluded range. |
| RT9-B03 | `Entry is free when can participants register.` | identical | Inverted `can participants` lies inside the excluded range. |
| RT9-B04 | `When is registration open, entry is free.` | identical | Leading `When is ...` question is removed through the comma. |
| RT9-B05 | `Who can register, entry is free.` | identical | Leading `Who can ...` question is removed through the comma. |
| RT9-B06 | `Which hall is open, registration is confirmed.` | identical | Leading `Which hall is ...` question is removed through the comma. |

All six cases are at `verifier/test/redteam9.test.ts:82-87`.

## False HOLDs

### New round-9 corpus

None. All **45/45** new realistic posts CLEARed.

- CTA subset: **0/20 false HOLD (0.0%)**. This includes `Join us! Entry is free.` and `Register now. Registration is open.`, with the CTA represented as its own framing clause (`verifier/test/redteam9.test.ts:173-200`).
- Plain subset: **0/25 false HOLD (0.0%)** (`verifier/test/redteam9.test.ts:145-171`).

### Full-suite known false HOLDs

The full run still has the same 15 previously documented false HOLDs from VERIFIER-REPORT-9; round 9 added none:

- RT-C09 and RT-C22: invalid/cross-clause role spans; RT-C16: same-clause `join` residue;
- RT2-C42 and RT4-C40: person identity is not a supported STATUS value;
- RT3-C09, RT3-C16, RT3-C22, RT3-C31: exact singular/plural or recipient identity rules;
- RT4-C42: `Wi-Fi` is outside the accepted entity vocabulary;
- RT6-X17, RT6-X18, RT6-X24, RT7-X27, RT7-X28: hashtags have no event-admin approval in those older test policies.

## Controls that held

The other **56/69 attacks HOLDed**. They include:

- `Wondering whether...`, `Ask if...`, `Can't confirm that...`, and `Is it true that...`;
- direct and trailing questions such as `Is entry free, can you confirm` and `Entry is free, do you know`;
- five negative-imperative forms through `Never miss, entry is free`;
- 12 approved hashtag spellings glued to commas, brackets, hyphens, slashes, semicolons, words, ASCII `#`, small `﹟`, and full-width `＃` inside a fact clause;
- three cross-sentence pronoun/anaphora attacks;
- four split-number, second-number, and crowded-subject attacks;
- negative and indirect-question sources that cannot back a declarative draft.

## Required fixes before another clean claim

1. Validate the report prefix as its own sentence-force unit before stripping it. An assertive report must have a declarative reporter subject followed by an allowed assertive verb. Reject auxiliary-subject inversion (`Did the organiser confirm...`) and subjectless/CTA imperatives (`Please confirm...`, `Do note...`, `Note...`) on both draft and source sides. Do not rely on the current `floor=prefixEnd` exemption alone.
2. Classify force inside a derived condition before excluding that range. Preserve declarative conditions such as `when registration is open`, but HOLD auxiliary-subject inversion such as `when is registration open` and leading wh-questions such as `Who can register, ...` or `Which hall is open, ...`. Apply the same rule to sources.
3. Add design-level controls for a legitimate declarative report (`The organiser confirmed that entry is free`) and a legitimate declarative condition (`Entry is free when registration is open`) so the fix does not raise the 0/20 CTA or 0/45 overall false-HOLD rates.

Not checked: live Nova extraction, production adapter offsets, AWS, or network paths. All results use exact fixture offsets. Risk: both blocker classes occur in the deterministic offline core and on the source path, so a live extractor cannot repair them once it returns the tested clause and spans.
