// Deterministic typing pipeline: turn an extractor's clause proposals into
// typed facts, re-deriving every cue from the clause text and failing closed.
// No model runs here.

import type { Slots, AuthorityTag, Comparator, Tense, Modality } from "./types.ts";
import type { ExtractedClause, Extraction } from "./extractor.ts";
import {
  RELATIONS, UNITS, COMPARATOR_CUES, DATE_COMPARATOR_CUES, NEGATION_CUES,
  MODALITY_CUES, PAST_AUX, FUTURE_AUX, AUTHORITY_CUES,
  EVALUATIVE_PREDICATES, SUBORDINATORS, PRONOUN_SUBJECTS, POSSESSIVE_DETERMINERS,
  FRAMING_WORDS, FUNCTION_WORDS, ASSERTIVE_REPORT_VERBS, HEARSAY_REPORT_VERBS,
  HEDGE_LABELS, EVENT_VOCAB, OBJECT_DETERMINERS, NOUN_SINGULAR,
} from "./tables.ts";
import { parseNumber, parseDate, parseMoney, normalizeUrl } from "./parse.ts";
import type { DateOrder } from "./parse.ts";

export interface Policy {
  // normalized surface -> list of canonical entity ids (length>1 => ambiguous)
  aliases: Record<string, string[]>;
  // canonical ids that are ORG_WIDE (sponsors, products)
  orgWide: string[];
  // numeric-date order ("03/04/2027"); default day-first (DMY)
  dateOrder?: DateOrder;
}

// Single-word verbs recognised by the relation table, so a leftover verb whose
// lemma differs from Nova's ("covers" vs proposed "cover") is still consumed.
const RELATION_WORDS = new Set<string>();
for (const r of RELATIONS) {
  for (const v of [...r.synonyms, ...(r.converseSynonyms ?? [])]) {
    if (!v.includes(" ")) RELATION_WORDS.add(v);
  }
}

// Subordinators that introduce a compared condition rather than a hard HOLD.
const CONDITION_SUBORDINATORS = ["when", "who", "which"];

const GENERIC_EVENT_NOUNS = [
  "the event", "this event", "the meetup", "our meetup", "the session",
  "the workshop", "the conference", "the meeting", "meetup", "session",
  "workshop", "conference",
];
const GENERIC_SUBJECT_NOUNS = new Set([
  "entry", "registration", "venue", "hall", "tickets", "ticket", "talks",
  "talk", "room", "team", "sponsor", "doors", "snacks", "parking", "access",
]);

// Closed STATUS vocabulary (REDTEAM2 pt 5). An F9 status adjective is only a
// checkable claim when it maps to one of these canonical values; every other
// word ("pending", "available", "reopened", "paid", a name) is unknown and the
// clause fails closed. Both US "canceled" and UK "cancelled" are cancellation.
const STATUS_VOCAB: Record<string, string> = {
  free: "FREE", open: "OPEN", full: "FULL",
  "sold out": "SOLD_OUT", soldout: "SOLD_OUT",
  cancelled: "CANCELLED", canceled: "CANCELLED",
  confirmed: "CONFIRMED", official: "OFFICIAL",
  included: "INCLUDED",
  // REDTEAM3/2 usefulness: two more binary event statuses real posts use. Added
  // as closed canonical values only; an unknown status ("pending", "waitlisted",
  // "active", "shut") still fails closed, and a changed status still conflicts.
  available: "AVAILABLE", shared: "SHARED",
};
function statusCanonical(surface: string): string | null {
  return STATUS_VOCAB[surface.trim().toLowerCase()] ?? null;
}

export interface TypedClause {
  clauseId: string;
  sentenceId: string;
  text: string;
  connector: string | null;
  kind: "framing" | "fact" | "hold";
  reason?: string;
  slots?: Slots;
  sourceFactHint?: string;
  dependent?: boolean; // part of a coordinate structure: cannot back an independent claim
  hedge?: boolean; // carries an uncertainty label ("unconfirmed")
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[.,;:!?()"]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function hasWord(text: string, w: string): boolean {
  if (w.includes(" ")) return text.toLowerCase().includes(w);
  return new RegExp(`\\b${w.replace(/[^a-z']/gi, "")}\\b`, "i").test(text);
}

function countNegation(text: string): number {
  let n = 0;
  const low = text.toLowerCase();
  // "no longer" is one negation, not two: the bare "no" inside it must not also
  // count, or a correcting source becomes a false double negation (REDTEAM A42).
  const hasNoLonger = /\bno longer\b/.test(low);
  for (const cue of NEGATION_CUES) {
    if (cue === "n't") { if (/n't\b/.test(low)) n++; continue; }
    if (cue === "no" && hasNoLonger) continue; // counted via "no longer"
    if (hasWord(low, cue)) n++;
  }
  return n;
}

function findComparator(text: string, hasDate: boolean): { cmp: Comparator; phrase: string } | null {
  const low = ` ${text.toLowerCase()} `;
  // trailing "+" after a number => GE (e.g. "80+")
  if (/\d\+/.test(text)) return { cmp: "GE", phrase: "+" };
  const cues = hasDate ? [...DATE_COMPARATOR_CUES, ...COMPARATOR_CUES] : COMPARATOR_CUES;
  // longest phrase first
  const sorted = [...cues].sort((a, b) => b.phrase.length - a.phrase.length);
  for (const c of sorted) {
    if (low.includes(` ${c.phrase} `)) return { cmp: c.cmp, phrase: c.phrase };
  }
  return null;
}

function findModality(text: string): { modality: Modality; phrase: string } | null {
  const low = text.toLowerCase();
  const entries = Object.entries(MODALITY_CUES).sort((a, b) => b[0].length - a[0].length);
  for (const [phrase, modality] of entries) {
    if (hasWord(low, phrase)) return { modality, phrase };
  }
  return null;
}

function findTense(text: string, relationVerb: string): Tense {
  const low = text.toLowerCase();
  if (FUTURE_AUX.some((a) => hasWord(low, a))) return "FUTURE";
  const presentCopula = /\b(is|are|am)\b/.test(low);
  const pastAux = PAST_AUX.some((a) => hasWord(low, a));
  if (pastAux && !presentCopula) return "PAST";
  if (presentCopula) return "PRESENT";
  // a past verb form like "replaced"/"closed" with no auxiliary => PAST
  if (/ed\b/.test(relationVerb) && relationVerb !== "replaces") return "PAST";
  return "PRESENT";
}

function resolveRelation(verb: string): { id: string; converse: boolean } | null {
  const v = verb.trim().toLowerCase();
  for (const r of RELATIONS) {
    if (r.synonyms.includes(v)) return { id: r.id, converse: false };
    if (r.converseSynonyms?.includes(v)) return { id: r.id, converse: true };
  }
  return null;
}

export function relationDef(id: string) {
  return RELATIONS.find((r) => r.id === id);
}

// subject resolution with event scope and alias ambiguity.
interface SubjectRes {
  canonical?: string;
  orgWide?: boolean;
  pronoun?: boolean;
  ambiguous?: boolean;
  unknown?: boolean;
}
function resolveSubject(raw: string, policy: Policy): SubjectRes {
  let s = raw.trim().toLowerCase();
  // a subject led by a possessive pronoun has an unresolved referent ("its doors")
  const firstWord = s.split(/\s+/)[0];
  if (POSSESSIVE_DETERMINERS.includes(firstWord)) return { pronoun: true };
  if (GENERIC_EVENT_NOUNS.some((g) => s === g || s.includes(g))) return { canonical: "THIS_EVENT" };
  const stripped = s.replace(/^(the|a|an|our|this)\s+/, "");
  if (PRONOUN_SUBJECTS.includes(stripped) || PRONOUN_SUBJECTS.includes(s)) return { pronoun: true };
  const aliasKey = stripped;
  if (policy.aliases[aliasKey]) {
    const ids = policy.aliases[aliasKey];
    if (ids.length > 1) return { ambiguous: true };
    return { canonical: ids[0], orgWide: policy.orgWide.includes(ids[0]) };
  }
  if (GENERIC_SUBJECT_NOUNS.has(stripped)) return { canonical: stripped, orgWide: false };
  return { canonical: stripped, orgWide: false };
}

function normalizeAuthority(text: string, roles: NonNullable<ExtractedClause["roles"]>): { tags: AuthorityTag[]; phrases: string[] } {
  const low = text.toLowerCase();
  const tags: AuthorityTag[] = [];
  const phrases: string[] = [];
  for (const cue of AUTHORITY_CUES) {
    if (!hasWord(low, cue.phrase)) continue;
    phrases.push(cue.phrase);
    let target = cue.defaultTarget ?? "self";
    if (cue.tag === "ONLY") {
      // "only Hall B ..." restricts the subject; "only 80", "80 seats only"
      // restrict the quantity; "only for X" restricts the context (REDTEAM A37).
      const idxOnly = low.indexOf("only");
      const subj = (roles.subject ?? "").toLowerCase();
      const ctx = (roles.context ?? []).join(" ").toLowerCase();
      const idxSubj = subj ? low.indexOf(subj) : -1;
      if (ctx && low.indexOf("only for") >= 0) target = "context";
      else if (idxSubj >= 0 && idxOnly < idxSubj) target = "subject";
      else target = "number";
    }
    tags.push({ tag: cue.tag, target });
  }
  // sort for stable set comparison
  tags.sort((a, b) => (a.tag + a.target).localeCompare(b.tag + b.target));
  return { tags, phrases };
}

// Verify role surfaces appear in the order the frame fixes (positions in text).
function frameOrderOk(frame: string | undefined, text: string, roles: NonNullable<ExtractedClause["roles"]>): boolean {
  const low = text.toLowerCase();
  const at = (s?: string) => (s ? low.indexOf(s.toLowerCase()) : -1);
  if (frame === "F6") {
    const s = at(roles.subject), v = at(roles.relationVerb), o = at(roles.object);
    if (s < 0 || v < 0 || o < 0) return true; // missing surface: other checks catch it
    return s < v && v < o;
  }
  if (frame === "F7") {
    const by = low.indexOf(" by ");
    const s = at(roles.subject), o = at(roles.object);
    if (s < 0 || o < 0 || by < 0) return true;
    return o < by && s > by; // OBJ ... by SUBJ
  }
  if (frame === "F8") {
    const s = at(roles.subject), v = at(roles.relationVerb), r = at(roles.recipient);
    if (s < 0 || v < 0 || r < 0) return true;
    // a reflexive recipient (the subject is itself the receiver, e.g.
    // "participants receive a certificate") carries no trailing-order constraint
    if (roles.subject && roles.recipient && roles.subject.toLowerCase() === roles.recipient.toLowerCase()) return s < v;
    return s < v && v < r;
  }
  return true;
}

// Hard subordinators always fail closed. "that" (report frame) and when/who/which
// (condition) are handled separately and excluded here.
const HARD_SUBORDINATORS = SUBORDINATORS.filter((w) => !["when", "who", "which", "that"].includes(w));

function tooComplex(text: string, opts: { reportHandled?: boolean; condHandled?: boolean } = {}): boolean {
  const low = text.toLowerCase();
  if (HARD_SUBORDINATORS.some((w) => hasWord(low, w))) return true;
  if (!opts.reportHandled && hasWord(low, "that")) return true;
  if (!opts.condHandled && CONDITION_SUBORDINATORS.some((w) => hasWord(low, w))) return true;
  if (!opts.reportHandled && HEARSAY_REPORT_VERBS.some((w) => hasWord(low, w))) return true;
  if (EVALUATIVE_PREDICATES.some((w) => hasWord(low, w))) return true;
  return false;
}

function isFraming(text: string): boolean {
  const toks = tokenize(text);
  if (toks.length === 0) return false;
  if (/\d/.test(text)) return false;
  return toks.every((t) => FRAMING_WORDS.has(t));
}

function isHedge(text: string): boolean {
  const low = text.toLowerCase();
  return HEDGE_LABELS.some((h) => hasWord(low, h));
}

// A report frame: "<reporter> <verb> that <fact>". Returns how to treat it.
// "assertive" => strip the "... that" prefix and type the embedded fact.
// "block" => a denial/hearsay/negated/evaluative attribution stays HOLD.
function reportFrame(text: string): { kind: "assertive" | "block" | null; prefixEnd: number } {
  const low = text.toLowerCase();
  const thatIdx = low.search(/\bthat\b/);
  if (thatIdx < 0) return { kind: null, prefixEnd: -1 };
  const prefix = low.slice(0, thatIdx);
  const hasHearsay = HEARSAY_REPORT_VERBS.some((v) => hasWord(prefix, v));
  const hasEval = EVALUATIVE_PREDICATES.some((v) => hasWord(prefix, v));
  const hasNeg = countNegation(prefix) > 0;
  const hasAssertive = ASSERTIVE_REPORT_VERBS.some((v) => hasWord(prefix, v));
  if (hasHearsay || hasEval || hasNeg) return { kind: "block", prefixEnd: thatIdx + 4 };
  if (hasAssertive) return { kind: "assertive", prefixEnd: thatIdx + 4 };
  return { kind: null, prefixEnd: -1 };
}

// A "when / who / which" subordinate becomes a compared condition phrase rather
// than a hard HOLD: identical conditions on both sides match, a condition on only
// one side mismatches (REDTEAM C06/C12/C24 clear; SB4/SB5 hold).
function extractCondition(text: string): { phrase: string; start: number } | null {
  const low = text.toLowerCase();
  for (const w of CONDITION_SUBORDINATORS) {
    const m = low.search(new RegExp(`\\b${w}\\b`));
    if (m >= 0) return { phrase: low.slice(m).trim(), start: m };
  }
  return null;
}

// leftover-word and unknown-word check over a fact clause.
function leftoverCheck(
  text: string,
  roles: NonNullable<ExtractedClause["roles"]>,
  relationVerb: string,
  consumedCuePhrases: string[],
  policy: Policy,
): { ok: boolean; reason?: string } {
  const toks = tokenize(text);
  // build the set of consumed tokens from role surfaces + cue phrases + verb
  const consumed = new Set<string>();
  const addSurface = (s?: string | string[]) => {
    if (!s) return;
    const arr = Array.isArray(s) ? s : [s];
    for (const item of arr) for (const t of tokenize(item)) consumed.add(t);
  };
  addSurface(roles.subject);
  addSurface(roles.object);
  addSurface(roles.recipient);
  addSurface(roles.value);
  addSurface(roles.date);
  addSurface(roles.link);
  addSurface(roles.status);
  addSurface(roles.topics);
  addSurface(roles.context);
  addSurface(relationVerb);
  for (const p of consumedCuePhrases) addSurface(p);

  // unknown-word check on entity-bearing spans (subject/object/recipient/topics)
  const entityTokens = new Set<string>();
  for (const key of Object.keys(policy.aliases)) for (const t of tokenize(key)) entityTokens.add(t);
  const firstWord = (text.trimStart().split(/\s+/)[0] ?? "").replace(/[.,;:!?()"]/g, "");
  const entitySurfaces = [roles.subject, roles.object, roles.recipient, ...(roles.topics ?? [])];
  for (const surf of entitySurfaces) {
    if (!surf) continue;
    for (const raw of surf.split(/\s+/).filter(Boolean)) {
      const w = raw.replace(/[.,;:!?()"]/g, "");
      if (!w) continue;
      const lower = w.toLowerCase();
      if (entityTokens.has(lower)) continue; // an approved alias token (e.g. TypeScript)
      if (/[a-z][A-Z]/.test(w)) return { ok: false, reason: "unknown word" }; // camelCase brand (eBay)
      if (/^[A-Z]{2,4}s?$/.test(w)) continue; // short acronym, plural allowed (GPU, IDs)
      if (!/^[A-Z]/.test(w)) continue; // lowercase word: leftover rule carries it
      const allowed = w === firstWord || isMonthOrWeekday(lower) || FUNCTION_WORDS.has(lower) || EVENT_VOCAB.has(lower);
      if (!allowed) return { ok: false, reason: "unknown word" };
    }
  }

  const leftovers: string[] = [];
  for (const t of toks) {
    if (consumed.has(t)) continue;
    if (FUNCTION_WORDS.has(t)) continue;
    if (FRAMING_WORDS.has(t)) continue; // greeting / CTA words carry no claim
    if (EVENT_VOCAB.has(t)) continue; // ordinary event-post nouns carry no claim
    if (RELATION_WORDS.has(t)) continue; // a relation verb (lemma may differ from Nova's)
    leftovers.push(t); // a numeral a value span did not cover is NOT discarded (REDTEAM A05/A06)
  }
  if (leftovers.length > 0) return { ok: false, reason: `unparsed words: ${leftovers[0]}` };
  return { ok: true };
}

function isMonthOrWeekday(w: string): boolean {
  return /^(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/.test(w);
}

// Light, closed inflection for an object/recipient noun (REDTEAM3 fix 5): lower
// case, drop one leading determiner, singularise each word only through the
// closed NOUN_SINGULAR table. Numbers, statuses and negation never pass through
// here, and an unknown plural keeps its surface (fails closed on match).
function normalizeNoun(s: string | null | undefined): string | null {
  if (!s) return s ?? null;
  let words = s.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length > 1 && OBJECT_DETERMINERS.includes(words[0])) words = words.slice(1);
  return words.map((w) => NOUN_SINGULAR[w] ?? w).join(" ");
}

// Role-span integrity (REDTEAM3 P0). Every content role surface Nova proposes
// must be a present, non-overlapping exact substring of the clause it came from.
// A fabricated, shifted or invented span (value "2 hours" over "2 sessions",
// object "certificate" over "snacks") is absent and HOLDs; two distinct surfaces
// claiming the same characters overlap and HOLD. Only this restores the promise
// that a corrupted proposal can cause HOLD, never CLEAR. The subject (often the
// implied THIS_EVENT, not literally present) and the relation verb (matched by
// lemma, so "opens" stands for "open") are validated by resolution and matching
// instead, not by span.
function spanIntegrity(text: string, roles: NonNullable<ExtractedClause["roles"]>): { ok: boolean; reason?: string } {
  const low = text.toLowerCase();
  const surfaces: string[] = [];
  const add = (v?: string | null) => { if (v && v.trim()) surfaces.push(v.trim().toLowerCase()); };
  add(roles.object); add(roles.recipient); add(roles.value);
  add(roles.date); add(roles.link); add(roles.status);
  for (const t of roles.topics ?? []) add(t);
  for (const c of roles.context ?? []) add(c);
  // presence
  for (const s of surfaces) if (!low.includes(s)) return { ok: false, reason: "role span" };
  // non-overlap: distinct surfaces must each take a disjoint occurrence.
  const distinct = [...new Set(surfaces)].sort((a, b) => b.length - a.length);
  const occupied: Array<[number, number]> = [];
  for (const s of distinct) {
    let placed = false;
    let from = 0;
    for (;;) {
      const i = low.indexOf(s, from);
      if (i < 0) break;
      const span: [number, number] = [i, i + s.length];
      if (!occupied.some(([lo, hi]) => span[0] < hi && lo < span[1])) { occupied.push(span); placed = true; break; }
      from = i + 1;
    }
    if (!placed) return { ok: false, reason: "role span" };
  }
  return { ok: true };
}

// Type one clause. sentenceText (all clauses of the same sentence joined) is the
// scope for role-span presence, so a location split off into a sibling clause
// ("The Data Club meetup - 40 seats in Room 101") still resolves.
export function typeClause(c: ExtractedClause, eventId: string, policy: Policy, sentenceText?: string): TypedClause {
  const base = { clauseId: c.clauseId, sentenceId: c.sentenceId, text: c.text, connector: c.connector ?? null, sourceFactHint: c.sourceFactHint, hedge: isHedge(c.text) };
  const text = c.text;

  if (isFraming(text)) return { ...base, kind: "framing" };

  // Quotation is not the author's or source's own assertion (REDTEAM A33-A35).
  if (/["\u201c\u201d]/.test(text)) return { ...base, kind: "hold", reason: "quotation" };

  // Report frame: "<reporter> confirms/announced ... that <fact>".
  const rf = reportFrame(text);
  if (rf.kind === "block") return { ...base, kind: "hold", reason: "too_complex" };
  const reportHandled = rf.kind === "assertive";
  // Condition subordinate ("when/who/which ..."), unless this is a report frame.
  const cond = reportHandled ? null : extractCondition(text);
  const condHandled = !!cond;

  if (tooComplex(text, { reportHandled, condHandled })) return { ...base, kind: "hold", reason: "too_complex" };

  // Count negation on the asserted core only (a report prefix is stripped).
  const coreForNeg = reportHandled ? text.slice(rf.prefixEnd) : text;
  const neg = countNegation(coreForNeg);
  if (neg >= 2) return { ...base, kind: "hold", reason: "double negation" };

  const roles = c.roles ?? {};
  if (!c.frame || !roles.relationVerb && !roles.status && !roles.link && !(roles.topics)) {
    // a fact clause with no typable predicate
  }

  // subject
  let subjRes: SubjectRes = { canonical: "THIS_EVENT" };
  if (roles.subject) subjRes = resolveSubject(roles.subject, policy);
  if (subjRes.pronoun) return { ...base, kind: "hold", reason: "pronoun subject" };
  if (subjRes.ambiguous) return { ...base, kind: "hold", reason: "ambiguous alias" };

  // relation
  let relationId = "STATUS";
  let converse = false;
  const relVerb = roles.relationVerb ?? (roles.status ? "is" : roles.link ? "link" : "");
  if (roles.relationVerb) {
    const r = resolveRelation(roles.relationVerb);
    if (!r) return { ...base, kind: "hold", reason: "sentence shape not supported" };
    relationId = r.id;
    converse = r.converse;
  } else if (roles.link) {
    relationId = "LINK";
  } else if (roles.topics) {
    relationId = "TOPIC";
  } else if ((c.frame === "F2" || c.frame === "F3") && roles.value) {
    relationId = "CAPACITY"; // apposition/bracket: relation from the unit default
  } else if (roles.status) {
    relationId = "STATUS";
  }
  const rdef = relationDef(relationId);

  // F7 agent passive must have an agent (the "by" SUBJ). roles.subject carries it.
  if (c.frame === "F7" && !roles.subject) return { ...base, kind: "hold", reason: "no agent" };

  // A STATUS clause whose adjective is outside the closed vocabulary is not a
  // checkable claim and holds (REDTEAM2 pt 5; pt 7 out-of-grammar consistency).
  if (relationId === "STATUS" && roles.status && statusCanonical(roles.status) === null) {
    return { ...base, kind: "hold", reason: "unsupported status" };
  }

  // Frame-order check (spec 5.2 step 1): roles must sit in the order the frame
  // fixes, read from the clause text, NOT from Nova's labels. This is where a
  // model that swaps subject/object (O6) dies.
  if (!frameOrderOk(c.frame, text, roles)) return { ...base, kind: "hold", reason: "slot subject" };

  const consumedCues: string[] = [];
  const lowText = text.toLowerCase();

  // consume the report-frame prefix and any condition phrase so they are not leftovers
  if (reportHandled) consumedCues.push(text.slice(0, rf.prefixEnd));
  if (cond) consumedCues.push(cond.phrase);

  // number / unit via value surface
  let num: number | null = null;
  let numHigh: number | null = null;
  let unit: string | null = null;
  if (roles.value) {
    const money = parseMoney(roles.value);
    if (money.value !== null && money.unit) {
      num = money.value;
      unit = money.unit;
    } else {
      // split off the unit word(s), preserving decimal and comma structure in the
      // numeric portion (destroying "." turned 1.5 into 15 - REDTEAM A08).
      const vtoks = roles.value.toLowerCase().split(/\s+/).filter(Boolean);
      const numWords: string[] = [];
      for (const w of vtoks) {
        const bare = w.replace(/[.,;:!?()"]+$/, "");
        if (UNITS[w] || UNITS[bare]) unit = UNITS[w] ?? UNITS[bare];
        else numWords.push(w);
      }
      const numText = numWords.join(" ").replace(/\+$/, "");
      const np = parseNumber(numText);
      if (np.relative) return { ...base, kind: "hold", reason: "relative number" };
      if (np.malformed) return { ...base, kind: "hold", reason: "malformed number" };
      num = np.value;
      if (num !== null && unit === null) unit = "NONE";
    }
  }
  // Fail closed: a value surface that no strict parse could turn into a number or
  // a recognised currency amount cannot back anything (REDTEAM2 pt 1). Holding
  // here is what stops two unparseable surfaces ("1k"/"2k", EUR/₹ with bad
  // grouping, Unicode digits, "version 2.10") from matching as empty==empty.
  if (roles.value && num === null) return { ...base, kind: "hold", reason: "unparsed value" };

  // date
  let date = null as Slots["date"];
  if (roles.date) {
    const dp = parseDate(roles.date, policy.dateOrder ?? "DMY");
    if (dp.relative) return { ...base, kind: "hold", reason: "relative date" };
    if (dp.invalid) return { ...base, kind: "hold", reason: "invalid date" };
    if (dp.weekdayMismatch) return { ...base, kind: "hold", reason: "weekday mismatch" };
    date = dp.date;
  }

  // comparator (re-derived from text)
  let comparator: Comparator = rdef?.defaultComparator ?? "EQ";
  const cmp = findComparator(text, !!date);
  if (cmp) { comparator = cmp.cmp; consumedCues.push(cmp.phrase); }

  // negation
  const negation = neg === 1;
  if (negation) {
    const lowN = text.toLowerCase();
    for (const cue of NEGATION_CUES) {
      if (cue === "n't") continue;
      if (hasWord(lowN, cue)) consumedCues.push(cue);
    }
  }

  // modality
  let modality: Modality = "REALIS";
  const mod = findModality(text);
  if (mod) { modality = mod.modality; consumedCues.push(mod.phrase); }

  // tense
  let tense: Tense = findTense(text, relVerb);
  for (const a of [...FUTURE_AUX, ...PAST_AUX]) if (hasWord(text, a)) consumedCues.push(a);

  // authority / context scope
  const authRes = normalizeAuthority(text, roles);
  const authority = authRes.tags;
  for (const p of authRes.phrases) consumedCues.push(p);
  // a code-derived condition ("when registration closes") is a compared context
  const context = [...(roles.context ?? []), ...(cond ? [cond.phrase] : [])]
    .map((x) => x.trim().toLowerCase()).sort();

  // leftover + unknown-word check
  const lo = leftoverCheck(text, roles, relVerb, consumedCues, policy);
  if (!lo.ok) return { ...base, kind: "hold", reason: lo.reason };

  // Role-span integrity: a surviving fact clause must have every content role
  // surface present and non-overlapping in its own text (REDTEAM3 P0). This is
  // the last gate before a clause becomes a typed fact, so every corrupted
  // proposal that reached here fails closed.
  // Relation completeness: a relation whose meaning lives in a role cannot have
  // that role dropped. A corrupted proposal that omits the object of "includes
  // snacks" to leave the content noun unroled (hidden by EVENT_VOCAB) must HOLD,
  // not match an equally stripped source (REDTEAM3 token coverage).
  const hasText = (s?: string | null) => !!(s && s.trim());
  const OBJECT_RELATIONS = new Set(["INCLUDES", "REQUIRES", "RECEIVES", "REPLACES", "HIRES", "LOCATED_AT", "HAS"]);
  if (OBJECT_RELATIONS.has(relationId) && !hasText(roles.object)) return { ...base, kind: "hold", reason: "role span" };
  if (relationId === "ROUTES_TO" && !hasText(roles.recipient)) return { ...base, kind: "hold", reason: "role span" };
  if (relationId === "GIVES" && !hasText(roles.recipient)) return { ...base, kind: "hold", reason: "role span" };

  const si = spanIntegrity(sentenceText ?? text, roles);
  if (!si.ok) return { ...base, kind: "hold", reason: si.reason };

  // subject/object by frame (role order), honoring converse synonyms. Object and
  // recipient nouns pass through light closed inflection (REDTEAM3 fix 5).
  let subject = subjRes.canonical ?? "THIS_EVENT";
  let object: string | null = roles.object ? normalizeNoun(resolveSubject(roles.object, policy).canonical ?? roles.object) : null;
  let recipient: string | null = roles.recipient ? normalizeNoun(resolveSubject(roles.recipient, policy).canonical ?? roles.recipient) : null;
  if (converse) {
    // converse synonym keeps the DECLARED order: subject stays the surface subject.
    // (handled by the stub placing surfaces in declared order)
  }
  // F9 status: authority carries FREE/OPEN/etc; object cleared. Statuses whose
  // cue is not in AUTHORITY_CUES (AVAILABLE/SHARED) get their canonical tag from
  // the status role here, so a changed status still differs instead of both
  // collapsing to an empty authority set.
  if (relationId === "STATUS" && roles.status) {
    object = null;
    const canon = statusCanonical(roles.status);
    if (canon && !authority.some((t) => t.tag === canon && t.target === "self")) {
      authority.push({ tag: canon, target: "self" });
      authority.sort((a, b) => (a.tag + a.target).localeCompare(b.tag + b.target));
    }
  }
  // F10 enumeration: fold the item set into one normalized object, keeping the
  // conjunction/disjunction operator so "Kiro or Bedrock" != "Kiro and Bedrock"
  // (REDTEAM A28, A31).
  if (relationId === "TOPIC" && roles.topics) {
    const op = /\bor\b/.test(lowText) ? "OR" : "AND";
    object = op + ":" + roles.topics.map((t) => t.trim().toLowerCase()).sort().join("|");
  }
  // LINK / material location: the link or location surface is the compared slot,
  // so "the link is on the event page" never matches a different destination.
  if (relationId === "LINK" && roles.link) object = normalizeUrl(roles.link);

  const slots: Slots = {
    subject,
    relation: relationId,
    object,
    recipient,
    number: num,
    numberHigh: numHigh,
    unit,
    comparator,
    negation,
    date: date ?? null,
    authority,
    context,
    tense,
    modality,
    eventId: subjRes.orgWide ? "ORG_WIDE" : eventId,
  };
  return { ...base, kind: "fact", slots };
}

// Two fact siblings correct each other when they assert different values of the
// same subject+relation ("Hall B has 120 seats; it now has 80").
function correctsSame(a: TypedClause, b: TypedClause): boolean {
  if (!a.slots || !b.slots) return false;
  const x = a.slots, y = b.slots;
  if (x.subject !== y.subject || x.relation !== y.relation) return false;
  if ((x.number ?? null) !== (y.number ?? null)) return true;
  if ((x.object ?? null) !== (y.object ?? null)) return true;
  if (!!x.negation !== !!y.negation) return true;
  const sa = (x.authority ?? []).map((t) => `${t.tag}:${t.target}`).sort().join(",");
  const sb = (y.authority ?? []).map((t) => `${t.tag}:${t.target}`).sort().join(",");
  if (sa !== sb) return true;
  return false;
}

// Clause-level dependency (replaces the blanket coordinate taint). A fact clause
// is DEPENDENT - it cannot back an independent claim - when a sibling in the same
// sentence is unreduced, a hedge label, joined by a contrast/disjunction (but/or),
// or corrects the same fact. Plain ";"/"-" lists of compatible facts are NOT
// dependent, so ordinary mixed prose types (brief pt 5; REDTEAM C01-C22).
export function applyTaint(clauses: TypedClause[]): TypedClause[] {
  const bySentence = new Map<string, TypedClause[]>();
  for (const c of clauses) {
    const arr = bySentence.get(c.sentenceId) ?? [];
    arr.push(c);
    bySentence.set(c.sentenceId, arr);
  }
  const dependent = new Set<string>();
  for (const arr of bySentence.values()) {
    if (arr.length < 2) continue;
    const hasUnreduced = arr.some((c) => c.kind === "hold");
    const hasHedge = arr.some((c) => c.hedge);
    const facts = arr.filter((c) => c.kind === "fact");
    for (const f of facts) {
      let dep = false;
      if (f.connector === "but" || f.connector === "or") dep = true;
      if (arr.some((s) => s.clauseId !== f.clauseId && (s.connector === "but" || s.connector === "or"))) dep = true;
      if (hasUnreduced || hasHedge) dep = true;
      if (facts.some((s) => s.clauseId !== f.clauseId && correctsSame(s, f))) dep = true;
      if (dep) dependent.add(f.clauseId);
    }
  }
  return clauses.map((c) => (dependent.has(c.clauseId) ? { ...c, dependent: true } : c));
}

export function typeExtraction(ex: Extraction, eventId: string, policy: Policy): TypedClause[] {
  const sentenceText = new Map<string, string>();
  for (const c of ex.clauses) {
    sentenceText.set(c.sentenceId, `${sentenceText.get(c.sentenceId) ?? ""} ${c.text}`.trim());
  }
  const typed = ex.clauses.map((c) => typeClause(c, eventId, policy, sentenceText.get(c.sentenceId)));
  return applyTaint(typed);
}
