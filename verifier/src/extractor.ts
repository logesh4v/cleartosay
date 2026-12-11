// The Nova boundary. The live Nova call implements Extractor later; the offline
// core uses StubExtractor, which replays checked-in fixture JSON (the clause
// segmentation and role spans Nova would return). The deterministic core does
// NOT trust these: it re-derives every cue, checks leftover words, and owns all
// matching/conflict/coverage (see pipeline.ts, verify.ts).

import type { Frame } from "./types.ts";

// An identity-bearing role span (REDTEAM4 P0). start/end are UTF-16 offsets
// into the OWNING clause's text (end exclusive); surface is the exact text
// Nova claims sits there. The core checks bounds, case-sensitive slice
// equality, whole-token boundaries and pairwise non-overlap. It never searches
// for a surface and never deduplicates equal surfaces.
export interface Span {
  start: number;
  end: number;
  surface: string;
}

// The only role set the core reads. "implied" is legal for the subject alone
// and only ever resolves to THIS_EVENT.
export interface RoleSpans {
  subject?: Span | "implied";
  relationVerb?: Span;
  object?: Span;
  recipient?: Span;
  value?: Span;
  date?: Span;
  link?: Span;
  status?: Span;
  topics?: Span[];
  context?: Span[];
}

// Legacy string roles. Fixture builders still write these; the core IGNORES
// them (a test stub turns them into spans, see test/build.ts).
export interface Roles {
  subject?: string;
  relationVerb?: string;
  object?: string;
  recipient?: string;
  value?: string; // surface for number[+unit] or money
  date?: string; // surface for a date/time
  link?: string;
  status?: string; // surface for a STATUS adjective (free, open, cancelled...)
  topics?: string[];
  context?: string[]; // "for students", "at Hall B"
}

export type Connector = ";" | ":" | "-" | "and" | "but" | "or" | "while" | "whereas" | null;

export interface ExtractedClause {
  clauseId: string;
  // Raw-text provenance (REDTEAM5 invariant 1): UTF-16 offsets of this clause
  // in the RAW draft/source string handed to the extractor (end exclusive).
  // The core slices the raw text itself and requires exact equality with
  // `text`, in order, tiling every raw sentence. Missing or wrong => HOLD.
  start?: number;
  end?: number;
  sentenceId: string; // ignored: the core derives sentence identity from raw text
  text: string; // the raw clause text; code re-scans it
  connector?: Connector; // ignored: the core derives the connector from raw text
  kindHint?: "fact" | "framing"; // Nova's guess; code decides the real kind
  frame?: Frame;
  spans?: RoleSpans; // the only roles the core reads
  roles?: Roles; // legacy, ignored by the core
  sourceFactHint?: string; // ignored by the matcher (a hint only)
  // Set ONLY by the core's raw-text classification (bindProvenance): the raw
  // sentence is quoted or interrogative, so the clause HOLDs. Any value an
  // extractor sends is discarded and re-derived.
  rawHold?: "quotation" | "question";
  // Set ONLY by bindProvenance: the clause follows a source "Heading:" in its
  // sentence, so a lower-case first word is normal writing (REDTEAM16). Any
  // extractor value is overwritten.
  headed?: boolean;
}

export interface Extraction {
  clauses: ExtractedClause[];
}

export interface Extractor {
  extractDraft(text: string, eventId: string): Extraction;
  extractSource(text: string): Extraction;
}

// Replays a map keyed by exact clause/source text. Faithful stand-in for Nova.
export class StubExtractor implements Extractor {
  private byText: Map<string, Extraction>;
  constructor(table: Record<string, Extraction>) {
    this.byText = new Map(Object.entries(table));
  }
  extractDraft(text: string): Extraction {
    return this.lookup(text);
  }
  extractSource(text: string): Extraction {
    return this.lookup(text);
  }
  private lookup(text: string): Extraction {
    const hit = this.byText.get(text.trim());
    if (!hit) throw new Error(`StubExtractor: no proposal for text:\n${text}`);
    return withRawOffsets(text, hit);
  }
}

// Test-double stand-in for the offsets a span-returning model emits. A clause
// that already carries start/end keeps them untouched. Otherwise each clause
// takes the first exact (case-sensitive) occurrence of its text at or after
// the previous clause's end, the way an honest model points at what it read.
// A clause whose text is not in the raw string (reworded, fabricated,
// substituted) gets -1/-1, which the core rejects. Fixtures are never mutated:
// one fixture extraction is often replayed against different raw texts.
export function withRawOffsets(raw: string, ex: Extraction): Extraction {
  if (!ex || !Array.isArray(ex.clauses)) return ex;
  let cursor = 0;
  const clauses = ex.clauses.map((c) => {
    if (Number.isInteger(c.start) && Number.isInteger(c.end)) {
      cursor = Math.max(cursor, c.end!);
      return { ...c };
    }
    const t = typeof c.text === "string" ? c.text : "";
    const i = t ? raw.indexOf(t, cursor) : -1;
    if (i < 0) return { ...c, start: -1, end: -1 };
    cursor = i + t.length;
    return { ...c, start: i, end: i + t.length };
  });
  return { ...ex, clauses };
}
