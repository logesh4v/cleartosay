// ClearToSay publish gate - temporal Cedar policy for the AgentCore Gateway
// policy engine. Deny-by-default. GATEWAY_ARN is filled at deploy time
// (OWNER-IAM step 18). Rationale, syntax notes and sources: POLICY-NOTES.md.

@id("cts_get_verification_permit")
permit (
    principal == AgentCore::IamEntity::"arn:aws:sts::633898796092:assumed-role/cts-agent-invoker",
    action == AgentCore::Action::"ctsVerify___get_verification",
    resource == AgentCore::Gateway::"GATEWAY_ARN"
);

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
