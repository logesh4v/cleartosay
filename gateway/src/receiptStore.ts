// Receipt store contract and an in-memory implementation used by the local
// tests. The DynamoDB implementation lives in dynamoStore.ts so that this file
// and the tool logic carry no AWS SDK dependency and run under `node --test`
// with nothing installed. markUsed is the single atomic single-use gate; it
// mirrors a DynamoDB conditional UpdateItem (see dynamoStore.ts).

import type { Receipt } from "../../verifier/src/receipt.ts";

export type MarkReason =
  | "no_receipt" // id not in the store
  | "sha_mismatch" // text being published does not hash to the stored sha
  | "wrong_team" // receipt belongs to a different team than the caller's tenant
  | "expired" // past expiresAt
  | "already_used"; // single-use already consumed (or lost a concurrent race)

export interface MarkExpectation {
  sha: string; // SHA-256 of the exact text being published
  team: string; // the caller's server-derived tenant; must equal the receipt's team
  nowSec: number;
}

export interface MarkResult {
  ok: boolean;
  reason?: MarkReason;
  channel?: string; // on ok: the receipt's OWN stored destination channel (M1)
}

export interface ReceiptStore {
  put(r: Receipt): Promise<void>;
  get(receiptId: string): Promise<Receipt | null>;
  // Atomically mark the receipt used. Succeeds only if the receipt exists, is
  // unused, is unexpired, its stored textSha256 equals expected.sha, and its
  // stored team equals expected.team. Under two concurrent callers exactly one
  // succeeds; the other gets already_used. On success returns the receipt's own
  // stored channel, so the caller delivers to the bound destination, never to a
  // model-supplied URL (M1).
  markUsed(receiptId: string, expected: MarkExpectation): Promise<MarkResult>;
}

// Single-process, single-threaded. The check-and-set inside markUsed runs with
// no `await` between the read and the write, so two publish attempts racing via
// Promise.all cannot both win: JS runs each markUsed body to completion before
// the next microtask. This is the local stand-in for the DynamoDB condition.
export class InMemoryReceiptStore implements ReceiptStore {
  private readonly items = new Map<string, Receipt>();

  async put(r: Receipt): Promise<void> {
    this.items.set(r.receiptId, { ...r });
  }

  async get(receiptId: string): Promise<Receipt | null> {
    const r = this.items.get(receiptId);
    return r ? { ...r } : null;
  }

  async markUsed(receiptId: string, expected: MarkExpectation): Promise<MarkResult> {
    const r = this.items.get(receiptId); // live reference; mutated in place below
    if (!r) return { ok: false, reason: "no_receipt" };
    if (r.textSha256 !== expected.sha) return { ok: false, reason: "sha_mismatch" };
    if (r.team !== expected.team) return { ok: false, reason: "wrong_team" };
    if (r.expiresAt <= expected.nowSec) return { ok: false, reason: "expired" };
    if (r.used) return { ok: false, reason: "already_used" };
    r.used = true; // no await above this line => atomic for racing callers
    return { ok: true, channel: r.channel };
  }
}
