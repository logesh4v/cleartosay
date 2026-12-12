// The Nova boundary, behind one interface. The live path is the gateway's
// NovaExtractor (Bedrock Converse, Nova 2 Lite, Sydney); the test/offline path
// is a local fixture extractor that replays checked-in clause markings. Either
// way the deterministic core re-derives every cue and owns the verdict, so the
// markings are untrusted hints.
//
// An ExtractorPort is either a ready synchronous Extractor (the fixture) or an
// AsyncExtractorSource that must prepare(texts) first (NovaExtractor). The
// verify service (verifyService.ts) handles both, the same way gateway
// cts-check does.

import { withRawOffsets } from "../../verifier/src/extractor.ts";
import type { Extractor, Extraction } from "../../verifier/src/extractor.ts";
import type { AsyncExtractorSource } from "../../gateway/src/checkTool.ts";
import { NovaExtractor } from "../../gateway/src/novaExtractor.ts";
import type { NovaOptions } from "../../gateway/src/novaExtractor.ts";

export type ExtractorPort = Extractor | AsyncExtractorSource;

// Replays markings keyed by exact (trimmed) clause/source text. Any text not in
// the table fails closed: a clause with raw offsets -1, which the core rejects,
// so that text HOLDs rather than throwing. Same fail-closed shape as the
// gateway FixtureExtractor; it is the deny-safe stand-in for Nova, never the
// product.
export class FixtureExtractor implements Extractor {
  private readonly byText: Map<string, Extraction>;
  constructor(table: Record<string, Extraction>) {
    this.byText = new Map(Object.entries(table).map(([k, v]) => [k.trim(), v]));
  }
  extractDraft(text: string): Extraction {
    return this.lookup(text);
  }
  extractSource(text: string): Extraction {
    return this.lookup(text);
  }
  private lookup(text: string): Extraction {
    const hit = this.byText.get(text.trim());
    return hit
      ? withRawOffsets(text, hit)
      : { clauses: [{ clauseId: "unknown", sentenceId: "s", text, start: -1, end: -1 }] };
  }
}

export type ExtractorMode =
  | { mode: "fixture"; table: Record<string, Extraction> }
  | { mode: "live"; nova?: NovaOptions };

// One place that decides which Nova boundary the app uses. Tests pass
// mode:"fixture"; the deployed server passes mode:"live".
export function createExtractor(opts: ExtractorMode): ExtractorPort {
  if (opts.mode === "fixture") return new FixtureExtractor(opts.table);
  return new NovaExtractor(opts.nova ?? {});
}
