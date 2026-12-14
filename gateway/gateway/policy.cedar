// Policy 2 of the publish gate: permit publish_post only after a CLEAR
// get_verification for the same receipt id, within 1h, in this session
// (temporal). Deploy together with policy-verify.cedar in the same engine; the
// engine evaluates every policy, deny-by-default. GATEWAY_ARN is filled at
// deploy (OWNER-IAM step 18). See POLICY-NOTES.md.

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
