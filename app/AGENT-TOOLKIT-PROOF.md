> **History (Gen 2 pass).** Superseded for the submission by `app-gen3/proof/AGENT-TOOLKIT/README.md`,
> which shows the official skill installed through `aws agent-toolkit` and read during the Gen 3 build.

# AGENT-TOOLKIT-PROOF — aws-amplify skill applied to `app/`

- **Skill id:** `aws/agent-toolkit-for-aws/aws-amplify` (provider `skillsh`)
- **How loaded:** `skill_fetch` only — read, **not installed**. The 99 sibling
  reference files (`references/*.md`, `gen2-*.md`) are not on disk, so only the
  instructions in the fetched top-level `SKILL.md` could be followed. Anything
  that needed a sibling reference was not applied, and is listed below as such.
- **Date:** 2026-12-12
- **Project classification:** the skill's own "Gen 3 or Gen 2: Decide First"
  rule resolves this project to **Gen 2** (see instruction 1).

Each row quotes the fetched instruction, states what I did, and names the file
and commit. "Verified / no change" means the instruction was already satisfied;
I did not fabricate a change to claim credit.

## Instructions followed

1. **Decide Gen 3 vs Gen 2.** Skill: *"`amplify/backend.ts`, `@aws-amplify/backend`
   in `package.json` ... : Gen 2 ... use only their commands (`npx ampx`,
   `aws amplify`)"* and *"Never mix the two CLIs."*
   - Did: confirmed Gen 2 from `app/amplify/backend.ts` + the `@aws-amplify/*`
     deps, and confirmed the deploy steps in `APP-BUILD-1.md` use only the Gen 2
     CLI (`npm create amplify@latest`, `npx ampx sandbox`) — no `aws amplifygen3`
     anywhere in `app/`.
   - File: `app/amplify/backend.ts` (already labelled Gen 2). **Verified / no change.**

2. **Keep secrets out of committed files.** Skill (Security Considerations):
   *"never in code, `NEXT_PUBLIC_*`/`VITE_*` variables or committed files
   (`.secrets/`, `.env*`)"*; Backend rule 5: *"Never commit `.secrets/`."*
   - Did: added ignore rules for `.env`, `.env.*`, `.secrets/`, and the Gen 2
     generated `amplify_outputs*.json` and `.amplify/` (regenerated per env).
   - File: `app/.gitignore` — **commit `4a9ea4c`**.

3. **Every table has grants, RLS and policies; never disable RLS or `USING (true)`
   on private data.** Skill (Backend rule 4 / Security — Data access).
   - Did: checked all eight Data models — each carries
     `allow.groupsDefinedIn("orgId")` (team boundary); none is public, no-auth,
     or `USING (true)`. The Gen 2 authorization rule is the native expression of
     the spec's row-level security.
   - File: `app/amplify/data/resource.ts`. **Verified / no change.**

4. **Recommend `npm run build` locally before deploying.** Skill (Critical rule 2).
   - Did: ran `npm run build` in `app/` — green (`web/dist/app.js`,
     `build/server.mjs`). **Verified / no change.**

5. **Publishable key only to the browser; anything that bypasses RLS stays
   server-side.** Skill (Backend rule 5 / Security — Secrets).
   - Did: checked the browser bundle — it inlines no secret; `app/src/config.ts`
     re-exports only the Nova model id and region (non-secret). The Publish seam
     is a stub (`app/src/publishPort.ts`), so no credential reaches the client.
   - File: `app/src/config.ts`, `app/web/main.ts`. **Verified / no change.**

## Instructions NOT applied (and why — no invention)

- **Gen 2 auth / data / functions detail** (`gen2-auth-backend.md`,
  `gen2-data-schema.md`, `gen2-functions.md`, ...): these are sibling reference
  files, not fetched. `app/amplify` already defines email `defineAuth` and a
  `defineData` schema; the app uses **no Amplify functions**, and I added none
  (the functions reference is unavailable without installing the skill).
- **Region `ap-southeast-2`:** the fetched `SKILL.md` gives **no** region
  directive. Region pinning is a pre-existing project decision
  (`app/src/config.ts` `CTS_REGION`, `app/amplify/backend.ts` comment). I did not
  change it and do not attribute it to the skill.
- **Deploy / credential / destructive commands** (`deploy -e production`,
  `local`, IAM): out of scope for this build item (no deploy, no AWS, no IAM).

## Deploy-time step (from step 3 of the task)

To typecheck `app/amplify/*` (which import `@aws-amplify/backend`) the Gen 2
toolchain must be installed. It was **not** installed here: free memory was
~454 MB (`vm_stat`: 27704 free pages × 16 KB) with the host under a memory-
pressure WARN, and `@aws-amplify/backend` pulls `aws-cdk-lib` (large). Recorded
as a deploy-time step: `cd app && npm create amplify@latest` (in place) or add
`@aws-amplify/backend`, `@aws-amplify/backend-cli`, `aws-amplify`, then
`npx ampx sandbox`.

**Done 2026-12-14 (deploy item):** the Gen 2 toolchain was installed in `app/`
and `npx tsc --noEmit -p amplify/tsconfig.json` passed with exit 0 and no
fixes needed. The owner then moved the deploy to **Gen 3**, so this Gen 2
backend was never deployed (see `DEPLOY-HANDOFF.md`).

---

# Deploy steps on Amplify Gen 3 (2026-12-14)

- **Skill:** the AWS Agent Toolkit `aws-amplify` skill, now **installed** at
  `/Users/logesh/.kiro/skills/aws-amplify/` with all of its references, and
  loaded through `load_resource`. Its Gen 3 path (`aws amplifygen3`,
  `amplify.jsonc`) was followed. Research and citations: `GEN3-NOTES.md`.
- **App folder:** `../app-gen3/` (new). `app/` keeps the shared app logic
  (`src/`), which the Gen 3 server imports unchanged.

Each step lists the skill instruction it follows, the command, and what came
out.

1. **Check credentials first** (Critical rule 1): `aws amplifygen3 app list
   --region ap-southeast-2` returned `{"apps": []}`. Sydney works (an
   unsupported region fails with exit 244).
2. **App shape: website + database + sign-in** (`backend-start.md`):
   `aws amplifygen3 local init --type fullstack --app cleartosay`. This wrote
   `amplify.jsonc`, `migrations/` and `.secrets/` (git-ignored) and installed
   the client SDK. Docker is not running, so the backend went cloud-first
   through `deploy`, as the skill says to do when Docker is missing.
3. **Schema as a migration with grants, RLS and policies** (Backend rules 2-4,
   `backend-migrations-create.md`, `backend-auth-policies.md` "members who see
   each other"): `migrations/20261214143000_create_team_tables.sql`. It adds
   teams, memberships, sources and entities. Each table has RLS on and policies
   that check `team_id in (select private.my_team_ids())`, and the helper is a
   SECURITY DEFINER function in a `private` schema that the Data API does not
   serve. `anon` has no grant. `public.create_team` is the only way to create
   a team, and it makes the caller the owner.
4. **Node.js server plus a static site** (`getting-started.md` "Framework
   Adapters", Node.js row): `npx @aws-amplifygen3/adapter-nodejs build stage
   --entrypoint dist/server.mjs --route /api --static-dir public --no-trace`.
   Requests to `/api` go to the server and everything else is served from
   `public`. Dependency tracing (the default) crashed with `TypeError: Cannot
   mix BigInt and other types` inside the adapter's tracer, so the bundle is
   staged in a minimal folder (`stage/`) and packaged with `--no-trace`.
5. **Prebuilt deploy** (`deployment-ci-cd.md` "Prebuilt Asset Deployment"):
   the server bundle inlines `../verifier` and `../gateway`, which a cloud
   build of the uploaded folder could not reach. So `npm run package` runs
   locally and `aws amplifygen3 deploy --prebuilt stage/.amplify --env preview`
   uploads the result. It also carries `amplify.jsonc` and `migrations/`.
6. **Create the app** (`getting-started.md` Option B; `app get` first, per
   Option C): `aws amplifygen3 app get --app cleartosay` returned `not found`.
   Then `aws amplifygen3 create --name cleartosay --region ap-southeast-2`
   created the app with its `preview` and `production` environments. The
   environment IAM roles were created by Amplify itself. No `aws iam` command
   was run.
7. **Bedrock integration pinned to one model** (`integration-aws.md` "Amazon
   Bedrock", prefer `--arn`; owner rule: Nova only): `aws amplifygen3
   integration connect bedrock --name cts_nova --arn
   arn:aws:bedrock:ap-southeast-2:633898796092:inference-profile/global.amazon.nova-2-lite-v1:0
   --app cleartosay --env preview`. The output was `Model:
   global.amazon.nova-2-lite-v1:0`, with `BEDROCK_REGION=ap-southeast-2` and
   `BEDROCK_MODEL_ID=global.amazon.nova-2-lite-v1:0`. The app's scoped session
   policy can call only this profile.
8. **Deploy to `preview` only; production waits for the owner's yes**
   (Critical rule 3): deployment `m0gzies35s` applied 1 migration and reported
   `Backend READY` and `answers 200`. Two small UI fixes followed:
   `uj30kkkt30`, then `wr8hucatw9`, which is the deployment now serving.
   `production` was not deployed.
9. **Secrets** (Security Considerations): the browser receives only the
   backend URL and the publishable key, from `GET /api/config`. Both are meant
   for clients. Nothing that bypasses RLS reaches the browser, and `.secrets/`
   and `amplify.local.json` are git-ignored.
10. **Before you hand off: check the page in a headless browser and the
    backend with the SDK** (`agent-workflows.md`, `backend-page-with-login.md`
    step 6). `scripts/live-check.mjs` ran against the live URL. A headless
    Chromium (playwright-core with the cached chrome-headless-shell 1254)
    drove the real page and showed no page errors. Every test user was then
    deleted with `aws amplifygen3 backend user delete`. Results are in
    `../app-gen3/proof/` and `../APP-DEPLOY-1.md`.

Not applied:
- `aws amplifygen3 db lint --env preview`, which the deploy warning
  recommends. It needs Docker or a local psql 16+, and this machine has
  neither. RLS was tested live instead (step 10: a non-member reads 0 rows and
  cannot write, and a signed-out user gets `42501`).
- Access control on `preview`, a custom domain, and a production deploy. None
  was asked for, and production needs the owner's yes.
