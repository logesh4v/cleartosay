// The live Nova implementation of the verifier's Extractor boundary, used by
// cts-check in the deployed Lambda. It is NOT built yet: the deterministic core
// treats Nova's clause segmentation and role spans as untrusted hints and
// re-derives every cue itself (see verifier/src/extractor.ts, pipeline.ts), so
// the model call is the only missing piece. Until it is built, constructing it
// throws, which keeps cts-check honest rather than silently returning a verdict
// over no markings. See GATEWAY-FIX-1.md "What the real SourceStore needs" for
// the matching list for Nova.

import type { Extractor, Extraction } from "../../verifier/src/extractor.ts";

export class NovaExtractor implements Extractor {
  extractDraft(_text: string, _eventId: string): Extraction {
    throw new Error("NovaExtractor not implemented: the live Nova markings call is not built yet");
  }
  extractSource(_text: string): Extraction {
    throw new Error("NovaExtractor not implemented: the live Nova markings call is not built yet");
  }
}
