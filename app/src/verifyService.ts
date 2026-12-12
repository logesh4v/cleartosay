// The app's check: load one team's approved sources, get Nova markings, run the
// real deterministic verifier, and return the full result the screen renders.
//
// This is the author's CLEAR/HOLD preview. It is read-only: it mints no receipt
// (minting is the gateway's cts-check, reached only by Publish). The team is
// always the caller's own team id, loaded through the SourceStore, so the check
// runs against that team's approved sources and no other's.

import { verify } from "../../verifier/src/verify.ts";
import type { VerifyResult } from "../../verifier/src/types.ts";
import type { Extractor } from "../../verifier/src/extractor.ts";
import type { SourceStore } from "../../gateway/src/sourceStore.ts";
import type { AsyncExtractorSource } from "../../gateway/src/checkTool.ts";
import type { ExtractorPort } from "./extractorPort.ts";

function isAsyncSource(e: ExtractorPort): e is AsyncExtractorSource {
  return typeof (e as AsyncExtractorSource).prepare === "function";
}

export interface CheckRequest {
  orgId: string; // the caller's own team
  draft: string;
}

export interface CheckResult {
  result: VerifyResult;
  eventId: string;
  // (sourceId -> source text) for the team, so the screen can quote source lines
  sourceText: Record<string, string>;
}

// unknown_team mirrors cts-check: an unloadable team HOLDs rather than leaking
// another team's data.
export async function runCheck(
  req: CheckRequest,
  store: SourceStore,
  extractor: ExtractorPort,
): Promise<CheckResult | { error: "unknown_team" }> {
  const ctx = await store.loadTeam(req.orgId);
  if (!ctx) return { error: "unknown_team" };

  const ready: Extractor = isAsyncSource(extractor)
    ? await extractor.prepare([req.draft, ...ctx.sources.map((s) => s.text)])
    : extractor;

  const result = verify(
    { draft: req.draft, eventId: ctx.eventId, sources: ctx.sources, policy: ctx.policy },
    ready,
  );

  const sourceText: Record<string, string> = {};
  for (const s of ctx.sources) sourceText[s.sourceId] = s.text;
  return { result, eventId: ctx.eventId, sourceText };
}
