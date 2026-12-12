// Closed tables for the verifier. Every addition needs a mutation case
// (VERIFIER-RULES.md). Nothing here is produced by a model at runtime.

import type { Comparator, Modality } from "./types.ts";

// Relation ids and their verb/noun synonyms. argOrder "forward" = subject
// before verb; "converse" synonyms flip subject/object. adjunct: JOINT folds a
// date/place adjunct into the same fact; SPLIT makes each adjunct its own fact.
export interface RelationDef {
  id: string;
  synonyms: string[];
  converseSynonyms?: string[];
  scheduled?: boolean; // PRESENT and FUTURE fold to one NONPAST class
  defaultComparator?: Comparator;
  defaultUnit?: string;
}

export const RELATIONS: RelationDef[] = [
  {
    id: "CAPACITY",
    synonyms: ["has", "have", "holds", "hold", "seats", "seat", "accommodates", "hosts", "host", "capacity of"],
    defaultUnit: "seat",
  },
  { id: "REPLACES", synonyms: ["replaced", "replaces", "replace"], converseSynonyms: ["took over from", "takes over from"] },
  { id: "HIRES", synonyms: ["hired", "hires", "hire"] },
  { id: "GIVES", synonyms: ["gave", "gives", "give", "handed", "hands", "hand"], converseSynonyms: ["received from"] },
  { id: "REG_DEADLINE", synonyms: ["closes", "close", "register by", "last date to register"], scheduled: true, defaultComparator: "LE" },
  { id: "STARTS", synonyms: ["starts", "start", "begins", "begin", "opens", "open"], scheduled: true },
  { id: "ENDS", synonyms: ["ends", "end", "finishes", "finish"], scheduled: true },
  { id: "ON_DATE", synonyms: ["is on", "on", "held on", "be held on", "will be held on", "takes place on", "will be on", "was on"], scheduled: true },
  { id: "LOCATED_AT", synonyms: ["at", "in", "held in", "held at", "be held in", "be held at", "will be held in", "will be held at", "takes place in", "takes place at", "will be in", "was in"], scheduled: true },
  { id: "PRICE", synonyms: ["costs", "cost", "priced at"], scheduled: true, defaultUnit: "INR" },
  { id: "TOPIC", synonyms: ["covers", "cover", "on topic"] },
  { id: "STATUS", synonyms: ["is", "are", "be", "remains", "remain"] },
  { id: "LINK", synonyms: ["register at", "sign up at", "link"] },
  { id: "CONTACT", synonyms: ["contact", "call", "email"] },
  { id: "HAS", synonyms: ["has access", "has", "have"] },
  // REDTEAM-2 round-2: a small set of strict typed kinds real posts use. Each is
  // a closed verb list; the number/object/recipient slots are compared like any
  // other relation, and an unknown verb still falls through to HOLD.
  { id: "DURATION", synonyms: ["lasts", "runs for"], defaultUnit: "minute" },
  { id: "INCLUDES", synonyms: ["includes", "include"] },
  { id: "RECEIVES", synonyms: ["receive", "receives"] },
  { id: "REQUIRES", synonyms: ["need", "needs", "require", "requires"] },
  { id: "ROUTES_TO", synonyms: ["go", "goes", "go to", "goes to"] },
  // REDTEAM4 usefulness: two more closed provision verbs real posts use. The
  // object is a required, compared role (exact case, article and number).
  { id: "PROVIDES", synonyms: ["provides", "provide", "offers", "offer"] },
  { id: "SUPPORTS", synonyms: ["supports", "support"] },
];

// REDTEAM31 fix D: closed active progressive forms of the single-word base
// relation verbs, written out (no stemming of unknown -ing words). Each maps
// to its base synonym; pipeline.ts verbGroup accepts one only directly after
// a be-form and types it PROGRESSIVE. Not finite on its own.
export const PROGRESSIVE_FORMS: Record<string, string> = {
  replacing: "replace", hiring: "hire", giving: "give", handing: "hand",
  holding: "hold", hosting: "host", seating: "seat", accommodating: "accommodates",
  starting: "start", beginning: "begin", opening: "open", ending: "end", finishing: "finish",
  closing: "close", costing: "cost", covering: "cover", including: "include",
  receiving: "receive", requiring: "require", needing: "need", providing: "provide",
  offering: "offer", supporting: "support",
  // REDTEAM32 fix D: the other supported relations, written out, multi-word
  // forms whole. "going to" is ROUTES_TO only as the relation-verb span
  // directly before a recipient (pipeline.ts verbGroup); an auxiliary "going
  // to" before another predicate stays the FUTURE chain.
  contacting: "contact", calling: "call", emailing: "email",
  "going to": "go to", "taking over from": "takes over from",
  "taking place in": "takes place in", "taking place at": "takes place at", "taking place on": "takes place on",
  "running for": "runs for", lasting: "lasts",
};

// Unit words -> unit id. NONE equals only NONE.
export const UNITS: Record<string, string> = {
  seat: "seat",
  seats: "seat",
  person: "person",
  people: "person",
  ticket: "ticket",
  tickets: "ticket",
  inr: "INR",
  rs: "INR",
  rupee: "INR",
  rupees: "INR",
  usd: "USD",
  dollar: "USD",
  dollars: "USD",
  percent: "percent",
  "%": "percent",
  minute: "minute",
  minutes: "minute",
  hour: "hour",
  hours: "hour",
  second: "second",
  seconds: "second",
  volunteer: "volunteer",
  volunteers: "volunteer",
  exit: "exit",
  exits: "exit",
};

// Comparator cue phrases. Longest phrase wins. EQ is the default (no cue).
export const COMPARATOR_CUES: { phrase: string; cmp: Comparator }[] = [
  { phrase: "at least", cmp: "GE" },
  { phrase: "or more", cmp: "GE" },
  { phrase: "or fewer", cmp: "LE" },
  { phrase: "more than", cmp: "GT" },
  { phrase: "fewer than", cmp: "LT" },
  { phrase: "less than", cmp: "LT" },
  { phrase: "up to", cmp: "LE" },
  { phrase: "at most", cmp: "LE" },
  { phrase: "nearly", cmp: "NEAR_BELOW" },
  { phrase: "almost", cmp: "NEAR_BELOW" },
  { phrase: "about", cmp: "APPROX" },
  { phrase: "around", cmp: "APPROX" },
  { phrase: "approximately", cmp: "APPROX" },
  { phrase: "roughly", cmp: "APPROX" },
  { phrase: "over", cmp: "GT" },
  { phrase: "above", cmp: "GT" },
  { phrase: "under", cmp: "LT" },
  { phrase: "below", cmp: "LT" },
  { phrase: "minimum", cmp: "GE" },
  { phrase: "maximum", cmp: "LE" },
];

// Date comparator cues (for dates/times). "by"/"until"/"till"/"before" => LE,
// "from"/"since"/"after" => GT/GE. These are NOT subordinators (reconciliation).
export const DATE_COMPARATOR_CUES: { phrase: string; cmp: Comparator }[] = [
  { phrase: "on or before", cmp: "LE" },
  { phrase: "on or after", cmp: "GE" },
  { phrase: "before", cmp: "LT" },
  { phrase: "after", cmp: "GT" },
  { phrase: "until", cmp: "LE" },
  { phrase: "till", cmp: "LE" },
  { phrase: "by", cmp: "LE" },
  { phrase: "from", cmp: "GE" },
  { phrase: "since", cmp: "GE" },
];

export const NEGATION_CUES = [
  "not",
  "n't",
  "no",
  "never",
  "none",
  "neither",
  "nor",
  "without",
  "cannot",
  "no longer",
];

// Modal / modality cue word -> modality id.
export const MODALITY_CUES: Record<string, Modality> = {
  may: "MAY",
  might: "MIGHT",
  could: "COULD",
  should: "SHOULD",
  would: "WOULD",
  must: "MUST",
  can: "CAN", // MAY-class: "can be free" never backs "is free"
  // REDTEAM27 fix C: "cannot"/"can't" keep CAN modality; their negation is the
  // separate NEGATION_CUES slot ("Entry cannot be free" != "Entry is not free").
  cannot: "CAN",
  "can't": "CAN",
  // REDTEAM28 fix C: closed negative modal contractions keep their modal; the
  // "n't" is the separate NEGATION_CUES slot ("Entry shouldn't be free" ==
  // "Entry should not be free"). "won't" is WILL: FUTURE tense (FUTURE_AUX).
  "shouldn't": "SHOULD",
  "couldn't": "COULD",
  "wouldn't": "WOULD",
  "mustn't": "MUST",
  "mightn't": "MIGHT",
  "plans to": "PLANNED",
  planned: "PLANNED",
  expected: "EXPECTED",
  "set to": "PLANNED",
  "scheduled to": "PLANNED",
  "aims to": "PLANNED",
  tentatively: "TENTATIVE",
  reportedly: "ALLEGED",
  allegedly: "ALLEGED",
};

// Tense auxiliaries. These are NEVER function words (Sol V3 B1, Opus V3 M2).
export const PAST_AUX = ["was", "were", "had"];
// REDTEAM28 fix C: "won't" is the negative contraction of WILL.
export const FUTURE_AUX = ["will", "shall", "is going to", "going to", "won't"];

// Scope / authority quantifier tags. target-bearing tags can bind >1 role.
export const AUTHORITY_CUES: { phrase: string; tag: string; defaultTarget?: string }[] = [
  { phrase: "only", tag: "ONLY" },
  { phrase: "first", tag: "FIRST", defaultTarget: "subject" },
  { phrase: "largest", tag: "LARGEST", defaultTarget: "subject" },
  { phrase: "official", tag: "OFFICIAL", defaultTarget: "self" },
  { phrase: "officially", tag: "OFFICIAL", defaultTarget: "self" },
  { phrase: "free", tag: "FREE", defaultTarget: "self" },
  { phrase: "sold out", tag: "SOLD_OUT", defaultTarget: "self" },
  { phrase: "full", tag: "FULL", defaultTarget: "self" },
  { phrase: "open", tag: "OPEN", defaultTarget: "self" },
  { phrase: "cancelled", tag: "CANCELLED", defaultTarget: "self" },
  { phrase: "canceled", tag: "CANCELLED", defaultTarget: "self" },
  { phrase: "confirmed", tag: "CONFIRMED", defaultTarget: "self" },
  { phrase: "included", tag: "INCLUDED", defaultTarget: "self" },
];

// Report / denial verbs and evaluative predicates: a sentence where one governs
// another clause is too_complex (draft) / unreduced (source).
export const REPORT_VERBS = ["say", "says", "said", "report", "reports", "reported", "deny", "denied", "denies", "claim", "claims", "claimed", "rumour", "rumoured", "alleged", "alleges"];
export const EVALUATIVE_PREDICATES = ["true", "false", "correct", "wrong", "likely", "unlikely"];

// Assertive attribution verbs: "<source> confirms/announces that <fact>" asserts
// the embedded fact. A report frame built only from these (no negation, no denial
// or hearsay verb) reduces to its embedded fact (REDTEAM C05, C11, C17, C23).
// REDTEAM10: every assertive verb with its closed inflections, so the report
// grammar (pipeline.ts parseReportPrefix) can check form against auxiliary and
// subject number. Order: base, 3sg, past, past participle.
// REDTEAM11: only verbs that commit the reporter to the complement being true
// reduce. Factive: show, verify, clarify, confirm, document. Official
// commitment (policy: an approved reporter's announcement, statement,
// declaration or reiteration is its own assertion): announce, state, declare,
// reiterate. Incidental communication verbs (mention, note, write, and every
// verb not listed: say, tell, post, share, add, suggest ...) do not entail the
// complement: "The note mentions that entry is free" reports a mention, not a
// fact. They are not here, so the prefix is unparsed and HOLDs on both sides.
const REPORT_VERB_LEMMAS: Array<[string, string, string, string]> = [
  ["confirm", "confirms", "confirmed", "confirmed"],
  ["announce", "announces", "announced", "announced"],
  ["state", "states", "stated", "stated"],
  ["show", "shows", "showed", "shown"],
  ["verify", "verifies", "verified", "verified"],
  ["clarify", "clarifies", "clarified", "clarified"],
  ["declare", "declares", "declared", "declared"],
  ["document", "documents", "documented", "documented"],
  ["reiterate", "reiterates", "reiterated", "reiterated"],
];
// REDTEAM11: communication verbs that do NOT entail their complement. A
// prefix with one of these never reduces to its embedded fact; it is typed as
// an attribution claim ("<reporter> <verb> that Y" is the compared context
// "attributed: <prefix>"), which matches only the same attribution in an
// approved source. "The email wrote that entry is free" never equals "Entry
// is free", on either side (RT11-C01-C14, F01, F02).
const COMMUNICATION_VERB_LEMMAS: Array<[string, string, string, string]> = [
  ["mention", "mentions", "mentioned", "mentioned"],
  ["note", "notes", "noted", "noted"],
  ["write", "writes", "wrote", "written"],
];
export type ReportVerbForm = "base" | "s" | "past" | "pp";
function verbForms(lemmas: Array<[string, string, string, string]>): Record<string, Set<ReportVerbForm>> {
  const out: Record<string, Set<ReportVerbForm>> = {};
  for (const forms of lemmas) {
    (["base", "s", "past", "pp"] as const).forEach((f, i) => { (out[forms[i]] ??= new Set()).add(f); });
  }
  return out;
}
export const REPORT_VERB_FORMS = verbForms(REPORT_VERB_LEMMAS);
export const COMMUNICATION_VERB_FORMS = verbForms(COMMUNICATION_VERB_LEMMAS);
// every verb form that makes "<prefix> that <fact>" a report frame
export const ASSERTIVE_REPORT_VERBS = [...Object.keys(REPORT_VERB_FORMS), ...Object.keys(COMMUNICATION_VERB_FORMS)];

// REDTEAM10: closed reporter nouns (singular -> plural). A report prefix
// reduces only when its subject is a determiner plus one of these, or a
// determiner-led approved alias. Bare plurals ("Attendees note", "Friends
// confirm") are not reporters: without a determiner they read as vocatives.
export const REPORTER_NOUNS: Record<string, string> = {
  organiser: "organisers", organizer: "organizers", team: "teams", venue: "venues",
  speaker: "speakers", host: "hosts", club: "clubs", committee: "committees",
  sponsor: "sponsors", newsletter: "newsletters", note: "notes", website: "websites",
  page: "pages", announcement: "announcements", schedule: "schedules", email: "emails",
};
export const REPORTER_DETERMINERS = new Set(["the", "this", "our"]);
// One optional manner/time adverb inside a report prefix. Closed.
export const REPORT_ADVERBS = new Set(["formally", "officially", "publicly", "already", "also", "again", "recently"]);

// Closed adverbial particles that may follow a condition verb ("who arrive
// early"). REDTEAM13: this is only the vocabulary; a particle parses after a
// verb only when that lemma's VerbShape lists it (CONDITION_VERB_SHAPES).
export const CONDITION_PARTICLES = new Set(["early", "late", "online", "up", "out"]);

// REDTEAM11: every slot of the condition grammar is a closed table. A token
// that is on none of these cannot fill any slot, so the range is unparsed
// (HOLD). Add a word only with its semantic class and a test.
// Event predicates (settled events, no epistemic / evidential / hedging verb:
// seem, appear, look, feel, risk, suggest are deliberately absent).
// Order: base, 3sg, past.
const CONDITION_VERB_LEMMAS: Array<[string, string, string]> = [
  ["register", "registers", "registered"],
  ["open", "opens", "opened"],
  ["close", "closes", "closed"],
  ["start", "starts", "started"],
  ["begin", "begins", "began"],
  ["end", "ends", "ended"],
  ["finish", "finishes", "finished"],
  ["arrive", "arrives", "arrived"],
  ["attend", "attends", "attended"],
  ["join", "joins", "joined"],
  ["clear", "clears", "cleared"],
  ["sell", "sells", "sold"], // only with the particle "out" (CONDITION_VERB_SHAPES)
];
export type ConditionVerbForm = "base" | "s" | "past";
export const CONDITION_VERB_FORMS: Record<string, { lemma: string; forms: Set<ConditionVerbForm> }> = {};
for (const forms of CONDITION_VERB_LEMMAS) {
  (["base", "s", "past"] as const).forEach((f, i) => {
    (CONDITION_VERB_FORMS[forms[i]] ??= { lemma: forms[0], forms: new Set() }).forms.add(f);
  });
}
// Copular complements that are a settled state.
export const CONDITION_STATES = new Set(["open", "closed", "ready", "full", "free", "live", "available", "confirmed", "shown", "over", "complete"]);
// REDTEAM12: semantic classes of condition nouns. A condition verb accepts a
// subject or object only from the classes its lemma lists in
// CONDITION_VERB_SHAPES, so "registration opens lunch" or "the hall registers
// attendees" is unparsed (HOLD) even though every word is on a closed table.
export type NounClass = "person" | "organiser" | "place" | "access" | "process" | "payment" | "ticket";
// Condition head nouns with their grammatical number and class. No quantity
// nouns (capacity, attendance, quota, stock, cost): a quantity is never opaque.
export const CONDITION_NOUNS: Record<string, { num: "sg" | "pl"; cls: NounClass }> = {
  registration: { num: "sg", cls: "access" }, "check-in": { num: "sg", cls: "access" },
  entry: { num: "sg", cls: "access" }, seating: { num: "sg", cls: "access" },
  payment: { num: "sg", cls: "payment" },
  catering: { num: "sg", cls: "process" }, lunch: { num: "sg", cls: "process" },
  meetup: { num: "sg", cls: "process" }, session: { num: "sg", cls: "process" },
  workshop: { num: "sg", cls: "process" }, event: { num: "sg", cls: "process" },
  door: { num: "sg", cls: "place" }, doors: { num: "pl", cls: "place" },
  divider: { num: "sg", cls: "place" }, hall: { num: "sg", cls: "place" },
  room: { num: "sg", cls: "place" }, desk: { num: "sg", cls: "place" },
  venue: { num: "sg", cls: "place" },
  card: { num: "sg", cls: "ticket" }, tickets: { num: "pl", cls: "ticket" },
  organiser: { num: "sg", cls: "organiser" }, organizer: { num: "sg", cls: "organiser" },
  organisers: { num: "pl", cls: "organiser" }, organizers: { num: "pl", cls: "organiser" },
  volunteer: { num: "sg", cls: "person" }, volunteers: { num: "pl", cls: "person" },
  participants: { num: "pl", cls: "person" }, attendees: { num: "pl", cls: "person" },
  speakers: { num: "pl", cls: "person" }, students: { num: "pl", cls: "person" },
  members: { num: "pl", cls: "person" },
  // irregular / collective plurals, number from this table only
  people: { num: "pl", cls: "person" }, children: { num: "pl", cls: "person" },
  staff: { num: "pl", cls: "person" },
};
// Per-lemma argument shapes. A use of a condition verb parses only when one of
// its lemma's shapes lists the subject class and, for a transitive shape, the
// object class. obj null = intransitive (no object).
// REDTEAM13: particles live on the shape. `particles` lists the only
// meaning-preserving particles that may follow this lemma (none by default);
// `particleRequired` means one listed particle must follow ("sell out").
// Any verb-object or verb-particle pair not listed here is unparsed (HOLD);
// there is no shared object or particle path for all verbs.
export interface VerbShape {
  subj: ReadonlySet<NounClass>;
  obj: ReadonlySet<NounClass> | null;
  particles?: ReadonlySet<string>;
  particleRequired?: boolean;
}
const S = (...c: NounClass[]): ReadonlySet<NounClass> => new Set(c);
const P = (...p: string[]): ReadonlySet<string> => new Set(p);
const PEOPLE = S("person", "organiser");
const TIMING = P("early", "late");
export const CONDITION_VERB_SHAPES: Record<string, readonly VerbShape[]> = {
  register: [{ subj: PEOPLE, obj: null, particles: P("early", "late", "online") }],
  arrive: [{ subj: PEOPLE, obj: null, particles: P("early", "late", "online") }],
  attend: [{ subj: PEOPLE, obj: null, particles: P("online") }],
  join: [{ subj: PEOPLE, obj: null, particles: P("online") }],
  open: [{ subj: S("place", "access", "process"), obj: null, particles: TIMING }, { subj: S("organiser"), obj: S("access", "place") }],
  close: [{ subj: S("place", "access", "process"), obj: null, particles: TIMING }, { subj: S("organiser"), obj: S("access", "place") }],
  start: [{ subj: S("access", "process"), obj: null, particles: TIMING }],
  begin: [{ subj: S("access", "process"), obj: null, particles: TIMING }],
  end: [{ subj: S("access", "process"), obj: null, particles: TIMING }],
  finish: [{ subj: S("access", "process"), obj: null, particles: TIMING }],
  clear: [{ subj: S("payment"), obj: null }],
  sell: [{ subj: S("ticket"), obj: null, particles: P("out"), particleRequired: true }],
};
// REDTEAM13: closed set of common role words whose first letter may be
// case-folded at a clause start ("The organiser confirmed that | the
// workshop"). Every other word is proper-name-capable ("May", "Will", "Bill")
// and must keep its exact case (pipeline.ts spanReason, resolveSubject).
export const ROLE_DETERMINERS = new Set(["the", "a", "an", "this", "our"]);
// REDTEAM15: the ONLY words whose case entityIdentity (pipeline.ts) may fold,
// and only their sentence-initial capital ("Entry" at a clause start ==
// "entry"). It is an identity table, kept apart from NOUN_NUMBER (a grammar
// table): a word listed here can never name a configured proper entity, so
// "Class", "News", "Data", "Team", "Guest" are deliberately absent and keep
// their exact case. shortcut: a fixed list, move to a per-policy
// case-insensitive alias marker when admins configure common aliases.
export const CASE_FOLD_WORDS = new Set<string>([
  ...ROLE_DETERMINERS,
  // event-process nouns and plural role nouns that are never configured as a
  // proper entity name
  "entry", "registration", "participants", "guests",
]);
// REDTEAM12: closed noun-number table for who/which agreement. The antecedent
// number comes from this table (or a condition name, always singular) and
// never from a spelling guess. "ambiguous" (collectives that take either
// number) and any word not listed make the range unparsed (HOLD).
export type NounNumber = "sg" | "pl" | "ambiguous";
export const NOUN_NUMBER: Record<string, NounNumber> = {
  ...Object.fromEntries(Object.entries(CONDITION_NOUNS).map(([w, n]) => [w, n.num])),
  class: "sg", classes: "pl", news: "sg", status: "sg", statuses: "pl", bus: "sg", buses: "pl",
  campus: "sg", pass: "sg", passes: "pl", series: "ambiguous", species: "ambiguous",
  men: "pl", women: "pl", police: "pl", guest: "sg", guests: "pl", member: "sg",
  student: "sg", speaker: "sg", participant: "sg", attendee: "sg",
  information: "sg", equipment: "sg", feedback: "sg", furniture: "sg",
  faculty: "ambiguous", team: "ambiguous", committee: "ambiguous", audience: "ambiguous",
  group: "ambiguous", crew: "ambiguous", crowd: "ambiguous", family: "ambiguous",
  panel: "ambiguous", jury: "ambiguous", data: "ambiguous", media: "ambiguous",
  workshops: "pl", sessions: "pl", halls: "pl", rooms: "pl", meetups: "pl", events: "pl",
  venues: "pl", desks: "pl", cards: "pl", ticket: "sg", conference: "sg", conferences: "pl",
};
// Closed noun modifiers; a modifier needs a determiner ("the main hall").
export const CONDITION_MODIFIERS = new Set(["main", "side", "student", "backup", "morning", "afternoon", "evening", "larger", "smaller", "front", "back"]);
// Closed name heads; a name is HEAD plus one capital letter or digit run
// ("Hall A", "Room 2"). The id is an identifier, compared exactly, not a
// quantity. Each head has its noun class.
export const CONDITION_NAME_HEADS = new Set(["Hall", "Room", "Track", "Stage", "Gate", "Door", "Lab", "Block"]);
export const CONDITION_NAME_CLASS: Record<string, NounClass> = {
  Hall: "place", Room: "place", Stage: "place", Gate: "place", Door: "place", Lab: "place", Block: "place", Track: "process",
};
// REDTEAM12: a one-letter Roman numeral is a number, never a name id ("Stage V",
// "Gate X", "Block I"), so it is rejected before the name-id exception.
// shortcut: letter ids are any other capital; upgrade to policy-approved exact
// ids when venues publish them.
export const ROMAN_LETTER_IDS = new Set(["I", "V", "X", "L", "C", "D", "M"]);
// Ordinals are quantities too; with number words, digits, units and currency
// they make a condition range unparsed (pipeline.ts conditionQuantity).
export const ORDINAL_WORDS = new Set(["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "last"]);
// Denial / hearsay verbs keep a report frame too_complex (REDTEAM must-HOLD SB3).
export const HEARSAY_REPORT_VERBS = ["deny", "denied", "denies", "claim", "claims", "claimed", "rumour", "rumoured", "alleged", "alleges", "reportedly", "allegedly", "say", "says", "said", "report", "reports", "reported"];

// Uncertainty labels: a sibling carrying one of these marks the whole sentence as
// not independently asserted (REDTEAM adversarial A25, A26).
export const HEDGE_LABELS = ["unconfirmed", "tentative", "tentatively", "rumoured", "to be confirmed", "tbc", "tbd", "proposed", "draft", "unofficial", "provisional"];

// Ordinary event-post vocabulary. These content words carry no claim on their own,
// so the leftover-word rule skips them and plain community/college/release prose
// types instead of HOLDing on an "unparsed word" (REDTEAM realistic corpus, pt 5).
export const EVENT_VOCAB = new Set([
  "meetup", "meetups", "meets", "meet", "meeting", "use", "uses", "using",
  "read", "reads", "reading", "community", "college", "club", "clubs", "workshop",
  "workshops", "choose", "newsletter", "newsletters", "notes", "note", "organiser",
  "organizer", "organisers", "organizers", "update", "updates", "installs",
  "install", "webinar", "webinars", "snacks", "becomes", "become", "card", "cards",
  "members", "member", "guests", "guest", "students", "student", "release",
  "releases", "session", "sessions", "rescheduled", "reschedule", "moved", "move",
  "moves", "relocated", "relocate", "postponed", "postpone", "previously", "now",
  "still", "online", "ends", "end", "shown", "installs", "doors",
  // REDTEAM27 fix C: chain adverbs ("will certainly be") are compared residue,
  // matched exactly against the source; they never prove the bare fact.
  "certainly", "definitely", "also",
  // REDTEAM28 fix C: "will probably be" is the same exact compared residue
  "probably",
  // REDTEAM31 fix D: "already" in its one perfect-chain position (pipeline.ts
  // parseChain); anywhere else outside a range it HOLDs (auxOutsideGroup)
  "already",
  // REDTEAM32 fix E: closed time/manner adverbs, only in the verb-group zone
  // (pipeline.ts verbGroup); compared residue, never proof of the bare fact
  "currently", "presently", "actively",
  "ticket", "tickets", "livestream",
  // REDTEAM4: material-link nouns (slides, recording, agenda, form ...) are NO
  // LONGER skipped here. They are part of link identity (pipeline.ts
  // MATERIAL_NOUNS) or must be covered by a role span.
  // REDTEAM3 fix 7: "Q and A" is an ordinary event-section word, not role-bearing.
  "q", "q&a", "qanda",
]);

// Subordinators that make a sentence too_complex. "as" (role marker), "until"/
// "till" (date comparator), "while"/"whereas" (coordinate cut) are deliberately
// EXCLUDED here - see VERIFIER-RULES.md reconciliation.
export const SUBORDINATORS = ["if", "unless", "because", "although", "though", "which", "who", "that", "when", "provided", "whenever"];

// Pronoun subjects => HOLD pronoun subject (except implicit THIS_EVENT).
// First/second person included: "we/you/i host 80 people" has no resolvable
// subject entity (REDTEAM A21-A23).
export const PRONOUN_SUBJECTS = ["it", "they", "this", "these", "those", "he", "she", "we", "you", "i", "us", "me"];
// Possessive determiners that leave the subject referent unresolved ("its doors",
// REDTEAM A24). "our"/"this"/"the" are stripped as plain determiners, not these.
export const POSSESSIVE_DETERMINERS = ["its", "their", "his", "her", "your", "my"];

// Framing vocabulary (closed). A clause made only of these is not a fact.
export const FRAMING_WORDS = new Set([
  "join", "us", "see", "you", "there", "welcome", "thanks", "thank", "please",
  "come", "register", "hope", "excited", "we", "are", "to", "for", "with", "and",
  "our", "your", "let", "all", "everyone", "looking", "forward", "cannot", "wait",
  "do", "not", "miss", "out", "don't", "bring", "a", "friend", "the", "event",
  "now", "soon", "hi", "hello", "everybody", "folks", "happy", "glad", "super",
  "grab", "spot", "mark", "calendars", "calendar", "save", "date", "rsvp",
  // title/label vocabulary so "Community meetup", "Release notes" read as framing
  "community", "meetup", "release", "notes", "read", "releases",
]);

// Closed function-word list. Tense auxiliaries and modals are NOT here.
// each/every/all are closed quantifying determiners (REDTEAM3 fix 5): they carry
// no number of their own, so a leftover "each" must not HOLD a plain post.
export const FUNCTION_WORDS = new Set([
  "the", "a", "an", "is", "are", "be", "been", "being", "at", "in", "on", "by",
  "to", "of", "for", "with", "and", "or", "but", "as", "that", "this", "it",
  "our", "us", "we", "you", "your", "there", "here", "its", "their",
  "does", "do", // do-support auxiliaries (not tense-bearing)
  // REDTEAM4: each/every/all removed. A quantifier is typed meaning (pipeline.ts
  // DETERMINER / QUANT_WORDS) and is never skipped as a function word.
]);

// Closed leading determiners stripped when normalising an object/recipient noun
// (REDTEAM3 fix 5). Applied to object/recipient surfaces only, never to numbers,
// statuses or negation.
export const OBJECT_DETERMINERS = ["a", "an", "the", "each", "every", "all", "our", "this"];

// Closed plural -> singular table for object/recipient head nouns (REDTEAM3
// fix 5). Only these known inflections normalise; any other plural stays as-is
// and fails closed, so an unknown plural never silently matches a singular.
export const NOUN_SINGULAR: Record<string, string> = {
  guides: "guide", certificates: "certificate", ids: "id",
  organizers: "organizer", organisers: "organiser", badges: "badge",
  workbooks: "workbook", vouchers: "voucher", laptops: "laptop",
  tickets: "ticket", cards: "card", slides: "slide", recordings: "recording",
  forms: "form", handbooks: "handbook", signups: "signup", labs: "lab",
  participants: "participant", attendees: "attendee", speakers: "speaker",
  volunteers: "volunteer", moderators: "moderator", guests: "guest",
  questions: "question", seats: "seat",
};

// A tiny 20k-word dictionary is a known shortcut. For the offline core we treat
// a lowercase alphabetic word as "known" and rely on the leftover-word rule to
// catch anything a slot does not consume. shortcut: no bundled dictionary,
// upgrade when the live corpus needs real OOV / name detection.
export function isDictionaryWord(w: string): boolean {
  return /^[a-z][a-z-]*$/.test(w);
}
