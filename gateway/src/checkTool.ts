// cts-check - the ONE place a receipt is created (B1). It is handed only the
// draft and the team id. It loads that team's approved sources, policy, channel
// and TTL itself (SourceStore), gets the Nova markings itself (the injected
// Extractor), runs the real deterministic verifier (verify.ts), and ONLY on a
// CLEAR verdict issues one receipt and persists it. No caller passes a verdict,
// a hash, markings or a channel in as trusted input: the verdict comes from the
// verifier over server-loaded sources, the hash is the verifier's own draftHash,
// and the team/channel come from the SourceStore. Only cts-check's execution
// role holds dynamodb:PutItem, so this function is the sole receipt-minting path.

import { verify } from "../../verifier/src/verify.ts";
import { issueReceipt } from "../../verifier/src/receipt.ts";
import type { Extractor } from "../../verifier/src/extractor.ts";
import type { SourceStore } from "./sourceStore.ts";
import type { ReceiptStore } from "./receiptStore.ts";

export interface CheckInputPublic {
  draft: string; // the exact text to check and, on CLEAR, publish later
  team: string; // the tenant; everything else is loaded server-side from it
}

export interface CheckDeps {
  sourceStore: SourceStore;
  extractor: Extractor; // the Nova boundary (StubExtractor in tests, Nova in prod)
  receiptStore: ReceiptStore; // only cts-check's role can PutItem here
  now?: () => number; // epoch seconds, injectable for tests
}

export type CheckVerdict = "CLEAR" | "HOLD";

export interface CheckOutput {
  verdict: CheckVerdict;
  receiptId?: string; // present only on CLEAR
  reason?: string; // HOLD reason (verifier reason, unknown_team, bad_request)
}

export async function checkDraft(input: CheckInputPublic, deps: CheckDeps): Promise<CheckOutput> {
  if (!input || typeof input.draft !== "string" || typeof input.team !== "string" || input.team.length === 0) {
    return { verdict: "HOLD", reason: "bad_request" };
  }
  const ctx = await deps.sourceStore.loadTeam(input.team);
  if (!ctx) return { verdict: "HOLD", reason: "unknown_team" };

  // Run the real verifier over the team's server-loaded sources. The caller
  // cannot supply or influence the verdict or the hash.
  const result = verify(
    { draft: input.draft, eventId: ctx.eventId, sources: ctx.sources, policy: ctx.policy },
    deps.extractor,
  );
  if (result.verdict !== "CLEAR") {
    return { verdict: "HOLD", reason: result.reason };
  }

  // CLEAR: mint one receipt bound to the verifier's own draftHash and the
  // team's own channel, and persist it. issueReceipt returns null for any
  // non-CLEAR verdict, a second guard against minting for unchecked text.
  const receipt = issueReceipt(result, {
    team: input.team,
    channel: ctx.channel,
    ttlSeconds: ctx.ttlSeconds,
    now: deps.now,
  });
  if (!receipt) return { verdict: "HOLD", reason: result.reason };
  await deps.receiptStore.put(receipt);
  return { verdict: "CLEAR", receiptId: receipt.receiptId };
}
