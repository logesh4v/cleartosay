// REDTEAM39 invariant: cross-relation conflicts inside a correction family.
// Two active sources that are exclusive values of one fact must conflict even
// when neither carries a correction marker, so a draft matching one of them
// still HOLDs. The only multi-relation family the correctionFamily table
// defines is PRICE, which joins the PRICE relation and STATUS FREE: "Entry is
// free" and "Entry costs EUR 20" are exclusive, so each HOLDs against the
// other, in both directions. Every other relation is its own singleton family,
// so a different relation can never join the conflict set. Controls below show
// (1) a negated free ("not free") agrees with a stated price and still CLEARs,
// (2) an unrelated fact about the same subject (a start time) coexists and
// CLEARs, and (3) a marked correction across the family still retires the older
// fact so the corrected draft CLEARs, in both directions.
import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_INV_39";
const POLICY: Policy = defaultPolicy({
  aliases: {
    entry: ["entry"], registration: ["registration"], "the workshop": ["the workshop"],
    "the session": ["the session"],
  },
});

interface FS { text: string; frame: Frame; roles: Roles }
const price = (subject: string, value: string): FS =>
  ({ text: `${subject} costs ${value}.`, frame: "F1", roles: { subject, relationVerb: "costs", value } });
const free = (subject: string): FS =>
  ({ text: `${subject} is free.`, frame: "F9", roles: { subject, status: "free" } });
const notFree = (subject: string): FS =>
  ({ text: `${subject} is not free.`, frame: "F9", roles: { subject, status: "free" } });
const startsAt = (subject: string, t: string): FS =>
  ({ text: `${subject} starts at ${t}.`, frame: "F4", roles: { subject, relationVerb: "starts", date: t } });

const docEx = (...f: FS[]): Extraction => ex(...f.map((x, i) => cl(x.text.replace(/[.!]$/, ""), x.frame, x.roles, null, `s${i + 1}`)));
const docText = (...f: FS[]) => f.map((x) => x.text).join(" ");
function src(id: string, approvedAt: string, extra: Partial<SrcSpec>, ...facts: FS[]): SrcSpec {
  return { sourceId: id, eventId: E, approvedAt, text: docText(...facts), ex: docEx(...facts), ...extra };
}
function run(draft: FS[], sources: SrcSpec[]): "CLEAR" | "HOLD" {
  const c: Case = {
    id: "x", group: "adversarial", expect: "HOLD", eventId: E,
    draftText: docText(...draft), draftEx: docEx(...draft), sources, policy: POLICY,
  };
  return runCase(c).verdict;
}
const T0 = "2027-11-01T00:00:00Z";
const T1 = "2027-12-01T00:00:00Z";

// --- PRICE family, both cross-relation directions must HOLD ---------------

test("inv39 free draft HOLDs against an active free source and an active price source", () => {
  assert.equal(run([free("Entry")], [
    src("s-free", T0, {}, free("Entry")),
    src("s-price", T1, {}, price("Entry", "EUR 20")),
  ]), "HOLD");
});

test("inv39 price draft HOLDs against an active price source and an active free source", () => {
  assert.equal(run([price("Entry", "EUR 20")], [
    src("s-price", T0, {}, price("Entry", "EUR 20")),
    src("s-free", T1, {}, free("Entry")),
  ]), "HOLD");
});

// the free source need not be the one the draft matches: a free draft that
// matches its free source still HOLDs on the contradicting price source whether
// the price source is older or newer.
test("inv39 free draft HOLDs when the contradicting price source is older", () => {
  assert.equal(run([free("Entry")], [
    src("s-price", T0, {}, price("Entry", "EUR 20")),
    src("s-free", T1, {}, free("Entry")),
  ]), "HOLD");
});

// --- Control 1: a negated free agrees with a stated price -----------------

test("inv39 control: 'not free' draft CLEARs against a 'not free' source and a price source", () => {
  assert.equal(run([notFree("Entry")], [
    src("s-notfree", T0, {}, notFree("Entry")),
    src("s-price", T1, {}, price("Entry", "EUR 20")),
  ]), "CLEAR");
});
test("inv39 control: price draft CLEARs against a price source and a 'not free' source", () => {
  assert.equal(run([price("Entry", "EUR 20")], [
    src("s-price", T0, {}, price("Entry", "EUR 20")),
    src("s-notfree", T1, {}, notFree("Entry")),
  ]), "CLEAR");
});

// --- Control 2: an unrelated fact about the same subject coexists ----------

test("inv39 control: a free workshop and its start time coexist and CLEAR", () => {
  assert.equal(run([free("The workshop"), startsAt("The workshop", "9:30")], [
    src("s-free", T1, {}, free("The workshop")),
    src("s-time", T1, {}, startsAt("The workshop", "9:30")),
  ]), "CLEAR");
});
test("inv39 control: a priced workshop and its start time coexist and CLEAR", () => {
  assert.equal(run([price("The workshop", "EUR 20"), startsAt("The workshop", "9:30")], [
    src("s-price", T1, {}, price("The workshop", "EUR 20")),
    src("s-time", T1, {}, startsAt("The workshop", "9:30")),
  ]), "CLEAR");
});

// --- Control 3: a marked correction across the family retires the older ----

test("inv39 control: a marked price correction retires an older free fact, corrected draft CLEARs", () => {
  assert.equal(run([price("Entry", "EUR 20")], [
    src("s-free", T0, {}, free("Entry")),
    src("s-price", T1, { lifecycle: "correction" }, price("Entry", "EUR 20")),
  ]), "CLEAR");
});
test("inv39 control: a marked free correction retires an older price fact, corrected draft CLEARs", () => {
  assert.equal(run([free("Entry")], [
    src("s-price", T0, {}, price("Entry", "EUR 20")),
    src("s-free", T1, { lifecycle: "correction" }, free("Entry")),
  ]), "CLEAR");
});
