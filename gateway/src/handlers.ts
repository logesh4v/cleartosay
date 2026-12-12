// Lambda entrypoints for the three ClearToSay functions.
//
//  - cts-check  (checkHandler):  the ONLY receipt writer. Invoked directly by
//    the app with { draft }; loads the server-tenant's sources, runs the
//    verifier, mints a receipt on CLEAR. Its role alone holds dynamodb:PutItem
//    (B1). It is NOT a gateway target.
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
import { FixtureSourceStore } from "./fixtureSourceStore.ts";
import { FixtureExtractor } from "./fixtureExtractor.ts";

const REGION = process.env.CTS_REGION ?? "ap-southeast-2";
const TABLE = process.env.CTS_RECEIPTS_TABLE ?? "cts-receipts";
const TEAM = process.env.CTS_TEAM ?? "";
const client = new DynamoDBClient({ region: REGION });
const store = new DynamoReceiptStore(client, TABLE);

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

// cts-check: runs the real verifier over server-loaded sources and, on CLEAR,
// writes the one receipt. CTS_SOURCE_MODE picks the sources + markings boundary:
//   "fixture"  -> the D5 harness (bundled read-only two-team JSON; NOT the
//                 product) so the deny-test can create genuine CLEAR receipts.
//   otherwise  -> production: PostgresSourceStore + NovaExtractor. Postgres is
//                 the Amplify-step seam and still throws until built; NovaExtractor
//                 is the live Bedrock Nova 2 Lite call.
const MODE = process.env.CTS_SOURCE_MODE ?? "production";
let sourceStore: SourceStore;
let extractor: Extractor | AsyncExtractorSource;
if (MODE === "fixture") {
  const fx = new FixtureSourceStore(process.env.CTS_D5_FIXTURE);
  sourceStore = fx;
  extractor = new FixtureExtractor(fx);
} else {
  sourceStore = new PostgresSourceStore();
  extractor = new NovaExtractor({ region: REGION });
}

export async function checkHandler(event: unknown): Promise<unknown> {
  const { draft } = parseCheckEvent(event);
  return checkDraft({ draft }, { sourceStore, extractor, receiptStore: store, team: TEAM, now: nowSec });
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
