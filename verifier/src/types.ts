// ClearToSay verifier core - typed fact model and public result types.
// Deterministic CLEAR/HOLD core. No AWS, no network. See VERIFIER-RULES.md.

export type Frame =
  | "F1" // SUBJ verb VALUE [UNIT]
  | "F2" // SUBJ , VALUE UNIT
  | "F3" // SUBJ ( VALUE UNIT )
  | "F4" // SUBJ verb DATE/TIME
  | "F5" // SUBJ at/in PLACE
  | "F6" // SUBJ verb OBJ [as ROLE]
  | "F7" // OBJ is/was PARTICIPLE by SUBJ (agent passive)
  | "F8" // SUBJ verb RECIPIENT THEME
  | "F9" // SUBJ is STATUS / STATUS SUBJ
  | "F10" // enumeration
  | "F11" // link / contact
  | "F12"; // fragment, implied THIS_EVENT subject

export type Comparator =
  | "EQ"
  | "GT"
  | "GE"
  | "LT"
  | "LE"
  | "APPROX"
  | "NEAR_BELOW"
  | "RANGE";

// REDTEAM28 fix A: PAST_FUTURE is "was/were going to" (future seen from the
// past). It is its own compared value: never FUTURE, never plain PAST.
export type Tense = "PAST" | "PRESENT" | "FUTURE" | "PAST_FUTURE";

export type Modality =
  | "REALIS"
  | "MAY"
  | "MIGHT"
  | "COULD"
  | "SHOULD"
  | "WOULD"
  | "MUST"
  | "CAN"
  | "PLANNED"
  | "EXPECTED"
  | "TENTATIVE"
  | "ALLEGED";

export interface DatePart {
  year?: number;
  month?: number; // 1-12
  day?: number;
  dayHigh?: number; // end day of a date range ("13-14 March")
  hour?: number; // 0-23
  minute?: number;
  second?: number; // 0-59
  weekday?: number; // 0=Sun .. 6=Sat, a stated weekday
  tz?: string; // stated time-zone label (IST, UTC, BST ...), upper-cased
}

export interface AuthorityTag {
  tag: string; // ONLY, FREE, OFFICIAL, SOLD_OUT, OPEN, FULL, CANCELLED, CONFIRMED ...
  target: string; // subject | number | object | recipient | context | self
}

// One canonical versioned slot schema, shared by draft claims, source facts,
// receipts and verify-receipt (spec section 9, Sol V4 M8).
export interface Slots {
  subject: string; // normalized, event-scoped key
  relation: string; // relation id
  object?: string | null;
  recipient?: string | null;
  number?: string | null; // exact reduced rational "n/d" (BigInt), never a JS Number
  numberHigh?: string | null; // RANGE high end, same encoding
  // Typed quantifier/determiner per noun role ("subject:ALL", "object:INDEF",
  // "recipient:NONE"). Compared exactly; never dropped (REDTEAM4 A19-A35).
  quant?: string[];
  unit?: string | null; // unit id, or "NONE"
  comparator?: Comparator;
  negation?: boolean;
  date?: DatePart | null;
  authority?: AuthorityTag[]; // a set
  context?: string[]; // a set of normalized place/condition phrases
  tense?: Tense;
  modality?: Modality;
  // Uncovered event-vocabulary runs, position-anchored ("3:for guests").
  // Compared exactly; only ever narrows a match (REDTEAM6 invariant 3).
  residue?: string[];
  eventId?: string; // event scope, or ORG_WIDE
  // REDTEAM29: subject-verb agreement of the finite verb ("=sg", "?pl",
  // "!is"; pipeline.ts finiteAgreement). Only ever narrows a match.
  finite?: string;
  // REDTEAM30: the typed verb group (pipeline.ts verbGroup): perfect,
  // progressive, arrangement (BE_TO, HAVE_TO) and, for an unknown-number
  // subject, the exact written finite form. Absent = simple. Compared exactly.
  verbGroup?: string;
  // REDTEAM33 fix B: the frame connectors the clause carries, "role:word"
  // sorted (pipeline.ts connectorContract). Absent = none. Compared exactly.
  connectors?: string[];
}

export interface SourceFact {
  sourceId: string;
  sentenceId: string;
  clauseSpan: string;
  eventId: string; // event scope or ORG_WIDE
  approvedAt: string; // ISO date; newer wins
  badTimestamp?: boolean; // approvedAt did not parse: a source error, backs nothing cleanly
  retired?: boolean;
  unreduced?: boolean; // supports nothing (too_complex / tainted / ambiguous)
  dependent?: boolean; // part of a coordinate structure: backs only a dependent claim
  disjunct?: boolean; // an alternative in an "or" sentence: backs only a disjunct claim
  marked?: boolean; // the source statement carries a correction marker
  slots: Slots;
}

export type Verdict = "CLEAR" | "HOLD";

export interface ClaimResult {
  clauseId: string;
  text: string;
  kind: "framing" | "fact";
  ok: boolean;
  frame?: Frame;
  slots?: Slots;
  verdict: Verdict;
  reason?: string; // HOLD reason code
  differingSlots?: string[];
  nearestFactId?: string;
  // The source id of the fact a CLEAR fact-clause matched exactly. Additive and
  // display-only: set only on a CLEAR match, never read by matching/conflict/
  // supersession, and absent on HOLD. Lets the CLEAR screen pair each fact with
  // the exact approved source line (HOLD already has nearestFactId).
  matchedFactId?: string;
}

export interface VerifyResult {
  verdict: Verdict;
  reason?: string; // first blocking reason (the card headline)
  differingSlots?: string[];
  nearestFactId?: string;
  claims: ClaimResult[];
  versionId: string; // 64-hex random per decision (section 5.7)
  draftHash: string; // SHA-256 of the draft text, a non-key field
}
