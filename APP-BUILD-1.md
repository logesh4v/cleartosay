# APP-BUILD-1 — ClearToSay web app (Amplify Gen 2), built locally

Branch `feat/amplify-app` from `feat/publish-gateway` @ `6e124dd`. New folder
`app/` only; `verifier/src` and `gateway/src` are imported, never edited. No
deploy, no AWS call, no IAM change, no push. `amplify sandbox` not run.

## What was built

A local ClearToSay app as an AWS Amplify Gen 2 (TypeScript) project:

- **Amplify Gen 2 backend definition** (`app/amplify/`): `defineBackend({ auth,
  data })`, email sign-in (`defineAuth`), and a `defineData` schema whose models
  (Org, Membership, Source, Entity, PolicyVersion, Draft, Decision,
  PublishAttempt) match the spec's data model (DECISION-GENERIC.md §9). The
  **team boundary** is `allow.groupsDefinedIn("orgId")` on every tenant model,
  so a signed-in user reaches a row only when their Cognito groups include that
  row's `orgId`.
- **App logic** (`app/src/`), importing the verifier core and the gateway
  boundaries:
  - `teamStore.ts` — team-scoped data access; implements the verifier
    `SourceStore` so a check runs against exactly one team's approved sources.
    `policyFromTeam` turns the admin's per-name settings into the real verifier
    `Policy`: a **proper name** becomes a declared alias (`aliases` +
    `properForms`), an **ordinary word** is left out, and the **singular/plural**
    setting fills `entityNumber` (the slot the verifier's agreement check uses).
    The **"this is a correction"** flag maps to `SourceInput.lifecycle`.
  - `extractorPort.ts` — the Nova boundary behind one interface: live
    `NovaExtractor` (gateway/src, Bedrock Converse) or a fail-closed
    `FixtureExtractor` for tests/offline.
  - `verifyService.ts` — loads one team's context, resolves the extractor
    (async `prepare` for live Nova), runs the real `verify()`, returns the full
    result for the screen. Read-only: mints no receipt (minting is the
    gateway's cts-check, reached only by Publish).
  - `screen.ts` — the CLEAR/HOLD **screen logic**. CLEAR lists each fact (typed
    slots, readable subject) and the event's approved source lines; HOLD shows,
    per held clause, the draft quote, the differing slots, the exact source line
    it conflicts with (`nearestFactId`), and one plain fix hint.
  - `publishPort.ts` — the **Publish seam**, one interface. The local
    `UnwiredPublishPort` returns `state: "not_wired"`, `published: false` and a
    plain message; it never reports a fake success. The real impl will call the
    AgentCore Gateway (cts-check → cts-publish) after deploy.
  - `config.ts` — region pinned `ap-southeast-2`, re-exports the gateway Nova
    model id/region; `REGION_OK` asserts they match.
  - `server.ts` — the live-Nova wiring, bundled for node so the whole live graph
    is proven to resolve.
  - `fixtures/demo.ts` — two teams and the Hall-B / 80-seats running example.
- **Web UI** (`app/web/`): two screens (admin: approve sources + declare entity
  settings; author: paste a draft → CLEAR/HOLD → Publish) in vanilla TS,
  bundled by esbuild. A team selector shows the boundary (each team sees only
  its own sources). `web/shims/node-crypto.ts` is a browser SHA-256/random shim
  so the local demo runs the real verifier offline (verified against the FIPS
  "abc" and empty-string vectors); the node bundle and tests use real
  `node:crypto`.

## File list

```
app/package.json, app/package-lock.json, app/tsconfig.json, app/build.mjs, app/.gitignore
app/amplify/backend.ts
app/amplify/auth/resource.ts
app/amplify/data/resource.ts
app/src/config.ts
app/src/teamStore.ts
app/src/extractorPort.ts
app/src/verifyService.ts
app/src/screen.ts
app/src/publishPort.ts
app/src/server.ts
app/src/index.ts
app/src/fixtures/demo.ts
app/web/index.html
app/web/main.ts
app/web/shims/node-crypto.ts
app/test/teamBoundary.test.ts
app/test/screen.test.ts
app/test/e2e.test.ts
```

## Test results (run one at a time, Node 22.23.2, no AWS, no network)

- `node --test test/teamBoundary.test.ts` → **5 pass / 0 fail**. Team sees only
  its own sources; team-b's source cannot back team-a's draft (no leak); a
  caller scoped to one team cannot load or write another; entity settings become
  the verifier policy fields; unapproved sources excluded.
- `node --test test/screen.test.ts` → **4 pass / 0 fail**. CLEAR lists facts +
  source lines; HOLD shows mismatch, source line and fix hint; `fixHint`
  mapping; `slotView` rendering.
- `node --test test/e2e.test.ts` → **4 pass / 0 fail**. Region pinned; fixture
  Nova gives one **CLEAR** ("Hall B has 80 seats." vs the approved source) and
  one **HOLD** ("Hall B has 120 seats." → `number` mismatch against the same
  source); Publish stub returns `not_wired`, `published: false`, no receipt.
- Aggregate `npm test` (`--test-concurrency=1`): **13 pass / 0 fail**.
- `npm run build` → **ok**: `web/dist/app.js` (175.9 kb), `build/server.mjs`
  (158.6 kb). esbuild bundles both entries (the gateway/verifier convention);
  a bundle fails on any unresolved import or syntax error, so the whole app
  graph is proven to compile without a deploy.

## What is stubbed

- **Publish** — one interface (`PublishPort`); the local `UnwiredPublishPort`
  reports `not_wired` and publishes nothing. No fake success. The gateway call
  path (assume `cts-agent-invoker` → cts-check → cts-publish, Cedar-governed) is
  wired later; see `gateway/AMPLIFY-WIRING-TODO.md`.
- **Nova** — live `NovaExtractor` is wired but not called locally; tests and the
  browser demo use the fixture extractor.

## Gaps vs the spec (DECISION-GENERIC.md)

1. **Postgres + pgvector → Amplify Data.** The spec's store is Postgres with a
   `memberships` table, SQL RLS, and a `source_passages` vector(1024) column.
   pgvector is not available in local Amplify Data (DynamoDB). This build uses
   org = Cognito-group scoping (`allow.groupsDefinedIn`) for the team boundary
   and **drops the vector column**; retrieval falls back to the verifier's exact
   slot match, which needs no embeddings. Moving to Amplify Postgres + pgvector
   and a memberships-based RLS helper is a deploy-time task (the helper is
   `[UNVERIFIED]` in the spec, confirmed by the Dec-9 spike).
2. **CLEAR per-fact → source pairing.** The verifier's public `ClaimResult`
   carries `nearestFactId` only on HOLD, not on CLEAR (verify.ts returns
   `{verdict:"CLEAR"}` with no source id). So the CLEAR screen shows each fact's
   typed slots beside the event's approved source **lines**, not a precise 1:1
   fact→source link. A precise link needs a `matchedFactId` on `ClaimResult`,
   which lives in `verifier/src` (not editable by this item). HOLD pairing is
   exact (`nearestFactId`).
3. **Policy compiler, lint, eval, `/eval`, `/demo`, overrides, purge/retention,
   usage meter, agent multi-channel runs** (spec §4, §7, §9, §10, §11, §12) are
   not built; this item is the app shell (sources, check, publish seam, team
   boundary). The data models for policy versions, decisions and publish
   attempts exist so these slot in without a schema change.
4. **AWS Amplify skill.** `skill_search "amplify"` returned **no match** — the
   AWS Agent Toolkit Amplify skill is **not installed** in this agent's scope,
   so no skill proof is in the repo. The backend follows the Amplify Gen 2
   `defineBackend`/`defineData`/`defineAuth` shape from the stack conventions.
5. **Backend typecheck/deploy deps.** `app/amplify/*` import
   `@aws-amplify/backend`, which is not installed (it pulls aws-cdk-lib, large;
   not needed for a no-deploy build and risky on the tight host memory). These
   files are reviewable source; the deploy steps below install the toolchain.

## Deploy steps for later (not run here)

1. `cd app && npm create amplify@latest` **in place** (or add
   `@aws-amplify/backend`, `@aws-amplify/backend-cli`, `aws-amplify` as
   dependencies) so `app/amplify/` typechecks and `ampx` is available.
2. Set the region to **ap-southeast-2** (Sydney) for the sandbox/pipeline so it
   matches `CTS_REGION` and the gateway Nova region.
3. `npx ampx sandbox` (or a branch deploy) to stand up Auth + Data; this writes
   `amplify_outputs.json` the frontend reads. (Not permitted for this build
   item.)
4. Wire the frontend to Amplify Data: swap the in-memory `TeamStore` for a
   `generateClient<Schema>()`-backed adapter behind the same `SourceStore`
   interface, and set the extractor to `mode: "live"`.
5. Wire Publish: implement `PublishPort` to assume `cts-agent-invoker` and call
   cts-check then cts-publish through the AgentCore Gateway. Then follow
   `gateway/AMPLIFY-WIRING-TODO.md` Gate 0 → attach
   `iam/amplify-invoke-gateway.json` to the Amplify compute role and add that
   role to `cts-agent-invoker-trust.json`. (IAM, not run here.)
6. For the real data store, move from Amplify Data (DynamoDB) to Amplify
   Postgres + pgvector and the memberships RLS helper (gap 1), and restore the
   `source_passages` vector column.

## Skipped / not checked

- Did not run `amplify sandbox`, any `aws`/`ampx` command, or any deploy (out of
  scope). Did not typecheck `app/amplify/*` (needs `@aws-amplify/backend`; see
  gap 5) — those files are structural config, reviewed by eye against the
  Amplify Gen 2 shape. The browser demo was built and its crypto shim verified,
  but not opened in a real browser (no runtime DOM check); the screen logic it
  renders is covered by the unit tests.
