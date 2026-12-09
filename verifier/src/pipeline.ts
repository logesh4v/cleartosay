// Deterministic typing pipeline: turn an extractor's clause proposals into
// typed facts, re-deriving every cue from the clause text and failing closed.
// No model runs here.

import type { Slots, AuthorityTag, Comparator, Tense, Modality } from "./types.ts";
import type { ExtractedClause, Extraction } from "./extractor.ts";
import {
  RELATIONS, UNITS, COMPARATOR_CUES, DATE_COMPARATOR_CUES, NEGATION_CUES,
  MODALITY_CUES, PAST_AUX, FUTURE_AUX, AUTHORITY_CUES, REPORT_VERBS,
  EVALUATIVE_PREDICATES, SUBORDINATORS, PRONOUN_SUBJECTS, FRAMING_WORDS,
  FUNCTION_WORDS,
} from "./tables.ts";
import { parseNumber, parseDate, parseMoney } from "./parse.ts";

export interface Policy {
  // normalized surface -> list of canonical entity ids (length>1 => ambiguous)
  aliases: Record<string, string[]>;
  // canonical ids that are ORG_WIDE (sponsors, products)
  orgWide: string[];
}

const GENERIC_EVENT_NOUNS = [
  "the event", "this event", "the meetup", "our meetup", "the session",
  "the workshop", "the conference", "the meeting", "meetup", "session",
  "workshop", "conference",
];
const GENERIC_SUBJECT_NOUNS = new Set([
  "entry", "registration", "venue", "hall", "tickets", "ticket", "talks",
  "talk", "room", "team", "sponsor", "doors", "snacks", "parking", "access",
]);

export interface TypedClause {
  clauseId: string;
  sentenceId: string;
  text: string;
  connector: string | null;
  kind: "framing" | "fact" | "hold";
  reason?: string;
  slots?: Slots;
  sourceFactHint?: string;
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
  for (const cue of NEGATION_CUES) {
    if (cue === "n't") { if (/n't\b/.test(low)) n++; continue; }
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
      // target by position: "only" before the value => number; before subject => subject
      const idxOnly = low.indexOf("only");
      const subj = (roles.subject ?? "").toLowerCase();
      const val = (roles.value ?? "").toLowerCase();
      const ctx = (roles.context ?? []).join(" ").toLowerCase();
      const idxSubj = subj ? low.indexOf(subj) : -1;
      const idxVal = val ? low.indexOf(val) : -1;
      if (ctx && low.indexOf("only for") >= 0) target = "context";
      else if (idxVal >= 0 && idxOnly < idxVal && (idxSubj < 0 || idxOnly > idxSubj)) target = "number";
      else target = "subject";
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
    return s < v && v < r;
  }
  return true;
}

function tooComplex(text: string): boolean {
  const low = text.toLowerCase();
  if (SUBORDINATORS.some((w) => hasWord(low, w))) return true;
  if (REPORT_VERBS.some((w) => hasWord(low, w))) return true;
  if (EVALUATIVE_PREDICATES.some((w) => hasWord(low, w))) return true;
  return false;
}

function isFraming(text: string): boolean {
  const toks = tokenize(text);
  if (toks.length === 0) return false;
  if (/\d/.test(text)) return false;
  return toks.every((t) => FRAMING_WORDS.has(t));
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
      if (/[a-z][A-Z]/.test(w)) return { ok: false, reason: "unknown word" }; // camelCase brand (eBay)
      if (/^[A-Z]{2,4}$/.test(w)) continue; // short acronym (GPU)
      if (!/^[A-Z]/.test(w)) continue; // lowercase word: leftover rule carries it
      const lower = w.toLowerCase();
      const allowed = w === firstWord || entityTokens.has(lower) || isMonthOrWeekday(lower) || FUNCTION_WORDS.has(lower);
      if (!allowed) return { ok: false, reason: "unknown word" };
    }
  }

  const leftovers: string[] = [];
  for (const t of toks) {
    if (consumed.has(t)) continue;
    if (FUNCTION_WORDS.has(t)) continue;
    if (FRAMING_WORDS.has(t)) continue; // greeting / CTA words carry no claim
    if (/^\d+$/.test(t)) continue; // numerals handled by value parse
    leftovers.push(t);
  }
  if (leftovers.length > 0) return { ok: false, reason: `unparsed words: ${leftovers[0]}` };
  return { ok: true };
}

function isMonthOrWeekday(w: string): boolean {
  return /^(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/.test(w);
}

// Type one clause. isSource controls unreduced-vs-hold wording only.
export function typeClause(c: ExtractedClause, eventId: string, policy: Policy): TypedClause {
  const base = { clauseId: c.clauseId, sentenceId: c.sentenceId, text: c.text, connector: c.connector ?? null, sourceFactHint: c.sourceFactHint };
  const text = c.text;

  if (isFraming(text)) return { ...base, kind: "framing" };
  if (tooComplex(text)) return { ...base, kind: "hold", reason: "too_complex" };

  const neg = countNegation(text);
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

  // Frame-order check (spec 5.2 step 1): roles must sit in the order the frame
  // fixes, read from the clause text, NOT from Nova's labels. This is where a
  // model that swaps subject/object (O6) dies.
  if (!frameOrderOk(c.frame, text, roles)) return { ...base, kind: "hold", reason: "slot subject" };

  const consumedCues: string[] = [];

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
      // separate the unit word(s) from the numeric portion
      const toks = tokenize(roles.value);
      for (const w of toks) {
        if (UNITS[w]) { unit = UNITS[w]; break; }
      }
      const numText = toks.filter((t) => !UNITS[t]).join(" ").replace(/\+$/, "");
      const np = parseNumber(numText);
      if (np.relative) return { ...base, kind: "hold", reason: "relative number" };
      num = np.value;
      if (num !== null && unit === null) unit = "NONE";
    }
  }

  // date
  let date = null as Slots["date"];
  if (roles.date) {
    const dp = parseDate(roles.date);
    if (dp.relative) return { ...base, kind: "hold", reason: "relative date" };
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
  const context = (roles.context ?? []).map((x) => x.trim().toLowerCase()).sort();

  // leftover + unknown-word check
  const lo = leftoverCheck(text, roles, relVerb, consumedCues, policy);
  if (!lo.ok) return { ...base, kind: "hold", reason: lo.reason };

  // subject/object by frame (role order), honoring converse synonyms
  let subject = subjRes.canonical ?? "THIS_EVENT";
  let object: string | null = roles.object ? resolveSubject(roles.object, policy).canonical ?? roles.object.toLowerCase() : null;
  let recipient: string | null = roles.recipient ? resolveSubject(roles.recipient, policy).canonical ?? null : null;
  if (converse) {
    // converse synonym keeps the DECLARED order: subject stays the surface subject.
    // (handled by the stub placing surfaces in declared order)
  }
  // F9 status: authority carries FREE/OPEN/etc; object cleared
  if (relationId === "STATUS" && roles.status) object = null;
  // F10 enumeration: fold the item set into one normalized object
  if (relationId === "TOPIC" && roles.topics) {
    object = roles.topics.map((t) => t.trim().toLowerCase()).sort().join("|");
  }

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

// Apply the coordinate-taint rule across a sentence's clauses.
export function applyTaint(clauses: TypedClause[]): TypedClause[] {
  const bySentence = new Map<string, TypedClause[]>();
  for (const c of clauses) {
    const arr = bySentence.get(c.sentenceId) ?? [];
    arr.push(c);
    bySentence.set(c.sentenceId, arr);
  }
  const COORD = new Set([";", ":", "-", "but", "or"]);
  const tainted = new Set<string>();
  for (const arr of bySentence.values()) {
    if (arr.length < 2) continue;
    // A sentence split by any coordinate connector (; : - but or) has no clause
    // that independently asserts its fact (brief rule c; fail closed). Adjunct
    // splits (connector null) are untouched.
    const coordinated = arr.some((c) => c.connector && COORD.has(c.connector));
    if (!coordinated) continue;
    for (const c of arr) if (c.kind === "fact") tainted.add(c.clauseId);
  }
  return clauses.map((c) =>
    tainted.has(c.clauseId) ? { ...c, kind: "hold", reason: "tainted: coordinate sibling corrects or does not assert the fact" } : c,
  );
}

export function typeExtraction(ex: Extraction, eventId: string, policy: Policy): TypedClause[] {
  const typed = ex.clauses.map((c) => typeClause(c, eventId, policy));
  return applyTaint(typed);
}
