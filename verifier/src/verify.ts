// Matching, conflict, supersession, containment and the coverage gate.
// Deterministic. No model, no AWS, no network.

import { randomBytes, createHash } from "node:crypto";
import type { Slots, SourceFact, VerifyResult, ClaimResult, DatePart } from "./types.ts";
import type { Extractor } from "./extractor.ts";
import { typeExtraction, relationDef } from "./pipeline.ts";
import type { Policy } from "./pipeline.ts";

export interface SourceInput {
  sourceId: string;
  eventId: string;
  approvedAt: string; // ISO; newer supersedes
  retired?: boolean;
  text: string;
}

export interface CheckInput {
  draft: string;
  eventId: string;
  sources: SourceInput[];
  policy: Policy;
}

function setEq(a: string[] = [], b: string[] = []): boolean {
  if (a.length !== b.length) return false;
  const bs = new Set(b);
  return a.every((x) => bs.has(x));
}
function authEq(a: Slots["authority"] = [], b: Slots["authority"] = []): boolean {
  const k = (t: { tag: string; target: string }) => `${t.tag}:${t.target}`;
  return setEq((a ?? []).map(k), (b ?? []).map(k));
}
function selfAuthority(s: Slots): string {
  return (s.authority ?? []).filter((t) => t.target === "self").map((t) => t.tag).sort().join(",");
}

function datesDiffer(a: DatePart | null | undefined, b: DatePart | null | undefined): boolean {
  if (!a && !b) return false;
  if (!a || !b) return true;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)] as (keyof DatePart)[]);
  for (const k of keys) if (a[k] !== b[k]) return true;
  return false;
}

interface Interval { lo: number; hi: number; loOpen: boolean; hiOpen: boolean; }
const NEG_INF = -Infinity, POS_INF = Infinity;
function intervalOf(s: Slots): Interval | null {
  if (s.number === null || s.number === undefined) return null;
  const n = s.number;
  switch (s.comparator) {
    case "GT": return { lo: n, hi: POS_INF, loOpen: true, hiOpen: true };
    case "GE": return { lo: n, hi: POS_INF, loOpen: false, hiOpen: true };
    case "LT": return { lo: NEG_INF, hi: n, loOpen: true, hiOpen: true };
    case "LE": return { lo: NEG_INF, hi: n, loOpen: true, hiOpen: false };
    case "RANGE": return { lo: n, hi: s.numberHigh ?? n, loOpen: false, hiOpen: false };
    // APPROX / NEAR_BELOW: treated as the point n for conflict.
    // shortcut: no band width defined, upgrade when the corpus needs fuzzy bands.
    default: return { lo: n, hi: n, loOpen: false, hiOpen: false };
  }
}
function overlaps(a: Interval, b: Interval): boolean {
  const lo = Math.max(a.lo, b.lo);
  const hi = Math.min(a.hi, b.hi);
  if (lo > hi) return false;
  if (lo === hi) {
    const loOpen = (a.lo === lo && a.loOpen) || (b.lo === lo && b.loOpen);
    const hiOpen = (a.hi === hi && a.hiOpen) || (b.hi === hi && b.hiOpen);
    return !(loOpen || hiOpen);
  }
  return true;
}

function scheduled(relation: string): boolean {
  return !!relationDef(relation)?.scheduled;
}
function foldTense(s: Slots): string {
  if (scheduled(s.relation) && (s.tense === "PRESENT" || s.tense === "FUTURE")) return "NONPAST";
  return s.tense ?? "PRESENT";
}

function subjectMatch(a: Slots, b: Slots): boolean {
  if (a.subject !== b.subject) return false;
  return a.eventId === b.eventId || a.eventId === "ORG_WIDE" || b.eventId === "ORG_WIDE";
}

// Named slot differences between a draft claim and a source fact (same subject+relation).
function diffSlots(d: Slots, f: Slots): string[] {
  const diffs: string[] = [];
  if ((d.unit ?? null) !== (f.unit ?? null)) diffs.push("unit");
  if ((d.number ?? null) !== (f.number ?? null)) diffs.push("number");
  if ((d.comparator ?? "EQ") !== (f.comparator ?? "EQ")) diffs.push("comparator");
  if ((d.object ?? null) !== (f.object ?? null)) diffs.push("object");
  if ((d.recipient ?? null) !== (f.recipient ?? null)) diffs.push("recipient");
  if (!!d.negation !== !!f.negation) diffs.push("negation");
  if (datesDiffer(d.date, f.date)) diffs.push("date");
  if (!authEq(d.authority, f.authority)) diffs.push("scope");
  if (!setEq(d.context, f.context)) diffs.push("context");
  if (foldTense(d) !== foldTense(f)) diffs.push("tense");
  if ((d.modality ?? "REALIS") !== (f.modality ?? "REALIS")) diffs.push("modality");
  return diffs;
}

function conflictsWith(d: Slots, f: SourceFact): boolean {
  if (!subjectMatch(d, f.slots) || d.relation !== f.slots.relation) return false;
  if (!setEq(d.context, f.slots.context)) return false; // different context handled by containment
  const sameUnit = (d.unit ?? null) === (f.slots.unit ?? null);
  const di = intervalOf(d), fi = intervalOf(f.slots);
  if (sameUnit && di && fi && !overlaps(di, fi)) return true;
  if (sameUnit) {
    if (datesDiffer(d.date, f.slots.date)) return true;
    if ((d.object ?? null) !== (f.slots.object ?? null)) return true;
    if (!!d.negation !== !!f.slots.negation) return true;
    if (foldTense(d) !== foldTense(f.slots)) return true;
    if ((d.modality ?? "REALIS") !== (f.slots.modality ?? "REALIS")) return true;
  }
  if (d.relation === "STATUS" && selfAuthority(d) !== selfAuthority(f.slots)) return true;
  return false;
}

function matchClaim(d: Slots, facts: SourceFact[]): { verdict: "CLEAR" | "HOLD"; reason?: string; differing?: string[]; nearest?: string } {
  const K = facts.filter((f) => !f.retired && !f.unreduced && subjectMatch(d, f.slots) && d.relation === f.slots.relation);
  const matches = K.filter((f) => diffSlots(d, f.slots).length === 0);
  const conflicts = K.filter((f) => conflictsWith(d, f));

  if (matches.length >= 1) {
    const matched = matches[0];
    // supersession: a scheduled FUTURE match made stale by a newer PAST fact
    if (scheduled(matched.slots.relation) && matched.slots.tense === "FUTURE") {
      const newerPast = K.some((f) => f.slots.tense === "PAST" && f.approvedAt > matched.approvedAt);
      if (newerPast) return { verdict: "HOLD", reason: "superseded", nearest: matched.sourceId };
    }
    // containment: a newer restrictive fact narrows a matched generic fact
    if ((matched.slots.context ?? []).length === 0) {
      const restrictive = K.some(
        (f) => (f.slots.context ?? []).length > 0 && f.approvedAt > matched.approvedAt,
      );
      if (restrictive) return { verdict: "HOLD", reason: "conflict", nearest: matched.sourceId };
    }
    if (conflicts.length > 0) return { verdict: "HOLD", reason: "conflict", nearest: conflicts[0].sourceId };
    return { verdict: "CLEAR" };
  }

  // no full match: nearest by fewest differing slots
  let nearest: SourceFact | undefined;
  let best: string[] = [];
  for (const f of K) {
    const diff = diffSlots(d, f.slots);
    if (!nearest || diff.length < best.length) { nearest = f; best = diff; }
  }
  if (nearest && best.length === 1) return { verdict: "HOLD", reason: `slot ${best[0]}`, differing: best, nearest: nearest.sourceId };
  return { verdict: "HOLD", reason: "no approved fact", differing: best, nearest: nearest?.sourceId };
}

function buildSourceFacts(input: CheckInput, extractor: Extractor): SourceFact[] {
  const facts: SourceFact[] = [];
  for (const src of input.sources) {
    const ex = extractor.extractSource(src.text);
    const typed = typeExtraction(ex, src.eventId, input.policy);
    for (const t of typed) {
      if (t.kind !== "fact" || !t.slots) continue; // framing/hold/unreduced support nothing
      facts.push({
        sourceId: src.sourceId,
        sentenceId: t.sentenceId,
        clauseSpan: t.text,
        eventId: t.slots.eventId ?? src.eventId,
        approvedAt: src.approvedAt,
        retired: src.retired,
        slots: t.slots,
      });
    }
  }
  return facts;
}

export function verify(input: CheckInput, extractor: Extractor): VerifyResult {
  const facts = buildSourceFacts(input, extractor);
  const draftEx = extractor.extractDraft(input.draft, input.eventId);
  const typed = typeExtraction(draftEx, input.eventId, input.policy);

  // A non-empty draft that the extractor mapped to nothing is uncovered => HOLD.
  if (typed.length === 0 && input.draft.trim().length > 0) {
    return {
      verdict: "HOLD", reason: "no approved fact", claims: [],
      versionId: randomBytes(32).toString("hex"),
      draftHash: createHash("sha256").update(input.draft, "utf8").digest("hex"),
    };
  }

  const claims: ClaimResult[] = [];
  let holdReason: string | undefined;
  let holdDiff: string[] | undefined;
  let holdNearest: string | undefined;

  for (const t of typed) {
    if (t.kind === "framing") {
      claims.push({ clauseId: t.clauseId, text: t.text, kind: "framing", ok: true, verdict: "CLEAR" });
      continue;
    }
    if (t.kind === "hold" || !t.slots) {
      claims.push({ clauseId: t.clauseId, text: t.text, kind: "fact", ok: false, verdict: "HOLD", reason: t.reason });
      if (!holdReason) { holdReason = t.reason; }
      continue;
    }
    const m = matchClaim(t.slots, facts);
    const ok = m.verdict === "CLEAR";
    claims.push({
      clauseId: t.clauseId, text: t.text, kind: "fact", ok, frame: undefined,
      slots: t.slots, verdict: m.verdict, reason: m.reason, differingSlots: m.differing, nearestFactId: m.nearest,
    });
    if (!ok && !holdReason) { holdReason = m.reason; holdDiff = m.differing; holdNearest = m.nearest; }
  }

  const anyFactClause = claims.some((c) => c.kind === "fact");
  const allOk = claims.every((c) => c.ok);
  const verdict = allOk && anyFactClause ? "CLEAR" : (allOk && !anyFactClause ? "CLEAR" : "HOLD");

  return {
    verdict,
    reason: verdict === "HOLD" ? holdReason : undefined,
    differingSlots: holdDiff,
    nearestFactId: holdNearest,
    claims,
    versionId: randomBytes(32).toString("hex"),
    draftHash: createHash("sha256").update(input.draft, "utf8").digest("hex"),
  };
}
