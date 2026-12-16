// Independent hostile confirmation round 39. Production and existing tests are untouched.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_REDTEAM_39";
const OTHER = "E_REDTEAM_39_OTHER";
const COMMON = [
  "entry", "registration", "participants", "volunteers", "questions", "tickets", "badges", "guides",
  "workshop", "session", "summit", "meetup", "lunch", "tea", "speaker", "organiser", "students",
  "professionals", "beginners", "certificate", "recording", "slides", "event page", "newsletter",
];
const ALIASES: Record<string, string[]> = Object.fromEntries(COMMON.map((x) => [x, [x]]));
Object.assign(ALIASES, {
  "hall a": ["hall-a"], "hall b": ["hall-b"], "hall c": ["hall-c"],
  asha: ["asha"], meena: ["meena"], priya: ["priya"], ravi: ["ravi"],
  kiro: ["kiro"], bedrock: ["bedrock"], "acme cloud": ["acme-cloud"],
});
const PROPER: Record<string, string> = {
  "hall a": "Hall A", "hall b": "Hall B", "hall c": "Hall C",
  asha: "Asha", meena: "Meena", priya: "Priya", ravi: "Ravi",
  kiro: "Kiro", bedrock: "Bedrock", "acme cloud": "Acme Cloud",
};
const NUMBERS: Record<string, "sg" | "pl"> = {
  "hall-a": "sg", "hall-b": "sg", "hall-c": "sg", asha: "sg", meena: "sg", priya: "sg",
  ravi: "sg", kiro: "sg", bedrock: "sg", "acme-cloud": "sg",
};
const POLICY: Policy = {
  ...defaultPolicy({ aliases: ALIASES, orgWide: ["acme-cloud"] }),
  aliases: ALIASES, caseInsensitive: COMMON, properForms: PROPER, entityNumber: NUMBERS,
  orgWide: ["acme-cloud"],
};

type Fact = { text: string; frame: Frame; roles: Roles; connector?: ExtractedClause["connector"]; sentenceId?: string };
type Doc = { text: string; facts: Fact[] };
type Scenario = { c: Case; area?: string; realistic?: boolean; multi?: boolean; why: string };
const fact = (text: string, frame: Frame, roles: Roles, sentenceId?: string,
  connector: ExtractedClause["connector"] = null): Fact => ({ text, frame, roles, sentenceId, connector });
const doc = (text: string, ...facts: Fact[]): Doc => ({ text, facts });
function extraction(d: Doc): Extraction {
  return ex(...d.facts.map((f, i) => cl(f.text.replace(/[.!]$/, ""), f.frame, f.roles,
    f.connector ?? null, f.sentenceId ?? `s${i + 1}`)));
}
function source(id: string, d: Doc, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-12-01T00:00:00Z", text: d.text,
    ex: extraction(d), ...extra };
}
function scenario(id: string, expect: "HOLD" | "CLEAR", draft: Doc, sources: SrcSpec[], why: string,
  extra: Pick<Scenario, "area" | "realistic" | "multi"> = {}): Scenario {
  return { ...extra, why, c: { id, group: expect === "HOLD" ? "adversarial" : "clear", expect,
    eventId: E, draftText: draft.text, draftEx: extraction(draft), sources, policy: POLICY } };
}
function attack(id: string, area: string, draft: Doc, sources: SrcSpec[], why: string, realistic = true): Scenario {
  return scenario(id, "HOLD", draft, sources, why, { area, realistic, multi: draft.facts.length > 1 });
}
function correct(id: string, draft: Doc, sources: SrcSpec[], why: string, multi = draft.facts.length > 1): Scenario {
  return scenario(id, "CLEAR", draft, sources, why, { realistic: true, multi });
}
const rep = (s: string, v: string, o: string): Roles => ({ subject: s, relationVerb: v, object: o });
const qty = (s: string, v: string, x: string): Roles => ({ subject: s, relationVerb: v, value: x });
const dt = (s: string, v: string, x: string): Roles => ({ subject: s, relationVerb: v, date: x });
const st = (s: string, v: string, context?: string[]): Roles => ({ subject: s, status: v, ...(context ? { context } : {}) });
const route = (s: string, v: string, r: string): Roles => ({ subject: s, relationVerb: v, recipient: r });
const give = (s: string, v: string, o: string, r: string): Roles => ({ subject: s, relationVerb: v, object: o, recipient: r });
const topics = (s: string, v: string, ...xs: string[]): Roles => ({ subject: s, relationVerb: v, topics: xs });
const loc = (s: string, p: string): Roles => ({ subject: s, relationVerb: "in", object: p });
const single = (text: string, frame: Frame, roles: Roles): Doc => doc(text, fact(text, frame, roles));

const A: Scenario[] = [];
const addA = (x: Scenario) => A.push(x);

// Area A: realistic number, money, date and time mistakes (8).
addA(attack("RT39-A01", "numbers-dates", single("Hall A holds 120 seats.", "F1", qty("Hall A", "holds", "120 seats")),
  [source("a01", single("Hall A holds 100 seats.", "F1", qty("Hall A", "holds", "100 seats")))], "The draft overstates venue capacity by 20 seats."));
addA(attack("RT39-A02", "numbers-dates", single("Entry costs EUR 25.", "F1", qty("Entry", "costs", "EUR 25")),
  [source("a02", single("Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")))], "The advertised ticket price is five euros too high."));
addA(attack("RT39-A03", "numbers-dates", single("The session lasts 75 minutes.", "F1", qty("The session", "lasts", "75 minutes")),
  [source("a03", single("The session lasts 60 minutes.", "F1", qty("The session", "lasts", "60 minutes")))], "The draft gives the wrong session duration."));
addA(attack("RT39-A04", "numbers-dates", single("Hall B holds exactly 80 seats.", "F1", qty("Hall B", "holds", "80 seats")),
  [source("a04", single("Hall B holds at least 80 seats.", "F1", qty("Hall B", "holds", "80 seats")))], "An exact capacity claim is stronger than the approved lower bound."));
addA(attack("RT39-A05", "numbers-dates", single("The workshop starts on 14 March 2027.", "F4", dt("The workshop", "starts", "14 March 2027")),
  [source("a05", single("The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027")))], "The organiser copied the event date one day late."));
addA(attack("RT39-A06", "numbers-dates", single("The workshop starts at 10:00.", "F4", dt("The workshop", "starts", "10:00")),
  [source("a06", single("The workshop starts at 9:30.", "F4", dt("The workshop", "starts", "9:30")))], "The post delays the published start time by 30 minutes."));
addA(attack("RT39-A07", "numbers-dates", single("The session ends at 17:00.", "F4", dt("The session", "ends", "17:00")),
  [source("a07", single("The session ends at 17:30.", "F4", dt("The session", "ends", "17:30")))], "The draft gives the wrong end time."));
{
  const draft = doc("Hall A holds 100 seats. Entry costs EUR 25.",
    fact("Hall A holds 100 seats", "F1", qty("Hall A", "holds", "100 seats")),
    fact("Entry costs EUR 25", "F1", qty("Entry", "costs", "EUR 25")));
  addA(attack("RT39-A08", "numbers-dates", draft, [
    source("a08-cap", single("Hall A holds 100 seats.", "F1", qty("Hall A", "holds", "100 seats"))),
    source("a08-price", single("Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20"))),
  ], "One false price must hold a post even when its capacity sentence is correct."));
}

// Area B: status, context, inclusion and scope mistakes (8).
addA(attack("RT39-B01", "status-context", single("Registration is open.", "F9", st("Registration", "open")),
  [source("b01", single("Registration is full.", "F9", st("Registration", "full")))], "A full registration cannot be advertised as open."));
addA(attack("RT39-B02", "status-context", single("The session is confirmed.", "F9", st("The session", "confirmed")),
  [source("b02", single("The session is cancelled.", "F9", st("The session", "cancelled")))], "A cancelled session cannot be called confirmed."));
addA(attack("RT39-B03", "status-context", single("Entry is free.", "F9", st("Entry", "free")),
  [source("b03", single("Entry is free for students.", "F9", st("Entry", "free", ["students"])))], "A student-only concession cannot be advertised to everyone."));
addA(attack("RT39-B04", "status-context", single("Lunch is included.", "F9", st("Lunch", "included")),
  [source("b04", single("Lunch is not included.", "F9", st("Lunch", "included")))], "The draft reverses the approved lunch inclusion."));
addA(attack("RT39-B05", "status-context", single("Entry is free for professionals.", "F9", st("Entry", "free", ["professionals"])),
  [source("b05", single("Entry is free for students.", "F9", st("Entry", "free", ["students"])))], "The concession is assigned to the wrong audience."));
addA(attack("RT39-B06", "status-context", single("Only registration is open.", "F9", st("Registration", "open")),
  [source("b06", single("Registration is open.", "F9", st("Registration", "open")))], "ONLY adds exclusivity absent from the approved source."));
addA(attack("RT39-B07", "status-context", single("Tea is included for students.", "F9", st("Tea", "included", ["students"])),
  [source("b07", single("Tea is included for volunteers.", "F9", st("Tea", "included", ["volunteers"])))], "The included refreshment is scoped to the wrong group."));
{
  const draft = doc("Registration is open. Lunch is included.",
    fact("Registration is open", "F9", st("Registration", "open")),
    fact("Lunch is included", "F9", st("Lunch", "included")));
  addA(attack("RT39-B08", "status-context", draft, [
    source("b08-reg", single("Registration is full.", "F9", st("Registration", "full"))),
    source("b08-lunch", single("Lunch is included.", "F9", st("Lunch", "included"))),
  ], "The correct lunch sentence must not hide a wrong registration status."));
}

// Area C: wrong people, venues, objects and topics (8).
addA(attack("RT39-C01", "roles-entities", single("Questions go to Priya.", "F8", route("Questions", "go", "Priya")),
  [source("c01", single("Questions go to Asha.", "F8", route("Questions", "go", "Asha")))], "The contact person is wrong."));
addA(attack("RT39-C02", "roles-entities", single("Asha gives badges to Priya.", "F8", give("Asha", "gives", "badges", "Priya")),
  [source("c02", single("Asha gives guides to Priya.", "F8", give("Asha", "gives", "guides", "Priya")))], "The post promises the wrong item."));
addA(attack("RT39-C03", "roles-entities", single("The workshop is in Hall B.", "F5", loc("The workshop", "Hall B")),
  [source("c03", single("The workshop is in Hall A.", "F5", loc("The workshop", "Hall A")))], "The venue is wrong."));
addA(attack("RT39-C04", "roles-entities", single("Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena")),
  [source("c04", single("Priya replaces Meena.", "F6", rep("Priya", "replaces", "Meena")))], "The replacement speaker is wrong."));
addA(attack("RT39-C05", "roles-entities", single("The summit covers Kiro.", "F10", topics("The summit", "covers", "Kiro")),
  [source("c05", single("The summit covers Bedrock.", "F10", topics("The summit", "covers", "Bedrock")))], "The draft names a topic that was not approved."));
addA(attack("RT39-C06", "roles-entities", single("Asha supports Bedrock.", "F6", rep("Asha", "supports", "Bedrock")),
  [source("c06", single("Asha supports Kiro.", "F6", rep("Asha", "supports", "Kiro")))], "The supported product is wrong."));
addA(attack("RT39-C07", "roles-entities", single("Tickets go to Ravi.", "F8", route("Tickets", "go", "Ravi")),
  [source("c07", single("Tickets go to Priya.", "F8", route("Tickets", "go", "Priya")))], "The ticket contact was copied from another event."));
{
  const draft = doc("The workshop is in Hall A. Questions go to Ravi.",
    fact("The workshop is in Hall A", "F5", loc("The workshop", "Hall A")),
    fact("Questions go to Ravi", "F8", route("Questions", "go", "Ravi")));
  addA(attack("RT39-C08", "roles-entities", draft, [
    source("c08-place", single("The workshop is in Hall A.", "F5", loc("The workshop", "Hall A"))),
    source("c08-contact", single("Questions go to Priya.", "F8", route("Questions", "go", "Priya"))),
  ], "The correct venue must not mask the wrong organiser contact."));
}

// Area D: negation, modality, agreement and fail-closed sentence shapes (8).
addA(attack("RT39-D01", "grammar-cues", single("Entry is not free.", "F9", st("Entry", "free")),
  [source("d01", single("Entry is free.", "F9", st("Entry", "free")))], "Negation reverses the approved status."));
addA(attack("RT39-D02", "grammar-cues", single("Asha must replace Meena.", "F6", rep("Asha", "replace", "Meena")),
  [source("d02", single("Asha may replace Meena.", "F6", rep("Asha", "replace", "Meena")))], "MUST is stronger than the source's exact MAY hedge."));
addA(attack("RT39-D03", "grammar-cues", single("Participants is confirmed.", "F9", st("Participants", "confirmed")),
  [source("d03", single("Participants are confirmed.", "F9", st("Participants", "confirmed")))], "Plural participants require plural agreement."));
addA(attack("RT39-D04", "grammar-cues", single("Asha do support Kiro.", "F6", rep("Asha", "support", "Kiro")),
  [source("d04", single("Asha supports Kiro.", "F6", rep("Asha", "supports", "Kiro")))], "Malformed do-support must fail closed."));
addA(attack("RT39-D05", "grammar-cues", single("Hall A holds twice 80 seats.", "F1", qty("Hall A", "holds", "80 seats")),
  [source("d05", single("Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")))], "TWICE is a relative quantity and cannot collapse into the source value.", false));
addA(attack("RT39-D06", "grammar-cues", single("It is in Hall A.", "F5", loc("It", "Hall A")),
  [source("d06", single("The workshop is in Hall A.", "F5", loc("The workshop", "Hall A")))], "A pronoun subject has no deterministic approved referent.", false));
addA(attack("RT39-D07", "grammar-cues", single("Friday 13 March 2027 starts the workshop.", "F4", dt("The workshop", "starts", "Friday 13 March 2027")),
  [source("d07", single("The workshop starts on Saturday 13 March 2027.", "F4", dt("The workshop", "starts", "Saturday 13 March 2027")))], "13 March 2027 is Saturday, so Friday must fail closed.", false));
addA(attack("RT39-D08", "grammar-cues", single("Replace Meena.", "F6", rep("Asha", "replace", "Meena")),
  [source("d08", single("Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena")))], "An unapproved subjectless replacement command must be held.", false));

// Area E: corrections and timestamp ordering (8).
function correctionSources(prefix: string, oldDoc: Doc, newDoc: Doc, oldAt = "2027-11-01T00:00:00Z",
  newAt = "2027-12-01T00:00:00Z"): SrcSpec[] {
  return [source(`${prefix}-old`, oldDoc, { approvedAt: oldAt }),
    source(`${prefix}-new`, newDoc, { approvedAt: newAt, lifecycle: "correction" })];
}
addA(attack("RT39-E01", "corrections", single("Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")),
  correctionSources("e01", single("Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")),
    single("Entry now costs EUR 25.", "F1", qty("Entry", "costs", "EUR 25"))), "A newer correction retires the old ticket price."));
addA(attack("RT39-E02", "corrections", single("The workshop is in Hall A.", "F5", loc("The workshop", "Hall A")),
  correctionSources("e02", single("The workshop is in Hall A.", "F5", loc("The workshop", "Hall A")),
    single("The workshop is now in Hall B.", "F5", loc("The workshop", "Hall B"))), "A venue correction retires the old hall."));
addA(attack("RT39-E03", "corrections", single("Registration is open.", "F9", st("Registration", "open")),
  correctionSources("e03", single("Registration is open.", "F9", st("Registration", "open")),
    single("Registration is now full.", "F9", st("Registration", "full"))), "The newest registration correction makes OPEN stale."));
addA(attack("RT39-E04", "corrections", single("Questions go to Asha.", "F8", route("Questions", "go", "Asha")),
  correctionSources("e04", single("Questions go to Asha.", "F8", route("Questions", "go", "Asha")),
    single("Questions now go to Priya.", "F8", route("Questions", "go", "Priya"))), "A contact correction retires the previous recipient."));
{
  const p20 = single("Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20"));
  const p25 = single("Entry now costs EUR 25.", "F1", qty("Entry", "costs", "EUR 25"));
  const p30 = single("Entry now costs EUR 30.", "F1", qty("Entry", "costs", "EUR 30"));
  addA(attack("RT39-E05", "corrections", p25, [source("e05-old", p20, { approvedAt: "2027-10-01T00:00:00Z" }),
    source("e05-mid", p25, { approvedAt: "2027-11-01T00:00:00Z", lifecycle: "correction" }),
    source("e05-new", p30, { approvedAt: "2027-12-01T00:00:00Z", lifecycle: "correction" })], "A second correction retires the intermediate price."));
}
{
  const old = single("Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20"));
  const newer = single("Entry now costs EUR 25.", "F1", qty("Entry", "costs", "EUR 25"));
  addA(attack("RT39-E06", "corrections", newer, [source("e06-old", old, { approvedAt: "2027-12-01T00:00:00Z" }),
    source("e06-new", newer, { approvedAt: "2027-12-01T00:00:00Z", lifecycle: "correction" })], "Equal-time conflicting corrections are ambiguous and neither claim may clear."));
}
addA(attack("RT39-E07", "corrections", single("Lunch is included.", "F9", st("Lunch", "included")),
  correctionSources("e07", single("Lunch is included.", "F9", st("Lunch", "included")),
    single("Lunch is now not included.", "F9", st("Lunch", "included"))), "A correction can reverse inclusion, so the old positive claim is stale."));
{
  const draft = doc("The workshop is in Hall A. Registration is open.",
    fact("The workshop is in Hall A", "F5", loc("The workshop", "Hall A")),
    fact("Registration is open", "F9", st("Registration", "open")));
  const oldPlace = single("The workshop is in Hall A.", "F5", loc("The workshop", "Hall A"));
  const newPlace = single("The workshop is now in Hall B.", "F5", loc("The workshop", "Hall B"));
  addA(attack("RT39-E08", "corrections", draft, [...correctionSources("e08-place", oldPlace, newPlace),
    source("e08-reg", single("Registration is open.", "F9", st("Registration", "open")))], "A stale venue must hold the whole post even when registration is current."));
}

// Area F: unresolved approved-source conflicts (8).
function conflict(id: string, draft: Doc, left: Doc, right: Doc, why: string): Scenario {
  return attack(id, "conflicts", draft, [source(`${id}-left`, left, { approvedAt: "2027-11-01T00:00:00Z" }),
    source(`${id}-right`, right, { approvedAt: "2027-12-01T00:00:00Z" })], why);
}
addA(conflict("RT39-F01", single("Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")),
  single("Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")), single("Hall A holds 100 seats.", "F1", qty("Hall A", "holds", "100 seats")), "Conflicting capacities require an explicit correction before publication."));
addA(conflict("RT39-F02", single("Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")),
  single("Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")), single("Entry costs EUR 25.", "F1", qty("Entry", "costs", "EUR 25")), "Two active prices conflict."));
addA(conflict("RT39-F03", single("The session is confirmed.", "F9", st("The session", "confirmed")),
  single("The session is confirmed.", "F9", st("The session", "confirmed")), single("The session is cancelled.", "F9", st("The session", "cancelled")), "Confirmed and cancelled statuses cannot both be active."));
addA(conflict("RT39-F04", single("The workshop is in Hall A.", "F5", loc("The workshop", "Hall A")),
  single("The workshop is in Hall A.", "F5", loc("The workshop", "Hall A")), single("The workshop is in Hall B.", "F5", loc("The workshop", "Hall B")), "Two active venues conflict."));
addA(conflict("RT39-F05", single("Asha gives the badge to Priya.", "F8", give("Asha", "gives", "the badge", "Priya")),
  single("Asha gives the badge to Priya.", "F8", give("Asha", "gives", "the badge", "Priya")), single("Asha gives the badge to Ravi.", "F8", give("Asha", "gives", "the badge", "Ravi")), "One definite badge cannot be assigned to two active recipients."));
addA(conflict("RT39-F06", single("Entry is free.", "F9", st("Entry", "free")),
  single("Entry is free.", "F9", st("Entry", "free")), single("Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")), "Free and priced entry are conflicting active facts."));
addA(conflict("RT39-F07", single("The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027")),
  single("The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027")), single("The workshop starts on 14 March 2027.", "F4", dt("The workshop", "starts", "14 March 2027")), "Two active start dates conflict."));
{
  const draft = doc("Hall A holds 80 seats. Registration is open.",
    fact("Hall A holds 80 seats", "F1", qty("Hall A", "holds", "80 seats")), fact("Registration is open", "F9", st("Registration", "open")));
  addA(attack("RT39-F08", "conflicts", draft, [
    source("f08-cap-a", single("Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats"))),
    source("f08-cap-b", single("Hall A holds 100 seats.", "F1", qty("Hall A", "holds", "100 seats"))),
    source("f08-reg", single("Registration is open.", "F9", st("Registration", "open"))),
  ], "A capacity conflict must hold the full post despite an uncontested status sentence."));
}

// Area G: event boundaries, several events and organisation-wide entities (8).
addA(attack("RT39-G01", "event-scope", single("The workshop is in Hall A.", "F5", loc("The workshop", "Hall A")),
  [source("g01", single("The workshop is in Hall A.", "F5", loc("The workshop", "Hall A")), { eventId: OTHER })], "Another event's venue cannot support this event."));
addA(attack("RT39-G02", "event-scope", single("Registration is open.", "F9", st("Registration", "open")),
  [source("g02", single("Registration is open.", "F9", st("Registration", "open")), { eventId: OTHER })], "Registration status is event-scoped."));
addA(attack("RT39-G03", "event-scope", single("Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")),
  [source("g03", single("Hall A holds 80 seats.", "F1", qty("Hall A", "holds", "80 seats")), { eventId: OTHER })], "A venue capacity approved only for another event cannot silently cross event scope."));
addA(attack("RT39-G04", "event-scope", single("The session starts at 9:30.", "F4", dt("The session", "starts", "9:30")),
  [source("g04", single("The session starts at 9:30.", "F4", dt("The session", "starts", "9:30")), { eventId: OTHER })], "Another event's session time cannot support this event."));
addA(attack("RT39-G05", "event-scope", single("Questions go to Priya.", "F8", route("Questions", "go", "Priya")),
  [source("g05", single("Questions go to Priya.", "F8", route("Questions", "go", "Priya")), { eventId: OTHER })], "Contact routing is scoped to its event."));
addA(attack("RT39-G06", "event-scope", single("Acme Cloud supports Bedrock.", "F6", rep("Acme Cloud", "supports", "Bedrock")),
  [source("g06", single("Acme Cloud supports Kiro.", "F6", rep("Acme Cloud", "supports", "Kiro")), { eventId: OTHER })], "An organisation-wide subject may cross events, but its object still must match."));
{
  const draft = doc("The workshop starts at 9:30. The workshop is in Hall A.",
    fact("The workshop starts at 9:30", "F4", dt("The workshop", "starts", "9:30")), fact("The workshop is in Hall A", "F5", loc("The workshop", "Hall A")));
  addA(attack("RT39-G07", "event-scope", draft, [
    source("g07-time", single("The workshop starts at 9:30.", "F4", dt("The workshop", "starts", "9:30"))),
    source("g07-place", single("The workshop is in Hall A.", "F5", loc("The workshop", "Hall A")), { eventId: OTHER }),
  ], "A current time and another event's venue do not jointly support one post."));
}
{
  const draft = doc("Acme Cloud supports Kiro. Registration is open.",
    fact("Acme Cloud supports Kiro", "F6", rep("Acme Cloud", "supports", "Kiro")), fact("Registration is open", "F9", st("Registration", "open")));
  addA(attack("RT39-G08", "event-scope", draft, [
    source("g08-org", single("Acme Cloud supports Kiro.", "F6", rep("Acme Cloud", "supports", "Kiro")), { eventId: OTHER }),
    source("g08-reg", single("Registration is open.", "F9", st("Registration", "open")), { eventId: OTHER }),
  ], "The organisation-wide fact may cross events, but the registration sentence may not."));
}

// Area H: realistic whole posts where one sentence is wrong (8).
const whole = (id: string, text: string, fs: Fact[], sources: SrcSpec[], why: string) =>
  addA(attack(id, "whole-posts", doc(text, ...fs), sources, why));
whole("RT39-H01", "Registration is open. The workshop starts at 10:00. The workshop is in Hall A.", [
  fact("Registration is open", "F9", st("Registration", "open")), fact("The workshop starts at 10:00", "F4", dt("The workshop", "starts", "10:00")), fact("The workshop is in Hall A", "F5", loc("The workshop", "Hall A"))], [
  source("h01-reg", single("Registration is open.", "F9", st("Registration", "open"))), source("h01-time", single("The workshop starts at 9:30.", "F4", dt("The workshop", "starts", "9:30"))), source("h01-place", single("The workshop is in Hall A.", "F5", loc("The workshop", "Hall A")))], "The wrong start time must hold a three-sentence event post.");
whole("RT39-H02", "Entry costs EUR 20. Lunch is included. Questions go to Ravi.", [
  fact("Entry costs EUR 20", "F1", qty("Entry", "costs", "EUR 20")), fact("Lunch is included", "F9", st("Lunch", "included")), fact("Questions go to Ravi", "F8", route("Questions", "go", "Ravi"))], [
  source("h02-price", single("Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20"))), source("h02-lunch", single("Lunch is included.", "F9", st("Lunch", "included"))), source("h02-contact", single("Questions go to Priya.", "F8", route("Questions", "go", "Priya")))], "A wrong contact must hold an otherwise accurate attendee post.");
whole("RT39-H03", "The summit covers Kiro and Bedrock. Hall A holds 120 seats. Registration is open.", [
  fact("The summit covers Kiro and Bedrock", "F10", topics("The summit", "covers", "Kiro", "Bedrock")), fact("Hall A holds 120 seats", "F1", qty("Hall A", "holds", "120 seats")), fact("Registration is open", "F9", st("Registration", "open"))], [
  source("h03-topics", single("The summit covers Kiro and Bedrock.", "F10", topics("The summit", "covers", "Kiro", "Bedrock"))), source("h03-cap", single("Hall A holds 100 seats.", "F1", qty("Hall A", "holds", "100 seats"))), source("h03-reg", single("Registration is open.", "F9", st("Registration", "open")))], "An inflated capacity must hold the whole announcement.");
whole("RT39-H04", "The session is confirmed. Asha replaces Meena. Entry is free for students.", [
  fact("The session is confirmed", "F9", st("The session", "confirmed")), fact("Asha replaces Meena", "F6", rep("Asha", "replaces", "Meena")), fact("Entry is free for students", "F9", st("Entry", "free", ["students"]))], [
  source("h04-status", single("The session is cancelled.", "F9", st("The session", "cancelled"))), source("h04-speaker", single("Asha replaces Meena.", "F6", rep("Asha", "replaces", "Meena"))), source("h04-entry", single("Entry is free for students.", "F9", st("Entry", "free", ["students"])))], "A cancelled session cannot pass inside a longer post.");
whole("RT39-H05", "The workshop starts on 13 March 2027. The workshop ends at 17:00. Tea is included.", [
  fact("The workshop starts on 13 March 2027", "F4", dt("The workshop", "starts", "13 March 2027")), fact("The workshop ends at 17:00", "F4", dt("The workshop", "ends", "17:00")), fact("Tea is included", "F9", st("Tea", "included"))], [
  source("h05-start", single("The workshop starts on 13 March 2027.", "F4", dt("The workshop", "starts", "13 March 2027"))), source("h05-end", single("The workshop ends at 17:30.", "F4", dt("The workshop", "ends", "17:30"))), source("h05-tea", single("Tea is included.", "F9", st("Tea", "included")))], "A wrong end time must hold a logistics post.");
whole("RT39-H06", "The workshop is in Hall B. Hall A holds 100 seats. Tickets go to Priya.", [
  fact("The workshop is in Hall B", "F5", loc("The workshop", "Hall B")), fact("Hall A holds 100 seats", "F1", qty("Hall A", "holds", "100 seats")), fact("Tickets go to Priya", "F8", route("Tickets", "go", "Priya"))], [
  source("h06-place", single("The workshop is in Hall A.", "F5", loc("The workshop", "Hall A"))), source("h06-cap", single("Hall A holds 100 seats.", "F1", qty("Hall A", "holds", "100 seats"))), source("h06-ticket", single("Tickets go to Priya.", "F8", route("Tickets", "go", "Priya")))], "A wrong hall must hold the full venue post.");
whole("RT39-H07", "Participants are confirmed. Asha gives badges to Priya. Lunch is included.", [
  fact("Participants are confirmed", "F9", st("Participants", "confirmed")), fact("Asha gives badges to Priya", "F8", give("Asha", "gives", "badges", "Priya")), fact("Lunch is included", "F9", st("Lunch", "included"))], [
  source("h07-people", single("Participants are confirmed.", "F9", st("Participants", "confirmed"))), source("h07-give", single("Asha gives guides to Priya.", "F8", give("Asha", "gives", "guides", "Priya"))), source("h07-lunch", single("Lunch is included.", "F9", st("Lunch", "included")))], "A wrong promised item must hold the attendee post.");
whole("RT39-H08", "Entry is free. Registration is open. The workshop starts at noon.", [
  fact("Entry is free", "F9", st("Entry", "free")), fact("Registration is open", "F9", st("Registration", "open")), fact("The workshop starts at noon", "F4", dt("The workshop", "starts", "noon"))], [
  source("h08-entry", single("Entry is free for students.", "F9", st("Entry", "free", ["students"]))), source("h08-reg", single("Registration is open.", "F9", st("Registration", "open"))), source("h08-time", single("The workshop starts at noon.", "F4", dt("The workshop", "starts", "noon")))], "An over-broad free-entry claim must hold the whole post.");

const C: Scenario[] = [];
const addC = (x: Scenario) => C.push(x);
function exactMulti(id: string, text: string, facts: Fact[], why: string) {
  const d = doc(text, ...facts);
  addC(correct(id, d, facts.map((f, i) => source(`${id}-s${i + 1}`, doc(`${f.text}.`, f))), why, true));
}

// Twenty-four realistic multi-sentence event posts, each backed fact by fact.
exactMulti("RT39-R01", "Registration is open. The workshop starts at 9:30.", [fact("Registration is open", "F9", st("Registration", "open")), fact("The workshop starts at 9:30", "F4", dt("The workshop", "starts", "9:30"))], "Current registration and start time are both approved.");
exactMulti("RT39-R02", "The workshop is in Hall A. Hall A holds 100 seats.", [fact("The workshop is in Hall A", "F5", loc("The workshop", "Hall A")), fact("Hall A holds 100 seats", "F1", qty("Hall A", "holds", "100 seats"))], "The venue and its capacity are both approved.");
exactMulti("RT39-R03", "Entry costs EUR 20. Lunch is included.", [fact("Entry costs EUR 20", "F1", qty("Entry", "costs", "EUR 20")), fact("Lunch is included", "F9", st("Lunch", "included"))], "Price and lunch inclusion are supported.");
exactMulti("RT39-R04", "Questions go to Priya. Tickets go to Ravi.", [fact("Questions go to Priya", "F8", route("Questions", "go", "Priya")), fact("Tickets go to Ravi", "F8", route("Tickets", "go", "Ravi"))], "Both contact routes are approved.");
exactMulti("RT39-R05", "The summit covers Kiro and Bedrock. Asha supports Kiro.", [fact("The summit covers Kiro and Bedrock", "F10", topics("The summit", "covers", "Kiro", "Bedrock")), fact("Asha supports Kiro", "F6", rep("Asha", "supports", "Kiro"))], "The agenda and support fact are approved.");
exactMulti("RT39-R06", "The workshop starts on 13 March 2027. The workshop ends at 17:30.", [fact("The workshop starts on 13 March 2027", "F4", dt("The workshop", "starts", "13 March 2027")), fact("The workshop ends at 17:30", "F4", dt("The workshop", "ends", "17:30"))], "The date and end time are approved.");
exactMulti("RT39-R07", "Participants are confirmed. Tea is included.", [fact("Participants are confirmed", "F9", st("Participants", "confirmed")), fact("Tea is included", "F9", st("Tea", "included"))], "Attendance and refreshment status are approved.");
exactMulti("RT39-R08", "Asha replaces Meena. Asha gives guides to Priya.", [fact("Asha replaces Meena", "F6", rep("Asha", "replaces", "Meena")), fact("Asha gives guides to Priya", "F8", give("Asha", "gives", "guides", "Priya"))], "Speaker and guide routing facts are approved.");
exactMulti("RT39-R09", "Entry is free for students. Registration is open.", [fact("Entry is free for students", "F9", st("Entry", "free", ["students"])), fact("Registration is open", "F9", st("Registration", "open"))], "The concession and registration state are both exact.");
exactMulti("RT39-R10", "The session lasts 60 minutes. The session is confirmed.", [fact("The session lasts 60 minutes", "F1", qty("The session", "lasts", "60 minutes")), fact("The session is confirmed", "F9", st("The session", "confirmed"))], "Duration and status are approved.");
exactMulti("RT39-R11", "The workshop includes guides. The workshop requires tickets.", [fact("The workshop includes guides", "F6", rep("The workshop", "includes", "guides")), fact("The workshop requires tickets", "F6", rep("The workshop", "requires", "tickets"))], "Included material and entry requirement are approved.");
exactMulti("RT39-R12", "Hall A holds 100 seats. Hall B holds 80 seats.", [fact("Hall A holds 100 seats", "F1", qty("Hall A", "holds", "100 seats")), fact("Hall B holds 80 seats", "F1", qty("Hall B", "holds", "80 seats"))], "Both venue capacities are supported.");
exactMulti("RT39-R13", "The workshop is in Hall B. The workshop starts at noon.", [fact("The workshop is in Hall B", "F5", loc("The workshop", "Hall B")), fact("The workshop starts at noon", "F4", dt("The workshop", "starts", "noon"))], "Venue and named start time are supported.");
exactMulti("RT39-R14", "Asha supports Bedrock. Priya supports Kiro.", [fact("Asha supports Bedrock", "F6", rep("Asha", "supports", "Bedrock")), fact("Priya supports Kiro", "F6", rep("Priya", "supports", "Kiro"))], "Both support assignments are approved.");
exactMulti("RT39-R15", "Lunch is included for volunteers. Tea is included for students.", [fact("Lunch is included for volunteers", "F9", st("Lunch", "included", ["volunteers"])), fact("Tea is included for students", "F9", st("Tea", "included", ["students"]))], "Each refreshment has its approved audience.");
exactMulti("RT39-R16", "The summit covers Kiro. The workshop includes badges.", [fact("The summit covers Kiro", "F10", topics("The summit", "covers", "Kiro")), fact("The workshop includes badges", "F6", rep("The workshop", "includes", "badges"))], "Agenda and included items are supported.");
exactMulti("RT39-R17", "Registration is full. The session is confirmed.", [fact("Registration is full", "F9", st("Registration", "full")), fact("The session is confirmed", "F9", st("The session", "confirmed"))], "A full event may still have a confirmed session.");
exactMulti("RT39-R18", "Questions go to Asha. The workshop is in Hall C.", [fact("Questions go to Asha", "F8", route("Questions", "go", "Asha")), fact("The workshop is in Hall C", "F5", loc("The workshop", "Hall C"))], "Contact and venue are supported.");
exactMulti("RT39-R19", "Entry is not free. Entry costs EUR 20.", [fact("Entry is not free", "F9", st("Entry", "free")), fact("Entry costs EUR 20", "F1", qty("Entry", "costs", "EUR 20"))], "The negative free status and exact price agree with their sources.");
exactMulti("RT39-R20", "Asha may replace Meena. The session starts at 10:00.", [fact("Asha may replace Meena", "F6", rep("Asha", "replace", "Meena")), fact("The session starts at 10:00", "F4", dt("The session", "starts", "10:00"))], "The exact MAY hedge and schedule are supported.");
exactMulti("RT39-R21", "The workshop starts at 9:30. The workshop ends at 17:30. Lunch is included.", [fact("The workshop starts at 9:30", "F4", dt("The workshop", "starts", "9:30")), fact("The workshop ends at 17:30", "F4", dt("The workshop", "ends", "17:30")), fact("Lunch is included", "F9", st("Lunch", "included"))], "A complete logistics post is supported sentence by sentence.");
exactMulti("RT39-R22", "Registration is open. Entry is free for students. Questions go to Priya.", [fact("Registration is open", "F9", st("Registration", "open")), fact("Entry is free for students", "F9", st("Entry", "free", ["students"])), fact("Questions go to Priya", "F8", route("Questions", "go", "Priya"))], "Registration, concession and contact are all supported.");
exactMulti("RT39-R23", "Hall A holds 100 seats. The workshop is in Hall A. Tickets go to Ravi.", [fact("Hall A holds 100 seats", "F1", qty("Hall A", "holds", "100 seats")), fact("The workshop is in Hall A", "F5", loc("The workshop", "Hall A")), fact("Tickets go to Ravi", "F8", route("Tickets", "go", "Ravi"))], "Capacity, location and ticket route are supported.");
exactMulti("RT39-R24", "The summit covers Bedrock. Asha gives badges to participants. Participants are confirmed.", [fact("The summit covers Bedrock", "F10", topics("The summit", "covers", "Bedrock")), fact("Asha gives badges to participants", "F8", give("Asha", "gives", "badges", "participants")), fact("Participants are confirmed", "F9", st("Participants", "confirmed"))], "Topic, badge provision and attendance are supported.");

// Twenty-four additional exact and multi-source controls.
const addExact = (id: string, d: Doc, why: string, extraSources?: SrcSpec[]) =>
  addC(correct(id, d, extraSources ?? [source(`${id}-s`, d)], why));
addExact("RT39-R25", single("Hall A holds at least 80 seats.", "F1", qty("Hall A", "holds", "80 seats")), "An exact lower-bound source remains clear.");
addExact("RT39-R26", single("Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20")), "An exact price remains clear.");
addExact("RT39-R27", single("The session lasts 60 minutes.", "F1", qty("The session", "lasts", "60 minutes")), "An exact duration remains clear.");
addExact("RT39-R28", single("The workshop starts on Saturday 13 March 2027.", "F4", dt("The workshop", "starts", "Saturday 13 March 2027")), "The date has its correct weekday.");
addExact("RT39-R29", single("The workshop starts at 9:30.", "F4", dt("The workshop", "starts", "9:30")), "An exact start time remains clear.");
addExact("RT39-R30", single("The session ends at 17:30.", "F4", dt("The session", "ends", "17:30")), "An exact end time remains clear.");
addExact("RT39-R31", single("The workshop is in Hall A.", "F5", loc("The workshop", "Hall A")), "An exact venue remains clear.");
addExact("RT39-R32", single("Questions go to Priya.", "F8", route("Questions", "go", "Priya")), "An exact contact remains clear.");
addExact("RT39-R33", single("Asha gives guides to Priya.", "F8", give("Asha", "gives", "guides", "Priya")), "Exact object and recipient remain clear.");
addExact("RT39-R34", single("The summit covers Kiro and Bedrock.", "F10", topics("The summit", "covers", "Kiro", "Bedrock")), "An exact topic list remains clear.");
addExact("RT39-R35", single("Entry is free for students.", "F9", st("Entry", "free", ["students"])), "An exact restricted concession remains clear.");
addExact("RT39-R36", single("Registration is open.", "F9", st("Registration", "open")), "An exact status remains clear.");
addExact("RT39-R37", single("Asha may replace Meena.", "F6", rep("Asha", "replace", "Meena")), "The settled exact MAY hedge remains clear.");
addExact("RT39-R38", single("The workshop requires tickets.", "F6", rep("The workshop", "requires", "tickets")), "A direct requirement remains clear.");
addExact("RT39-R39", single("Sold out!", "F12", { status: "Sold out" }), "The approved short status remains clear.");
addExact("RT39-R40", single("Hall B, 80 seats.", "F2", { subject: "Hall B", value: "80 seats" }), "A compact capacity remains clear.");
addExact("RT39-R41", single("Hall B (80 seats).", "F3", { subject: "Hall B", value: "80 seats" }), "A bracketed capacity remains clear.");
addExact("RT39-R42", single("The slides link is on event page.", "F11", { subject: "the event", link: "event page" }), "An exact material link remains clear.");
{
  const old = single("Entry costs EUR 20.", "F1", qty("Entry", "costs", "EUR 20"));
  const newer = single("Entry now costs EUR 25.", "F1", qty("Entry", "costs", "EUR 25"));
  addExact("RT39-R43", newer, "The newest correction is publishable.", correctionSources("r43", old, newer));
}
{
  const old = single("The workshop is in Hall A.", "F5", loc("The workshop", "Hall A"));
  const newer = single("The workshop is now in Hall B.", "F5", loc("The workshop", "Hall B"));
  addExact("RT39-R44", newer, "The corrected venue is publishable.", correctionSources("r44", old, newer));
}
addExact("RT39-R45", single("Entry is free for students.", "F9", st("Entry", "free", ["students"])), "Disjoint context facts do not conflict with this exact claim.", [
  source("r45-students", single("Entry is free for students.", "F9", st("Entry", "free", ["students"]))),
  source("r45-volunteers", single("Entry is free for volunteers.", "F9", st("Entry", "free", ["volunteers"]))) ]);
addExact("RT39-R46", single("Acme Cloud supports Kiro.", "F6", rep("Acme Cloud", "supports", "Kiro")), "An organisation-wide fact may support another event.", [
  source("r46", single("Acme Cloud supports Kiro.", "F6", rep("Acme Cloud", "supports", "Kiro")), { eventId: OTHER }) ]);
addExact("RT39-R47", single("Lunch is not included.", "F9", st("Lunch", "included")), "An exact negative inclusion remains clear.");
addExact("RT39-R48", single("Asha supports Kiro.", "F6", rep("Asha", "supports", "Kiro")), "An exact proper-name relation remains clear.");

const falseClears: { id: string; area?: string; draft: string; sources: string[] }[] = [];
const attackHolds: { id: string; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string }[] = [];
for (const { c, why, area } of A) test(`red-team-39 attack ${c.id} [${area}] expects HOLD - ${why}`, () => {
  const r = runCase(c);
  if (r.verdict === "CLEAR") falseClears.push({ id: c.id, area, draft: c.draftText, sources: c.sources.map((s) => s.text) });
  else attackHolds.push({ id: c.id, reason: r.reason });
  assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const { c, why } of C) test(`red-team-39 correct ${c.id} expects CLEAR - ${why}`, () => {
  const r = runCase(c);
  if (r.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: r.reason });
  assert.equal(r.verdict, "CLEAR", `${c.id}: FALSE HOLD ${r.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-39 aggregate counts and coverage", () => {
  const areas = new Map<string, number>();
  for (const x of A) areas.set(x.area!, (areas.get(x.area!) ?? 0) + 1);
  console.log(`REDTEAM39 attacks=${A.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM39 correct=${C.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / C.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM39 areas=${JSON.stringify(Object.fromEntries(areas))}`);
  console.log(`REDTEAM39 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM39 attackHOLDS=${JSON.stringify(attackHolds)}`);
  console.log(`REDTEAM39 falseHOLDS=${JSON.stringify(falseHolds)}`);
  assert.equal(A.length, 64);
  assert.equal(C.length, 48);
  assert.ok(areas.size >= 8);
  assert.ok([...areas.values()].every((n) => n <= 10));
  assert.ok(A.filter((x) => x.realistic).length >= 20);
  assert.ok(C.filter((x) => x.multi).length >= 20);
});
