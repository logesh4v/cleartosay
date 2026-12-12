# AMPLIFY-WIRING-TODO.md - wire the Amplify compute role (Amplify step only)

## Gate 0 - run first; it must print PASS before any Amplify permission is attached (R3-B3)

The D5 harness function `cts-check-d5` can mint receipts from the two-team test
fixture. It, its role `cts-check-d5-role`, and the tester role `cts-d5-tester`
must be gone (DEPLOY-PLAN D6a), and production `cts-check` must carry no D5
setting, before the app is allowed to invoke `cts-check` or assume the
invoker. This command checks all four:

```
F=$(aws lambda get-function --function-name cts-check-d5 --region ap-southeast-2 2>&1); R=$(aws iam get-role --role-name cts-check-d5-role 2>&1); T=$(aws iam get-role --role-name cts-d5-tester 2>&1); V=$(aws lambda get-function-configuration --function-name cts-check --region ap-southeast-2 --query "Environment.Variables" --output json 2>&1); if printf '%s' "$F" | grep -q ResourceNotFoundException && printf '%s' "$R" | grep -q NoSuchEntity && printf '%s' "$T" | grep -q NoSuchEntity && printf '%s' "$V" | grep -q CTS_TEAM && test -z "$(printf '%s' "$V" | grep -E 'CTS_SOURCE_MODE|CTS_D5_')"; then echo "PASS: cts-check-d5, its role and the tester are gone; production cts-check has no D5 setting"; else echo "STOP: a D5 artefact remains; run DEPLOY-PLAN D6a first and attach nothing"; fi
```

On `STOP`, do not continue. Production `cts-check` has no fixture mode in its
code (it refuses to start with a D5 setting), so after this gate the only
receipt source the app can reach is the production path (Postgres + live Nova).

## What this file is

This is the old OWNER-IAM step 19, moved here (N6). It does NOT run during the
gateway build: no Amplify app exists in this account in any Region
(`PROBE.md` section 3), so there is no compute role to read and nothing to
attach yet. Run this only after the Amplify app is created in the Amplify step,
after Gate 0 prints PASS, and only once.

## Intent (unchanged from the gateway design)

The Amplify backend is the one production caller of the gateway. It must be able
to:

1. assume `cts-agent-invoker` (and nothing else), so it reaches the gateway only
   as the single Cedar-named principal; and
2. invoke `cts-check` directly to get a verification.

It must NOT be able to write a receipt (`dynamodb:PutItem`) or call the gateway
directly (`bedrock-agentcore:InvokeGateway`). Before the app is live, the
Postgres store (`src/postgresSourceStore.ts`) must be built: until then
production cts-check throws on every call and mints nothing. The policy that encodes exactly
this is already written: `iam/amplify-invoke-gateway.json` (`sts:AssumeRole` on
`cts-agent-invoker` + `lambda:InvokeFunction` on `cts-check`, nothing else).

Two IAM changes are needed once the app's compute role ARN is known:

- **Attach** `iam/amplify-invoke-gateway.json` to the Amplify compute role.
- **Add** that compute role as a `Principal.AWS` entry in
  `iam/cts-agent-invoker-trust.json` (today it trusts only `cts-d5-tester`;
  after D5 the tester is deleted, so the Amplify role becomes the one trusted
  caller), then `aws iam update-assume-role-policy` on `cts-agent-invoker`.

## What must be confirmed first (do not guess)

The earlier draft used the Gen 2 `aws amplify list-apps` API and treated
`iamServiceRoleArn` as the compute role. That is wrong for a Gen 3 backend and
is removed. Before writing any command here, confirm against the current Amplify
docs (or the `aws-amplify` skill) for the generation actually used:

- **[UNVERIFIED] the Amplify generation and the exact CLI** for this app
  (Gen 2 `aws amplify ...` vs Gen 3 `aws amplifygen3 ...`). Do not assume a
  subcommand name.
- **[UNVERIFIED] how to read the app's compute/environment role ARN** for that
  generation (the role the running backend assumes), and whether a Bedrock/
  integration "full role" mode must be enabled first.
- **[UNVERIFIED] the environment name** the app deploys under.

Once those three are confirmed, write the two IAM commands with the resolved
role ARN substituted (no `$AMPLIFY_ROLE` token left inside a JSON file: shell
variables are not expanded inside a file the CLI reads, so build the trust JSON
with the literal ARN before calling `update-assume-role-policy`). Read both
policies back with `aws iam get-role-policy` and `aws iam get-role` and record
them with the Amplify-step evidence.
