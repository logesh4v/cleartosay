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
