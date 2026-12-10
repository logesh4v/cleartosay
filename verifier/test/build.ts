// Compact builders for Nova-stub extractions and test cases. Test-only.

import type { Extraction, ExtractedClause, Roles, Connector, RoleSpans, Span } from "../src/extractor.ts";
import { RELATIONS } from "../src/tables.ts";
import type { Frame } from "../src/types.ts";
import { StubExtractor } from "../src/extractor.ts";
import type { Policy } from "../src/pipeline.ts";
import { IMPLIED_SUBJECT_FRAMES } from "../src/pipeline.ts";
import { verify } from "../src/verify.ts";
import type { SourceInput } from "../src/verify.ts";

// ---------------------------------------------------------------------------
// Nova stand-in for span proposals. Fixtures state roles as strings; this turns
// each string into the offset span a span-returning model would emit, the
// naive way: each role independently takes the FIRST case-insensitive
// whole-token occurrence in the clause, keeping the fixture string as the
// claimed surface. It never dedupes, never repairs a surface and never avoids
// a collision, so a fixture that claims a word twice, a word that is absent,
// a part-word or a wrong-case surface reaches the core as a bad span and the
// core must HOLD. Two narrow translations a real model makes are kept: a verb
// label given as a lemma ("opens" over "open") takes the first present surface
// form of the SAME relation id, and a generic event subject ("the event") not
// literally present, or only present inside another role, is "implied".
// ---------------------------------------------------------------------------
const WORD = /[\p{L}\p{N}]/u;
function findToken(text: string, s: string): number {
  const ls = s.toLowerCase();
  if (!ls) return -1;
  for (let i = 0; i + s.length <= text.length; i++) {
    if (text.slice(i, i + s.length).toLowerCase() !== ls) continue;
    if (WORD.test(s[0]) && i > 0 && WORD.test(text[i - 1])) continue;
    const j = i + s.length;
    if (WORD.test(s[s.length - 1]) && j < text.length && WORD.test(text[j])) continue;
    return i;
  }
  return -1;
}
function spanFor(text: string, s: string): Span {
  const i = findToken(text, s);
  return i < 0 ? { start: -1, end: -1, surface: s } : { start: i, end: i + s.length, surface: s };
}
const EVENT_SUBJECTS = new Set(["the event", "this event", "the meetup", "our meetup", "the session", "the workshop", "the conference"]);
export function spansFromRoles(text: string, roles: Roles, frame?: Frame): RoleSpans {
  const sp: RoleSpans = {};
  // A fixture that names no subject on a frame whose schema has an implied
  // event subject (F4/F5/F11/F12: "Join us at Hall B", "Sold out") gets the
  // explicit "implied" marker a span model emits for such a frame. On any
  // other frame the subject stays absent and the core HOLDs (REDTEAM5 inv 2).
  if (roles.subject === undefined && frame && IMPLIED_SUBJECT_FRAMES.has(frame)) sp.subject = "implied";
  if (roles.relationVerb !== undefined) {
    let v = spanFor(text, roles.relationVerb);
    if (v.start < 0) {
      const rel = RELATIONS.find((r) => r.synonyms.includes(roles.relationVerb!.toLowerCase()) || r.converseSynonyms?.includes(roles.relationVerb!.toLowerCase()));
      for (const form of [...(rel?.synonyms ?? []), ...(rel?.converseSynonyms ?? [])].sort((a, b) => b.length - a.length)) {
        const alt = spanFor(text, form);
        if (alt.start >= 0) { v = { ...alt, surface: text.slice(alt.start, alt.end) }; break; }
      }
    }
    // no surface form of that relation is in the clause: a span model returns
    // no verb span (the core then types the relation from the frame or HOLDs)
    if (v.start >= 0) sp.relationVerb = v;
  }
  for (const k of ["object", "recipient", "value", "date", "link", "status"] as const) {
    if (roles[k] !== undefined) sp[k] = spanFor(text, roles[k]!);
  }
  if (roles.topics !== undefined) sp.topics = roles.topics.map((t) => spanFor(text, t));
  if (roles.context !== undefined) sp.context = roles.context.map((t) => spanFor(text, t));
  if (roles.subject !== undefined) {
    const s = spanFor(text, roles.subject);
    const others = [sp.relationVerb, sp.object, sp.value, sp.date, sp.link, sp.status, ...(sp.topics ?? []), ...(sp.context ?? [])]
      .filter((x): x is Span => !!x && x.start >= 0);
    const collides = s.start >= 0 && others.some((o) => s.start < o.end && o.start < s.end);
    if ((s.start < 0 || collides) && EVENT_SUBJECTS.has(roles.subject.toLowerCase())) sp.subject = "implied";
    else sp.subject = s;
    // a reflexive recipient names the subject itself: same span
    if (roles.recipient !== undefined && roles.recipient.toLowerCase() === roles.subject.toLowerCase() && typeof sp.subject === "object") {
      sp.recipient = { ...sp.subject, surface: roles.recipient };
    }
  }
  return sp;
}

let gid = 0;
export function cl(text: string, frame: Frame, roles: Roles, connector: Connector = null, sentenceId = "s1"): ExtractedClause {
  return { clauseId: `c${++gid}`, sentenceId, text, frame, spans: spansFromRoles(text, roles, frame), connector };
}
export function framing(text: string, sentenceId = "s1"): ExtractedClause {
  return { clauseId: `c${++gid}`, sentenceId, text, kindHint: "framing" };
}
export function ex(...clauses: ExtractedClause[]): Extraction {
  return { clauses };
}

export interface SrcSpec {
  sourceId: string;
  eventId: string;
  approvedAt: string;
  retired?: boolean;
  text: string;
  ex: Extraction;
  lifecycle?: "active" | "correction";
  supersedes?: string[];
}

export interface Case {
  id: string;
  group: "named" | "adversarial" | "clear";
  expect: "CLEAR" | "HOLD";
  reason?: string;
  eventId: string;
  draftText: string;
  draftEx: Extraction;
  sources: SrcSpec[];
  policy?: Policy;
}

const BASE_ALIASES: Record<string, string[]> = {
  "hall a": ["hall a"], "hall b": ["hall b"], "hall c": ["hall c"],
  asha: ["asha"], meena: ["meena"], kiro: ["kiro"], bedrock: ["bedrock"],
  "acme cloud": ["acme cloud"], acme: ["acme cloud"],
  venue: ["venue"], room: ["room"],
};

export function defaultPolicy(extra?: Partial<Policy>): Policy {
  return {
    aliases: { ...BASE_ALIASES, ...(extra?.aliases ?? {}) },
    orgWide: ["acme cloud", ...(extra?.orgWide ?? [])],
    // no default hashtag list: a test that wants one must pass it explicitly
    ...(extra?.hashtags ? { hashtags: extra.hashtags } : {}),
  };
}

export function runCase(c: Case) {
  const table: Record<string, Extraction> = { [c.draftText.trim()]: c.draftEx };
  for (const s of c.sources) table[s.text.trim()] = s.ex;
  const extractor = new StubExtractor(table);
  const sources: SourceInput[] = c.sources.map((s) => ({
    sourceId: s.sourceId, eventId: s.eventId, approvedAt: s.approvedAt, retired: s.retired, text: s.text,
    lifecycle: s.lifecycle, supersedes: s.supersedes,
  }));
  return verify({ draft: c.draftText, eventId: c.eventId, sources, policy: c.policy ?? defaultPolicy() }, extractor);
}
