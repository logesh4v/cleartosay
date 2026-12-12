// OPTIONAL stricter variant: policy-level single use. Use this INSTEAD OF the
// cts_publish_after_clear permit in policy.cedar (do not keep both - a looser
// permit would win). It follows the documented "make each approval good for one
// use" pattern (example-policies-temporal.html): the `since within` operator
// holds when the anchor (a CLEAR get_verification) occurred within the window
// and the left condition (no completed publish_post) has held continuously
// since. The first publish per CLEAR consumes it.
//
// [UNVERIFIED] The documented one-time-use example correlates only
// `eventResource: resource` on the negated left predicate. Scoping that
// predicate to a specific receipt with `input.receiptId: context.input.receiptId`
// (so a publish of receipt A does not block receipt B) is not shown verbatim in
// the docs. If the engine rejects the input correlation on the negated side,
// fall back to policy.cedar (formerly within) and rely on the Lambda's atomic
// DynamoDB conditional write for single use, which is already airtight.

@id("cts_get_verification_permit")
permit (
    principal == AgentCore::IamEntity::"arn:aws:sts::<ACCOUNT_ID>:assumed-role/cts-agent-invoker",
    action == AgentCore::Action::"ctsVerify___get_verification",
    resource == AgentCore::Gateway::"<GATEWAY_ARN>"
);

@id("cts_publish_after_clear_single_use")
permit (
    principal == AgentCore::IamEntity::"arn:aws:sts::<ACCOUNT_ID>:assumed-role/cts-agent-invoker",
    action == AgentCore::Action::"ctsPublish___publish_post",
    resource == AgentCore::Gateway::"<GATEWAY_ARN>"
)
when temporal {
    !AgentCore::Action::"ctsPublish___publish_post"::response{
        eventResource:   resource,
        input.receiptId: context.input.receiptId
    }
    since within 1h AgentCore::Action::"ctsVerify___get_verification"::response{
        eventResource:   resource,
        input.receiptId: context.input.receiptId,
        output.verdict:  "CLEAR"
    }
};
