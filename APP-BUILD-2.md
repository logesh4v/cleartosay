# APP-BUILD-2 — Agent Toolkit Amplify skill + CLEAR fact→source links

Branch `feat/amplify-app`, built on `aa5c25b`. No deploy, no AWS call, no IAM
change, no push. Code commit `4a9ea4c`; this doc + proof file in a follow-up
commit on the same branch.

## What changed

1. **aws-amplify skill applied with an honest proof** (task step 1). Loaded the
   official `aws/agent-toolkit-for-aws/aws-amplify` skill via `skill_fetch`
   (read-only, **not installed**; only the top-level `SKILL.md` was available —
   its 99 sibling references are not on disk). Followed every instruction the
   fetched text actually contains and recorded each one, with a short quote and
   the file/commit it touched, in `app/AGENT-TOOLKIT-PROOF.md`. The skill's own
   decision rule classifies this project as **Amplify Gen 2** (`amplify/backend.ts`
   + `@aws-amplify/backend`). The one file the guidance changed:
   - `app/.gitignore` — ignore secrets and Gen 2 generated files (`.env`,
     `.env.*`, `.secrets/`, `amplify_outputs*.json`, `.amplify/`), per the
     skill's Security Considerations / Backend rule 5.
   The other instructions (Gen 2 CLI only, every table has RLS via
   `allow.groupsDefinedIn("orgId")`, local `npm run build`, no client-side
   secrets) were already satisfied and are recorded as verified-no-change, not
   invented. Region `ap-southeast-2` is a pre-existing project decision; the
   fetched skill text gives no region directive, so it is not attributed to the
   skill.

2. **Additive `matchedFactId` on CLEAR** (task step 2). `verifier/src` is the
   only tree this item edits.
   - `verifier/src/types.ts`: added optional `ClaimResult.matchedFactId`.
   - `verifier/src/verify.ts`: `matchClaim` returns the matched source id on a
     CLEAR exact match; `verify()` sets `matchedFactId` on the claim **only when
     present** (added conditionally, so a HOLD claim's key set is byte-identical
     to before). Display-only: never read by matching, conflict, supersession or
     the coverage gate, so no verdict can change.

3. **CLEAR screen shows each fact beside its exact source line** (task step 2).
   - `app/src/screen.ts`: `FactRow` gains `sourceId`/`sourceLine`, filled from
     `matchedFactId` → `check.sourceText[...]`.
   - `app/web/main.ts`: the CLEAR facts table now has a "matched source line"
     column (falls back to the event source list if an older core returned no id).
   - `app/test/screen.test.ts`: one assertion added — the CLEAR fact pairs to
     `venue-email-2-feb` / "Hall B has 80 seats.".

4. **`@aws-amplify/backend` install** (task step 3): **not installed**. Free
   memory ~454 MB with a host memory-pressure WARN; the dep pulls large
   `aws-cdk-lib`. Recorded as a deploy-time step in the proof file.

## Test results

### Verifier (`verifier/`, `node --test --test-concurrency=1 'test/*.test.ts'`, Node 22.23.2)

- **Before (`aa5c25b`, verifier/src unmodified):** 5894 tests, 5787 pass,
  **107 fail**. Failing names captured.
- **After (with `matchedFactId`):** 5894 tests, 5787 pass, **107 fail**.
- **Failing set compared by test name: identical** (`diff` empty). The change is
  confirmed additive — same count and exactly the same 107 known failures.

### App (`app/`, `npm test`, `--test-concurrency=1`)

- `teamBoundary.test.ts` + `screen.test.ts` + `e2e.test.ts`: **13 pass / 0 fail**
  (screen test now also asserts the fact→source pairing).

### App build (`app/`, `npm run build`)

- **ok**: `web/dist/app.js`, `build/server.mjs` emitted (esbuild bundles both
  entries; fails on any unresolved import).

## Proof file

`/Users/logesh/.kiro/crew/workspace/cleartosay/app/AGENT-TOOLKIT-PROOF.md`

## Remaining gaps

1. **`app/amplify/*` still not typechecked** — needs the Gen 2 toolchain
   installed (deploy-time step above); deferred on tight host memory.
2. **CLEAR pairing depth** — `matchedFactId` is the id of the first exact
   source match for a fact; when several approved sources state the same fact it
   names one of them, not all. Enough for the one-source-per-fact demo and the
   HOLD path (which already pairs exactly via `nearestFactId`).
3. Everything out of scope in `APP-BUILD-1.md` (Postgres+pgvector vs Amplify
   Data, policy compiler/lint/eval, deploy, live Nova, Publish wiring) is
   unchanged — still open, still deploy-time.

## Skipped / not checked

- No deploy, no `aws`/`ampx` command, no IAM, no push (out of scope).
- `app/amplify/*` reviewed by eye only (not typechecked; see gap 1).
- The browser CLEAR table change was built (bundle emits) but not opened in a
  real browser; its view model is covered by the screen unit test.
- Risk: none to the verdict path — the verifier change is display-only and the
  failing-test set is byte-identical to `aa5c25b`.
