# OWNER-IAM.md - the IAM steps Logesh runs himself

Kiro Crew safety floors block an agent session from creating or changing IAM
roles and policies, so every step here is owner-run in your own Terminal. Run
them in order. Each code block is one command on one line: copy the whole block.

Before you start, in each file under
`/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/`, replace
`<ACCOUNT_ID>` with your 12-digit account id. Replace `<GATEWAY_ID>` in
`amplify-invoke-gateway.json` only at step 11, after the gateway exists.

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

**3. Attach the gateway role's least-privilege permissions.**

```
aws iam put-role-policy --role-name cts-gateway-role --policy-name cts-gateway-inline --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-perms.json
```

Check it worked:

```
aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-inline
```

It should list `lambda:InvokeFunction` and `bedrock-agentcore:GetWorkloadAccessToken`.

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

**7. Attach the publish Lambda's permissions (logs plus read and conditional-mark the receipt).**

```
aws iam put-role-policy --role-name cts-publish-role --policy-name cts-publish-inline --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-publish-lambda-perms.json
```

Check it worked:

```
aws iam get-role-policy --role-name cts-publish-role --policy-name cts-publish-inline
```

It should list `dynamodb:GetItem` and `dynamodb:UpdateItem`, and no other data action.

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

**10. Note for Greenlight (build-time only).** When you run Greenlight in Sydney
to author and check `gateway/policy.cedar`, it prints the IAM policy it needs.
Attach that printed policy to your own CLI principal yourself with
`aws iam put-role-policy` or `aws iam attach-user-policy`; it is not reproduced
here because Greenlight generates it. Greenlight is Preview under the AWS Service
Terms.

---

**11. After the gateway exists (run this once DEPLOY-PLAN step D4 has created the
gateway).** Put the real gateway id into `amplify-invoke-gateway.json` in place
of `<GATEWAY_ID>`, then attach the statement to your Amplify compute role. Find
that role name in the Amplify console (App settings) or with
`aws amplifygen3 ...`; it is written below as `<AMPLIFY_COMPUTE_ROLE>`. The
Amplify Bedrock integration must be in **full** role mode first (a custom
integration does not connect in scoped mode).

```
aws iam put-role-policy --role-name <AMPLIFY_COMPUTE_ROLE> --policy-name cts-amplify-invoke-gateway --policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/amplify-invoke-gateway.json
```

Check it worked:

```
aws iam get-role-policy --role-name <AMPLIFY_COMPUTE_ROLE> --policy-name cts-amplify-invoke-gateway
```

It should list `bedrock-agentcore:InvokeGateway` on the gateway ARN and
`dynamodb:PutItem` on the receipts table.
