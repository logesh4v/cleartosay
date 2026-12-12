// Deterministic typing pipeline: turn an extractor's clause proposals into
// typed facts, re-deriving every cue from the clause text and failing closed.
// No model runs here.

import type { Slots, AuthorityTag, Comparator, Tense, Modality } from "./types.ts";
import type { ExtractedClause, Extraction, Roles, RoleSpans, Span } from "./extractor.ts";
import {
  RELATIONS, UNITS, COMPARATOR_CUES, DATE_COMPARATOR_CUES, NEGATION_CUES,
  MODALITY_CUES, PAST_AUX, FUTURE_AUX, AUTHORITY_CUES,
  EVALUATIVE_PREDICATES, SUBORDINATORS, PRONOUN_SUBJECTS, POSSESSIVE_DETERMINERS,
  FRAMING_WORDS, FUNCTION_WORDS, ASSERTIVE_REPORT_VERBS, HEARSAY_REPORT_VERBS,
  HEDGE_LABELS, EVENT_VOCAB, REPORT_VERB_FORMS, COMMUNICATION_VERB_FORMS, REPORTER_NOUNS, REPORTER_DETERMINERS,
  REPORT_ADVERBS, CONDITION_PARTICLES, CONDITION_VERB_FORMS, CONDITION_STATES,
  CONDITION_NOUNS, CONDITION_MODIFIERS, CONDITION_NAME_HEADS, ORDINAL_WORDS,
  CONDITION_VERB_SHAPES, CONDITION_NAME_CLASS, NOUN_NUMBER, ROMAN_LETTER_IDS, ROLE_DETERMINERS,
  CASE_FOLD_WORDS, PROGRESSIVE_FORMS,
} from "./tables.ts";
import type { NounClass } from "./tables.ts";
import { parseNumber, parseDate, parseMoney, parseMoneyRange, hasCurrencyMarker, normalizeUrl, isNumberWord } from "./parse.ts";
import type { DateOrder } from "./parse.ts";

export interface Policy {
  // normalized surface -> list of canonical entity ids (length>1 => ambiguous)
  aliases: Record<string, string[]>;
  // canonical ids that are ORG_WIDE (sponsors, products)
  orgWide: string[];
  // numeric-date order ("03/04/2027"); default day-first (DMY)
  dateOrder?: DateOrder;
  // eventId -> exact approved hashtag bodies (no "#"), set by the admin.
  // Absent or empty => every hashtag HOLDs (REDTEAM7 invariant 1).
  hashtags?: Record<string, string[]>;
  // REDTEAM16: alias keys (lower case, as in `aliases`) whose case variants the
  // admin DECLARES to be one entity ("github" => GitHub == Github == github).
  // The only way two differently-cased surfaces share an identity; nothing is
  // inferred from lower-casing. A key not present in `aliases` is ignored.
  caseInsensitive?: string[];
  // REDTEAM18: alias key -> the one canonical written form of that PROPER
  // alias ("community hub" => "Community Hub"), declared by the admin. Two
  // configured aliases of the same single canonical entity compare as that
  // entity only when each is written exactly in its declared form. An alias
  // with no declared form (or written any other way) keeps the exact
  // per-alias identity. A form whose lower case is not its key is ignored.
  properForms?: Record<string, string>;
  // REDTEAM29: canonical entity id -> grammatical number, declared by the
  // admin ("devops-ninjas" => "pl"). The only source of number for a name the
  // closed noun table does not list; nothing is inferred from capitals.
  entityNumber?: Record<string, "sg" | "pl">;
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
  // REDTEAM4 usefulness: closed passive provision statuses and a dietary status.
  provided: "PROVIDED", offered: "OFFERED", vegan: "VEGAN",
  // Closed event-language values ("The session is in English", "The workshop
  // language is Tamil"). Only these names; "Polish" is deliberately absent so
  // it can never fold onto "polish".
  english: "LANG_ENGLISH", tamil: "LANG_TAMIL", hindi: "LANG_HINDI",
  telugu: "LANG_TELUGU", kannada: "LANG_KANNADA", malayalam: "LANG_MALAYALAM",
  marathi: "LANG_MARATHI", bengali: "LANG_BENGALI",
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
  disjunct?: boolean; // its sentence joins clauses with "or" (raw-derived connector)
  hedge?: boolean; // carries an uncertainty label ("unconfirmed")
  subjectKey?: string; // resolved subject, when the spans were sound (lifecycle taint scope)
  markerText?: string; // fact clause text with entity and link spans blanked (lexical correction scan)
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
  // REDTEAM28 fix A: the copula of "going to" keeps its own tense; licensedBe
  // has already required exactly one agreeing copula before it.
  if (/\b(was|were)\s+(not\s+)?going to\b/.test(low)) return "PAST_FUTURE";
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
  // REDTEAM31 fix D: a closed progressive form types as its lemma's relation;
  // verbGroup requires the be-form before it and marks PROGRESSIVE
  if (Object.hasOwn(PROGRESSIVE_FORMS, v)) return resolveRelation(PROGRESSIVE_FORMS[v]);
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
  // lower-cased here ONLY to classify pronoun / generic-event shapes; the
  // subject's identity comes from entityIdentity below.
  let s = raw.trim().toLowerCase();
  // a subject led by a possessive pronoun has an unresolved referent ("its doors")
  const firstWord = s.split(/\s+/)[0];
  if (POSSESSIVE_DETERMINERS.includes(firstWord)) return { pronoun: true };
  const stripped = s.replace(/^(the|a|an|our|this)\s+/, "");
  if (PRONOUN_SUBJECTS.includes(stripped) || PRONOUN_SUBJECTS.includes(s)) return { pronoun: true };
  const ent = entityIdentity(raw, policy);
  // REDTEAM15: the generic-event shape is read from the case-preserving folded
  // surface, so "The Workshop" (a name) is not "the workshop" (this event).
  // REDTEAM16: an EXACT closed shape only. A longer surface that merely
  // contains a generic noun ("workshop alpha", "the conference red") resolves
  // through its own policy identity and never becomes THIS_EVENT (RT16-D01-D08).
  if (GENERIC_EVENT_NOUNS.includes(ent.folded)) return { canonical: "THIS_EVENT" };
  if (ent.ambiguous) return { ambiguous: true };
  return { canonical: ent.key, orgWide: policy.orgWide.includes(ent.base) };
}

// ---------------------------------------------------------------------------
// REDTEAM15 invariant: ONE entity-identity function. Every entity slot
// (subject, object, recipient, F5 location / venue id, F10 topic item) and the
// reporter of an attribution gets its compared identity here and nowhere else;
// the source-scan tests (invariants15/16/17) fail if a slot is built another way.
// REDTEAM17 invariant: identity is resolved ONCE, from the surface and the
// policy alone. It takes no clause position: the same written entity has the
// same key at a sentence start, after a decoration or heading, in a
// continuation clause and after a report prefix (RT17-A, RT17-C).
//   - A leading determiner (the/a/an/this/our, any case) is typed by
//     nounRole/quant, never identity, and is dropped from the surface.
//   - A configured alias is a proper name unless the policy declares it a
//     common noun (Policy.caseInsensitive). A proper alias keeps its exact
//     case-preserving surface ("Entry" != "entry", "GitHub" != "Github"); a
//     declared common alias is case-free. The declaration applies only to the
//     alias key it names.
//   - A word that is not a configured alias folds case anywhere only when it
//     is an ordinary closed common word (CASE_FOLD_WORDS, tables.ts). Every
//     other unconfigured surface keeps its exact case ("Hall 2B" != "Hall 2b"),
//     because the verifier cannot tell an unconfigured name from a noun.
// The key is also the lifecycle scope (candidate, conflict, cancellation,
// retirement, taint - verify.ts) and the reporter identity (reportAttribution).
// `folded` is the surface with only the determiner lower-cased, for the
// case-aware generic-event shape ("the workshop" yes, "the Workshop" no).
export interface EntityIdentity { key: string; base: string; folded: string; ambiguous: boolean; }
export function entityIdentity(surface: string, policy: Policy): EntityIdentity {
  const words = surface.trim().split(/\s+/).filter(Boolean);
  if (words.length && ROLE_DETERMINERS.has(words[0].toLowerCase())) words[0] = words[0].toLowerCase();
  const folded = words.join(" ");
  // REDTEAM35 cause 1: a determiner-led surface that is itself a configured
  // alias keeps its complete form. The determiner is part of which alias the
  // admin declared ("the north desk" => north-the, "our north desk" =>
  // north-our), so the full form is resolved as that alias here and never
  // stripped and looked up again as the bare name.
  if (words.length > 1 && ROLE_DETERMINERS.has(words[0]) && Object.hasOwn(policy.aliases, folded.toLowerCase())) {
    return aliasIdentity(folded.toLowerCase(), folded, folded, policy);
  }
  if (words.length > 1 && ROLE_DETERMINERS.has(words[0])) words.shift();
  const surfaceId = words.join(" ");
  return aliasIdentity(surfaceId.toLowerCase(), surfaceId, folded, policy);
}
// The alias step of entityIdentity, also called directly with an alias key the
// report-prefix grammar already selected (parseReportPrefix), so the reporter
// is looked up once and its own declaration is the one applied (RT17-B).
// REDTEAM19: a lead determiner is grammar, so its case is folded on both the
// declared form and the written alias before they are compared ("The Lead
// Organiser" at a sentence start == "the Lead Organiser" mid-sentence). Every
// other word keeps its exact case.
function foldLeadDet(s: string): string {
  const words = s.split(" ");
  if (words.length > 1 && ROLE_DETERMINERS.has(words[0].toLowerCase())) words[0] = words[0].toLowerCase();
  return words.join(" ");
}
// REDTEAM19: the one canonical-entity key. A declared common alias and a
// proper alias written in its declared form both resolve here, so synonyms of
// one id compare equal whether each is common or proper (RT19-R41-R46). The
// common/proper metadata only VALIDATES each written alias; an invalid
// proper-case spelling never reaches this key.
const canonKey = (base: string) => `${base}|canon|`;
function aliasIdentity(lookup: string, exact: string, folded: string, policy: Policy): EntityIdentity {
  const ids = Object.hasOwn(policy.aliases, lookup) ? policy.aliases[lookup] : undefined;
  if (ids && ids.length > 1) return { key: `AMBIGUOUS:${lookup}`, base: lookup, folded, ambiguous: true };
  const base = ids && ids.length === 1 ? ids[0] : lookup;
  // declared common noun: the policy, not the verifier, says case is not identity
  if (ids && policy.caseInsensitive?.includes(lookup)) return { key: canonKey(base), base, folded, ambiguous: false };
  // an unconfigured ordinary closed common word
  if (!ids && CASE_FOLD_WORDS.has(lookup)) return { key: `${base}|case:*common*`, base, folded, ambiguous: false };
  // REDTEAM18: a proper alias written exactly in its declared canonical form
  // is the canonical entity itself, so declared synonyms ("Community Hub",
  // "Member Centre") of one id compare equal (RT18-R07, R08). Nothing is
  // inferred: no declared form, or any other casing, falls through to exact.
  // REDTEAM19: a determiner-led alias is validated against its FULL written
  // form, determiner included (RT19-R35).
  const declared = ids && Object.hasOwn(policy.properForms ?? {}, lookup) ? policy.properForms![lookup] : undefined;
  const form = typeof declared === "string" ? foldLeadDet(declared) : undefined;
  exact = foldLeadDet(exact);
  if (ids && typeof form === "string" && form.toLowerCase() === lookup && form === exact) {
    return { key: canonKey(base), base, folded, ambiguous: false };
  }
  // a configured alias with no common-noun declaration is a proper name: exact
  // case. The alias key is carried so a case-only mismatch can name it
  // (verify.ts undeclaredAliasCase) without ever changing the verdict.
  if (ids) return { key: `${base}|proper:${lookup}|case:${exact}|`, base, folded, ambiguous: false };
  return { key: `${base}|case:${exact}`, base, folded, ambiguous: false };
}

// REDTEAM5 invariant 3: every "only" occurrence is located by position and
// scoped against this clause's own role spans. More than one occurrence, or
// one whose scope is not one of the four fixed positions, is ambiguous and
// HOLDs (RT5-A21, A22, A32, A33). Positions: directly before the subject span
// (subject), directly before a context span that starts with "for" (context),
// directly before the value span (number), or clause-final after every role
// span (number, the legacy "80 seats only" / "badges only" tag).
function onlyScope(text: string, list: NamedSpan[]): { target?: string; hold?: string } {
  const occ = [...text.matchAll(/(?<![\p{L}\p{N}])only(?![\p{L}\p{N}])/giu)].map((m) => m.index!);
  if (occ.length === 0) return {};
  if (occ.length > 1) return { hold: "ambiguous only" };
  const at = occ[0], after = at + 4;
  const directlyBefore = (sp?: Span) => !!sp && sp.start >= after && /^\s+$/.test(text.slice(after, sp.start));
  const find = (role: string) => list.filter((n) => n.role === role).map((n) => n.span);
  if (find("context").some((sp) => directlyBefore(sp) && /^for\b/i.test(text.slice(sp.start, sp.end)))) return { target: "context" };
  if (find("subject").some(directlyBefore)) return { target: "subject" };
  if (find("value").some(directlyBefore)) return { target: "number" };
  const lastEnd = Math.max(...list.map((n) => n.span.end), 0);
  if (at >= lastEnd && /^[\s\p{P}]*$/u.test(text.slice(after))) return { target: "number" };
  return { hold: "ambiguous only" };
}

function normalizeAuthority(text: string, list: NamedSpan[]): { tags: AuthorityTag[]; phrases: string[]; hold?: string } {
  const low = text.toLowerCase();
  const tags: AuthorityTag[] = [];
  const phrases: string[] = [];
  for (const cue of AUTHORITY_CUES) {
    if (!hasWord(low, cue.phrase)) continue;
    phrases.push(cue.phrase);
    let target = cue.defaultTarget ?? "self";
    if (cue.tag === "ONLY") {
      const os = onlyScope(text, list);
      if (os.hold) return { tags: [], phrases: [], hold: os.hold };
      target = os.target!;
    }
    tags.push({ tag: cue.tag, target });
  }
  // sort for stable set comparison
  tags.sort((a, b) => (a.tag + a.target).localeCompare(b.tag + b.target));
  return { tags, phrases };
}

// ---------------------------------------------------------------------------
// REDTEAM4 invariant 1: text integrity. A clause is typed only when its text is
// NFC, carries no control/format/private/unassigned/combining code point, no
// non-ASCII space or digit, and every letter is Latin script. Invisible joiners,
// combining accents and Cyrillic/Greek look-alikes therefore HOLD before any
// comparison (A10-A13). shortcut: Latin-only, widen with a confusables table
// when non-Latin posts are in scope.
// ---------------------------------------------------------------------------
// REDTEAM6 invariant 4: ill-formed UTF-16 (a lone high or low surrogate) is
// rejected first, by the platform check and by \p{Cs}, before NFC or any URL
// normalisation sees it (RT6-C08, C09).
const UNSAFE_CHAR = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}\p{M}\p{Zl}\p{Zp}]/u;
export function textUnsafe(t: string): boolean {
  if (!t.isWellFormed()) return true;
  if (t.normalize("NFC") !== t) return true;
  if (UNSAFE_CHAR.test(t)) return true;
  for (const ch of t) {
    if (/\p{Zs}/u.test(ch) && ch !== " ") return true;
    if (/\p{L}/u.test(ch) && !/\p{Script=Latin}/u.test(ch)) return true;
    if (/\p{N}/u.test(ch) && !/[0-9]/.test(ch)) return true;
  }
  return false;
}

// Raw-text safety (REDTEAM5 invariant 1): the same integrity check, run on the
// whole RAW draft/source before any extraction is trusted, so a model cannot
// launder an invisible joiner by returning a clean clause (RT5-A12, A13).
// Line breaks and tabs are the only control characters a post may carry.
// REDTEAM6 invariant 6: the one other mark a post may carry is the emoji
// variation selector U+FE0F directly after an allowlisted decoration emoji
// ("🎟️"). Anywhere else (after a letter, RT6-C07) it stays unsafe, and inside
// a clause textUnsafe still rejects it.
export function rawUnsafe(raw: string): boolean {
  let t = "";
  let prev = "";
  for (const ch of raw.replace(/\r\n|[\n\r\t]/g, " ")) {
    if (ch === "\ufe0f" && DECOR_EMOJI.has(prev)) { prev = ch; continue; }
    t += ch;
    prev = ch;
  }
  return textUnsafe(t);
}

// ---------------------------------------------------------------------------
// REDTEAM6 invariants 1, 2 and 6: the deterministic gap lexer.
//
// Gaps (raw text between bound clauses) are lexed by POSITION:
// - an EDGE gap (draft/source start or end, or any gap holding a sentence
//   terminator . ! ? or a line break) may hold whitespace, terminators, the
//   closed EDGE_PUNCT wrappers/bullets, and - as decoration - allowlisted
//   emoji (optionally + U+FE0F), line-start bullets ("1.", "+", "- [x]",
//   "---") and an exact admin-approved hashtag (never in a lifecycle scan);
// - an INNER gap (between two clauses of one sentence) may hold only
//   whitespace, , ; : - en/em dash and at most one connector word. Any other
//   character ("/", "//", "\", "|", "&", brackets, emoji, hashtags) fails the
//   whole extraction, so an alternative never becomes two independent facts
//   (RT6-B11-B13).
// A question mark anywhere in a gap marks its sentence interrogative and every
// clause of that sentence HOLDs (RT6-B07-B10). A quotation mark anywhere in the
// raw text (outside a letter'letter apostrophe) marks every clause quoted and
// HOLDs (RT6-B01-B04): classification runs on the whole raw text, before any
// punctuation is set aside. Decoration never sits inside a clause, so it can
// never satisfy, alter or erase a fact.
// ---------------------------------------------------------------------------
export const DECOR_EMOJI = new Set([
  "\u2705", "\u2611", "\u2714", "\u{1F4CD}", "\u{1F4C5}", "\u{1F4C6}", "\u{1F5D3}",
  "\u{1F39F}", "\u{1F3AB}", "\u{1F449}", "\u{1F447}", "\u27A1", "\u{1F4E2}", "\u{1F4E3}",
  "\u{1F389}", "\u{1F38A}", "\u2728", "\u{1F680}", "\u{1F4A1}", "\u{1F4CC}", "\u23F0",
  "\u{1F3A4}", "\u2B50", "\u{1F31F}", "\u{1F4BB}", "\u{1F44B}", "\u{1F64C}", "\u{1F44F}",
  "\u{1F91D}", "\u{1F4DD}", "\u{1F517}", "\u{1F4DA}",
]);
// REDTEAM7 invariant 1: hashtags are decoration ONLY when the admin approved
// that exact hashtag for this event (Policy.hashtags, trusted config like
// lifecycle metadata). The body is compared exactly, case included, without
// the "#". Any other hashtag fails provenance and HOLDs; with no list, every
// hashtag HOLDs. A denylist cannot prove an unseen word carries no claim
// (RT7-A01-A24), so none is kept. An approved hashtag sits only in an edge
// gap and is never part of a clause, so it never satisfies or alters a fact.
export type HashtagAllow = ReadonlySet<string>;
export const NO_HASHTAGS: HashtagAllow = new Set();
export function approvedHashtags(policy: Policy, eventId: string): HashtagAllow {
  const list = policy.hashtags?.[eventId];
  return Array.isArray(list) ? new Set(list.filter((h) => typeof h === "string")) : NO_HASHTAGS;
}
const QUESTION_CH = /[?\u00bf\u203d\u2047-\u2049\u2e2e\uff1f]/u;
// "#", full-width "＃" and small "﹟": any of them inside a clause HOLDs.
const HASH_CH = /[#\uff03\ufe5f]/u;
// A LINK span is a validated URL only when it is one whole http(s) URL; a
// plain material location ("on the event page") is not, so "#" in it HOLDs.
function isHttpUrl(s: string): boolean {
  if (!/^https?:\/\/[^\s]+$/i.test(s) || /[\uff03\ufe5f]/u.test(s)) return false;
  try { const u = new URL(s); return (u.protocol === "http:" || u.protocol === "https:") && !!u.host; } catch { return false; }
}
// REDTEAM17: why a LINK role may not be compared, or null.
// REDTEAM18: a link is either a strictly valid URL or HOLD. Any surface that
// begins with a URI scheme ("https:", "ftp:", "x:") is URL-shaped: if the URL
// parser rejects it, or any "%" is not followed by two hex digits, it HOLDs
// "url form" and never falls back to a material location (RT18-C01-C12).
// Only a surface that is not URL-shaped ("Event Page") is a material location
// compared by normalizeUrl's fallback.
export const URI_SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const BAD_PERCENT = /%(?![0-9A-Fa-f]{2})/;
// REDTEAM19: a surface with no scheme that still names a network destination
// (scheme-relative "//host", a "www." host, an IPv4 host, an IDN or Punycode
// host, or a dotted DNS-like host followed by a path, query or fragment) is
// URL-shaped too. It must carry explicit http:// or https://, so it HOLDs
// "url form" and never becomes a material location (RT19-A01-A07). Any token
// of the surface counts ("the page at www.x.example"). Only a phrase with no
// such token ("Event Page") is a material location.
const DNS_LABEL = "[\\p{L}\\p{N}](?:[\\p{L}\\p{N}-]*[\\p{L}\\p{N}])?";
const NETWORK_TOKEN = new RegExp([
  "^//",                                            // scheme-relative
  "^[a-z][a-z0-9+.-]*://",                          // a URL inside a longer phrase
  `^(?:${DNS_LABEL}\\.)+\\p{L}{2,}\\.?$`,              // a bare DNS host ("clear.example")
  "^www\\.",                                        // www. host
  "^\\d{1,3}(?:\\.\\d{1,3}){3}(?:[:/?#]|$)",          // IPv4 host
  `^(?:${DNS_LABEL}\\.)*xn--`,                       // Punycode label
  `^(?:${DNS_LABEL}\\.)+${DNS_LABEL}\\.?(?::\\d+)?[/?#]`, // DNS host + path/query/fragment
].join("|"), "iu");
// an IDN host: a dotted DNS-like token with a non-ASCII letter in it
const IDN_TOKEN = new RegExp(`^(?:${DNS_LABEL}\\.)+${DNS_LABEL}\\.?(?:[:/?#]|$)`, "u");
export function networkShaped(link: string): boolean {
  return link.split(/\s+/).filter(Boolean).some((t) =>
    NETWORK_TOKEN.test(t) || (IDN_TOKEN.test(t) && /[^\x00-\x7f]/.test(t.split(/[:/?#]/)[0])));
}
// REDTEAM20: the material-location route is an ALLOWLIST, not a list of bad
// shapes. A LINK surface with no URI scheme may be a material location only
// when it is plain words of letters separated by single spaces ("Event Page",
// "the shared folder"). Any other character (. / \ : @ ~ _ # ? % ( ) [ ] < >,
// a digit, a tab, a double space) HOLDs "url form": the surface must then be
// one strict http(s) URL (RT20-A01-A23: odd hosts, IPv6, emails, handles,
// single-label hosts, wrapped hosts, local/relative/UNC paths).
// networkShaped above is kept as the first rule; this one subsumes it.
const MATERIAL_PHRASE = /^\p{L}+(?: \p{L}+)*$/u;
export function materialPhrase(link: string): boolean {
  return MATERIAL_PHRASE.test(link);
}
function linkReason(link: string): string | null {
  if (!URI_SCHEME.test(link) && networkShaped(link)) return "url form";
  if (!URI_SCHEME.test(link) && !materialPhrase(link)) return "url form";
  if (!URI_SCHEME.test(link)) return null;
  let url: URL;
  try { url = new URL(link); } catch { return "url form"; }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "url scheme";
  if (!/^https?:\/\/[^/\\]/i.test(link) || link.includes("\\")) return "url form";
  if (BAD_PERCENT.test(link)) return "url form";
  // an empty userinfo ("https://@host") parses to an empty username (RT16-E04)
  if (url.username !== "" || url.password !== "" || /^https?:\/\/[^/?#]*@/i.test(link)) return "url userinfo";
  return null;
}
const QUOTE_CH = /["`\u00ab\u00bb\u2018-\u201f\u2039\u203a\u2e42\u300c-\u300f\u301d-\u301f\uff02\uff07]/u;
// Raw-text quotation: any quote mark, or a straight/curly single quote that is
// not an apostrophe between two letters ("Asha's"). Fail-closed: a possessive
// plural ("attendees' badges") also counts as quoted.
export function rawQuoted(raw: string): boolean {
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch !== "'" && !QUOTE_CH.test(ch)) continue;
    if ((ch === "'" || ch === "\u2019") && /\p{L}/u.test(raw[i - 1] ?? "") && /\p{L}/u.test(raw[i + 1] ?? "")) continue;
    return true;
  }
  return false;
}
const EDGE_PUNCT = new Set([".", "!", ",", ":", ";", "(", ")", "[", "]", "_", "*", "-", "\u2013", "\u2014", "\u2022", "\u00b7"]);
const INNER_PUNCT = new Set([",", ";", ":", "-", "\u2013", "\u2014"]);
const LINE_BULLETS = [
  /\d{1,2}[.)](?=[ \t])/y, // "1. " / "2) "
  /[-*+\u2022\u2013\u2014](?:[ \t]+\[[xX]\])?(?=[ \t])/y, // "- ", "+ ", "- [x] "
  /\[[xX]\](?=[ \t])/y, // "[x] "
  /(?:-{3,}|\*{3,}|_{3,})(?=[ \t]*(?:\r|\n))/y, // "---" rule line
];
const GAP_WORD_Y = /[\p{L}\p{N}]+(?:['\u2019-][\p{L}\p{N}]+)*/uy;
const HASHTAG_Y = /#([A-Za-z0-9_]+)(?![\p{L}\p{N}_])/uy;
interface GapLex { ok: boolean; words: number[]; terminators: number[]; questions: number[]; }
// Lex raw[from, to). Positions returned are relative to `from`.
function lexGap(raw: string, from: number, to: number, edge: boolean, tags: HashtagAllow): GapLex {
  const r: GapLex = { ok: true, words: [], terminators: [], questions: [] };
  const bad = (): GapLex => ({ ...r, ok: false });
  const lineStart = (i: number) => {
    let j = i - 1;
    while (j >= 0 && (raw[j] === " " || raw[j] === "\t")) j--;
    return j < 0 || raw[j] === "\n" || raw[j] === "\r";
  };
  const sticky = (re: RegExp, i: number) => { re.lastIndex = i; const m = re.exec(raw); return m && i + m[0].length <= to ? m : null; };
  let i = from;
  while (i < to) {
    const ch = raw[i];
    if (/\s/.test(ch)) { if (ch === "\n" || ch === "\r") r.terminators.push(i - from); i++; continue; }
    if (edge && lineStart(i)) {
      const m = LINE_BULLETS.map((re) => sticky(re, i)).find((x) => x);
      if (m) { i += m[0].length; continue; }
    }
    const cp = String.fromCodePoint(raw.codePointAt(i)!);
    if (edge && DECOR_EMOJI.has(cp)) { i += cp.length; if (raw[i] === "\ufe0f" && i < to) i++; continue; }
    if (ch === "#") {
      const m = sticky(HASHTAG_Y, i);
      // only an exact admin-approved hashtag, only in an edge gap; verify.ts
      // strips it before any lexical lifecycle scan so it never marks a correction
      if (!edge || !m || !tags.has(m[1])) return bad();
      i += m[0].length;
      continue;
    }
    const w = sticky(GAP_WORD_Y, i);
    if (w) { r.words.push(i - from); i += w[0].length; continue; }
    if (QUESTION_CH.test(ch)) { r.questions.push(i - from); r.terminators.push(i - from); i++; continue; }
    if (ch === "'" || QUOTE_CH.test(ch)) { i++; continue; } // raw-level rawQuoted() HOLDs these
    // an unchecked box "[ ]" marks an item not done: never decoration
    if (ch === "[" && sticky(/\[[ \t]*\]/y, i)) return bad();
    if (edge ? EDGE_PUNCT.has(ch) : INNER_PUNCT.has(ch)) { if (ch === "." || ch === "!") r.terminators.push(i - from); i++; continue; }
    return bad();
  }
  return r;
}

// ---------------------------------------------------------------------------
// REDTEAM5 invariant 1: raw-text provenance and tiling. Every clause carries
// start/end offsets into the RAW text. Code slices the raw text, requires
// exact equality with the clause text and strictly increasing, non-overlapping
// clauses. Gaps between clauses are checked by the position-specific gap lexer
// above (REDTEAM6): inside a sentence at most one coordinator word; at a
// sentence start of a SOURCE, one "Heading:" (reported to the caller). Any
// other uncovered word, symbol or emoji fails the whole extraction. Sentence
// identity (a terminator . ! ? or a line break in a gap) and every connector
// are derived here from raw text; the extractor's sentenceId/connector are
// overwritten and never read. The raw quotation and per-sentence question
// classification is written to rawHold on every clause, overwriting anything
// the extractor sent.
// ---------------------------------------------------------------------------
const CONNECTOR_WORDS = new Set(["and", "but", "or", "while", "whereas"]);
export interface Provenance {
  ok: boolean;
  reason?: string;
  clauses: ExtractedClause[]; // offsets verified, sentenceId/connector/rawHold code-derived
  headings: string[]; // lower-cased "Heading:" labels found at source sentence starts
}
const wordsIn = (gap: string, lex: GapLex, from: number, to: number) =>
  lex.words.filter((p) => p >= from && p < to).map((p) => (gap.slice(p).match(/^[\p{L}\p{N}]+(?:['\u2019-][\p{L}\p{N}]+)*/u) ?? [""])[0]);
// "Updated:", "Latest change:" at a sentence start; letters and spaces, <= 3 words.
const HEADING = /^\s*([A-Za-z]+(?: [A-Za-z]+){0,2})\s*:\s*$/;
export function bindProvenance(ex: Extraction, raw: string, side: "draft" | "source", tags: HashtagAllow = NO_HASHTAGS): Provenance {
  const fail = (reason: string): Provenance => ({ ok: false, reason, clauses: [], headings: [] });
  if (typeof raw !== "string") return fail("provenance");
  if (!ex || !Array.isArray(ex.clauses)) return fail("provenance");
  if (ex.clauses.length === 0) return raw.trim() ? fail("provenance") : { ok: true, clauses: [], headings: [] };
  let prevEnd = 0;
  let sentence = 0;
  const headings: string[] = [];
  const out: ExtractedClause[] = [];
  const outSentence: number[] = [];
  const questionSentences = new Set<number>();
  for (let k = 0; k <= ex.clauses.length; k++) {
    const c = ex.clauses[k];
    let start = raw.length;
    if (c) {
      const { start: s, end: e, text } = c;
      if (!Number.isInteger(s) || !Number.isInteger(e) || typeof text !== "string") return fail("provenance");
      if (s! < prevEnd || e! <= s! || e! > raw.length) return fail("provenance");
      if (raw.slice(s, e) !== text) return fail("provenance");
      start = s!;
    }
    const gap = raw.slice(prevEnd, start);
    const first = k === 0;
    const last = !c;
    let g = lexGap(raw, prevEnd, start, true, tags);
    const edge = first || last || g.terminators.length > 0;
    if (!edge) g = lexGap(raw, prevEnd, start, false, tags);
    if (!g.ok) return fail("provenance");
    let connector: ExtractedClause["connector"] = null;
    if (edge) {
      // words before the last terminator belong to no clause
      const lastTerm = g.terminators.length ? g.terminators[g.terminators.length - 1] : -1;
      if (wordsIn(gap, g, 0, lastTerm + 1).length > 0) return fail("provenance");
      const afterWords = wordsIn(gap, g, lastTerm + 1, gap.length);
      // a question mark in the first or last gap marks that sentence; between
      // two sentences it marks both (fail-closed: "snacks. ? The lab ...")
      if (g.questions.length > 0) {
        questionSentences.add(sentence);
        if (!first && !last) questionSentences.add(sentence + 1);
      }
      if (last) { if (afterWords.length > 0) return fail("provenance"); break; }
      if (!first) sentence++;
      if (afterWords.length > 0) {
        const h = HEADING.exec(gap.slice(lastTerm + 1));
        if (!h || side !== "source") return fail("provenance");
        headings.push(h[1].toLowerCase());
      }
    } else {
      const words = wordsIn(gap, g, 0, gap.length);
      if (words.length > 1) return fail("provenance");
      if (words.length === 1) {
        const w = words[0].toLowerCase();
        if (!CONNECTOR_WORDS.has(w)) return fail("provenance");
        connector = w as ExtractedClause["connector"];
      } else if (gap.includes(";")) connector = ";";
      else if (gap.includes(":")) connector = ":";
      else if (/[-\u2013\u2014]/.test(gap)) connector = "-";
    }
    // a coordinator inside the clause text at its start is the same connector
    const lead = (c!.text.trimStart().match(/^[A-Za-z]+/) ?? [""])[0].toLowerCase();
    if (connector === null && !first && CONNECTOR_WORDS.has(lead)) connector = lead as ExtractedClause["connector"];
    out.push({ ...c!, sentenceId: `raw-s${sentence}`, connector });
    outSentence.push(sentence);
    prevEnd = c!.end!;
  }
  const quoted = rawQuoted(raw);
  const clauses = out.map((c, i) => {
    const rawHold = quoted ? "quotation" : questionSentences.has(outSentence[i]) ? "question" : undefined;
    const { rawHold: _ignored, ...rest } = c;
    return rawHold ? { ...rest, rawHold } : rest;
  });
  return { ok: true, clauses, headings };
}

// ---------------------------------------------------------------------------
// REDTEAM4 invariant 1: identity-bearing spans. Each role is an offset range
// into the OWNING clause text. Checked: integer bounds inside the clause,
// case-sensitive slice == surface (the only tolerance is the orthographic
// capital of a clause-initial span), no surrounding whitespace, no split
// surrogate pair, whole-token boundaries, and pairwise non-overlap. Equal
// surfaces are never merged and no surface is ever searched for.
// ---------------------------------------------------------------------------
const WORD_CH = /[\p{L}\p{N}]/u;
const isWordCh = (c: string | undefined) => !!c && WORD_CH.test(c);

// foldAt: the start of the embedded clause after an accepted report prefix
// ("The committee documented that | the workshop ..."). It is a clause start
// like the sentence start, so the same first-letter case fold applies there
// (REDTEAM12 R08/R09). Roles are read from the text slice, so the fold never
// changes a typed value.
// REDTEAM13: this fold only binds the offsets (role values are read from the
// text slice, in their own case). Case is compared in entityIdentity: only a
// clause-initial word of the closed CASE_FOLD_WORDS table folds there
// (REDTEAM15); a proper-name-capable word ("May", "Class", "GitHub") keeps it.
function spanReason(text: string, sp: unknown, foldAt = -1): string | null {
  if (!sp || typeof sp !== "object") return "role span";
  const { start, end, surface } = sp as Span;
  if (!Number.isInteger(start) || !Number.isInteger(end) || typeof surface !== "string") return "role span";
  if (start < 0 || end > text.length || start >= end) return "role span";
  const slice = text.slice(start, end);
  if (slice !== surface) {
    const initial = start === text.length - text.trimStart().length || start === foldAt;
    const foldOk = initial && slice.length === surface.length && slice.slice(1) === surface.slice(1)
      && slice[0].toLowerCase() === surface[0].toLowerCase();
    if (!foldOk) return "role span";
  }
  if (slice.trim() !== slice) return "role span";
  const cs = text.charCodeAt(start), ce = text.charCodeAt(end - 1);
  if (cs >= 0xdc00 && cs <= 0xdfff) return "role span";
  if (ce >= 0xd800 && ce <= 0xdbff) return "role span";
  if (isWordCh(slice[0]) && isWordCh(text[start - 1])) return "role span";
  if (isWordCh(slice[slice.length - 1]) && isWordCh(text[end])) return "role span";
  return null;
}

interface NamedSpan { role: string; span: Span; }
interface SpanCheck {
  ok: boolean;
  reason?: string;
  roles: Roles; // role surfaces read from the clause text slices, never from Nova
  list: NamedSpan[];
  implied: boolean; // subject implied (THIS_EVENT only)
  reflexive: boolean; // recipient is the subject span itself
  // REDTEAM29: the grammatical (surface) subject span, the anchor of the
  // auxiliary region and of subject-verb agreement. In the F7 agent passive
  // it is the object span ("Meena is replaced by Asha"), never the agent.
  surface?: Span;
}
// Frames whose schema has an implied THIS_EVENT subject: a bare date (F4),
// place (F5), topic enumeration (F10), link (F11) or fragment (F12). A verb
// frame such as F6
// "<subj> includes <obj>" never does, so "Workshop includes lunch" with no
// subject span HOLDs.
export const IMPLIED_SUBJECT_FRAMES = new Set(["F4", "F5", "F10", "F11", "F12"]);
function checkSpans(text: string, spans: RoleSpans | undefined, frame?: string, foldAt = -1): SpanCheck {
  const fail = (reason: string): SpanCheck => ({ ok: false, reason, roles: {}, list: [], implied: false, reflexive: false });
  if (!spans || typeof spans !== "object") return fail("role span");
  const list: NamedSpan[] = [];
  const single = ["relationVerb", "object", "recipient", "value", "date", "link", "status"] as const;
  // REDTEAM5 invariant 2: an absent subject field is not evidence of anything
  // and HOLDs (RT5-A17/A18). Only the explicit "implied" marker can resolve to
  // THIS_EVENT, and only on a frame whose schema allows an implied subject
  // (checked in typeClause).
  if (spans.subject === undefined || spans.subject === null) return fail(frame === "F7" ? "no agent" : "missing subject");
  if (spans.subject === "implied" && !IMPLIED_SUBJECT_FRAMES.has(frame ?? "")) return fail("missing subject");
  const implied = spans.subject === "implied";
  if (!implied) list.push({ role: "subject", span: spans.subject as Span });
  for (const k of single) if (spans[k] !== undefined) list.push({ role: k, span: spans[k] as Span });
  for (const k of ["topics", "context"] as const) {
    const arr = spans[k];
    if (arr === undefined) continue;
    if (!Array.isArray(arr) || arr.length === 0) return fail("role span");
    for (const sp of arr) list.push({ role: k, span: sp });
  }
  for (const n of list) { const r = spanReason(text, n.span, foldAt); if (r) return fail(r); }
  // Pairwise non-overlap over EVERY role span, equal surfaces included. The
  // single sanctioned share: a RECEIVES recipient that is exactly the subject
  // span ("Attendees receive a pack": the subject is the receiver).
  let reflexive = false;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.span.start < b.span.end && b.span.start < a.span.end) {
        const same = a.span.start === b.span.start && a.span.end === b.span.end;
        const pair = new Set([a.role, b.role]);
        if (same && pair.has("subject") && pair.has("recipient")) { reflexive = true; continue; }
        return fail("role span");
      }
    }
  }
  const slice = (sp?: Span) => (sp ? text.slice(sp.start, sp.end) : undefined);
  const roles: Roles = {
    subject: implied ? undefined : slice(spans.subject as Span),
    relationVerb: slice(spans.relationVerb), object: slice(spans.object), recipient: slice(spans.recipient),
    value: slice(spans.value), date: slice(spans.date), link: slice(spans.link), status: slice(spans.status),
    topics: spans.topics?.map((s) => text.slice(s.start, s.end)),
    context: spans.context?.map((s) => text.slice(s.start, s.end)),
  };
  const surface = frame === "F7" ? (spans.object as Span | undefined) : implied ? undefined : (spans.subject as Span);
  return { ok: true, roles, list, implied, reflexive, surface };
}

// Interrogative force by inversion. Only tokens OUTSIDE every role span count,
// so an auxiliary-spelled word that is content ("Will" as a subject name,
// "May" inside a date span) is never read as an auxiliary. Two positions mark
// a question: (a) the clause opens (after at most one coordinator) with an
// auxiliary that precedes every role span ("Does the workshop include ...",
// "Is registration open"); (b) on a subject-first frame, an auxiliary sits
// directly before the subject span ("..., does Hall A hold ..."). An
// auxiliary after the subject ("The workshop does include snacks", "Hall A
// has 80 seats") is declarative and unaffected.
const INVERTING_AUX = /^(do|does|did|is|are|am|was|were|has|have|had|can|could|will|would|shall|should|may|might|must)(n['\u2019]t)?$/;
// REDTEAM8 invariant 3: closed tag words that turn a statement into a
// confirmation question when they follow the final factual role after a comma.
const TAG_WORDS = new Set(["right", "correct", "yes", "yeah", "no", "ok", "okay", "eh", "true", "innit"]);
// REDTEAM8 invariant 2: force is read from RAW token order. No role-span token
// is removed first: a token counts as an auxiliary when it lies outside every
// role span OR inside the relation-verb span (an auxiliary-spelled relation,
// "Has Hall A 80 seats", RT8-B12/B13, is still an auxiliary in front of its
// subject). Content spans (subject/object/date/...) never yield an auxiliary,
// so "Will" as a name or "May" in a date is content. The anchor is the start
// of the subject noun phrase: the subject span, or the object span for the
// F7 passive (the agent sits after "by"), or the first role span when the
// subject is implied. ANY auxiliary before the anchor marks the clause
// interrogative, wherever it sits ("Please can all participants ...",
// RT8-B18); only a report-frame prefix ("X confirmed that") is exempt.
// Tags: an auxiliary after the last role span ("..., does it", "..., isn't
// it"), or a closed tag word after a comma there ("..., right"), is a tag
// question (RT8-B21-B28).
// REDTEAM9 invariant 3: the ONLY way a token range leaves force detection is
// as a ForceExclusion produced by forceExclusions(), which classifies the
// range's own sentence force first. A range that is not declarative is never
// excluded: its presence alone marks the clause non-declarative (HOLD).
function invertedAux(text: string, sc: SpanCheck, frame: string | undefined, excl: readonly ForceExclusion[]): boolean {
  if (excl.some((x) => x.force !== "declarative")) return true;
  const inSpan = (t: Tok, sp: Span) => t.start < sp.end && sp.start < t.end;
  const auxable = (t: Tok) => !sc.list.some((n) => n.role !== "relationVerb" && inSpan(t, n.span));
  // a declarative report prefix or condition is its own unit; its words are
  // not this clause's force (a condition stops at the first comma after it,
  // so a tag after the condition is still read: "..., when X, isn't it")
  const toks = tokensOf(text).filter((t) => !excl.some((x) => t.start >= x.start && t.end <= x.end));
  const spanOf = (role: string) => sc.list.find((n) => n.role === role)?.span;
  const anchorSpan = frame === "F7" ? spanOf("object") : spanOf("subject");
  // implied subject: the anchor is the first content token of the clause (not
  // an auxiliary, function, framing or connector word), so "Is the guide link
  // https://..." is a question and "The guide link is https://..." is not
  const firstContent = toks.find((t) => !INVERTING_AUX.test(t.low) && !FUNCTION_WORDS.has(t.low)
    && !FRAMING_WORDS.has(t.low) && !CONNECTOR_WORDS.has(t.low));
  const anchor = anchorSpan?.start
    ?? Math.min(firstContent?.start ?? text.length, ...sc.list.map((n) => n.span.start));
  if (toks.some((t) => t.end <= anchor && auxable(t) && INVERTING_AUX.test(t.low))) return true;
  const lastEnd = Math.max(...sc.list.map((n) => n.span.end), 0);
  const tail = toks.filter((t) => t.start >= lastEnd);
  if (tail.some((t) => INVERTING_AUX.test(t.low))) return true;
  const afterComma = /,/.test(text.slice(lastEnd));
  if (afterComma && tail.some((t) => TAG_WORDS.has(t.low))) return true;
  return false;
}

// REDTEAM21 invariant 1: a STATUS predicate that is also a relation verb
// becomes a fact only when its subject span precedes it ("Registration is
// open"). Verb-before-subject order is command force ("Open registration.")
// and HOLDs in drafts and sources. Status-first nominal modifiers that cannot
// be verbs (for example "Free entry") retain the existing declarative grammar.
function statusDeclarative(sc: SpanCheck, roles: CheckedRoles): boolean {
  const status = sc.list.find((n) => n.role === "status")?.span;
  if (!status) return true;
  const subject = sc.list.find((n) => n.role === "subject")?.span;
  if (!subject) return true; // completeness/support produces the existing HOLD
  if (subject.end <= status.start) return true;
  // A status-first nominal modifier such as "Free entry" is declarative only
  // when its status is not also a relation verb. "Open registration" fails
  // this positive grammar because OPEN is a verb shape in the relation table.
  return !resolveRelation(roles.status ?? "");
}

// REDTEAM26 fix 3: positive copula grammar for base-form "be". After an
// explicit subject, "be" is a finite predicate only when a closed modal or
// future auxiliary licenses it ("Entry may be free", "Entry will not be
// free", "Entry is going to be free"). A bare "be" ("Entry be free", "The
// workshop be in Hall A") is a command or not English, and HOLDs in drafts
// and sources alike. Words inside entity and link spans are names, not verbs.
const BE_LICENSORS: ReadonlySet<string> = new Set(["may", "might", "must", "should", "can", "could", "will", "would", "shall"]);
// REDTEAM27 fix C: "cannot"/"can't" license "be" too; their negation stays a
// typed slot (NEGATION_CUES) and "cannot" types CAN modality (MODALITY_CUES).
const NEG_BE_LICENSORS: ReadonlySet<string> = new Set(["cannot", "can't"]);
// REDTEAM27 fix C: the closed adverb set allowed ONCE in an auxiliary chain
// ("will certainly be", "may still be"). Each is EVENT_VOCAB, so the uncovered
// adverb is position-anchored residue: it must match the source exactly and
// never proves the bare fact ("Entry will certainly be free" != "Entry will
// be free").
const CHAIN_ADVERBS: ReadonlySet<string> = new Set(["certainly", "still", "definitely", "also"]);
// REDTEAM28 fix C: "probably" joins the same closed chain-adverb position
// (EVENT_VOCAB residue, exact match, never proof of the bare fact).
const isChainAdverb = (w: string | undefined) => !!w && (CHAIN_ADVERBS.has(w) || w === "probably");
// REDTEAM28 fix C: a closed list of negative modal contractions. Each is read
// as its modal plus "not" before any chain is validated ("won't be" is
// "will not be"); the n't stays the NEGATION_CUES slot and the modal its
// MODALITY_CUES / FUTURE_AUX slot. "can't" keeps its round-27 licensor.
const NEG_MODAL_CONTRACTIONS: Readonly<Record<string, string>> = {
  "won't": "will", "shouldn't": "should", "couldn't": "could", "wouldn't": "would", "mustn't": "must", "mightn't": "might",
};
// REDTEAM27 fix B: every word that can sit in an auxiliary chain. A maximal
// run of these (outside entity and link spans) is parsed as written.
const CHAIN_WORDS: ReadonlySet<string> = new Set([...BE_LICENSORS, ...NEG_BE_LICENSORS, ...CHAIN_ADVERBS, "probably",
  ...Object.keys(NEG_MODAL_CONTRACTIONS),
  "not", "never", "is", "are", "am", "was", "were", "going", "to", "do", "does", "did", "has", "have", "had", "be"]);
const COPULA_FINITE: ReadonlySet<string> = new Set(["is", "are", "am", "was", "were"]);
// A chain token as written, contractions expanded to modal + "not".
const chainTokens = (low: string): string[] =>
  Object.hasOwn(NEG_MODAL_CONTRACTIONS, low) ? [NEG_MODAL_CONTRACTIONS[low], "not"] : [low];
// One modal/future construction: a modal, cannot/can't, or "going to".
function chainConstructions(run: string[]): number {
  let n = 0;
  for (let k = 0; k < run.length; k++) {
    if (BE_LICENSORS.has(run[k]) || NEG_BE_LICENSORS.has(run[k])) n++;
    else if (run[k] === "going" && run[k + 1] === "to") n++;
  }
  return n;
}
// The closed chain grammar before base-form "be", read exactly as written:
//   MODAL [not | never | ADV]  |  cannot | can't  |  COPULA [not] going to [not]
// An adverb never combines with negation (no "will not certainly" vs
// "certainly will not" scope question) and never precedes the modal.
// REDTEAM28 fix A: the finite copula before "going to" is required, once.
// REDTEAM28 fix C: "never" sits where "not" may ("can never be").
function auxChainOk(chain: string[]): boolean {
  const [a, b] = chain;
  if (BE_LICENSORS.has(a)) return chain.length === 1 || (chain.length === 2 && (b === "not" || b === "never" || isChainAdverb(b)));
  if (NEG_BE_LICENSORS.has(a)) return chain.length === 1;
  let k = 0;
  if (!COPULA_FINITE.has(chain[k])) return false;
  k++;
  if (chain[k] === "not") k++;
  if (chain[k] !== "going" || chain[k + 1] !== "to") return false;
  k += 2;
  if (chain[k] === "not" && !chain.slice(0, k).includes("not")) k++;
  return k === chain.length;
}
// REDTEAM27 fix B: an auxiliary chain is valid as written, never normalised.
// Every maximal run of chain words after the subject (an entity or link span
// breaks a run) holds at most one modal/future construction ("is going to
// will", "will can" HOLD with or without "be"), and a run containing "be"
// must be exactly one licensed chain ending in that one "be".
function licensedBe(text: string, sc: SpanCheck): boolean {
  // REDTEAM29: the region runs from the surface subject (F7: the object span)
  const subject = sc.surface;
  const named = sc.list.filter((n) => ENTITY_ROLES.has(n.role) || n.role === "link").map((n) => n.span);
  // REDTEAM28 fix C: "probably" is a hedge everywhere except the one chain
  // position "MODAL probably be" (RT23-E28 "Entry probably costs" HOLDs).
  const hedges = tokensOf(text).filter((t) => t.low === "probably" && !named.some((sp) => t.start < sp.end && sp.start < t.end)).length;
  if (!subject) return hedges === 0; // subjectless clauses have their own fragment grammar
  const runs: string[][] = [];
  let run: string[] = [];
  // REDTEAM28 fix B: the ONE auxiliary region is every token (outside entity
  // and link spans) from the subject span to the first predicate role span
  // after it, whatever the token is. "and", "or", "for", "now", "the" and
  // "previously" are inside the region, so they cannot split it into runs.
  const region = auxRegion(text, sc, subject);
  for (const t of tokensOf(text)) {
    if (t.start < subject.end) continue;
    const inName = named.some((sp) => t.start < sp.end && sp.start < t.end);
    if (!inName && CHAIN_WORDS.has(t.low)) { run.push(...chainTokens(t.low)); continue; }
    if (run.length) runs.push(run);
    run = [];
  }
  if (run.length) runs.push(run);
  let licensedHedges = 0;
  for (const r of runs) {
    if (chainConstructions(r) > 1) return false;
    if (!r.includes("be")) continue;
    if (r.indexOf("be") !== r.length - 1 || !auxChainOk(r.slice(0, -1))) return false;
    if (r[1] === "probably") licensedHedges++;
  }
  if (licensedHedges !== hedges) return false;
  return auxRegionOk(region, subjectNumber(text, subject));
}

// REDTEAM28 fix B: one complete auxiliary region holds at most one modal or
// future construction, for every frame ("Hall A will and will hold", "Asha
// shall for shall replace", "Entry will now will be" HOLD).
// REDTEAM28 fix A: a "going to" in the region needs exactly one finite copula
// in the region, directly before it (or before "not going to"), agreeing in
// number with the explicit subject ("Entry going to", "Entry are going to",
// "Participants is going to" HOLD).
function auxRegionOk(region: string[], num: "sg" | "pl" | null): boolean {
  if (chainConstructions(region) > 1) return false;
  const g = region.findIndex((w, k) => w === "going" && region[k + 1] === "to");
  if (g < 0) return true;
  const cops = region.filter((w) => COPULA_FINITE.has(w));
  const cop = region[g - 1] === "not" ? region[g - 2] : region[g - 1];
  if (cops.length !== 1 || cop !== cops[0]) return false;
  return agrees(cop, num);
}

// REDTEAM28 fix B / REDTEAM29: the ONE auxiliary region, every token (outside
// entity and link spans, contractions expanded) from the end of the surface
// subject span to the first role span after it.
function auxRegion(text: string, sc: SpanCheck, subject: Span, skip: readonly { start: number; end: number }[] = []): string[] {
  const named = sc.list.filter((n) => ENTITY_ROLES.has(n.role) || n.role === "link").map((n) => n.span);
  const after = sc.list.filter((n) => n.span.start >= subject.end).map((n) => n.span.start);
  const predStart = after.length ? Math.min(...after) : -1;
  const region: string[] = [];
  for (const t of tokensOf(text)) {
    if (t.start < subject.end || predStart < 0 || t.start >= predStart) continue;
    if (named.some((sp) => t.start < sp.end && sp.start < t.end)) continue;
    if (skip.some((x) => t.start >= x.start && t.end <= x.end)) continue;
    region.push(...chainTokens(t.low));
  }
  return region;
}

// REDTEAM30: THE typed verb-group construction. The verb group of every typed
// clause, in drafts and sources alike, is parsed here once, positively, from
// the surface subject (F7: the object) to the predicate span (status or
// relation verb), outside every other role span and every report-prefix or
// condition range. Its words are read exactly as written; nothing is reduced
// to a simpler form:
//   [FINITE-HEAD] [have] [been | be] [being]  PREDICATE
// where FINITE-HEAD is a modal (will, shall, may, ...), do/does/did (alone,
// before a base verb), has/have/had (perfect, or "has to" obligation), or a
// finite copula (is, are, am, was, were; "going to" and "be to" after it).
// Typed fields: tense (from the head that marks it, else findTense), perfect,
// progressive, voice, arrangement (BE_TO, HAVE_TO; "going to" stays the
// FUTURE tense it already types), and, when the subject's number is unknown,
// the exact written finite form (finiteAgreement word). Negation and modality
// keep their own slots. Every field except voice is compared in support
// (verify.ts diffSlots "verb group"); voice is validated but not compared,
// because F7 is by definition the passive paraphrase of its active fact.
// Anything the grammar does not accept HOLDs. `cover` is exactly the
// auxiliaries this grammar consumed that no other cue site types (has, have,
// did), so positional coverage takes no more than the grammar validated.
// shortcut: "not", "never" and the closed chain adverbs inside the group are
// skipped here (licensedBe and the negation / residue slots own them); an
// active progressive ("is replacing") has no relation form and HOLDs earlier.
export interface VerbGroup { ok: boolean; reason?: string; key: string; tense: Tense; voice: "ACTIVE" | "PASSIVE"; cover: Array<[number, number]>; chainCover: Array<[number, number]>; }
const VG_COVER: ReadonlySet<string> = new Set(["has", "have", "did"]);
// REDTEAM31 fix D: "already" is read by the verb-group grammar (exact
// position: directly after a perfect have/has/had) and kept as compared
// residue (EVENT_VOCAB); it is never covered.
const VG_WORDS: ReadonlySet<string> = new Set([...CHAIN_WORDS, "been", "being", "already"]);
const VG_SKIP: ReadonlySet<string> = new Set(["not", "never", "probably", ...CHAIN_ADVERBS]);
// REDTEAM32 fix E: the closed time/manner adverbs of the verb-group zone
const ZONE_ADVERBS: ReadonlySet<string> = new Set(["currently", "presently", "actively"]);
// REDTEAM31 fix B: every auxiliary-shaped word. Outside the verb-group zone
// (subject to predicate) and outside every role span and classified
// prefix/condition range, any of these HOLDs (auxOutsideGroup).
const AUX_SHAPED: ReadonlySet<string> = new Set([...VG_WORDS].filter((w) => !VG_SKIP.has(w)));
// REDTEAM31: the ONE chain grammar, read left to right exactly as written,
// shared by verbGroup and finiteAgreement:
//   HEAD [have to] ... with HEAD = MODAL | do/does/did | has/have/had [already]
//   [to | had to] | COPULA [going to | to]; then [have [already] [been]]
//   [be [being]], nested "have to" once (will have to, has had to, is going
//   to have to). Every position after the head is non-finite.
interface ChainParse { ok: boolean; k: number; perfect: boolean; progressive: boolean; arrangement: string; be: boolean;
  end: "simple" | "base" | "perfect" | "be"; tense: Tense | null; }
function parseChain(t: readonly string[]): ChainParse {
  let k = 0, perfect = false, progressive = false, arrangement = "", be = false;
  let end: ChainParse["end"] = "simple";
  let tense: Tense | null = null;
  const head = t[0];
  const afterBe = (): boolean => {
    be = true;
    if (t[k] === "being") { progressive = true; k++; }
    end = "be";
    return k === t.length;
  };
  const afterPerfect = (): boolean => {
    perfect = true;
    if (t[k] === "already") k++;
    if (t[k] === "been") { k++; return afterBe(); }
    // "has had to": the perfect of the obligation, once
    if (t[k] === "had" && t[k + 1] === "to" && !arrangement) { arrangement = "HAVE_TO"; k += 2; return nonFinite(); }
    end = "perfect";
    return k === t.length;
  };
  const nonFinite = (): boolean => {
    // "will have to", "is going to have to": the obligation, once
    if (t[k] === "have" && t[k + 1] === "to" && !arrangement) { arrangement = "HAVE_TO"; k += 2; return nonFinite(); }
    if (t[k] === "have") { k++; return afterPerfect(); }
    if (t[k] === "be") { k++; return afterBe(); }
    end = "base";
    return k === t.length;
  };
  let ok: boolean;
  if (t.length === 0) ok = true;
  else if (BE_LICENSORS.has(head) || NEG_BE_LICENSORS.has(head)) { k = 1; ok = nonFinite(); }
  else if (DO_SUPPORT.has(head)) {
    k = 1;
    ok = t.length === 1;
    end = "base";
    tense = head === "did" ? "PAST" : "PRESENT";
  } else if (head === "has" || head === "have" || head === "had") {
    tense = head === "had" ? "PAST" : "PRESENT";
    if (t[1] === "to") { arrangement = "HAVE_TO"; k = 2; ok = nonFinite(); }
    else { k = 1; ok = afterPerfect(); }
  } else if (COPULA_FINITE.has(head)) {
    if (t[1] === "going" && t[2] === "to") { k = 3; ok = nonFinite(); }
    else if (t[1] === "to") { arrangement = "BE_TO"; k = 2; ok = nonFinite(); }
    else { k = 1; ok = afterBe(); }
  } else ok = false;
  return { ok, k, perfect, progressive, arrangement, be, end, tense };
}
// The predicate's morphology, from the closed relation table only. A
// multi-word or prepositional relation form ("held in", "priced at", "at")
// is a phrase the relation table types whole: "other".
// REDTEAM31 fix D: a closed progressive form (PROGRESSIVE_FORMS) is "ing".
function predicateShape(verb: string): "base" | "participle" | "finite" | "ing" | "other" {
  const v = verb.trim().toLowerCase();
  if (Object.hasOwn(PROGRESSIVE_FORMS, v)) return "ing";
  if (!v || /\s/.test(v) || !RELATION_FORMS.has(v)) return "other";
  if (["at", "in", "on", "link", "be", "is", "are"].includes(v)) return "other";
  if (baseFormVerb(v)) return "base";
  if (/ed$/.test(v)) return "participle";
  return "finite";
}
function verbGroup(text: string, sc: SpanCheck, skip: readonly { start: number; end: number }[], frame: string,
  fa: { form?: string; word?: string }, coreForNeg: string, relVerb: string): VerbGroup {
  const fail = (reason: string): VerbGroup => ({ ok: false, reason, key: "", tense: "PRESENT", voice: "ACTIVE", cover: [], chainCover: [] });
  const subject = sc.surface;
  const pred = subject ? sc.list.filter((n) => (n.role === "relationVerb" || n.role === "status") && n.span.start >= subject.end)
    .sort((a, b) => a.span.start - b.span.start)[0] : undefined;
  const isVerb = pred?.role === "relationVerb";
  const shape = isVerb ? predicateShape(text.slice(pred!.span.start, pred!.span.end)) : "status";
  // the zone: tokens after the surface subject, before the predicate, outside
  // every role span and every classified prefix/condition range
  const core: { w: string; start: number; end: number }[] = [];
  if (subject && pred) {
    for (const t of tokensOf(text)) {
      if (t.start < subject.end || t.start >= pred.span.start) continue;
      if (sc.list.some((n) => t.start < n.span.end && n.span.start < t.end)) continue;
      if (skip.some((x) => t.start >= x.start && t.end <= x.end)) continue;
      for (const w of chainTokens(t.low)) if (VG_WORDS.has(w) && !VG_SKIP.has(w)) core.push({ w, start: t.start, end: t.end });
    }
  }
  if (frame === "F7" && !pred) return fail("passive grammar");
  // REDTEAM32 fix E: a closed time/manner adverb sits only in the verb-group
  // zone (subject end to predicate start), once, outside role spans and
  // prefix/condition ranges; it stays compared residue (EVENT_VOCAB)
  {
    const advs = tokensOf(text).filter((t) => ZONE_ADVERBS.has(t.low)
      && !sc.list.some((n) => t.start < n.span.end && n.span.start < t.end)
      && !skip.some((x) => t.start >= x.start && t.end <= x.end));
    if (advs.length > 1) return fail("adverb position");
    if (advs.length === 1 && !(subject && pred && advs[0].start >= subject.end && advs[0].end <= pred.span.start)) return fail("adverb position");
  }
  // REDTEAM32 fix D: progressive "going to" is ROUTES_TO only directly
  // before a recipient span (a closed determiner may sit between)
  if (isVerb && /^going to$/i.test(text.slice(pred!.span.start, pred!.span.end).trim())) {
    const rec = sc.list.find((n) => n.role === "recipient" && n.span.start >= pred!.span.end)?.span;
    if (!rec || !TO_RECIPIENT_GAP.test(text.slice(pred!.span.end, rec.start))) return fail("verb group not supported");
  }
  // REDTEAM31 fix B: no auxiliary-shaped word outside the zone
  if (subject && auxOutsideGroup(text, sc, skip, subject, pred?.span)) return fail("auxiliary outside verb group");
  const t = core.map((c) => c.w);
  const p = parseChain(t);
  if (!p.ok) return fail("verb group not supported");
  let { progressive } = p;
  const { perfect, arrangement, be, end, tense, k } = p;
  // the predicate the group ends in
  if (frame === "F7") {
    // positive passive: a be-form directly before an allowed past participle
    if (!be || shape !== "participle") return fail("passive grammar");
  } else if (shape === "ing") {
    // REDTEAM31 fix D: an active progressive is a be-form (not "being")
    // directly before a closed progressive relation form
    if (end !== "be" || progressive) return fail("verb group not supported");
    progressive = true;
  } else if (end === "simple") {
    // no auxiliary: the predicate is the finite verb (finiteAgreement)
  } else if (end === "base") {
    if (shape !== "base" && shape !== "other") return fail("verb group not supported");
  } else if (end === "perfect") {
    if (shape !== "participle") return fail("verb group not supported");
  } else if (shape === "finite" || shape === "participle") {
    // "is replaces", "is replaced Meena" outside F7
    return fail("verb group not supported");
  } else if (shape === "base") {
    // REDTEAM31 fix A / REDTEAM32 fix A: after a be-form a relation verb is
    // only a participle (F7) or a closed progressive form. No base relation
    // form passes because its spelling is also an adjective: "open" after be
    // is the typed status role only ("Registration will be open"), never a
    // relation ("Asha will be open Meena", "Hall A will be open 80 seats")
    return fail("verb group not supported");
  }
  const key = [perfect ? "PERFECT" : "", progressive ? "PROGRESSIVE" : "", arrangement, fa.word ? `w:${fa.word}` : ""].filter(Boolean).join("|");
  const cover = core.filter((c, i) => i < k && VG_COVER.has(c.w)).map((c) => [c.start, c.end] as [number, number]);
  // REDTEAM31 fix B: the other chain tokens the grammar validated (modals,
  // tense and function auxiliaries), by position; with an explicit subject
  // this is the only place they are covered (typeClause runs its tense word
  // search only for subjectless clauses). "already" stays compared residue.
  const chainCover = core.filter((c, i) => i < k && !VG_COVER.has(c.w) && c.w !== "already").map((c) => [c.start, c.end] as [number, number]);
  // REDTEAM32 fix D: the tense words are read outside the relation-verb span,
  // so the ROUTES_TO progressive "are going to" is PRESENT, never FUTURE
  if (isVerb && shape === "ing") {
    const off = text.length - coreForNeg.length;
    const s = Math.max(0, pred!.span.start - off), e = Math.max(0, pred!.span.end - off);
    coreForNeg = coreForNeg.slice(0, s) + " ".repeat(e - s) + coreForNeg.slice(e);
  }
  return { ok: true, key, tense: tense ?? findTense(coreForNeg, relVerb), voice: frame === "F7" ? "PASSIVE" : "ACTIVE", cover, chainCover };
}

// REDTEAM31 fix B: an auxiliary-shaped word (AUX_SHAPED) anywhere in the
// clause outside the verb-group zone (surface subject end to predicate start),
// outside every role span and outside every classified prefix/condition range.
// Two closed positions are typed complement words, not auxiliaries: the "to"
// of the "up to" comparator cue and the "to" directly before a recipient span.
// "to" + [closed object determiner] + the recipient span
const TO_RECIPIENT_GAP = /^\s+(?:(?:a|an|the|each|every|all|our|this)\s+)?$/i;
function auxOutsideGroup(text: string, sc: SpanCheck, skip: readonly { start: number; end: number }[], subject: Span, pred: Span | undefined): boolean {
  const toks = tokensOf(text);
  const recipient = sc.list.find((n) => n.role === "recipient")?.span;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (!chainTokens(t.low).some((w) => AUX_SHAPED.has(w))) continue;
    if (pred && t.start >= subject.end && t.start < pred.start) continue;
    if (sc.list.some((n) => t.start < n.span.end && n.span.start < t.end)) continue;
    if (skip.some((x) => t.start >= x.start && t.end <= x.end)) continue;
    for (const w of chainTokens(t.low)) {
      if (!AUX_SHAPED.has(w)) continue;
      if (w === "to" && (toks[i - 1]?.low === "up" || (recipient && recipient.start >= t.end && TO_RECIPIENT_GAP.test(text.slice(t.end, recipient.start))))) continue;
      return true;
    }
  }
  return false;
}

// REDTEAM29: the explicit subject's grammatical number, from the closed noun
// table only (antecedent: NOUN_NUMBER, or a closed name head plus id, "Hall
// A"). No spelling or capitalisation guess: an unlisted or ambiguous head
// ("Asha", "The DevOps Ninjas", "badges") is unknown (null), and then the
// finite verb is compared to the source's exactly (finiteAgreement).
// shortcut: the policy cannot yet declare a proper name's number; add a
// declared number to Policy when admins need plural names to agree.
function subjectNumber(text: string, subject: Span): "sg" | "pl" | null {
  return antecedent(text, subject)?.num ?? null;
}
// REDTEAM29: the admin-declared number of a configured entity (Policy
// entityNumber), read through the one entity-identity function.
function declaredNumber(surface: string, policy: Policy): "sg" | "pl" | null {
  const ent = entityIdentity(surface, policy);
  if (ent.ambiguous || !Object.hasOwn(policy.entityNumber ?? {}, ent.base)) return null;
  const n = policy.entityNumber![ent.base];
  return n === "sg" || n === "pl" ? n : null;
}

// REDTEAM29: the number a finite verb form marks. Closed auxiliaries and
// copulas by table; modals and "did"/"had" agree with any number; a relation
// verb is base/plural when its -s form is also listed ("replace" ->
// "replaces"), third-person singular when it ends in -s and its base is
// listed or it is not a base; any other listed form (past "replaced") agrees
// with any number. null: not a finite verb (a preposition such as "at").
type Agreement = "sg" | "pl" | "any" | "none";
const FINITE_AUX_NUMBER: Readonly<Record<string, Agreement>> = {
  is: "sg", was: "sg", has: "sg", does: "sg", remains: "sg",
  are: "pl", were: "pl", have: "pl", do: "pl", remain: "pl",
  did: "any", had: "any", am: "none",
};
const DO_SUPPORT: ReadonlySet<string> = new Set(["do", "does", "did"]);
// first words of every relation form ("takes place in" -> "takes")
const RELATION_WORDS: ReadonlySet<string> = new Set(RELATIONS.flatMap((r) => [...r.synonyms, ...(r.converseSynonyms ?? [])]).map((f) => f.split(" ")[0]));
const NOT_FINITE: ReadonlySet<string> = new Set(["at", "in", "on", "capacity", "link"]);
function finiteNumber(w: string): Agreement | null {
  if (Object.hasOwn(FINITE_AUX_NUMBER, w)) return FINITE_AUX_NUMBER[w];
  if (BE_LICENSORS.has(w) || NEG_BE_LICENSORS.has(w)) return "any";
  if (NOT_FINITE.has(w) || !RELATION_WORDS.has(w)) return null;
  if (w === "be") return "none"; // bare "be" is never finite
  if (RELATION_WORDS.has(w + "s") || RELATION_WORDS.has(w + "es")) return "pl";
  if (/[^s]s$/.test(w)) return "sg";
  return "any";
}
// REDTEAM29: THE shared subject-verb agreement check. Every finite verb (the
// copula in every frame and before "going to", do-support, modals, relation
// verbs) is checked here against the surface subject's number. An unknown
// number agrees here and is then compared exactly to the source's finite form.
function agrees(form: string, num: "sg" | "pl" | null): boolean {
  const a = finiteNumber(form);
  if (a === null || a === "none") return false;
  if (num === null || a === "any") return true;
  return a === num;
}

// REDTEAM29: positive finite-verb grammar for every frame, in drafts and
// sources alike. The finite verb is the first auxiliary, copula or modal in
// the auxiliary region, else the relation verb itself. It must agree with
// the surface subject (agrees). do-support is exactly DO [not] + a base-form
// relation verb; a second finite verb (an auxiliary after the first, or an
// -s / finite form after an auxiliary) HOLDs. `form` is the compared
// agreement slot (verify.ts finiteDiffers): "=N" agrees with the known number
// N; "?N" the subject's number is unknown and the verb marks N (sg, pl or
// any), so the source's finite verb must mark the same number; "!form" a
// known-number disagreement kept exactly as written, backed only by an
// identically written source.
// shortcut: an unknown-number subject is compared by the number its finite
// verb marks, not by the verb word, so relation synonyms ("lasts" / "runs
// for") still match; upgrade only by ruling.
function finiteAgreement(text: string, sc: SpanCheck, skip: readonly { start: number; end: number }[], policy: Policy): { ok: boolean; form?: string; word?: string } {
  const subject = sc.surface;
  if (!subject) return { ok: true };
  const region = auxRegion(text, sc, subject, skip);
  const vs = sc.list.find((n) => n.role === "relationVerb" && n.span.start >= subject.end)?.span;
  const verb = vs ? text.slice(vs.start, vs.end).trim().toLowerCase() : "";
  const verbFirst = verb.split(/\s+/)[0] ?? "";
  const auxAt = region.findIndex((w) => Object.hasOwn(FINITE_AUX_NUMBER, w) || BE_LICENSORS.has(w) || NEG_BE_LICENSORS.has(w));
  let finite: string;
  if (auxAt >= 0) {
    finite = region[auxAt];
    // a second finite word in the region ("will is", "does are"). REDTEAM31
    // fix D: read by the same chain grammar as verbGroup (parseChain), where
    // every position after the head is non-finite ("will definitely have",
    // "has had to"); a chain it rejects that still holds a second finite
    // auxiliary HOLDs here
    const chain = region.slice(auxAt).filter((w) => VG_WORDS.has(w) && !VG_SKIP.has(w));
    if (!parseChain(chain).ok && chain.slice(1).some((w) => Object.hasOwn(FINITE_AUX_NUMBER, w))) return { ok: false };
    if (DO_SUPPORT.has(finite)) {
      const rest = region.slice(auxAt + 1);
      if (auxAt !== 0 || !(rest.length === 0 || (rest.length === 1 && rest[0] === "not"))) return { ok: false };
      if (!vs || verbFirst === "be" || !baseFormVerb(verb)) return { ok: false };
    }
    // an auxiliary is followed by a non-finite verb only
    if (vs && (finiteNumber(verbFirst) === "sg" || ["is", "are", "am", "was", "were", "do", "does"].includes(verbFirst))) return { ok: false };
  } else if (vs && finiteNumber(verbFirst) !== null) {
    finite = verbFirst;
  } else {
    // REDTEAM31 fix C: an explicit subject followed by its predicate (status
    // or relation form) with no finite verb is not a declarative ("Entry
    // free", "Registration open"); nominal frames with no predicate after the
    // subject ("Free entry", "Hall B (80 seats)") keep their own grammar
    // and a closed progressive form is never finite ("Asha replacing Meena").
    // REDTEAM32 fix B: no gap word makes a missing finite verb a success.
    // The status or progressive needs an agreeing finite copula in the gap
    // (here it can only sit inside a condition range the region skipped:
    // "The update installs when registration is open"); any other gap
    // ("Entry the free", "Registration of open", "Entry becomes free") HOLDs.
    const pred = sc.list.filter((n) => (n.role === "status" || n.role === "relationVerb") && n.span.start >= subject.end)
      .sort((a, b) => a.span.start - b.span.start)[0];
    if (pred && (pred.role === "status" || predicateShape(text.slice(pred.span.start, pred.span.end)) === "ing")) {
      // every word of the gap counts, a condition's own words too
      const gap = tokensOf(text.slice(0, pred.span.start)).filter((t) => t.start >= subject.end
        && !sc.list.some((n) => t.start < n.span.end && n.span.start < t.end));
      const num = declaredNumber(text.slice(subject.start, subject.end), policy) ?? subjectNumber(text, subject);
      // the gap holds exactly ONE finite word: an agreeing copula, or the
      // closed status transition "becomes"/"become", which stays compared
      // residue (EVENT_VOCAB: "Entry becomes free" never backs "Entry is
      // free"). Every other gap word is left to its own owner (verbGroup,
      // frameConnectors, residue); an unowned one is a leftover and HOLDs.
      const finiteWords = gap.filter((t) => COPULA_FINITE.has(t.low) || ["remains", "remain", "becomes", "become"].includes(t.low));
      const w = finiteWords.length === 1 ? finiteWords[0].low : "";
      const transition = (w === "becomes" && num !== "pl") || (w === "become" && num !== "sg");
      if (!transition && !((COPULA_FINITE.has(w) || w === "remains" || w === "remain") && agrees(w, num))) return { ok: false };
    }
    return { ok: true };
  }
  const num = declaredNumber(text.slice(subject.start, subject.end), policy) ?? subjectNumber(text, subject);
  const marks = finiteNumber(finite);
  if (marks === null || marks === "none") return { ok: false }; // "am", bare "be"
  if (DO_SUPPORT.has(finite) && !agrees(finite, num)) return { ok: false };
  // REDTEAM30: the exact written finite form (the auxiliary, else the whole
  // relation verb), carried into verbGroup; compared when number is unknown
  const word = auxAt >= 0 ? finite : verb;
  if (num === null) return { ok: true, form: `?${marks}`, word };
  // a known-number disagreement is never normalised: it is the exact written
  // form, which only an identically written source can back
  return { ok: true, form: agrees(finite, num) ? `=${marks}` : `!${finite}`, word };
}

// REDTEAM23 invariant 1: an explicit noun followed ONLY by vocative
// punctuation and then a base-form relation verb is an address plus a command
// ("Entry, be free.", "Hall A, hold 80 seats."), whatever the relation. It
// HOLDs in drafts; the same clause in a source is unreduced and backs nothing.
// Base form is read from the relation table itself: "be"/"have", or a verb
// whose third-person form (+s/+es) is also listed ("hold" -> "holds"). A
// finite verb ("Hall A holds"), words in the gap (a condition, an apposition)
// or no gap punctuation keep the existing declarative grammar.
// REDTEAM24: sentence-ending punctuation ("!", ".", "...", U+2026) is also an
// address gap; INTERNAL_TERMINATOR HOLDs those clauses first, this keeps the
// command reading if that gate ever moves.
const VOCATIVE_GAP = /^\s*(?:[,:;\-\u2013\u2014]|[.!\u2026]+)\s*$/;
// A terminator followed by whitespace and more text inside one clause.
const INTERNAL_TERMINATOR = /[.!\u2026]+\s+\S/;
// REDTEAM24: "remains"/"remain" is a STATUS copula only as the exact gap
// between the subject span and the status span ("Registration remains open").
const STATUS_COPULA_GAP = /^(\s+)(remains|remain)\s+$/i;
const RELATION_FORMS: ReadonlySet<string> = new Set(RELATIONS.flatMap((r) => [...r.synonyms, ...(r.converseSynonyms ?? [])]));
function baseFormVerb(verb: string): boolean {
  const v = verb.trim().toLowerCase();
  const first = v.split(/\s+/)[0] ?? "";
  if (first === "be" || first === "have") return true;
  return [v, first].some((w) => !!w && (RELATION_FORMS.has(w + "s") || RELATION_FORMS.has(w + "es")));
}
// REDTEAM27 fix A: a word is predicate-shaped when any closed verb table lists
// it in any form (relation, condition, report and communication verbs) or it
// is an auxiliary-chain word (modal, copula, future, negation, adverb).
function predicateShaped(word: string): boolean {
  const w = word.toLowerCase();
  if (!w) return false;
  return RELATION_FORMS.has(w) || CHAIN_WORDS.has(w) || Object.hasOwn(CONDITION_VERB_FORMS, w)
    || Object.hasOwn(REPORT_VERB_FORMS, w) || Object.hasOwn(COMMUNICATION_VERB_FORMS, w);
}
function vocativeCommand(text: string, sc: SpanCheck): boolean {
  const subject = sc.list.find((n) => n.role === "subject")?.span;
  const verb = sc.list.find((n) => n.role === "relationVerb")?.span;
  if (!subject || !verb || subject.end > verb.start) return false;
  const gap = text.slice(subject.end, verb.start);
  if (!VOCATIVE_GAP.test(gap) && !BRACKET_COMMAND_GAP.test(gap)) return false;
  return baseFormVerb(text.slice(verb.start, verb.end));
}

// REDTEAM25 invariant 1: an explicit subject followed by opening brackets (any
// nesting) and then a base-form predicate is a command ("Hall A (hold 80
// seats)", "Entry ((be free))"), in drafts and sources alike.
const BRACKET_COMMAND_GAP = /^\s*[([{]+\s*$/;
// REDTEAM25 invariant 1: no delimiter is discarded before positional coverage.
// Every bracket character outside a validated link span must be explained by a
// typed frame; the only frame that types brackets is F3 "SUBJ ( VALUE UNIT )",
// exactly one "(" as the whole gap between the subject span and the value span
// and exactly one ")" as the whole tail after the value span. Any other
// bracket, anywhere, HOLDs.
const BRACKET_CH = /[()[\]{}]/;
function untypedDelimiter(text: string, outside: string, frame: string | undefined, sc: SpanCheck): boolean {
  if (!BRACKET_CH.test(outside)) return false;
  if (frame !== "F3") return true;
  const subject = sc.list.find((n) => n.role === "subject")?.span;
  const value = sc.list.find((n) => n.role === "value")?.span;
  if (!subject || !value || sc.list.length !== 2 || subject.end > value.start) return true;
  if (BRACKET_CH.test(text.slice(0, subject.end)) || BRACKET_CH.test(text.slice(value.start, value.end))) return true;
  return !/^\s*\(\s*$/.test(text.slice(subject.end, value.start)) || !/^\s*\)\s*$/.test(text.slice(value.end));
}

// REDTEAM25 invariant 2: a period inside an exact, validated declared-proper
// alias span ("Dr. Asha" declared with that exact proper form) is part of the
// identity, not a sentence terminator.
// REDTEAM26 fix 1: the span is never masked whole. Sentence force is read on
// the raw punctuation; the ONLY characters neutralised are single periods the
// abbreviation validator accepts. "!", "?", an ellipsis, a doubled period, or
// a period after a word outside the closed abbreviation tables is never
// masked, so an admin-declared name ("Hall A. Hold", "Entry. Be", "Hall A!
// Hold") cannot swallow a sentence boundary. Accepted shapes, each a whole
// whitespace token of the span:
//   - an initialism of two or more capital letters, each followed by "."
//     ("U.S.", "A.I.");
//   - a title from TITLE_ABBR followed by more of the alias ("Dr. Asha");
//   - a post-nominal from POSTNOMINAL_ABBR after an earlier alias word
//     ("Acme Inc.", "Ravi Jr.").
// The word after an accepted period (inside the span, or the clause's next
// word when the period ends the span) must not be a base-form predicate, and
// a period ending the span must be followed by the clause end or a lower-case
// word (an upper-case word there starts another sentence).
// REDTEAM27 fix A: a period INSIDE the span may only join two words of one
// name. The word after it must not be predicate-shaped in any form: a
// relation form, finite or base ("Dr. Holds", "Ltd. Provides", "Dr.
// Supports Kiro"), an auxiliary, modal or negation word. Otherwise the period
// stays a sentence boundary and the clause HOLDs (drafts and sources alike).
// shortcut: closed English abbreviation tables; extend them only by ruling.
const ENTITY_ROLES = new Set(["subject", "object", "recipient", "topics"]);
const TITLE_ABBR: ReadonlySet<string> = new Set(["dr", "mr", "mrs", "ms", "mx", "prof", "st", "mt", "fr", "rev"]);
const POSTNOMINAL_ABBR: ReadonlySet<string> = new Set(["jr", "sr", "inc", "ltd", "co", "corp", "plc", "llc"]);
const INITIALISM = /^(?:\p{Lu}\.){2,}$/u;
const ABBR_WORD = /^(\p{L}+)\.$/u;
function abbreviationPeriods(s: string, after: string): number[] | null {
  const toks = [...s.matchAll(/\S+/g)];
  const periods: number[] = [];
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i][0], at = toks[i].index!;
    if (!w.includes(".")) continue;
    const last = i === toks.length - 1;
    const m = ABBR_WORD.exec(w), base = m?.[1].toLowerCase() ?? "";
    const ok = INITIALISM.test(w)
      || (!!m && TITLE_ABBR.has(base) && !last)
      || (!!m && POSTNOMINAL_ABBR.has(base) && i > 0);
    if (!ok) return null;
    const next = last ? (/^\s+(\S+)/.exec(after)?.[1] ?? "") : toks[i + 1][0];
    const nw = next.replace(/[^\p{L}']/gu, "");
    if (nw && baseFormVerb(nw)) return null;
    if (!last && predicateShaped(nw)) return null;
    if (last && after !== "" && !/^\s+\p{Ll}/u.test(after)) return null;
    for (let j = 0; j < w.length; j++) if (w[j] === ".") periods.push(at + j);
  }
  return periods;
}
function maskDeclaredProper(text: string, sc: SpanCheck, policy: Policy): string {
  const out = text.split(""); // UTF-16 units, the same units as span offsets
  for (const n of sc.list) {
    if (!ENTITY_ROLES.has(n.role)) continue;
    const s = text.slice(n.span.start, n.span.end), k = s.toLowerCase();
    const ids = Object.hasOwn(policy.aliases, k) ? policy.aliases[k] : undefined;
    const form = Object.hasOwn(policy.properForms ?? {}, k) ? policy.properForms![k] : undefined;
    if (!ids || ids.length !== 1 || form !== s) continue;
    const periods = abbreviationPeriods(s, text.slice(n.span.end));
    if (!periods) continue;
    for (const p of periods) out[n.span.start + p] = "x";
  }
  return out.join("");
}


// Frame order read from span offsets (spec 5.2 step 1). A model that swaps
// subject/object dies here.
function frameOrderOk(frame: string | undefined, text: string, sc: SpanCheck): boolean {
  const at = (role: string) => sc.list.find((n) => n.role === role)?.span.start ?? -1;
  const s = at("subject"), v = at("relationVerb"), o = at("object"), r = at("recipient");
  if (frame === "F6") {
    if (s < 0 || v < 0 || o < 0) return true; // missing role: completeness checks catch it
    return s < v && v < o;
  }
  if (frame === "F7") {
    const by = text.toLowerCase().indexOf(" by ");
    if (s < 0 || o < 0 || by < 0) return true;
    return o < by && s > by; // OBJ ... by SUBJ
  }
  // REDTEAM8 invariant 2: on every subject-first frame the subject precedes
  // the relation verb ("Has Hall A 80 seats" is not an F1 declarative).
  if (frame !== "F7" && s >= 0 && v >= 0 && s > v) return false;
  if (frame === "F8") {
    if (s < 0 || v < 0 || r < 0) return true;
    if (sc.reflexive) return s < v;
    return s < v && v < r;
  }
  return true;
}

// ---------------------------------------------------------------------------
// REDTEAM22 invariant 1: implied-subject fragment grammar. A clause with no
// subject span gets THIS_EVENT only when the WHOLE clause matches one closed,
// frame-specific fragment shape: a bare date ("Saturday 13 March 2027", "on
// Saturday"), a bare place ("Hall B", "in Hall B"), a topic list ("Kiro and
// Bedrock"), a link statement ("The guide link is https://..."), or an F12
// fragment, each optionally opened by the spec invitation "Join us" (TN4/T12).
// A relation-verb span may only be the frame's own preposition (on/at/in);
// any other verb form with no explicit subject before it ("Start at 9 AM",
// "Cover Kiro", "Move to Hall B") is a command and HOLDs, in drafts and in
// sources alike. Positive grammar: an unlisted shape HOLDs, whatever its verb.
// ---------------------------------------------------------------------------
const IMPLIED_PREPOSITIONS: Record<string, ReadonlySet<string>> = {
  F4: new Set(["on", "at"]), F5: new Set(["in", "at"]), F12: new Set(["on", "at", "in"]),
};
const LINK_HEADS = "link|links|slides|slide|recording|recordings";
const LINK_MATERIALS = "slides|slide|recording|recordings|signup|signups|handbook|handbooks|guide|guides|form|forms|agenda|agendas|livestream|registration";
const IMPLIED_FRAGMENT: Record<string, RegExp> = {
  F4: /^(?:@evt |@inv )?(?:(?:on|at|@on|@at) )?<date>(?: <context>)?$/,
  F5: /^(?:@evt |@inv )?(?:(?:in|at|@in|@at) )?<object>(?: for the (?:meetup|event|workshop|session))?$/,
  F10: /^(?:@evt )?<topics>(?: (?:and )?<topics>)*(?: (?:and|or) <topics>)?$/,
  F11: new RegExp(`^(?:the|a) (?:(?:${LINK_MATERIALS}) )?(?:${LINK_HEADS}) (?:is|are) (?:(?:on|in) )?(?:the )?<link>$`),
  F12: /^(?:@inv )?(?:(?:@on|@at|@in) )?(?:<date>|<status>|<value>(?: of seats)?)$/,
};
const INVITATION = ["join", "us"];
// Ruled 2026-12-11 (RT-C04, RT-C10): a subjectless command is held, and the
// author is told how to restate it as a checkable fact.
export const NO_SUBJECT_REASON = "no subject: this reads as a command, not a fact; state the fact with a subject, for example \"Hall A and Hall B are both open for the meetup.\"";
const EVENT_NP_DET = new Set(["the", "this", "our"]);
const EVENT_NP_MOD = new Set(["college", "community", "club"]);
const EVENT_NP_HEAD = new Set(["event", "meetup", "workshop", "session", "conference", "meeting"]);
export function impliedFragment(text: string, sc: SpanCheck, frame: string | undefined):
  { ok: boolean; reason?: string; invitation: Array<[number, number]> } {
  const hold = (reason: string) => ({ ok: false, reason, invitation: [] as Array<[number, number]> });
  const grammar = IMPLIED_FRAGMENT[frame ?? ""];
  if (!sc.implied || !grammar) return hold("missing subject");
  const preps = IMPLIED_PREPOSITIONS[frame ?? ""] ?? new Set<string>();
  const roles = [...sc.list].sort((a, b) => a.span.start - b.span.start);
  const items: Array<{ sym: string; start: number; end: number }> = [];
  const words = (from: number, to: number) => {
    for (const m of text.slice(from, to).matchAll(/[^\s,.!:;]+/g)) {
      items.push({ sym: m[0].toLowerCase(), start: from + m.index!, end: from + m.index! + m[0].length });
    }
  };
  let at = 0;
  for (const n of roles) {
    words(at, n.span.start);
    if (n.role === "relationVerb") {
      const v = text.slice(n.span.start, n.span.end).toLowerCase();
      // a frame preposition is part of the fragment; any other relation-verb
      // span is a verb form ("!"), legal only after an explicit subject
      items.push({ sym: preps.has(v) ? `@${v}` : `!${v}`, start: n.span.start, end: n.span.end });
    } else items.push({ sym: `<${n.role}>`, start: n.span.start, end: n.span.end });
    at = n.span.end;
  }
  words(at, text.length);
  // An explicit generic event noun phrase written before the verb ("The
  // college workshop starts at 11 AM") is a subject, so the clause is
  // declarative: closed determiner, closed modifiers, closed event head.
  // Its modifier words stay uncovered and are compared as residue.
  let k = 0;
  if (items.length > 0 && EVENT_NP_DET.has(items[0].sym)) {
    k = 1;
    while (k < items.length && EVENT_NP_MOD.has(items[k].sym)) k++;
    if (k < items.length && EVENT_NP_HEAD.has(items[k].sym)) k++;
    else k = 0;
  }
  if (k > 0 && items[k]?.sym.startsWith("!")) {
    items.splice(0, k + 1, { sym: "@evt", start: items[0].start, end: items[k].end });
  } else if (items.some((i) => i.sym.startsWith("!"))) {
    // a verb form with no subject before it is command force
    return hold(NO_SUBJECT_REASON);
  }
  // the closed invitation opener, only as the first two tokens
  const invitation: Array<[number, number]> = [];
  if (items.length > 2 && items[0].sym === INVITATION[0] && items[1].sym === INVITATION[1]) {
    invitation.push([items[0].start, items[1].end]);
    items.splice(0, 2, { sym: "@inv", start: items[0].start, end: items[1].end });
  }
  if (!grammar.test(items.map((i) => i.sym).join(" "))) return hold(NO_SUBJECT_REASON);
  return { ok: true, invitation };
}

// ---------------------------------------------------------------------------
// REDTEAM4 invariant 3: typed quantifiers. The determiner of every noun role
// (inside the span, or the token right before it) becomes a compared slot.
// each/every/all/some/most/no/any/both are never dropped; on objects and
// non-reflexive recipients the plain article (a/an/the/none) is compared too,
// so "a badge" never equals "badges" or "all badges".
// ---------------------------------------------------------------------------
const DETERMINER: Record<string, string> = {
  a: "INDEF", an: "INDEF", the: "DEF", this: "DEF", our: "DEF",
  each: "EACH", every: "EVERY", all: "ALL", some: "SOME", most: "MOST",
  no: "NO", any: "ANY", both: "BOTH",
};
const STRONG_QUANT = new Set(["EACH", "EVERY", "ALL", "SOME", "MOST", "NO", "ANY", "BOTH"]);
export const QUANT_WORDS = new Set(["each", "every", "all", "some", "most", "any", "both", "except"]);

interface Tok { start: number; end: number; low: string; }
function tokensOf(text: string): Tok[] {
  const out: Tok[] = [];
  // REDTEAM26 fix 4: a round bracket is its own token, never glued to a word
  // ("Hall B(80 seats)" reads as "B", "(", "80"). The bracket itself is not a
  // word: untypedDelimiter reads every bracket from the raw text, so splitting
  // here opens no skip path.
  for (const m of text.matchAll(/[^\s()]+/g)) {
    let s = m.index!, e = s + m[0].length;
    while (s < e && /[.,;:!?()"']/.test(text[s])) s++;
    while (e > s && /[.,;:!?()"']/.test(text[e - 1])) e--;
    if (e > s) out.push({ start: s, end: e, low: text.slice(s, e).toLowerCase() });
  }
  return out;
}

interface NounRole { det: string; noun: string; detRange?: [number, number]; }
function nounRole(text: string, sp: Span, toks: Tok[]): NounRole {
  const slice = text.slice(sp.start, sp.end);
  const words = slice.split(/\s+/);
  const first = words[0].toLowerCase();
  if (words.length > 1 && DETERMINER[first]) return { det: DETERMINER[first], noun: words.slice(1).join(" ") };
  const prev = [...toks].reverse().find((t) => t.end <= sp.start);
  if (prev && DETERMINER[prev.low] && /^\s+$/.test(text.slice(prev.end, sp.start))) {
    return { det: DETERMINER[prev.low], noun: slice, detRange: [prev.start, prev.end] };
  }
  return { det: "NONE", noun: slice };
}

// REDTEAM36: the identity surface of an entity role is the determiner+name
// surface the proper-name guard validated, independent of where the extractor
// drew the role span. Round 35 restored the complete alias only when the
// determiner sat INSIDE the span; a determiner left just outside it (detRange)
// still collapsed "the north desk"/"our north desk"/bare "north desk" into one
// bare id. This decides the identity surface once, from the validated text, so
// every role (subject, object, recipient, topic) resolves identity the same way
// whether the determiner is inside or adjacent to the span. If the full
// determiner-led surface is a configured alias, that full surface is the
// identity (entityIdentity resolves it as that alias); otherwise the bare span
// is the identity surface and the leading determiner stays plain grammar (the
// round-35 no-regime ruling), covered by the caller via nr.detRange. entityIdentity
// folds the lead determiner's case, so the adjacent determiner's own case is
// immaterial here.
function identitySurface(text: string, sp: Span, nr: NounRole, policy: Policy): string {
  const spanText = text.slice(sp.start, sp.end).trim();
  if (!nr.detRange) return spanText; // any determiner is already inside the span
  const det = text.slice(nr.detRange[0], nr.detRange[1]);
  const full = `${det} ${spanText}`;
  return Object.hasOwn(policy.aliases, full.toLowerCase()) ? full : spanText;
}

// REDTEAM34 fix B: a determiner before a DECLARED proper entity (a configured
// alias that is not declared common and has a declared form in
// Policy.properForms) is not grammar to strip. It is valid only when the
// admin declared the determiner-led form itself ("the lead organiser" =>
// "The Lead Organiser"); otherwise the clause HOLDs, so "The Asha" and
// "Our Hall A" never type as "Asha" and "Hall A". Checked on every entity
// role (subject, object, recipient, topic item), with the determiner inside
// the span or the token directly before it, before entityIdentity or
// nounRole can drop it. Generic and declared-common nouns ("the workshop")
// keep their existing path. A noun is proper here when it, or any
// determiner-led form of it, is declared. "that" directly before a span is a report
// complementiser and is never typed as a determiner there; uncovered, it
// still HOLDs through the leftover check.
const ENTITY_DETERMINER_WORDS: ReadonlySet<string> = new Set([
  ...Object.keys(DETERMINER), ...ROLE_DETERMINERS, ...POSSESSIVE_DETERMINERS,
  "that", "these", "those",
]);
function declaredProperForm(lookup: string, policy: Policy): string | undefined {
  if (!Object.hasOwn(policy.aliases, lookup) || policy.caseInsensitive?.includes(lookup)) return undefined;
  const f = Object.hasOwn(policy.properForms ?? {}, lookup) ? policy.properForms![lookup] : undefined;
  return typeof f === "string" ? f : undefined;
}
// REDTEAM35 cause 2: a configured alias is a proper name unless the policy
// declares it common. This holds whether or not it has a properForms row, so a
// proper-by-default alias with no declared form is still guarded.
function isProperAlias(lookup: string, policy: Policy): boolean {
  return Object.hasOwn(policy.aliases, lookup) && !(policy.caseInsensitive?.includes(lookup) ?? false);
}
function properDeterminer(text: string, list: readonly NamedSpan[], toks: Tok[], policy: Policy): string | null {
  for (const n of list) {
    if (!ENTITY_ROLES.has(n.role)) continue;
    const words = text.slice(n.span.start, n.span.end).trim().split(/\s+/).filter(Boolean);
    let det: string | null = null;
    let noun = words.join(" ");
    if (words.length > 1 && ENTITY_DETERMINER_WORDS.has(words[0].toLowerCase())) {
      det = words[0].toLowerCase();
      noun = words.slice(1).join(" ");
    } else {
      const prev = [...toks].reverse().find((t) => t.end <= n.span.start);
      if (prev && prev.low !== "that" && ENTITY_DETERMINER_WORDS.has(prev.low) && /^\s+$/.test(text.slice(prev.end, n.span.start))) det = prev.low;
    }
    const low = noun.toLowerCase();
    // the mirror: a name declared ONLY in a determiner-led form ("The North
    // Desk") written without any determiner does not silently match it
    if (!det) {
      if (declaredProperForm(low, policy) === undefined
        && [...ENTITY_DETERMINER_WORDS].some((w) => declaredProperForm(`${w} ${low}`, policy) !== undefined)) {
        return "determiner missing before proper name";
      }
      continue;
    }
    // proper when the noun itself, or any determiner-led form of it, is a
    // declared proper alias ("Our North Desk" when only "the north desk" is).
    // REDTEAM35 cause 2: in a policy that uses the proper-form regime (any
    // Policy.properForms declared), a configured non-common alias with NO
    // properForms row is still a proper name whose determiner-led forms are
    // unapproved, so "The Hall C"/"Our Hall C" HOLD; a missing row is never an
    // exemption. A policy with no properForms regime at all keeps the
    // determiner as strippable grammar (unchanged round-34 behaviour).
    const formRegime = policy.properForms !== undefined;
    const isProper = (name: string) =>
      declaredProperForm(name, policy) !== undefined || (formRegime && isProperAlias(name, policy));
    const proper = isProper(low)
      || [...ENTITY_DETERMINER_WORDS].some((w) => isProper(`${w} ${low}`));
    if (!proper) continue;
    const whole = declaredProperForm(`${det} ${low}`, policy);
    if (whole !== undefined && whole.split(/\s+/)[0].toLowerCase() === det) continue;
    return `determiner before proper name: ${det}`;
  }
  return null;
}

// Hard subordinators always fail closed. "that" (report frame) and when/who/which
// (condition) are handled separately and excluded here.
const HARD_SUBORDINATORS = SUBORDINATORS.filter((w) => !["when", "who", "which", "that"].includes(w));

function tooComplex(text: string, opts: { reportHandled?: boolean; condHandled?: boolean } = {}): boolean {
  // "provided" closing a copular clause ("Live captions are provided") is a
  // participle status, not the "provided (that)" subordinator.
  let low = text.toLowerCase().replace(/[.!]+\s*$/, "");
  if (/\b(is|are|was|were|be|been)\s+provided$/.test(low)) low = low.replace(/provided$/, "");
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

// ---------------------------------------------------------------------------
// REDTEAM9: force-exclusion ranges. Every range that sentence-force detection
// skips is listed here with its OWN force, classified before it is skipped.
// ---------------------------------------------------------------------------
export type ExclusionKind = "report" | "condition";
export const EXCLUSION_KINDS: readonly ExclusionKind[] = ["report", "condition"];
export interface ForceExclusion { kind: ExclusionKind; start: number; end: number; force: "declarative" | "interrogative" | "imperative" | "unparsed"; }

// REDTEAM10: ALLOWLIST report grammar. A report prefix (every token before
// "that") reduces to its embedded fact only when the WHOLE prefix is exactly:
//   DET REPORTER [AUX] [ADV] VERB
// DET is the/this/our; REPORTER is one closed reporter noun (REPORTER_NOUNS,
// singular or plural) or the rest of a determiner-led approved alias ("the
// organisers"); AUX is has/have/had (perfect: VERB is a past participle) or
// did (emphatic: VERB is the base form); ADV is one closed adverb
// (REPORT_ADVERBS); VERB is one closed assertive verb form (REPORT_VERB_FORMS)
// that agrees with the reporter's number. The prefix text may hold only
// letters, apostrophes, hyphens and single spaces. Any other token, word order
// or punctuation is not accounted for and the prefix is "unparsed" (HOLD):
// "The organiser hopes to confirm", "Everyone note", "Urgently note",
// "In case the organiser confirms", "FYI, the organiser confirmed".
// REDTEAM17: the parse result carries the reporter's resolved identity, taken
// from the exact alias (or closed reporter noun) the grammar selected, so
// attribution never runs a second alias lookup (RT17-B, RT17-R).
// `det` is the determiner OUTSIDE the reporter identity. Since REDTEAM19 it is
// always "": a determiner-led alias already includes its determiner, and for a
// closed reporter noun the determiner is grammar (RT19-R37, R38).
export interface ReportParse { det: string; reporter: EntityIdentity; tail: string; }
export function parseReportPrefix(text: string, thatIdx: number, policy: Policy): ReportParse | null {
  const raw = text.slice(0, thatIdx);
  if (!/^[A-Za-z'-]+( [A-Za-z'-]+)* $/.test(raw)) return null;
  const exact = raw.trim().split(" ");
  const w = exact.map((x) => x.toLowerCase());
  if (w.length < 3 || !REPORTER_DETERMINERS.has(w[0])) return null;
  // reporter noun phrase: one closed reporter noun, or a determiner-led alias
  let i = 1;
  let plural: boolean | null = null;
  let reporter: EntityIdentity;
  let det = w[0];
  const sing = Object.keys(REPORTER_NOUNS).find((k) => k === w[1]);
  const plur = Object.keys(REPORTER_NOUNS).find((k) => REPORTER_NOUNS[k] === w[1]);
  // REDTEAM19: for a closed reporter role the determiner (the/our/this) is
  // grammar, not identity, so it is not kept in the compared reporter
  // (RT19-R37, R38). The role noun and its number are the identity.
  if (sing || plur) { plural = !sing; i = 2; reporter = entityIdentity(exact[1], policy); det = ""; } else {
    let best = 0;
    for (let k = 2; k < w.length; k++) if (Object.prototype.hasOwnProperty.call(policy.aliases, w.slice(0, k).join(" "))) best = k;
    if (best === 0) return null;
    i = best;
    plural = /s$/.test(w[best - 1]);
    // the selected determiner-led alias key is the identity; the determiner is
    // grammar, the rest keeps its exact case unless THIS alias is declared common
    const key = w.slice(0, best).join(" ");
    // REDTEAM19: the declared form is validated against the FULL written alias,
    // determiner included (RT19-R35)
    reporter = aliasIdentity(key, exact.slice(0, best).join(" "), key, policy);
    // REDTEAM18: the determiner is part of the selected alias, so the resolved
    // identity already covers it; it is not kept a second time (RT18-R09-R12)
    det = "";
  }
  const reporterEnd = i;
  let aux: string | null = null;
  if (["has", "have", "had", "did"].includes(w[i])) { aux = w[i]; i++; }
  if (REPORT_ADVERBS.has(w[i])) i++;
  if (i !== w.length - 1) return null; // exactly one verb, last, nothing else
  // REDTEAM11: a communication verb parses too, but is typed as attribution
  // (reportAttribution), never reduced to the embedded fact.
  const forms = REPORT_VERB_FORMS[w[i]] ?? COMMUNICATION_VERB_FORMS[w[i]];
  if (!forms) return null;
  const ok = aux === "has" ? !plural && forms.has("pp")
    : aux === "have" ? plural && forms.has("pp")
    : aux === "had" ? forms.has("pp")
    : aux === "did" ? forms.has("base")
    : forms.has("past") ? true
    : forms.has("s") ? !plural
    : forms.has("base") ? plural
    : false;
  return ok ? { det, reporter, tail: w.slice(reporterEnd).join(" ") } : null;
}

// REDTEAM11: the compared attribution claim of an accepted report prefix whose
// verb is a non-entailing communication verb (mention / note / write), else
// null. "The email wrote that entry is free" types as the fact plus context
// "attributed: the email wrote", so it backs or is backed only by the same
// attribution, never by or as the bare fact.
// REDTEAM16: a compared context / condition phrase keeps exact case. Only its
// lead word, when it is one closed preposition or subordinator, folds (it is
// grammar, never a name); every other word is identity and is not lower-cased.
const CONTEXT_LEADS = new Set(["for", "when", "who", "which", "during", "at", "in", "on", "with", "before", "after", "until", "from", "by", "except"]);
function contextItem(surface: string): string {
  const words = surface.trim().split(/\s+/).filter(Boolean);
  if (words.length && CONTEXT_LEADS.has(words[0].toLowerCase())) words[0] = words[0].toLowerCase();
  return words.join(" ");
}

// REDTEAM16/17: attribution is typed, not a lower-cased prefix string. It
// consumes the ReportParse that accepted the prefix: DET, AUX, ADV and VERB
// are closed function words (folded); the reporter identity is the one the
// parse resolved from the selected alias, so "The GitHub wrote" !=
// "The github wrote" unless that alias is declared common. An ambiguous
// reporter alias HOLDs.
export function reportAttribution(parse: ReportParse | null): { attribution: string | null; ambiguous: boolean } {
  if (!parse) return { attribution: null, ambiguous: false };
  const verb = parse.tail.split(" ").pop() ?? "";
  if (!COMMUNICATION_VERB_FORMS[verb]) return { attribution: null, ambiguous: false };
  if (parse.reporter.ambiguous) return { attribution: null, ambiguous: true };
  // REDTEAM18: resolved reporter identity plus the communication tail. `det`
  // is set only for a closed reporter noun ("the organiser"), whose identity
  // does not contain it; a determiner-led alias already resolved it.
  const who = parse.det ? `${parse.det} ${parse.reporter.key}` : parse.reporter.key;
  return { attribution: `attributed: ${who} ${parse.tail}`, ambiguous: false };
}

// REDTEAM9 invariant 1, REDTEAM10 allowlist: a report prefix is its own
// sentence-force unit and is declarative only when parseReportPrefix accepts
// all of it. Inversion ("Did the club announce", "Can the team confirm") is
// interrogative; every other prefix the grammar does not cover is unparsed.
function classifyReportPrefix(text: string, thatIdx: number, policy: Policy): ForceExclusion["force"] {
  if (parseReportPrefix(text, thatIdx, policy)) return "declarative";
  const first = tokensOf(text)[0];
  if (first && first.end <= thatIdx && INVERTING_AUX.test(first.low)) return "interrogative";
  return "unparsed";
}

// REDTEAM10/11: CLOSED condition grammar. A condition range (from its
// subordinator to the first comma, the first role span after it, or the clause
// end) is reduced only when the WHOLE range parses as one declarative clause
// whose every slot is filled from a closed table (tables.ts):
//   when  NP VP          ("when registration is open", "when doors open")
//   who|which VP         ("who register", "which is the larger room")
//   NP   = [DET] NOUN | DET MOD NOUN | HEAD ID       ("the main hall", "Hall B")
//   VP   = COP (STATE | NP)                           copula agrees with subject
//        | (can|will) VERB-base [PARTICLE]
//        | VERB-form [PARTICLE | NP]                  form agrees with subject
// REDTEAM12: a VERB use parses only in a shape its lemma lists in
// CONDITION_VERB_SHAPES (subject class, object class or none); who/which
// number comes from NOUN_NUMBER or a name, never from spelling; a one-letter
// Roman numeral is not a name ID.
// DET the/a/an/this/our; NOUN CONDITION_NOUNS (with number); MOD
// CONDITION_MODIFIERS; HEAD CONDITION_NAME_HEADS; ID one capital or a digit
// run; STATE CONDITION_STATES; VERB CONDITION_VERB_FORMS (settled event
// predicates only, no seem/appear/look/feel/risk/suggest); PARTICLE
// CONDITION_PARTICLES. The subject of who/which is the antecedent noun right
// before the range. REDTEAM11: a quantity (digit outside a name ID, number
// word, ordinal, unit, currency) anywhere in the range is never opaque
// context, so the range is unparsed (HOLD). Any token outside its slot's table
// is unparsed (HOLD); no slot accepts an arbitrary word.
type Num = "sg" | "pl";
function conditionQuantity(ts: Tok[], raw: (t: Tok) => string): boolean {
  return ts.some((t, i) => {
    const w = raw(t);
    if (/[0-9]/.test(w)) return !(/^[0-9]+$/.test(w) && i > 0 && CONDITION_NAME_HEADS.has(raw(ts[i - 1])));
    return isNumberWord(t.low) || ORDINAL_WORDS.has(t.low) || (!!UNITS[t.low] && !CONDITION_NOUNS[t.low]) || hasCurrencyMarker(w);
  });
}
// REDTEAM12: a name id is one capital letter that is not a one-letter Roman
// numeral, or a digit run.
function nameId(w: string): boolean {
  return /^[0-9]+$/.test(w) || (/^[A-Z]$/.test(w) && !ROMAN_LETTER_IDS.has(w));
}
// REDTEAM12: the who/which antecedent's number and class, from the closed
// NOUN_NUMBER table or a condition name (HEAD ID, singular). No spelling
// guess: an unlisted or ambiguous-number antecedent is null (unparsed, HOLD).
// REDTEAM13: the antecedent is the bound SUBJECT role span (boundSubject),
// never the last raw token before the marker; number and class are read from
// that span's own head token.
function antecedent(text: string, subject: Span): { num: Num; cls: NounClass | null } | null {
  const before = tokensOf(text).filter((t) => t.start >= subject.start && t.end <= subject.end);
  const prev = before[before.length - 1];
  if (!prev) return null;
  const raw = (t: Tok) => text.slice(t.start, t.end);
  const head = before[before.length - 2];
  if (head && CONDITION_NAME_HEADS.has(raw(head)) && nameId(raw(prev))) return { num: "sg", cls: CONDITION_NAME_CLASS[raw(head)] };
  const n = NOUN_NUMBER[prev.low];
  if (n !== "sg" && n !== "pl") return null;
  return { num: n, cls: CONDITION_NOUNS[prev.low]?.cls ?? null };
}
// REDTEAM13: who/which binds to the role span immediately before the marker,
// with only whitespace and commas between. That span must be the clause's
// subject; another role or context span in between ("The class, with
// participants, which are ready") leaves no bound subject (unparsed, HOLD).
export function boundSubject(text: string, start: number, list: readonly { role: string; span: Span }[]): Span | null {
  let end = -1;
  for (const n of list) if (n.span.end <= start && n.span.end > end) end = n.span.end;
  if (end < 0) return null;
  const last = list.filter((n) => n.span.end === end);
  const subj = last.find((n) => n.role === "subject");
  if (!subj || last.some((n) => n.role === "context")) return null;
  if (!/^[\s,]*$/.test(text.slice(end, start))) return null;
  return subj.span;
}
export function parseConditionRange(text: string, range: { start: number; end: number }, subject: Span | null = null): boolean {
  const raw = text.slice(range.start, range.end);
  if (!/^[A-Za-z0-9 -]+$/.test(raw.trimEnd())) return false; // no punctuation inside the range
  const ts = tokensOf(text).filter((t) => t.start >= range.start && t.end <= range.end);
  const r = (t: Tok) => text.slice(t.start, t.end);
  const sub = ts[0]?.low;
  if (sub !== "when" && sub !== "who" && sub !== "which") return false;
  if (conditionQuantity(ts, r)) return false;
  const isDet = (i: number) => !!ts[i] && ts[i].low === r(ts[i]) && ["the", "a", "an", "this", "our"].includes(ts[i].low);
  const noun = (i: number) => (ts[i] && ts[i].low === r(ts[i]) && Object.hasOwn(CONDITION_NOUNS, ts[i].low) ? CONDITION_NOUNS[ts[i].low] : undefined);
  const mod = (i: number) => !!ts[i] && ts[i].low === r(ts[i]) && CONDITION_MODIFIERS.has(ts[i].low);
  // NP from i: every [end, number, class] an NP starting at i can have
  const np = (i: number): Array<[number, Num, NounClass]> => {
    const out: Array<[number, Num, NounClass]> = [];
    if (ts[i] && CONDITION_NAME_HEADS.has(r(ts[i])) && ts[i + 1] && nameId(r(ts[i + 1]))) out.push([i + 2, "sg", CONDITION_NAME_CLASS[r(ts[i])]]);
    let j = i;
    if (isDet(j)) j++;
    const n0 = noun(j);
    if (n0) out.push([j + 1, n0.num, n0.cls]);
    if (j > i && mod(j)) { const n1 = noun(j + 1); if (n1) out.push([j + 2, n1.num, n1.cls]); }
    return out;
  };
  const particle = (i: number) => i < ts.length && CONDITION_PARTICLES.has(ts[i].low);
  const verb = (i: number) => (ts[i] && ts[i].low === r(ts[i]) && Object.hasOwn(CONDITION_VERB_FORMS, ts[i].low) ? CONDITION_VERB_FORMS[ts[i].low] : undefined);
  const vp = (i: number, num: Num, subj: NounClass | null): boolean => {
    const t = ts[i];
    if (!t) return false;
    const cop: Record<string, Num> = { is: "sg", was: "sg", are: "pl", were: "pl" };
    if (Object.hasOwn(cop, t.low)) {
      if (cop[t.low] !== num) return false;
      const j = i + 1;
      // REDTEAM13: a state that is also a condition verb's past participle
      // ("doors are closed") may be an eventive passive, so it is unparsed.
      if (j + 1 === ts.length && ts[j].low === r(ts[j]) && CONDITION_STATES.has(ts[j].low) && !eventParticiple(ts[j].low)) return true;
      return np(j).some(([e]) => e === ts.length);
    }
    // REDTEAM12: the verb's arguments must match one of its lemma's listed
    // shapes (CONDITION_VERB_SHAPES). An object is read only for a listed
    // transitive shape, only on a finite 3sg/past form, and only from the
    // shape's object classes.
    const tail = (v: { lemma: string }, j: number, finite: boolean): boolean =>
      !!subj && (CONDITION_VERB_SHAPES[v.lemma] ?? []).some((s) => {
        if (!s.subj.has(subj)) return false;
        // REDTEAM13: a particle parses only when this shape lists it.
        const listed = j + 1 === ts.length && particle(j) && !!s.particles?.has(ts[j].low);
        if (s.particleRequired) return listed;
        if (s.obj === null) return j === ts.length || listed;
        const obj = s.obj;
        return finite && np(j).some(([e, , c]) => e === ts.length && obj.has(c));
      });
    if (t.low === "can" || t.low === "will") {
      const v = verb(i + 1);
      return !!v && v.forms.has("base") && tail(v, i + 2, false);
    }
    const v = verb(i);
    if (!v) return false;
    const agrees = (v.forms.has("past") && t.low !== v.lemma) || (num === "sg" ? v.forms.has("s") : v.forms.has("base"));
    if (!agrees) return false;
    return tail(v, i + 1, t.low !== v.lemma);
  };
  if (sub === "when") return np(1).some(([i, num, cls]) => vp(i, num, cls));
  if (!subject) return false;
  const ante = antecedent(text, subject);
  return !!ante && vp(1, ante.num, ante.cls);
}
// REDTEAM13: a past form of a condition event verb ("closed") read after a
// copula may be an eventive passive, never a settled state.
export function eventParticiple(w: string): boolean {
  return Object.hasOwn(CONDITION_VERB_FORMS, w) && CONDITION_VERB_FORMS[w].forms.has("past");
}

// REDTEAM9 invariant 2, REDTEAM10 allowlist: a condition range is classified
// before it is skipped. A fronted who/which range ("Who can register, entry is
// free") is a question; otherwise it is declarative only when
// parseConditionRange accounts for every token, else unparsed (HOLD).
function classifyCondition(text: string, range: { start: number; end: number }, list: readonly { role: string; span: Span }[]): ForceExclusion["force"] {
  const before = tokensOf(text).filter((t) => t.end <= range.start);
  const sub = tokensOf(text).find((t) => t.start >= range.start)?.low ?? "";
  if (before.every((t) => CONNECTOR_WORDS.has(t.low)) && sub !== "when") return "interrogative";
  return parseConditionRange(text, range, boundSubject(text, range.start, list)) ? "declarative" : "unparsed";
}

// The condition range: from the subordinator to the first non-context role
// span that starts after it ("Participants who register | receive badges"),
// else to the first comma or the clause end. When the role-bounded range does
// not parse, the comma/end range is tried (a condition whose words Nova also
// marked as roles: "The update installs when registration is open"). The
// returned range is the only text ever consumed as the condition; text after
// it must be covered by roles like any other clause text. Whichever range is
// returned, classifyCondition parses it again and nothing unparsed is reduced.
function conditionRange(text: string, start: number, list: readonly { role: string; span: Span }[]): { start: number; end: number } {
  const k = text.indexOf(",", start);
  const trim = (end: number) => { while (end > start && text[end - 1] === " ") end--; return { start, end }; };
  const whole = trim(k >= 0 ? k : text.length);
  let end = whole.end;
  for (const n of list) if (n.role !== "context" && n.span.start > start && n.span.start < end) end = n.span.start;
  const bounded = trim(end);
  const subj = boundSubject(text, start, list);
  if (parseConditionRange(text, bounded, subj) || !parseConditionRange(text, whole, subj)) return bounded;
  return whole;
}

// REDTEAM18: the and/or connectors of a topic list, read by POSITION. Every
// role span, the report prefix [0, prefixEnd) and the condition range are
// blanked; an and/or left in the gap between two adjacent topic spans is a
// list connector. One left anywhere else cannot be placed and sets `hold`.
function listConnectors(text: string, list: readonly NamedSpan[], prefixEnd: number, cond: { start: number; end: number } | null): { and: boolean; or: boolean; hold: boolean } {
  const blank = text.split(""); // UTF-16 units, the unit spans are measured in
  const mask = (s: number, e: number) => { for (let i = Math.max(0, s); i < Math.min(e, blank.length); i++) blank[i] = " "; };
  for (const n of list) mask(n.span.start, n.span.end);
  mask(0, prefixEnd);
  if (cond) mask(cond.start, cond.end);
  const uncovered = blank.join("");
  const topics = list.filter((n) => n.role === "topics").map((n) => n.span).sort((a, b) => a.start - b.start);
  const out = { and: false, or: false, hold: false };
  for (const m of uncovered.matchAll(/(?<![\p{L}\p{N}])(and|or)(?![\p{L}\p{N}])/giu)) {
    const at = m.index!;
    const inGap = topics.some((sp, i) => i > 0 && at >= topics[i - 1].end && at + m[0].length <= sp.start);
    if (!inGap) out.hold = true;
    else if (m[1].toLowerCase() === "or") out.or = true;
    else out.and = true;
  }
  return out;
}

// Every exclusion candidate of one clause, each with its own classified force.
function forceExclusions(
  text: string,
  rf: { kind: "assertive" | "block" | null; prefixEnd: number },
  condRange: { start: number; end: number } | null,
  policy: Policy,
  list: readonly { role: string; span: Span }[],
): ForceExclusion[] {
  const out: ForceExclusion[] = [];
  if (rf.kind === "assertive") {
    out.push({ kind: "report", start: 0, end: rf.prefixEnd, force: classifyReportPrefix(text, rf.prefixEnd - 4, policy) });
  }
  if (condRange) {
    out.push({ kind: "condition", ...condRange, force: classifyCondition(text, condRange, list) });
  }
  return out;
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

// REDTEAM32 fix C: THE closed table of frame connectors. From the first role
// span on, a function word is owned only when it is one of these exact words
// directly before the named role span (only tokens other owners already
// covered, such as the role's determiner, may sit between), in the named
// relations or frames. Every other function word between or after the roles
// is a leftover and HOLDs ("Asha replaces with Meena", "Kiro supports Bedrock
// at", "Asha gives guides by Priya"). Drafts and sources share this path.
// REDTEAM33 fix B: the table is two-way. `at` names the one position where a
// row's connector is allowed (absent = any position directly before the
// role); `required` means that position MUST carry the connector, so a
// missing one HOLDs (connectorContract). Every connector a clause carries is
// also a compared slot (Slots.connectors), on drafts and sources alike.
//   postObject  - the recipient follows the object span, and the relation
//                 verb span does not itself end in "to" ("gives guides to Priya";
//                 the double object "gives Priya guides" takes no connector)
//   postVerb    - the role follows the relation verb span, and that span does
//                 not itself end in the connector ("goes to Priya" carries it
//                 in the verb; "is replaced by Asha" needs it before the agent)
//   postPredicate - a context span after the predicate (relation verb or
//                 status) whose own first word is not a context lead word
//                 ("free for students"; "free in Hall B" leads itself)
type ConnectorAt = "postObject" | "postVerb" | "postPredicate";
interface FrameConnector { words: readonly string[]; before: string; rel?: readonly string[]; frame?: readonly string[]; langStatus?: boolean; at?: ConnectorAt; required?: boolean; }
const FRAME_CONNECTORS: readonly FrameConnector[] = [
  { words: ["to"], before: "recipient", rel: ["GIVES"], at: "postObject", required: true }, // "gives badges to Priya"
  { words: ["to"], before: "recipient", rel: ["ROUTES_TO"], at: "postVerb", required: true }, // "go Priya" HOLDs; "go to" carries it
  { words: ["by"], before: "subject", frame: ["F7"], at: "postVerb", required: true }, // the passive agent
  { words: ["on", "at"], before: "date" }, // "starts at 9:30", "hosts 80 people on 13 March 2027"
  { words: ["and", "or"], before: "topics", rel: ["TOPIC"] }, // placement checked by listConnectors
  { words: ["for"], before: "context", at: "postPredicate", required: true }, // "free for moderators"
  { words: ["in"], before: "status", langStatus: true }, // "The session is in English"
];
// context spans that carry their own lead word need no connector
const CONTEXT_SELF_LEADS: ReadonlySet<string> = new Set([...CONTEXT_LEADS, "as", "to", "near", "beside"]);

// The position test of one row for role span `n`. Shared by the licence
// (frameConnectors) and the requirement (connectorContract), so a connector
// is allowed exactly where the frame says and required exactly there too.
function connectorPosition(fc: FrameConnector, text: string, list: readonly NamedSpan[], n: NamedSpan): boolean {
  if (!fc.at) return true;
  const sp = (role: string) => list.find((x) => x.role === role)?.span;
  const rv = sp("relationVerb");
  const rvWords = rv ? text.slice(rv.start, rv.end).toLowerCase().split(/\s+/).filter(Boolean) : [];
  const verbCarries = rvWords.length > 0 && fc.words.includes(rvWords[rvWords.length - 1]);
  if (fc.at === "postObject") {
    const ob = sp("object");
    return !!ob && ob.end <= n.span.start && !verbCarries;
  }
  if (fc.at === "postVerb") return !!rv && rv.end <= n.span.start && !verbCarries;
  // postPredicate
  const pred = rv ?? sp("status");
  const first = text.slice(n.span.start, n.span.end).trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  return !!pred && pred.end <= n.span.start && !CONTEXT_SELF_LEADS.has(first);
}

// REDTEAM33 fix B: the required half of FRAME_CONNECTORS, and the compared
// connector slot. Read-only over the coverage frameConnectors produced: the
// connector of a role is the covered function word directly before its span
// (a covered determiner of the role may sit between). A required position
// with no connector HOLDs `missing connector: <word>`.
function connectorContract(text: string, toks: readonly Tok[], list: readonly NamedSpan[], covered: ReadonlyArray<[number, number]>, frame: string,
  relationId: string, status: string | undefined, zones: readonly { start: number; end: number }[]): { ok: true; slot: string[] } | { ok: false; reason: string } {
  const isCovered = (t: Tok) => covered.some(([s, e]) => t.start >= s && t.end <= e);
  const slot: string[] = [];
  for (const n of list) {
    let i = toks.findIndex((t) => t.start >= n.span.start) - 1;
    if (i < -1) i = toks.length - 1;
    if (i >= 0 && DETERMINER[toks[i].low] && isCovered(toks[i]) && /^\s+$/.test(text.slice(toks[i].end, n.span.start))) i--;
    const prev = i >= 0 ? toks[i] : null;
    const rows = FRAME_CONNECTORS.filter((fc) => fc.before === n.role
      && (!fc.rel || fc.rel.includes(relationId)) && (!fc.frame || fc.frame.includes(frame))
      && (!fc.langStatus || (statusCanonical(status ?? "") ?? "").startsWith("LANG_")));
    const word = prev && isCovered(prev) && FUNCTION_WORDS.has(prev.low) && rows.some((fc) => fc.words.includes(prev.low)) ? prev.low : null;
    // a role inside a validated report prefix or condition belongs to that
    // grammar ("free when the student card is shown"), not to the frame
    const inZone = zones.some((z) => n.span.start >= z.start && n.span.end <= z.end);
    const required = inZone ? [] : rows.filter((fc) => fc.required && connectorPosition(fc, text, list, n));
    for (const fc of required) {
      if (!word || !fc.words.includes(word)) return { ok: false, reason: `missing connector: ${fc.words[0]}` };
    }
    // a required connector is fixed by frame and role order (both already
    // typed), so it is not compared: "Meena is replaced by Asha" still backs
    // "Asha replaces Meena". Every optional one is compared.
    if (word && required.length === 0) slot.push(`${n.role}:${word}`);
  }
  return { ok: true, slot: slot.sort() };
}
function frameConnectors(text: string, list: readonly NamedSpan[], covered: ReadonlyArray<[number, number]>, frame: string,
  relationId: string, status: string | undefined): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const isCovered = (t: Tok) => covered.some(([s, e]) => t.start >= s && t.end <= e);
  const toks = tokensOf(text);
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (!FUNCTION_WORDS.has(t.low) || isCovered(t)) continue;
    if (list.some((n) => t.start < n.span.end && n.span.start < t.end)) continue;
    // the next role span after t, with only already-covered tokens between
    const next = list.filter((n) => n.span.start >= t.end).sort((a, b) => a.span.start - b.span.start)[0];
    if (!next) continue;
    const between = toks.filter((u) => u.start >= t.end && u.end <= next.span.start);
    if (!between.every(isCovered)) continue;
    if (/[^\s\p{L}\p{N}']/u.test(text.slice(t.end, next.span.start).replace(/[\p{L}\p{N}']+/gu, ""))) continue;
    const ok = FRAME_CONNECTORS.some((fc) => fc.words.includes(t.low) && fc.before === next.role
      && (!fc.rel || fc.rel.includes(relationId)) && (!fc.frame || fc.frame.includes(frame))
      && (!fc.langStatus || (statusCanonical(status ?? "") ?? "").startsWith("LANG_"))
      && connectorPosition(fc, text, list, next));
    if (ok) out.push([t.start, t.end]);
  }
  // the F5 place fragment's one tail: "for" + a closed generic event noun
  // phrase as the whole rest of the clause ("Hall B for the meetup"); the
  // event noun itself stays compared residue (EVENT_VOCAB)
  if (frame === "F5" && relationId === "LOCATED_AT") {
    const lastEnd = Math.max(...list.map((n) => n.span.end), 0);
    const m = /^(\s+)(for)(\s+)(?:(the|this|our)\s+)?([a-z]+)\s*[.!]?\s*$/i.exec(text.slice(lastEnd));
    if (m && GENERIC_EVENT_NOUNS.includes([m[4], m[5]].filter(Boolean).join(" ").toLowerCase())) {
      const f = lastEnd + m[1].length;
      out.push([f, f + 3]);
      if (m[4]) { const d = f + 3 + m[3].length; out.push([d, d + m[4].length]); }
    }
  }
  return out;
}

// REDTEAM32 fix C: every uncovered whole-word occurrence of the comparator
// cue lies directly before a value or date span, or directly after one for
// the postposed cues ("80 seats or more"). "+" is part of the number.
const POSTPOSED_CUES: ReadonlySet<string> = new Set(["or more", "or fewer", "minimum", "maximum"]);
function comparatorPlaced(text: string, phrase: string, list: readonly NamedSpan[]): boolean {
  if (phrase === "+") return true;
  const low = text.toLowerCase(), ph = phrase.toLowerCase();
  const targets = list.filter((n) => n.role === "value" || n.role === "date").map((n) => n.span);
  for (let i = low.indexOf(ph); i >= 0; i = low.indexOf(ph, i + 1)) {
    const j = i + ph.length;
    if (isWordCh(low[i - 1]) || isWordCh(low[j])) continue;
    if (list.some((n) => i < n.span.end && n.span.start < j)) continue;
    const before = targets.some((sp) => sp.start >= j && /^\s+$/.test(text.slice(j, sp.start)));
    const after = POSTPOSED_CUES.has(ph) && targets.some((sp) => sp.end <= i && /^\s+$/.test(text.slice(sp.end, i)));
    if (!before && !after) return false;
  }
  return true;
}

// leftover-word and unknown-word check over a fact clause.
// REDTEAM4 invariant 2: full factual-token coverage of ONE clause, by position.
// A token is covered only when it lies inside one of this clause's own role
// spans or code-derived cue ranges. A word elsewhere in the sentence never
// covers it, and a role surface that also occurs elsewhere covers only its own
// occurrence.
function leftoverCheck(
  text: string,
  roles: Roles,
  covered: Array<[number, number]>,
  roleSpans: Array<[number, number]>,
  consumedCuePhrases: string[],
  policy: Policy,
  preRoleEnd = Math.min(...roleSpans.map(([s]) => s), text.length),
): { ok: boolean; reason?: string; unknown?: boolean; residue?: string[] } {
  const toks = tokensOf(text);
  const ranges: Array<[number, number]> = [...covered];
  const low = text.toLowerCase();
  // REDTEAM28 fix B: each consumed cue explains ONE occurrence, the first
  // whole-word one that no role span already covers. A repeated cue word
  // ("will ... will", "not ... not") leaves its second copy uncovered, so it
  // can never be discarded by the first copy's typed slot.
  // REDTEAM37 fix: one token, one consumer. When the first whole-word
  // occurrence of a consumed cue is ALREADY inside another consume site (a
  // typed role span such as a status cue "free"/"open"/"full"/"cancelled"/
  // "confirmed"/"included"), the cue is already explained there, so the walk
  // stops (break) rather than skipping on (continue) to swallow a duplicate
  // copy outside that span. So "Entry is free free." keeps the second "free"
  // uncovered and HOLDs instead of collapsing into "Entry is free.".
  for (const p of consumedCuePhrases) {
    const ph = p.trim().toLowerCase();
    if (!ph) continue;
    let from = 0;
    for (;;) {
      const i = low.indexOf(ph, from);
      if (i < 0) break;
      const j = i + ph.length;
      from = i + 1;
      if ((isWordCh(ph[0]) && isWordCh(low[i - 1])) || (isWordCh(ph[ph.length - 1]) && isWordCh(low[j]))) continue;
      if (covered.some(([s, e]) => i >= s && j <= e)) break;
      ranges.push([i, j]);
      break;
    }
  }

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

  // REDTEAM6 invariant 3: no global event-vocabulary escape. An uncovered
  // EVENT_VOCAB word ("guests", "meets", "still", "rescheduled") is never
  // discarded. Its whole uncovered run (adjacent function/framing words
  // included, so "for guests" != "with guests") is kept as a residue entry
  // anchored at its position: the number of role spans that end before it.
  // The residue is a compared slot, so it can only narrow a match: "Attendees
  // receive badges for guests" never matches "Attendees receive badges"
  // (RT6-A10), and an uncovered word in a different position never matches.
  const leftovers: string[] = [];
  const residue: string[] = [];
  let run: Tok[] = [];
  let runHasVocab = false;
  const flush = () => {
    if (runHasVocab) {
      const at = roleSpans.filter(([, e]) => e <= run[0].start).length;
      residue.push(`${at}:${run.map((t) => t.low).join(" ")}`);
    }
    run = [];
    runHasVocab = false;
  };
  for (const tk of toks) {
    if (ranges.some(([s, e]) => tk.start >= s && tk.end <= e)) { flush(); continue; }
    const t = tk.low;
    run.push(tk);
    // a quantifier is typed meaning: uncovered, it is a leftover, never skipped
    if (QUANT_WORDS.has(t)) { leftovers.push(t); continue; }
    if (EVENT_VOCAB.has(t)) { runHasVocab = true; continue; }
    // REDTEAM32 fix C: a function word is discarded only BEFORE the first
    // role span (sentence-initial grammar: connectors, framing, the implied
    // subject fragments, each with its own gate). From the first role span
    // on, the relation frame owns every token: a connector there is covered
    // only by frameConnectors (an exact licensed position) and any other
    // function word is a leftover, never skipped.
    if (FUNCTION_WORDS.has(t) && tk.end > preRoleEnd) leftovers.push(t);
    if (FUNCTION_WORDS.has(t)) continue;
    // REDTEAM8 invariant 4: framing/CTA vocabulary is NOT discarded inside a
    // fact clause. "Join us, entry is free" carries imperative force in the
    // same clause, so an uncovered framing word is residue and HOLDs
    // (RT8-C09-C11). A clause made only of framing words still takes the
    // framing path (isFraming) before any fact typing. REDTEAM22: the
    // invitation opener of an implied-subject clause ("Join us at Hall B",
    // spec TN4/T12) reaches here already covered, and only when
    // impliedFragment parsed it; there is no positional exemption.
    leftovers.push(t); // a numeral or relation word no span covered is NOT discarded
  }
  flush();
  if (leftovers.length > 0) return { ok: false, reason: `unparsed words: ${leftovers[0]}` };
  return { ok: true, residue };
}

function isMonthOrWeekday(w: string): boolean {
  return /^(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/.test(w);
}

// REDTEAM4 invariant 6: material-link identity. The material nouns of a LINK
// clause ("agenda", "slides", "recording") outside the destination span are
// part of the compared link identity, never discarded.
// REDTEAM34 fix A: ONE closed table of link lead-in heads (material nouns plus
// link/links) with grammatical number and, for a singular head, the
// indefinite-article form it takes ("a slide", "an agenda"). No pronunciation
// is guessed: a word outside this table never licenses "a"/"an".
export const LINK_HEAD_TABLE: Readonly<Record<string, { num: "sg" | "pl"; art?: "a" | "an" }>> = {
  link: { num: "sg", art: "a" }, links: { num: "pl" },
  slide: { num: "sg", art: "a" }, slides: { num: "pl" },
  recording: { num: "sg", art: "a" }, recordings: { num: "pl" },
  signup: { num: "sg", art: "a" }, signups: { num: "pl" },
  handbook: { num: "sg", art: "a" }, handbooks: { num: "pl" },
  guide: { num: "sg", art: "a" }, guides: { num: "pl" },
  form: { num: "sg", art: "a" }, forms: { num: "pl" },
  agenda: { num: "sg", art: "an" }, agendas: { num: "pl" },
};
export const MATERIAL_NOUNS = new Set(Object.keys(LINK_HEAD_TABLE).filter((w) => w !== "link" && w !== "links"));
function linkMaterial(toks: Tok[], linkSpan: Span, list: readonly NamedSpan[]): { material: string; ranges: Array<[number, number]> } {
  const outside = toks.filter((t) => t.end <= linkSpan.start || t.start >= linkSpan.end);
  const ranges: Array<[number, number]> = [];
  const mats: string[] = [];
  const isMat = (t: Tok) => t.low === "link" || t.low === "links" || MATERIAL_NOUNS.has(t.low);
  for (const t of outside) {
    if (t.low === "link" || t.low === "links") ranges.push([t.start, t.end]);
    else if (MATERIAL_NOUNS.has(t.low)) { mats.push(t.low); ranges.push([t.start, t.end]); }
  }
  // REDTEAM33 fix A: the link lead-in is a closed grammar, owned only when it
  // is the WHOLE text before the link span and no other role precedes it:
  //   [the|a|an] MATERIAL/LINK+ (is|are) [on|in]  LINK
  // with "is" after a singular head noun and "are" after a plural one.
  // Anything else before the link stays uncovered and HOLDs as a leftover.
  const inRole = (t: Tok) => list.some((n) => t.start >= n.span.start && t.end <= n.span.end);
  const pre = toks.filter((t) => t.end <= linkSpan.start && !inRole(t));
  if (!list.some((n) => n.role !== "link" && n.span.end <= linkSpan.start) && pre.length >= 2) {
    let i = 0;
    const lead: Array<[number, number]> = [];
    if (["the", "a", "an"].includes(pre[0].low)) { lead.push([pre[0].start, pre[0].end]); i = 1; }
    // modifiers may be compared EVENT_VOCAB residue ("livestream"); the
    // head noun directly before the copula is a material or link noun
    const art = lead.length ? pre[0].low : null;
    const firstNoun = i;
    while (i < pre.length && (isMat(pre[i]) || EVENT_VOCAB.has(pre[i].low))) i++;
    const head = i > firstNoun ? pre[i - 1] : undefined;
    const cop = pre[i];
    // REDTEAM34 fix A: number and article come from LINK_HEAD_TABLE only. The
    // copula agrees with the head's number; "a"/"an" requires every
    // material/link noun of the lead-in to be singular and the word right
    // after the article to be a table word taking exactly that article
    // ("A slides link", "A agenda link" and "A livestream link" stay
    // uncovered and HOLD). "the" takes either number.
    const headInfo = head && Object.hasOwn(LINK_HEAD_TABLE, head.low) ? LINK_HEAD_TABLE[head.low] : undefined;
    const next = pre[firstNoun];
    const artOk = art !== "a" && art !== "an" ? true
      : pre.slice(firstNoun, i).every((t) => !isMat(t) || LINK_HEAD_TABLE[t.low].num === "sg")
        && !!next && Object.hasOwn(LINK_HEAD_TABLE, next.low) && LINK_HEAD_TABLE[next.low].art === art;
    if (headInfo && artOk && cop && cop.low === (headInfo.num === "pl" ? "are" : "is")) {
      lead.push([cop.start, cop.end]);
      i++;
      if (i < pre.length && (pre[i].low === "on" || pre[i].low === "in")) { lead.push([pre[i].start, pre[i].end]); i++; }
      if (i === pre.length - 1 && ["the", "a", "an"].includes(pre[i].low)) { lead.push([pre[i].start, pre[i].end]); i++; }
      if (i === pre.length) ranges.push(...lead);
    }
  }
  return { material: mats.join("+"), ranges };
}

// Type one clause. Every role is an offset span into THIS clause's own text;
// no sibling clause and no joined sentence text ever satisfies a role
// (REDTEAM4 A01-A05, A17).
export function typeClause(c: ExtractedClause, eventId: string, policy: Policy): TypedClause {
  const base = { clauseId: c.clauseId, sentenceId: c.sentenceId, text: c.text, connector: c.connector ?? null, sourceFactHint: c.sourceFactHint, hedge: isHedge(c.text) };
  const text = c.text;
  if (typeof text !== "string" || !text.trim()) return { ...base, kind: "hold", reason: "empty clause" };

  // REDTEAM6 invariant 1: the raw sentence was classified before any
  // punctuation was set aside; a quoted or interrogative sentence HOLDs.
  if (c.rawHold) return { ...base, kind: "hold", reason: c.rawHold };

  if (isFraming(text)) return { ...base, kind: "framing" };

  // Invisible, combining, control, non-NFC or non-Latin look-alike text never types.
  if (textUnsafe(text)) return { ...base, kind: "hold", reason: "unsafe text" };

  // Quotation is not the author's or source's own assertion (REDTEAM A33-A35,
  // RT6-B01-B04): any quote mark other than a letter'letter apostrophe.
  if (rawQuoted(text)) return { ...base, kind: "hold", reason: "quotation" };

  // Report frame: "<reporter> confirms/announced ... that <fact>".
  const rf = reportFrame(text);
  if (rf.kind === "block") return { ...base, kind: "hold", reason: "too_complex" };
  const reportHandled = rf.kind === "assertive";
  // REDTEAM10: a report frame has exactly one "that"; a second one in the core
  // would otherwise be skipped as a function word.
  if (reportHandled && (text.toLowerCase().match(/\bthat\b/g) ?? []).length !== 1) return { ...base, kind: "hold", reason: "too_complex" };
  // Condition subordinate ("when/who/which ..."), unless this is a report frame.
  const cond = reportHandled ? null : extractCondition(text);
  const condHandled = !!cond;

  if (tooComplex(text, { reportHandled, condHandled })) return { ...base, kind: "hold", reason: "too_complex" };

  // Count negation on the asserted core only (a report prefix is stripped).
  const coreForNeg = reportHandled ? text.slice(rf.prefixEnd) : text;
  const neg = countNegation(coreForNeg);
  if (neg >= 2) return { ...base, kind: "hold", reason: "double negation" };

  // A fact clause must name its frame (REDTEAM4 A63).
  if (!c.frame) return { ...base, kind: "hold", reason: "no frame" };

  // Identity-bearing spans: every role surface is read from this clause's text.
  const foldAt = reportHandled ? rf.prefixEnd + (text.slice(rf.prefixEnd).length - text.slice(rf.prefixEnd).trimStart().length) : -1;
  const sc = checkSpans(text, c.spans, c.frame, foldAt);
  if (!sc.ok) return { ...base, kind: "hold", reason: sc.reason };
  const roles = sc.roles;
  // A question mark inside the clause, outside a URL link span, is interrogative.
  {
    const ls = sc.list.find((n) => n.role === "link")?.span;
    const outside = ls ? text.slice(0, ls.start) + text.slice(ls.end) : text;
    if (QUESTION_CH.test(outside)) return { ...base, kind: "hold", reason: "question" };
    // REDTEAM24 invariant 1: a typed clause never crosses an internal sentence
    // terminator ("Hall A! Hold 80 seats", "Asha... replace Meena"). The
    // extractor supplies no validated sentence boundary inside a clause, so
    // the clause HOLDs (a source with it is quarantined and backs nothing).
    // REDTEAM25: checked outside the link span and outside validated
    // declared-proper alias spans only (maskDeclaredProper).
    {
      const masked = maskDeclaredProper(text, sc, policy);
      const outside = ls ? masked.slice(0, ls.start) + masked.slice(ls.end) : masked;
      if (INTERNAL_TERMINATOR.test(outside)) return { ...base, kind: "hold", reason: "sentence terminator in clause" };
    }
    // REDTEAM8 invariant 1: an approved hashtag is edge-gap decoration only.
    // Any hash sign inside a clause (bound role or uncovered text), outside a
    // LINK span that the link grammar validates as a URL, HOLDs (RT8-A22-A24).
    if (HASH_CH.test(outside)) return { ...base, kind: "hold", reason: "hashtag in clause" };
    if (ls && HASH_CH.test(text.slice(ls.start, ls.end)) && !isHttpUrl(text.slice(ls.start, ls.end))) {
      return { ...base, kind: "hold", reason: "hashtag in clause" };
    }
  }
  // REDTEAM7 invariant 2: sentence force is read BEFORE any function word is
  // dropped. An auxiliary in subject-inversion position marks the clause
  // interrogative, punctuation or not (RT7-D19, D21, D22).
  // REDTEAM9: report prefix and condition are classified before exclusion.
  // REDTEAM10: the condition range is bounded by the clause's own role spans,
  // and only that range is ever consumed as the condition.
  const condRange = cond ? conditionRange(text, cond.start, sc.list) : null;
  const condPhrase = condRange ? text.slice(condRange.start, condRange.end).trim().toLowerCase() : null;
  const exclusions = forceExclusions(text, rf, condRange, policy, sc.list);
  if (exclusions.some((x) => x.force === "unparsed")) return { ...base, kind: "hold", reason: "unparsed range" };
  if (invertedAux(text, sc, c.frame, exclusions)) return { ...base, kind: "hold", reason: "question" };
  if (!statusDeclarative(sc, roles)) return { ...base, kind: "hold", reason: "imperative" };
  if (vocativeCommand(text, sc)) return { ...base, kind: "hold", reason: "vocative command" };
  if (!licensedBe(text, sc)) return { ...base, kind: "hold", reason: "bare base-form be" };
  // REDTEAM29: every finite verb agrees with the surface subject, before any
  // auxiliary or relation form is normalised away
  const fa = finiteAgreement(text, sc, exclusions, policy);
  if (!fa.ok) return { ...base, kind: "hold", reason: "subject-verb agreement" };
  {
    const ls = sc.list.find((n) => n.role === "link")?.span;
    const outside = ls ? text.slice(0, ls.start) + text.slice(ls.end) : text;
    if (untypedDelimiter(text, outside, c.frame, sc)) return { ...base, kind: "hold", reason: "untyped delimiter" };
  }

  // subject (an implied subject is THIS_EVENT and nothing else)
  const toks = tokensOf(text);
  let subjRes: SubjectRes = { canonical: "THIS_EVENT" };
  // REDTEAM17: identity takes no clause position (entityIdentity)
  // REDTEAM36: the subject identity is resolved from the validated identity
  // surface, so a determiner left just outside the subject span ("The" before
  // "North Desk") selects the complete configured alias instead of the bare id.
  if (roles.subject) {
    const ssp = sc.list.find((n) => n.role === "subject")?.span;
    const surf = ssp ? identitySurface(text, ssp, nounRole(text, ssp, toks), policy) : roles.subject;
    subjRes = resolveSubject(surf, policy);
  }
  if (subjRes.pronoun) return { ...base, kind: "hold", reason: "pronoun subject" };
  if (subjRes.ambiguous) return { ...base, kind: "hold", reason: "ambiguous alias" };
  const subjectKey = subjRes.canonical;

  // relation
  let relationId = "STATUS";
  let converse = false;
  const relVerb = roles.relationVerb ?? (roles.status ? "is" : roles.link ? "link" : "");
  if (sc.implied && (c.frame === "F4" || c.frame === "F12") && roles.date && !roles.object
    && /^(at|on)$/i.test(roles.relationVerb?.trim() ?? "")) {
    // REDTEAM23 invariant 4: inside the date fragment grammar, "at"/"on"
    // introducing a date/time span is ON_DATE ("At 9 AM UTC."); "at" with a
    // place object (F5) still resolves to LOCATED_AT below.
    relationId = "ON_DATE";
  } else if (roles.relationVerb) {
    const r = resolveRelation(roles.relationVerb);
    if (!r) return { ...base, subjectKey, kind: "hold", reason: "sentence shape not supported" };
    relationId = r.id;
    converse = r.converse;
  } else if (roles.link) {
    relationId = "LINK";
  } else if (roles.topics) {
    relationId = "TOPIC";
  } else if ((c.frame === "F2" || c.frame === "F3") && roles.value) {
    relationId = "CAPACITY"; // apposition/bracket: relation from the unit default
  } else if (c.frame === "F5" && roles.object) {
    relationId = "LOCATED_AT"; // "Hall B for the meetup": the frame is the relation
  } else if ((c.frame === "F4" || c.frame === "F12") && roles.date) {
    relationId = "ON_DATE"; // "Saturday 13 March 2027 in Hall B"
  } else if (roles.status) {
    relationId = "STATUS";
  } else if (c.frame === "F1" || c.frame === "F6" || c.frame === "F7" || c.frame === "F8") {
    // a verb frame with no verb span has no typable relation
    return { ...base, subjectKey, kind: "hold", reason: "sentence shape not supported" };
  }
  const rdef = relationDef(relationId);

  // F7 agent passive must have an agent (the "by" SUBJ). roles.subject carries it.
  if (c.frame === "F7" && !roles.subject) return { ...base, subjectKey, kind: "hold", reason: "no agent" };

  // A STATUS clause whose adjective is outside the closed vocabulary is not a
  // checkable claim and holds (REDTEAM2 pt 5; pt 7 out-of-grammar consistency).
  if (relationId === "STATUS" && roles.status && statusCanonical(roles.status) === null) {
    return { ...base, subjectKey, kind: "hold", reason: "unsupported status" };
  }

  // Frame-order check (spec 5.2 step 1): roles must sit in the order the frame
  // fixes, read from the clause text, NOT from Nova's labels. This is where a
  // model that swaps subject/object (O6) dies.
  if (!frameOrderOk(c.frame, text, sc)) return { ...base, subjectKey, kind: "hold", reason: "slot subject" };

  const consumedCues: string[] = [];

  // consume the report-frame prefix and any condition phrase so they are not leftovers
  if (reportHandled) consumedCues.push(text.slice(0, rf.prefixEnd));
  if (condPhrase) consumedCues.push(condPhrase);

  // number / unit via value surface
  let num: string | null = null; // exact rational "n/d"
  let numHigh: string | null = null;
  let unit: string | null = null;
  if (roles.value) {
    // REDTEAM5 invariant 4: anchored whole-surface value grammars. A surface
    // with any currency marker is money and must match the money grammar
    // exactly (one currency, one strict amount, nothing else) or HOLD; it never
    // falls through to the quantity path (RT5-A36-A38, A43, A44).
    const money = parseMoney(roles.value);
    if (money.value !== null && money.unit) {
      num = money.value;
      unit = money.unit;
    } else if (hasCurrencyMarker(roles.value)) {
      // REDTEAM22: the only other money shape is the strict two-bound range
      const mr = parseMoneyRange(roles.value);
      if (!mr) return { ...base, subjectKey, kind: "hold", reason: "unparsed value" };
      num = mr.low;
      numHigh = mr.high;
      unit = mr.unit;
    } else {
      // Quantity/duration: NUMBER [UNIT], anchored. The number is every token
      // before the unit and must parse whole; at most ONE unit token, and it
      // must be the last token (RT5-A39-A42: "1 hour minutes", "1 hour hour").
      // Decimal and comma structure is preserved (REDTEAM A08).
      const vtoks = roles.value.toLowerCase().split(/\s+/).filter(Boolean);
      const unitAt = vtoks.map((w, i) => (UNITS[w] ? i : -1)).filter((i) => i >= 0);
      if (unitAt.length > 1 || (unitAt.length === 1 && unitAt[0] !== vtoks.length - 1)) {
        return { ...base, subjectKey, kind: "hold", reason: "unparsed value" };
      }
      if (unitAt.length === 1) unit = UNITS[vtoks[vtoks.length - 1]];
      const numWords = unitAt.length === 1 ? vtoks.slice(0, -1) : vtoks;
      const numText = numWords.join(" ").replace(/\+$/, "");
      const np = parseNumber(numText);
      if (np.relative) return { ...base, subjectKey, kind: "hold", reason: "relative number" };
      if (np.malformed) return { ...base, subjectKey, kind: "hold", reason: "malformed number" };
      num = np.value;
      if (num !== null && unit === null) unit = "NONE";
    }
  }
  // Fail closed: a value surface that no strict parse could turn into a number or
  // a recognised currency amount cannot back anything (REDTEAM2 pt 1). Holding
  // here is what stops two unparseable surfaces ("1k"/"2k", EUR/₹ with bad
  // grouping, Unicode digits, "version 2.10") from matching as empty==empty.
  if (roles.value && num === null) return { ...base, subjectKey, kind: "hold", reason: "unparsed value" };

  // date
  let date = null as Slots["date"];
  if (roles.date) {
    const dp = parseDate(roles.date, policy.dateOrder ?? "DMY");
    if (dp.relative) return { ...base, subjectKey, kind: "hold", reason: "relative date" };
    if (dp.invalid) return { ...base, subjectKey, kind: "hold", reason: "invalid date" };
    if (dp.weekdayMismatch) return { ...base, subjectKey, kind: "hold", reason: "weekday mismatch" };
    date = dp.date;
  }

  // REDTEAM22 invariant 1: the ONLY way a clause keeps the implied THIS_EVENT
  // subject is a whole-clause match of its frame's closed fragment grammar
  // (impliedFragment). It runs after the value and date grammars only so
  // their own named HOLD reasons stay first; no fact is formed before it.
  const frag = sc.implied ? impliedFragment(text, sc, c.frame) : null;
  if (frag && !frag.ok) return { ...base, kind: "hold", reason: frag.reason };

  // comparator (re-derived from text)
  let comparator: Comparator = rdef?.defaultComparator ?? "EQ";
  const cmp = findComparator(text, !!date);
  // REDTEAM22: a money range is its own comparator; a second comparator cue
  // on it ("at least EUR 20-30") has no single reading and HOLDs.
  if (numHigh !== null && cmp) return { ...base, subjectKey, kind: "hold", reason: "unparsed value" };
  if (numHigh !== null) comparator = "RANGE";
  if (cmp) { comparator = cmp.cmp; consumedCues.push(cmp.phrase); }
  // REDTEAM32 fix C: a comparator cue is a frame connector of its value or
  // date span, so it must sit directly before that span (or directly after
  // it, for the postposed cues); "starts on 13 March 2027 by" HOLDs
  if (cmp && !comparatorPlaced(text, cmp.phrase, sc.list)) return { ...base, subjectKey, kind: "hold", reason: "comparator position" };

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
  // REDTEAM13 R13: modality and tense are read from the asserted core after
  // an accepted report prefix, as negation is; the reporter's own auxiliary
  // ("The venue had stated that") is not a slot of the embedded fact. The
  // prefix itself is consumed whole above.
  let modality: Modality = "REALIS";
  const mod = findModality(coreForNeg);
  if (mod) { modality = mod.modality; consumedCues.push(mod.phrase); }

  // tense and the rest of the verb group: one typed construction (REDTEAM30)
  const vg = verbGroup(text, sc, exclusions, c.frame, fa, coreForNeg, relVerb);
  if (!vg.ok) return { ...base, subjectKey, kind: "hold", reason: vg.reason };
  let tense: Tense = vg.tense;
  // REDTEAM31 fix B: with an explicit subject the tense auxiliaries are
  // covered only by position, by verbGroup (vg.cover); this word search runs
  // only for subjectless clauses, whose fragment grammar parsed them whole
  if (!sc.surface) {
    for (const a of [...FUTURE_AUX, ...PAST_AUX]) if (hasWord(coreForNeg, a)) consumedCues.push(a);
  }

  // authority / context scope
  // REDTEAM10: a parsed report prefix is attribution, not scope: its verb
  // ("confirmed") is blanked, offsets kept, before authority cues are read.
  const authText = reportHandled ? " ".repeat(rf.prefixEnd) + text.slice(rf.prefixEnd) : text;
  const authRes = normalizeAuthority(authText, sc.list);
  if (authRes.hold) return { ...base, subjectKey, kind: "hold", reason: authRes.hold };
  const authority = authRes.tags;
  for (const p of authRes.phrases) consumedCues.push(p);
  // a code-derived condition ("when registration closes") is a compared context
  // REDTEAM17: one parse of the accepted prefix feeds attribution
  const attr = reportAttribution(reportHandled ? parseReportPrefix(text, rf.prefixEnd - 4, policy) : null);
  if (attr.ambiguous) return { ...base, subjectKey, kind: "hold", reason: "ambiguous alias" };
  const attribution = attr.attribution;
  // REDTEAM16: context keeps exact case (names inside "for NASA staff" are
  // identity, RT16-B01-B12); only the closed lead word folds (contextItem).
  const condContext = condRange ? contextItem(text.slice(condRange.start, condRange.end)) : null;
  const context = [...(roles.context ?? []).map(contextItem), ...(condContext ? [condContext] : []), ...(attribution ? [attribution] : [])]
    .sort();

  // Positional coverage: own role spans, typed determiners and link material.
  // REDTEAM34 fix B: before any determiner is typed or stripped
  const pd = properDeterminer(text, sc.list, toks, policy);
  if (pd) return { ...base, subjectKey, kind: "hold", reason: pd };
  const covered: Array<[number, number]> = sc.list.map((n) => [n.span.start, n.span.end]);
  const quant: string[] = [];
  const spanOf = (role: string) => sc.list.find((n) => n.role === role)?.span;
  // REDTEAM35/36 cause 1: the identity noun is the validated determiner+name
  // surface, so a determiner-led declared alias keeps its own canonical id in
  // every entity role ("The North Desk" => north-the, "Our North Desk" =>
  // north-our) whether the determiner is inside the span or left just outside
  // it, instead of collapsing to the bare name. The quantifier (nr.det) is
  // unchanged, so quant comparison is untouched. One span-level helper so the
  // adjacent-determiner coverage uses the single consume site below, shared by
  // object, recipient and (via the topic loop) topic spans alike.
  const nounOfSpan = (sp: Span): NounRole => {
    const nr = nounRole(text, sp, toks);
    if (nr.detRange) covered.push(nr.detRange);
    return { ...nr, noun: identitySurface(text, sp, nr, policy) };
  };
  const nounOf = (role: string): NounRole | null => {
    const sp = spanOf(role);
    return sp ? nounOfSpan(sp) : null;
  };
  const subjNoun = nounOf("subject");
  if (subjNoun && STRONG_QUANT.has(subjNoun.det)) quant.push(`subject:${subjNoun.det}`);
  const objNoun = relationId === "STATUS" && roles.status ? null : nounOf("object");
  if (objNoun) quant.push(`object:${objNoun.det}`);
  const recNoun = sc.reflexive ? null : nounOf("recipient");
  if (recNoun) quant.push(`recipient:${recNoun.det}`);
  // REDTEAM36: topics do not pass through nounOf, so give each topic the same
  // span-level identity rule and the same adjacent-determiner coverage. A
  // determiner just outside a topic span is otherwise left uncovered (holding a
  // correct "The summit covers Our North Desk.", RT36-R08/R16) while two
  // configured aliases collapse to one bare id. Topic spans are listed in
  // roles.topics order, so index i aligns; the entityIdentity call below reads
  // the remapped roles.topics, leaving the invariants15 source-scan line as is.
  if (roles.topics) {
    const topicSpans = sc.list.filter((n) => n.role === "topics").map((n) => n.span);
    if (topicSpans.length === roles.topics.length) {
      roles.topics = roles.topics.map((_t, i) => nounOfSpan(topicSpans[i]).noun);
    }
  }
  if (relationId === "STATUS" && roles.status && !roles.relationVerb) {
    const ss = spanOf("subject"), sts = spanOf("status");
    const m = ss && sts && ss.end <= sts.start ? STATUS_COPULA_GAP.exec(text.slice(ss.end, sts.start)) : null;
    if (m && ss) covered.push([ss.end + m[1].length, ss.end + m[1].length + m[2].length]);
  }
  let material = "";
  if (relationId === "LINK" && spanOf("link")) {
    const lm = linkMaterial(toks, spanOf("link")!, sc.list);
    material = lm.material;
    covered.push(...lm.ranges);
  }

  // leftover + unknown-word check
  // REDTEAM22: no blanket implied-subject prefix exemption. Only the tokens the
  // fragment grammar itself parsed as its invitation opener are covered.
  if (frag) covered.push(...frag.invitation);
  // REDTEAM30: exactly the auxiliaries verbGroup validated (has, have, did)
  covered.push(...vg.cover);
  // REDTEAM31 fix B: the other chain tokens verbGroup validated, by position
  covered.push(...vg.chainCover);
  // REDTEAM32 fix C: the frame's own connectors, by exact position
  covered.push(...frameConnectors(text, sc.list, covered, c.frame, relationId, roles.status));
  // REDTEAM33 fix B: a required connector that is missing HOLDs; the
  // connectors present are a compared slot (read-only, covers nothing)
  const cc = connectorContract(text, toks, sc.list, covered, c.frame, relationId, roles.status, exclusions);
  if (!cc.ok) return { ...base, subjectKey, kind: "hold", reason: cc.reason };
  // REDTEAM33 fix A: preRoleEnd 0, so no uncovered function word is
  // discarded anywhere in the clause (prefix, between roles, tail). Validated
  // lead-ins reach leftoverCheck already covered by their own grammar (report
  // prefix, condition, invitation opener, link lead-in in linkMaterial).
  const lo = leftoverCheck(text, roles, covered, sc.list.map((n) => [n.span.start, n.span.end] as [number, number]), consumedCues, policy, 0);
  if (!lo.ok) return { ...base, subjectKey, kind: "hold", reason: lo.reason };

  // Role-span integrity: a surviving fact clause must have every content role
  // surface present and non-overlapping in its own text (REDTEAM3 P0). This is
  // the last gate before a clause becomes a typed fact, so every corrupted
  // proposal that reached here fails closed.
  // Relation completeness: a relation whose meaning lives in a role cannot have
  // that role dropped. A corrupted proposal that omits the object of "includes
  // snacks" to leave the content noun unroled (hidden by EVENT_VOCAB) must HOLD,
  // not match an equally stripped source (REDTEAM3 token coverage).
  const hasText = (s?: string | null) => !!(s && s.trim());
  const OBJECT_RELATIONS = new Set(["INCLUDES", "REQUIRES", "RECEIVES", "REPLACES", "HIRES", "LOCATED_AT", "HAS", "PROVIDES", "SUPPORTS"]);
  if (OBJECT_RELATIONS.has(relationId) && !hasText(roles.object)) return { ...base, subjectKey, kind: "hold", reason: "role span" };
  if (relationId === "ROUTES_TO" && !hasText(roles.recipient)) return { ...base, subjectKey, kind: "hold", reason: "role span" };
  if (relationId === "GIVES" && !hasText(roles.recipient)) return { ...base, subjectKey, kind: "hold", reason: "role span" };

  // subject/object by frame (role order). Object and recipient identity keep
  // case and number; an alias resolves to its entity id.
  let subject = subjRes.canonical ?? "THIS_EVENT";
  const objId = objNoun ? entityIdentity(objNoun.noun, policy) : null;
  const recId = !sc.reflexive && recNoun ? entityIdentity(recNoun.noun, policy) : null;
  if (objId?.ambiguous || recId?.ambiguous) return { ...base, subjectKey, kind: "hold", reason: "ambiguous alias" };
  let object: string | null = objId ? objId.key : null;
  let recipient: string | null = sc.reflexive ? subject : recId ? recId.key : null;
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
    // REDTEAM17: a flat item set has no grouping, so a clause mixing "and" and
    // "or" cannot be typed and HOLDs (RT17-E03, E04)
    // REDTEAM18: list connectors are read only from UNCOVERED text between
    // adjacent topic spans. Words inside a topic alias ("Research and
    // Development"), the subject, a report prefix or a condition are not
    // connectors (RT18-R23-R26). An and/or in uncovered text outside those
    // gaps is not a list connector the grammar can place, so it fails closed.
    const lc = listConnectors(text, sc.list, reportHandled ? rf.prefixEnd : 0, condRange);
    if (lc.hold || (lc.or && lc.and)) return { ...base, subjectKey, kind: "hold", reason: "mixed and/or" };
    const op = lc.or ? "OR" : "AND";
    const items = roles.topics.map((t) => entityIdentity(t, policy));
    if (items.some((x) => x.ambiguous)) return { ...base, subjectKey, kind: "hold", reason: "ambiguous alias" };
    object = op + ":" + items.map((x) => x.key).sort().join("|");
  }
  // LINK / material location: the link or location surface is the compared slot,
  // so "the link is on the event page" never matches a different destination.
  // The full URL (query and fragment kept) plus the material noun is the identity.
  // REDTEAM16: an http(s) URL with any userinfo ("alice@", "alice:pw@", even
  // an empty "@") HOLDs; normalizeUrl does not carry it (RT16-E01-E04).
  // REDTEAM17: the URL parser, not a raw prefix, is the authority. A link the
  // parser accepts must be http(s), written in the canonical "scheme://host"
  // form (no extra slash, no backslash: RT17-D01-D05), and carry no username
  // or password.
  if (relationId === "LINK" && roles.link) {
    const lr = linkReason(roles.link.trim());
    if (lr) return { ...base, subjectKey, kind: "hold", reason: lr };
  }
  if (relationId === "LINK" && roles.link) object = `${material}@${normalizeUrl(roles.link)}`;

  const slots: Slots = {
    subject,
    relation: relationId,
    object,
    recipient,
    number: num,
    numberHigh: numHigh,
    quant: quant.sort(),
    unit,
    comparator,
    negation,
    date: date ?? null,
    authority,
    context,
    tense,
    modality,
    residue: lo.residue ?? [],
    eventId: subjRes.orgWide ? "ORG_WIDE" : eventId,
    ...(fa.form !== undefined ? { finite: fa.form } : {}),
    ...(vg.key ? { verbGroup: vg.key } : {}),
    ...(cc.slot.length ? { connectors: cc.slot } : {}),
  };
  // REDTEAM26 fix 2: the clause's own words for the lexical correction scan,
  // with every validated entity and link span blanked (same length), so a
  // name ("Updated Hall") or a URL ("/now") never reads as a correction word.
  let markerText = text;
  for (const n of sc.list) {
    if (!ENTITY_ROLES.has(n.role) && n.role !== "link") continue;
    markerText = markerText.slice(0, n.span.start) + " ".repeat(n.span.end - n.span.start) + markerText.slice(n.span.end);
  }
  return { ...base, subjectKey, kind: "fact", slots, markerText };
}

// Two fact siblings correct each other when they assert different values of the
// same subject+relation ("Hall B has 120 seats; it now has 80").
function correctsSame(a: TypedClause, b: TypedClause): boolean {
  if (!a.slots || !b.slots) return false;
  const x = a.slots, y = b.slots;
  // REDTEAM16: exact entityIdentity scope (declared case-insensitive aliases share it)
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
  const disjunct = new Set<string>();
  for (const arr of bySentence.values()) {
    if (arr.length < 2) continue;
    if (arr.some((c) => c.connector === "or")) for (const c of arr) disjunct.add(c.clauseId);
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
  return clauses.map((c) => ({
    ...c,
    ...(dependent.has(c.clauseId) ? { dependent: true } : {}),
    ...(disjunct.has(c.clauseId) ? { disjunct: true } : {}),
  }));
}

export function typeExtraction(ex: Extraction, eventId: string, policy: Policy): TypedClause[] {
  if (!ex || !Array.isArray(ex.clauses)) return [];
  // each clause is typed against its OWN text only (never a joined sentence)
  const typed = ex.clauses.map((c) => typeClause(c, eventId, policy));
  return applyTaint(typed);
}
