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
// Fill in before CreateGateway / create policy:
//   <ACCOUNT_ID>  the 12-digit account id
//   <GATEWAY_ARN> arn:aws:bedrock-agentcore:ap-southeast-2:<ACCOUNT_ID>:gateway/<gateway-id>
//
// Target names drive the action prefix (<targetName>___<toolName>): the verify
// Lambda is target "ctsVerify" (tool get_verification), the publish Lambda is
// target "ctsPublish" (tool publish_post).
//
// NOTE output.verdict requires the ctsVerify tool to declare an outputSchema
// (tool-schema-verify.json). See GATEWAY-PREP.md for the one [UNVERIFIED] item:
// whether a Lambda target's inlinePayload accepts an outputSchema key. If it is
// rejected, drop the `output.verdict` line and move the CLEAR check inside the
// verify Lambda (weaker; publish single-use still holds via the DynamoDB write).

// 1) Permit get_verification so a CLEAR call is recorded as a `response` event.
//    Without this permit the call is denied and recorded as `error`, which a
//    `response` condition never matches (policy-temporal.html).
@id("cts_get_verification_permit")
permit (
    principal == AgentCore::IamEntity::"arn:aws:sts::<ACCOUNT_ID>:assumed-role/cts-agent-invoker",
    action == AgentCore::Action::"ctsVerify___get_verification",
    resource == AgentCore::Gateway::"<GATEWAY_ARN>"
);

// 2) Permit publish_post only after a CLEAR get_verification for the same
//    receipt id, within the last hour, in this session. Single use is enforced
//    by the publish Lambda's atomic conditional write (one receipt, one mark);
//    policy-single-use.cedar adds a policy-level single-use layer on top.
@id("cts_publish_after_clear")
permit (
    principal == AgentCore::IamEntity::"arn:aws:sts::<ACCOUNT_ID>:assumed-role/cts-agent-invoker",
    action == AgentCore::Action::"ctsPublish___publish_post",
    resource == AgentCore::Gateway::"<GATEWAY_ARN>"
)
when temporal {
    formerly within 1h AgentCore::Action::"ctsVerify___get_verification"::response{
        eventResource:    resource,
        input.receiptId:  context.input.receiptId,
        output.verdict:   "CLEAR"
    }
};
