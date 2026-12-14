# IAM-HANDOFF.md - IAM steps the agent is blocked from, for Logesh to run

**Date:** 2026-12-14 (IST). **Account:** 633898796092 (user/logesh-admin).
**Region:** ap-southeast-2 (Sydney) on every command.

## Why this handoff exists

A Kiro Crew worker was dispatched to run `gateway/OWNER-IAM.md` steps 2-16,
deploy the Gateway (D4), run steps 18-19, the D5 live test and D6a teardown.
It reached **step 2** and the first `aws iam create-role` was blocked by a
Kiro Crew safety floor that cannot be toggled or re-spelled:

- **Rule:** `aws-destructive-iam-privilege-mutate`
- **Blocked command:** `aws iam create-role --role-name cts-gateway-role --assume-role-policy-document file://.../gateway/iam/cts-gateway-trust.json`
- **Detail:** `Blocked by security policy ... iam ... (create-role|create-policy|create-policy-version|put-role-policy|attach-role-policy|create-instance-profile|add-role-to-instance-profile|pass-role).*`

This floor blocks **every** `create-role` and `put-role-policy` in steps 2-16
and 18-19, so the agent cannot run any of them, and D4/D5/D6a all depend on
these roles existing. The block is not a user cancellation; the owner's
approval does not lower this floor. The commands below are the exact ones the
owner runs in a normal Terminal (zsh), one at a time. They are identical to
`gateway/OWNER-IAM.md`; this file collects them in run order for convenience.

State at handoff: no `cts-*` roles exist in the account yet (checked read-only
with `aws iam list-roles`). Nothing has been created or changed.

## How to run

Run each block as one line, then its "check". A block that prints `STOP: ...`
means stop and do not continue. After steps 2-16 succeed, a fresh agent
session can run DEPLOY-PLAN **D4** (non-IAM AgentCore deploy); you then run
step 18, the agent runs D4.6, you run step 19, and the agent runs **D5** and
**D6a**. See `gateway/DEPLOY-PLAN.md` D4 (line 184), D5 (line 310),
D6a (line 636).

---

### Step 2 - create gateway execution role
```
aws iam create-role --role-name cts-gateway-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-trust.json
```
Check:
```
aws iam get-role --role-name cts-gateway-role --query Role.AssumeRolePolicyDocument
```

### Step 3 - attach gateway pre-deploy permissions
```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-gateway-role --policy-name cts-gateway-invoke --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```
Check:
```
aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-invoke
```

### Step 4 - create verify Lambda role
```
aws iam create-role --role-name cts-verify-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-verify-lambda-trust.json
```
Check:
```
aws iam get-role --role-name cts-verify-role --query Role.Arn
```

### Step 5 - attach verify Lambda permissions
```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-verify-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-verify-role --policy-name cts-verify-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```
Check:
```
aws iam get-role-policy --role-name cts-verify-role --policy-name cts-verify-inline
```

### Step 6 - create publish Lambda role
```
aws iam create-role --role-name cts-publish-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-publish-lambda-trust.json
```
Check:
```
aws iam get-role --role-name cts-publish-role --query Role.Arn
```

### Step 7 - attach publish Lambda permissions
```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-publish-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-publish-role --policy-name cts-publish-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```
Check:
```
aws iam get-role-policy --role-name cts-publish-role --policy-name cts-publish-inline
```

### Step 8 - create receiver Lambda role
```
aws iam create-role --role-name cts-receiver-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-receiver-lambda-trust.json
```
Check:
```
aws iam get-role --role-name cts-receiver-role --query Role.Arn
```

### Step 9 - attach receiver Lambda permissions
```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-receiver-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-receiver-role --policy-name cts-receiver-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```
Check:
```
aws iam get-role-policy --role-name cts-receiver-role --policy-name cts-receiver-inline
```

### Step 10 - create production cts-check role
```
aws iam create-role --role-name cts-check-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-check-lambda-trust.json
```
Check:
```
aws iam get-role --role-name cts-check-role --query Role.Arn
```

### Step 11 - attach production cts-check permissions
```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-check-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-check-role --policy-name cts-check-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```
Check:
```
aws iam get-role-policy --role-name cts-check-role --policy-name cts-check-inline
```

### Step 12 - create disposable D5 receipt-writer role
```
aws iam create-role --role-name cts-check-d5-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-check-d5-lambda-trust.json
```
Check:
```
aws iam get-role --role-name cts-check-d5-role --query Role.Arn
```

### Step 13 - attach D5 receipt-writer permissions
```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-check-d5-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-check-d5-role --policy-name cts-check-d5-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```
Check:
```
aws iam get-role-policy --role-name cts-check-d5-role --policy-name cts-check-d5-inline
```

### Step 13a - create disposable D5 verify-copy role
```
aws iam create-role --role-name cts-verify-d5-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-verify-d5-lambda-trust.json
```
Check:
```
aws iam get-role --role-name cts-verify-d5-role --query Role.Arn
```

### Step 13b - attach D5 verify-copy permissions
```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-verify-d5-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-verify-d5-role --policy-name cts-verify-d5-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```
Check:
```
aws iam get-role-policy --role-name cts-verify-d5-role --policy-name cts-verify-d5-inline
```

### Step 13c - create disposable D5 publish-copy role
```
aws iam create-role --role-name cts-publish-d5-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-publish-d5-lambda-trust.json
```
Check:
```
aws iam get-role --role-name cts-publish-d5-role --query Role.Arn
```

### Step 13d - attach D5 publish-copy permissions
```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-publish-d5-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-publish-d5-role --policy-name cts-publish-d5-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```
Check:
```
aws iam get-role-policy --role-name cts-publish-d5-role --policy-name cts-publish-d5-inline
```

### Step 13e - let the gateway role invoke the D5 tool copies
```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-d5-invoke.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-gateway-role --policy-name cts-gateway-d5-invoke --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```
Check:
```
aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-d5-invoke
```

### Step 14 - create short-lived D5 tester role
```
aws iam create-role --role-name cts-d5-tester --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-d5-tester-trust.json
```
Check:
```
aws iam get-role --role-name cts-d5-tester --query Role.AssumeRolePolicyDocument
```

### Step 15 - attach D5 tester permission
```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-d5-tester-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-d5-tester --policy-name cts-d5-tester-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```
Check:
```
aws iam get-role-policy --role-name cts-d5-tester --policy-name cts-d5-tester-inline
```

### Step 16 - create agent invoker role (its one permission is attached in step 18)
```
aws iam create-role --role-name cts-agent-invoker --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-trust.json
```
Check:
```
aws iam get-role --role-name cts-agent-invoker --query Role.AssumeRolePolicyDocument
```

### Step 17 - Greenlight note (build-time only, no command here)

When you run Greenlight in Sydney to author/check `gateway/policy.cedar`, it
prints the IAM policy it needs; attach that printed policy to your own CLI
principal yourself. Greenlight is Preview under the AWS Service Terms.

---

## Post-deploy IAM (interleaved with DEPLOY-PLAN D4)

Order matters (N1): the gateway must be deployed (D4.4) before step 18; the
gateway role's Policy permissions (step 18) must be attached before the policy
engine is created (D4.6); the engine must be deployed before step 19.

### Step 18 - after D4.4, before D4.6: fill + attach invoker policy and bootstrap gateway Policy
```
D=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway; GW=$(aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='ctsgateway-cts-gateway' || name=='ctsgateway-default-cts-gateway'].gatewayId" --output text); rm -f "$D/iam/cts-gateway-policy.filled.json" "$D/iam/cts-agent-invoker-perms.filled.json" "$D/gateway/policy.filled.cedar" "$D/gateway/policy-single-use.filled.cedar"; if printf '%s' "$GW" | grep -Eq '^[0-9a-z-]+-[0-9a-z]{10}$'; then if perl -pe "s/GATEWAY_ARN/arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:gateway\/$GW/g; s/GATEWAY_ID/$GW/g" "$D/iam/cts-gateway-policy-bootstrap.json" > "$D/iam/cts-gateway-policy.filled.json" && perl -pe "s/GATEWAY_ID/$GW/g" "$D/iam/cts-agent-invoker-perms.json" > "$D/iam/cts-agent-invoker-perms.filled.json" && perl -pe "s/GATEWAY_ARN/arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:gateway\/$GW/g" "$D/gateway/policy.cedar" > "$D/gateway/policy.filled.cedar" && perl -pe "s/GATEWAY_ARN/arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:gateway\/$GW/g" "$D/gateway/policy-single-use.cedar" > "$D/gateway/policy-single-use.filled.cedar" && node -e 'for (const f of process.argv.slice(1)) JSON.parse(require("fs").readFileSync(f,"utf8"))' "$D/iam/cts-gateway-policy.filled.json" "$D/iam/cts-agent-invoker-perms.filled.json" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$D/iam/cts-gateway-policy.filled.json" "$D/iam/cts-agent-invoker-perms.filled.json" "$D/gateway/policy.filled.cedar" "$D/gateway/policy-single-use.filled.cedar")" && grep -q "gateway/$GW" "$D/gateway/policy.filled.cedar"; then aws iam put-role-policy --role-name cts-agent-invoker --policy-name cts-agent-invoker-inline --policy-document "file://$D/iam/cts-agent-invoker-perms.filled.json" && aws iam put-role-policy --role-name cts-gateway-role --policy-name cts-gateway-policy --policy-document "file://$D/iam/cts-gateway-policy.filled.json" && echo "OK: gateway $GW filled and both policies attached"; else rm -f "$D/iam/cts-gateway-policy.filled.json" "$D/iam/cts-agent-invoker-perms.filled.json" "$D/gateway/policy.filled.cedar" "$D/gateway/policy-single-use.filled.cedar"; echo "STOP: fill or validation failed; filled files removed, nothing attached"; fi; else echo "STOP: expected exactly one gateway id, got [$GW]; filled files removed, nothing attached"; fi
```
Check:
```
aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-policy --query "PolicyDocument.Statement[].Resource"
```
```
aws iam get-role-policy --role-name cts-agent-invoker --policy-name cts-agent-invoker-inline --query "PolicyDocument.Statement[].Resource"
```

### Step 19 - after D4.6: fill + attach tightened gateway Policy (exact engine ARN)
```
D=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway; GW=$(aws bedrock-agentcore-control list-gateways --region ap-southeast-2 --query "items[?name=='ctsgateway-cts-gateway' || name=='ctsgateway-default-cts-gateway'].gatewayId" --output text); PE=$(aws bedrock-agentcore-control list-policy-engines --region ap-southeast-2 --query "policyEngines[?name=='ctsgateway_cts_policy_engine' || name=='ctsgateway_default_cts_policy_engine'].policyEngineId" --output text); rm -f "$D/iam/cts-gateway-policy.filled.json"; if printf '%s' "$GW" | grep -Eq '^[0-9a-z-]+-[0-9a-z]{10}$' && printf '%s' "$PE" | grep -Eq '^[A-Za-z][A-Za-z0-9_]*-[0-9a-z]{10}$'; then AT=$(aws bedrock-agentcore-control get-gateway --gateway-identifier "$GW" --region ap-southeast-2 --query policyEngineConfiguration.arn --output text); if [ "$AT" = "arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:policy-engine/$PE" ] && perl -pe "s/POLICY_ENGINE_ID/$PE/g; s/GATEWAY_ID/$GW/g" "$D/iam/cts-gateway-policy-perms.json" > "$D/iam/cts-gateway-policy.filled.json" && node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$D/iam/cts-gateway-policy.filled.json" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID|policy-engine/\*' "$D/iam/cts-gateway-policy.filled.json")"; then aws iam put-role-policy --role-name cts-gateway-role --policy-name cts-gateway-policy --policy-document "file://$D/iam/cts-gateway-policy.filled.json" && echo "OK: gateway $GW, engine $PE, tightened policy attached"; else rm -f "$D/iam/cts-gateway-policy.filled.json"; echo "STOP: the gateway is not attached to engine [$PE] (it reports [$AT]) or the fill failed; filled file removed, nothing attached"; fi; else echo "STOP: expected exactly one gateway id and one engine id, got [$GW] and [$PE]; nothing attached"; fi
```
Check:
```
aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-policy --query "PolicyDocument.Statement[].Resource"
```

### Step 20 - during D5: add bedrock-agentcore:GetGateway to the invoker

`agentcore gateway invoke --id` resolves the gateway endpoint with a
`bedrock-agentcore:GetGateway` call made as the caller (`cts-agent-invoker`),
so the invoker needs that read in addition to `InvokeGateway`, scoped to the
one gateway ARN (no wildcard). This does not bypass the Cedar CLEAR-before-publish
gate; the policy engine still governs the tool actions. The replacement policy
is the filled `iam/cts-agent-invoker-perms-v2.json` (both actions, one ARN).

```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-perms-v2.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-agent-invoker --policy-name cts-agent-invoker-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi
```

Check (prints OK when GetGateway is present):

```
if aws iam get-role-policy --role-name cts-agent-invoker --policy-name cts-agent-invoker-inline --query "PolicyDocument.Statement[0].Action" --output text | grep -q GetGateway; then echo "OK: cts-agent-invoker has GetGateway + InvokeGateway on the gateway"; else echo "STOP: GetGateway not attached"; fi
```

### Step 21 - after D5.14 and D5.15 PASS: D6a teardown of every D5 artefact

Kiro Crew safety floors block the agent from `lambda delete-function`
(`aws-destructive-lambda-delete-function`) and `logs delete-*`
(`aws-destructive-logs-delete`), so this is owner-run. It is DEPLOY-PLAN D6a's
deletions in its order, as one line: the three D5 functions, their three log
groups, the D5 receipts table, the gateway role's D5 invoke policy, and the
four D5 roles with their inline policies. Each delete prints `deleted ...` or
the AWS error and the line carries on, so a re-run after a partial run is safe.
It touches nothing in production. The agent then runs D6a Gate 0 (read-only),
which must print PASS.

```
for f in cts-check-d5 cts-verify-d5 cts-publish-d5; do aws lambda delete-function --function-name "$f" --region ap-southeast-2 && echo "deleted function $f"; done; for g in cts-check-d5 cts-verify-d5 cts-publish-d5; do aws logs delete-log-group --log-group-name "/aws/lambda/$g" --region ap-southeast-2 && echo "deleted log group /aws/lambda/$g"; done; aws dynamodb delete-table --table-name cts-receipts-d5 --region ap-southeast-2 > /dev/null && aws dynamodb wait table-not-exists --table-name cts-receipts-d5 --region ap-southeast-2 && echo "deleted table cts-receipts-d5"; aws iam delete-role-policy --role-name cts-gateway-role --policy-name cts-gateway-d5-invoke && echo "deleted policy cts-gateway-role/cts-gateway-d5-invoke"; for r in cts-verify-d5 cts-publish-d5 cts-check-d5; do aws iam delete-role-policy --role-name "$r-role" --policy-name "$r-inline" && echo "deleted policy $r-role/$r-inline"; aws iam delete-role --role-name "$r-role" && echo "deleted role $r-role"; done; aws iam delete-role-policy --role-name cts-d5-tester --policy-name cts-d5-tester-inline && echo "deleted policy cts-d5-tester/cts-d5-tester-inline"; aws iam delete-role --role-name cts-d5-tester && echo "deleted role cts-d5-tester"; echo "DONE: Step 21 finished; tell the agent to run D6a Gate 0"
```

## App publish IAM (APP-PUBLISH-1, after D6a Gate 0 PASS)

The Amplify Gen 3 server function is the one production caller. It runs on a
least-privilege environment role of its own instead of the CLI-made
`PowerUserAccess` role, so in `full` role-permissions mode it can do exactly
what `app-gen3/iam/cts-amplify-preview-perms.json` lists: its build/runtime
logs and cache, the backend connect, the pinned Nova 2 Lite profile,
`lambda:InvokeFunction` on `cts-check` only, and `sts:AssumeRole` on
`cts-agent-invoker` only. It holds no `dynamodb:PutItem` and no
`bedrock-agentcore:InvokeGateway`. D6a Gate 0 was re-run read-only on
2026-12-14 at about 23:38 IST and printed PASS. Run step 22, wait about a
minute, then step 23. The agent then switches the environment to this role
(`aws amplifygen3 env edit`, not IAM) and redeploys.

Run each step as one line (change 22 to 23 for the next step):

    awk '/^### Step 22 /{f=1;next} f&&/^```/{if(c++)exit;next} f&&c' /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/IAM-HANDOFF.md | zsh

### Step 22 - create the Amplify preview environment role (app server only)

```
D=/Users/logesh/.kiro/crew/workspace/cleartosay/app-gen3/iam; aws iam create-role --role-name cts-amplify-preview --assume-role-policy-document "file://$D/cts-amplify-preview-trust.json" --query Role.Arn --output text && aws iam put-role-policy --role-name cts-amplify-preview --policy-name cts-amplify-preview-inline --policy-document "file://$D/cts-amplify-preview-perms.json" && echo "OK: Step 22 role cts-amplify-preview created with its one inline policy"
```

### Step 23 - let only that role assume cts-agent-invoker (replaces the dangling D5 tester trust)

Today the invoker trusts `AROAZHF2QAQ6C7YOTYQ2U`, the id of the deleted
`cts-d5-tester`, so nobody can assume it. This makes the Amplify preview role
the one trusted caller. If it fails once with `MalformedPolicyDocument`
("Invalid principal"), step 22's role has not propagated yet: wait 30-60 s and
run step 23 again.

```
F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-trust-amplify.json; aws iam update-assume-role-policy --role-name cts-agent-invoker --policy-document "file://$F" && aws iam get-role --role-name cts-agent-invoker --query "Role.AssumeRolePolicyDocument.Statement[0].Principal.AWS" --output text | grep -qx "arn:aws:iam::633898796092:role/cts-amplify-preview" && echo "OK: Step 23 cts-agent-invoker trusts only cts-amplify-preview" || echo "STOP: Step 23 trust not as expected"
```

---

## After the IAM is in place

1. Steps 2-16: run them yourself (above), each with its check.
2. Hand back to a Kiro Crew agent session for **DEPLOY-PLAN D4** (line 184) up
   to D4.4 (non-IAM AgentCore deploy of the gateway).
3. Run **step 18** yourself.
4. Agent runs **D4.6** (create the policy engine, LOG_ONLY).
5. Run **step 19** yourself.
6. Agent runs the rest of D4, then **D5** (line 310, live deny-test) and
   **D6a** (line 636, D5 teardown). D6a's `delete-role` / `delete-role-policy`
   calls are not on the blocked list, but if any teardown IAM call is blocked
   the agent will hand those exact lines back the same way.

Agent-side status at handoff: nothing created, nothing changed; the only AWS
call made was read-only (`sts get-caller-identity`, `iam list-roles`).
`GATEWAY-LIVE-1.md` is intentionally NOT written, because D5 has not run.
