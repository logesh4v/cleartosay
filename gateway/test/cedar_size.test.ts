// The AgentCore policy engine rejects a policy statement of 2048 chars or more
// (`agentcore add policy` sends the whole .cedar file as the statement, so a
// long comment block can push it over - this is what broke the first D4.7
// deploy). This guard fails if any source .cedar, once filled with the live
// gateway ARN, reaches the limit, so a comment block can never grow back in.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const LIMIT = 2048;

// A representative filled gateway ARN at the longest deployed form: the
// "-default-" gateway name plus a 10-char id suffix. The deploy substitutes the
// real ARN, which is this length; filling here reflects what AWS actually sees.
const SAMPLE_ARN =
  "arn:aws:bedrock-agentcore:ap-southeast-2:633898796092:gateway/ctsgateway-default-cts-gateway-0123456789";
const SAMPLE_ENGINE_ID = "ctsgateway_default_cts_policy_engine-0123456789";

const gatewayDir = fileURLToPath(new URL("../gateway/", import.meta.url));

const sources = readdirSync(gatewayDir).filter(
  (f) => f.endsWith(".cedar") && !f.endsWith(".filled.cedar"),
);

assert.ok(sources.length > 0, "found at least one source .cedar to check");

for (const name of sources) {
  test(`${name}: filled statement stays under ${LIMIT} chars`, () => {
    const raw = readFileSync(gatewayDir + name, "utf8");
    const filled = raw
      .replaceAll("GATEWAY_ARN", SAMPLE_ARN)
      .replaceAll("POLICY_ENGINE_ID", SAMPLE_ENGINE_ID);
    const size = Buffer.byteLength(filled, "utf8");
    assert.ok(
      size < LIMIT,
      `${name} filled statement is ${size} chars; AgentCore rejects >= ${LIMIT}`,
    );
  });
}
