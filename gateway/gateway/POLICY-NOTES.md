# POLICY-NOTES.md

Explanatory notes moved out of the `.cedar` files so the deployed Cedar
statement stays under the AgentCore 2048-char policy-statement limit
(`agentcore add policy` sends the whole file as the statement). The permit
blocks in the `.cedar` files are unchanged; only the comments moved here.

## File layout (one statement per policy)

An AgentCore policy holds exactly one Cedar statement, so the publish gate is
two policies in the same engine (the engine evaluates every policy together,
deny-by-default):

- `policy-verify.cedar` - the `cts_get_verification_permit` permit.
- `policy.cedar` - the `cts_publish_after_clear` temporal permit. Deploy it
  together with `policy-verify.cedar`.
- `policy-single-use.cedar` - the OPTIONAL stricter `cts_publish_after_clear_single_use`
  permit; use it WITH `policy-verify.cedar` and INSTEAD OF `policy.cedar`.

Each permit is byte-identical to the original bundled form; the split was
proven by comment/blank-stripping the old bundled files and the concatenated
new files and diffing (empty). Correlation across the two policies is proven at
deploy time by the D5 refusal checks.

## policy.cedar

ClearToSay publish gate - the temporal (Dogwood, Cedar-compatible) policy for
the AgentCore Gateway policy engine. Deny-by-default: publish_post is allowed
only when, earlier in THIS session, get_verification returned CLEAR for the
SAME receipt id, within the last hour.

Syntax follows the documented Dogwood example (policy-temporal.html) and the
"Require a successful prerequisite, recently" example (example-policies-temporal.html):
a `formerly within <window> <Action>::response{ eventResource: resource,
input.<field>: context.input.<field>, output.<field>: <literal> }` predicate.

Fill in before create policy (both from `agentcore status --json` after D4):
  GATEWAY_ARN  arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:gateway/<gateway-id>

Target names drive the action prefix (<targetName>___<toolName>): the verify
Lambda is target "ctsVerify" (tool get_verification), the publish Lambda is
target "ctsPublish" (tool publish_post).

output.verdict requires the ctsVerify tool to declare an outputSchema
(tool-schema-verify.json). AWS docs confirm a Lambda target MAY declare an
outputSchema and that output.* in a temporal condition requires one
(gateway-add-target-lambda.html, example-policies-temporal.html), so the
CLEAR predicate below is kept, not dropped. Validate at create time: if the
policy reaches CREATE_FAILED, read the reason before weakening anything.
1) Permit get_verification so a CLEAR call is recorded as a `response` event.
   Without this permit the call is denied and recorded as `error`, which a
   `response` condition never matches (policy-temporal.html).
2) Permit publish_post only after a CLEAR get_verification for the same
   receipt id, within the last hour, in this session. Single use is enforced
   by the publish Lambda's atomic conditional write (one receipt, one mark);
   policy-single-use.cedar adds a policy-level single-use layer on top.

## policy-single-use.cedar

OPTIONAL stricter variant: policy-level single use. Use this INSTEAD OF the
cts_publish_after_clear permit in policy.cedar (do not keep both - a looser
permit would win). It follows the documented "make each approval good for one
use" pattern (example-policies-temporal.html): the `since within` operator
holds when the anchor (a CLEAR get_verification) occurred within the window
and the left condition (no completed publish_post) has held continuously
since. The first publish per CLEAR consumes it.

[UNVERIFIED] The documented one-time-use example correlates only
`eventResource: resource` on the negated left predicate. Scoping that
predicate to a specific receipt with `input.receiptId: context.input.receiptId`
(so a publish of receipt A does not block receipt B) is not shown verbatim in
the docs. If the engine rejects the input correlation on the negated side,
fall back to policy.cedar (formerly within) and rely on the Lambda's atomic
DynamoDB conditional write for single use, which is already airtight.
