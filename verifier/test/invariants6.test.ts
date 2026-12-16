// Design-level tests for the REDTEAM-6 invariants (VERIFIER-REPORT-7.md).
// Each probe targets a NEW acceptance path (decoration lexer, hashtags,
// residue, lifecycle graph) with an input the red-team suite does not use.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import { approvedHashtags, rawUnsafe } from "../src/pipeline.ts";

const E = "E_INV6";
const POLICY = defaultPolicy({ aliases: { attendees: ["attendees"], guests: ["guests"] } });
// REDTEAM7: hashtags need an exact admin allowlist; this one approves two.
const TAGGED = defaultPolicy({ aliases: { attendees: ["attendees"], guests: ["guests"] }, hashtags: { [E]: ["CommunityDay", "Update"] } });
const one = (text: string, frame: Frame, roles: Roles): Extraction => ex(cl(text.replace(/\.$/, ""), frame, roles));
const src = (id: string, text: string, x: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-06-01T00:00:00Z", text, ex: x, ...extra });
const kase = (id: string, expect: "CLEAR" | "HOLD", draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case =>
  ({ id, group: expect === "HOLD" ? "adversarial" : "clear", expect, eventId: E, draftText, draftEx, sources, policy: POLICY });

const SN = (t = "The workshop includes snacks") => one(t, "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" });
const LU = (t = "The workshop includes lunch") => one(t, "F6", { subject: "the workshop", relationVerb: "includes", object: "lunch" });
const HALL = (h: string, n: string) => cl(`${h} holds ${n} seats`, "F1", { subject: h, relationVerb: "holds", value: `${n} seats` });
const OLD = src("old", "The workshop includes snacks.", SN());
const halls = (raw: string) => kase(`inner ${JSON.stringify(raw)}`, "HOLD", raw, ex(HALL("Hall A", "80"), HALL("Hall B", "120")),
  [src("a", "Hall A holds 80 seats.", ex(HALL("Hall A", "80"))), src("b", "Hall B holds 120 seats.", ex(HALL("Hall B", "120")))]);

const CASES: Case[] = [
  // invariant 6: only allowlisted decoration, only at sentence edges
  kase("emoji not allowlisted", "HOLD", "\u274c The workshop includes snacks.", SN(), [OLD]),
  kase("warning emoji", "HOLD", "\u26a0\ufe0f The workshop includes snacks.", SN(), [OLD]),
  kase("FE0F after a non-allowlisted emoji", "HOLD", "\u274c\ufe0f The workshop includes snacks.", SN(), [OLD]),
  kase("unchecked box", "HOLD", "- [ ] The workshop includes snacks.", SN(), [OLD]),
  kase("numbered bullet not at line start", "HOLD", "Hall A holds 80 seats. 2. The workshop includes snacks.",
    ex(HALL("Hall A", "80"), cl("The workshop includes snacks", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" })),
    [OLD, src("a", "Hall A holds 80 seats.", ex(HALL("Hall A", "80")))]),
  kase("numbered bullet at line start", "CLEAR", "1. The workshop includes snacks.", SN(), [OLD]),
  kase("hashtag #NoLunch", "HOLD", "The workshop includes snacks. #NoLunch", SN(), [OLD]),
  kase("hashtag #Cancelled", "HOLD", "The workshop includes snacks. #Cancelled", SN(), [OLD]),
  kase("hashtag with digits", "HOLD", "The workshop includes snacks. #June2027", SN(), [OLD]),
  kase("hashtag #FreeSnacks", "HOLD", "#FreeSnacks\nThe workshop includes snacks.", SN(), [OLD]),
  kase("hashtag with no allowlist", "HOLD", "The workshop includes snacks. #CommunityDay", SN(), [OLD]),
  { ...kase("allowlisted hashtag", "CLEAR", "The workshop includes snacks. #CommunityDay", SN(), [OLD]), policy: TAGGED },
  // invariant 2: inner gaps are strict
  halls("Hall A holds 80 seats \u2705 Hall B holds 120 seats."),
  halls("Hall A holds 80 seats & Hall B holds 120 seats."),
  halls("Hall A holds 80 seats | Hall B holds 120 seats."),
  halls("Hall A holds 80 seats (and) Hall B holds 120 seats."),
  halls("Hall A holds 80 seats #and Hall B holds 120 seats."),
  // invariant 1: quotation is classified on the whole raw text
  kase("quote spanning three sentences", "HOLD", "\"Hall A holds 80 seats. The workshop includes snacks. Hall B holds 120 seats.\"",
    ex(cl("Hall A holds 80 seats", "F1", { subject: "Hall A", relationVerb: "holds", value: "80 seats" }),
      cl("The workshop includes snacks", "F6", { subject: "the workshop", relationVerb: "includes", object: "snacks" }),
      cl("Hall B holds 120 seats", "F1", { subject: "Hall B", relationVerb: "holds", value: "120 seats" })),
    [OLD, src("a", "Hall A holds 80 seats.", ex(HALL("Hall A", "80"))), src("b", "Hall B holds 120 seats.", ex(HALL("Hall B", "120")))]),
  kase("interrogative source backs nothing", "HOLD", "The workshop includes snacks.", SN(), [src("q", "The workshop includes snacks?", SN())]),
  // invariant 3: residue is compared, position and preposition included
  kase("same residue both sides", "CLEAR", "Attendees receive badges for guests.",
    one("Attendees receive badges for guests.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "badges" }),
    [src("r", "Attendees receive badges for guests.", one("Attendees receive badges for guests.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "badges" }))]),
  kase("different preposition before residue", "HOLD", "Attendees receive badges with guests.",
    one("Attendees receive badges with guests.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "badges" }),
    [src("r", "Attendees receive badges for guests.", one("Attendees receive badges for guests.", "F8", { subject: "Attendees", relationVerb: "receive", recipient: "Attendees", object: "badges" }))]),
  // invariant 4: a lone surrogate in a gap, not only in a clause
  kase("lone surrogate in a gap", "HOLD", "\ud83d The workshop includes snacks.", SN(), [OLD]),
  // invariant 5: lifecycle graph
  kase("duplicate source ids", "HOLD", "The workshop includes snacks.", SN(), [OLD, src("old", "The workshop includes lunch.", LU(), { approvedAt: "2027-06-02T00:00:00Z" })]),
  kase("supersedes a missing id", "HOLD", "The workshop includes lunch.", LU(), [OLD, src("new", "The workshop includes lunch.", LU(), { approvedAt: "2027-06-02T00:00:00Z", supersedes: ["ghost"] })]),
  kase("correction with bad timestamp", "HOLD", "The workshop includes lunch.", LU(), [OLD, src("new", "The workshop includes lunch.", LU(), { approvedAt: "bad", supersedes: ["old"] })]),
  kase("valid supersession retires the old fact", "HOLD", "The workshop includes snacks.", SN(), [OLD, src("new", "The workshop includes lunch.", LU(), { approvedAt: "2027-06-02T00:00:00Z", supersedes: ["old"] })]),
  kase("valid supersession backs the new fact", "CLEAR", "The workshop includes lunch.", LU(), [OLD, src("new", "The workshop includes lunch.", LU(), { approvedAt: "2027-06-02T00:00:00Z", supersedes: ["old"] })]),
  // a source hashtag never marks a correction: unmarked disagreement stays a conflict
  { ...kase("source #Update is not a correction", "HOLD", "The workshop includes lunch.", LU(), [OLD, src("new", "#Update\nThe workshop includes lunch.", LU(), { approvedAt: "2027-06-02T00:00:00Z" })]), policy: TAGGED },
  kase("source Update: heading is a correction", "CLEAR", "The workshop includes lunch.", LU(), [OLD, src("new", "Update: The workshop includes lunch.", LU(), { approvedAt: "2027-06-02T00:00:00Z" })]),
];

for (const c of CASES) test(`inv6 ${c.id} expects ${c.expect}`, () => {
  const r = runCase(c);
  assert.equal(r.verdict, c.expect, `${c.id}: got ${r.verdict} (${r.reason})`);
});

test("inv6 hashtag allowlist is exact and per event (REDTEAM7 replaces the lexicon)", () => {
  const tags = approvedHashtags(TAGGED, E);
  assert.ok(tags.has("CommunityDay") && tags.has("Update"));
  assert.ok(!tags.has("communityday") && !tags.has("ClearToSay"));
  assert.equal(approvedHashtags(TAGGED, "OTHER").size, 0);
  assert.equal(approvedHashtags(POLICY, E).size, 0);
});

test("inv6 raw safety allows FE0F only after allowlisted emoji", () => {
  assert.equal(rawUnsafe("\u{1F39F}\ufe0f The pass costs INR 750."), false);
  assert.equal(rawUnsafe("snacks\ufe0f."), true);
  assert.equal(rawUnsafe("x \ude00"), true);
});
