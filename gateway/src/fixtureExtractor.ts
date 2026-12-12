// D5 harness Extractor (N4). Replays the exact-match Nova markings bundled in
// the fixture, keyed by trimmed clause/source text. Any text not in the fixture
// (an unknown draft, a reworded source) fails closed: it returns a clause with
// raw offsets -1, which the deterministic core rejects, so the draft HOLDs
// instead of the Lambda throwing. This is the deny-test stand-in for the live
// NovaExtractor; it is NOT the product. The core re-derives every cue, so even
// a correct replay is treated as an untrusted hint.

import { withRawOffsets } from "../../verifier/src/extractor.ts";
import type { Extractor, Extraction } from "../../verifier/src/extractor.ts";
import { loadD5Fixture } from "./d5Fixture.ts";

function failClosed(text: string): Extraction {
  return { clauses: [{ clauseId: "unknown", sentenceId: "s", text, start: -1, end: -1 }] };
}

export class FixtureExtractor implements Extractor {
  private readonly byText: Map<string, Extraction>;
  constructor(path: string | undefined) {
    this.byText = new Map(Object.entries(loadD5Fixture(path).extractions));
  }
  extractDraft(text: string): Extraction {
    return this.lookup(text);
  }
  extractSource(text: string): Extraction {
    return this.lookup(text);
  }
  private lookup(text: string): Extraction {
    const hit = this.byText.get(text.trim());
    return hit ? withRawOffsets(text, hit) : failClosed(text);
  }
}
