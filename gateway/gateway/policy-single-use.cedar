// OPTIONAL stricter single-use publish permit. Use WITH policy-verify.cedar and
// INSTEAD OF policy.cedar, never alongside policy.cedar. One statement per
// policy. GATEWAY_ARN is filled at deploy. [UNVERIFIED] correlation caveat and
// rationale: POLICY-NOTES.md.

@id("cts_publish_after_clear_single_use")
permit (
    principal == AgentCore::IamEntity::"arn:aws:sts::633898796092:assumed-role/cts-agent-invoker",
    action == AgentCore::Action::"ctsPublish___publish_post",
    resource == AgentCore::Gateway::"GATEWAY_ARN"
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
