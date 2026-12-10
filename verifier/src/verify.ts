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

// Compare approvedAt as parsed instants, not strings (REDTEAM2 pt 6): a newer
// correction in a different zone/offset ("05:00Z" vs "10:00+05:30") must not lose
// to a lexically larger but chronologically earlier timestamp.
function instant(iso: string): number {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
}

// Duration in a single base unit: seconds (REDTEAM3 fix 4). second/minute/hour
// convert exactly (1.5 hours = 90 minutes = 5400 seconds), never rounded. Any
// other unit returns null and the literal unit+number comparison stands.
const DURATION_FACTOR: Record<string, number> = { second: 1, minute: 60, hour: 3600 };
function durationSeconds(s: Slots): number | null {
  if (s.number === null || s.number === undefined) return null;
  const f = s.unit ? DURATION_FACTOR[s.unit] : undefined;
  if (f === undefined) return null;
  return s.number * f;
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
  const dSec = durationSeconds(d), fSec = durationSeconds(f);
  if (dSec !== null && fSec !== null) {
    // both durations: compare on the base unit, so 1.5 hours == 90 minutes.
    if (dSec !== fSec) diffs.push("number");
  } else {
    if ((d.unit ?? null) !== (f.unit ?? null)) diffs.push("unit");
    if ((d.number ?? null) !== (f.number ?? null)) diffs.push("number");
  }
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

function slotsConflict(d: Slots, f: Slots): boolean {
  if (!subjectMatch(d, f) || d.relation !== f.relation) return false;
  if (!setEq(d.context, f.context)) return false; // different context handled by containment
  const sameUnit = (d.unit ?? null) === (f.unit ?? null);
  const di = intervalOf(d), fi = intervalOf(f);
  if (sameUnit && di && fi && !overlaps(di, fi)) return true;
  if (sameUnit) {
    if (datesDiffer(d.date, f.date)) return true;
    if ((d.object ?? null) !== (f.object ?? null)) return true;
    if (!!d.negation !== !!f.negation) return true;
    if (foldTense(d) !== foldTense(f)) return true;
    if ((d.modality ?? "REALIS") !== (f.modality ?? "REALIS")) return true;
  }
  if (d.relation === "STATUS" && selfAuthority(d) !== selfAuthority(f)) return true;
  return false;
}
function conflictsWith(d: Slots, f: SourceFact): boolean {
  return slotsConflict(d, f.slots);
}

function isCancellation(s: Slots): boolean {
  return s.relation === "STATUS" && selfAuthority(s).split(",").includes("CANCELLED");
}

// An explicit correction marker in the newer statement. Two library facts that
// merely disagree (no marker) stay a CONFLICT (spec K1/K6/K7); a marked newer
// statement is a correction that quarantines the stale fact.
const CORRECTION_MARKER = /\b(no longer|previously|now|rescheduled|moved|relocated|postponed|cancelled|canceled|correction|corrected|updated|revised|instead)\b/i;

// Cross-source lifecycle (brief pt 3): a newer MARKED source fact that conflicts
// with an older one for the same subject+relation retires the older, so a
// correction, reschedule or "no longer" cannot vanish and leave the stale fact
// backing a CLEAR (REDTEAM A42, A44, A46, A47).
function retireSuperseded(facts: SourceFact[]): void {
  for (const older of facts) {
    if (older.retired) continue;
    for (const newer of facts) {
      if (newer === older || newer.unreduced || !newer.marked) continue;
      if (instant(newer.approvedAt) <= instant(older.approvedAt)) continue;
      if (slotsConflict(older.slots, newer.slots)) { older.retired = true; break; }
    }
  }
}

function matchClaim(d: Slots, facts: SourceFact[], isDependent: boolean): { verdict: "CLEAR" | "HOLD"; reason?: string; differing?: string[]; nearest?: string } {
  // a cancelled event blocks any scheduled (date/venue/time) claim about it
  if (scheduled(d.relation)) {
    const cancels = facts.filter((f) => !f.retired && isCancellation(f.slots) && subjectMatch(d, f.slots));
    if (cancels.length) return { verdict: "HOLD", reason: "superseded", nearest: cancels[0].sourceId };
  }
  // an independent claim needs an independent source fact; a dependent claim (part
  // of a coordinate structure) may also be backed by a dependent source fact.
  const usable = facts.filter((f) => !f.retired && !f.unreduced && (isDependent || !f.dependent));
  const K = usable.filter((f) => subjectMatch(d, f.slots) && d.relation === f.slots.relation);
  const matches = K.filter((f) => diffSlots(d, f.slots).length === 0);
  // A disjunction alternative ("Hall A or Hall B") is not a conflicting assertion,
  // so a dependent source fact never counts as a conflict (REDTEAM C04).
  const conflicts = K.filter((f) => !f.dependent && conflictsWith(d, f));

  if (matches.length >= 1) {
    const matched = matches[0];
    // A matched source whose approvedAt did not parse is a source error: its
    // instant is unknowable, so the dependent claim fails closed rather than
    // treating the timestamp as epoch zero (REDTEAM3 P0 fix 3).
    if (matched.badTimestamp) return { verdict: "HOLD", reason: "source error", nearest: matched.sourceId };
    // supersession: a scheduled FUTURE match made stale by a newer PAST fact
    if (scheduled(matched.slots.relation) && matched.slots.tense === "FUTURE") {
      const newerPast = K.some((f) => f.slots.tense === "PAST" && instant(f.approvedAt) > instant(matched.approvedAt));
      if (newerPast) return { verdict: "HOLD", reason: "superseded", nearest: matched.sourceId };
    }
    // containment: a newer restrictive fact narrows a matched generic fact. A
    // restrictive correction at the SAME instant also supersedes (REDTEAM2 pt 6):
    // an "updated ... only for students" issued with the same timestamp must not
    // leave the generic fact backing a CLEAR.
    if ((matched.slots.context ?? []).length === 0) {
      const mi = instant(matched.approvedAt);
      const restrictive = K.some((f) => {
        if ((f.slots.context ?? []).length === 0) return false;
        const fi = instant(f.approvedAt);
        return fi > mi || (fi === mi && !!f.marked);
      });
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
    const marked = CORRECTION_MARKER.test(src.text);
    const badTimestamp = Number.isNaN(Date.parse(src.approvedAt));
    for (const t of typed) {
      if (t.kind !== "fact" || !t.slots) continue; // framing/hold/unreduced support nothing
      facts.push({
        sourceId: src.sourceId,
        sentenceId: t.sentenceId,
        clauseSpan: t.text,
        eventId: t.slots.eventId ?? src.eventId,
        approvedAt: src.approvedAt,
        badTimestamp,
        retired: src.retired,
        dependent: t.dependent,
        marked,
        slots: t.slots,
      });
    }
  }
  retireSuperseded(facts);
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
    const m = matchClaim(t.slots, facts, !!t.dependent);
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
