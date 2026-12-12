// The two gateway tools, as pure functions over an injected ReceiptStore and
// an injected delivery function. The Lambda handlers (handlers.ts) are thin
// wrappers around these. Keeping the logic here lets the local tests exercise
// every refusal path with no AWS SDK and no network.
//
// These two tools are the only agent-reachable gateway surface. NEITHER can
// create a receipt: there is no store.put path here. A receipt exists only
// because cts-check (checkTool.ts) ran the real verifier and got CLEAR, and
// only cts-check's role holds dynamodb:PutItem (B1). The caller supplies no
// verdict, hash, team or destination that is trusted: the team is derived
// server-side from the tenant, and delivery goes to the receipt's OWN stored
// channel (M1).

import { createHash } from "node:crypto";
import type { ReceiptStore, MarkReason, Issuer } from "./receiptStore.ts";
import { PROD_ISSUER } from "./receiptStore.ts";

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
// CLEAR only for a receipt that exists, belongs to the caller's tenant, is
// unexpired and is unused. expectedTeam is the server-derived tenant; a receipt
// id leaked from another team never returns CLEAR to this tenant's session (M1).
// acceptIssuer is the one issuer this tool bundle accepts, compiled into the
// bundle (production passes "prod"; only the D5 tool copies pass "d5"). It is
// never read from the request or an env setting (R4-B1).
export async function getVerification(
  input: GetVerificationInput,
  store: ReceiptStore,
  nowSec: number,
  expectedTeam: string,
  acceptIssuer: Issuer = PROD_ISSUER,
): Promise<GetVerificationOutput> {
  if (!input || typeof input.receiptId !== "string" || input.receiptId.length === 0) {
    return { receiptId: String(input?.receiptId ?? ""), verdict: "HOLD", reason: "bad_request" };
  }
  if (typeof expectedTeam !== "string" || expectedTeam.length === 0) {
    return { receiptId: input.receiptId, verdict: "HOLD", reason: "no_tenant" };
  }
  const r = await store.get(input.receiptId);
  if (!r) return { receiptId: input.receiptId, verdict: "HOLD", reason: "no_receipt" };
  if (r.issuer !== acceptIssuer) return { receiptId: input.receiptId, verdict: "HOLD", reason: "wrong_issuer" };
  if (r.team !== expectedTeam) return { receiptId: input.receiptId, verdict: "HOLD", reason: "wrong_team" };
  if (r.expiresAt <= nowSec) return { receiptId: input.receiptId, verdict: "HOLD", reason: "expired" };
  if (r.used) return { receiptId: input.receiptId, verdict: "HOLD", reason: "already_used" };
  return { receiptId: input.receiptId, verdict: "CLEAR" };
}

export interface PublishInput {
  receiptId: string;
  text: string; // the exact post text to publish; re-hashed and bound to the receipt
}

export interface Delivery {
  deliveryId: string;
}

export interface PublishDeps {
  store: ReceiptStore;
  // Delivers to the destination channel (the webhook receiver). Injected so
  // tests assert call count; the real SSRF-guarded client is in webhookClient.ts.
  deliver: (channel: string, text: string, receiptId: string) => Promise<Delivery>;
  // The caller's server-derived tenant. The receipt must belong to this team.
  expectedTeam: string;
  // The one issuer this tool bundle accepts, compiled in (R4-B1). Defaults to
  // "prod"; only the D5 tool copies pass "d5".
  acceptIssuer?: Issuer;
  now?: () => number; // epoch seconds
}

export type PublishRefusal = MarkReason | "delivery_failed" | "bad_request" | "no_tenant";

export interface PublishResult {
  receiptId: string;
  published: boolean;
  delivered: boolean;
  reason?: PublishRefusal;
  deliveryId?: string;
}

// publish_post: refuses unless the receipt exists, belongs to the caller's
// tenant, is unused, is unexpired, and the SHA-256 of the text being published
// equals the stored one. The atomic markUsed is the single gate: only its
// winner delivers, so two concurrent attempts on one receipt deliver exactly
// once. The mark happens BEFORE the POST and is never auto-retried, so a POST
// that times out after arriving is not sent twice; that case is "CLEAR, not
// delivered". Delivery goes to the receipt's OWN stored channel returned by
// markUsed, never to a caller-supplied URL (M1).
export async function publishPost(input: PublishInput, deps: PublishDeps): Promise<PublishResult> {
  const nowSec = Math.floor(deps.now ? deps.now() : Date.now() / 1000);
  if (!input || typeof input.receiptId !== "string" || typeof input.text !== "string") {
    return { receiptId: String(input?.receiptId ?? ""), published: false, delivered: false, reason: "bad_request" };
  }
  if (typeof deps.expectedTeam !== "string" || deps.expectedTeam.length === 0) {
    return { receiptId: input.receiptId, published: false, delivered: false, reason: "no_tenant" };
  }
  const sha = createHash("sha256").update(input.text, "utf8").digest("hex");
  const marked = await deps.store.markUsed(input.receiptId, { sha, team: deps.expectedTeam, issuer: deps.acceptIssuer ?? PROD_ISSUER, nowSec });
  if (!marked.ok) {
    return { receiptId: input.receiptId, published: false, delivered: false, reason: marked.reason };
  }
  // Exactly one caller reaches here for a given receipt. Deliver to the bound
  // channel the store returned, not to any caller value.
  const channel = marked.channel ?? "";
  try {
    const d = await deps.deliver(channel, input.text, input.receiptId);
    return { receiptId: input.receiptId, published: true, delivered: true, deliveryId: d.deliveryId };
  } catch {
    // Receipt is consumed (mark before POST, no auto-retry): CLEAR, not delivered.
    return { receiptId: input.receiptId, published: true, delivered: false, reason: "delivery_failed" };
  }
}
