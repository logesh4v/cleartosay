// M6: the real DynamoDB request shape the receipt store sends - key schema,
// condition expressions and attribute values - built by the pure helpers in
// dynamoCommands.ts, so the conditions are checked without the SDK or a live
// table. The live conditional behaviour (atomicity, ConditionalCheckFailed) is
// proven at the D5 deploy test.

import { test } from "node:test";
import assert from "node:assert/strict";
import { putReceiptInput, getReceiptInput, markUsedInput } from "../src/dynamoCommands.ts";
import type { StoredReceipt } from "../src/receiptStore.ts";

const TABLE = "cts-receipts";
const receipt: StoredReceipt = {
  issuer: "prod",
  receiptId: "r1",
  textSha256: "abc123",
  team: "team-madurai",
  channel: "https://hooks.example.org/clear",
  expiresAt: 1_003_600,
  used: false,
  createdAt: 1_000_000,
};

test("putReceiptInput refuses to overwrite an existing id and stores every field", () => {
  const cmd = putReceiptInput(TABLE, receipt);
  assert.equal(cmd.TableName, TABLE);
  assert.equal(cmd.ConditionExpression, "attribute_not_exists(receiptId)");
  assert.equal(cmd.Item.receiptId.S, "r1");
  assert.equal(cmd.Item.textSha256.S, "abc123");
  assert.equal(cmd.Item.team.S, "team-madurai");
  assert.equal(cmd.Item.issuer.S, "prod");
  assert.equal(cmd.Item.channel.S, "https://hooks.example.org/clear");
  assert.equal(cmd.Item.expiresAt.N, "1003600");
  assert.equal(cmd.Item.used.BOOL, false);
});

test("getReceiptInput keys by receiptId only", () => {
  const cmd = getReceiptInput(TABLE, "r1");
  assert.deepEqual(cmd.Key, { receiptId: { S: "r1" } });
});

test("markUsedInput binds the atomic condition to sha, team, freshness and single-use", () => {
  const cmd = markUsedInput(TABLE, "r1", { sha: "abc123", team: "team-madurai", issuer: "prod", nowSec: 1_000_500 });
  assert.equal(
    cmd.ConditionExpression,
    "attribute_exists(receiptId) AND used = :false AND textSha256 = :sha AND team = :team AND issuer = :issuer AND expiresAt > :now",
  );
  assert.equal(cmd.ExpressionAttributeValues[":sha"].S, "abc123");
  assert.equal(cmd.ExpressionAttributeValues[":team"].S, "team-madurai");
  assert.equal(cmd.ExpressionAttributeValues[":issuer"].S, "prod");
  assert.equal(cmd.ExpressionAttributeValues[":now"].N, "1000500");
  assert.equal(cmd.ExpressionAttributeValues[":false"].BOOL, false);
  // returns the stored channel so the caller delivers to the bound destination
  assert.equal(cmd.ReturnValues, "ALL_NEW");
});
