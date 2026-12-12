// Pure builders for the DynamoDB command inputs the receipt store issues. No
// AWS SDK import, so the exact key schema, condition expressions and attribute
// values are unit-testable under `node --test` with nothing installed (M6).
// dynamoStore.ts wraps these plain inputs in the SDK Command classes. The live
// conditional behaviour (atomicity, ConditionalCheckFailedException) is proven
// at the D5 deploy test; these builders fix the request shape the store sends.

import type { StoredReceipt } from "./receiptStore.ts";

export interface MarkExpectationLike {
  sha: string;
  team: string;
  issuer: string;
  nowSec: number;
}

export function putReceiptInput(tableName: string, r: StoredReceipt) {
  return {
    TableName: tableName,
    Item: {
      receiptId: { S: r.receiptId },
      textSha256: { S: r.textSha256 },
      team: { S: r.team },
      issuer: { S: r.issuer }, // server-set by the minting function (R4-B1)
      channel: { S: r.channel },
      expiresAt: { N: String(r.expiresAt) },
      used: { BOOL: r.used },
      createdAt: { N: String(r.createdAt) },
    },
    // A receiptId is a fresh 256-bit random value, so a collision is a bug;
    // refuse to overwrite an existing receipt.
    ConditionExpression: "attribute_not_exists(receiptId)",
  };
}

export function getReceiptInput(tableName: string, receiptId: string) {
  return { TableName: tableName, Key: { receiptId: { S: receiptId } } };
}

// The single atomic single-use gate: the condition binds the mark to the exact
// text sha, the caller's team, the accepted issuer (R4-B1) and freshness, so a forged-text, cross-team or
// expired publish fails the condition rather than marking/delivering (M1).
// ReturnValues ALL_NEW returns the stored channel so the caller delivers to the
// receipt's own destination, never to a model-supplied URL.
export function markUsedInput(tableName: string, receiptId: string, expected: MarkExpectationLike) {
  return {
    TableName: tableName,
    Key: { receiptId: { S: receiptId } },
    UpdateExpression: "SET used = :true, usedAt = :now",
    ConditionExpression:
      "attribute_exists(receiptId) AND used = :false AND textSha256 = :sha AND team = :team AND issuer = :issuer AND expiresAt > :now",
    ExpressionAttributeValues: {
      ":true": { BOOL: true },
      ":false": { BOOL: false },
      ":sha": { S: expected.sha },
      ":team": { S: expected.team },
      ":issuer": { S: expected.issuer },
      ":now": { N: String(expected.nowSec) },
    },
    ReturnValues: "ALL_NEW",
  };
}
