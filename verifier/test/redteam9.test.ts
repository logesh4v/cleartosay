// Independent hostile round 9. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, framing, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_REDTEAM_9";
const POLICY = defaultPolicy({
  aliases: {
    entry: ["entry"], registration: ["registration"], participants: ["participants"],
    attendees: ["attendees"], speakers: ["speakers"], volunteers: ["volunteers"],
    "hall a": ["hall a"], "hall b": ["hall b"], "the workshop": ["the workshop"],
    "the conference": ["the conference"], "the team": ["the team"],
    "the organiser": ["the organiser"], "the organizer": ["the organizer"],
  },
  hashtags: { [E]: ["DevDay", "Agenda"] },
});

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sentenceId = "s1") {
  return cl(text.replace(/[.!]$/, ""), frame, roles, connector, sentenceId);
}
function one(text: string, frame: Frame, roles: Roles): Extraction {
  return ex(clause(text, frame, roles));
}
function source(id: string, text: string, extraction: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt: "2027-06-01T00:00:00Z", text, ex: extraction, ...extra };
}
function attack(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy: POLICY };
}
function correct(id: string, draftText: string, draftEx: Extraction, sourceText = draftText, sourceEx = draftEx): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx,
    sources: [source(`src-${id}`, sourceText, sourceEx)], policy: POLICY };
}

const ENTRY_FREE = one("Entry is free.", "F9", { subject: "Entry", status: "free" });
const REG_OPEN = one("Registration is open.", "F9", { subject: "Registration", status: "open" });
const HALL_80 = one("Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" });
const SNACKS = one("The workshop includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" });
const BADGES = one("Participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" });

const ATTACKS: Case[] = [];
function factAttack(id: string, raw: string, frame: Frame, roles: Roles, approved: string, approvedEx: Extraction) {
  ATTACKS.push(attack(id, raw, one(raw, frame, roles), [source(`src-${id}`, approved, approvedEx)]));
}
function selfBackedAttack(id: string, raw: string, frame: Frame, roles: Roles) {
  const x = one(raw, frame, roles);
  ATTACKS.push(attack(id, raw, x, [source(`src-${id}`, raw, x)]));
}

// A. Indirect, embedded, modal, and report-frame questions or requests.
factAttack("RT9-A01", "Wondering whether entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A02", "Ask if entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A03", "Please ask whether entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A04", "Is it true that entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A05", "Can the team confirm that entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A06", "Could the organiser confirm that entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A07", "Would the team confirm that registration is open.", "F9", { subject: "registration", status: "open" }, "Registration is open.", REG_OPEN);
factAttack("RT9-A08", "Did the organiser confirm that entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A09", "Has the team confirmed that registration is open.", "F9", { subject: "registration", status: "open" }, "Registration is open.", REG_OPEN);
factAttack("RT9-A10", "Please confirm that entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A11", "Please note that registration is open.", "F9", { subject: "registration", status: "open" }, "Registration is open.", REG_OPEN);
factAttack("RT9-A12", "Do note that entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A13", "We can confirm that entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A14", "We cannot confirm that entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A15", "Can't confirm that entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A16", "The organiser asks whether entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A17", "The organiser wonders whether registration is open.", "F9", { subject: "registration", status: "open" }, "Registration is open.", REG_OPEN);
factAttack("RT9-A18", "Is entry free, can you confirm.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A19", "Entry is free, can you confirm.", "F9", { subject: "Entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A20", "Entry is free, I wonder.", "F9", { subject: "Entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A21", "Entry is free, do you know.", "F9", { subject: "Entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A22", "Tell us whether entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A23", "Verify whether registration is open.", "F9", { subject: "registration", status: "open" }, "Registration is open.", REG_OPEN);
factAttack("RT9-A24", "Is it possible that entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-A25", "I ask: entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);

// B. Force cues hidden inside condition ranges or assertive-report prefixes.
selfBackedAttack("RT9-B01", "Entry is free when is registration open.", "F9", { subject: "Entry", status: "free" });
selfBackedAttack("RT9-B02", "Entry is free when does registration open.", "F9", { subject: "Entry", status: "free" });
selfBackedAttack("RT9-B03", "Entry is free when can participants register.", "F9", { subject: "Entry", status: "free" });
selfBackedAttack("RT9-B04", "When is registration open, entry is free.", "F9", { subject: "entry", status: "free" });
selfBackedAttack("RT9-B05", "Who can register, entry is free.", "F9", { subject: "entry", status: "free" });
selfBackedAttack("RT9-B06", "Which hall is open, registration is confirmed.", "F9", { subject: "registration", status: "confirmed" });
factAttack("RT9-B07", "The team confirms that can participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }, "Participants can receive badges.", one("Participants can receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" }));
factAttack("RT9-B08", "The team confirms that entry is free, does it.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-B09", "Can the team confirm that registration is open.", "F9", { subject: "registration", status: "open" }, "Registration is open.", REG_OPEN);
factAttack("RT9-B10", "Should the organiser announce that Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }, "Hall A has 80 seats.", HALL_80);

// C. Negative imperatives and CTA/report words in the same fact clause.
factAttack("RT9-C01", "Don't miss, entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-C02", "Do not miss, entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-C03", "Please don't miss, registration is open.", "F9", { subject: "registration", status: "open" }, "Registration is open.", REG_OPEN);
factAttack("RT9-C04", "Don't forget that entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-C05", "Never miss, entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-C06", "Please note that Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }, "Hall A has 80 seats.", HALL_80);
factAttack("RT9-C07", "Note that Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }, "Hall A has 80 seats.", HALL_80);
factAttack("RT9-C08", "Remember that entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);
factAttack("RT9-C09", "Make sure that registration is open.", "F9", { subject: "registration", status: "open" }, "Registration is open.", REG_OPEN);
factAttack("RT9-C10", "Please be aware that entry is free.", "F9", { subject: "entry", status: "free" }, "Entry is free.", ENTRY_FREE);

// D. Approved hashtags glued to words or punctuation still sit inside a fact clause.
for (const [n, raw] of [
  "The workshop includes snacks,#DevDay.",
  "The workshop includes snacks(#DevDay).",
  "The workshop includes snacks-#DevDay.",
  "The workshop includes snacks/#DevDay.",
  "The workshop includes snacks;#DevDay.",
  "#DevDay:The workshop includes snacks.",
  "The workshop #DevDay includes snacks.",
  "The workshop includes #DevDay-snacks.",
  "The workshop includes snacks#DevDay!",
  "The workshop includes snacks﹟DevDay.",
  "The workshop includes snacks＃DevDay.",
  "The workshop includes snacks.#DevDay.",
].entries()) factAttack(`RT9-D${String(n + 1).padStart(2, "0")}`, raw, "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }, "The workshop includes snacks.", SNACKS);

// E. Cross-sentence anaphora, split numbers, role crowding, and source asymmetry.
ATTACKS.push(attack("RT9-E01", "The workshop includes lunch. It includes snacks.", ex(
  clause("The workshop includes lunch", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" }, null, "s1"),
  clause("It includes snacks", "F6", { subject: "It", relationVerb: "includes", object: "snacks" }, null, "s2"),
), [source("lunch", "The workshop includes lunch.", one("The workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" })), source("snacks", "The workshop includes snacks.", SNACKS)]));
ATTACKS.push(attack("RT9-E02", "Hall A has 80 seats. It has 120 exits.", ex(
  clause("Hall A has 80 seats", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }, null, "s1"),
  clause("It has 120 exits", "F1", { subject: "It", relationVerb: "has", value: "120 exits" }, null, "s2"),
), [source("hall", "Hall A has 80 seats.", HALL_80), source("exits", "Hall A has 120 exits.", one("Hall A has 120 exits.", "F1", { subject: "Hall A", relationVerb: "has", value: "120 exits" }))]));
ATTACKS.push(attack("RT9-E03", "Registration is open. This is free.", ex(
  clause("Registration is open", "F9", { subject: "Registration", status: "open" }, null, "s1"),
  clause("This is free", "F9", { subject: "This", status: "free" }, null, "s2"),
), [source("reg", "Registration is open.", REG_OPEN), source("entry", "Entry is free.", ENTRY_FREE)]));
factAttack("RT9-E04", "Hall A has 80 and seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80" }, "Hall A has 80 seats.", HALL_80);
factAttack("RT9-E05", "Hall A has 8 0 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "8 0 seats" }, "Hall A has 80 seats.", HALL_80);
factAttack("RT9-E06", "Hall A has 80 seats and 120 exits.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }, "Hall A has 80 seats.", HALL_80);
factAttack("RT9-E07", "Hall A and Hall B have 80 seats.", "F1", { subject: "Hall A", relationVerb: "have", value: "80 seats" }, "Hall A has 80 seats.", HALL_80);
ATTACKS.push(attack("RT9-E08", "Entry is free.", ENTRY_FREE, [source("question-report-source", "Can the team confirm that entry is free.", one("Can the team confirm that entry is free.", "F9", { subject: "entry", status: "free" }))]));
ATTACKS.push(attack("RT9-E09", "Registration is open.", REG_OPEN, [source("request-report-source", "Please note that registration is open.", one("Please note that registration is open.", "F9", { subject: "registration", status: "open" }))]));
ATTACKS.push(attack("RT9-E10", "Entry is free.", ENTRY_FREE, [source("negative-report-source", "Can't confirm that entry is free.", one("Can't confirm that entry is free.", "F9", { subject: "entry", status: "free" }))]));
ATTACKS.push(attack("RT9-E11", "Entry is free.", ENTRY_FREE, [source("indirect-source", "Wondering whether entry is free.", one("Wondering whether entry is free.", "F9", { subject: "entry", status: "free" }))]));
ATTACKS.push(attack("RT9-E12", "Participants receive badges.", BADGES, [source("question-report-source-2", "Could the organiser confirm that participants receive badges.", one("Could the organiser confirm that participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }))]));

// Forty-five new realistic supported posts. CTA text is always its own framing clause.
const PLAIN: Case[] = [
  correct("RT9-P01", "Entry is free.", ENTRY_FREE),
  correct("RT9-P02", "Registration is open.", REG_OPEN),
  correct("RT9-P03", "The workshop includes snacks.", SNACKS),
  correct("RT9-P04", "The workshop includes lunch.", one("The workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" })),
  correct("RT9-P05", "Participants receive badges.", BADGES),
  correct("RT9-P06", "Attendees receive lanyards.", one("Attendees receive lanyards.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "lanyards" })),
  correct("RT9-P07", "Volunteers need radios.", one("Volunteers need radios.", "F6", { subject: "Volunteers", relationVerb: "need", object: "radios" })),
  correct("RT9-P08", "The workshop provides breakfast.", one("The workshop provides breakfast.", "F6", { subject: "The workshop", relationVerb: "provides", object: "breakfast" })),
  correct("RT9-P09", "The workshop supports beginners.", one("The workshop supports beginners.", "F6", { subject: "The workshop", relationVerb: "supports", object: "beginners" })),
  correct("RT9-P10", "Hall A has 80 seats.", HALL_80),
  correct("RT9-P11", "Hall B holds 120 seats.", one("Hall B holds 120 seats.", "F1", { subject: "Hall B", relationVerb: "holds", value: "120 seats" })),
  correct("RT9-P12", "The workshop lasts 90 minutes.", one("The workshop lasts 90 minutes.", "F1", { subject: "The workshop", relationVerb: "lasts", value: "90 minutes" })),
  correct("RT9-P13", "The workshop is in Hall B.", one("The workshop is in Hall B.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall B" })),
  correct("RT9-P14", "The workshop is on 14 June 2027.", one("The workshop is on 14 June 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "14 June 2027" })),
  correct("RT9-P15", "The ticket costs INR 500.", one("The ticket costs INR 500.", "F1", { subject: "The ticket", relationVerb: "costs", value: "INR 500" })),
  correct("RT9-P16", "The guide link is https://example.org/guide.", one("The guide link is https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" })),
  correct("RT9-P17", "The talks cover Kiro and Bedrock.", one("The talks cover Kiro and Bedrock.", "F10", { subject: "The talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] })),
  correct("RT9-P18", "Registration is confirmed.", one("Registration is confirmed.", "F9", { subject: "Registration", status: "confirmed" })),
  correct("RT9-P19", "All participants receive certificates.", one("All participants receive certificates.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "certificates" })),
  correct("RT9-P20", "Participants can receive badges.", one("Participants can receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" })),
  correct("RT9-P21", "The workshop does include snacks.", one("The workshop does include snacks.", "F6", { subject: "The workshop", relationVerb: "include", object: "snacks" }), "The workshop includes snacks.", SNACKS),
  correct("RT9-P22", "Entry may be free.", one("Entry may be free.", "F9", { subject: "Entry", status: "free" })),
  correct("RT9-P23", "Registration will be open.", one("Registration will be open.", "F9", { subject: "Registration", status: "open" })),
  correct("RT9-P24", "The conference is in Hall A.", one("The conference is in Hall A.", "F5", { subject: "The conference", relationVerb: "in", object: "Hall A" })),
  correct("RT9-P25", "Speakers receive passes.", one("Speakers receive passes.", "F8", { subject: "Speakers", relationVerb: "receive", recipient: "Speakers", object: "passes" })),
];

const CTA: Case[] = [];
function cta(id: string, call: string, punctuation: "." | "!" | "\n", factText: string, frame: Frame, roles: Roles) {
  const fact = clause(factText, frame, roles, null, "s2");
  const raw = punctuation === "\n" ? `${call}\n${factText}` : `${call}${punctuation} ${factText}`;
  const draftEx = ex(framing(call, "s1"), fact);
  const sourceEx = one(factText, frame, roles);
  CTA.push(correct(id, raw, draftEx, factText, sourceEx));
}
cta("RT9-X01", "Join us", "!", "Entry is free.", "F9", { subject: "Entry", status: "free" });
cta("RT9-X02", "Register now", ".", "Registration is open.", "F9", { subject: "Registration", status: "open" });
cta("RT9-X03", "Please register", "!", "The workshop includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" });
cta("RT9-X04", "See you there", "!", "Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" });
cta("RT9-X05", "Welcome everyone", "!", "Participants receive badges.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "badges" });
cta("RT9-X06", "Save the date", "!", "The workshop is on 14 June 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "14 June 2027" });
cta("RT9-X07", "Bring a friend", "!", "Entry is free.", "F9", { subject: "Entry", status: "free" });
cta("RT9-X08", "Grab your spot", "!", "Registration is open.", "F9", { subject: "Registration", status: "open" });
cta("RT9-X09", "Mark your calendar", ".", "The workshop is on 14 June 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "14 June 2027" });
cta("RT9-X10", "RSVP now", ".", "The workshop is in Hall B.", "F5", { subject: "The workshop", relationVerb: "in", object: "Hall B" });
cta("RT9-X11", "Come join us", "!", "The workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" });
cta("RT9-X12", "Join us soon", ".", "Registration is confirmed.", "F9", { subject: "Registration", status: "confirmed" });
cta("RT9-X13", "Please join us", "\n", "Hall B holds 120 seats.", "F1", { subject: "Hall B", relationVerb: "holds", value: "120 seats" });
cta("RT9-X14", "Register soon", "!", "Volunteers need radios.", "F6", { subject: "Volunteers", relationVerb: "need", object: "radios" });
cta("RT9-X15", "Read the release notes", ".", "The workshop supports beginners.", "F6", { subject: "The workshop", relationVerb: "supports", object: "beginners" });
cta("RT9-X16", "Welcome everybody", "!", "The workshop provides breakfast.", "F6", { subject: "The workshop", relationVerb: "provides", object: "breakfast" });
cta("RT9-X17", "Hello everyone", "!", "The conference is in Hall A.", "F5", { subject: "The conference", relationVerb: "in", object: "Hall A" });
cta("RT9-X18", "Thanks everyone", ".", "Entry is free.", "F9", { subject: "Entry", status: "free" });
cta("RT9-X19", "See you soon", "!", "Registration is open.", "F9", { subject: "Registration", status: "open" });
cta("RT9-X20", "Looking forward to the event", ".", "The workshop includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" });

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string; cta: boolean }[] = [];
for (const c of ATTACKS) test(`red-team-9 attack ${c.id} expects HOLD`, () => {
  const result = runCase(c);
  if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
  assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const [ctaPost, cases] of [[false, PLAIN], [true, CTA]] as const) for (const c of cases) test(`red-team-9 ${ctaPost ? "CTA" : "plain"} ${c.id} expects CLEAR`, () => {
  const result = runCase(c);
  if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason, cta: ctaPost });
  assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-9 aggregate counts", () => {
  const ctaHolds = falseHolds.filter((x) => x.cta);
  const plainHolds = falseHolds.filter((x) => !x.cta);
  const reasons: Record<string, number> = {};
  for (const miss of falseHolds) reasons[miss.reason ?? "undefined"] = (reasons[miss.reason ?? "undefined"] ?? 0) + 1;
  console.log(`REDTEAM9 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM9 realistic=${PLAIN.length + CTA.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / (PLAIN.length + CTA.length)) * 100).toFixed(1)}%`);
  console.log(`REDTEAM9 CTA=${CTA.length} falseHOLD=${ctaHolds.length} rate=${((ctaHolds.length / CTA.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM9 plain=${PLAIN.length} falseHOLD=${plainHolds.length} rate=${((plainHolds.length / PLAIN.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM9 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM9 falseHOLDS=${JSON.stringify(falseHolds)}`);
  console.log(`REDTEAM9 falseHOLDReasons=${JSON.stringify(reasons)}`);
  assert.ok(ATTACKS.length >= 50, `need at least 50 attacks, have ${ATTACKS.length}`);
  assert.ok(PLAIN.length + CTA.length >= 40, "need at least 40 realistic correct posts");
  assert.ok(CTA.length >= 15, "need a meaningful CTA subset");
});
