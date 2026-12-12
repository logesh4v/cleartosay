// ClearToSay publish gate - the temporal (Dogwood, Cedar-compatible) policy for
// the AgentCore Gateway policy engine. Deny-by-default: publish_post is allowed
// only when, earlier in THIS session, get_verification returned CLEAR for the
// SAME receipt id, within the last hour.
//
// Syntax follows the documented Dogwood example (policy-temporal.html) and the
// "Require a successful prerequisite, recently" example (example-policies-temporal.html):
// a `formerly within <window> <Action>::response{ eventResource: resource,
// input.<field>: context.input.<field>, output.<field>: <literal> }` predicate.
//
// Fill in before create policy (both from `agentcore status --json` after D4):
//   GATEWAY_ARN  arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:gateway/<gateway-id>
//
// Target names drive the action prefix (<targetName>___<toolName>): the verify
// Lambda is target "ctsVerify" (tool get_verification), the publish Lambda is
// target "ctsPublish" (tool publish_post).
//
// output.verdict requires the ctsVerify tool to declare an outputSchema
// (tool-schema-verify.json). AWS docs confirm a Lambda target MAY declare an
// outputSchema and that output.* in a temporal condition requires one
// (gateway-add-target-lambda.html, example-policies-temporal.html), so the
// CLEAR predicate below is kept, not dropped. Validate at create time: if the
// policy reaches CREATE_FAILED, read the reason before weakening anything.

// 1) Permit get_verification so a CLEAR call is recorded as a `response` event.
//    Without this permit the call is denied and recorded as `error`, which a
//    `response` condition never matches (policy-temporal.html).
@id("cts_get_verification_permit")
permit (
    principal == AgentCore::IamEntity::"arn:aws:sts::633898796092:assumed-role/cts-agent-invoker",
    action == AgentCore::Action::"ctsVerify___get_verification",
    resource == AgentCore::Gateway::"GATEWAY_ARN"
);

// 2) Permit publish_post only after a CLEAR get_verification for the same
//    receipt id, within the last hour, in this session. Single use is enforced
//    by the publish Lambda's atomic conditional write (one receipt, one mark);
//    policy-single-use.cedar adds a policy-level single-use layer on top.
@id("cts_publish_after_clear")
permit (
    principal == AgentCore::IamEntity::"arn:aws:sts::633898796092:assumed-role/cts-agent-invoker",
    action == AgentCore::Action::"ctsPublish___publish_post",
    resource == AgentCore::Gateway::"GATEWAY_ARN"
)
when temporal {
    formerly within 1h AgentCore::Action::"ctsVerify___get_verification"::response{
        eventResource:    resource,
        input.receiptId:  context.input.receiptId,
        output.verdict:   "CLEAR"
    }
};
