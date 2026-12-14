// OPTIONAL stricter single-use variant of the publish gate. Use INSTEAD OF
// cts_publish_after_clear in policy.cedar, never alongside it. GATEWAY_ARN is
// filled at deploy time (OWNER-IAM step 18). Rationale and the [UNVERIFIED]
// correlation caveat: POLICY-NOTES.md.

@id("cts_get_verification_permit")
permit (
    principal == AgentCore::IamEntity::"arn:aws:sts::633898796092:assumed-role/cts-agent-invoker",
    action == AgentCore::Action::"ctsVerify___get_verification",
    resource == AgentCore::Gateway::"GATEWAY_ARN"
);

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
