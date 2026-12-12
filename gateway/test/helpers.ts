// Test helpers: build a CLEAR VerifyResult for a text and issue a real receipt
// through the verifier hook, so the tests exercise the actual issueReceipt path
// rather than a hand-rolled receipt.

import { createHash } from "node:crypto";
import { issueReceipt } from "../../verifier/src/receipt.ts";
import type { StoredReceipt, Issuer } from "../src/receiptStore.ts";
import type { VerifyResult, Verdict } from "../../verifier/src/types.ts";

export function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

// A minimal VerifyResult carrying a verdict and the draftHash of `text`.
export function resultFor(text: string, verdict: Verdict): VerifyResult {
  return {
    verdict,
    claims: [],
    versionId: "test-version-id",
    draftHash: sha256(text),
  };
}

export interface IssueArgs {
  team?: string;
  channel?: string;
  ttlSeconds?: number;
  now?: () => number; // epoch seconds
  issuer?: Issuer; // server-set issuer the minting function would write (default "prod")
}

// Issue a CLEAR receipt for `text`. Returns null if verdict is HOLD.
// The receipt carries issuer "prod" unless args.issuer says otherwise, as the
// production cts-check would write it (R4-B1).
export function clearReceipt(text: string, args: IssueArgs = {}): StoredReceipt | null {
  const r = issueReceipt(resultFor(text, "CLEAR"), {
    team: args.team ?? "team-madurai",
    channel: args.channel ?? "https://hooks.example.org/clear",
    ttlSeconds: args.ttlSeconds ?? 3600,
    now: args.now,
  });
  return r ? { ...r, issuer: args.issuer ?? "prod" } : null;
}

// A deliver mock that counts calls, for the "exactly once" assertion.
export function countingDeliver() {
  let calls = 0;
  const deliver = async (_channel: string, _text: string, receiptId: string) => {
    calls += 1;
    return { deliveryId: `d-${receiptId}-${calls}` };
  };
  return {
    deliver,
    get calls() {
      return calls;
    },
  };
}
