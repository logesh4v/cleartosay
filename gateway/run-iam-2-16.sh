#!/usr/bin/env zsh
#
# run-iam-2-16.sh - run OWNER-IAM.md steps 2-16 in order, one command at a
# time, each followed by its "Check it worked" command.
#
# Generated verbatim from gateway/OWNER-IAM.md (commands are NOT retyped).
# Account 633898796092, Region ap-southeast-2 is carried inside each command.
# Run it yourself in Terminal (the agent is blocked from IAM writes):
#   zsh /Users/logesh/.kiro/crew/workspace/cleartosay/gateway/run-iam-2-16.sh
#
# It prints each command output, prints "STEP n OK" after a step and its
# check both succeed, and exits non-zero at the FIRST error or STOP: line.
# A guarded put-role-policy that prints "STOP: ..." attaches nothing; the
# script treats that as a failure and stops. Nothing is re-run on failure.
#
set -euo pipefail

print -r -- "=== OWNER-IAM steps 2-16 (account 633898796092, ap-southeast-2) ==="

print -r -- ">>> STEP 2: main command"
out="$( aws iam create-role --role-name cts-gateway-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-trust.json 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 2 main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 2 printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 2: check"
out="$( aws iam get-role --role-name cts-gateway-role --query Role.AssumeRolePolicyDocument 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 2 check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 2 OK"
print -r -- ""

print -r -- ">>> STEP 3: main command"
out="$( F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-gateway-role --policy-name cts-gateway-invoke --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 3 main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 3 printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 3: check"
out="$( aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-invoke 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 3 check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 3 OK"
print -r -- ""

print -r -- ">>> STEP 4: main command"
out="$( aws iam create-role --role-name cts-verify-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-verify-lambda-trust.json 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 4 main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 4 printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 4: check"
out="$( aws iam get-role --role-name cts-verify-role --query Role.Arn 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 4 check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 4 OK"
print -r -- ""

print -r -- ">>> STEP 5: main command"
out="$( F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-verify-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-verify-role --policy-name cts-verify-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 5 main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 5 printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 5: check"
out="$( aws iam get-role-policy --role-name cts-verify-role --policy-name cts-verify-inline 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 5 check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 5 OK"
print -r -- ""

print -r -- ">>> STEP 6: main command"
out="$( aws iam create-role --role-name cts-publish-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-publish-lambda-trust.json 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 6 main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 6 printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 6: check"
out="$( aws iam get-role --role-name cts-publish-role --query Role.Arn 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 6 check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 6 OK"
print -r -- ""

print -r -- ">>> STEP 7: main command"
out="$( F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-publish-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-publish-role --policy-name cts-publish-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 7 main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 7 printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 7: check"
out="$( aws iam get-role-policy --role-name cts-publish-role --policy-name cts-publish-inline 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 7 check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 7 OK"
print -r -- ""

print -r -- ">>> STEP 8: main command"
out="$( aws iam create-role --role-name cts-receiver-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-receiver-lambda-trust.json 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 8 main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 8 printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 8: check"
out="$( aws iam get-role --role-name cts-receiver-role --query Role.Arn 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 8 check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 8 OK"
print -r -- ""

print -r -- ">>> STEP 9: main command"
out="$( F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-receiver-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-receiver-role --policy-name cts-receiver-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 9 main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 9 printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 9: check"
out="$( aws iam get-role-policy --role-name cts-receiver-role --policy-name cts-receiver-inline 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 9 check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 9 OK"
print -r -- ""

print -r -- ">>> STEP 10: main command"
out="$( aws iam create-role --role-name cts-check-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-check-lambda-trust.json 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 10 main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 10 printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 10: check"
out="$( aws iam get-role --role-name cts-check-role --query Role.Arn 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 10 check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 10 OK"
print -r -- ""

print -r -- ">>> STEP 11: main command"
out="$( F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-check-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-check-role --policy-name cts-check-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 11 main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 11 printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 11: check"
out="$( aws iam get-role-policy --role-name cts-check-role --policy-name cts-check-inline 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 11 check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 11 OK"
print -r -- ""

print -r -- ">>> STEP 12: main command"
out="$( aws iam create-role --role-name cts-check-d5-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-check-d5-lambda-trust.json 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 12 main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 12 printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 12: check"
out="$( aws iam get-role --role-name cts-check-d5-role --query Role.Arn 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 12 check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 12 OK"
print -r -- ""

print -r -- ">>> STEP 13: main command"
out="$( F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-check-d5-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-check-d5-role --policy-name cts-check-d5-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 13 main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 13 printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 13: check"
out="$( aws iam get-role-policy --role-name cts-check-d5-role --policy-name cts-check-d5-inline 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 13 check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 13 OK"
print -r -- ""

print -r -- ">>> STEP 13a: main command"
out="$( aws iam create-role --role-name cts-verify-d5-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-verify-d5-lambda-trust.json 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 13a main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 13a printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 13a: check"
out="$( aws iam get-role --role-name cts-verify-d5-role --query Role.Arn 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 13a check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 13a OK"
print -r -- ""

print -r -- ">>> STEP 13b: main command"
out="$( F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-verify-d5-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-verify-d5-role --policy-name cts-verify-d5-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 13b main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 13b printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 13b: check"
out="$( aws iam get-role-policy --role-name cts-verify-d5-role --policy-name cts-verify-d5-inline 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 13b check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 13b OK"
print -r -- ""

print -r -- ">>> STEP 13c: main command"
out="$( aws iam create-role --role-name cts-publish-d5-role --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-publish-d5-lambda-trust.json 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 13c main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 13c printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 13c: check"
out="$( aws iam get-role --role-name cts-publish-d5-role --query Role.Arn 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 13c check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 13c OK"
print -r -- ""

print -r -- ">>> STEP 13d: main command"
out="$( F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-publish-d5-lambda-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-publish-d5-role --policy-name cts-publish-d5-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 13d main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 13d printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 13d: check"
out="$( aws iam get-role-policy --role-name cts-publish-d5-role --policy-name cts-publish-d5-inline 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 13d check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 13d OK"
print -r -- ""

print -r -- ">>> STEP 13e: main command"
out="$( F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-gateway-d5-invoke.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-gateway-role --policy-name cts-gateway-d5-invoke --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 13e main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 13e printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 13e: check"
out="$( aws iam get-role-policy --role-name cts-gateway-role --policy-name cts-gateway-d5-invoke 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 13e check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 13e OK"
print -r -- ""

print -r -- ">>> STEP 14: main command"
out="$( aws iam create-role --role-name cts-d5-tester --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-d5-tester-trust.json 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 14 main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 14 printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 14: check"
out="$( aws iam get-role --role-name cts-d5-tester --query Role.AssumeRolePolicyDocument 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 14 check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 14 OK"
print -r -- ""

print -r -- ">>> STEP 15: main command"
out="$( F=/Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-d5-tester-perms.json; if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$F" && test -z "$(grep -lE 'GATEWAY_ID|GATEWAY_ARN|POLICY_ENGINE_ID' "$F")"; then aws iam put-role-policy --role-name cts-d5-tester --policy-name cts-d5-tester-inline --policy-document "file://$F" && echo "OK: attached $F"; else echo "STOP: $F is not valid JSON or still has a placeholder; nothing attached"; fi 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 15 main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 15 printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 15: check"
out="$( aws iam get-role-policy --role-name cts-d5-tester --policy-name cts-d5-tester-inline 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 15 check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 15 OK"
print -r -- ""

print -r -- ">>> STEP 16: main command"
out="$( aws iam create-role --role-name cts-agent-invoker --assume-role-policy-document file:///Users/logesh/.kiro/crew/workspace/cleartosay/gateway/iam/cts-agent-invoker-trust.json 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 16 main command exited non-zero; aborting"; exit 1; }
print -r -- "$out"
case "$out" in *STOP:*) print -r -- "ERROR: STEP 16 printed STOP; nothing attached; aborting"; exit 1;; esac
print -r -- ">>> STEP 16: check"
out="$( aws iam get-role --role-name cts-agent-invoker --query Role.AssumeRolePolicyDocument 2>&1 )" || { print -r -- "$out"; print -r -- "ERROR: STEP 16 check exited non-zero; aborting"; exit 1; }
print -r -- "$out"
print -r -- "STEP 16 OK"
print -r -- ""

print -r -- "=== ALL STEPS 2-16 COMPLETED OK ==="
print -r -- "Next: an agent runs DEPLOY-PLAN D4 up to D4.4, then you run step 18,"
print -r -- "the agent runs D4.6, you run step 19, then the agent runs D5 and D6a."
