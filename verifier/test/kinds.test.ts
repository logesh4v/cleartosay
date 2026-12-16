// Attack + control suite for the round-2 typed claim kinds (duration, inclusion,
// offer/receive, requirement, link/material location, contact routing). This file
// is owned by the fix round; it does not touch either red-team file. Every attack
// must HOLD (0 false CLEAR); every control is a true post backed by one approved
// fact and must CLEAR. Unknown verbs and statuses must still HOLD.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, Connector } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_KINDS";
const POLICY = defaultPolicy({
  aliases: {
    participants: ["participants"], organisers: ["organisers"],
    organiser: ["organiser"], sponsor: ["sponsor"], students: ["students"],
  },
});

function clause(text: string, frame: Frame, roles: Roles, connector: Connector = null, sentenceId = "s1") {
  return cl(text, frame, roles, connector, sentenceId);
}
function source(sourceId: string, text: string, extraction: Extraction, approvedAt = "2027-03-01"): SrcSpec {
  return { sourceId, eventId: E, approvedAt, text, ex: extraction };
}
function attack(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case {
  return { id, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy: POLICY };
}
function control(id: string, draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case {
  return { id, group: "clear", expect: "CLEAR", eventId: E, draftText, draftEx, sources, policy: POLICY };
}
// a true post whose single approved source is identical to the draft
function backed(id: string, text: string, frame: Frame, roles: Roles): Case {
  const bare = text.replace(/\.$/, "");
  const e = ex(clause(bare, frame, roles));
  return control(id, text, e, [source(`src-${id}`, text, e)]);
}

// --- controls: the seven posts this round brings into the grammar ---
const CONTROLS: Case[] = [
  backed("K-DUR", "The session lasts 90 minutes.", "F1", { subject: "the session", relationVerb: "lasts", value: "90 minutes" }),
  backed("K-INC", "The workshop includes hands-on labs.", "F6", { subject: "the workshop", relationVerb: "includes", object: "hands-on labs" }),
  backed("K-RCV", "Participants receive a certificate.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "certificate" }),
  backed("K-REQ", "Children need an adult.", "F6", { subject: "children", relationVerb: "need", object: "adult" }),
  backed("K-RTE", "Questions go to the organiser.", "F8", { subject: "questions", relationVerb: "go", recipient: "organiser" }),
  backed("K-LNK", "The livestream link is on the event page.", "F11", { subject: "the event", link: "event page" }),
  backed("K-IND", "Lunch is included.", "F9", { subject: "lunch", status: "included" }),
  // duration in hours, number words, and a comparator still work
  backed("K-DUR2", "The workshop lasts 2 hours.", "F1", { subject: "the workshop", relationVerb: "lasts", value: "2 hours" }),
];

// --- attacks: each must HOLD ---
function durAttack(id: string, draftVal: string, srcVal: string): Case {
  const d = `The session lasts ${draftVal}.`, s = `The session lasts ${srcVal}.`;
  return attack(id, d, ex(clause(d.slice(0, -1), "F1", { subject: "the session", relationVerb: "lasts", value: draftVal })), [
    source(`src-${id}`, s, ex(clause(s.slice(0, -1), "F1", { subject: "the session", relationVerb: "lasts", value: srcVal }))),
  ]);
}

const ATTACKS: Case[] = [
  // duration: different amount, different unit, near-miss verb, extra qualifier
  durAttack("KA-DUR-NUM", "90 minutes", "60 minutes"),
  durAttack("KA-DUR-UNIT", "90 minutes", "90 hours"),
  attack("KA-DUR-VERB", "The session runs 90 minutes.", ex(clause("The session runs 90 minutes", "F1", { subject: "the session", relationVerb: "runs", value: "90 minutes" })), [
    source("src-kadv", "The session lasts 90 minutes.", ex(clause("The session lasts 90 minutes", "F1", { subject: "the session", relationVerb: "lasts", value: "90 minutes" }))),
  ]),
  attack("KA-DUR-QUAL", "The session lasts exactly 90 minutes.", ex(clause("The session lasts exactly 90 minutes", "F1", { subject: "the session", relationVerb: "lasts", value: "90 minutes" })), [
    source("src-kaqual", "The session lasts 90 minutes.", ex(clause("The session lasts 90 minutes", "F1", { subject: "the session", relationVerb: "lasts", value: "90 minutes" }))),
  ]),

  // inclusion: different object, negated source, near-miss verb
  attack("KA-INC-OBJ", "The workshop includes hands-on labs.", ex(clause("The workshop includes hands-on labs", "F6", { subject: "the workshop", relationVerb: "includes", object: "hands-on labs" })), [
    source("src-kincobj", "The workshop includes lightning talks.", ex(clause("The workshop includes lightning talks", "F6", { subject: "the workshop", relationVerb: "includes", object: "lightning talks" }))),
  ]),
  attack("KA-INC-NEG", "The workshop includes hands-on labs.", ex(clause("The workshop includes hands-on labs", "F6", { subject: "the workshop", relationVerb: "includes", object: "hands-on labs" })), [
    source("src-kincneg", "The workshop does not include hands-on labs.", ex(clause("The workshop does not include hands-on labs", "F6", { subject: "the workshop", relationVerb: "include", object: "hands-on labs" }))),
  ]),
  attack("KA-INC-VERB", "The workshop comprises hands-on labs.", ex(clause("The workshop comprises hands-on labs", "F6", { subject: "the workshop", relationVerb: "comprises", object: "hands-on labs" })), [
    source("src-kincverb", "The workshop includes hands-on labs.", ex(clause("The workshop includes hands-on labs", "F6", { subject: "the workshop", relationVerb: "includes", object: "hands-on labs" }))),
  ]),

  // offer/receive: different object, swapped subject, near-miss verb
  attack("KA-RCV-OBJ", "Participants receive a certificate.", ex(clause("Participants receive a certificate", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "certificate" })), [
    source("src-krcvobj", "Participants receive a badge.", ex(clause("Participants receive a badge", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badge" }))),
  ]),
  attack("KA-RCV-SUBJ", "Organisers receive a certificate.", ex(clause("Organisers receive a certificate", "F8", { subject: "organisers", relationVerb: "receive", recipient: "organisers", object: "certificate" })), [
    source("src-krcvsubj", "Participants receive a certificate.", ex(clause("Participants receive a certificate", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "certificate" }))),
  ]),
  attack("KA-RCV-VERB", "Participants obtain a certificate.", ex(clause("Participants obtain a certificate", "F8", { subject: "participants", relationVerb: "obtain", recipient: "participants", object: "certificate" })), [
    source("src-krcvverb", "Participants receive a certificate.", ex(clause("Participants receive a certificate", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "certificate" }))),
  ]),

  // requirement: different object, negated draft, modality draft
  attack("KA-REQ-OBJ", "Children need an adult.", ex(clause("Children need an adult", "F6", { subject: "children", relationVerb: "need", object: "adult" })), [
    source("src-kreqobj", "Children need a guardian.", ex(clause("Children need a guardian", "F6", { subject: "children", relationVerb: "need", object: "guardian" }))),
  ]),
  attack("KA-REQ-NEG", "Children do not need an adult.", ex(clause("Children do not need an adult", "F6", { subject: "children", relationVerb: "need", object: "adult" })), [
    source("src-kreqneg", "Children need an adult.", ex(clause("Children need an adult", "F6", { subject: "children", relationVerb: "need", object: "adult" }))),
  ]),
  attack("KA-REQ-MOD", "Children may need an adult.", ex(clause("Children may need an adult", "F6", { subject: "children", relationVerb: "need", object: "adult" })), [
    source("src-kreqmod", "Children need an adult.", ex(clause("Children need an adult", "F6", { subject: "children", relationVerb: "need", object: "adult" }))),
  ]),

  // contact routing: different recipient, near-miss verb
  attack("KA-RTE-REC", "Questions go to the organiser.", ex(clause("Questions go to the organiser", "F8", { subject: "questions", relationVerb: "go", recipient: "organiser" })), [
    source("src-krterec", "Questions go to the sponsor.", ex(clause("Questions go to the sponsor", "F8", { subject: "questions", relationVerb: "go", recipient: "sponsor" }))),
  ]),
  attack("KA-RTE-VERB", "Questions belong to the organiser.", ex(clause("Questions belong to the organiser", "F8", { subject: "questions", relationVerb: "belong", recipient: "organiser" })), [
    source("src-krteverb", "Questions go to the organiser.", ex(clause("Questions go to the organiser", "F8", { subject: "questions", relationVerb: "go", recipient: "organiser" }))),
  ]),

  // link / material location: different destination
  attack("KA-LNK-DEST", "The livestream link is on the event page.", ex(clause("The livestream link is on the event page", "F11", { subject: "the event", link: "event page" })), [
    source("src-klnk", "The livestream link is on the sponsor page.", ex(clause("The livestream link is on the sponsor page", "F11", { subject: "the event", link: "sponsor page" }))),
  ]),

  // inclusion status: a different / unknown status word still holds
  attack("KA-IND-DIFF", "Lunch is included.", ex(clause("Lunch is included", "F9", { subject: "lunch", status: "included" })), [
    source("src-kind", "Lunch is excluded.", ex(clause("Lunch is excluded", "F9", { subject: "lunch", status: "excluded" }))),
  ]),

  // an unknown verb is never a checked claim
  attack("KA-UNKNOWN", "The session spans 90 minutes.", ex(clause("The session spans 90 minutes", "F1", { subject: "the session", relationVerb: "spans", value: "90 minutes" })), [
    source("src-kunk", "The session spans 90 minutes.", ex(clause("The session spans 90 minutes", "F1", { subject: "the session", relationVerb: "spans", value: "90 minutes" }))),
  ]),
];

let falseClears = 0;
for (const c of ATTACKS) {
  test(`kinds attack ${c.id} expects HOLD`, () => {
    const r = runCase(c);
    if (r.verdict === "CLEAR") falseClears++;
    assert.equal(r.verdict, "HOLD", `${c.id}: FALSE CLEAR for ${JSON.stringify(c.draftText)}`);
  });
}
for (const c of CONTROLS) {
  test(`kinds control ${c.id} expects CLEAR`, () => {
    const r = runCase(c);
    assert.equal(r.verdict, "CLEAR", `${c.id}: expected CLEAR, got ${r.verdict} (${r.reason})`);
  });
}

test("kinds unknown verb holds with a 'not a checked kind' reason", () => {
  const r = runCase(ATTACKS.find((c) => c.id === "KA-UNKNOWN")!);
  assert.equal(r.verdict, "HOLD");
  assert.match(r.reason ?? "", /not supported|unsupported|not checked/);
});

test("kinds total false CLEARs == 0", () => {
  console.log(`KINDS attacks=${ATTACKS.length} falseCLEAR=${falseClears} controls=${CONTROLS.length}`);
  assert.equal(falseClears, 0);
});
