# AMPLIFY-WIRING-TODO.md - wire the Amplify compute role (Amplify step only)

## Gate 0 - run first; it must print PASS before any Amplify permission is attached (R3-B3, R4-B1, R4-M1)

D5 minted fixture-backed receipts. Gate 0 proves that **no D5 receipt is
reachable**, not only that the minting function is gone. It reads back, as not
found: the D5 receipts table `cts-receipts-d5`, the D5 functions
`cts-check-d5`, `cts-verify-d5` and `cts-publish-d5`, their three CloudWatch
log groups, the D5 roles `cts-check-d5-role`, `cts-verify-d5-role`,
`cts-publish-d5-role` and `cts-d5-tester`, and the gateway
role's `cts-gateway-d5-invoke` policy (an access error or any other output is
a STOP). It then reads back production `cts-check` (CTS_TEAM team-a, table
`cts-receipts`, no D5 setting), production `cts-verify` and `cts-publish`
(exactly `CTS_RECEIPTS_TABLE=cts-receipts`, `CTS_REGION=ap-southeast-2`,
`CTS_TEAM=team-a`, plus the receiver-host allow-list on publish) and both
gateway targets (READY, on the production ARNs). It is the same command as the
last step of DEPLOY-PLAN D6a.

```
R=$(mktemp -d); for f in cts-check-d5 cts-verify-d5 cts-publish-d5; do aws lambda get-function --function-name "$f" --region ap-southeast-2 > "$R/gone-fn-$f.out" 2>&1; done; for g in cts-check-d5 cts-verify-d5 cts-publish-d5; do aws logs describe-log-streams --log-group-name "/aws/lambda/$g" --region ap-southeast-2 > "$R/gone-loggroup-$g.out" 2>&1; done; aws dynamodb describe-table --table-name cts-receipts-d5 --region ap-southeast-2 > "$R/gone-table-cts-receipts-d5.out" 2>&1; for r in cts-check-d5-role cts-verify-d5-role cts-publish-d5-role cts-d5-tester; do aws iam get-role --role-name "$r" > "$R/gone-role-$r.out" 2>&1; done; aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-d5-invoke > "$R/gone-policy-cts-gateway-d5-invoke.out" 2>&1; aws lambda get-function-configuration --function-name cts-check --region ap-southeast-2 --query Environment.Variables --output json > "$R/check-env.json" 2>&1; GW=$(aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='ctsgateway-cts-gateway' || name=='ctsgateway-default-cts-gateway'].gatewayId" --output text); aws lambda get-function-configuration --function-name cts-verify --region ap-southeast-2 --query Environment.Variables --output json > "$R/verify-env.json" 2>&1; aws lambda get-function-configuration --function-name cts-publish --region ap-southeast-2 --query Environment.Variables --output json > "$R/publish-env.json" 2>&1; aws lambda get-function-url-config --function-name cts-receiver --region ap-southeast-2 --query FunctionUrl --output text > "$R/receiver-url.txt" 2>&1; for t in $(aws bedrock-agentcore-control list-gateway-targets --gateway-identifier "$GW" --region ap-southeast-2 --query "items[].targetId" --output text); do aws bedrock-agentcore-control get-gateway-target --gateway-identifier "$GW" --target-id "$t" --region ap-southeast-2 --query "{name:name,status:status,lambdaArn:targetConfiguration.mcp.lambda.lambdaArn}" --output json > "$R/target-$t.json" 2>&1; done; node /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/scripts/d5.mjs gate0 "$R" /Users/logesh/.cts-d5-tmp/run-state
```

On `STOP`, do not continue: run DEPLOY-PLAN D5.14 and D6a, then this gate
again, and attach nothing until it prints PASS. On PASS the gate also removes
the D5 run marker `/Users/logesh/.cts-d5-tmp/run-state` if one is left (R6-M1:
D5 is torn down, so no D5 run is in progress); if the generated D5 config is
still there, DEPLOY-PLAN D5.15 then deletes it. Independently of this gate,
production `cts-verify` and `cts-publish` accept only receipts whose
server-set issuer is `prod` (compiled into the bundle, no env setting changes
it), and production `cts-check` has no fixture mode, so after this gate the
only receipt source the app can reach is the production path (Postgres + live
Nova).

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
