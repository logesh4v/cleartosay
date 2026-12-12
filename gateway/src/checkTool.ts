// cts-check - the ONE place a receipt is created (B1). It is handed only the
// draft text. The tenant (team) is the SERVER-configured CTS_TEAM, never a
// caller input (N5): the caller cannot select another team's approved data or
// mint a receipt for it. cts-check loads that team's approved sources, policy,
// channel and TTL itself (SourceStore), gets the Nova markings itself (the
// injected Extractor), runs the real deterministic verifier (verify.ts), and
// ONLY on a CLEAR verdict issues one receipt and persists it. No caller passes
// a verdict, a hash, markings, a team or a channel in as trusted input: the
// verdict comes from the verifier over server-loaded sources, the hash is the
// verifier's own draftHash, and the team/channel come from the SourceStore.
// Among the prepared workload roles only cts-check-role (and the disposable
// cts-check-d5-role during D5) holds dynamodb:PutItem, so this function is the
// only application code path that mints a receipt. Account administrators can
// also write the table or change IAM; they are trusted and outside the
// application threat model (R3-m1).

import { verify } from "../../verifier/src/verify.ts";
import { issueReceipt } from "../../verifier/src/receipt.ts";
import type { Extractor } from "../../verifier/src/extractor.ts";
import type { SourceStore } from "./sourceStore.ts";
import type { ReceiptStore, Issuer } from "./receiptStore.ts";
import { isIssuer } from "./receiptStore.ts";

export interface CheckInputPublic {
  draft: string; // the ONLY caller-supplied value: the exact text to check
}

// The live Nova boundary must fetch its markings asynchronously, which the
// synchronous verifier Extractor cannot do mid-run. Such a source exposes
// prepare(texts): it is handed the draft plus every source text up front and
// returns a synchronous Extractor the verifier then replays. A ready Extractor
// (the fixture replay or a test stub) has no prepare and is used directly.
// Either way the deterministic core re-derives every cue, so the markings are
// untrusted hints.
export interface AsyncExtractorSource {
  prepare(texts: string[]): Promise<Extractor>;
}

export interface CheckDeps {
  sourceStore: SourceStore;
  extractor: Extractor | AsyncExtractorSource; // the Nova boundary
  receiptStore: ReceiptStore; // among workload roles only cts-check(-d5)-role can PutItem here
  team: string; // the server-configured tenant (CTS_TEAM); never a caller input
  // R4-B1: the minting function's own identity, compiled into its bundle
  // (handlers.ts "prod", handlersD5.ts "d5"). Never a caller input or env value.
  issuer: Issuer;
  now?: () => number; // epoch seconds, injectable for tests
}

export type CheckVerdict = "CLEAR" | "HOLD";

export interface CheckOutput {
  verdict: CheckVerdict;
  receiptId?: string; // present only on CLEAR
  reason?: string; // HOLD reason (verifier reason, unknown_team, bad_request)
}

function isAsyncSource(e: Extractor | AsyncExtractorSource): e is AsyncExtractorSource {
  return typeof (e as AsyncExtractorSource).prepare === "function";
}

export async function checkDraft(input: CheckInputPublic, deps: CheckDeps): Promise<CheckOutput> {
  if (!input || typeof input.draft !== "string") {
    return { verdict: "HOLD", reason: "bad_request" };
  }
  if (typeof deps.team !== "string" || deps.team.length === 0) {
    return { verdict: "HOLD", reason: "no_tenant" };
  }
  if (!isIssuer(deps.issuer)) {
    return { verdict: "HOLD", reason: "no_issuer" };
  }
  const ctx = await deps.sourceStore.loadTeam(deps.team);
  if (!ctx) return { verdict: "HOLD", reason: "unknown_team" };

  // Resolve the synchronous Extractor the verifier needs. For the live Nova
  // source, fetch markings for the draft and every source text first.
  const extractor = isAsyncSource(deps.extractor)
    ? await deps.extractor.prepare([input.draft, ...ctx.sources.map((s) => s.text)])
    : deps.extractor;

  // Run the real verifier over the team's server-loaded sources. The caller
  // cannot supply or influence the verdict, the hash or the team.
  const result = verify(
    { draft: input.draft, eventId: ctx.eventId, sources: ctx.sources, policy: ctx.policy },
    extractor,
  );
  if (result.verdict !== "CLEAR") {
    return { verdict: "HOLD", reason: result.reason };
  }

  // CLEAR: mint one receipt bound to the verifier's own draftHash and the
  // team's own channel, and persist it. issueReceipt returns null for any
  // non-CLEAR verdict, a second guard against minting for unchecked text.
  const receipt = issueReceipt(result, {
    team: deps.team,
    channel: ctx.channel,
    ttlSeconds: ctx.ttlSeconds,
    now: deps.now,
  });
  if (!receipt) return { verdict: "HOLD", reason: result.reason };
  // The issuer comes only from deps (the minting bundle's constant), never from
  // input: the caller supplies nothing but the draft (R4-B1).
  await deps.receiptStore.put({ ...receipt, issuer: deps.issuer });
  return { verdict: "CLEAR", receiptId: receipt.receiptId };
}
