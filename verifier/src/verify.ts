// Matching, conflict, supersession, containment and the coverage gate.
// Deterministic. No model, no AWS, no network.

import { randomBytes, createHash } from "node:crypto";
import type { Slots, SourceFact, VerifyResult, ClaimResult, DatePart } from "./types.ts";
import type { Extractor } from "./extractor.ts";
import { typeExtraction, relationDef, bindProvenance, rawUnsafe, approvedHashtags } from "./pipeline.ts";
import { ratCmp, ratMulInt } from "./parse.ts";
import type { Policy } from "./pipeline.ts";

export interface SourceInput {
  sourceId: string;
  eventId: string;
  approvedAt: string; // ISO; newer supersedes
  retired?: boolean;
  text: string;
  // REDTEAM5 invariant 5: trusted lifecycle metadata, set by the admin when the
  // source is approved (never by the extractor or the source text). This is
  // the primary correction signal; lexical headings are only a backup.
  // "correction" marks the source as an update; supersedes names the source
  // ids it replaces, whose facts are then retired wholesale.
  lifecycle?: "active" | "correction";
  supersedes?: string[];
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
// Exact rational seconds (REDTEAM4): number is a reduced BigInt fraction, so
// the product is exact and equality is string equality of reduced forms.
const DURATION_FACTOR: Record<string, bigint> = { second: 1n, minute: 60n, hour: 3600n };
function durationSeconds(s: Slots): string | null {
  if (s.number === null || s.number === undefined) return null;
  const f = s.unit ? DURATION_FACTOR[s.unit] : undefined;
  if (f === undefined) return null;
  return ratMulInt(s.number, f);
}
function quantKey(s: Slots): string {
  return [...(s.quant ?? [])].sort().join(",");
}

function datesDiffer(a: DatePart | null | undefined, b: DatePart | null | undefined): boolean {
  if (!a && !b) return false;
  if (!a || !b) return true;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)] as (keyof DatePart)[]);
  for (const k of keys) if (a[k] !== b[k]) return true;
  return false;
}

// Intervals over exact rationals; a null bound is unbounded (no Infinity).
interface Interval { lo: string | null; hi: string | null; loOpen: boolean; hiOpen: boolean; }
function intervalOf(s: Slots): Interval | null {
  if (s.number === null || s.number === undefined) return null;
  const n = s.number;
  switch (s.comparator) {
    case "GT": return { lo: n, hi: null, loOpen: true, hiOpen: true };
    case "GE": return { lo: n, hi: null, loOpen: false, hiOpen: true };
    case "LT": return { lo: null, hi: n, loOpen: true, hiOpen: true };
    case "LE": return { lo: null, hi: n, loOpen: true, hiOpen: false };
    case "RANGE": return { lo: n, hi: s.numberHigh ?? n, loOpen: false, hiOpen: false };
    // APPROX / NEAR_BELOW: treated as the point n for conflict.
    // shortcut: no band width defined, upgrade when the corpus needs fuzzy bands.
    default: return { lo: n, hi: n, loOpen: false, hiOpen: false };
  }
}
function overlaps(a: Interval, b: Interval): boolean {
  // the tighter lower bound and the tighter upper bound, with their openness
  let lo: string | null = null, loOpen = true;
  for (const x of [a, b]) {
    if (x.lo === null) continue;
    if (lo === null || ratCmp(x.lo, lo) > 0) { lo = x.lo; loOpen = x.loOpen; }
    else if (ratCmp(x.lo, lo) === 0) loOpen = loOpen || x.loOpen;
  }
  let hi: string | null = null, hiOpen = true;
  for (const x of [a, b]) {
    if (x.hi === null) continue;
    if (hi === null || ratCmp(x.hi, hi) < 0) { hi = x.hi; hiOpen = x.hiOpen; }
    else if (ratCmp(x.hi, hi) === 0) hiOpen = hiOpen || x.hiOpen;
  }
  if (lo === null || hi === null) return true;
  const c = ratCmp(lo, hi);
  if (c > 0) return false;
  if (c === 0) return !(loOpen || hiOpen);
  return true;
}

function scheduled(relation: string): boolean {
  return !!relationDef(relation)?.scheduled;
}
function foldTense(s: Slots): string {
  if (scheduled(s.relation) && (s.tense === "PRESENT" || s.tense === "FUTURE")) return "NONPAST";
  return s.tense ?? "PRESENT";
}

// REDTEAM16: subject scope for candidate finding, conflict, retirement,
// containment and cancellation is the exact entityIdentity key, the same key
// support compares. Case variants share a scope only when the policy declares
// the alias case-insensitive; a folded scope merged distinct proper entities
// (RT16-S01-S12).
function subjectMatch(a: Slots, b: Slots): boolean {
  if (a.subject !== b.subject) return false;
  return a.eventId === b.eventId || a.eventId === "ORG_WIDE" || b.eventId === "ORG_WIDE";
}

// Named slot differences between a draft claim and a source fact (same subject+relation).
function diffSlots(d: Slots, f: Slots): string[] {
  const diffs: string[] = [];
  if (d.subject !== f.subject) diffs.push("subject");
  const dSec = durationSeconds(d), fSec = durationSeconds(f);
  if (dSec !== null && fSec !== null) {
    // both durations: compare on the base unit, so 1.5 hours == 90 minutes.
    if (dSec !== fSec) diffs.push("number");
  } else {
    if ((d.unit ?? null) !== (f.unit ?? null)) diffs.push("unit");
    if ((d.number ?? null) !== (f.number ?? null)) diffs.push("number");
  }
  // REDTEAM22: a range's high bound is part of its number
  if ((d.numberHigh ?? null) !== (f.numberHigh ?? null)) diffs.push("number");
  if ((d.comparator ?? "EQ") !== (f.comparator ?? "EQ")) diffs.push("comparator");
  if (quantKey(d) !== quantKey(f)) diffs.push("quantifier");
  if ((d.object ?? null) !== (f.object ?? null)) diffs.push("object");
  if ((d.recipient ?? null) !== (f.recipient ?? null)) diffs.push("recipient");
  if (!!d.negation !== !!f.negation) diffs.push("negation");
  if (datesDiffer(d.date, f.date)) diffs.push("date");
  if (!authEq(d.authority, f.authority)) diffs.push("scope");
  if (!setEq(d.context, f.context)) diffs.push("context");
  if (foldTense(d) !== foldTense(f)) diffs.push("tense");
  if ((d.modality ?? "REALIS") !== (f.modality ?? "REALIS")) diffs.push("modality");
  if (JSON.stringify(d.residue ?? []) !== JSON.stringify(f.residue ?? [])) diffs.push("residue");
  if (finiteDiffers(d.finite, f.finite)) diffs.push("finite");
  if (verbGroupDiffers(d, f)) diffs.push("verb group");
  if ((d.connectors ?? []).join(",") !== (f.connectors ?? []).join(",")) diffs.push("connector");
  return diffs;
}

// REDTEAM30: the typed verb group (pipeline.ts verbGroup). Its structural
// fields (perfect, progressive, arrangement) must be identical on both sides.
// Its written finite form ("w:has") is compared when the draft subject's
// number is unknown (finite "?..."): then the source must carry the same
// written word, not only the same number marking. A draft with no finite
// verb ("Hall C (100 seats)") commits to no form.
function verbGroupDiffers(d: Slots, f: Slots): boolean {
  const split = (s: Slots) => {
    const parts = (s.verbGroup ?? "").split("|").filter(Boolean);
    return { shape: parts.filter((p) => !p.startsWith("w:")).join("|"), word: parts.find((p) => p.startsWith("w:")) };
  };
  const a = split(d), b = split(f);
  if (a.shape !== b.shape) return true;
  return !!d.finite?.startsWith("?") && a.word !== undefined && a.word !== b.word;
}

// REDTEAM29: the finite-verb agreement slot (pipeline.ts finiteAgreement).
// "=sg"/"=pl"/"=any": agrees with a known subject number, verified. "?sg" etc:
// one side's subject number is unknown, so its finite verb must mark the same
// number (sg, pl or any) as the other side's. "!form": a known-number
// disagreement, backed only by the identical written form, on either side.
// A draft with no finite verb ("Hall C (100 seats)") commits to no number.
function finiteDiffers(d: string | undefined, f: string | undefined): boolean {
  if (d?.startsWith("!") || f?.startsWith("!")) return d !== f;
  if (d === undefined || (!d.startsWith("?") && !f?.startsWith("?"))) return false;
  return f?.slice(1) !== d.slice(1);
}

// REDTEAM24 invariant 5: two assignments of the same object to different
// recipients coexist only when the object is provably not one thing: an
// indefinite ("a badge"), "some", or a bare common noun ("badges"). A definite
// ("the badge"), a strong quantifier ("all badges", "every badge") or a proper
// noun object names one thing (or all of them), so a different recipient is a
// conflict and the claim HOLDs.
const COEXISTING_DET = new Set(["INDEF", "SOME", "NONE"]);
function objectDet(s: Slots): string {
  return (s.quant ?? []).find((q) => q.startsWith("object:"))?.slice("object:".length) ?? "NONE";
}
function recipientsCoexist(s: Slots): boolean {
  return COEXISTING_DET.has(objectDet(s)) && !(s.object ?? "").includes("|proper:");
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
    if (d.object != null && (d.recipient ?? null) !== (f.recipient ?? null)
      && !(recipientsCoexist(d) && recipientsCoexist(f))) return true;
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
const CORRECTION_MARKER = /\b(no longer|previously|now|rescheduled|moved|relocated|postponed|cancelled|canceled|corrections?|corrected|correcting|updated?|updates|revised|revisions?|amended|amendments?|changed|changes?|errat(?:um|a)|instead)\b/i;

// Backup lexical signal (REDTEAM5 invariant 5): a "Heading:" at any sentence
// start of a source. A known correction heading marks the source; ANY other
// heading is unknown and taints the event (fail closed), so a new spelling
// ("Erratum", "Latest change") can never leave a stale fact usable.
const KNOWN_HEADINGS = new Set([
  "update", "updated", "updates", "latest update", "correction", "corrected", "corrections",
  "revised", "revision", "amendment", "amended", "changed", "change", "changes",
  "latest change", "erratum", "errata", "rescheduled", "postponed", "moved",
  "cancelled", "canceled",
]);
const RAW_HEADING = /(?:^|[.!?]\s+|[\r\n]+)\s*([A-Za-z]+(?: [A-Za-z]+){0,2})\s*:(?=\s|$)/g;
function rawHeadings(raw: string): string[] {
  return [...raw.matchAll(RAW_HEADING)].map((m) => m[1].toLowerCase());
}

// Cross-source lifecycle (brief pt 3): a newer MARKED source fact that conflicts
// with an older one for the same subject+relation retires the older, so a
// correction, reschedule or "no longer" cannot vanish and leave the stale fact
// backing a CLEAR (REDTEAM A42, A44, A46, A47).
// REDTEAM23 invariant 2: a MARKED newer fact restates the value, so any
// difference in the typed value (exact number, range bounds, comparator or
// unit) of the same subject, relation, context and event retires the older
// fact, even when the two intervals overlap ("EUR 20-30" corrected to
// "EUR 25-35"). Used only for marked retirement; the unmarked
// interval-compatibility rule (slotsConflict) is unchanged. Durations compare
// on their base unit, so "90 minutes" -> "1.5 hours" is not a new value.
// REDTEAM24 invariant 4: price and free are one correction family. "Entry
// costs EUR 20" and "Entry is free" are exclusive values of the same fact, so a
// marked correction across PRICE and STATUS FREE retires the older one. No
// other relation joins a family: venue and start time still coexist.
function correctionFamily(s: Slots): string {
  if (s.relation === "PRICE") return "PRICE";
  if (s.relation === "STATUS" && selfAuthority(s).split(",").includes("FREE")) return "PRICE";
  return s.relation;
}
// REDTEAM39: the exclusive value a fact asserts within a correction family that
// spans more than one relation, so two cross-relation members (matchClaim
// famConflicts) conflict exactly when these disagree. The only such family is
// PRICE: STATUS FREE asserts "free" unless negated, and any stated PRICE (or a
// negated free, "not free") asserts "priced". So "Entry is free" conflicts with
// "Entry costs EUR 20", but "Entry is not free" agrees with it.
// shortcut: PRICE is the only multi-relation family the table above defines; a
// future multi-relation family must extend this, else its cross-relation
// members would not conflict.
function familyValue(s: Slots): string {
  if (s.relation === "STATUS" && selfAuthority(s).split(",").includes("FREE")) return s.negation ? "priced" : "free";
  return "priced";
}
// The only documented equivalence beyond diffSlots' own (duration base unit,
// tense folding): a correction-marker word kept as residue ("now",
// "previously") is the lifecycle signal itself, not part of the value.
function valueResidue(s: Slots): string[] {
  return (s.residue ?? []).map((r) => {
    const i = r.indexOf(":");
    const words = r.slice(i + 1).split(" ").filter((w) => !CORRECTION_MARKER.test(w)).join(" ");
    return words ? `${r.slice(0, i)}:${words}` : "";
  }).filter(Boolean);
}
function sameCorrectionScope(a: Slots, b: Slots): boolean {
  return a.subject === b.subject && a.eventId === b.eventId
    && correctionFamily(a) === correctionFamily(b) && setEq(a.context, b.context);
}

// REDTEAM24 invariant 2: a MARKED newer fact restates the whole fact, so any
// change in a meaning-bearing slot (value, range, comparator, unit, object,
// recipient, quantifiers, negation, date, scope, tense, modality, residue)
// of the same event, subject, correction family and context retires the older
// fact. A family crossing (price <-> free) is itself a changed value.
// Used only for marked retirement; unmarked compatibility (slotsConflict) is
// separate.
function correctedValue(older: Slots, newer: Slots): boolean {
  if (!sameCorrectionScope(older, newer)) return false;
  if (older.relation !== newer.relation) return true;
  const o = { ...older, residue: valueResidue(older) }, n = { ...newer, residue: valueResidue(newer) };
  return diffSlots(o, n).length > 0;
}

// REDTEAM24 invariant 3: a marked correction and a differing fact in the same
// scope approved at the SAME instant cannot be ordered (sources carry no
// revision number and supersedes edges must be strictly newer). Neither is
// kept: the event/subject/family is tainted and every claim on it HOLDs until
// an admin resolves the chronology.
function retireSuperseded(facts: SourceFact[], taints: Taints): void {
  const differs = (o: SourceFact, n: SourceFact) => slotsConflict(o.slots, n.slots) || correctedValue(o.slots, n.slots);
  for (const older of facts) {
    if (older.retired) continue;
    for (const newer of facts) {
      if (newer === older || newer.unreduced || !newer.marked) continue;
      if (instant(newer.approvedAt) <= instant(older.approvedAt)) continue;
      if (differs(older, newer)) { older.retired = true; break; }
    }
  }
  // second pass over the survivors, so the result never depends on source order
  for (const a of facts) {
    if (a.retired) continue;
    for (const b of facts) {
      if (b === a || b.retired || b.unreduced || !b.marked) continue;
      if (a.sourceId === b.sourceId && a.eventId === b.eventId) continue;
      if (instant(a.approvedAt) !== instant(b.approvedAt)) continue;
      if (differs(a, b)) {
        taints.add(familyTaintKey(a.eventId, a.slots));
        taints.add(familyTaintKey(b.eventId, b.slots));
      }
    }
  }
}

// Case-blind copy of an identity string: every undeclared-alias key loses its
// exact surface. Used ONLY to explain a HOLD (matchClaim), never to match.
// the exact surface is closed by "|" (pipeline.ts aliasIdentity), so nothing
// after it (an attribution verb) is ever blinded
const PROPER_KEY = /\|proper:([^|]*)\|case:[^|]*\|/g;
const caseBlind = (v: string | null | undefined) => v == null ? v : v.replace(PROPER_KEY, "|proper:$1|case:~|");
function undeclaredAliasCase(d: Slots, usable: SourceFact[]): { alias: string; sourceId: string } | null {
  const blind = (x: Slots): Slots => ({ ...x, subject: caseBlind(x.subject)!, object: caseBlind(x.object) ?? null,
    recipient: caseBlind(x.recipient) ?? null, context: (x.context ?? []).map((c) => caseBlind(c)!) });
  const bd = blind(d);
  for (const f of usable) {
    if (f.slots.relation !== d.relation || caseBlind(f.slots.subject) !== bd.subject || diffSlots(bd, blind(f.slots)).length) continue;
    const src = JSON.stringify(f.slots);
    const aliases = [...JSON.stringify(d).matchAll(PROPER_KEY)].filter((m) => !src.includes(m[0])).map((m) => m[1]);
    if (aliases.length) return { alias: [...new Set(aliases)].sort().join(", "), sourceId: f.sourceId };
  }
  return null;
}

function matchClaim(d: Slots, facts: SourceFact[], isDependent: boolean, isDisjunct = false): { verdict: "CLEAR" | "HOLD"; reason?: string; differing?: string[]; nearest?: string; matched?: string } {
  // a cancelled event blocks any scheduled (date/venue/time) claim about it
  if (scheduled(d.relation)) {
    const cancels = facts.filter((f) => !f.retired && isCancellation(f.slots) && subjectMatch(d, f.slots));
    if (cancels.length) return { verdict: "HOLD", reason: "superseded", nearest: cancels[0].sourceId };
  }
  // an independent claim needs an independent source fact; a dependent claim (part
  // of a coordinate structure) may also be backed by a dependent source fact.
  // A disjunct ("Hall A has 80 seats or Hall B has 120 seats") asserts an
  // alternative, not either fact, so only a disjunct source fact backs it
  // (REDTEAM5 A06/A15, where two independent facts backed an "or" draft).
  const usable = facts.filter((f) => !f.retired && !f.unreduced && (isDependent || !f.dependent) && (!isDisjunct || !!f.disjunct));
  const K = usable.filter((f) => subjectMatch(d, f.slots) && d.relation === f.slots.relation);
  const matches = K.filter((f) => diffSlots(d, f.slots).length === 0);
  // A disjunction alternative ("Hall A or Hall B") is not a conflicting assertion,
  // so a dependent source fact never counts as a conflict (REDTEAM C04).
  const conflicts = K.filter((f) => !f.dependent && conflictsWith(d, f));
  // REDTEAM39: two members of the same correction family with DIFFERENT relation
  // ids assert exclusive values of one fact (price vs free), so they conflict
  // when those values disagree, even with no correction marker. slotsConflict
  // never sees this because it compares only same-relation facts (and K is
  // same-relation too). This reads the one existing correctionFamily table, so
  // it covers every family that table joins; today only PRICE joins the PRICE
  // relation and STATUS FREE, and every other relation is its own family, so
  // unrelated facts (venue, start time) are untouched. familyValue decides
  // agreement so a negated free ("not free") still agrees with a stated price.
  // Same subject, event and context required, both directions.
  const famConflicts = usable.filter((f) => !f.dependent && d.relation !== f.slots.relation
    && correctionFamily(d) === correctionFamily(f.slots)
    && subjectMatch(d, f.slots) && setEq(d.context, f.slots.context)
    && familyValue(d) !== familyValue(f.slots));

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
    if (famConflicts.length > 0) return { verdict: "HOLD", reason: "conflict", nearest: famConflicts[0].sourceId };
    // CLEAR: carry the matched source id for display only (additive, verdict unchanged).
    return { verdict: "CLEAR", matched: matched.sourceId };
  }

  // no full match: nearest by fewest differing slots
  let nearest: SourceFact | undefined;
  let best: string[] = [];
  for (const f of K) {
    const diff = diffSlots(d, f.slots);
    if (!nearest || diff.length < best.length) { nearest = f; best = diff; }
  }
  // REDTEAM17 ruling: name a HOLD caused only by the case of an undeclared
  // (proper) alias, so the admin knows to declare it. Diagnostic only: the
  // verdict is already HOLD and stays HOLD.
  const uc = undeclaredAliasCase(d, usable);
  if (uc) return { verdict: "HOLD", reason: `undeclared alias case: ${uc.alias}`, differing: ["subject"], nearest: uc.sourceId };
  if (nearest && best.length === 1) return { verdict: "HOLD", reason: `slot ${best[0]}`, differing: best, nearest: nearest.sourceId };
  return { verdict: "HOLD", reason: "no approved fact", differing: best, nearest: nearest?.sourceId };
}

// Strict ISO-8601 approvedAt: a date, optionally a time with an explicit zone,
// and a real calendar day. "not-a-time", "2027-99-99", "bad-date" all fail.
export function validInstant(s: unknown): boolean {
  if (typeof s !== "string") return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2}))?$/.exec(s);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1) return false;
  const dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  if (d > dim) return false;
  if (m[4] !== undefined && (Number(m[4]) > 23 || Number(m[5]) > 59 || Number(m[6] ?? 0) > 59)) return false;
  return !Number.isNaN(Date.parse(s));
}

// REDTEAM4 invariant 5: lifecycle taint. A source we cannot order (bad
// approvedAt) or a correction we cannot read (marked source that is empty,
// unreduced, frame-less, or has any untypable clause) is never skipped. It
// taints the subject it names, or the whole event when no subject is
// readable, and every claim on a tainted key HOLDs. Stale facts are never
// reused past an unreadable update.
export type Taints = Set<string>;
// REDTEAM8 invariant 5: identity tuples are JSON-encoded arrays, never a
// delimiter join, so ("E|local", "x") and ("E", "local|x") stay distinct
// (RT8-P25). The same encoding is used for taints, counts, lookup, edges and
// retirement.
const tupleKey = (...parts: string[]) => JSON.stringify(parts);
// REDTEAM16: a taint covers exactly the entityIdentity it names (RT16-S13-S15).
const taintKey = (eventId: string, subject: string) => tupleKey(eventId, subject);
// REDTEAM24: an unordered correction taints only its (event, subject, family).
const familyTaintKey = (eventId: string, s: Slots) => tupleKey(eventId, s.subject, correctionFamily(s));
function isTainted(taints: Taints, d: Slots, draftEventId: string): boolean {
  for (const ev of new Set([d.eventId ?? draftEventId, draftEventId])) {
    if (taints.has(taintKey(ev, "*")) || taints.has(taintKey(ev, d.subject)) || taints.has(familyTaintKey(ev, d))) return true;
  }
  return false;
}

// REDTEAM6 invariant 5: lifecycle metadata is validated before it is used.
// Source ids must be unique; every supersedes edge must name an existing
// source in the SAME event, from a correcting source strictly newer than its
// target (both timestamps valid), and never itself. Strict chronology also
// makes a cycle impossible: a cycle would need a loop of strictly increasing
// instants. An invalid edge or duplicate id taints every event it touches, so
// no stale fact is reused past bad metadata (RT6-D01, D09, D10). Valid edges
// are returned scoped as "eventId|sourceId", never as a bare id.
// REDTEAM7 invariant 3: identity is the composite (eventId, sourceId)
// everywhere here. Uniqueness is counted per composite key, so the same local
// id in two events is two unrelated sources (RT7-P21); a supersedes id is
// resolved only inside the correcting source's own event, so a cross-event
// target is "missing" and taints (RT7-E05).
const srcKey = (eventId: string, sourceId: string) => tupleKey(eventId, sourceId);
function validSupersession(sources: SourceInput[], taints: Taints): Set<string> {
  const count = new Map<string, number>();
  for (const s of sources) { const k = srcKey(s.eventId, s.sourceId); count.set(k, (count.get(k) ?? 0) + 1); }
  for (const s of sources) if (count.get(srcKey(s.eventId, s.sourceId))! > 1) taints.add(taintKey(s.eventId, "*"));
  const byKey = new Map(sources.map((s) => [srcKey(s.eventId, s.sourceId), s] as const));
  const edges = new Set<string>();
  for (const src of sources) {
    if (src.retired) continue;
    const self = srcKey(src.eventId, src.sourceId);
    for (const id of src.supersedes ?? []) {
      const key = typeof id === "string" ? srcKey(src.eventId, id) : "";
      const t = key ? byKey.get(key) : undefined;
      const ok = !!t && key !== self
        && count.get(key) === 1 && count.get(self) === 1
        && validInstant(src.approvedAt) && validInstant(t.approvedAt)
        && instant(src.approvedAt) > instant(t.approvedAt);
      if (ok) { edges.add(key); continue; }
      taints.add(taintKey(src.eventId, "*"));
      if (t) taints.add(taintKey(t.eventId, "*"));
    }
  }
  return edges;
}

// A neutral hashtag is decoration (pipeline.ts lexGap); it is removed before
// any lexical lifecycle scan so "#Update" can never mark a source a correction.
// Only reached for a source whose provenance bound, so every hashtag in it is
// admin-approved (any other one fails binding and taints the event).
const stripHashtags = (t: string) => t.replace(/#[A-Za-z0-9_]+(?![\p{L}\p{N}_])/gu, " ");

export function quarantined(typed: readonly { kind: string }[]): boolean {
  return typed.some((t) => t.kind === "hold");
}

function buildSourceFacts(input: CheckInput, extractor: Extractor, taints: Taints): SourceFact[] {
  const facts: SourceFact[] = [];
  const supersededKeys = validSupersession(input.sources, taints);
  const factEvent = new Map<SourceFact, string>();
  for (const src of input.sources) {
    // Raw-text safety runs before the extraction is trusted at all.
    const unsafe = rawUnsafe(src.text);
    const prov = unsafe ? null : bindProvenance(extractor.extractSource(src.text), src.text, "source", approvedHashtags(input.policy, src.eventId));
    const lexText = stripHashtags(src.text);
    const headings = [...rawHeadings(lexText), ...(prov?.headings ?? [])];
    const unknownHeading = headings.some((h) => !KNOWN_HEADINGS.has(h));
    // trusted metadata first, lexical marker and known heading as backup
    // REDTEAM26 fix 2: only admin-supplied lifecycle (correction, validated
    // supersedes) and a known heading, which heads the whole source, mark the
    // source. A lexical correction word marks only the fact whose OWN clause
    // carries it outside entity and link spans (factMarked below). The
    // source-wide lexical scan survives only for taints, which can only HOLD.
    const sourceMarked = src.lifecycle === "correction" || (src.supersedes?.length ?? 0) > 0
      || headings.some((h) => KNOWN_HEADINGS.has(h));
    const marked = sourceMarked || CORRECTION_MARKER.test(lexText);
    // An unsafe, unbound (offsets/tiling failed) or unknown-heading source is
    // unreadable: it backs nothing and taints its whole event, so a stale fact
    // is never reused past it (REDTEAM5 A04, A05, A13, A51-A55, A60).
    if (unsafe || !prov || !prov.ok || unknownHeading) {
      if (!src.retired) taints.add(taintKey(src.eventId, "*"));
      continue;
    }
    const typed = typeExtraction({ clauses: prov.clauses }, src.eventId, input.policy);
    const badTimestamp = !validInstant(src.approvedAt);
    if (!src.retired) {
      const scopeOf = (t: { subjectKey?: string; slots?: Slots }) => t.slots?.subject ?? t.subjectKey ?? "*";
      if (badTimestamp) {
        if (typed.length === 0) taints.add(taintKey(src.eventId, "*"));
        for (const t of typed) if (t.kind !== "framing") taints.add(taintKey(t.slots?.eventId ?? src.eventId, scopeOf(t)));
      }
      if (marked) {
        if (!typed.some((t) => t.kind === "fact")) taints.add(taintKey(src.eventId, "*"));
        for (const t of typed) if (t.kind === "hold") taints.add(taintKey(src.eventId, scopeOf(t)));
      }
    }
    // REDTEAM13 invariant: an approved source with any non-framing clause that
    // HOLDs (cannot be read) is quarantined, marked or not. It supports no
    // CLEAR at all, and it taints every subject it names; an unreadable clause
    // with no resolved subject ("It holds 41 people") taints the whole event.
    if (quarantined(typed)) {
      if (!src.retired) {
        const scopeOf = (t: { subjectKey?: string; slots?: Slots }) => t.slots?.subject ?? t.subjectKey ?? "*";
        for (const t of typed) if (t.kind !== "framing") taints.add(taintKey(t.slots?.eventId ?? src.eventId, scopeOf(t)));
      }
      continue;
    }
    for (const t of typed) {
      if (t.kind !== "fact" || !t.slots) continue; // framing/hold/unreduced support nothing
      const fact: SourceFact = {
        sourceId: src.sourceId,
        sentenceId: t.sentenceId,
        clauseSpan: t.text,
        eventId: t.slots.eventId ?? src.eventId,
        approvedAt: src.approvedAt,
        badTimestamp,
        retired: src.retired,
        dependent: t.dependent,
        disjunct: t.disjunct,
        marked: sourceMarked || CORRECTION_MARKER.test(stripHashtags(t.markerText ?? "")),
        slots: t.slots,
      };
      facts.push(fact);
      factEvent.set(fact, src.eventId);
    }
  }
  // validated supersedes metadata retires the named (eventId, sourceId) wholesale
  for (const f of facts) if (supersededKeys.has(srcKey(factEvent.get(f)!, f.sourceId))) f.retired = true;
  retireSuperseded(facts, taints);
  return facts;
}

export function verify(input: CheckInput, extractor: Extractor): VerifyResult {
  const taints: Taints = new Set();
  const facts = buildSourceFacts(input, extractor, taints);
  const holdAll = (reason: string): VerifyResult => ({
    verdict: "HOLD", reason, claims: [],
    versionId: randomBytes(32).toString("hex"),
    draftHash: createHash("sha256").update(input.draft, "utf8").digest("hex"),
  });
  // Raw draft safety before the extraction is trusted (REDTEAM5 A12).
  if (rawUnsafe(input.draft)) return holdAll("unsafe text");
  // Every draft clause must be bound to, and together tile, the raw draft.
  const prov = bindProvenance(extractor.extractDraft(input.draft, input.eventId), input.draft, "draft", approvedHashtags(input.policy, input.eventId));
  if (!prov.ok) return holdAll(prov.reason ?? "provenance");
  const typed = typeExtraction({ clauses: prov.clauses }, input.eventId, input.policy);

  // A non-empty draft that the extractor mapped to nothing is uncovered => HOLD.
  if (typed.length === 0 && input.draft.trim().length > 0) return holdAll("no approved fact");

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
    // A taint overturns only a CLEAR; a claim that HOLDs anyway keeps its own
    // reason (a quarantined source's facts are not in `facts` at all).
    const matched = matchClaim(t.slots, facts, !!t.dependent, !!t.disjunct);
    const m = matched.verdict === "CLEAR" && isTainted(taints, t.slots, input.eventId)
      ? { verdict: "HOLD" as const, reason: "tainted source", differing: undefined, nearest: undefined }
      : matched;
    const ok = m.verdict === "CLEAR";
    const claim: ClaimResult = {
      clauseId: t.clauseId, text: t.text, kind: "fact", ok, frame: undefined,
      slots: t.slots, verdict: m.verdict, reason: m.reason, differingSlots: m.differing, nearestFactId: m.nearest,
    };
    // Additive: only on a CLEAR match. Added conditionally so a HOLD claim's key
    // set is byte-identical to before (keeps the known failing set unchanged).
    if ("matched" in m && m.matched !== undefined) claim.matchedFactId = m.matched;
    claims.push(claim);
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
