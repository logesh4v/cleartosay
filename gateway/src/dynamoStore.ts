// DynamoDB-backed ReceiptStore for the deployed Lambdas. Isolated here so the
// AWS SDK is imported only by the Lambda entrypoints, never by the local tests.
// markUsed is a single conditional UpdateItem: the condition is the atomic
// single-use + binding + freshness gate, and ConditionalCheckFailedException is
// the refusal. Table schema: PK receiptId (S); attributes textSha256 (S),
// team (S), channel (S), expiresAt (N, epoch seconds, also the TTL attribute),
// used (BOOL), createdAt (N), usedAt (N, optional).
//
// shortcut: markUsed collapses all three non-success causes (missing, expired,
// wrong sha, already used) into one ConditionalCheckFailedException and then
// does a follow-up GetItem to report a precise reason. Upgrade to
// ReturnValuesOnConditionCheckFailure (DynamoDB) to avoid the extra read.

import {
  DynamoDBClient,
  PutItemCommand,
  GetItemCommand,
  UpdateItemCommand,
  ConditionalCheckFailedException,
} from "@aws-sdk/client-dynamodb";
import type { Receipt } from "../../verifier/src/receipt.ts";
import type { ReceiptStore, MarkResult, MarkReason } from "./receiptStore.ts";

export class DynamoReceiptStore implements ReceiptStore {
  constructor(
    private readonly client: DynamoDBClient,
    private readonly tableName: string,
  ) {}

  async put(r: Receipt): Promise<void> {
    await this.client.send(
      new PutItemCommand({
        TableName: this.tableName,
        Item: {
          receiptId: { S: r.receiptId },
          textSha256: { S: r.textSha256 },
          team: { S: r.team },
          channel: { S: r.channel },
          expiresAt: { N: String(r.expiresAt) },
          used: { BOOL: r.used },
          createdAt: { N: String(r.createdAt) },
        },
        // A receiptId is a fresh 256-bit random value, so a collision is a bug;
        // refuse to overwrite an existing receipt.
        ConditionExpression: "attribute_not_exists(receiptId)",
      }),
    );
  }

  async get(receiptId: string): Promise<Receipt | null> {
    const out = await this.client.send(
      new GetItemCommand({ TableName: this.tableName, Key: { receiptId: { S: receiptId } } }),
    );
    const i = out.Item;
    if (!i) return null;
    return {
      receiptId,
      textSha256: i.textSha256?.S ?? "",
      team: i.team?.S ?? "",
      channel: i.channel?.S ?? "",
      expiresAt: Number(i.expiresAt?.N ?? "0"),
      used: i.used?.BOOL ?? false,
      createdAt: Number(i.createdAt?.N ?? "0"),
    };
  }

  async markUsed(receiptId: string, expectedSha: string, nowSec: number): Promise<MarkResult> {
    try {
      await this.client.send(
        new UpdateItemCommand({
          TableName: this.tableName,
          Key: { receiptId: { S: receiptId } },
          UpdateExpression: "SET used = :true, usedAt = :now",
          ConditionExpression:
            "attribute_exists(receiptId) AND used = :false AND textSha256 = :sha AND expiresAt > :now",
          ExpressionAttributeValues: {
            ":true": { BOOL: true },
            ":false": { BOOL: false },
            ":sha": { S: expectedSha },
            ":now": { N: String(nowSec) },
          },
        }),
      );
      return { ok: true };
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) {
        return { ok: false, reason: await this.classify(receiptId, expectedSha, nowSec) };
      }
      throw e;
    }
  }

  private async classify(receiptId: string, expectedSha: string, nowSec: number): Promise<MarkReason> {
    const r = await this.get(receiptId);
    if (!r) return "no_receipt";
    if (r.textSha256 !== expectedSha) return "sha_mismatch";
    if (r.expiresAt <= nowSec) return "expired";
    return "already_used";
  }
}
