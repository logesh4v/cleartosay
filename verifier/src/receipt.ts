// ClearToSay CLEAR receipt - the one hook the verifier adds for the publish
// gateway. Pure and deterministic apart from the crypto-random id; no AWS, no
// network, no state. The gateway layer persists and consumes the receipt.
// Receipt shape per DECISION-GENERIC.md section 7.3 (random per-decision id,
// text SHA-256 kept as a separate non-key field) and the Gateway-prep brief.

import { randomBytes } from "node:crypto";
import type { VerifyResult } from "./types.ts";

export interface Receipt {
  // 256-bit crypto-random id. NOT derived from the text: the policy only ever
  // compares it for equality, and code binds it to exactly one text via
  // textSha256. Two identical CLEAR texts get two different receipts.
  receiptId: string;
  // SHA-256 of the exact CLEAR text (VerifyResult.draftHash). The publish tool
  // re-hashes the text being published and refuses on any mismatch.
  textSha256: string;
  team: string; // org / team id the CLEAR belongs to
  channel: string; // the one destination channel this receipt authorises
  expiresAt: number; // epoch seconds; after this the receipt is dead
  used: boolean; // single-use flag, false at issue, set true atomically on publish
  createdAt: number; // epoch seconds
}

export interface IssueOptions {
  team: string;
  channel: string;
  ttlSeconds: number; // receipt lifetime from now
  now?: () => number; // epoch seconds, injectable for tests
}

// On CLEAR, issue exactly one receipt. Returns null for any non-CLEAR verdict,
// so a HOLD can never produce a publishable receipt. Throws only on caller
// misuse (missing team/channel or a non-positive ttl), never for a HOLD.
export function issueReceipt(result: VerifyResult, opts: IssueOptions): Receipt | null {
  if (result.verdict !== "CLEAR") return null;
  if (!opts.team || !opts.channel) {
    throw new Error("issueReceipt: team and channel are required");
  }
  if (!Number.isFinite(opts.ttlSeconds) || opts.ttlSeconds <= 0) {
    throw new Error("issueReceipt: ttlSeconds must be a positive number of seconds");
  }
  const now = Math.floor(opts.now ? opts.now() : Date.now() / 1000);
  return {
    receiptId: randomBytes(32).toString("hex"),
    textSha256: result.draftHash,
    team: opts.team,
    channel: opts.channel,
    expiresAt: now + Math.floor(opts.ttlSeconds),
    used: false,
    createdAt: now,
  };
}
