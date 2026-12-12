// Lambda entrypoints for the two AgentCore Gateway tool targets. One Lambda per
// tool (cts-verify, cts-publish) so each gets a least-privilege execution role.
// These are thin: they read the tool input off the event, build the DynamoDB
// store and (for publish) the SSRF-guarded deliverer, and call the pure logic
// in tools.ts.
//
// [UNVERIFIED] The exact event shape AgentCore passes to a Lambda target is
// taken to be the tool input object itself (the inputSchema properties as
// top-level fields). Confirm against gateway-add-target-lambda.md at deploy and
// adjust the unwrap below if the input arrives nested (e.g. event.input).

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoReceiptStore } from "./dynamoStore.ts";
import { getVerification, publishPost } from "./tools.ts";
import { makeHttpsDeliver } from "./webhookClient.ts";

const REGION = process.env.CTS_REGION ?? "ap-southeast-2";
const TABLE = process.env.CTS_RECEIPTS_TABLE ?? "cts-receipts";
const client = new DynamoDBClient({ region: REGION });
const store = new DynamoReceiptStore(client, TABLE);

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

// cts-verify: returns { receiptId, verdict, reason? }. verdict is the literal
// the temporal policy correlates on (output.verdict == "CLEAR").
export async function verifyHandler(event: { receiptId?: string }): Promise<unknown> {
  return getVerification({ receiptId: String(event?.receiptId ?? "") }, store, nowSec());
}

// cts-publish: the webhook host allow-list comes from an admin-set env value.
const allowlist = (process.env.CTS_WEBHOOK_ALLOWLIST ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const deliver = makeHttpsDeliver({ allowlist });

export async function publishHandler(event: {
  receiptId?: string;
  text?: string;
  channel?: string;
}): Promise<unknown> {
  return publishPost(
    { receiptId: String(event?.receiptId ?? ""), text: String(event?.text ?? ""), channel: String(event?.channel ?? "") },
    { store, deliver, now: nowSec },
  );
}
