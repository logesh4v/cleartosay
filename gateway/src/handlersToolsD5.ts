// Lambda entrypoints for the DISPOSABLE D5 copies of the two gateway tools,
// cts-verify-d5 and cts-publish-d5 (R4-B1 layer b). A separate bundle
// (dist/toolsd5.mjs), separate functions and separate roles mirroring
// production (read-only cts-verify-d5-role, read/mark cts-publish-d5-role;
// R7-m2), created for D5 and deleted in D6a.
//
// They run the same tool logic as production (toolHandlers.ts -> tools.ts) but
// with two compile-time differences, neither of which an env setting can give
// the production bundle:
//   - they read and mark only the D5 table cts-receipts-d5;
//   - they accept only receipts whose server-set issuer is "d5".
// During D5 the gateway's two targets point at these copies, so the production
// cts-verify / cts-publish functions never change configuration in D5.
//
// Fail-closed init guards: the Lambda-set AWS_LAMBDA_FUNCTION_NAME must be
// cts-verify-d5 or cts-publish-d5, and CTS_RECEIPTS_TABLE, if set, must be the
// D5 table.

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoReceiptStore } from "./dynamoStore.ts";
import { makeToolHandlers, allowlistFromEnv } from "./toolHandlers.ts";
import { D5_ISSUER, D5_RECEIPTS_TABLE } from "./receiptStore.ts";

export const D5_TOOL_FUNCTION_NAMES = ["cts-verify-d5", "cts-publish-d5"] as const;

const fn = process.env.AWS_LAMBDA_FUNCTION_NAME ?? "";
if (!(D5_TOOL_FUNCTION_NAMES as readonly string[]).includes(fn)) {
  throw new Error(`tools-d5 bundle refuses to start: it runs only as ${D5_TOOL_FUNCTION_NAMES.join(" or ")}`);
}
if (process.env.CTS_RECEIPTS_TABLE !== undefined && process.env.CTS_RECEIPTS_TABLE !== D5_RECEIPTS_TABLE) {
  throw new Error(`tools-d5 bundle refuses to start: it reads only ${D5_RECEIPTS_TABLE}`);
}

const REGION = process.env.CTS_REGION ?? "ap-southeast-2";

export const { verifyHandler, publishHandler } = makeToolHandlers({
  store: new DynamoReceiptStore(new DynamoDBClient({ region: REGION }), D5_RECEIPTS_TABLE),
  team: process.env.CTS_TEAM ?? "",
  issuer: D5_ISSUER,
  allowlist: allowlistFromEnv(),
  region: REGION,
});
