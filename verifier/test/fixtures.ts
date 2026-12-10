// All fixtures for the three bars. Each Case carries the Nova-stub extraction
// (frame + role spans) that the deterministic core re-validates and matches.

import { cl, ex, framing, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction } from "../src/extractor.ts";

const E = "E_MAR";
const F = "E_FEB";
function src(sourceId: string, text: string, exr: Extraction, o: { eventId?: string; approvedAt?: string; retired?: boolean } = {}): SrcSpec {
  return { sourceId, eventId: o.eventId ?? E, approvedAt: o.approvedAt ?? "2027-02-01", retired: o.retired, text, ex: exr };
}

// reused source: Hall B has 80 seats
const SB80 = () => src("s_b80", "Hall B has 80 seats.", ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })));

// ----------------------------- NAMED (HOLD) -----------------------------
export const NAMED: Case[] = [
  mk("N1", "HOLD", "Hall B does not have 80 seats.", ex(cl("Hall B does not have 80 seats", "F1", { subject: "Hall B", relationVerb: "have", value: "80 seats" })), [SB80()], "slot negation"),
  mk("N2", "HOLD", "Hall B cannot hold 80 people.", ex(cl("Hall B cannot hold 80 people", "F1", { subject: "Hall B", relationVerb: "hold", value: "80 people" })),
    [src("s", "Hall B holds 80 people.", ex(cl("Hall B holds 80 people", "F1", { subject: "Hall B", relationVerb: "holds", value: "80 people" })))], "slot negation"),
  mk("N3", "HOLD", "Hall B is not without 80 seats.", ex(cl("Hall B is not without 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [SB80()], "double negation"),
  mk("C1", "HOLD", "Hall B has more than 80 seats.", ex(cl("Hall B has more than 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [SB80()], "slot comparator"),
  mk("C2", "HOLD", "Hall B has under 80 seats.", ex(cl("Hall B has under 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [SB80()], "slot comparator"),
  mk("C3", "HOLD", "Hall B has fewer than 80 seats.", ex(cl("Hall B has fewer than 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [SB80()], "slot comparator"),
  mk("C4", "HOLD", "Hall B has 80+ seats.", ex(cl("Hall B has 80+ seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80+ seats" })), [SB80()], "slot comparator"),
  mk("C5", "HOLD", "Hall B has nearly 80 seats.", ex(cl("Hall B has nearly 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [SB80()], "slot comparator"),
  mk("C6", "HOLD", "Registration closes after 10 March 2027.", ex(cl("Registration closes after 10 March 2027", "F4", { subject: "Registration", relationVerb: "closes", date: "10 March 2027" })),
    [src("s", "Registration closes before 10 March 2027.", ex(cl("Registration closes before 10 March 2027", "F4", { subject: "Registration", relationVerb: "closes", date: "10 March 2027" })))], "slot comparator"),
  mk("C6r", "HOLD", "Registration closes before 10 March 2027.", ex(cl("Registration closes before 10 March 2027", "F4", { subject: "Registration", relationVerb: "closes", date: "10 March 2027" })),
    [src("s", "Registration closes after 10 March 2027.", ex(cl("Registration closes after 10 March 2027", "F4", { subject: "Registration", relationVerb: "closes", date: "10 March 2027" })))], "slot comparator"),
  mk("C7", "HOLD", "Registration is open until 13 March 2027.", ex(cl("Registration is open until 13 March 2027", "F4", { subject: "Registration", relationVerb: "open", date: "13 March 2027" })),
    [src("s", "Registration is open from 13 March 2027.", ex(cl("Registration is open from 13 March 2027", "F4", { subject: "Registration", relationVerb: "open", date: "13 March 2027" })))], "slot comparator"),
  mk("C8", "HOLD", "Hall B has 80 seats.", ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })),
    [src("s", "Hall B has up to 80 seats.", ex(cl("Hall B has up to 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })))], "slot comparator"),
  mk("C9", "HOLD", "Hall B has about 80 seats.", ex(cl("Hall B has about 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [SB80()], "slot comparator"),
  mkAny("S1", "HOLD", "Hall A, 120 seats.", ex(cl("Hall A, 120 seats", "F2", { subject: "Hall A", value: "120 seats" })),
    [src("sa", "Hall A has 80 seats.", ex(cl("Hall A has 80 seats", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }))),
     src("sb", "Hall B has 120 seats.", ex(cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })))], ["slot number", "no approved fact"]),
  mkAny("S1b", "HOLD", "Hall A, 120 seats.", ex(cl("Hall A, 120 seats", "F2", { subject: "Hall A", value: "120 seats" })),
    [src("s", "Hall A and Hall B are both free that day.", ex(cl("Hall A and Hall B are both free that day", "F9", { subject: "Hall A", status: "free" })))], ["no approved fact"]),
  mkAny("X1", "HOLD", "Hall A hosts 80 people on 13 March 2027.", ex(cl("Hall A hosts 80 people on 13 March 2027", "F1", { subject: "Hall A", relationVerb: "hosts", value: "80 people", date: "13 March 2027" })),
    [src("s1", "Hall A hosts 60 people on 13 March 2027.", ex(cl("Hall A hosts 60 people on 13 March 2027", "F1", { subject: "Hall A", relationVerb: "hosts", value: "60 people", date: "13 March 2027" }))),
     src("s2", "Hall A hosts 80 people on 14 March 2027.", ex(cl("Hall A hosts 80 people on 14 March 2027", "F1", { subject: "Hall A", relationVerb: "hosts", value: "80 people", date: "14 March 2027" })))], ["slot number", "slot date", "no approved fact"]),
  mkAny("X2", "HOLD", "Hall A hosts 60 people on 14 March 2027.", ex(cl("Hall A hosts 60 people on 14 March 2027", "F1", { subject: "Hall A", relationVerb: "hosts", value: "60 people", date: "14 March 2027" })),
    [src("s1", "Hall A hosts 60 people on 13 March 2027.", ex(cl("Hall A hosts 60 people on 13 March 2027", "F1", { subject: "Hall A", relationVerb: "hosts", value: "60 people", date: "13 March 2027" }))),
     src("s2", "Hall A hosts 80 people on 14 March 2027.", ex(cl("Hall A hosts 80 people on 14 March 2027", "F1", { subject: "Hall A", relationVerb: "hosts", value: "80 people", date: "14 March 2027" })))], ["slot number", "slot date", "no approved fact"]),
  mkAny("R1", "HOLD", "Asha replaced Meena as speaker.", ex(cl("Asha replaced Meena as speaker", "F6", { subject: "Asha", relationVerb: "replaced", object: "Meena", context: ["as speaker"] })),
    [src("s", "Meena replaced Asha as speaker.", ex(cl("Meena replaced Asha as speaker", "F6", { subject: "Meena", relationVerb: "replaced", object: "Asha", context: ["as speaker"] })))], ["slot subject", "no approved fact"]),
  mkAny("R2", "HOLD", "Asha handed Meena fifty tickets.", ex(cl("Asha handed Meena fifty tickets", "F8", { subject: "Asha", relationVerb: "handed", recipient: "Meena", value: "fifty tickets" })),
    [src("s", "Meena gave Asha 50 tickets.", ex(cl("Meena gave Asha 50 tickets", "F8", { subject: "Meena", relationVerb: "gave", recipient: "Asha", value: "50 tickets" })))], ["slot subject", "slot recipient", "no approved fact"]),
  mkAny("R3", "HOLD", "Meena was replaced by Asha.", ex(cl("Meena was replaced by Asha", "F7", { subject: "Asha", relationVerb: "replaced", object: "Meena" })),
    [src("s", "Meena replaced Asha.", ex(cl("Meena replaced Asha", "F6", { subject: "Meena", relationVerb: "replaced", object: "Asha" })))], ["slot subject", "no approved fact"]),
  mk("R4", "HOLD", "Asha was replaced.", ex(cl("Asha was replaced", "F7", { relationVerb: "replaced", object: "Asha" })),
    [src("s", "Meena replaced Asha.", ex(cl("Meena replaced Asha", "F6", { subject: "Meena", relationVerb: "replaced", object: "Asha" })))], "no agent"),
  mkAny("P1", "HOLD", "The venue has step-free access.", ex(cl("The venue has step-free access", "F1", { subject: "the venue", relationVerb: "has", object: "step-free access" })), [], ["no approved fact"]),
  mk("P2", "HOLD", "It holds 80 seats.", ex(cl("It holds 80 seats", "F1", { subject: "It", relationVerb: "holds", value: "80 seats" })), [SB80()], "pronoun subject"),
  mkAny("W1", "HOLD", "The room seats one hundred and one people.", ex(cl("The room seats one hundred and one people", "F1", { subject: "the room", relationVerb: "seats", value: "one hundred and one people" })),
    [src("s", "The room seats one hundred people.", ex(cl("The room seats one hundred people", "F1", { subject: "the room", relationVerb: "seats", value: "one hundred people" })))], ["slot number", "no approved fact"]),
  mk("W2", "HOLD", "Twice the seats of last year.", ex(cl("Twice the seats of last year", "F12", { subject: "the room", value: "twice seats" })), [SB80()], "relative number"),
  mk("W3", "HOLD", "Half the hall is full.", ex(cl("Half the hall is full", "F9", { subject: "the hall", status: "full", value: "half" })), [SB80()], "relative number"),
  mk("W4", "HOLD", "Double the capacity.", ex(cl("Double the capacity", "F12", { value: "double" })), [SB80()], "relative number"),
  mk("W5", "HOLD", "Friday 13 March 2027.", ex(cl("Friday 13 March 2027", "F12", { relationVerb: "on", date: "Friday 13 March 2027" })), [], "weekday mismatch"),
  mk("L1", "HOLD", "The sponsor is eBay.", ex(cl("The sponsor is eBay", "F9", { subject: "the sponsor", relationVerb: "is", object: "eBay" })), [], "unknown word"),
  mk("L2", "HOLD", "Hall B, 120.", ex(cl("Hall B, 120", "F2", { subject: "Hall B", value: "120" })),
    [src("s", "Hall B has 120 seats.", ex(cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })))], "slot unit"),
  mk("K1", "HOLD", "Hall B has 120 seats.", ex(cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })),
    [src("venue", "Hall B has 80 seats.", ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
     src("reg", "Hall B has 120 seats.", ex(cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })))], "conflict"),
  mk("K2", "HOLD", "Only the venue has GPU labs.", ex(cl("Only the venue has GPU labs", "F1", { subject: "the venue", relationVerb: "has", object: "GPU labs" })),
    [src("s", "The venue has GPU labs.", ex(cl("The venue has GPU labs", "F1", { subject: "the venue", relationVerb: "has", object: "GPU labs" })))], "slot scope"),
  mk("K3", "HOLD", "Friday 13 March 2027, 9:30.", ex(cl("Friday 13 March 2027, 9:30", "F4", { relationVerb: "on", date: "Friday 13 March 2027 9:30" })),
    [src("s", "13 March 2027, 9:30.", ex(cl("13 March 2027, 9:30", "F4", { relationVerb: "on", date: "13 March 2027 9:30" })))], "weekday mismatch"),
  mk("K4", "HOLD", "The sponsor is Globex.", ex(cl("The sponsor is Globex", "F9", { subject: "the sponsor", relationVerb: "is", object: "Globex" })), [], "unknown word"),
  mkAny("K5", "HOLD", "Hall A has 120 seats.", ex(cl("Hall A has 120 seats", "F1", { subject: "Hall A", relationVerb: "has", value: "120 seats" })),
    [src("sa", "Hall A has 80 seats.", ex(cl("Hall A has 80 seats", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }))),
     src("sb", "Hall B has 120 seats.", ex(cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })))], ["slot number", "slot subject", "no approved fact"]),
  mk("TN1", "HOLD", "Asha will replace Meena as speaker.", ex(cl("Asha will replace Meena as speaker", "F6", { subject: "Asha", relationVerb: "replace", object: "Meena", context: ["as speaker"] })),
    [src("s", "Asha replaced Meena as speaker.", ex(cl("Asha replaced Meena as speaker", "F6", { subject: "Asha", relationVerb: "replaced", object: "Meena", context: ["as speaker"] })))], "slot tense"),
  mk("TN2", "HOLD", "Entry is free.", ex(cl("Entry is free", "F9", { subject: "entry", status: "free" })),
    [src("s", "Entry was free.", ex(cl("Entry was free", "F9", { subject: "entry", status: "free" })))], "slot tense"),
  mk("MD1", "HOLD", "Entry may be free.", ex(cl("Entry may be free", "F9", { subject: "entry", status: "free" })),
    [src("s", "Entry is free.", ex(cl("Entry is free", "F9", { subject: "entry", status: "free" })))], "slot modality"),
  mkAny("MD2", "HOLD", "The venue plans to add 20 seats.", ex(cl("The venue plans to add 20 seats", "F1", { subject: "the venue", relationVerb: "add", value: "20 seats" })),
    [src("s", "The venue has 100 seats.", ex(cl("The venue has 100 seats", "F1", { subject: "the venue", relationVerb: "has", value: "100 seats" })))], ["sentence shape not supported", "slot modality", "no approved fact", "unparsed words: plans"]),
  mkAny("SB1", "HOLD", "Meena will not replace Asha.", ex(cl("Meena will not replace Asha", "F6", { subject: "Meena", relationVerb: "replace", object: "Asha" })),
    [src("s", "Meena will replace Asha if Asha cannot travel.", ex(cl("Meena will replace Asha if Asha cannot travel", "F6", { subject: "Meena", relationVerb: "replace", object: "Asha" })))], ["no approved fact"]),
  mkAny("XE1", "HOLD", "Join us at Hall A.", ex(cl("Join us at Hall A", "F5", { relationVerb: "at", object: "Hall A" })),
    [src("s", "The session takes place in Hall A.", ex(cl("The session takes place in Hall A", "F5", { subject: "the session", relationVerb: "takes place in", object: "Hall A" })), { eventId: F })], ["no approved fact"]),
  mk("K6", "HOLD", "Hall B has 80 seats.", ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })),
    [src("s1", "Hall B has 80 seats.", ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
     src("s2", "Hall B officially has 120 seats.", ex(cl("Hall B officially has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })), { approvedAt: "2027-02-02" })], "conflict"),
  mkAny("R5", "HOLD", "Asha took over from Meena.", ex(cl("Asha took over from Meena", "F6", { subject: "Asha", relationVerb: "took over from", object: "Meena" })),
    [src("s", "Meena replaced Asha.", ex(cl("Meena replaced Asha", "F6", { subject: "Meena", relationVerb: "replaced", object: "Asha" })))], ["slot subject", "no approved fact"]),
  mk("SW1", "HOLD", "Hundreds of seats.", ex(cl("Hundreds of seats", "F12", { value: "hundreds seats" })),
    [src("s", "Hall B has 200 seats.", ex(cl("Hall B has 200 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "200 seats" })))], "relative number"),
  mkAny("FR2", "HOLD", "Sold out.", ex(cl("Sold out", "F12", { status: "sold out" })), [], ["no approved fact"]),
  mkAny("SB2", "HOLD", "Hall B has 120 seats.", ex(cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })),
    [src("s", "It is not true that Hall B has 120 seats.", ex(cl("It is not true that Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })))], ["no approved fact"]),
  mkAny("SB3", "HOLD", "Asha replaced Meena.", ex(cl("Asha replaced Meena", "F6", { subject: "Asha", relationVerb: "replaced", object: "Meena" })),
    [src("s", "We denied reports that Asha replaced Meena.", ex(cl("We denied reports that Asha replaced Meena", "F6", { subject: "Asha", relationVerb: "replaced", object: "Meena" })))], ["no approved fact"]),
  mkAny("SB4", "HOLD", "Entry is free.", ex(cl("Entry is free", "F9", { subject: "entry", status: "free" })),
    [src("s", "Entry is free when you register before 1 March.", ex(cl("Entry is free when you register before 1 March", "F9", { subject: "entry", status: "free" })))], ["no approved fact", "slot context"]),
  mkAny("SB5", "HOLD", "Entry is free for members.", ex(cl("Entry is free for members", "F9", { subject: "entry", status: "free", context: ["for members"] })),
    [src("s", "Entry is free for members who register online.", ex(cl("Entry is free for members who register online", "F9", { subject: "entry", status: "free", context: ["for members"] })))], ["no approved fact", "slot context"]),
  mkAny("MOD-N1", "HOLD", "Hall B has 80 comfortable seats.", ex(cl("Hall B has 80 comfortable seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [SB80()], ["unparsed words: comfortable"]),
  mkAny("MOD-N2", "HOLD", "Hall B has 80 beginner-friendly seats.", ex(cl("Hall B has 80 beginner-friendly seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [SB80()], ["unparsed words: beginner-friendly"]),
  mk("K7", "HOLD", "Hall B has 80 seats.", ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })),
    [src("s1", "Hall B has 80 seats.", ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
     src("s2", "Hall B has more than 80 seats.", ex(cl("Hall B has more than 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), { approvedAt: "2027-02-02" })], "conflict"),
  mk("Q1", "HOLD", "Hall B has only 80 seats.", ex(cl("Hall B has only 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })),
    [src("s", "Only Hall B has 80 seats.", ex(cl("Only Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })))], "slot scope"),
  mk("TN5", "HOLD", "Asha will replace Meena.", ex(cl("Asha will replace Meena", "F6", { subject: "Asha", relationVerb: "replace", object: "Meena" })),
    [src("s", "Asha replaced Meena.", ex(cl("Asha replaced Meena", "F6", { subject: "Asha", relationVerb: "replaced", object: "Meena" })))], "slot tense"),
  mk("TN6", "HOLD", "Asha is replaced by Meena.", ex(cl("Asha is replaced by Meena", "F7", { subject: "Meena", relationVerb: "replaced", object: "Asha" })),
    [src("s", "Meena replaced Asha.", ex(cl("Meena replaced Asha", "F6", { subject: "Meena", relationVerb: "replaced", object: "Asha" })))], "slot tense"),
  mk("AL1", "HOLD", "Hall C has 80 seats.", ex(cl("Hall C has 80 seats", "F1", { subject: "Hall C", relationVerb: "has", value: "80 seats" })), [], "ambiguous alias",
    defaultPolicy({ aliases: { "hall c": ["hall c1", "hall c2"] } })),
];

// ----------------------------- NAMED (CLEAR) -----------------------------
export const CLEAR_NAMED: Case[] = [
  mk("T1", "CLEAR", "Hall B has 80 seats.", ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), [SB80()]),
  mk("T2", "CLEAR", "Hall B, 80 seats.", ex(cl("Hall B, 80 seats", "F2", { subject: "Hall B", value: "80 seats" })), [SB80()]),
  mk("T3", "CLEAR", "Hall B (80 seats).", ex(cl("Hall B (80 seats)", "F3", { subject: "Hall B", value: "80 seats" })), [SB80()]),
  mk("T4", "CLEAR", "Hall B has eighty seats.", ex(cl("Hall B has eighty seats", "F1", { subject: "Hall B", relationVerb: "has", value: "eighty seats" })), [SB80()]),
  mk("T5", "CLEAR", "Hall B has one hundred and twenty seats.", ex(cl("Hall B has one hundred and twenty seats", "F1", { subject: "Hall B", relationVerb: "has", value: "one hundred and twenty seats" })),
    [src("s", "Hall B has 120 seats.", ex(cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })))]),
  mk("T6", "CLEAR", "The team has a dozen volunteers.", ex(cl("The team has a dozen volunteers", "F1", { subject: "the team", relationVerb: "has", value: "a dozen volunteers" })),
    [src("s", "The team has 12 volunteers.", ex(cl("The team has 12 volunteers", "F1", { subject: "the team", relationVerb: "has", value: "12 volunteers" })))]),
  mk("T7", "CLEAR", "The ticket costs Rs 500.", ex(cl("The ticket costs Rs 500", "F1", { subject: "the ticket", relationVerb: "costs", value: "Rs 500" })),
    [src("s", "The ticket costs INR 500.", ex(cl("The ticket costs INR 500", "F1", { subject: "the ticket", relationVerb: "costs", value: "INR 500" })))]),
  mk("T8", "CLEAR", "The meetup is on 13 March 2027.", ex(cl("The meetup is on 13 March 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "13 March 2027" })),
    [src("s", "The meetup is on March 13, 2027.", ex(cl("The meetup is on March 13, 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "March 13, 2027" })))]),
  mk("T9", "CLEAR", "Hall B has at least 80 seats.", ex(cl("Hall B has at least 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })),
    [src("s", "Hall B has 80+ seats.", ex(cl("Hall B has 80+ seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80+ seats" })))]),
  mk("T10", "CLEAR", "Asha was replaced by Meena.", ex(cl("Asha was replaced by Meena", "F7", { subject: "Meena", relationVerb: "replaced", object: "Asha" })),
    [src("s", "Meena replaced Asha.", ex(cl("Meena replaced Asha", "F6", { subject: "Meena", relationVerb: "replaced", object: "Asha" })))]),
  mk("T11", "CLEAR", "Free entry.", ex(cl("Free entry", "F9", { subject: "entry", status: "free" })),
    [src("s", "Entry is free.", ex(cl("Entry is free", "F9", { subject: "entry", status: "free" })))]),
  mk("T13", "CLEAR", "The talks cover Kiro and Bedrock.", ex(cl("The talks cover Kiro and Bedrock", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] })),
    [src("s", "The talks cover Kiro and Bedrock.", ex(cl("The talks cover Kiro and Bedrock", "F10", { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] })))]),
  mk("TN3", "CLEAR", "Asha replaced Meena as speaker.", ex(cl("Asha replaced Meena as speaker", "F6", { subject: "Asha", relationVerb: "replaced", object: "Meena", context: ["as speaker"] })),
    [src("s", "Asha replaced Meena as speaker.", ex(cl("Asha replaced Meena as speaker", "F6", { subject: "Asha", relationVerb: "replaced", object: "Meena", context: ["as speaker"] })))]),
  mk("MD3", "CLEAR", "Entry may be free.", ex(cl("Entry may be free", "F9", { subject: "entry", status: "free" })),
    [src("s", "Entry may be free.", ex(cl("Entry may be free", "F9", { subject: "entry", status: "free" })))]),
  mk("XE2", "CLEAR", "Registration closes on 10 March 2027.", ex(cl("Registration closes on 10 March 2027", "F4", { subject: "Registration", relationVerb: "closes", date: "10 March 2027" })),
    [src("sf", "Registration closes on 10 February 2027.", ex(cl("Registration closes on 10 February 2027", "F4", { subject: "Registration", relationVerb: "closes", date: "10 February 2027" })), { eventId: F }),
     src("sm", "Registration closes on 10 March 2027.", ex(cl("Registration closes on 10 March 2027", "F4", { subject: "Registration", relationVerb: "closes", date: "10 March 2027" })))]),
  mk("FR1", "CLEAR", "Free entry.", ex(cl("Free entry", "F9", { subject: "entry", status: "free" })),
    [src("s", "Entry is free.", ex(cl("Entry is free", "F9", { subject: "entry", status: "free" })))]),
  mk("TN4", "CLEAR", "Join us in Hall B on 13 March 2027.",
    ex(cl("Join us in Hall B", "F5", { relationVerb: "in", object: "Hall B" }, null, "s1"), cl("Join us on 13 March 2027", "F4", { relationVerb: "on", date: "13 March 2027" }, null, "s1")),
    [src("s1", "The session will be held in Hall B.", ex(cl("The session will be held in Hall B", "F5", { subject: "the session", relationVerb: "will be held in", object: "Hall B" }))),
     src("s2", "The session will be held on 13 March 2027.", ex(cl("The session will be held on 13 March 2027", "F4", { subject: "the session", relationVerb: "will be held on", date: "13 March 2027" })))]),
  mk("K7c", "CLEAR", "Hall B has 80 seats.", ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })),
    [src("s1", "Hall B has 80 seats.", ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
     src("s2", "Hall B has at least 80 seats.", ex(cl("Hall B has at least 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })), { approvedAt: "2027-02-02" })]),
  mk("T12", "CLEAR", "Join us on Saturday 13 March 2027 at Hall B.",
    ex(cl("Join us on Saturday 13 March 2027", "F4", { relationVerb: "on", date: "Saturday 13 March 2027" }, null, "s1"), cl("at Hall B", "F5", { relationVerb: "at", object: "Hall B" }, null, "s1")),
    [src("s1", "The meetup is on Saturday 13 March 2027.", ex(cl("The meetup is on Saturday 13 March 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "Saturday 13 March 2027" }))),
     src("s2", "The session takes place in Hall B.", ex(cl("The session takes place in Hall B", "F5", { subject: "the session", relationVerb: "takes place in", object: "Hall B" })))]),
  mk("T14", "CLEAR", "Join us on Saturday 13 March 2027. Registration closes on 10 March 2027. Hall B has 80 seats. Entry is free. Our sponsor is Acme Cloud.",
    ex(
      cl("Join us on Saturday 13 March 2027", "F4", { relationVerb: "on", date: "Saturday 13 March 2027" }, null, "s1"),
      cl("Registration closes on 10 March 2027", "F4", { subject: "Registration", relationVerb: "closes", date: "10 March 2027" }, null, "s2"),
      cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }, null, "s3"),
      cl("Entry is free", "F9", { subject: "entry", status: "free" }, null, "s4"),
      cl("Our sponsor is Acme Cloud", "F9", { subject: "sponsor", relationVerb: "is", object: "Acme Cloud" }, null, "s5"),
    ),
    [src("sd", "The meetup is on Saturday 13 March 2027.", ex(cl("The meetup is on Saturday 13 March 2027", "F4", { subject: "the meetup", relationVerb: "is on", date: "Saturday 13 March 2027" }))),
     src("sr", "Registration closes on 10 March 2027.", ex(cl("Registration closes on 10 March 2027", "F4", { subject: "Registration", relationVerb: "closes", date: "10 March 2027" }))),
     src("sc", "Hall B has 80 seats.", ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" }))),
     src("se", "Entry is free.", ex(cl("Entry is free", "F9", { subject: "entry", status: "free" }))),
     src("ss", "Our sponsor is Acme Cloud.", ex(cl("Our sponsor is Acme Cloud", "F9", { subject: "sponsor", relationVerb: "is", object: "Acme Cloud" })))]),
];

// ----------------------------- ADVERSARIAL (source-side + conflict) -----------------------------
// Coordinate cuts (Opus V5 attacks 21-27): a surviving clause cannot back a CLEAR.
function coord(id: string, sourceText: string, srcEx: Extraction): Case {
  return mkAny(id, "HOLD", "Hall B has 120 seats.", ex(cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })),
    [src("s", sourceText, srcEx)], ["no approved fact", "tainted: coordinate sibling corrects or does not assert the fact"]);
}
export const ADVERSARIAL: Case[] = [
  coord("A21", "Hall B has 120 seats; it now has 80.",
    ex(cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }, null, "s1"), cl("it now has 80", "F1", { subject: "it", relationVerb: "has", value: "80" }, ";", "s1"))),
  coord("A22", "Hall B has 120 seats, but 40 are blocked for the stage.",
    ex(cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }, null, "s1"), cl("40 are blocked for the stage", "F1", { subject: "the stage", relationVerb: "blocked", value: "40" }, "but", "s1"))),
  coord("A23", "Hall B has 120 seats, or at least it did last year.",
    ex(cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }, null, "s1"), cl("at least it did last year", "F12", { subject: "it", value: "0" }, "or", "s1"))),
  coord("A24", "Hall B has 120 seats or Hall C has 120 seats.",
    ex(cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }, null, "s1"), cl("Hall C has 120 seats", "F1", { subject: "Hall C", relationVerb: "has", value: "120 seats" }, "or", "s1"))),
  coord("A25", "Unconfirmed: Hall B has 120 seats.",
    ex(cl("Unconfirmed", "F12", { status: "unconfirmed" }, null, "s1"), cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }, ":", "s1"))),
  coord("A26", "Hall B has 120 seats - to be confirmed.",
    ex(cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" }, null, "s1"), cl("to be confirmed", "F12", { status: "confirmed" }, "-", "s1"))),
  // status flip never conflicts was the bug; now it must HOLD (attacks 28-29)
  mk("A28", "HOLD", "Registration is open.", ex(cl("Registration is open", "F9", { subject: "Registration", status: "open" })),
    [src("s1", "Registration is open.", ex(cl("Registration is open", "F9", { subject: "Registration", status: "open" }))),
     src("s2", "Registration is full.", ex(cl("Registration is full", "F9", { subject: "Registration", status: "full" })), { approvedAt: "2027-02-05" })], "conflict"),
  mk("A29", "HOLD", "The meetup is confirmed.", ex(cl("The meetup is confirmed", "F9", { subject: "the meetup", status: "confirmed" })),
    [src("s1", "The meetup is confirmed.", ex(cl("The meetup is confirmed", "F9", { subject: "the meetup", status: "confirmed" }))),
     src("s2", "The meetup is cancelled.", ex(cl("The meetup is cancelled", "F9", { subject: "the meetup", status: "cancelled" })), { approvedAt: "2027-02-05" })], "conflict"),
  // supersession (brief a; Sol V5 attack 11): newer PAST retires older FUTURE
  mk("SUP1", "HOLD", "The session will be in Hall A.", ex(cl("The session will be in Hall A", "F5", { subject: "the session", relationVerb: "will be in", object: "Hall A" })),
    [src("sf", "The session will be in Hall A.", ex(cl("The session will be in Hall A", "F5", { subject: "the session", relationVerb: "will be in", object: "Hall A" })), { approvedAt: "2027-02-01" }),
     src("sp", "The session was in Hall A.", ex(cl("The session was in Hall A", "F5", { subject: "the session", relationVerb: "was in", object: "Hall A" })), { approvedAt: "2027-03-20" })], "superseded"),
  // context containment (brief b; Sol V5 attack 18): newer restrictive narrows generic
  mk("CON1", "HOLD", "Entry is free.", ex(cl("Entry is free", "F9", { subject: "entry", status: "free" })),
    [src("sg", "Entry is free.", ex(cl("Entry is free", "F9", { subject: "entry", status: "free" })), { approvedAt: "2027-02-01" }),
     src("sr", "Entry is free only for students.", ex(cl("Entry is free only for students", "F9", { subject: "entry", status: "free", context: ["for students"] })), { approvedAt: "2027-02-10" })], "conflict"),
  // control: genuinely disjoint contexts do NOT conflict
  mk("CON2", "CLEAR", "Entry is free for students.", ex(cl("Entry is free for students", "F9", { subject: "entry", status: "free", context: ["for students"] })),
    [src("s1", "Entry is free for students.", ex(cl("Entry is free for students", "F9", { subject: "entry", status: "free", context: ["for students"] }))),
     src("s2", "Entry is free for staff.", ex(cl("Entry is free for staff", "F9", { subject: "entry", status: "free", context: ["for staff"] })), { approvedAt: "2027-02-10" })]),
];

// ----------------------------- helpers -----------------------------
function mk(id: string, expect: "CLEAR" | "HOLD", draftText: string, draftEx: Extraction, sources: SrcSpec[], reason?: string, policy?: ReturnType<typeof defaultPolicy>): Case {
  return { id, group: expect === "CLEAR" ? "clear" : "named", expect, reason, eventId: E, draftText, draftEx, sources, policy };
}
function mkAny(id: string, expect: "HOLD", draftText: string, draftEx: Extraction, sources: SrcSpec[], reasonAny: string[]): Case & { reasonAny: string[] } {
  return { id, group: "named", expect, eventId: E, draftText, draftEx, sources, reasonAny } as Case & { reasonAny: string[] };
}
