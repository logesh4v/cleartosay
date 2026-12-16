// REDTEAM21 controls. Every invariant is exercised in both draft/source
// directions: imperative STATUS order HOLDs while declaratives CLEAR; a
// validated redundant weekday and GMT/UTC compare equal; EUR/GBP whole-surface
// forms compare within one currency but never across currencies.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import { parseDate, parseMoney } from "../src/parse.ts";

const E = "E_INV21";
const POLICY = { ...defaultPolicy({ aliases: { registration: ["registration"], entry: ["entry"], workshop: ["the workshop"] } }),
  caseInsensitive: ["registration", "entry", "workshop"] };
const one = (text: string, frame: Frame, roles: Roles): [string, Extraction] =>
  [text, ex(cl(text.replace(/[.!]$/, ""), frame, roles, null, "s1"))];
const source = (id: string, [text, x]: [string, Extraction]): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-09-01T00:00:00Z", text, ex: x });
const pair = ([draftText, draftEx]: [string, Extraction], supported: [string, Extraction]) =>
  runCase({ id: draftText, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx,
    sources: [source("s", supported)], policy: POLICY } as Case);
function both(a: [string, Extraction], b: [string, Extraction], verdict: "CLEAR" | "HOLD") {
  for (const [draft, approved] of [[a, b], [b, a]] as const) {
    const result = pair(draft, approved);
    assert.equal(result.verdict, verdict, `${draft[0]} vs ${approved[0]}: ${result.reason}`);
  }
}
const status = (text: string, subject: string, value: string) => one(text, "F9", { subject, status: value });
const date = (text: string, value: string) => one(text, "F4", { subject: "The workshop", relationVerb: "starts", date: value });
const money = (value: string) => one(`Entry costs ${value}.`, "F1", { subject: "Entry", relationVerb: "costs", value });

test("inv21 status force: verb-before-subject commands HOLD; subject-before-predicate and nominal safe twins CLEAR", () => {
  const declarative = status("Registration is open.", "Registration", "open");
  for (const command of [status("Open registration.", "registration", "Open"), status("Open registration!", "registration", "open")]) {
    both(command, declarative, "HOLD");
  }
  both(declarative, declarative, "CLEAR");
  const nominal = status("Free entry.", "entry", "free");
  both(nominal, status("Entry is free.", "entry", "free"), "CLEAR");
});

test("inv21 dates: a validated full-date weekday is redundant; a wrong weekday HOLDs", () => {
  const bare = date("The workshop starts on 13 March 2027.", "13 March 2027");
  const correct = date("The workshop starts on Saturday 13 March 2027.", "Saturday 13 March 2027");
  const wrong = date("The workshop starts on Sunday 13 March 2027.", "Sunday 13 March 2027");
  both(correct, bare, "CLEAR");
  both(wrong, bare, "HOLD");
  assert.equal(parseDate("Saturday 13 March 2027").date?.weekday, undefined);
  assert.equal(parseDate("Sunday 13 March 2027").weekdayMismatch, true);
});

test("inv21 zones: GMT canonicalises to UTC only", () => {
  const utc = date("The workshop starts at 9 AM UTC.", "9 AM UTC");
  const gmt = date("The workshop starts at 9 AM GMT.", "9 AM GMT");
  both(gmt, utc, "CLEAR");
  both(date("The workshop starts at 9 AM BST.", "9 AM BST"), utc, "HOLD");
  assert.equal(parseDate("9 AM GMT").date?.tz, "UTC");
});

test("inv21 money: strict EUR/GBP code and sign forms CLEAR within currency and HOLD across currencies", () => {
  const eur = [money("EUR 25"), money("25 EUR"), money("€25")];
  const gbp = [money("GBP 25"), money("25 GBP"), money("£25")];
  for (const forms of [eur, gbp]) {
    for (const form of forms) both(form, forms[0], "CLEAR");
  }
  both(eur[0], gbp[0], "HOLD");
  both(money("EUR 25"), money("EUR 26"), "HOLD");
  for (const bad of ["EUR25", "25EUR", "GBP -25", "£ 01"]) {
    assert.deepEqual(parseMoney(bad), { value: null, unit: null }, bad);
  }
});
