// Lambda entrypoint for the DISPOSABLE D5 deny-test function cts-check-d5
// (R3-B3). It is a separate bundle (dist/checkd5.mjs), a separate function and
// a separate role (cts-check-d5-role), created for D5 and deleted in D5
// teardown before any Amplify permission exists. Production cts-check
// (handlers.ts) contains no fixture code at all.
//
// It mints GENUINE CLEAR receipts for the D5 harness: the same checkDraft()
// path as production, the real deterministic verifier, over the bundled
// read-only two-team fixture (FixtureSourceStore + FixtureExtractor). An
// unknown team, draft or extraction key fails closed to HOLD.
//
// Fail-closed init guards:
//   - CTS_D5_FIXTURE must be an absolute path (in Lambda /var/task/d5-fixture.json);
//     both the source store and the extractor get exactly that path (R3-B1).
//     There is no default path.
//   - The Lambda-set AWS_LAMBDA_FUNCTION_NAME must be exactly "cts-check-d5", so
//     this bundle refuses to start if it is ever deployed as production cts-check.
//   - R4-B1: every receipt it writes carries issuer "d5" (a compile-time
//     constant, never input or env) and goes to the D5-only table
//     cts-receipts-d5. If CTS_RECEIPTS_TABLE is set to anything else, init
//     throws. Production verify/publish accept only issuer "prod" and refuse to
//     start against the D5 table, so a D5 receipt is unreachable from them.

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoReceiptStore } from "./dynamoStore.ts";
import { checkDraft } from "./checkTool.ts";
import { parseCheckEvent } from "./events.ts";
import { FixtureSourceStore } from "./fixtureSourceStore.ts";
import { FixtureExtractor } from "./fixtureExtractor.ts";
import { D5_ISSUER, D5_RECEIPTS_TABLE } from "./receiptStore.ts";

export const D5_FUNCTION_NAME = "cts-check-d5";

if (process.env.AWS_LAMBDA_FUNCTION_NAME !== D5_FUNCTION_NAME) {
  throw new Error(`check-d5 bundle refuses to start: it runs only as the function ${D5_FUNCTION_NAME}`);
}
const FIXTURE_PATH = process.env.CTS_D5_FIXTURE;
const sourceStore = new FixtureSourceStore(FIXTURE_PATH);
const extractor = new FixtureExtractor(FIXTURE_PATH);

const REGION = process.env.CTS_REGION ?? "ap-southeast-2";
if (process.env.CTS_RECEIPTS_TABLE !== undefined && process.env.CTS_RECEIPTS_TABLE !== D5_RECEIPTS_TABLE) {
  throw new Error(`check-d5 bundle refuses to start: it writes only to ${D5_RECEIPTS_TABLE}`);
}
const TABLE = D5_RECEIPTS_TABLE;
const TEAM = process.env.CTS_TEAM ?? "";
const store = new DynamoReceiptStore(new DynamoDBClient({ region: REGION }), TABLE);

export async function checkHandler(event: unknown): Promise<unknown> {
  const { draft } = parseCheckEvent(event);
  const out = await checkDraft(
    { draft },
    { sourceStore, extractor, receiptStore: store, team: TEAM, issuer: D5_ISSUER, now: () => Math.floor(Date.now() / 1000) },
  );
  // Same log shape as production (R3-M3): ids and outcome only.
  console.log(JSON.stringify({ event: "check-d5", receiptId: out.receiptId ?? null, outcome: out.verdict, reason: out.reason ?? null }));
  return out;
}
