// The two gateway tool Lambda handlers (get_verification, publish_post), wired
// once and shared by the production bundle (handlers.ts: cts-verify and
// cts-publish) and the disposable D5 bundle (handlersToolsD5.ts: cts-verify-d5
// and cts-publish-d5). Each bundle passes its own compiled-in issuer and table
// (R4-B1); nothing here reads which issuer to accept from the event or env.

import { getVerification, publishPost } from "./tools.ts";
import { parseVerifyEvent, parsePublishEvent } from "./events.ts";
import { makeHttpsDeliver } from "./webhookClient.ts";
import type { ReceiptStore, Issuer } from "./receiptStore.ts";

// One JSON line per call so D5 evidence can be found by receipt id in
// CloudWatch Logs (R3-M3). Lambda prefixes each line with its request id. Only
// ids and outcome are logged: never the draft text, sources or headers.
export function logOutcome(event: string, receiptId: string | undefined, outcome: string, reason?: string): void {
  console.log(JSON.stringify({ event, receiptId: receiptId ?? null, outcome, reason: reason ?? null }));
}

export interface ToolHandlerConfig {
  store: ReceiptStore;
  team: string; // server-side tenant (CTS_TEAM)
  issuer: Issuer; // compiled into the calling bundle, never from env or input
  allowlist: string[]; // webhook host allow-list (admin-set env)
  region: string;
}

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

export function makeToolHandlers(cfg: ToolHandlerConfig) {
  const deliver = makeHttpsDeliver({ allowlist: cfg.allowlist, region: cfg.region });
  // cts-verify: returns { receiptId, verdict, reason? }. verdict is the literal
  // the temporal policy correlates on (output.verdict == "CLEAR").
  async function verifyHandler(event: unknown): Promise<unknown> {
    const { receiptId } = parseVerifyEvent(event);
    const out = await getVerification({ receiptId }, cfg.store, nowSec(), cfg.team, cfg.issuer);
    logOutcome("verify", receiptId, out.verdict, out.reason);
    return out;
  }
  async function publishHandler(event: unknown): Promise<unknown> {
    const { receiptId, text } = parsePublishEvent(event);
    const out = await publishPost(
      { receiptId, text },
      { store: cfg.store, deliver, expectedTeam: cfg.team, acceptIssuer: cfg.issuer, now: nowSec },
    );
    logOutcome("publish", receiptId, out.published ? (out.delivered ? "delivered" : "published_not_delivered") : "refused", out.reason);
    return out;
  }
  return { verifyHandler, publishHandler };
}

export function allowlistFromEnv(): string[] {
  return (process.env.CTS_WEBHOOK_ALLOWLIST ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}
