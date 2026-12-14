# DEPLOY-HANDOFF — state at the Gen 2 → Gen 3 pivot

Date: 2026-12-14. Branch `feat/amplify-app`. Written when Logesh changed the
deploy target from Amplify **Gen 2** to **Gen 3** mid-task (steering
`steer-bd4f4be9`).

## Gen 2 AWS resources deployed: NONE

No Amplify Gen 2 (or any) AWS resource was ever provisioned by this task.
`npx ampx sandbox` was **not** run; no `aws amplify` / `aws amplifygen3`
create/deploy was run before the pivot. `aws amplifygen3 app list` in
ap-southeast-2 returns `{"apps": []}`. There is nothing in the account to tear
down from the Gen 2 line of work.

## Gen 2 local changes made before the pivot (local only, no cloud effect)

Done while the target was still Gen 2:

1. Installed the Gen 2 backend toolchain as devDependencies in `app/`
   (`@aws-amplify/backend`, `@aws-amplify/backend-cli`, `aws-amplify`,
   `typescript`). This updated `app/package.json` and `app/package-lock.json`
   and added `app/node_modules/` (git-ignored). No network/AWS effect.
2. Added `app/amplify/tsconfig.json` (Gen 2 backend typecheck config).
3. **Typechecked `app/amplify/*`** (gap 1 from APP-BUILD-2.md) with the Gen 2
   toolchain: `npx tsc --noEmit -p amplify/tsconfig.json` → exit 0, clean. The
   Gen 2 backend files (`backend.ts`, `auth/resource.ts`, `data/resource.ts`)
   needed no fix.

These Gen 2 local files (`app/amplify/*`, the Gen 2 devDeps) are left in place,
not deleted, per the steering ("do not delete anything yet"). The Gen 3 app is
built in a separate folder so nothing collides.

## Live facts confirmed before the pivot (still valid for Gen 3)

- AWS default setup works: account `633898796092`, user `logesh-admin`.
- Live Nova works in Sydney: `global.amazon.nova-2-lite-v1:0` via Bedrock
  Converse returned in ~485 ms (one test call, 56 tokens).
- Nova 2 Lite inference-profile ARN (Sydney):
  `arn:aws:bedrock:ap-southeast-2:633898796092:inference-profile/global.amazon.nova-2-lite-v1:0`.

See `GEN3-NOTES.md` for the Gen 3 research and the go decision.
