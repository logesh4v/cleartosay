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

It should list `dynamodb:PutItem` and `dynamodb:GetItem` on `cts-receipts`, and `bedrock:InvokeModel`. This is the ONLY role in the account with `dynamodb:PutItem` on the receipts table.

---

**12. Create the agent invoker role with its trust policy.** Both Cedar permits name this role as the gateway caller; for the deny test, your own account may assume it.

```
aws iam create-role --role-name cts-agent-invoker --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-agent-invoker
```

The trust should allow `arn:aws:iam::633898796092:root` to assume the role.

---

**13. Attach the agent invoker's only permission (invoke the gateway).** The gateway id is filled in step 17; attach the file now and it is updated in place there.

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

## Post-deploy: run steps 15-18 after DEPLOY-PLAN step D4 creates the gateway and policy engine

These blocks set two shell variables from read-only queries, then fill the ids
into the policy files and attach the gateway role's Policy permissions. Run them
in the same Terminal session so the variables persist.

**15. Read the gateway id into a shell variable.** [UNVERIFIED] the exact query field; if it prints empty, read the id from `agentcore status --json` or the AgentCore console and set `GATEWAY_ID` by hand in the same shell.

```
GATEWAY_ID=$(aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='cts-gateway'].gatewayId | [0]" --output text)
```

Check it worked:

```
echo "$GATEWAY_ID"
```

It should print one gateway id, not an empty line.

---

**16. Read the policy engine id into a shell variable.** [UNVERIFIED] the exact query field; if empty, read it from `agentcore status --json` or the console and set `POLICY_ENGINE_ID` by hand.

```
POLICY_ENGINE_ID=$(aws bedrock-agentcore-control list-policy-engines --region ap-southeast-2 --query "items[?name=='RefundPolicyEngine' || name=='cts-policy-engine'].policyEngineId | [0]" --output text)
```

Check it worked:

```
echo "$POLICY_ENGINE_ID"
```

It should print one policy engine id.

---

**17. Fill the gateway id, gateway ARN and policy engine id into the policy files.**

```
perl -pi -e "s/POLICY_ENGINE_ID/$POLICY_ENGINE_ID/g; s/GATEWAY_ARN/arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:gateway\/$GATEWAY_ID/g; s/GATEWAY_ID/$GATEWAY_ID/g" /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-policy-perms.json /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-perms.json /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/gateway/policy.cedar /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/gateway/policy-single-use.cedar
```

Check it worked:

```
grep -R "GATEWAY_ID\|GATEWAY_ARN\|POLICY_ENGINE_ID" /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-policy-perms.json /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-perms.json /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/gateway/policy.cedar
```

It should print nothing: every placeholder is filled. Re-attach the invoker policy from step 13 so the filled gateway ARN takes effect:

```
aws iam put-role-policy --role-name cts-agent-invoker --policy-name cts-agent-invoker-inline --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-perms.json
```

---

**18. Attach the gateway role's Policy permissions (the three AgentCore Policy actions, scoped to this gateway and engine).** Without these, attaching the policy engine returns InternalServerException and every tool call is denied.

```
aws iam put-role-policy --role-name cts-gateway-role --policy-name cts-gateway-policy --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-policy-perms.json
```

Check it worked:

```
aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-policy
```

It should list `AuthorizeAction`, `PartiallyAuthorizeActions`, `GetPolicyEngine` and `GetWorkloadAccessToken`.

---

**19. Wire the Amplify compute role (only once the Amplify app exists).** The app
assumes `cts-agent-invoker` to call the gateway and invokes `cts-check` to get a
verification; it never writes a receipt and never calls the gateway directly.
Read the Amplify compute role name into a shell variable, attach the app policy,
then add the Amplify role to the invoker's trust. The Amplify Bedrock
integration must be in full role mode first.

```
AMPLIFY_ROLE=$(aws amplify list-apps --region ap-southeast-2 --query "apps[?name=='cleartosay'].iamServiceRoleArn | [0]" --output text)
```

Check it printed the role ARN:

```
echo "$AMPLIFY_ROLE"
```

Attach the app policy to that role (the role NAME is the part after the last slash):

```
aws iam put-role-policy --role-name "${AMPLIFY_ROLE##*/}" --policy-name cts-amplify-app --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/amplify-invoke-gateway.json
```

Check it worked:

```
aws iam get-role-policy --role-name "${AMPLIFY_ROLE##*/}" --policy-name cts-amplify-app
```

It should list `sts:AssumeRole` on `cts-agent-invoker` and `lambda:InvokeFunction` on `cts-check`, and no `dynamodb:PutItem` and no direct `InvokeGateway`. Then add the Amplify role to the invoker's trust so the app can assume it (edit `cts-agent-invoker-trust.json` to add `"$AMPLIFY_ROLE"` as a second `Principal.AWS` entry, then):

```
aws iam update-assume-role-policy --role-name cts-agent-invoker --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-trust.json
```
