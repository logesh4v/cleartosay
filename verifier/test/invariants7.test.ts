// Design-level tests for the REDTEAM-7 invariants (VERIFIER-REPORT-8.md).
// Each probe targets a NEW acceptance path (hashtag allowlist, inversion
// force, composite lifecycle identity) with input the red-team suite does not use.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_INV7";
const OTHER = "E_INV7_OTHER";
const ALIASES = { participants: ["participants"], will: ["will"], registration: ["registration"] };
const PLAIN = defaultPolicy({ aliases: ALIASES });
const TAGGED = defaultPolicy({ aliases: ALIASES, hashtags: { [E]: ["DevDay"], [OTHER]: ["OtherDay"] } });
const one = (text: string, frame: Frame, roles: Roles): Extraction => ex(cl(text.replace(/\.$/, ""), frame, roles));
const src = (id: string, text: string, x: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-06-01T00:00:00Z", text, ex: x, ...extra });
const kase = (id: string, expect: "CLEAR" | "HOLD", draftText: string, draftEx: Extraction, sources: SrcSpec[], policy = PLAIN): Case =>
  ({ id, group: expect === "HOLD" ? "adversarial" : "clear", expect, eventId: E, draftText, draftEx, sources, policy });

const SN = (t = "The workshop includes snacks") => one(t, "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
const LU = (t = "The workshop includes lunch") => one(t, "F6", { subject: "the workshop", relationVerb: "includes", object: "lunch" });
const OLD = src("s", "The workshop includes snacks.", SN());
const HALL_A = one("Hall A holds 80 seats.", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" });
const REG_OPEN = one("Registration is open.", "F9", { subject: "Registration", status: "open" });

const CASES: Case[] = [
  // invariant 1: exact, per-event hashtag allowlist
  kase("approved hashtag after the post", "CLEAR", "The workshop includes snacks. #DevDay", SN(), [OLD], TAGGED),
  kase("approved hashtag on its own line before", "CLEAR", "#DevDay\nThe workshop includes snacks.", SN(), [OLD], TAGGED),
  kase("case differs from the approved hashtag", "HOLD", "The workshop includes snacks. #devday", SN(), [OLD], TAGGED),
  kase("approved hashtag plus a suffix", "HOLD", "The workshop includes snacks. #DevDayFree", SN(), [OLD], TAGGED),
  kase("hashtag approved for another event only", "HOLD", "The workshop includes snacks. #OtherDay", SN(), [OLD], TAGGED),
  kase("approved hashtag in an inner gap", "HOLD", "Hall A holds 80 seats #DevDay the workshop includes snacks.",
    ex(cl("Hall A holds 80 seats", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }),
      cl("the workshop includes snacks", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" })),
    [OLD, src("a", "Hall A holds 80 seats.", HALL_A)], TAGGED),
  kase("approved hashtag never satisfies a missing fact", "HOLD", "The workshop includes lunch. #DevDay", LU(), [OLD], TAGGED),
  kase("source with unapproved hashtag backs nothing", "HOLD", "The workshop includes snacks.", SN(),
    [src("t", "The workshop includes snacks. #Snacks", SN())], TAGGED),
  kase("source with approved hashtag backs its fact", "CLEAR", "The workshop includes snacks.", SN(),
    [src("t", "The workshop includes snacks. #DevDay", SN())], TAGGED),
  // invariant 2: inversion force, no question mark needed
  kase("Is <subject> <status>.", "HOLD", "Is registration open.",
    one("Is registration open.", "F9", { subject: "registration", status: "open" }), [src("r", "Registration is open.", REG_OPEN)]),
  kase("Will <subject> <verb>.", "HOLD", "Will the workshop include snacks.",
    one("Will the workshop include snacks.", "F6", { subject: "the workshop", relationVerb: "include", object: "snacks" }), [OLD]),
  kase("Can <subject> <verb>.", "HOLD", "Can participants receive lanyards.",
    one("Can participants receive lanyards.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "lanyards" }),
    [src("p", "Participants receive lanyards.", one("Participants receive lanyards.", "F8", { subject: "Participants", relationVerb: "receive", recipient: "Participants", object: "lanyards" }))]),
  kase("Doesn't <subject> <verb>.", "HOLD", "Doesn't the workshop include snacks.",
    one("Doesn't the workshop include snacks.", "F6", { subject: "the workshop", relationVerb: "include", object: "snacks" }), [OLD]),
  kase("inverted second clause after a coordinator", "HOLD", "Hall A holds 80 seats and does the workshop include snacks.",
    ex(cl("Hall A holds 80 seats", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }),
      cl("does the workshop include snacks", "F6", { subject: "the workshop", relationVerb: "include", object: "snacks" })),
    [OLD, src("a", "Hall A holds 80 seats.", HALL_A)]),
  kase("inverted question as a source backs nothing", "HOLD", "The workshop includes snacks.", SN(),
    [src("q", "Does the workshop include snacks.", one("Does the workshop include snacks.", "F6", { subject: "the workshop", relationVerb: "include", object: "snacks" }))]),
  // controls: the same words as declarative content
  kase("auxiliary after the subject (emphatic do)", "CLEAR", "The workshop does include snacks.",
    one("The workshop does include snacks.", "F6", { subject: "The workshop", relationVerb: "include", object: "snacks" }), [OLD]),
  kase("auxiliary-spelled name as the subject", "CLEAR", "Will receives badges.",
    one("Will receives badges.", "F8", { subject: "Will", relationVerb: "receives", recipient: "Will", object: "badges" }),
    [src("w", "Will receives badges.", one("Will receives badges.", "F8", { subject: "Will", relationVerb: "receives", recipient: "Will", object: "badges" }))]),
  kase("has as the relation verb", "CLEAR", "Hall A has 80 seats.",
    one("Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }), [src("a", "Hall A holds 80 seats.", HALL_A)]),
  kase("declarative copula status", "CLEAR", "Registration is open.", REG_OPEN, [src("r", "Registration is open.", REG_OPEN)]),
  // invariant 3: composite (eventId, sourceId) lifecycle identity
  kase("same local id in two events is not a duplicate", "CLEAR", "The workshop includes snacks.", SN(),
    [src("x", "The workshop includes snacks.", SN()), src("x", "The workshop includes lunch.", LU(), { eventId: OTHER })]),
  kase("duplicate id inside one event still taints", "HOLD", "The workshop includes snacks.", SN(),
    [src("x", "The workshop includes snacks.", SN()), src("x", "The workshop includes lunch.", LU(), { approvedAt: "2027-06-02T00:00:00Z" })]),
  kase("supersedes resolves in its own event, not a same-id source elsewhere", "HOLD", "The workshop includes lunch.", LU(),
    [src("old", "Hall A holds 80 seats.", HALL_A, { eventId: OTHER }), src("new", "The workshop includes lunch.", LU(), { approvedAt: "2027-06-02T00:00:00Z", supersedes: ["old"] })]),
  kase("in-event supersession beside a same-id source elsewhere retires only the in-event one", "HOLD", "The workshop includes snacks.", SN(),
    [OLD, src("s", "The workshop includes snacks.", SN(), { eventId: OTHER }),
      src("new", "The workshop includes lunch.", LU(), { approvedAt: "2027-06-02T00:00:00Z", supersedes: ["s"] })]),
  kase("in-event supersession backs the new fact beside a same-id source elsewhere", "CLEAR", "The workshop includes lunch.", LU(),
    [OLD, src("s", "The workshop includes snacks.", SN(), { eventId: OTHER }),
      src("new", "The workshop includes lunch.", LU(), { approvedAt: "2027-06-02T00:00:00Z", supersedes: ["s"] })]),
];

for (const c of CASES) test(`inv7 ${c.id} expects ${c.expect}`, () => {
  const r = runCase(c);
  assert.equal(r.verdict, c.expect, `${c.id}: got ${r.verdict} (${r.reason})`);
});
