// The Nova boundary. The live Nova call implements Extractor later; the offline
// core uses StubExtractor, which replays checked-in fixture JSON (the clause
// segmentation and role spans Nova would return). The deterministic core does
// NOT trust these: it re-derives every cue, checks leftover words, and owns all
// matching/conflict/coverage (see pipeline.ts, verify.ts).

import type { Frame } from "./types.ts";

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
  sentenceId: string;
  text: string; // the raw clause text; code re-scans it
  connector?: Connector; // how this clause joined its left sibling in the sentence
  kindHint?: "fact" | "framing"; // Nova's guess; code decides the real kind
  frame?: Frame;
  roles?: Roles;
  sourceFactHint?: string; // ignored by the matcher (a hint only)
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
    return hit;
  }
}
