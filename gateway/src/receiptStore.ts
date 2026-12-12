// Receipt store contract and an in-memory implementation used by the local
// tests. The DynamoDB implementation lives in dynamoStore.ts so that this file
// and the tool logic carry no AWS SDK dependency and run under `node --test`
// with nothing installed. markUsed is the single atomic single-use gate; it
// mirrors a DynamoDB conditional UpdateItem (see dynamoStore.ts).

import type { Receipt } from "../../verifier/src/receipt.ts";

// R4-B1: who minted a receipt. Written ONLY by the minting function from its own
// compiled-in identity (handlers.ts writes "prod", handlersD5.ts writes "d5"),
// never from request input or an env setting. Each tool bundle accepts exactly
// one issuer, also compiled in: production verify/publish accept only "prod";
// the disposable D5 tool copies (handlersToolsD5.ts) accept only "d5". A
// receipt with a missing or other issuer is refused.
export type Issuer = "prod" | "d5";
export const PROD_ISSUER: Issuer = "prod";
export const D5_ISSUER: Issuer = "d5";
// R4-B1 layer b: D5 receipts live in their own disposable table. Production
// functions refuse to start if pointed at it; the D5 functions use only it.
export const PROD_RECEIPTS_TABLE = "cts-receipts";
export const D5_RECEIPTS_TABLE = "cts-receipts-d5";

export function isIssuer(v: unknown): v is Issuer {
  return v === PROD_ISSUER || v === D5_ISSUER;
}

// The stored receipt: the verifier's Receipt plus the server-set issuer. A row
// read back without an issuer attribute carries issuer "" and is refused.
export interface StoredReceipt extends Receipt {
  issuer: string;
}

export type MarkReason =
  | "no_receipt" // id not in the store
  | "sha_mismatch" // text being published does not hash to the stored sha
  | "wrong_team" // receipt belongs to a different team than the caller's tenant
  | "wrong_issuer" // receipt was minted by another issuer (or has none) (R4-B1)
  | "expired" // past expiresAt
  | "already_used"; // single-use already consumed (or lost a concurrent race)

export interface MarkExpectation {
  sha: string; // SHA-256 of the exact text being published
  team: string; // the caller's server-derived tenant; must equal the receipt's team
  issuer: Issuer; // the one issuer this tool bundle accepts (compiled in, R4-B1)
  nowSec: number;
}

export interface MarkResult {
  ok: boolean;
  reason?: MarkReason;
  channel?: string; // on ok: the receipt's OWN stored destination channel (M1)
}

export interface ReceiptStore {
  put(r: StoredReceipt): Promise<void>;
  get(receiptId: string): Promise<StoredReceipt | null>;
  // Atomically mark the receipt used. Succeeds only if the receipt exists, is
  // unused, is unexpired, its stored textSha256 equals expected.sha, and its
  // stored team equals expected.team, and its stored issuer equals
  // expected.issuer. Under two concurrent callers exactly one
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
  private readonly items = new Map<string, StoredReceipt>();

  async put(r: StoredReceipt): Promise<void> {
    this.items.set(r.receiptId, { ...r });
  }

  async get(receiptId: string): Promise<StoredReceipt | null> {
    const r = this.items.get(receiptId);
    return r ? { ...r } : null;
  }

  async markUsed(receiptId: string, expected: MarkExpectation): Promise<MarkResult> {
    const r = this.items.get(receiptId); // live reference; mutated in place below
    if (!r) return { ok: false, reason: "no_receipt" };
    if (r.issuer !== expected.issuer) return { ok: false, reason: "wrong_issuer" };
    if (r.textSha256 !== expected.sha) return { ok: false, reason: "sha_mismatch" };
    if (r.team !== expected.team) return { ok: false, reason: "wrong_team" };
    if (r.expiresAt <= expected.nowSec) return { ok: false, reason: "expired" };
    if (r.used) return { ok: false, reason: "already_used" };
    r.used = true; // no await above this line => atomic for racing callers
    return { ok: true, channel: r.channel };
  }
}
