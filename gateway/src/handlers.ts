// Lambda entrypoints for the three production ClearToSay functions.
//
//  - cts-check  (checkHandler):  the application's receipt writer. Invoked
//    directly by the app with { draft }; loads the server-tenant's sources,
//    runs the verifier, mints a receipt on CLEAR. Among the prepared workload
//    roles only cts-check-role (and, during D5 only, the disposable
//    cts-check-d5-role) holds dynamodb:PutItem (B1, R3-m1). It is NOT a gateway
//    target. The D5 harness entrypoint is handlersD5.ts, a separate bundle.
//  - cts-verify (verifyHandler): gateway tool get_verification.
//  - cts-publish(publishHandler): gateway tool publish_post.
//
// All three handlers read the tenant (team) from CTS_TEAM server-side, never
// from the caller (M1, N5). Each handler is thin: it parses the event
// (events.ts), builds the DynamoDB store and the SSRF-guarded deliverer, and
// calls the pure logic. The event unwrap and the tool logic are pure and
// unit-tested; this file only wires AWS SDK clients and env.
//
// shortcut: the tenant is a single CTS_TEAM env value (the demo runs one team).
// Upgrade to deriving the team from the authenticated gateway principal when the
// app serves more than one team.

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoReceiptStore } from "./dynamoStore.ts";
import { getVerification, publishPost } from "./tools.ts";
import { checkDraft } from "./checkTool.ts";
import type { AsyncExtractorSource } from "./checkTool.ts";
import type { Extractor } from "../../verifier/src/extractor.ts";
import type { SourceStore } from "./sourceStore.ts";
import { makeHttpsDeliver } from "./webhookClient.ts";
import { parseCheckEvent, parseVerifyEvent, parsePublishEvent } from "./events.ts";
import { NovaExtractor } from "./novaExtractor.ts";
import { PostgresSourceStore } from "./postgresSourceStore.ts";

const REGION = process.env.CTS_REGION ?? "ap-southeast-2";
const TABLE = process.env.CTS_RECEIPTS_TABLE ?? "cts-receipts";
const TEAM = process.env.CTS_TEAM ?? "";
const client = new DynamoDBClient({ region: REGION });
const store = new DynamoReceiptStore(client, TABLE);

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

// cts-check (production): PostgresSourceStore + NovaExtractor, and nothing
// else. Postgres is the Amplify-step seam and still throws until built (so the
// production function HOLDs/errors, never CLEARs, until then); NovaExtractor is
// the live Bedrock Nova 2 Lite call.
//
// R3-B3: production has NO fixture mode. The D5 harness is a separate bundle
// (handlersD5.ts -> dist/checkd5.mjs) deployed as a separate disposable
// function cts-check-d5 with its own role; this bundle does not import any
// fixture code. If any D5 setting is present in this function's environment it
// is a misconfiguration (someone tried to turn production into the harness), so
// module init throws and the function cannot mint anything.
const D5_SETTINGS = ["CTS_SOURCE_MODE", "CTS_D5_FIXTURE", "CTS_D5_RECEIVER_BASE"] as const;
for (const name of D5_SETTINGS) {
  if (process.env[name] !== undefined) {
    throw new Error(`cts-check production refuses to start: ${name} is set (D5 harness settings belong only to cts-check-d5)`);
  }
}
const sourceStore: SourceStore = new PostgresSourceStore();
const extractor: Extractor | AsyncExtractorSource = new NovaExtractor({ region: REGION });

export async function checkHandler(event: unknown): Promise<unknown> {
  const { draft } = parseCheckEvent(event);
  const out = await checkDraft({ draft }, { sourceStore, extractor, receiptStore: store, team: TEAM, now: nowSec });
  logOutcome("check", out.receiptId, out.verdict, out.reason);
  return out;
}

// One JSON line per call so D5 evidence can be found by receipt id in
// CloudWatch Logs (R3-M3). Lambda prefixes each line with its request id. Only
// ids and outcome are logged: never the draft text, sources or headers.
function logOutcome(event: string, receiptId: string | undefined, outcome: string, reason?: string): void {
  console.log(JSON.stringify({ event, receiptId: receiptId ?? null, outcome, reason: reason ?? null }));
}

// cts-verify: returns { receiptId, verdict, reason? }. verdict is the literal
// the temporal policy correlates on (output.verdict == "CLEAR").
export async function verifyHandler(event: unknown): Promise<unknown> {
  const { receiptId } = parseVerifyEvent(event);
  const out = await getVerification({ receiptId }, store, nowSec(), TEAM);
  logOutcome("verify", receiptId, out.verdict, out.reason);
  return out;
}

// cts-publish: the webhook host allow-list comes from an admin-set env value.
const allowlist = (process.env.CTS_WEBHOOK_ALLOWLIST ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const deliver = makeHttpsDeliver({ allowlist, region: REGION });

export async function publishHandler(event: unknown): Promise<unknown> {
  const { receiptId, text } = parsePublishEvent(event);
  const out = await publishPost({ receiptId, text }, { store, deliver, expectedTeam: TEAM, now: nowSec });
  logOutcome("publish", receiptId, out.published ? (out.delivered ? "delivered" : "published_not_delivered") : "refused", out.reason);
  return out;
}
