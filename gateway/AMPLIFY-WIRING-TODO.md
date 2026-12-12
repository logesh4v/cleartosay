# AMPLIFY-WIRING-TODO.md - wire the Amplify compute role (Amplify step only)

This is the old OWNER-IAM step 19, moved here (N6). It does NOT run during the
gateway build: no Amplify app exists in this account in any Region
(`PROBE.md` section 3), so there is no compute role to read and nothing to
attach yet. Run this only after the Amplify app is created in the Amplify step,
and only once.

## Intent (unchanged from the gateway design)

The Amplify backend is the one production caller of the gateway. It must be able
to:

1. assume `cts-agent-invoker` (and nothing else), so it reaches the gateway only
   as the single Cedar-named principal; and
2. invoke `cts-check` directly to get a verification.

It must NOT be able to write a receipt (`dynamodb:PutItem`) or call the gateway
directly (`bedrock-agentcore:InvokeGateway`). The policy that encodes exactly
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
