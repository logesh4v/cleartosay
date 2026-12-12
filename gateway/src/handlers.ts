// Lambda entrypoints for the three ClearToSay functions.
//
//  - cts-check  (checkHandler):  the ONLY receipt writer. Invoked directly by
//    the app with { draft, team }; loads sources, runs the verifier, mints a
//    receipt on CLEAR. Its role alone holds dynamodb:PutItem (B1). It is NOT a
//    gateway target.
//  - cts-verify (verifyHandler): gateway tool get_verification.
//  - cts-publish(publishHandler): gateway tool publish_post.
//
// The two gateway tools read the tenant (team) from CTS_TEAM server-side, never
// from the caller (M1). Each handler is thin: it parses the event (events.ts),
// builds the DynamoDB store and the SSRF-guarded deliverer, and calls the pure
// logic. The event unwrap and the tool logic are pure and unit-tested; this
// file only wires AWS SDK clients and env.
//
// shortcut: the tenant is a single CTS_TEAM env value (the demo runs one team).
// Upgrade to deriving the team from the authenticated gateway principal when the
// app serves more than one team.

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoReceiptStore } from "./dynamoStore.ts";
import { getVerification, publishPost } from "./tools.ts";
import { checkDraft } from "./checkTool.ts";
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

// cts-check: runs the real verifier over server-loaded sources and, on CLEAR,
// writes the one receipt. The Nova markings and the Postgres source store are
// the two not-built seams; constructing them is fine, calling them throws until
// they exist (novaExtractor.ts, postgresSourceStore.ts).
const sourceStore = new PostgresSourceStore();
const extractor = new NovaExtractor();

export async function checkHandler(event: unknown): Promise<unknown> {
  const { draft, team } = parseCheckEvent(event);
  return checkDraft({ draft, team }, { sourceStore, extractor, receiptStore: store, now: nowSec });
}

// cts-verify: returns { receiptId, verdict, reason? }. verdict is the literal
// the temporal policy correlates on (output.verdict == "CLEAR").
export async function verifyHandler(event: unknown): Promise<unknown> {
  const { receiptId } = parseVerifyEvent(event);
  return getVerification({ receiptId }, store, nowSec(), TEAM);
}

// cts-publish: the webhook host allow-list comes from an admin-set env value.
const allowlist = (process.env.CTS_WEBHOOK_ALLOWLIST ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const deliver = makeHttpsDeliver({ allowlist, region: REGION });

export async function publishHandler(event: unknown): Promise<unknown> {
  const { receiptId, text } = parsePublishEvent(event);
  return publishPost({ receiptId, text }, { store, deliver, expectedTeam: TEAM, now: nowSec });
}
