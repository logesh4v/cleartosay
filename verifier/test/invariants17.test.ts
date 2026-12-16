// REDTEAM17 invariant: an entity's identity is resolved ONCE, from the surface
// and policy-declared semantics, independent of grammatical position. A
// configured alias is a proper name (exact case) unless the policy declares it
// a common noun (Policy.caseInsensitive). Controls cross every draft position
// with every source position in both directions, using words the RT17 suite
// does not use; then the reporter, URL and mixed and/or rules; then a source
// scan that fails if identity is resolved by position anywhere.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles, ExtractedClause } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_INV17";
const POLICY = defaultPolicy({ aliases: {
  seating: ["seating"], admission: ["admission"], payment: ["payment"],
  "the zeta desk": ["reporter-zeta"], "zeta desk": ["bare-zeta"],
} });
const DECLARED: Policy = { ...POLICY, caseInsensitive: ["seating", "admission", "payment"] };

const clause = (text: string, frame: Frame, roles: Roles, connector: ExtractedClause["connector"] = null, sid = "s1") =>
  cl(text.replace(/[.!]$/, ""), frame, roles, connector, sid);
const src = (id: string, text: string, x: Extraction, extra: Partial<SrcSpec> = {}): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-06-01T00:00:00Z", text, ex: x, ...extra });
const run = (draftText: string, draftEx: Extraction, sources: SrcSpec[], policy: Policy = POLICY) =>
  runCase({ id: draftText, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy } as Case);

const inc = (s: string): Roles => ({ subject: s, relationVerb: "includes", object: "cushions" });
// every position a subject can take; heading is a source-only shape
type Pos = "direct" | "bullet" | "emoji" | "continuation" | "embedded" | "heading";
function at(pos: Pos, s: string): [string, Extraction] {
  const core = `${s} includes cushions`;
  switch (pos) {
    case "direct": return [`${core}.`, ex(clause(core, "F6", inc(s)))];
    case "bullet": return [`- ${core}.`, ex(clause(core, "F6", inc(s)))];
    case "emoji": return [`📌 ${core}.`, ex(clause(core, "F6", inc(s)))];
    case "heading": return [`Update: ${core}.`, ex(clause(core, "F6", inc(s)))];
    case "embedded": { const t = `The organiser confirmed that ${core}.`; return [t, ex(clause(t, "F6", inc(s)))]; }
    case "continuation": {
      const t = `Payment is confirmed; ${core}.`;
      return [t, ex(clause("Payment is confirmed", "F9", { subject: "Payment", status: "confirmed" }, null, "s1"), clause(core, "F6", inc(s), null, "s2"))];
    }
  }
}
// backs the extra "Payment is confirmed" claim of a continuation draft
const PAY = src("pay", "Payment is confirmed.", ex(clause("Payment is confirmed", "F9", { subject: "Payment", status: "confirmed" })));
const DRAFT_POS: Pos[] = ["direct", "bullet", "emoji", "continuation", "embedded"];
const SOURCE_POS: Pos[] = [...DRAFT_POS, "heading"];

for (const [proper, common] of [["Seating", "seating"], ["Admission", "admission"]] as const) {
  test(`inv17 ${common}: same surface CLEARs and case variant HOLDs across every position pair, both ways`, () => {
    for (const dp of DRAFT_POS) for (const sp of SOURCE_POS) {
      for (const [d, s] of [[proper, proper], [common, common]] as const) {
        const [dt, dx] = at(dp, d), [st, sx] = at(sp, s);
        assert.equal(run(dt, dx, [src("s", st, sx), PAY]).verdict, "CLEAR", `${dp}:${d} vs ${sp}:${s}`);
      }
      for (const [d, s] of [[proper, common], [common, proper]] as const) {
        const [dt, dx] = at(dp, d), [st, sx] = at(sp, s);
        const r = run(dt, dx, [src("s", st, sx), PAY]);
        assert.equal(r.verdict, "HOLD", `${dp}:${d} vs ${sp}:${s}`);
        assert.equal(r.reason, `undeclared alias case: ${common}`, `${dp}:${d} vs ${sp}:${s}`);
        assert.equal(run(dt, dx, [src("s", st, sx), PAY], DECLARED).verdict, "CLEAR", `declared ${dp}:${d} vs ${sp}:${s}`);
      }
    }
  });
}

test("inv17 taint follows the one identity: an unreadable correction in another position taints the same written entity", () => {
  for (const dp of ["direct", "bullet"] as Pos[]) for (const cp of ["embedded", "heading", "direct"] as Pos[]) {
    const [dt, dx] = at(dp, "Seating");
    const [ct, cx] = at(cp, "Seating");
    const bad = src("bad", ct.replace("cushions", "coffee"), ex(...cx.clauses.map((c) => clause(c.text.replace("cushions", "coffee"), c.frame!, c.frame === "F6" ? { subject: "Seating", relationVerb: "includes", object: "coffee" } : { subject: "Payment", status: "confirmed" }, null, c.sentenceId))),
      { approvedAt: "not-a-time", lifecycle: "correction" });
    assert.equal(run(dt, dx, [src("ok", dt, dx), bad]).verdict, "HOLD", `${dp} vs bad ${cp}`);
    // a different (lower-case, undeclared) entity is not tainted by it
    const [lt, lx] = at(dp, "seating");
    assert.equal(run(lt, lx, [src("ok", lt, lx), bad]).verdict, "CLEAR", `${dp} lower vs bad ${cp}`);
  }
});

test("inv17 reporter: the selected determiner-led alias carries its own declaration, both ways", () => {
  const rep = (r: string) => { const t = `The ${r} Desk wrote that payment is open.`.replace(" Desk", r === r.toLowerCase() ? " desk" : " Desk"); return [t, ex(clause(t, "F9", { subject: "payment", status: "open" }))] as const; };
  const pair = (a: string, b: string, p: Policy) => { const [dt, dx] = rep(a); const [st, sx] = rep(b); return run(dt, dx, [src("s", st, sx)], p).verdict; };
  assert.equal(pair("Zeta", "Zeta", POLICY), "CLEAR");
  assert.equal(pair("Zeta", "zeta", POLICY), "HOLD");
  assert.equal(pair("zeta", "Zeta", POLICY), "HOLD");
  const bare: Policy = { ...POLICY, caseInsensitive: ["zeta desk"] };
  assert.equal(pair("Zeta", "zeta", bare), "HOLD"); // a different alias's declaration never applies
  assert.equal(pair("zeta", "Zeta", bare), "HOLD");
  const full: Policy = { ...POLICY, caseInsensitive: ["the zeta desk"] };
  assert.equal(pair("Zeta", "zeta", full), "CLEAR");
  assert.equal(pair("zeta", "Zeta", full), "CLEAR");
});

test("inv17 URL: parsed scheme, canonical form and empty userinfo, both sides", () => {
  const link = (u: string) => { const t = `The guide link is ${u}.`; return [t, ex(clause(t, "F11", { subject: "the event", link: u }))] as const; };
  const pair = (a: string, b: string) => { const [dt, dx] = link(a); const [st, sx] = link(b); return run(dt, dx, [src("s", st, sx)]).verdict; };
  assert.equal(pair("https://example.org/room", "https://example.org/room"), "CLEAR");
  assert.equal(pair("http://example.org/room", "http://example.org/room"), "CLEAR");
  for (const u of ["http:\\\\carol@example.org/room", "https:/carol@example.org/room", "https:///example.org/room", "https:\\example.org/room",
    "HTTPS:////carol@example.org/room", "https://example.org\\room", "ftp://example.org/room", "https://:@example.org/room"]) {
    assert.equal(pair(u, u), "HOLD", u);
    assert.equal(pair("https://example.org/room", u), "HOLD", `source ${u}`);
  }
});

test("inv17 topics: mixed and/or HOLDs in any order; homogeneous lists still compare", () => {
  const cov = (t: string, items: string[]) => [t, ex(clause(t, "F10", { subject: "The conference", relationVerb: "covers", topics: items }))] as const;
  const pair = (a: readonly [string, Extraction], b: readonly [string, Extraction]) => run(a[0], a[1], [src("s", b[0], b[1])]).verdict;
  const and3 = cov("The conference covers Kiro and Bedrock and Asha.", ["Kiro", "Bedrock", "Asha"]);
  const or3 = cov("The conference covers Kiro or Bedrock or Asha.", ["Kiro", "Bedrock", "Asha"]);
  const mixA = cov("The conference covers Kiro and Bedrock or Asha.", ["Kiro", "Bedrock", "Asha"]);
  const mixB = cov("The conference covers Kiro or Bedrock and Asha.", ["Kiro", "Bedrock", "Asha"]);
  assert.equal(pair(and3, and3), "CLEAR");
  assert.equal(pair(or3, or3), "CLEAR");
  assert.equal(pair(and3, or3), "HOLD");
  for (const m of [mixA, mixB]) {
    assert.equal(pair(m, m), "HOLD", m[0]);
    assert.equal(pair(m, or3), "HOLD", m[0]);
    assert.equal(pair(or3, m), "HOLD", `source ${m[0]}`);
  }
});

// ---------------------------------------------------------------------------
// Source scan: no code path resolves identity by position.
// ---------------------------------------------------------------------------
const PIPE = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
const VERIFY = readFileSync(new URL("../src/verify.ts", import.meta.url), "utf8");
const EXTRACTOR = readFileSync(new URL("../src/extractor.ts", import.meta.url), "utf8");
const code = (s: string) => s.split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
const body = (srcText: string, header: string) => {
  const i = srcText.indexOf(header);
  assert.ok(i >= 0, `missing ${header}`);
  return srcText.slice(i, srcText.indexOf("\n}\n", i));
};

test("inv17 scan: identity takes no position input anywhere", () => {
  for (const [name, s] of [["pipeline", PIPE], ["verify", VERIFY], ["extractor", EXTRACTOR]] as const) {
    const c = code(s);
    for (const re of [/\bClausePosition\b/, /\batClauseStart\b/, /\bnounStart\b/, /\bheaded\b/, /initial-lower/]) {
      assert.ok(!re.test(c), `${name}: ${re} (position-dependent identity) must not exist`);
    }
  }
  const p = code(PIPE);
  assert.match(p, /export function entityIdentity\(surface: string, policy: Policy\): EntityIdentity \{/);
  // every call passes exactly (surface, policy)
  const calls = [...p.matchAll(/entityIdentity\(([^()]*(?:\([^()]*\))?[^()]*)\)/g)].map((m) => m[1]).filter((a) => !a.startsWith("surface: string"));
  assert.ok(calls.length >= 5, `expected entityIdentity call sites, found ${calls.length}`);
  for (const a of calls) assert.match(a, /^[^,]+, policy$/, `entityIdentity(${a}) passes more than surface and policy`);
  // the identity functions never look at a span offset, a connector or a heading
  const fn = body(p, "export function entityIdentity(") + body(p, "function aliasIdentity(");
  assert.ok(!/\.start\b|connector|heading|foldAt|clauseStart/.test(fn), "identity reads position data");
});

test("inv17 scan: one reporter parse feeds attribution, with no second alias lookup", () => {
  const p = code(PIPE);
  const ra = body(p, "export function reportAttribution(");
  assert.match(ra, /^export function reportAttribution\(parse: ReportParse \| null\)/);
  assert.ok(!/entityIdentity|aliasIdentity|policy|aliases/.test(ra), "reportAttribution resolves the reporter again");
  const rp = body(p, "export function parseReportPrefix(");
  assert.match(rp, /reporter = aliasIdentity\(key, /);
  assert.match(p, /const attr = reportAttribution\(reportHandled \? parseReportPrefix\(text, rf\.prefixEnd - 4, policy\) : null\);/);
});

test("inv17 scan: the URL parser is the userinfo authority; mixed and/or HOLDs", () => {
  const p = code(PIPE);
  const lr = body(p, "function linkReason(");
  assert.match(lr, /new URL\(link\)/);
  assert.match(lr, /url\.protocol !== "http:" && url\.protocol !== "https:"/);
  assert.match(lr, /url\.username !== "" \|\| url\.password !== ""/);
  assert.match(body(p, "export function typeClause("), /const lr = linkReason\(roles\.link\.trim\(\)\);/);
  assert.match(p, /reason: "mixed and\/or"/);
});

test("inv17 scan: the undeclared-alias reason never changes a verdict", () => {
  const v = code(VERIFY);
  const mc = body(v, "function matchClaim(");
  assert.match(mc, /if \(uc\) return \{ verdict: "HOLD", reason: `undeclared alias case: \$\{uc\.alias\}`/);
  // the case-blind comparison is used only inside the explanation helper
  assert.equal((v.match(/caseBlind\(/g) ?? []).length, (body(v, "function undeclaredAliasCase(").match(/caseBlind\(/g) ?? []).length);
});
