// Policy 1 of the publish gate: permit get_verification so a CLEAR call is
// recorded as a 'response' event (without it the call is denied and recorded as
// 'error', which no 'response' condition matches). One statement per AgentCore
// policy. GATEWAY_ARN is filled at deploy (OWNER-IAM step 18). See POLICY-NOTES.md.

@id("cts_get_verification_permit")
permit (
    principal == AgentCore::IamEntity::"arn:aws:sts::633898796092:assumed-role/cts-agent-invoker",
    action == AgentCore::Action::"ctsVerify___get_verification",
    resource == AgentCore::Gateway::"GATEWAY_ARN"
);
