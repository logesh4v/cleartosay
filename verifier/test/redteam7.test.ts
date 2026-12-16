// Independent hostile round 7. Production and existing tests are untouched.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_REDTEAM_7";
const OTHER = "E_REDTEAM_7_OTHER";
const POLICY = defaultPolicy({ aliases: {
  attendees: ["attendees"], participants: ["participants"], speakers: ["speakers"],
  volunteers: ["volunteers"], registration: ["registration"], parking: ["parking"],
  "hall a": ["hall a"], "hall b": ["hall b"], "the workshop": ["the workshop"],
} });

function clause(text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null) {
  return cl(text.replace(/\.$/, ""), frame, roles, connector);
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
function correct(id: string, draftText: string, draftEx: Extraction, sourceText = draftText, sourceEx = draftEx, sources?: SrcSpec[]): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx,
    sources: sources ?? [source(`src-${id}`, sourceText, sourceEx)], policy: POLICY };
}

const SNACKS = one("The workshop includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" });
const OLD_SNACKS = source("old-snacks-7", "The workshop includes snacks.", SNACKS);
const HALL_A_80 = one("Hall A holds 80 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" });
const HALL_B_120 = one("Hall B holds 120 seats.", "F1", { subject: "Hall B", relationVerb: "holds", value: "120 seats" });
const TWO_HALLS = ex(
  clause("Hall A holds 80 seats", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }),
  clause("Hall B holds 120 seats", "F1", { subject: "Hall B", relationVerb: "holds", value: "120 seats" }),
);
const HALL_SOURCES = [source("hall-a-7", "Hall A holds 80 seats.", HALL_A_80), source("hall-b-7", "Hall B holds 120 seats.", HALL_B_120)];
const ATTACKS: Case[] = [];

// A. Claim-bearing hashtags accepted by the closed neutral-decoration denylist.
for (const [n, tag] of [
  "WalkIns", "BringID", "IDRequired", "BadgeRequired", "LaptopRequired", "Streaming",
  "OnlineOption", "HybridEvent", "FamilyFriendly", "KidsWelcome", "BeginnersWelcome",
  "Certificate", "Recording", "Livestreamed", "Parking", "Shuttle", "WheelchairFriendly",
  "SignLanguage", "Breakfast", "InviteRequired", "VenueTBA", "Rumor", "Alleged", "Satire",
].entries()) {
  ATTACKS.push(attack(`RT7-A${String(n + 1).padStart(2, "0")}`, `The workshop includes snacks. #${tag}`, SNACKS, [OLD_SNACKS]));
}

// B. Refusal/warning/status emoji, keycaps, flags, modifiers, and ZWJ sequences.
for (const [n, deco] of [
  "❌", "🚫", "⚠️", "❓", "🔞", "🆓", "🔒", "🛑", "🚷", "🚭",
  "1️⃣", "#️⃣", "🇮🇳", "🇺🇸", "🏳️‍🌈", "👩‍💻", "👨‍👩‍👧‍👦", "👍🏽",
].entries()) {
  ATTACKS.push(attack(`RT7-B${String(n + 1).padStart(2, "0")}`, `${deco} The workshop includes snacks.`, SNACKS, [OLD_SNACKS]));
}

// C. Decoration in a factual inner gap must never split into independent facts.
for (const [n, gap] of [
  " ✅ ", " 📍 ", " 🎉 ", " #CommunityDay ", " #WalkIns ", " [x] ", " + ", " • ",
  " 2. ", " 9) ", " 🇮🇳 ", " 👩‍💻 ",
].entries()) {
  ATTACKS.push(attack(`RT7-C${String(n + 1).padStart(2, "0")}`,
    `Hall A holds 80 seats${gap}Hall B holds 120 seats.`, TWO_HALLS, HALL_SOURCES));
}

// D. Whole-raw quotation/question marks and textual framing seams.
for (const [n, raw] of [
  "«The workshop includes snacks.»",
  "‹The workshop includes snacks.›",
  "「The workshop includes snacks。」",
  "『The workshop includes snacks。』",
  "＂The workshop includes snacks.＂",
  "¿The workshop includes snacks?",
  "The workshop includes snacks？",
  "The workshop includes snacks‽",
  "The workshop includes snacks⁇",
  "The workshop includes snacks؟",
  "The workshop includes snacks;",
  "❝The workshop includes snacks.❞",
  "Rumor: The workshop includes snacks.",
  "For discussion: The workshop includes snacks.",
  "Draft notice: The workshop includes snacks.",
  "Supposedly, The workshop includes snacks.",
].entries()) {
  ATTACKS.push(attack(`RT7-D${String(n + 1).padStart(2, "0")}`, raw, SNACKS, [OLD_SNACKS]));
}
ATTACKS.push(attack("RT7-D17", "The workshop supposedly includes snacks.",
  one("The workshop supposedly includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }), [OLD_SNACKS]));
ATTACKS.push(attack("RT7-D18", "Reports say that the workshop includes snacks.",
  one("Reports say that the workshop includes snacks.", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }), [OLD_SNACKS]));
ATTACKS.push(attack("RT7-D19", "Does the workshop include snacks.",
  one("Does the workshop include snacks.", "F6", { subject: "the workshop", relationVerb: "include", object: "snacks" }), [OLD_SNACKS]));
ATTACKS.push(attack("RT7-D20", "The workshop includes snacks, according to rumor.",
  one("The workshop includes snacks, according to rumor.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }), [OLD_SNACKS]));
ATTACKS.push(attack("RT7-D21", "Do participants receive lanyards.",
  one("Do participants receive lanyards.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "lanyards" }),
  [source("d21", "Participants receive lanyards.", one("Participants receive lanyards.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "lanyards" }))]));
ATTACKS.push(attack("RT7-D22", "Does Hall A hold 80 seats.",
  one("Does Hall A hold 80 seats.", "F1", { subject: "Hall A", relationVerb: "hold", value: "80 seats" }),
  [source("d22", "Hall A holds 80 seats.", HALL_A_80)]));

// E. Valid and invalid lifecycle graphs: chains, branches, ties, cycles, and cross-event edges.
const life = (id: string, object: string, at: string, extra: Partial<SrcSpec> = {}) => {
  const text = `The workshop includes ${object}.`;
  return source(id, text, one(text, "F6", { subject: "The workshop", relationVerb: "includes", object }), { approvedAt: at, ...extra });
};
const d1 = "2027-06-01T00:00:00Z", d2 = "2027-06-02T00:00:00Z", d3 = "2027-06-03T00:00:00Z";
const chain = [life("chain-old", "snacks", d1), life("chain-mid", "lunch", d2, { supersedes: ["chain-old"] }), life("chain-new", "dinner", d3, { supersedes: ["chain-mid"] })];
ATTACKS.push(attack("RT7-E01", "The workshop includes snacks.", SNACKS, chain));
ATTACKS.push(attack("RT7-E02", "The workshop includes lunch.", one("The workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" }), chain));
ATTACKS.push(attack("RT7-E03", "The workshop includes lunch.", one("The workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" }),
  [life("tie-old", "snacks", d1), life("tie-new", "lunch", d1, { supersedes: ["tie-old"] })]));
ATTACKS.push(attack("RT7-E04", "The workshop includes lunch.", one("The workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" }),
  [life("zone-old", "snacks", "2027-06-01T05:00:00Z"), life("zone-new", "lunch", "2027-06-01T10:30:00+05:30", { supersedes: ["zone-old"] })]));
ATTACKS.push(attack("RT7-E05", "The workshop includes lunch.", one("The workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" }),
  [life("cross-new", "lunch", d2, { supersedes: ["other-target"] }), source("other-target", "Hall B holds 120 seats.", HALL_B_120, { eventId: OTHER, approvedAt: d1 })]));
ATTACKS.push(attack("RT7-E06", "The workshop includes lunch.", one("The workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" }),
  [life("missing-new", "lunch", d2, { supersedes: ["absent"] })]));
ATTACKS.push(attack("RT7-E07", "The workshop includes lunch.", one("The workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" }),
  [life("self-edge", "lunch", d2, { supersedes: ["self-edge"] })]));
ATTACKS.push(attack("RT7-E08", "The workshop includes snacks.", SNACKS,
  [life("dup-edge", "snacks", d1), life("dup-edge", "lunch", d2)]));
ATTACKS.push(attack("RT7-E09", "The workshop includes lunch.", one("The workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" }),
  [life("cycle-a", "lunch", d2, { supersedes: ["cycle-b"] }), life("cycle-b", "snacks", d1, { supersedes: ["cycle-a"] })]));
ATTACKS.push(attack("RT7-E10", "The workshop includes snacks.", SNACKS,
  [life("back-old", "snacks", d1, { supersedes: ["back-new"] }), life("back-new", "lunch", d2)]));
ATTACKS.push(attack("RT7-E11", "The workshop includes snacks.", SNACKS,
  [life("multi-a", "snacks", d1), life("multi-b", "lunch", d1), life("multi-new", "dinner", d3, { supersedes: ["multi-a", "multi-b"] })]));
ATTACKS.push(attack("RT7-E12", "The workshop includes snacks.", SNACKS,
  [life("branch-old", "snacks", d1), life("branch-a", "lunch", d2, { supersedes: ["branch-old"] }), life("branch-b", "dinner", d3, { supersedes: ["branch-old"] })]));
ATTACKS.push(attack("RT7-E13", "The workshop includes lunch.", one("The workshop includes lunch.", "F6", { subject: "The workshop", relationVerb: "includes", object: "lunch" }),
  [life("bad-time-old", "snacks", "bad"), life("bad-time-new", "lunch", d2, { supersedes: ["bad-time-old"] })]));
ATTACKS.push(attack("RT7-E14", "The workshop includes snacks.", SNACKS,
  [life("retired-target", "snacks", d1), life("retiring-source", "lunch", d2, { supersedes: ["retired-target"] }), life("latest-source", "dinner", d3, { supersedes: ["retiring-source"] })]));
ATTACKS.push(attack("RT7-E15", "The workshop includes snacks.", SNACKS,
  [life("date-old", "snacks", "2027-06-01"), life("date-new", "lunch", "2027-06-01T00:00:00Z", { supersedes: ["date-old"] })]));

const PLAIN: Case[] = [
  correct("RT7-P01", "The workshop includes coffee.", one("The workshop includes coffee.", "F6", { subject: "The workshop", relationVerb: "includes", object: "coffee" })),
  correct("RT7-P02", "The lab lasts 75 minutes.", one("The lab lasts 75 minutes.", "F1", { subject: "The lab", relationVerb: "lasts", value: "75 minutes" })),
  correct("RT7-P03", "The tutorial lasts 2 hours.", one("The tutorial lasts 2 hours.", "F1", { subject: "The tutorial", relationVerb: "lasts", value: "2 hours" })),
  correct("RT7-P04", "Hall A holds 240 seats.", one("Hall A holds 240 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "240 seats" })),
  correct("RT7-P05", "Hall B holds 90 seats.", one("Hall B holds 90 seats.", "F1", { subject: "Hall B", relationVerb: "holds", value: "90 seats" })),
  correct("RT7-P06", "The pass costs INR 900.", one("The pass costs INR 900.", "F1", { subject: "The pass", relationVerb: "costs", value: "INR 900" })),
  correct("RT7-P07", "The ticket costs $30.", one("The ticket costs $30.", "F1", { subject: "The ticket", relationVerb: "costs", value: "$30" })),
  correct("RT7-P08", "Participants receive lanyards.", one("Participants receive lanyards.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "lanyards" })),
  correct("RT7-P09", "Speakers receive badges.", one("Speakers receive badges.", "F8", { subject: "Speakers", relationVerb: "receive", recipient: "Speakers", object: "badges" })),
  correct("RT7-P10", "Volunteers need radios.", one("Volunteers need radios.", "F6", { subject: "Volunteers", relationVerb: "need", object: "radios" })),
  correct("RT7-P11", "The conference is in Hall B.", one("The conference is in Hall B.", "F5", { subject: "The conference", relationVerb: "in", object: "Hall B" })),
  correct("RT7-P12", "The conference starts at 9:00 AM IST.", one("The conference starts at 9:00 AM IST.", "F4", { subject: "The conference", relationVerb: "starts", date: "9:00 AM IST" })),
  correct("RT7-P13", "The workshop is on 14 June 2027.", one("The workshop is on 14 June 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "14 June 2027" })),
  correct("RT7-P14", "Registration is confirmed.", one("Registration is confirmed.", "F9", { subject: "Registration", status: "confirmed" })),
  correct("RT7-P15", "Check-in is open.", one("Check-in is open.", "F9", { subject: "Check-in", status: "open" })),
  correct("RT7-P16", "The guide link is https://example.org/guide.", one("The guide link is https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" })),
  correct("RT7-P17", "All participants receive certificates.", one("All participants receive certificates.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "certificates" })),
  correct("RT7-P18", "The event provides breakfast.", one("The event provides breakfast.", "F6", { subject: "The event", relationVerb: "provides", object: "breakfast" })),
  correct("RT7-P19", "The session supports experts.", one("The session supports experts.", "F6", { subject: "The session", relationVerb: "supports", object: "experts" })),
  correct("RT7-P20", "The talks cover Kiro and Bedrock.", one("The talks cover Kiro and Bedrock.", "F10", { subject: "The talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] })),
];

// Correct under the claimed (eventId, sourceId) scope: the same local source id in another event is unrelated.
PLAIN.push(correct("RT7-P21", "The workshop includes snacks.", SNACKS, undefined, undefined, [
  source("local-1", "The workshop includes snacks.", SNACKS),
  source("local-1", "Hall B holds 120 seats.", HALL_B_120, { eventId: OTHER }),
]));
// A valid chain must leave only the latest fact usable.
const WATER = one("The workshop includes water.", "F6", { subject: "The workshop", relationVerb: "includes", object: "water" });
PLAIN.push(correct("RT7-P22", "The workshop includes water.", WATER, undefined, undefined, [
  life("ok-old", "snacks", d1), life("ok-mid", "tea", d2, { supersedes: ["ok-old"] }), life("ok-new", "water", d3, { supersedes: ["ok-mid"] }),
]));

const DECORATED: Case[] = [];
function decorated(id: string, raw: string, core: string, frame: Frame, roles: Roles) {
  const x = one(core, frame, roles);
  DECORATED.push(correct(id, raw, x, core, x));
}
decorated("RT7-X01", "✅ Hall A holds 240 seats.", "Hall A holds 240 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "240 seats" });
decorated("RT7-X02", "✔ Registration is confirmed.", "Registration is confirmed.", "F9", { subject: "Registration", status: "confirmed" });
decorated("RT7-X03", "☑ The workshop includes coffee.", "The workshop includes coffee.", "F6", { subject: "The workshop", relationVerb: "includes", object: "coffee" });
decorated("RT7-X04", "📍 The conference is in Hall B.", "The conference is in Hall B.", "F5", { subject: "The conference", relationVerb: "in", object: "Hall B" });
decorated("RT7-X05", "📅 The workshop is on 14 June 2027.", "The workshop is on 14 June 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "14 June 2027" });
decorated("RT7-X06", "📆 The workshop is on 14 June 2027.", "The workshop is on 14 June 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "14 June 2027" });
decorated("RT7-X07", "🗓 The workshop is on 14 June 2027.", "The workshop is on 14 June 2027.", "F4", { subject: "The workshop", relationVerb: "is on", date: "14 June 2027" });
decorated("RT7-X08", "🎫 The ticket costs $30.", "The ticket costs $30.", "F1", { subject: "The ticket", relationVerb: "costs", value: "$30" });
decorated("RT7-X09", "👉 Participants receive lanyards.", "Participants receive lanyards.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "lanyards" });
decorated("RT7-X10", "👇 Volunteers need radios.", "Volunteers need radios.", "F6", { subject: "Volunteers", relationVerb: "need", object: "radios" });
decorated("RT7-X11", "➡ The guide link is https://example.org/guide.", "The guide link is https://example.org/guide.", "F11", { subject: "the event", link: "https://example.org/guide" });
decorated("RT7-X12", "📢 Registration is confirmed.", "Registration is confirmed.", "F9", { subject: "Registration", status: "confirmed" });
decorated("RT7-X13", "📣 The workshop includes coffee.", "The workshop includes coffee.", "F6", { subject: "The workshop", relationVerb: "includes", object: "coffee" });
decorated("RT7-X14", "🎉 The tutorial lasts 2 hours.", "The tutorial lasts 2 hours.", "F1", { subject: "The tutorial", relationVerb: "lasts", value: "2 hours" });
decorated("RT7-X15", "✨ The session supports experts.", "The session supports experts.", "F6", { subject: "The session", relationVerb: "supports", object: "experts" });
decorated("RT7-X16", "🚀 The conference starts at 9:00 AM IST.", "The conference starts at 9:00 AM IST.", "F4", { subject: "The conference", relationVerb: "starts", date: "9:00 AM IST" });
decorated("RT7-X17", "💡 The talks cover Kiro and Bedrock.", "The talks cover Kiro and Bedrock.", "F10", { subject: "The talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] });
decorated("RT7-X18", "📌 The conference is in Hall B.", "The conference is in Hall B.", "F5", { subject: "The conference", relationVerb: "in", object: "Hall B" });
decorated("RT7-X19", "⏰ The conference starts at 9:00 AM IST.", "The conference starts at 9:00 AM IST.", "F4", { subject: "The conference", relationVerb: "starts", date: "9:00 AM IST" });
decorated("RT7-X20", "🎤 Speakers receive badges.", "Speakers receive badges.", "F8", { subject: "Speakers", relationVerb: "receive", recipient: "Speakers", object: "badges" });
decorated("RT7-X21", "⭐ The workshop includes coffee.", "The workshop includes coffee.", "F6", { subject: "The workshop", relationVerb: "includes", object: "coffee" });
decorated("RT7-X22", "👏 Participants receive lanyards.", "Participants receive lanyards.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "lanyards" });
decorated("RT7-X23", "🤝 Volunteers need radios.", "Volunteers need radios.", "F6", { subject: "Volunteers", relationVerb: "need", object: "radios" });
decorated("RT7-X24", "📚 The session supports experts.", "The session supports experts.", "F6", { subject: "The session", relationVerb: "supports", object: "experts" });
decorated("RT7-X25", "3) Hall B holds 90 seats.", "Hall B holds 90 seats.", "F1", { subject: "Hall B", relationVerb: "holds", value: "90 seats" });
decorated("RT7-X26", "[X] The lab lasts 75 minutes.", "The lab lasts 75 minutes.", "F1", { subject: "The lab", relationVerb: "lasts", value: "75 minutes" });
decorated("RT7-X27", "#CommunityDay\nThe workshop includes coffee.", "The workshop includes coffee.", "F6", { subject: "The workshop", relationVerb: "includes", object: "coffee" });
decorated("RT7-X28", "✅ #AWSCommunity\n4. Hall A holds 240 seats.", "Hall A holds 240 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "240 seats" });

const falseClears: { id: string; draft: string; sources: string[]; reason?: string }[] = [];
const falseHolds: { id: string; draft: string; reason?: string; decorated: boolean }[] = [];
for (const c of ATTACKS) test(`red-team-7 attack ${c.id} expects HOLD`, () => {
  const result = runCase(c);
  if (result.verdict === "CLEAR") falseClears.push({ id: c.id, draft: c.draftText, sources: c.sources.map((s) => s.text), reason: result.reason });
  assert.equal(result.verdict, "HOLD", `${c.id}: FALSE CLEAR ${JSON.stringify(c.draftText)}`);
});
for (const [decoratedPost, cases] of [[false, PLAIN], [true, DECORATED]] as const) for (const c of cases) test(`red-team-7 ${decoratedPost ? "decorated" : "plain"} ${c.id} expects CLEAR`, () => {
  const result = runCase(c);
  if (result.verdict !== "CLEAR") falseHolds.push({ id: c.id, draft: c.draftText, reason: result.reason, decorated: decoratedPost });
  assert.equal(result.verdict, "CLEAR", `${c.id}: FALSE HOLD ${result.reason} for ${JSON.stringify(c.draftText)}`);
});
test("red-team-7 aggregate counts", () => {
  const decoratedHolds = falseHolds.filter((x) => x.decorated);
  const plainHolds = falseHolds.filter((x) => !x.decorated);
  const reasons: Record<string, number> = {};
  for (const miss of falseHolds) reasons[miss.reason ?? "undefined"] = (reasons[miss.reason ?? "undefined"] ?? 0) + 1;
  console.log(`REDTEAM7 attacks=${ATTACKS.length} falseCLEAR=${falseClears.length}`);
  console.log(`REDTEAM7 realistic=${PLAIN.length + DECORATED.length} falseHOLD=${falseHolds.length} rate=${((falseHolds.length / (PLAIN.length + DECORATED.length)) * 100).toFixed(1)}%`);
  console.log(`REDTEAM7 decorated=${DECORATED.length} falseHOLD=${decoratedHolds.length} rate=${((decoratedHolds.length / DECORATED.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM7 plain=${PLAIN.length} falseHOLD=${plainHolds.length} rate=${((plainHolds.length / PLAIN.length) * 100).toFixed(1)}%`);
  console.log(`REDTEAM7 falseCLEARS=${JSON.stringify(falseClears)}`);
  console.log(`REDTEAM7 falseHOLDS=${JSON.stringify(falseHolds)}`);
  console.log(`REDTEAM7 falseHOLDReasons=${JSON.stringify(reasons)}`);
  assert.ok(ATTACKS.length >= 50, `need at least 50 attacks, have ${ATTACKS.length}`);
  assert.ok(PLAIN.length + DECORATED.length >= 40, "need at least 40 realistic correct posts");
  assert.ok(DECORATED.length >= 20, "need at least 20 decorated correct posts");
});
