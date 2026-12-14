# GEN3-NOTES — AWS Amplify Gen 3 research for ClearToSay

Date 2026-12-14. For the Gen 2 → Gen 3 pivot (steering `steer-bd4f4be9`).
Sources: the installed `aws-amplify` Agent Toolkit skill
(`/Users/logesh/.kiro/skills/aws-amplify/`, which is the AWS Agent Toolkit
Amplify skill, id `aws/agent-toolkit-for-aws/aws-amplify`); the AWS Amplify
pricing page <https://aws.amazon.com/amplify/pricing/>; the Amplify docs
<https://docs.amplify.aws/>. CLI facts were read live from
`aws amplifygen3 ...` against account 633898796092.

## What Amplify Gen 3 is

One CLI (`aws amplifygen3`, part of AWS CLI v2) that deploys a web app and an
optional managed backend together. Config lives in `amplify.jsonc`. The backend
is **managed PostgreSQL** with sign-in, row level security (RLS) and a
PostgREST-compatible Data API behind one HTTPS endpoint. AWS recommends Gen 3
for every new web app (<https://docs.amplify.aws/>, and skill
`getting-started.md`).

## How you create and deploy an app

- Verify creds: `aws amplifygen3 app list` (skill `getting-started.md`).
- Scaffold fullstack (website + DB + sign-in): `aws amplifygen3 local init
  --type fullstack` writes `amplify.jsonc` (with `deploy` + `backend` blocks),
  `migrations/` and `.secrets/`. `local init` itself needs no Docker (only the
  `local run`/`db` commands do).
- Deploy to the `preview` environment (default): `aws amplifygen3 deploy`. The
  build service runs `deploy.install`/`deploy.build` itself; deploy also uploads
  `migrations/` and applies them to the branch's Postgres, and sends
  `backend.auth`. `-e production` only on the user's explicit yes
  (skill Critical Rule 3). CLI prints the public URL (take it from output).
- Region: the CLI acts in `--region` / `AWS_REGION` / profile region. An app
  lives in the region it was created in.

## Managed database, auth, hosting, functions

- **Database**: managed Postgres. Schema changes are new files in `migrations/`
  (`local migration create`, then write table + `grant` + `enable row level
  security` + policies; never edit an applied migration). Tables go in schema
  `public`. RLS is on by default; a table with RLS and no policy reads `[]`.
  Policies use `(select auth.uid())` (skill `backend-migrations-create.md`,
  `backend-auth-grants-rls.md`).
- **Auth / sign-in**: the backend's own user accounts. Email+password is on by
  default; settings in `amplify.jsonc` `backend.auth`. Browser code signs in via
  the Data API `/auth`; the environment's own Amplify URLs are trusted origins
  automatically. Admin user management: `aws amplifygen3 backend user
  create|list|delete` (skill `backend-auth-config.md`, `backend-auth-users.md`).
- **Hosting**: managed, HTTPS with a managed certificate, managed WAF firewall
  on by default at no cost on every plan including free (skill `firewall.md`).
- **Server functions**: Gen 3 has no standalone "function" resource; server-side
  code is the framework's own server code (Next.js route handlers / server
  actions, or the Node adapter) running on Amplify compute. It reaches AWS
  services through **integrations** (`dsql`, `s3`, `bedrock`, `custom`) whose
  variables are server-side only. There is **no** cron/edge/WebSocket function
  type (skill `backend-available.md` "Not available").

## Nova (owner rule: Nova family only)

- Use the `bedrock` integration: `aws amplifygen3 integration connect bedrock
  --name cts_nova --arn <nova-profile-arn> --env preview`. Pinning `--arn` scopes
  the app's IAM to exactly that model/profile (Nova only). Server code calls it
  with `BEDROCK_REGION`/`BEDROCK_MODEL_ID` (skill `integration-aws.md`).
- Sydney Nova 2 Lite inference-profile ARN (live-read):
  `arn:aws:bedrock:ap-southeast-2:633898796092:inference-profile/global.amazon.nova-2-lite-v1:0`.
  ClearToSay's existing `gateway/src/novaExtractor.ts` already calls this exact
  model through Bedrock Converse; the Gen 3 server route reuses it unchanged, so
  the app calls **no model other than Nova**.

## The four gates from the steering

1. **Sydney (ap-southeast-2)**: AVAILABLE. `aws amplifygen3 app list
   --region ap-southeast-2` returns normally (`{"apps": []}`), not the
   `Amplify is not available in the <region> Region.` error (exit 244) the skill
   says an unsupported region gives (`getting-started.md`). Live Nova also runs
   in Sydney.
2. **Free tier**: SATISFIABLE without spending. Pricing page
   <https://aws.amazon.com/amplify/pricing/>: on the **Basic (free) plan**,
   compute (builds, server rendering) and **backend compute (database, Data API,
   authentication) pause until next month** when the allowance is reached — they
   do **not** bill overages. Overage billing exists only on Pro/Pro Plus and is
   off until you turn it on and set a cap. So a Basic-plan deploy incurs no
   money beyond the free allowance; worst case the backend pauses. A free-plan
   backend also auto-pauses after 7 days idle or when monthly BCU-hours are used
   up (`backend-environments.md`); `backend resume` brings it back. The managed
   WAF firewall is free (`firewall.md`). I will NOT enable overages, NOT add a
   custom Web ACL (paid), and NOT raise capacity units. No command reports which
   plan the account is on, so this assumes the account is on Basic or that
   overages are off (`what-not-to-do.md`); either way, no overage = no charge.
   Separate from the Amplify plan, each live Nova call is billed as ordinary
   Bedrock usage (Nova 2 Lite, fractions of a cent; the demo makes a handful of
   calls). Live Nova is the explicitly-requested core function (the task and the
   "Nova only" owner rule both mandate it), so this tiny Bedrock cost is owner-
   sanctioned; it is recorded in APP-DEPLOY-1.md under costs.
3. **Per-team isolation**: SUPPORTED, and a better fit than Gen 2. Postgres RLS
   policies keyed to a membership table scope every row to the signed-in user's
   team (`backend-auth-grants-rls.md`). This matches the original spec's
   "Postgres + SQL RLS keyed by team".
4. **Toolkit skill covers Gen 3**: YES. The installed `aws-amplify` skill is the
   AWS Agent Toolkit Amplify skill and its Gen 3 path (`aws amplifygen3`,
   `amplify.jsonc`, backend references) is what this build follows.

## Decision: GO — port to Gen 3 and deploy

All four gates pass, so no `question` is raised. Plan: a Next.js fullstack
Gen 3 app (same two screens + Publish placeholder), managed Postgres with
per-team RLS, managed email+password sign-in, the `bedrock` integration pinned
to Nova 2 Lite, deployed to `preview` in ap-southeast-2. Docker is not running,
so the backend is provisioned cloud-first by `deploy` (migrations applied in the
cloud); live checks use the HTTP Data API + the deployed verify route, not psql.
