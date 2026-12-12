// DynamoDB-backed ReceiptStore for the deployed Lambdas. Isolated here so the
// AWS SDK is imported only by the Lambda entrypoints, never by the local tests.
// markUsed is a single conditional UpdateItem: the condition is the atomic
// single-use + text-binding + team-binding + freshness gate, and
// ConditionalCheckFailedException is the refusal. The command inputs (key
// schema, condition, values) are built by the pure helpers in dynamoCommands.ts
// so they can be unit-tested without the SDK. Table schema: PK receiptId (S);
// attributes textSha256 (S), team (S), issuer (S, R4-B1), channel (S), expiresAt (N, epoch
// seconds, also the TTL attribute), used (BOOL), createdAt (N), usedAt (N).
//
// shortcut: markUsed collapses all non-success causes (missing, wrong sha,
// wrong team, expired, already used) into one ConditionalCheckFailedException
// and then does a follow-up GetItem to report a precise reason. Upgrade to
// ReturnValuesOnConditionCheckFailure to avoid the extra read.

import {
  DynamoDBClient,
  PutItemCommand,
  GetItemCommand,
  UpdateItemCommand,
  ConditionalCheckFailedException,
} from "@aws-sdk/client-dynamodb";
import type { ReceiptStore, StoredReceipt, MarkResult, MarkReason, MarkExpectation } from "./receiptStore.ts";
import { putReceiptInput, getReceiptInput, markUsedInput } from "./dynamoCommands.ts";

export class DynamoReceiptStore implements ReceiptStore {
  private readonly client: DynamoDBClient;
  private readonly tableName: string;
  constructor(client: DynamoDBClient, tableName: string) {
    this.client = client;
    this.tableName = tableName;
  }

  async put(r: StoredReceipt): Promise<void> {
    await this.client.send(new PutItemCommand(putReceiptInput(this.tableName, r)));
  }

  async get(receiptId: string): Promise<StoredReceipt | null> {
    const out = await this.client.send(new GetItemCommand(getReceiptInput(this.tableName, receiptId)));
    const i = out.Item;
    if (!i) return null;
    return {
      receiptId,
      textSha256: i.textSha256?.S ?? "",
      team: i.team?.S ?? "",
      issuer: i.issuer?.S ?? "", // a row with no issuer is refused by every tool
      channel: i.channel?.S ?? "",
      expiresAt: Number(i.expiresAt?.N ?? "0"),
      used: i.used?.BOOL ?? false,
      createdAt: Number(i.createdAt?.N ?? "0"),
    };
  }

  async markUsed(receiptId: string, expected: MarkExpectation): Promise<MarkResult> {
    try {
      const out = await this.client.send(new UpdateItemCommand(markUsedInput(this.tableName, receiptId, expected)));
      // Deliver to the receipt's OWN stored channel, never a caller value (M1).
      return { ok: true, channel: out.Attributes?.channel?.S ?? "" };
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) {
        return { ok: false, reason: await this.classify(receiptId, expected) };
      }
      throw e;
    }
  }

  private async classify(receiptId: string, expected: MarkExpectation): Promise<MarkReason> {
    const r = await this.get(receiptId);
    if (!r) return "no_receipt";
    if (r.issuer !== expected.issuer) return "wrong_issuer";
    if (r.textSha256 !== expected.sha) return "sha_mismatch";
    if (r.team !== expected.team) return "wrong_team";
    if (r.expiresAt <= expected.nowSec) return "expired";
    return "already_used";
  }
}
