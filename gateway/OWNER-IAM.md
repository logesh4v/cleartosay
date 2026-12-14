# OWNER-IAM.md - the IAM steps Logesh runs himself

Kiro Crew safety floors block an agent session from creating or changing IAM
roles and policies, so every step here is owner-run in your own Terminal (macOS
zsh). Run them in order. Each code block is ONE command on one line: copy the
whole block, paste, run. A plain description sits above each command and a
check below it. No block has a comment line or a value for you to fill in.

Every `put-role-policy` is a single guarded command (R3-M2): it first checks
that the policy file is valid JSON with no leftover placeholder
(`GATEWAY_ID`, `GATEWAY_ARN`, `POLICY_ENGINE_ID`), and only then attaches it. If
the check fails it prints `STOP: ...` and attaches nothing. The post-deploy
steps 18 and 19 also read the live ids from AWS inside the same command,
regenerate the `.filled` file from its committed template, and delete the
`.filled` files when anything fails, so a stale file from an earlier run can
never be attached.

The account id (633898796092) is already filled into every file under
`/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/` and the two
`.cedar` templates. The default AWS CLI profile is used throughout.

---

**1. Region: everything is Sydney, without changing your CLI defaults (R7-M1).**

This runbook never writes your shared AWS config, so your default Region is
left exactly as it was. Every `aws` CLI call below and in `DEPLOY-PLAN.md`
carries an explicit `--region ap-southeast-2`. The AgentCore CLI commands that
would otherwise read the ambient Region are each prefixed with a
process-scoped `AWS_REGION=ap-southeast-2` on that one command line, which sets
the Region for that command only and is gone when it exits. Do not run
`aws configure set region`: it would overwrite your default Region permanently
and is deliberately absent here.

---

**2. Create the gateway execution role with its trust policy.**

```
aws iam create-role --role-name cts-gateway-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-gateway-role --query Role.AssumeRolePolicyDocument
```

The output should show `bedrock-agentcore.amazonaws.com` as the trusted service.

---

**3. Attach the gateway role's pre-deploy permissions (invoke the two tool Lambdas).**

```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-gateway-role --policy-name cts-gateway-invoke --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```

Check it worked:

```
aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-invoke
```

It should list `lambda:InvokeFunction` on `cts-verify` and `cts-publish`. The Policy permissions are attached later in steps 18 and 19, once the ids exist.

---

**4. Create the verify Lambda execution role.**

```
aws iam create-role --role-name cts-verify-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-verify-lambda-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-verify-role --query Role.Arn
```

---

**5. Attach the verify Lambda's permissions (logs plus read the receipts table).**

```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-verify-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-verify-role --policy-name cts-verify-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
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
aws iam get-role --role-name cts-publish-role --query Role.Arn
```

---

**7. Attach the publish Lambda's permissions (logs, read and conditional-mark the receipt, invoke the receiver function URL).**

```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-publish-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-publish-role --policy-name cts-publish-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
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
aws iam get-role --role-name cts-receiver-role --query Role.Arn
```

---

**9. Attach the receiver Lambda's permissions (logs only).**

```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-receiver-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-receiver-role --policy-name cts-receiver-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```

Check it worked:

```
aws iam get-role-policy --role-name cts-receiver-role --policy-name cts-receiver-inline
```

---

**10. Create the production cts-check Lambda execution role.** cts-check is the application's receipt writer.

```
aws iam create-role --role-name cts-check-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-check-lambda-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-check-role --query Role.Arn
```

---

**11. Attach the production cts-check permissions (logs, write the receipt, run the Nova extractor).**

```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-check-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-check-role --policy-name cts-check-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```

Check it worked:

```
aws iam get-role-policy --role-name cts-check-role --policy-name cts-check-inline
```

It should list `dynamodb:PutItem` on `cts-receipts` (no `dynamodb:GetItem`: cts-check only writes a fresh receipt and never reads one; R7-m2), and the three `bedrock:InvokeModel` statements of the global cross-Region inference policy (the Sydney inference profile, the Sydney foundation model, and the region-less global foundation model), each bound to the Nova 2 Lite global profile.

Receipt-writer boundary (R3-m1): among the workload roles this build prepares, only `cts-check-role` (on `cts-receipts`) and, during D5 only, the disposable `cts-check-d5-role` from step 12 (on `cts-receipts-d5` only) hold `dynamodb:PutItem`, and cts-check's code is the only application path that calls it. Account administrators (such as an owner IAM user with `AdministratorAccess`) can also write the table or change IAM; they are trusted and outside the application threat model, so this file does not claim account-wide exclusivity.

---

**12. Create the disposable D5 receipt-writer role (R3-B3).** It runs only the separate `cts-check-d5` function, which mints receipts (issuer `d5`) from the two-team test fixture into the separate table `cts-receipts-d5` (R4-B1). Production cts-check never has fixture mode. DEPLOY-PLAN D6a deletes this role and its function right after D5, and `AMPLIFY-WIRING-TODO.md` refuses to start while either still exists.

```
aws iam create-role --role-name cts-check-d5-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-check-d5-lambda-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-check-d5-role --query Role.Arn
```

---

**13. Attach the D5 receipt-writer permissions (its own log group, write and read a receipt in `cts-receipts-d5` only; no Bedrock).**

```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-check-d5-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-check-d5-role --policy-name cts-check-d5-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```

Check it worked:

```
aws iam get-role-policy --role-name cts-check-d5-role --policy-name cts-check-d5-inline
```

It should list `dynamodb:PutItem` on `cts-receipts-d5` (not `cts-receipts`; no `dynamodb:GetItem`, R7-m2) and logs on `/aws/lambda/cts-check-d5` only.

---

**13a. Create the disposable D5 verify-copy role (R4-B1, R7-m2).** It runs only `cts-verify-d5`, the D5 copy of the read-only gateway verify tool. Like production `cts-verify-role` it is read-only: logs plus `dynamodb:GetItem`, no write and no receiver invoke. DEPLOY-PLAN D6a deletes it.

```
aws iam create-role --role-name cts-verify-d5-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-verify-d5-lambda-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-verify-d5-role --query Role.Arn
```

---

**13b. Attach the D5 verify-copy permissions (its own log group, read a receipt in `cts-receipts-d5` only; no write, no receiver invoke).**

```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-verify-d5-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-verify-d5-role --policy-name cts-verify-d5-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```

Check it worked:

```
aws iam get-role-policy --role-name cts-verify-d5-role --policy-name cts-verify-d5-inline
```

It should list `dynamodb:GetItem` on `cts-receipts-d5` only, and logs on `/aws/lambda/cts-verify-d5`. There is no `dynamodb:UpdateItem`, no `dynamodb:PutItem` and no `lambda:InvokeFunction`.

---

**13c. Create the disposable D5 publish-copy role (R4-B1, R7-m2).** It runs only `cts-publish-d5`, the D5 copy of the publish tool. Like production `cts-publish-role` it reads and conditional-marks a receipt and invokes the receiver; it never writes a receipt. DEPLOY-PLAN D6a deletes it.

```
aws iam create-role --role-name cts-publish-d5-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-publish-d5-lambda-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-publish-d5-role --query Role.Arn
```

---

**13d. Attach the D5 publish-copy permissions (its own log group, read and conditional-mark a receipt in `cts-receipts-d5` only, invoke the receiver function URL; no PutItem).**

```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-publish-d5-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-publish-d5-role --policy-name cts-publish-d5-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```

Check it worked:

```
aws iam get-role-policy --role-name cts-publish-d5-role --policy-name cts-publish-d5-inline
```

It should list `dynamodb:GetItem` and `dynamodb:UpdateItem` on `cts-receipts-d5` only, logs on `/aws/lambda/cts-publish-d5`, and the receiver invoke statements. There is no `dynamodb:PutItem`.

---

**13e. Let the gateway role invoke the D5 tool copies, as a separate inline policy that D6a deletes (R4-B1).** The production `cts-gateway-invoke` policy from step 3 is not changed.

```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-d5-invoke.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-gateway-role --policy-name cts-gateway-d5-invoke --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```

Check it worked:

```
aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-d5-invoke
```

It should list `lambda:InvokeFunction` on `cts-verify-d5` and `cts-publish-d5` only.

---

**14. Create the short-lived D5 tester role (N9).** D5 is the only thing that assumes the gateway invoker. This dedicated role keeps the invoker's trust off account-root. DEPLOY-PLAN D6a deletes it after D5.

```
aws iam create-role --role-name cts-d5-tester --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-d5-tester-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-d5-tester --query Role.AssumeRolePolicyDocument
```

The trust should allow `arn:aws:iam::633898796092:root` to assume the role.

---

**15. Attach the D5 tester's only permission (assume the gateway invoker).**

```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-d5-tester-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-d5-tester --policy-name cts-d5-tester-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```

Check it worked:

```
aws iam get-role-policy --role-name cts-d5-tester --policy-name cts-d5-tester-inline
```

It should list `sts:AssumeRole` on `cts-agent-invoker` only.

---

**16. Create the agent invoker role with its trust policy.** Both Cedar permits name this role as the gateway caller; only `cts-d5-tester` may assume it (N9). Its one permission (`InvokeGateway` on the real gateway) is attached in step 18, because the gateway id does not exist yet; until then the role can do nothing.

```
aws iam create-role --role-name cts-agent-invoker --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-trust.json
```

Check it worked:

```
aws iam get-role --role-name cts-agent-invoker --query Role.AssumeRolePolicyDocument
```

The trust should allow `arn:aws:iam::633898796092:role/cts-d5-tester` to assume the role, and nothing else.

> IAM propagation note: a freshly created role is not instantly visible to
> every IAM API, so this `create-role` can fail once with
> `MalformedPolicyDocument` ("Invalid principal in policy") because the
> `cts-d5-tester` role from step 14 has not propagated yet. If that happens,
> wait about 30-60 seconds and re-run step 16 alone; it then succeeds. This is
> the one place in the runbook that references a role created a step earlier.

---

**17. Note for Greenlight (build-time only).** When you run Greenlight in Sydney
to author and check `gateway/policy.cedar`, it prints the IAM policy it needs.
Attach that printed policy to your own CLI principal yourself; it is not
reproduced here because Greenlight generates it. Greenlight is Preview under the
AWS Service Terms.

---

## Post-deploy: steps 18 and 19, interleaved with DEPLOY-PLAN D4

The order matters (N1). The gateway must be deployed (DEPLOY-PLAN D4.4) before
step 18. The gateway role's Policy permissions (step 18) must be attached before
the policy engine is created (D4.6), or creating it fails. The policy engine
must be deployed before step 19 can read its id.

The CLI deploys the gateway as `ctsgateway-cts-gateway` and the engine as
`ctsgateway_cts_policy_engine` (read from the local `agentcore build` synth of
this project with AgentCore CLI 1.6.0). AWS's policy-engine page says the
deployed engine name is `<project>_<target>_<name>`, which would be
`ctsgateway_default_cts_policy_engine`; the queries accept either name, and
each command refuses unless exactly one id matches the documented id pattern.

**18. Read the gateway id, regenerate the bootstrap gateway-role Policy, the invoker policy and both Cedar files from their templates, validate them, and attach the invoker policy and the temporary gateway-role Policy (scoped to this gateway and `policy-engine/*`).** Run after DEPLOY-PLAN D4.4 has deployed the gateway and before D4.6 creates the policy engine.

```
D=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway; GW=$(aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='ctsgateway-cts-gateway' || name=='ctsgateway-default-cts-gateway'].gatewayId" --output text); rm -f "$D/iam/cts-gateway-policy.filled.json" "$D/iam/cts-agent-invoker-perms.filled.json" "$D/gateway/policy.filled.cedar" "$D/gateway/policy-single-use.filled.cedar"; if printf '%s' "$GW" | grep -Eq '^[0-9a-z-]+-[0-9a-z]{10}$'; then if perl -pe "s/GATEWAY_ARN/arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:gateway\/$GW/g; s/GATEWAY_ID/$GW/g" "$D/iam/cts-gateway-policy-bootstrap.json" > "$D/iam/cts-gateway-policy.filled.json" && perl -pe "s/GATEWAY_ID/$GW/g" "$D/iam/cts-agent-invoker-perms.json" > "$D/iam/cts-agent-invoker-perms.filled.json" && perl -pe "s/GATEWAY_ARN/arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:gateway\/$GW/g" "$D/gateway/policy.cedar" > "$D/gateway/policy.filled.cedar" && perl -pe "s/GATEWAY_ARN/arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:gateway\/$GW/g" "$D/gateway/policy-single-use.cedar" > "$D/gateway/policy-single-use.filled.cedar" && node -e 'for (const f of process.argv.slice(1)) JSON.parse(require("fs").readFileSync(f,"utf8"))' "$D/iam/cts-gateway-policy.filled.json" "$D/iam/cts-agent-invoker-perms.filled.json" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$D/iam/cts-gateway-policy.filled.json" "$D/iam/cts-agent-invoker-perms.filled.json" "$D/gateway/policy.filled.cedar" "$D/gateway/policy-single-use.filled.cedar")" && grep -q "gateway/$GW" "$D/gateway/policy.filled.cedar"; then aws iam put-role-policy --role-name cts-agent-invoker --policy-name cts-agent-invoker-inline --policy-document "file://$D/iam/cts-agent-invoker-perms.filled.json" && aws iam put-role-policy --role-name cts-gateway-role --policy-name cts-gateway-policy --policy-document "file://$D/iam/cts-gateway-policy.filled.json" && echo "OK: gateway $GW filled and both policies attached"; else rm -f "$D/iam/cts-gateway-policy.filled.json" "$D/iam/cts-agent-invoker-perms.filled.json" "$D/gateway/policy.filled.cedar" "$D/gateway/policy-single-use.filled.cedar"; echo "STOP: fill or validation failed; filled files removed, nothing attached"; fi; else echo "STOP: expected exactly one gateway id, got [$GW]; filled files removed, nothing attached"; fi
```

Check it worked:

```
aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-policy --query "PolicyDocument.Statement[].Resource"
```

It should list the `policy-engine/*` resources and the one real `gateway/...` id, with no `GATEWAY_ID` text. Then:

```
aws iam get-role-policy --role-name cts-agent-invoker --policy-name cts-agent-invoker-inline --query "PolicyDocument.Statement[].Resource"
```

It should list exactly the one real gateway ARN. Now return to DEPLOY-PLAN D4.5.

---

**19. Read the gateway id and the policy engine id, confirm the gateway is attached to that engine, regenerate the tightened gateway-role Policy (exact engine ARN, no wildcard), validate it, and attach it.** Run after DEPLOY-PLAN D4.6 has deployed the policy engine in LOG_ONLY. The id field is `policyEngineId` under `policyEngines` (N1).

```
D=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway; GW=$(aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='ctsgateway-cts-gateway' || name=='ctsgateway-default-cts-gateway'].gatewayId" --output text); PE=$(aws bedrock-agentcore-control list-policy-engines --region ap-southeast-2 --query "policyEngines[?name=='ctsgateway_cts_policy_engine' || name=='ctsgateway_default_cts_policy_engine'].policyEngineId" --output text); rm -f "$D/iam/cts-gateway-policy.filled.json"; if printf '%s' "$GW" | grep -Eq '^[0-9a-z-]+-[0-9a-z]{10}$' && printf '%s' "$PE" | grep -Eq '^[A-Za-z][A-Za-z0-9_]*-[0-9a-z]{10}$'; then AT=$(aws bedrock-agentcore-control get-gateway --gateway-identifier "$GW" --region ap-southeast-2 --query policyEngineConfiguration.arn --output text); if [ "$AT" = "arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:policy-engine/$PE" ] && perl -pe "s/POLICY_ENGINE_ID/$PE/g; s/GATEWAY_ID/$GW/g" "$D/iam/cts-gateway-policy-perms.json" > "$D/iam/cts-gateway-policy.filled.json" && node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$D/iam/cts-gateway-policy.filled.json" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID|policy-engine/\*' "$D/iam/cts-gateway-policy.filled.json")"; then aws iam put-role-policy --role-name cts-gateway-role --policy-name cts-gateway-policy --policy-document "file://$D/iam/cts-gateway-policy.filled.json" && echo "OK: gateway $GW, engine $PE, tightened policy attached"; else rm -f "$D/iam/cts-gateway-policy.filled.json"; echo "STOP: the gateway is not attached to engine [$PE] (it reports [$AT]) or the fill failed; filled file removed, nothing attached"; fi; else echo "STOP: expected exactly one gateway id and one engine id, got [$GW] and [$PE]; nothing attached"; fi
```

Check it worked:

```
aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-policy --query "PolicyDocument.Statement[].Resource"
```

It should list the exact `policy-engine/<engine id>` ARN (the real id), the real gateway id, and no `policy-engine/*` wildcard. Now return to DEPLOY-PLAN D4.7.

---

**Amplify compute-role wiring.** No Amplify app exists in this account yet
(`PROBE.md` section 3), so there is nothing to wire. The step lives in
`AMPLIFY-WIRING-TODO.md`, which begins with a gate that refuses to continue
while any D5 artefact still exists or the production tool path reads back wrong.
