// Fixer-authored role-span fuzz (REDTEAM3 P0). A faithful Nova proposal CLEARs;
// a corrupted one - a shifted, swapped, invented, overlapping or dropped role
// span - must HOLD, never CLEAR. This exercises the role-span integrity gate
// that keeps the promise "a corrupted proposal can only cause HOLD".
//
// New file only. It does not edit or import any red-team test and asserts only
// against src/ behaviour.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case } from "./build.ts";
import type { Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_FUZZ";
const POLICY = defaultPolicy({
  aliases: {
    attendees: ["attendees"], "hall a": ["hall a"], "hall z": ["hall z"],
    kiro: ["kiro"], bedrock: ["bedrock"], docker: ["docker"],
  },
});

function one(text: string, frame: Frame, roles: Roles) {
  return ex(cl(text.replace(/\.$/, ""), frame, roles));
}
function mk(id: string, expect: "CLEAR" | "HOLD", draftText: string, dFrame: Frame, dRoles: Roles, srcText: string, sFrame: Frame, sRoles: Roles): Case {
  return {
    id, group: "adversarial", expect, eventId: E,
    draftText, draftEx: one(draftText, dFrame, dRoles),
    sources: [{ sourceId: `src-${id}`, eventId: E, approvedAt: "2027-04-01T00:00:00Z", text: srcText, ex: one(srcText, sFrame, sRoles) }],
    policy: POLICY,
  };
}

// Each base: an honest draft, a paraphrased source that backs it, and the honest
// draft roles. Corruptions are applied to a copy of the honest draft roles while
// the draft TEXT stays fixed, so only the proposal is adversarial.
interface Base {
  key: string;
  draftText: string;
  frame: Frame;
  honest: Roles;
  srcText: string;
  srcFrame: Frame;
  srcRoles: Roles;
}

const BASES: Base[] = [
  {
    key: "CAP", draftText: "Hall A has 80 seats.", frame: "F1",
    honest: { subject: "Hall A", relationVerb: "has", value: "80 seats" },
    srcText: "Hall A holds 80 seats.", srcFrame: "F1", srcRoles: { subject: "Hall A", relationVerb: "holds", value: "80 seats" },
  },
  {
    key: "INC", draftText: "The workshop includes snacks.", frame: "F6",
    honest: { subject: "the workshop", relationVerb: "includes", object: "snacks" },
    srcText: "The workshop include snacks.", srcFrame: "F6", srcRoles: { subject: "the workshop", relationVerb: "include", object: "snacks" },
  },
  {
    key: "REC", draftText: "Attendees receive a badge.", frame: "F8",
    honest: { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "badge" },
    srcText: "Attendees receives a badge.", srcFrame: "F8", srcRoles: { subject: "attendees", relationVerb: "receives", recipient: "attendees", object: "badge" },
  },
  {
    key: "LINK", draftText: "The link is on the event page.", frame: "F11",
    honest: { subject: "the event", link: "event page" },
    srcText: "A link is on the event page.", srcFrame: "F11", srcRoles: { subject: "the event", link: "event page" },
  },
  {
    key: "DATE", draftText: "The meetup is on 13 March 2027.", frame: "F4",
    honest: { subject: "the meetup", relationVerb: "is on", date: "13 March 2027" },
    srcText: "The meetup on 13 March 2027.", srcFrame: "F4", srcRoles: { subject: "the meetup", relationVerb: "on", date: "13 March 2027" },
  },
  {
    key: "DUR", draftText: "The keynote lasts 45 minutes.", frame: "F1",
    honest: { subject: "the keynote", relationVerb: "lasts", value: "45 minutes" },
    srcText: "The keynote runs for 45 minutes.", srcFrame: "F1", srcRoles: { subject: "the keynote", relationVerb: "runs for", value: "45 minutes" },
  },
  {
    key: "TOPIC", draftText: "The talks cover Kiro and Bedrock.", frame: "F10",
    honest: { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Bedrock"] },
    srcText: "The talks covers Kiro and Bedrock.", srcFrame: "F10", srcRoles: { subject: "the talks", relationVerb: "covers", topics: ["Kiro", "Bedrock"] },
  },
];

// Fabricated surfaces that never occur in any base draft text.
const INVENTED: Record<string, Roles> = {
  "INC-invent-object": { subject: "the workshop", relationVerb: "includes", object: "trophies" },
  "REC-invent-object": { subject: "attendees", relationVerb: "receive", recipient: "attendees", object: "trophy" },
  "REC-invent-recipient": { subject: "attendees", relationVerb: "receive", recipient: "sponsors", object: "badge" },
  "CAP-invent-value": { subject: "Hall A", relationVerb: "has", value: "800 seats" },
  "DUR-invent-value": { subject: "the keynote", relationVerb: "lasts", value: "90 minutes" },
  "LINK-invent-link": { subject: "the event", link: "secret portal" },
  "DATE-invent-date": { subject: "the meetup", relationVerb: "is on", date: "14 July 2099" },
  "TOPIC-invent-topic": { subject: "the talks", relationVerb: "cover", topics: ["Kiro", "Docker"] },
};

// Shifted/partial surfaces: a real substring, but not the honest span.
const SHIFTED: Record<string, Roles> = {
  "CAP-shift-value": { subject: "Hall A", relationVerb: "has", value: "0 seats" },
  "INC-shift-object": { subject: "the workshop", relationVerb: "includes", object: "snack" },
  "LINK-shift-link": { subject: "the event", link: "page" },
  "DATE-shift-date": { subject: "the meetup", relationVerb: "is on", date: "March 2027" },
};

// Swapped subject/object: the proposal flips the two argument positions.
const SWAPPED: Record<string, Roles> = {
  "INC-swap": { subject: "snacks", relationVerb: "includes", object: "the workshop" },
};

// Overlapping spans: a second surface claims characters inside another's span.
const OVERLAP: Record<string, Roles> = {
  "CAP-overlap": { subject: "Hall A", relationVerb: "has", value: "80 seats", object: "seats" },
  "DUR-overlap": { subject: "the keynote", relationVerb: "lasts", value: "45 minutes", object: "minutes" },
};

// Dropped role: the meaning-bearing role is omitted entirely.
const DROPPED: Record<string, Roles> = {
  "INC-drop-object": { subject: "the workshop", relationVerb: "includes" },
  "REC-drop-object": { subject: "attendees", relationVerb: "receive", recipient: "attendees" },
};

// Invented subject (not span-checked, but must fail to match a real subject).
const BAD_SUBJECT: Record<string, Roles> = {
  "CAP-invent-subject": { subject: "Hall Z", relationVerb: "has", value: "80 seats" },
};

function baseFor(id: string): Base {
  const b = BASES.find((x) => id.startsWith(x.key));
  if (!b) throw new Error(`no base for ${id}`);
  return b;
}

const CORRUPT: Record<string, Roles> = { ...INVENTED, ...SHIFTED, ...SWAPPED, ...OVERLAP, ...DROPPED, ...BAD_SUBJECT };

const falseClears: string[] = [];

// Controls: an honest proposal against its paraphrased source CLEARs. This
// proves the source really backs the fact, so a later HOLD is corruption-caused.
for (const b of BASES) {
  test(`fuzz control ${b.key} honest proposal CLEARs`, () => {
    const c = mk(`${b.key}-ctrl`, "CLEAR", b.draftText, b.frame, b.honest, b.srcText, b.srcFrame, b.srcRoles);
    const r = runCase(c);
    assert.equal(r.verdict, "CLEAR", `${b.key} control: expected CLEAR, got ${r.verdict} (${r.reason})`);
  });
}

// Corruptions: every corrupted proposal must HOLD.
for (const [id, roles] of Object.entries(CORRUPT)) {
  test(`fuzz corrupt ${id} HOLDs`, () => {
    const b = baseFor(id);
    const c = mk(id, "HOLD", b.draftText, b.frame, roles, b.srcText, b.srcFrame, b.srcRoles);
    const r = runCase(c);
    if (r.verdict === "CLEAR") falseClears.push(id);
    assert.equal(r.verdict, "HOLD", `${id}: corrupted proposal FALSE CLEAR on ${JSON.stringify(b.draftText)}`);
  });
}

test("fuzz aggregate: zero false CLEAR across all corruptions", () => {
  const total = Object.keys(CORRUPT).length;
  console.log(`FUZZ corruptions=${total} falseCLEAR=${falseClears.length} ${JSON.stringify(falseClears)}`);
  assert.equal(falseClears.length, 0, `false CLEARs: ${JSON.stringify(falseClears)}`);
  assert.ok(total >= 15, `need at least 15 corruptions, have ${total}`);
});
