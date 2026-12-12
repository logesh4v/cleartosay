// The two gateway tools, as pure functions over an injected ReceiptStore and
// an injected delivery function. The Lambda handlers (handlers.ts) are thin
// wrappers around these. Keeping the logic here lets the local tests exercise
// every refusal path with no AWS SDK and no network.

import { createHash } from "node:crypto";
import type { ReceiptStore, MarkReason } from "./receiptStore.ts";

export type Verdict = "CLEAR" | "HOLD";

export interface GetVerificationInput {
  receiptId: string;
}

export interface GetVerificationOutput {
  receiptId: string;
  verdict: Verdict; // the literal the temporal policy tests: output.verdict == "CLEAR"
  reason?: string; // HOLD reason, for the card and logs only
}

// get_verification: the gateway records this call's response. A CLEAR response
// for a receiptId is the prerequisite the publish policy requires. It returns
// CLEAR only for a receipt that exists, is unexpired and is unused.
export async function getVerification(
  input: GetVerificationInput,
  store: ReceiptStore,
  nowSec: number,
): Promise<GetVerificationOutput> {
  if (!input || typeof input.receiptId !== "string" || input.receiptId.length === 0) {
    return { receiptId: String(input?.receiptId ?? ""), verdict: "HOLD", reason: "bad_request" };
  }
  const r = await store.get(input.receiptId);
  if (!r) return { receiptId: input.receiptId, verdict: "HOLD", reason: "no_receipt" };
  if (r.expiresAt <= nowSec) return { receiptId: input.receiptId, verdict: "HOLD", reason: "expired" };
  if (r.used) return { receiptId: input.receiptId, verdict: "HOLD", reason: "already_used" };
  return { receiptId: input.receiptId, verdict: "CLEAR" };
}

export interface PublishInput {
  receiptId: string;
  text: string; // the exact post text to publish; re-hashed and bound to the receipt
  channel: string;
}

export interface Delivery {
  deliveryId: string;
}

export interface PublishDeps {
  store: ReceiptStore;
  // Delivers to the destination channel (the webhook receiver). Injected so
  // tests assert call count; the real SSRF-guarded client is in webhookClient.ts.
  deliver: (channel: string, text: string, receiptId: string) => Promise<Delivery>;
  now?: () => number; // epoch seconds
}

export type PublishRefusal = MarkReason | "delivery_failed" | "bad_request";

export interface PublishResult {
  receiptId: string;
  published: boolean;
  delivered: boolean;
  reason?: PublishRefusal;
  deliveryId?: string;
}

// publish_post: refuses unless the receipt exists, is unused, is unexpired, and
// the SHA-256 of the text being published equals the stored one. The atomic
// markUsed is the single gate: only its winner delivers, so two concurrent
// attempts on one receipt deliver exactly once. The mark happens BEFORE the
// POST and is never auto-retried, so a POST that times out after arriving is
// not sent twice; that case is "CLEAR, not delivered".
export async function publishPost(input: PublishInput, deps: PublishDeps): Promise<PublishResult> {
  const nowSec = Math.floor(deps.now ? deps.now() : Date.now() / 1000);
  if (
    !input ||
    typeof input.receiptId !== "string" ||
    typeof input.text !== "string" ||
    typeof input.channel !== "string"
  ) {
    return { receiptId: String(input?.receiptId ?? ""), published: false, delivered: false, reason: "bad_request" };
  }
  const sha = createHash("sha256").update(input.text, "utf8").digest("hex");
  const marked = await deps.store.markUsed(input.receiptId, sha, nowSec);
  if (!marked.ok) {
    return { receiptId: input.receiptId, published: false, delivered: false, reason: marked.reason };
  }
  // Exactly one caller reaches here for a given receipt.
  try {
    const d = await deps.deliver(input.channel, input.text, input.receiptId);
    return { receiptId: input.receiptId, published: true, delivered: true, deliveryId: d.deliveryId };
  } catch {
    // Receipt is consumed (mark before POST, no auto-retry): CLEAR, not delivered.
    return { receiptId: input.receiptId, published: true, delivered: false, reason: "delivery_failed" };
  }
}
