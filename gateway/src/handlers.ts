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
import { checkDraft } from "./checkTool.ts";
import type { AsyncExtractorSource } from "./checkTool.ts";
import type { Extractor } from "../../verifier/src/extractor.ts";
import type { SourceStore } from "./sourceStore.ts";
import { parseCheckEvent } from "./events.ts";
import { makeToolHandlers, logOutcome, allowlistFromEnv } from "./toolHandlers.ts";
import { PROD_ISSUER, PROD_RECEIPTS_TABLE, D5_RECEIPTS_TABLE } from "./receiptStore.ts";
import { NovaExtractor } from "./novaExtractor.ts";
import { PostgresSourceStore, postgresConfigFromEnv } from "./postgresSourceStore.ts";

const REGION = process.env.CTS_REGION ?? "ap-southeast-2";
const TABLE = process.env.CTS_RECEIPTS_TABLE ?? PROD_RECEIPTS_TABLE;
const TEAM = process.env.CTS_TEAM ?? "";
// R4-B1: this bundle's issuer is a compile-time constant. cts-check writes it on
// every receipt; cts-verify and cts-publish accept only it. There is no env
// setting that changes it, so no production configuration can make these
// functions accept a D5 receipt. They also refuse to start against the D5 table.
const ISSUER = PROD_ISSUER;
if (TABLE === D5_RECEIPTS_TABLE) {
  throw new Error(`production handlers refuse to start: CTS_RECEIPTS_TABLE is the D5 table ${D5_RECEIPTS_TABLE}`);
}
const client = new DynamoDBClient({ region: REGION });
const store = new DynamoReceiptStore(client, TABLE);

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

// cts-check (production): PostgresSourceStore + NovaExtractor, and nothing
// else. Postgres is the app's Gen 3 Data API under the user's RLS;
// NovaExtractor is the live Bedrock Nova 2 Lite call.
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
const extractor: Extractor | AsyncExtractorSource = new NovaExtractor({ region: REGION });

// The Postgres store reads the bound team AS THE CALLING USER (their Data API
// JWT, forwarded by the app's server function), so Postgres RLS decides
// whether this user may use that team's sources at all. The token is an
// authentication credential the Data API verifies, never trusted data: it
// cannot choose the team, the verdict, the hash or the channel. Config is read
// per call so a missing setting errors the call instead of the cold start of
// cts-verify/cts-publish, which share this bundle.
export async function checkHandler(event: unknown): Promise<unknown> {
  const { draft, userToken, appTeamId } = parseCheckEvent(event);
  const sourceStore: SourceStore = new PostgresSourceStore(postgresConfigFromEnv(process.env, TEAM), userToken, appTeamId);
  const out = await checkDraft({ draft }, { sourceStore, extractor, receiptStore: store, team: TEAM, issuer: ISSUER, now: nowSec });
  logOutcome("check", out.receiptId, out.verdict, out.reason);
  return out;
}

// cts-verify (get_verification) and cts-publish (publish_post): shared wiring
// in toolHandlers.ts, given this bundle's own issuer, store and tenant. The
// webhook host allow-list comes from an admin-set env value.
export const { verifyHandler, publishHandler } = makeToolHandlers({
  store,
  team: TEAM,
  issuer: ISSUER,
  allowlist: allowlistFromEnv(),
  region: REGION,
});
