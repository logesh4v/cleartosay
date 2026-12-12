# OWNER-IAM.md - the IAM steps Logesh runs himself

Kiro Crew safety floors block an agent session from creating or changing IAM
roles and policies, so every step here is owner-run in your own Terminal. Run
them in order. Each code block is one command on one line: copy the whole block,
paste, run. A plain description sits above each command and a check below it.

The account id (633898796092) is already filled into every file under
`/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/` and the two
`.cedar` files, so there is nothing to edit before steps 1-13. The gateway id
and policy engine id are filled after the gateway exists, in the post-deploy
steps 15-19.

The default AWS CLI profile is used throughout. Everything is in Sydney.

---

**1. Point the AWS CLI at Sydney for this build.**

```
aws configure set region ap-southeast-2
```

Check it worked:

```
aws configure get region
```

It should print `ap-southeast-2`.

---

**2. Create the gateway execution role with its trust policy.**

```
aws iam create-role --role-name cts-gateway-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-gateway-role
```

The output should show `bedrock-agentcore.amazonaws.com` as the trusted service.

---

**3. Attach the gateway role's pre-deploy permissions (invoke the two tool Lambdas).**

```
aws iam put-role-policy --role-name cts-gateway-role --policy-name cts-gateway-invoke --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-perms.json
```

Check it worked:

```
aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-invoke
```

It should list `lambda:InvokeFunction` on `cts-verify` and `cts-publish`. The three Policy permissions are attached later in step 18, once the ids exist.

---

**4. Create the verify Lambda execution role.**

```
aws iam create-role --role-name cts-verify-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-verify-lambda-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-verify-role
```

---

**5. Attach the verify Lambda's permissions (logs plus read the receipts table).**

```
aws iam put-role-policy --role-name cts-verify-role --policy-name cts-verify-inline --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-verify-lambda-perms.json
```

Check it worked:

```
aws iam get-role-policy --role-name cts-verify-role --policy-name cts-verify-inline
```

It should list `dynamodb:GetItem` only (no write).

---

**6. Create the publish Lambda execution role.**

```
aws iam create-role --role-name cts-publish-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-publish-lambda-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-publish-role
```

---

**7. Attach the publish Lambda's permissions (logs, read and conditional-mark the receipt, invoke the receiver function URL).**

```
aws iam put-role-policy --role-name cts-publish-role --policy-name cts-publish-inline --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-publish-lambda-perms.json
```

Check it worked:

```
aws iam get-role-policy --role-name cts-publish-role --policy-name cts-publish-inline
```

It should list `dynamodb:GetItem`, `dynamodb:UpdateItem`, and `lambda:InvokeFunctionUrl` plus `lambda:InvokeFunction` on `cts-receiver`. There is no `dynamodb:PutItem`: the publish role cannot create a receipt.

---

**8. Create the webhook-receiver Lambda execution role.**

```
aws iam create-role --role-name cts-receiver-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-receiver-lambda-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-receiver-role
```

---

**9. Attach the receiver Lambda's permissions (logs only).**

```
aws iam put-role-policy --role-name cts-receiver-role --policy-name cts-receiver-inline --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-receiver-lambda-perms.json
```

Check it worked:

```
aws iam get-role-policy --role-name cts-receiver-role --policy-name cts-receiver-inline
```

---

**10. Create the cts-check Lambda execution role.** cts-check is the only thing that may write a receipt.

```
aws iam create-role --role-name cts-check-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-check-lambda-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-check-role
```

---

**11. Attach the cts-check permissions (logs, write the receipt, run the Nova extractor).**

```
aws iam put-role-policy --role-name cts-check-role --policy-name cts-check-inline --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-check-lambda-perms.json
```

Check it worked:

```
aws iam get-role-policy --role-name cts-check-role --policy-name cts-check-inline
```

It should list `dynamodb:PutItem` and `dynamodb:GetItem` on `cts-receipts`, and the three `bedrock:InvokeModel` statements of the global cross-Region inference policy (the Sydney inference profile, the Sydney foundation model, and the region-less global foundation model), each bound to the Nova 2 Lite global profile. This is the ONLY role in the account with `dynamodb:PutItem` on the receipts table.

---

**11A. Create the short-lived D5 tester role (N9).** D5 is the only thing that assumes the gateway invoker. This dedicated role keeps the invoker's trust off account-root. Delete it after D5 (see DEPLOY-PLAN D6).

```
aws iam create-role --role-name cts-d5-tester --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-d5-tester-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-d5-tester
```

The trust should allow `arn:aws:iam::633898796092:root` to assume the role.

---

**11B. Attach the D5 tester's only permission (assume the gateway invoker).**

```
aws iam put-role-policy --role-name cts-d5-tester --policy-name cts-d5-tester-inline --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-d5-tester-perms.json
```

Check it worked:

```
aws iam get-role-policy --role-name cts-d5-tester --policy-name cts-d5-tester-inline
```

It should list `sts:AssumeRole` on `cts-agent-invoker` only.

---

**12. Create the agent invoker role with its trust policy.** Both Cedar permits name this role as the gateway caller; only `cts-d5-tester` may assume it (N9), so no account-root principal can become the gateway caller.

```
aws iam create-role --role-name cts-agent-invoker --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-agent-invoker
```

The trust should allow `arn:aws:iam::633898796092:role/cts-d5-tester` to assume the role, and nothing else.

---

**13. Attach the agent invoker's only permission (invoke the gateway).** The gateway id here is still the `GATEWAY_ID` placeholder (it matches no real gateway, so it grants nothing yet); step 16 re-attaches a generated copy with the real id filled in.

```
aws iam put-role-policy --role-name cts-agent-invoker --policy-name cts-agent-invoker-inline --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-perms.json
```

Check it worked:

```
aws iam get-role-policy --role-name cts-agent-invoker --policy-name cts-agent-invoker-inline
```

It should list `bedrock-agentcore:InvokeGateway` only.

---

**14. Note for Greenlight (build-time only).** When you run Greenlight in Sydney
to author and check `gateway/policy.cedar`, it prints the IAM policy it needs.
Attach that printed policy to your own CLI principal yourself with
`aws iam put-role-policy` or `aws iam attach-user-policy`; it is not reproduced
here because Greenlight generates it. Greenlight is Preview under the AWS Service
Terms.

---

## Post-deploy: run steps 15-18 interleaved with DEPLOY-PLAN step D4

The order matters (N1). The gateway must exist (D4 step 1-3) before step 15. The
gateway role's Policy permissions must be attached (step 16) before the policy
engine is created, or creating it returns InternalServerException. The policy
engine must exist (D4 step 4, LOG_ONLY) before step 17 can read its id. Run all
blocks in the same Terminal session so the shell variables persist. Each `.filled`
file is generated from a committed placeholder template, so every fill block is
safe to re-run: it regenerates the file from the template with the current
variable, never edits a file in place.

**15. Read the gateway id into a shell variable, and stop if it is empty.** Run after DEPLOY-PLAN D4 has created and deployed the gateway.

```
GATEWAY_ID=$(aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='cts-gateway'].gatewayId | [0]" --output text); if [ -z "$GATEWAY_ID" ] || [ "$GATEWAY_ID" = "None" ]; then echo "STOP: gateway id empty. Read it from 'agentcore status --json' or the console, then run: GATEWAY_ID=the-real-id"; else echo "GATEWAY_ID=$GATEWAY_ID"; fi
```

Check it worked:

```
echo "$GATEWAY_ID"
```

It should print one gateway id, not an empty line or `None`.

---

**16. Fill the gateway id into the bootstrap gateway policy, the invoker policy and the Cedar files, then attach the temporary gateway-role Policy (scoped to this gateway and `policy-engine/*`).** This temporary scope lets the gateway role evaluate a policy engine before its id is known. Run before DEPLOY-PLAN D4 creates the policy engine.

```
if [ -z "$GATEWAY_ID" ] || [ "$GATEWAY_ID" = "None" ]; then echo "STOP: set GATEWAY_ID first (step 15)"; else perl -pe "s/GATEWAY_ARN/arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:gateway\/$GATEWAY_ID/g; s/GATEWAY_ID/$GATEWAY_ID/g" /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-policy-bootstrap.json > /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-policy.filled.json && perl -pe "s/GATEWAY_ID/$GATEWAY_ID/g" /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-perms.json > /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-perms.filled.json && perl -pe "s/GATEWAY_ARN/arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:gateway\/$GATEWAY_ID/g; s/GATEWAY_ID/$GATEWAY_ID/g" /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/gateway/policy.cedar > /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/gateway/policy.filled.cedar && perl -pe "s/GATEWAY_ARN/arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:gateway\/$GATEWAY_ID/g; s/GATEWAY_ID/$GATEWAY_ID/g" /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/gateway/policy-single-use.cedar > /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/gateway/policy-single-use.filled.cedar && echo "filled"; fi
```

Re-attach the invoker policy with the real gateway id:

```
aws iam put-role-policy --role-name cts-agent-invoker --policy-name cts-agent-invoker-inline --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-perms.filled.json
```

Attach the temporary gateway-role Policy (gateway and `policy-engine/*`):

```
aws iam put-role-policy --role-name cts-gateway-role --policy-name cts-gateway-policy --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-policy.filled.json
```

Check both:

```
aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-policy
```

It should list `GetPolicyEngine`, `AuthorizeAction`, `PartiallyAuthorizeActions` and `GetWorkloadAccessToken`, with the policy-engine resource as `policy-engine/*` for now. Now run DEPLOY-PLAN D4 step 4 up to creating the policy engine in LOG_ONLY, then return here.

---

**17. Read the policy engine id into a shell variable, and stop if it is empty.** Run after DEPLOY-PLAN D4 has created the policy engine in LOG_ONLY. The field is `policyEngineId` under `policyEngines` (N1).

```
POLICY_ENGINE_ID=$(aws bedrock-agentcore-control list-policy-engines --region ap-southeast-2 --query "policyEngines[?name=='cts-policy-engine'].policyEngineId | [0]" --output text); if [ -z "$POLICY_ENGINE_ID" ] || [ "$POLICY_ENGINE_ID" = "None" ]; then echo "STOP: policy engine id empty. Read it from 'agentcore status --json' or the console, then run: POLICY_ENGINE_ID=the-real-id"; else echo "POLICY_ENGINE_ID=$POLICY_ENGINE_ID"; fi
```

Check it worked:

```
echo "$POLICY_ENGINE_ID"
```

It should print one policy engine id, not an empty line or `None`.

---

**18. Tighten the gateway-role Policy to the exact engine ARN and re-attach it.** This replaces the `policy-engine/*` wildcard with the one engine id. Run before DEPLOY-PLAN D4 adds the Cedar policy and promotes to ENFORCE.

```
if [ -z "$GATEWAY_ID" ] || [ "$GATEWAY_ID" = "None" ] || [ -z "$POLICY_ENGINE_ID" ] || [ "$POLICY_ENGINE_ID" = "None" ]; then echo "STOP: set GATEWAY_ID (step 15) and POLICY_ENGINE_ID (step 17) first"; else perl -pe "s/POLICY_ENGINE_ID/$POLICY_ENGINE_ID/g; s/GATEWAY_ID/$GATEWAY_ID/g" /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-policy-perms.json > /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-policy.filled.json && echo "tightened"; fi
```

Re-attach the tightened policy (same policy name, replaced in place):

```
aws iam put-role-policy --role-name cts-gateway-role --policy-name cts-gateway-policy --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-policy.filled.json
```

Check it worked:

```
aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-policy
```

It should now list the same four actions on the exact `policy-engine/$POLICY_ENGINE_ID` ARN, with no `policy-engine/*` wildcard left. Now return to DEPLOY-PLAN D4 to add the Cedar policy and promote the engine to ENFORCE.

---

**Amplify compute-role wiring.** The old step 19 is removed: no Amplify app exists
in this account yet (`PROBE.md` section 3), so there is nothing to wire and no
Gen 3 environment role to read. The step, unchanged in intent, now lives in
`AMPLIFY-WIRING-TODO.md` for the Amplify step to run once the app exists.
