// REDTEAM16 invariant: identity is never inferred from case-folding. Every
// entity, reporter, context entity, event alias and lifecycle scope uses the
// exact entityIdentity key; case variants share an identity only when the
// policy declares the alias case-insensitive. Plus: URL userinfo HOLDs and a
// date with more than one weekday HOLDs. Controls run in both directions with
// inputs the RT16 suite does not use, followed by a source scan.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";
import { entityIdentity } from "../src/pipeline.ts";

const E = "E_INV16";
const POLICY = defaultPolicy({ aliases: {
  registration: ["registration"], github: ["github"], "the kiro": ["kiro-reporter"],
  "the zed": ["zed-reporter"], zed: ["zed one", "zed two"],
  "workshop gamma": ["workshop gamma"], "kiro users": ["kiro users"],
} });
const DECLARED: Policy = { ...POLICY, caseInsensitive: ["github"] };
const one = (text: string, frame: Frame, roles: Roles, connector: ":" | null = null): Extraction =>
  ex(cl(text.replace(/\.$/, "").replace(/^Updated: /, ""), frame, roles, connector));
const src = (id: string, text: string, x: Extraction, at = "2027-06-01T00:00:00Z", extra: Partial<SrcSpec> = {}): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: at, text, ex: x, ...extra });
const run = (draftText: string, draftEx: Extraction, sources: SrcSpec[], policy: Policy = POLICY) =>
  runCase({ id: draftText, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy } as Case).verdict;
const pair = (mk: (s: string) => readonly [string, Extraction], d: string, s: string, policy: Policy = POLICY) => {
  const [dt, dx] = mk(d);
  const [st, sx] = mk(s);
  return run(dt, dx, [src("s", st, sx)], policy);
};

const open = (s: string) => { const t = `${s} is open.`; return [t, one(t, "F9", { subject: s, status: "open" })] as const; };
const tea = (s: string) => { const t = `${s} includes tea.`; return [t, one(t, "F6", { subject: s, relationVerb: "includes", object: "tea" })] as const; };

test("inv16 configured common word: orthographic fold only, lower-case sentence start is its own identity", () => {
  assert.equal(pair(open, "Registration", "Registration"), "CLEAR");
  assert.equal(pair(open, "Registration", "registration"), "HOLD"); // both sentence-initial
  assert.equal(pair(open, "registration", "Registration"), "HOLD");
  const r = "The organiser announced that registration is open.";
  const rx = one(r, "F9", { subject: "registration", status: "open" });
  const [st, sx] = open("Registration");
  assert.equal(run(r, rx, [src("s", st, sx)]), "CLEAR"); // capital at sentence start == lower-case after "that"
  assert.equal(run(st, sx, [src("s", r, rx)]), "CLEAR");
  const R = "The organiser announced that Registration is open.";
  const Rx = one(R, "F9", { subject: "Registration", status: "open" });
  assert.equal(run(R, Rx, [src("s", r, rx)]), "HOLD"); // capital after "that" is exact case
  assert.equal(run(r, rx, [src("s", R, Rx)]), "HOLD");
});

test("inv16 entityIdentity positions: sentence, continuation, embedded", () => {
  const id = (s: string, p: Parameters<typeof entityIdentity>[1]) => entityIdentity(s, p, POLICY).key;
  assert.equal(id("Registration", true), id("registration", false));
  assert.notEqual(id("registration", true), id("registration", false));
  assert.equal(id("registration", "continuation"), id("registration", false));
  assert.equal(id("Registration", "continuation"), id("registration", false));
  assert.notEqual(id("Registration", "embedded"), id("registration", false));
  assert.notEqual(id("GitHub", true), id("Github", true));
});

test("inv16 declared case-insensitive alias is the only case equivalence, both ways", () => {
  assert.equal(pair(tea, "GitHub", "Github"), "HOLD");
  assert.equal(pair(tea, "Github", "GitHub"), "HOLD");
  assert.equal(pair(tea, "GitHub", "Github", DECLARED), "CLEAR");
  assert.equal(pair(tea, "Github", "GitHub", DECLARED), "CLEAR");
  assert.equal(pair(tea, "GitHub", "Gitlab", DECLARED), "HOLD"); // a declaration never widens past its alias
  assert.equal(entityIdentity("GITHUB", false, DECLARED).key, entityIdentity("github", false, DECLARED).key);
});

test("inv16 lifecycle scope is exact identity: retirement follows the declaration, both ways", () => {
  const [dt, dx] = open("GitHub");
  const upd = "Updated: Github is full.";
  const ux = one(upd, "F9", { subject: "Github", status: "full" }, ":");
  const sources = [src("old", dt, dx, "2027-06-01T00:00:00Z"), src("new", upd, ux, "2027-06-02T00:00:00Z", { lifecycle: "correction" })];
  assert.equal(run(dt, dx, sources), "CLEAR"); // undeclared: Github is a different entity, GitHub's fact stands
  assert.equal(run(dt, dx, sources, DECLARED), "HOLD"); // declared: same entity, the correction retires it
  const upd2 = "Updated: GitHub is full.";
  const ux2 = one(upd2, "F9", { subject: "GitHub", status: "full" }, ":");
  assert.equal(run(dt, dx, [sources[0], src("new", upd2, ux2, "2027-06-02T00:00:00Z", { lifecycle: "correction" })]), "HOLD"); // exact match retires
});

test("inv16 taint scope is exact identity, both directions", () => {
  const [dt, dx] = tea("GitHub");
  const [ot, ox] = tea("Github");
  assert.equal(run(dt, dx, [src("ok", dt, dx), src("bad", ot, ox, "not-a-time")]), "CLEAR"); // only Github is tainted
  assert.equal(run(ot, ox, [src("ok", ot, ox), src("bad", dt, dx, "not-a-time")]), "CLEAR"); // only GitHub is tainted
  assert.equal(run(dt, dx, [src("ok", dt, dx), src("bad", dt, dx, "not-a-time")]), "HOLD"); // the exact entity is tainted
});

test("inv16 context keeps exact case both ways; only the lead preposition is grammar", () => {
  const ctx = (c: string) => { const t = `Registration is open ${c}.`; return [t, one(t, "F9", { subject: "Registration", status: "open", context: [c] })] as const; };
  assert.equal(pair(ctx, "for Kiro users", "for Kiro users"), "CLEAR");
  assert.equal(pair(ctx, "for Kiro users", "for kiro users"), "HOLD");
  assert.equal(pair(ctx, "for kiro users", "for Kiro users"), "HOLD");
  assert.equal(pair(ctx, "for Kiro Users", "for Kiro users"), "HOLD");
});

test("inv16 reporter identity is exact case both ways; ambiguous reporter HOLDs", () => {
  const rep = (r: string) => { const t = `The ${r} wrote that registration is open.`; return [t, one(t, "F9", { subject: "registration", status: "open" })] as const; };
  assert.equal(pair(rep, "Kiro", "Kiro"), "CLEAR");
  assert.equal(pair(rep, "Kiro", "kiro"), "HOLD");
  assert.equal(pair(rep, "kiro", "Kiro"), "HOLD");
  assert.equal(pair(rep, "zed", "zed"), "HOLD"); // "zed" names two entities
});

test("inv16 generic event is an exact closed shape, both directions", () => {
  assert.equal(pair(tea, "The workshop", "the workshop"), "CLEAR"); // determiner fold
  assert.equal(pair(tea, "the workshop gamma", "the workshop"), "HOLD");
  assert.equal(pair(tea, "the workshop", "the workshop gamma"), "HOLD");
  assert.equal(pair(tea, "workshop gamma", "the event"), "HOLD");
  assert.equal(pair(tea, "the event", "workshop gamma"), "HOLD");
});

test("inv16 URL userinfo HOLDs even when draft and source are identical", () => {
  const link = (u: string) => { const t = `The guide link is ${u}.`; return [t, one(t, "F11", { subject: "the event", link: u })] as const; };
  assert.equal(pair(link, "https://example.org/agenda", "https://example.org/agenda"), "CLEAR");
  assert.equal(pair(link, "https://example.org/a@b", "https://example.org/a@b"), "CLEAR"); // "@" in the path is not userinfo
  for (const u of ["https://carol@example.org/agenda", "https://carol:pw@example.org/agenda", "https://@example.org/agenda", "http://:x@example.org/agenda"]) {
    assert.equal(pair(link, u, u), "HOLD", u);
  }
  assert.equal(pair(link, "https://example.org/agenda", "https://carol@example.org/agenda"), "HOLD");
  assert.equal(pair(link, "https://carol@example.org/agenda", "https://example.org/agenda"), "HOLD");
});

test("inv16 a date with more than one weekday HOLDs; one consistent weekday CLEARs", () => {
  const on = (d: string) => { const t = `The workshop is on ${d}.`; return [t, one(t, "F4", { subject: "The workshop", relationVerb: "is on", date: d })] as const; };
  assert.equal(pair(on, "Monday 14 June 2027", "Monday 14 June 2027"), "CLEAR");
  for (const d of ["Monday Monday 14 June 2027", "Monday 14 June 2027 Monday", "Saturday Monday 14 June 2027", "Sunday Saturday 19 June 2027"]) assert.equal(pair(on, d, d), "HOLD", d);
});

// ---------------------------------------------------------------------------
// Source scan: lifecycle scope and attribution use exact identity only.
// ---------------------------------------------------------------------------
const PIPE = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
const VERIFY = readFileSync(new URL("../src/verify.ts", import.meta.url), "utf8");
const PARSE = readFileSync(new URL("../src/parse.ts", import.meta.url), "utf8");
const body = (srcText: string, header: string) => {
  const at = srcText.indexOf(header);
  assert.ok(at >= 0, `missing ${header}`);
  return srcText.slice(at, srcText.indexOf("\n}\n", at));
};

test("inv16 scan: no folded scope helper exists anywhere", () => {
  for (const s of [PIPE, VERIFY]) assert.ok(!/\bentityScope\b/.test(s), "entityScope must not exist");
});

test("inv16 scan: lifecycle scope (candidate, conflict, cancellation, retirement, taint) compares exact keys", () => {
  assert.match(body(VERIFY, "function subjectMatch("), /if \(a\.subject !== b\.subject\) return false;/);
  assert.match(VERIFY, /const taintKey = \(eventId: string, subject: string\) => tupleKey\(eventId, subject\);/);
  assert.match(body(VERIFY, "function slotsConflict("), /subjectMatch\(d, f\)/);
  assert.match(body(PIPE, "function correctsSame("), /x\.subject !== y\.subject/);
  // nothing in verify.ts lower-cases a subject or a scope
  assert.ok(!/subject[^;\n]*toLowerCase/.test(VERIFY), "a subject is lower-cased in verify.ts");
});

test("inv16 scan: attribution and context never lower-case identity", () => {
  const ra = body(PIPE, "export function reportAttribution(");
  assert.match(ra, /entityIdentity\(/);
  assert.ok(!/prefix[^;\n]*toLowerCase|slice\(0, thatIdx\)[^;\n]*toLowerCase/.test(ra), "reportAttribution lower-cases the prefix");
  const tc = body(PIPE, "export function typeClause(");
  const ctx = tc.slice(tc.indexOf("const context = "), tc.indexOf(".sort();", tc.indexOf("const context = ")));
  assert.ok(ctx.length > 0 && !/toLowerCase/.test(ctx), "context is lower-cased");
  assert.match(ctx, /roles\.context \?\? \[\]\)\.map\(contextItem\)/);
  assert.ok(!/GENERIC_EVENT_NOUNS\.some/.test(PIPE), "generic event must be an exact shape, not containment");
  assert.match(tc, /reason: "url userinfo"/);
  assert.match(PARSE, /if \(weekdayCount > 1\) return \{ \.\.\.none, invalid: true \};/);
});
