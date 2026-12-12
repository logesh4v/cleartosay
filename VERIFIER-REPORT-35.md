# VERIFIER-REPORT-35 - fix round 34 (closes REDTEAM-34)

Date: 2026-12-12 IST. Branch `feat/verifier-core`, from `e73ff0a`. Nothing pushed.
`PROBE.md`, `ROUND17-QUESTION.md` and `ROUND17-WIP.patch` were left untracked and untouched.
`REDTEAM-34.md` and `verifier/test/redteam34.test.ts` were already committed in `e73ff0a` and were not edited.
No existing test or fixture was edited, and no guard-list line was needed (no new consume site: the new check only
returns a HOLD and covers nothing).

## Commits

| Commit | What |
|---|---|
| `8c16341` | fix: `verifier/src/pipeline.ts` only |
| `c7874b7` | test: `verifier/test/invariants34.test.ts` (101 tests) |
| this commit | this report |

## Result against the pass bar

Run from `verifier/` on Node v22.23.2: `node --test 'test/*.test.ts'`

```text
# tests 5247; pass 5139; fail 108; cancelled 0; skipped 0; todo 0
# REDTEAM34 attacks=68 falseCLEAR=0
# REDTEAM34 correct=48 falseHOLD=0 rate=0.0%
# REDTEAM23 attacks=60 falseCLEAR=5   (the 5 ruled hedge cases RT23-E19..E23)
```

Before this round (same command at `e73ff0a`, this host, this session): 5146 tests, 5026 pass, 120 fail. That is the 107
known failures, the 12 RT34 false CLEARs, and the timing test `red-team-2 long input stays below one second and fails
closed` (1002.84 ms in that full parallel run, host memory pressure; see Timing).

| Bar | Result |
|---|---|
| 0 false CLEAR in redteam34 and every other suite, apart from the 5 ruled RT23 hedge cases | Met. Every `falseCLEAR=` aggregate is 0 except `REDTEAM23 attacks=60 falseCLEAR=5`. The only `FALSE CLEAR` lines in the run are RT23-E19..E23. |
| redteam34 correct posts held at most 2 of 48 | Met: 0 of 48 held. All 68 attacks HOLD. |
| The 107 known failures may not grow except for named, stricter-only additions | Met with no additions. Failing names compared with `comm` against the `e73ff0a` run: the 12 RT34 failures are fixed, no other name changed, 0 new failures. The 108th failure is the timing test, which also failed in the pre-fix full run (below). |
| No existing test edited except one consume-site line per guard list | Met. No existing test edited. |

### Per-suite counts that changed (tests / pass / fail)

| Suite | Before (`e73ff0a`) | After |
|---|---|---|
| `redteam34.test.ts` | 117 / 105 / 12 | 117 / 117 / 0 |
| `invariants34.test.ts` | (new) | 101 / 101 / 0 |

All other suites have the same failing names as at `e73ff0a`, including the source-walk guards in invariants10, 17, 24,
25, 26 and 33. One intermediate build broke `inv17 scan: identity takes no position input anywhere` because a new local
variable was named `nounStart`, a name that guard bans; it was renamed `firstNoun`, and the guard passes.

## Causes and changes

### A. Link lead-in article not checked against the material head (4 false CLEARs, RT34-A21..A24)

Cause: the round-33 lead-in grammar in `linkMaterial` covered any of `the`/`a`/`an` and guessed the head's number from a
trailing `s`. `A slides link` and `A agenda link` typed like `The slides link` and `The agenda link`.

Change (`verifier/src/pipeline.ts`):

- One closed table, `LINK_HEAD_TABLE` (line 2311): every material noun plus `link`/`links`, with number and, for a
  singular head, its indefinite form (`a slide`, `an agenda`, ...). `MATERIAL_NOUNS` (line 2321) is now derived from
  it, so there is one list. No pronunciation is guessed.
- In `linkMaterial` (`artOk`, line 2357): `the` takes either number. `a`/`an` is covered only when every material/link
  noun in the lead-in is singular and the word right after the article is a table word whose form is exactly that
  article. An EVENT_VOCAB modifier right after `a`/`an` ("A livestream link") is not in the table and HOLDs. The copula
  agrees with the head's number from the table (the `/s$/` guess is gone). Anything that fails stays uncovered and
  HOLDs `unparsed words: a` (or the implied-subject fragment grammar's own HOLD). The same `typeClause` path types
  drafts and sources.

### B. Determiner stripped before a declared proper entity (8 false CLEARs, RT34-B01..B08)

Cause: `nounRole` covers a determiner directly before a role span, `entityIdentity` drops one inside the span, and the
subject's plain `DEF`/`INDEF` is not a compared slot. "The Asha", "This Asha", "Our Hall A", "A Meena" got the same key
as the bare declared name.

Change (`properDeterminer`, line 1623, called once at line 2655 in `typeClause`, before any coverage, quantifier or
object/recipient/topic identity is built):

- For every entity role span (`ENTITY_ROLES`: subject, object, recipient, topic item), read the determiner inside the
  span (first word) or the token directly before it. The determiner set is `ENTITY_DETERMINER_WORDS` (line 1614): the
  `DETERMINER` table (the, a, an, this, our, each, every, all, some, most, no, any, both), `ROLE_DETERMINERS`,
  `POSSESSIVE_DETERMINERS` (its, their, his, her, your, my) and that/these/those. `that` directly before a span is
  read as a report complementiser, never as a determiner; uncovered it still HOLDs through the leftover check.
- The noun is a declared proper entity when it, or any determiner-led form of it, is a configured alias that is not
  declared common and has a `Policy.properForms` entry (`declaredProperForm`, line 1618).
- If so, the clause HOLDs `determiner before proper name: <word>` unless `<word> <noun>` is itself a declared proper
  form starting with that word ("The Lead Organiser"). Generic and declared-common nouns ("the workshop", "the badges")
  are not touched.
- Mirror, found while writing the controls: a name declared only in a determiner-led form ("the north desk" =>
  "The North Desk") written bare, or with a different determiner, used to type as the unconfigured exact name
  "North Desk" on both sides, so "Our North Desk replaces Meena." CLEARed against "The North Desk replaces Meena.". Both
  now HOLD (`determiner missing before proper name`, or `determiner before proper name: our`). No existing test changed
  outcome.

### Where else determiners are stripped (not changed this round)

- `entityIdentity` (line 239) drops a leading `ROLE_DETERMINERS` word inside any surface it is given. Its callers:
  `resolveSubject` (subject, line 2469), object and recipient (line 2723), topic items (line 2758), all now preceded by
  `properDeterminer`; `declaredNumber` (line 1192, verb agreement, reads only the entity's number); and the closed
  reporter-noun path of `parseReportPrefix` (line 1748, "The organiser confirmed that ..."), where the determiner is
  grammar by the RT19-R37/R38 ruling. The reporter alias path (line 1759) uses the full determiner-led alias key.
- `resolveSubject` strips `the|a|an|our|this` only to classify pronoun shapes.
- Context items do not go through `entityIdentity`; they are compared with exact case, so "for the Asha" differs from
  "for Asha".

### invariants34.test.ts (101 tests, both directions)

- A: the table shape (each singular head has a/an, plurals none, `MATERIAL_NOUNS` derives from it); `The <material>
  link is` CLEARs for every material; the table's own `a` form CLEARs where the implied F11 fragment grammar admits the
  head; the wrong a/an before every singular head, a/an before every plural material noun and before `links`, a/an
  before an unlisted modifier, and copula/number mismatches HOLD against themselves, as the draft and as the only source.
- B: for each of 24 determiner words (the role-determiner list included) and each of subject, object, recipient and
  topic, with the determiner inside and before the span: HOLD against itself, as the draft against the bare form, and
  as the only source for the bare form. The exact reason is checked for every `ROLE_DETERMINERS` word.
- Controls for every role determiner: a proper form declared with that determiner CLEARs in subject and object roles,
  in and before the span; a different determiner and the bare name HOLD against it both ways; the same determiner
  before a common noun CLEARs against itself and still differs from the bare form; "The workshop starts at 9:30." and
  "Entry is free for the students." CLEAR.
- Source guards: one `properDeterminer` call, before coverage and object identity; `linkMaterial` has no `/s$/` guess
  and reads article and number from `LINK_HEAD_TABLE`.
- Against the pre-fix code the file cannot load (`LINK_HEAD_TABLE` does not exist there), so no pre-fix fail count is
  given for it; redteam34 is the pre-fix evidence (12 failures).

## Timing

`red-team-2 long input stays below one second and fails closed` (`verifier/test/redteam2.test.ts`):

| Run | `e73ff0a` | after |
|---|---|---|
| file alone (test duration_ms) | 214.9 / 239.5 / 246.5 | 209.5 / 209.0 / 212.5 / 236.5 / 245.8 |
| full parallel suite (elapsedMs) | 1002.84, fail | 1065.14, fail |

Run alone the fix stays at about 210 ms, the same as before within this host's noise. The full parallel run fails the
one-second guard both before and after the fix on this host, which had about 2.7 GB free and macOS memory-pressure WARN
during the session; an earlier pair of alternating pre/post runs under heavier load measured 350-480 ms for both. The
new work is one pass over the entity spans per clause, plus a lookup over 24 determiner words only when a determiner is
present. RT3 and RT4 long inputs in the final full run: 702.49 ms and 548.60 ms.

## Risks and limits

- The implied-subject F11 fragment grammar (`IMPLIED_FRAGMENT.F11`, line 1495) is a second, older lead-in shape. It
  admits only `the`/`a` and the heads link(s), slide(s), recording(s), so "An agenda link is ..." and "The agendas are
  ..." HOLD on it (pre-existing, stricter). Only `linkMaterial` covers the article, so the fragment grammar cannot
  CLEAR an article the table rejects.
- The article before the link destination ("is on a event page") is still covered without agreement and is not a
  compared slot. It was not in REDTEAM-34 and was left unchanged; it is the same class of seam.
- A configured alias with no `properForms` entry and no common declaration is still proper-by-default but is not
  checked by rule B, as the brief limits it to declared forms. "The Hall C" can still fold to "Hall C" under such a
  policy.
- Correct posts that write "the" before a name declared without it ("the Kiro team" with `kiro` declared, if the span is
  only "Kiro") now HOLD. None of the existing correct corpora does this.
- Strong quantifiers before a proper name ("Every Asha") now HOLD instead of being typed as `subject:EVERY`.

## Not checked

- Live Nova extraction and production adapter offsets: all runs use the local deterministic core with stub spans.
- `tsc` type-check: Node runs the TypeScript directly with type stripping.
- AWS, AgentCore Gateway, network, the deployed publish gate.
- No independent red-team round has been run against this commit.
