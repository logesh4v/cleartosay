// The live Nova implementation of the verifier's Extractor boundary, used by
// cts-check in the deployed Lambda (N4). Nova 2 Lite is called through the
// Bedrock Converse API via the Global cross-Region inference profile
// (global.amazon.nova-2-lite-v1:0) from Sydney. Its output is treated as
// UNTRUSTED hints: the deterministic core re-derives every cue, checks leftover
// words and owns all matching/conflict/coverage (verifier/src/pipeline.ts,
// verify.ts). This boundary only turns Nova's reply into clause/span structure;
// any parse failure or junk fails closed so the draft HOLDs.
//
// The verifier Extractor is synchronous, so a live model call cannot happen
// mid-run. NovaExtractor is therefore an AsyncExtractorSource: cts-check calls
// prepare([draft, ...sourceTexts]) once, which fetches markings for every text
// and returns a synchronous replay Extractor the verifier then drives.
//
// The @aws-sdk/client-bedrock-runtime import is dynamic and lives only inside
// the network call, so the pure-parser unit tests never load it; the build
// bundles the pinned version (R4-m2). Postgres stays a named seam for the Amplify step
// (postgresSourceStore.ts).

import { withRawOffsets } from "../../verifier/src/extractor.ts";
import type { Extractor, Extraction, ExtractedClause } from "../../verifier/src/extractor.ts";
import type { AsyncExtractorSource } from "./checkTool.ts";

export const NOVA_MODEL_ID = "global.amazon.nova-2-lite-v1:0";
export const NOVA_REGION = "ap-southeast-2";

export interface NovaOptions {
  region?: string;
  modelId?: string;
  // Override the model call (tests). Default calls Bedrock Converse.
  converse?: (text: string) => Promise<string>;
}

// Fail-closed extraction: one clause with raw offsets -1, which the core
// rejects, so the text HOLDs instead of the caller throwing on bad model output.
function failClosed(text: string): Extraction {
  return { clauses: [{ clauseId: "unknown", sentenceId: "s", text, start: -1, end: -1 }] };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// Pull the first balanced JSON object out of a model reply that may be wrapped
// in prose or a ```json fence. Returns null on any failure.
function extractJsonObject(modelText: string): Record<string, unknown> | null {
  const direct = tryParse(modelText);
  if (direct) return direct;
  const start = modelText.indexOf("{");
  const end = modelText.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  return tryParse(modelText.slice(start, end + 1));
}

function tryParse(s: string): Record<string, unknown> | null {
  try {
    const o = JSON.parse(s);
    return isObject(o) ? o : null;
  } catch {
    return null;
  }
}

// Span offset repair (APP-DEPLOY-1 gap 2). Live Nova 2 Lite gets the `surface`
// right but miscounts offsets on some numbers: for "Hall B has 120 seats." it
// returns value {start 11, end 19, surface "120 seats"} (one short), and for
// "1200" end 17 (two long). The core never searches for a surface, so this
// boundary maps a span to where its own claimed surface really sits in the
// clause text, and only when that place is unambiguous:
//   1. slice(start, end) === surface with both offsets inside the clause text:
//      kept as is (String.slice clamps an end past the text, so a span such as
//      date {17, 33} on a 32-character clause would otherwise pass here and
//      reach the core out of bounds; live "The meetup is on 23 January 2027");
//   2. the surface starts at `start`: end := start + surface.length;
//   3. the surface occurs exactly once in the clause text: moved there;
//   4. otherwise (absent, or repeated with a wrong start): left unchanged, so
//      the core rejects it as a role span and the text HOLDs.
// The surface itself is never changed, so the core still checks exactly the
// text Nova named: bounds, slice equality, token boundaries and non-overlap.
function repairSpan(clauseText: string, s: unknown): unknown {
  if (!isObject(s) || typeof s.surface !== "string" || s.surface.length === 0) return s;
  const surface = s.surface;
  const start = s.start;
  const inBounds = Number.isInteger(start) && Number.isInteger(s.end) && (start as number) >= 0 && (s.end as number) <= clauseText.length;
  if (inBounds && clauseText.slice(start as number, s.end as number) === surface) return s;
  if (Number.isInteger(start) && clauseText.startsWith(surface, start as number)) {
    return { ...s, end: (start as number) + surface.length };
  }
  const first = clauseText.indexOf(surface);
  if (first >= 0 && clauseText.indexOf(surface, first + 1) < 0) {
    return { ...s, start: first, end: first + surface.length };
  }
  return s;
}

// Context preposition (live, 2026-12-23). The prompt's examples put a
// condition's preposition inside its context span ("for students", "as
// speaker"), and Nova usually does, but on some calls it marks only "students"
// for the source "Entry is free for students." while marking "for students" in
// the draft. The core compares context phrases exactly, so a correct draft
// HOLDs. After the offset repair, a context span that sits right after one of
// these prepositions (only spaces between) is widened to start at it, when the
// preposition is not inside any other span of the clause. Widening only ever
// adds the literal preposition from the clause text: "with students" against
// "for students" still differs, and the core re-checks the new span (slice ==
// surface, token boundaries, overlap) like any other.
const CONTEXT_PREPOSITIONS = new Set(["for", "in", "at", "on", "with", "to", "from", "by", "as", "during", "until", "before", "after", "near", "inside", "outside", "within", "without", "under", "over", "per", "via"]);

type SpanLike = { start: number; end: number; surface: string };
const isSpan = (s: unknown): s is SpanLike =>
  isObject(s) && Number.isInteger(s.start) && Number.isInteger(s.end) && typeof s.surface === "string";

function widenContext(clauseText: string, span: unknown, others: SpanLike[]): unknown {
  if (!isSpan(span) || clauseText.slice(span.start, span.end) !== span.surface) return span;
  const m = /([\p{L}]+)(\s+)$/u.exec(clauseText.slice(0, span.start));
  if (!m || !CONTEXT_PREPOSITIONS.has(m[1].toLowerCase())) return span;
  const start = span.start - m[0].length;
  if (start > 0 && /[\p{L}\p{N}]/u.test(clauseText[start - 1])) return span;
  if (others.some((o) => o.start < span.start && start < o.end)) return span;
  return { ...span, start, surface: clauseText.slice(start, span.end) };
}

function repairSpans(clauseText: string, spans: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [role, v] of Object.entries(spans)) {
    out[role] = Array.isArray(v) ? v.map((x) => repairSpan(clauseText, x)) : repairSpan(clauseText, v);
  }
  if (Array.isArray(out.context)) {
    const all = Object.entries(out).flatMap(([, v]) => (Array.isArray(v) ? v : [v])).filter(isSpan);
    out.context = (out.context as unknown[]).map((c) => widenContext(clauseText, c, all.filter((o) => o !== c)));
  }
  return out;
}

// Turn Nova's reply into an Extraction. UNTRUSTED: reads ONLY the clause
// structural fields and never any verdict/hash/receipt/team field a model might
// smuggle in. Any missing/invalid shape fails closed. The core re-validates
// everything, so a wrong span only causes a HOLD, never a false CLEAR.
export function parseNovaExtraction(modelText: string, rawText: string): Extraction {
  const obj = extractJsonObject(modelText);
  if (!obj || !Array.isArray(obj.clauses) || obj.clauses.length === 0) return failClosed(rawText);
  const clauses: ExtractedClause[] = [];
  for (let i = 0; i < obj.clauses.length; i++) {
    const c = obj.clauses[i] as Record<string, unknown>;
    if (!isObject(c) || typeof c.text !== "string" || c.text.length === 0) return failClosed(rawText);
    const clause: ExtractedClause = {
      clauseId: typeof c.clauseId === "string" ? c.clauseId : `c${i}`,
      sentenceId: typeof c.sentenceId === "string" ? c.sentenceId : "s1",
      text: c.text,
    };
    if (c.frame !== undefined) clause.frame = c.frame as ExtractedClause["frame"];
    if (isObject(c.spans)) clause.spans = repairSpans(c.text, c.spans) as ExtractedClause["spans"];
    if (c.kindHint === "fact" || c.kindHint === "framing") clause.kindHint = c.kindHint;
    clauses.push(clause);
  }
  return withRawOffsets(rawText, { clauses });
}

// The Converse system + user prompt. The model returns clause segmentation and
// role spans as JSON; it is advisory, so the wording stays simple.
export function novaSystemPrompt(): string {
  return [
    "You segment a short announcement into clauses and label role spans for a downstream checker.",
    "Return ONLY JSON of the form {\"clauses\":[{\"clauseId\":\"c1\",\"sentenceId\":\"s1\",\"text\":\"<exact clause text>\",\"frame\":\"F1\",\"spans\":{\"subject\":{\"start\":0,\"end\":6,\"surface\":\"Hall B\"},\"relationVerb\":{...},\"value\":{...}}}]}.",
    "start and end are UTF-16 offsets into the clause text. surface is the exact substring. Do not add commentary, verdicts, or any other field.",
    // FR1: without the frame list Nova labelled every clause F1 with a `value`
    // span, so every date, status and topic list HOLDed. These are the frames
    // and roles the core reads (verifier/src/types.ts, extractor.ts RoleSpans);
    // the examples are the verifier's own CLEAR fixtures.
    "Frames: F1 subject verb value (number with unit): 'Hall B has 80 seats' -> subject 'Hall B', relationVerb 'has', value '80 seats'.",
    "F4 subject verb date: 'The meetup is on 13 March 2027' -> subject 'The meetup', relationVerb 'is on', date '13 March 2027'; 'Registration closes on 10 March 2027' -> subject 'Registration', relationVerb 'closes', date '10 March 2027'.",
    "F6 subject verb object [as role]: 'Asha replaced Meena as speaker' -> subject 'Asha', relationVerb 'replaced', object 'Meena', context ['as speaker'].",
    "F9 subject is status: 'Entry is free for students' -> subject 'Entry', status 'free', context ['for students'] (no relationVerb).",
    "F10 enumeration: 'The talks cover Kiro and Bedrock' -> subject 'The talks', relationVerb 'cover', topics ['Kiro', 'Bedrock'].",
    "topics and context are arrays of spans. Use a date span (never value) for a date or time, and a status span for words like free, open, closed, full, cancelled.",
  ].join(" ");
}

export class NovaExtractor implements AsyncExtractorSource {
  private readonly region: string;
  private readonly modelId: string;
  private readonly converse: (text: string) => Promise<string>;

  constructor(opts: NovaOptions = {}) {
    this.region = opts.region ?? NOVA_REGION;
    this.modelId = opts.modelId ?? NOVA_MODEL_ID;
    this.converse = opts.converse ?? ((text) => this.bedrockConverse(text));
  }

  // Fetch markings for every distinct text once, then hand the verifier a
  // synchronous replay Extractor. A text the model failed on replays its
  // fail-closed extraction, so that text HOLDs. The calls are independent, so
  // they run concurrently: a Check with five sources waits for the slowest of
  // six calls instead of all six in a row. The first occurrence of a text
  // (by trimmed value) is the one marked, as before.
  async prepare(texts: string[]): Promise<Extractor> {
    const byText = new Map<string, Extraction>();
    const distinct: string[] = [];
    const seen = new Set<string>();
    for (const t of texts) {
      const k = t.trim();
      if (seen.has(k)) continue;
      seen.add(k);
      distinct.push(t);
    }
    const replies = await Promise.all(
      distinct.map(async (t) => {
        try {
          return await this.converse(t);
        } catch {
          return "";
        }
      }),
    );
    distinct.forEach((t, i) => byText.set(t.trim(), parseNovaExtraction(replies[i], t)));
    const lookup = (text: string): Extraction => {
      const hit = byText.get(text.trim());
      return hit ? withRawOffsets(text, hit) : failClosed(text);
    };
    return { extractDraft: lookup, extractSource: lookup };
  }

  // The single Bedrock Converse call. @aws-sdk/client-bedrock-runtime is pinned
  // in package-lock.json and bundled into dist/handlers.mjs (R4-m2); the
  // dynamic import keeps it out of the pure-parser unit tests.
  private async bedrockConverse(text: string): Promise<string> {
    const { BedrockRuntimeClient, ConverseCommand } = await import("@aws-sdk/client-bedrock-runtime");
    const client = new BedrockRuntimeClient({ region: this.region });
    const out = await client.send(
      new ConverseCommand({
        modelId: this.modelId,
        system: [{ text: novaSystemPrompt() }],
        messages: [{ role: "user", content: [{ text }] }],
        inferenceConfig: { temperature: 0, maxTokens: 2000 },
      }),
    );
    const parts = out.output?.message?.content ?? [];
    return parts.map((p) => (typeof p.text === "string" ? p.text : "")).join("");
  }
}
