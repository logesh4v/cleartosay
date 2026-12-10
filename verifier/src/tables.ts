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
  { id: "STATUS", synonyms: ["is", "are", "be"] },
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
export const FUTURE_AUX = ["will", "shall", "is going to", "going to"];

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
const REPORT_VERB_LEMMAS: Array<[string, string, string, string]> = [
  ["confirm", "confirms", "confirmed", "confirmed"],
  ["announce", "announces", "announced", "announced"],
  ["state", "states", "stated", "stated"],
  ["note", "notes", "noted", "noted"],
  ["mention", "mentions", "mentioned", "mentioned"],
  ["show", "shows", "showed", "shown"],
  ["write", "writes", "wrote", "written"],
  ["verify", "verifies", "verified", "verified"],
  ["clarify", "clarifies", "clarified", "clarified"],
  ["declare", "declares", "declared", "declared"],
  ["document", "documents", "documented", "documented"],
  ["reiterate", "reiterates", "reiterated", "reiterated"],
];
export type ReportVerbForm = "base" | "s" | "past" | "pp";
export const REPORT_VERB_FORMS: Record<string, Set<ReportVerbForm>> = {};
for (const forms of REPORT_VERB_LEMMAS) {
  (["base", "s", "past", "pp"] as const).forEach((f, i) => {
    (REPORT_VERB_FORMS[forms[i]] ??= new Set()).add(f);
  });
}
export const ASSERTIVE_REPORT_VERBS = Object.keys(REPORT_VERB_FORMS);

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

// REDTEAM10: closed-class words that may never fill an OPEN slot (noun, verb,
// adjective) of the condition grammar. An open slot also rejects any -ly word
// (adverbs: "supposedly", "ostensibly"). This list only narrows what the
// grammar accepts; the grammar itself is the allowlist.
export const CLOSED_CLASS = new Set([
  // wh-words and subordinators
  "who", "whom", "whose", "which", "what", "when", "where", "why", "how", "whether", "if",
  "unless", "provided", "providing", "given", "assuming", "supposing", "once", "until", "till",
  "while", "whereas", "because", "although", "though", "lest", "whenever", "wherever", "whoever",
  "whatever", "whichever", "as", "case", "so", "than", "that", "since", "after", "before", "even",
  // prepositions
  "of", "among", "amongst", "amid", "in", "on", "at", "by", "for", "with", "without", "from", "to",
  "into", "onto", "about", "between", "per", "via", "over", "under", "during", "within", "across",
  "through", "against", "like", "except", "besides", "beyond", "despite", "toward", "towards",
  // determiners, quantifiers, pronouns
  "the", "a", "an", "this", "that", "these", "those", "our", "your", "their", "its", "my", "his", "her",
  "each", "every", "all", "some", "most", "no", "any", "both", "either", "neither", "none", "only",
  "it", "they", "he", "she", "we", "you", "i", "us", "me", "them", "him",
  "someone", "anyone", "everyone", "nobody", "everybody", "somebody", "anybody", "something",
  "anything", "nothing", "everything",
  // auxiliaries, modals, negation
  "do", "does", "did", "is", "are", "am", "was", "were", "be", "been", "being", "has", "have", "had",
  "can", "could", "will", "would", "shall", "should", "may", "might", "must", "ought", "not", "never",
  // uncertainty and focus words without -ly
  "perhaps", "maybe", "perchance", "mayhaps", "allegedly", "reportedly", "just", "exactly", "even",
  // hypothetical / attitude verbs: never an open slot inside a condition
  "suppose", "imagine", "assume", "pretend", "presume", "guess", "wonder", "hope", "hopes",
  "think", "believe", "expect", "doubt", "ask", "asks", "check", "consider", "say", "says", "said",
  "and", "or", "but", "nor", "yet", "then", "too", "also", "still", "already", "again",
]);
// Closed adverbial particles allowed after a condition verb ("who arrive early").
export const CONDITION_PARTICLES = new Set(["early", "late", "online", "up", "out"]);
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
