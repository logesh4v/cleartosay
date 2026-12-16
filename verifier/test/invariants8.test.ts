// Design-level tests for the REDTEAM-8 invariants (VERIFIER-REPORT-9.md).
// Each probe targets one new rule with input the red-team suite does not use.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_INV8";
const ALIASES = { participants: ["participants"], entry: ["entry"], "hall a": ["hall a"] };
const TAGGED = defaultPolicy({ aliases: ALIASES, hashtags: { [E]: ["devday", "DevDay"] } });
const one = (text: string, frame: Frame, roles: Roles): Extraction => ex(cl(text.replace(/\.$/, ""), frame, roles));
const src = (id: string, text: string, x: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-06-01T00:00:00Z", text, ex: x, ...extra });
const kase = (id: string, expect: "CLEAR" | "HOLD", draftText: string, draftEx: Extraction, sources: SrcSpec[], policy = TAGGED): Case =>
  ({ id, group: expect === "HOLD" ? "adversarial" : "clear", expect, eventId: E, draftText, draftEx, sources, policy });

const HALL = one("Hall A has 80 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" });
const HALL_SRC = src("hall", "Hall A has 80 seats.", HALL);
const FREE = one("Entry is free.", "F9", { subject: "Entry", status: "free" });
const FREE_SRC = src("free", "Entry is free.", FREE);
const SN = one("The workshop includes snacks.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" });
const SN_SRC = src("sn", "The workshop includes snacks.", SN);
const LINK = (t: string, link: string) => one(t, "F11", { subject: "the event", link });

const CASES: Case[] = [
  // invariant 1: a hash sign inside a clause HOLDs, except inside a whole http(s) URL link
  kase("approved hashtag as a subject", "HOLD", "#devday has 80 seats.",
    one("#devday has 80 seats.", "F1", { subject: "#devday", relationVerb: "has", value: "80 seats" }),
    [src("t", "#devday has 80 seats.", one("#devday has 80 seats.", "F1", { subject: "#devday", relationVerb: "has", value: "80 seats" }))]),
  kase("full-width hash inside the object", "HOLD", "The workshop includes \uff03devday.",
    one("The workshop includes \uff03devday.", "F6", { subject: "The workshop", relationVerb: "includes", object: "\uff03devday" }),
    [src("t", "The workshop includes \uff03devday.", one("The workshop includes \uff03devday.", "F6", { subject: "The workshop", relationVerb: "includes", object: "\uff03devday" }))]),
  kase("hash in a non-URL link location", "HOLD", "The guide link is on page #devday.", LINK("The guide link is on page #devday.", "page #devday"),
    [src("t", "The guide link is on page #devday.", LINK("The guide link is on page #devday.", "page #devday"))]),
  kase("hash fragment inside a URL link stays allowed", "CLEAR", "The guide link is https://example.org/guide#day1.",
    LINK("The guide link is https://example.org/guide#day1.", "https://example.org/guide#day1"),
    [src("t", "The guide link is https://example.org/guide#day1.", LINK("The guide link is https://example.org/guide#day1.", "https://example.org/guide#day1"))]),

  // invariant 2: force from raw order, both sides
  kase("Had-inversion with the verb as relation", "HOLD", "Had Hall A 80 seats.",
    one("Had Hall A 80 seats.", "F1", { subject: "Hall A", relationVerb: "Had", value: "80 seats" }), [HALL_SRC]),
  kase("modal two tokens before the subject noun", "HOLD", "Now can all participants receive badges.",
    one("Now can all participants receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }),
    [src("b", "All participants can receive badges.", one("All participants can receive badges.", "F8", { subject: "participants", relationVerb: "receive", recipient: "participants", object: "badges" }))]),
  kase("interrogative implied-subject source backs nothing", "HOLD", "The guide link is https://example.org/guide.",
    LINK("The guide link is https://example.org/guide.", "https://example.org/guide"),
    [src("q", "Is the guide link https://example.org/guide.", LINK("Is the guide link https://example.org/guide.", "https://example.org/guide"))]),
  kase("plain subject-first declarative still clears", "CLEAR", "Hall A has 80 seats.", HALL, [HALL_SRC]),

  // invariant 3: tag questions after the final role
  kase("negative tag with a curly apostrophe", "HOLD", "Entry is free, isn\u2019t it.",
    one("Entry is free, isn\u2019t it.", "F9", { subject: "Entry", status: "free" }), [FREE_SRC]),
  kase("positive tag on a numeric fact", "HOLD", "Hall A has 80 seats, has it.",
    one("Hall A has 80 seats, has it.", "F1", { subject: "Hall A", relationVerb: "has", value: "80 seats" }), [HALL_SRC]),
  kase("tag word okay after a comma", "HOLD", "The workshop includes snacks, okay.",
    one("The workshop includes snacks, okay.", "F6", { subject: "The workshop", relationVerb: "includes", object: "snacks" }), [SN_SRC]),

  // invariant 4: CTA words inside a fact clause with its own subject
  kase("RSVP prefix on a status fact", "HOLD", "RSVP now, entry is free.",
    one("RSVP now, entry is free.", "F9", { subject: "entry", status: "free" }), [FREE_SRC]),
  kase("greeting prefix on a status fact", "HOLD", "Hi folks, entry is free.",
    one("Hi folks, entry is free.", "F9", { subject: "entry", status: "free" }), [FREE_SRC]),

  // invariant 5: tuple identity for taints as well as source keys
  // old key: the edge (E|a, b) and the fact (E, a|b) both serialised to "E|a|b",
  // so retiring b in event E|a also retired the unrelated snacks fact
  kase("retirement edge in event E|a does not retire source a|b in event E", "CLEAR", "The workshop includes snacks.", SN,
    [src("a|b", "The workshop includes snacks.", SN),
      src("b", "Hall A has 80 seats.", HALL, { eventId: `${E}|a` }),
      src("n", "Hall A has 90 seats.", one("Hall A has 90 seats.", "F1", { subject: "Hall A", relationVerb: "has", value: "90 seats" }),
        { eventId: `${E}|a`, approvedAt: "2027-06-02T00:00:00Z", supersedes: ["b"] })]),
];

for (const c of CASES) test(`inv8 ${c.id} expects ${c.expect}`, () => {
  const r = runCase(c);
  assert.equal(r.verdict, c.expect, `${c.id}: got ${r.verdict} (${r.reason})`);
});
