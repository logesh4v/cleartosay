// REDTEAM18 controls, each in both directions (the bad or changed surface on
// the draft side, then on the source side), using words the RT18 suite does
// not use:
//   1. a URL-shaped link is a strictly valid URL or HOLDs "url form"; only a
//      surface with no URI scheme is a material location;
//   2. URL equivalence: escape case, unreserved decoding, DNS root dot, and
//      never decoding a reserved escape;
//   3. list connectors come only from uncovered gaps between topic spans;
//   4. a determiner-led reporter alias is not given its determiner twice;
//   5. proper-alias synonyms compare as the canonical entity only when each
//      is written exactly in its declared form (Policy.properForms).
// Then a source scan pinning each rule.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";

const E = "E_INV18";
const POLICY: Policy = {
  ...defaultPolicy({ aliases: {
    kiro: ["kiro"], bedrock: ["bedrock"], "sales and marketing": ["sales-and-marketing"],
    "build or ship": ["build-or-ship"], "build and ship": ["build-and-ship"],
    "the quay desk": ["quay-desk"], "our quay desk": ["quay-desk"], "the dock desk": ["dock-desk"],
    "harbour hall": ["venue-h"], "pier hall": ["venue-h"], "dock hall": ["venue-d"],
    payment: ["payment"],
  } }),
  caseInsensitive: ["payment", "the quay desk", "our quay desk", "the dock desk"],
};
const FORMS: Policy = { ...POLICY, properForms: { "harbour hall": "Harbour Hall", "pier hall": "Pier Hall", "dock hall": "Dock Hall" } };

const clause = (text: string, frame: Frame, roles: Roles) => cl(text.replace(/[.!]$/, ""), frame, roles, null, "s1");
const one = (text: string, frame: Frame, roles: Roles): [string, Extraction] => [text, ex(clause(text, frame, roles))];
const src = (id: string, [text, x]: [string, Extraction], extra: Partial<SrcSpec> = {}): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-06-01T00:00:00Z", text, ex: x, ...extra });
const run = ([draftText, draftEx]: [string, Extraction], sources: SrcSpec[], policy: Policy = POLICY) =>
  runCase({ id: draftText, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources, policy } as Case);
const pair = (a: [string, Extraction], b: [string, Extraction], p: Policy = POLICY) => run(a, [src("s", b)], p);
// both directions, one expected verdict
function both(a: [string, Extraction], b: [string, Extraction], verdict: "CLEAR" | "HOLD", p: Policy = POLICY, reason?: string) {
  for (const [d, s] of [[a, b], [b, a]] as const) {
    const r = pair(d, s, p);
    assert.equal(r.verdict, verdict, `${d[0]} vs ${s[0]} (${r.reason})`);
    if (reason) assert.equal(r.reason, reason, `${d[0]} vs ${s[0]}`);
  }
}

const link = (u: string) => one(`The guide link is ${u}.`, "F11", { subject: "the event", link: u });

test("inv18 URL: a URL-shaped link that does not parse, or has a bad % escape, HOLDs url form on either side", () => {
  const good = link("https://example.net/x");
  for (const u of [
    "https://example.net:70000/x", "https://example.net:1x/x", "https://[fe80::1/x", "https://ex%ample.net/x",
    "https://xn--/x", "https://example.net/%g1", "https://example.net/a%4", "https://example.net/x?q=%zz",
    "https://example.net/x#%", "http://exa mple.net/x",
  ]) {
    const bad = link(u);
    const self = pair(bad, bad);
    assert.equal(self.verdict, "HOLD", u);
    assert.equal(self.reason, "url form", u);
    assert.equal(pair(bad, good).verdict, "HOLD", `draft ${u}`);
    assert.equal(pair(good, bad).verdict, "HOLD", `source ${u}`);
  }
});

test("inv18 URL: a surface with no URI scheme is still a material location", () => {
  const page = (p: string) => one(`The guide link is the ${p}.`, "F11", { subject: "the event", link: p });
  both(page("Event Page"), page("Event Page"), "CLEAR");
  both(page("Event Page"), page("Venue Page"), "HOLD");
});

test("inv18 URL equivalence: escape case, unreserved decoding and the DNS root dot CLEAR both ways", () => {
  for (const [a, b] of [
    ["https://example.net/caf%C3%A9", "https://example.net/caf%c3%a9"],
    ["https://example.net/%2Fdocs", "https://example.net/%2fdocs"],
    ["https://example.net/%41genda", "https://example.net/Agenda"],
    ["https://example.net/%7euser", "https://example.net/~user"],
    ["https://example.net/a%2Db", "https://example.net/a-b"],
    ["https://example.net/x?q=%2f", "https://example.net/x?q=%2F"],
    ["https://example.net/x?q=%7E", "https://example.net/x?q=~"],
    ["https://example.net/x#s%2e1", "https://example.net/x#s.1"],
    ["https://example.net./x", "https://example.net/x"],
    ["https://example.net.:8080/x", "https://example.net:8080/x"],
  ]) both(link(a), link(b), "CLEAR");
});

test("inv18 URL equivalence: reserved escapes, changed escapes, ports and hosts still HOLD both ways", () => {
  for (const [a, b] of [
    ["https://example.net/a%2Fb", "https://example.net/a/b"],
    ["https://example.net/x%3Fq", "https://example.net/x?q"],
    ["https://example.net/x%23s", "https://example.net/x#s"],
    ["https://example.net/x?q=%26", "https://example.net/x?q=&"],
    ["https://example.net/%41", "https://example.net/a"],
    ["https://example.net/caf%C3%A9", "https://example.net/caf%C3%A8"],
    ["https://example.net./x", "https://example.com/x"],
    ["https://example.net.:8080/x", "https://example.net/x"],
  ]) both(link(a), link(b), "HOLD");
});

const covers = (t: string, subject: string, items: string[]) => one(t, "F10", { subject, relationVerb: "covers", topics: items });

test("inv18 topics: and/or inside a topic alias is not a connector, both ways", () => {
  const smOr = covers("The summit covers Sales and Marketing or Kiro.", "The summit", ["Sales and Marketing", "Kiro"]);
  const smAnd = covers("The summit covers Sales and Marketing and Kiro.", "The summit", ["Sales and Marketing", "Kiro"]);
  const bsAnd = covers("The summit covers Build or Ship and Bedrock.", "The summit", ["Build or Ship", "Bedrock"]);
  const bsOr = covers("The summit covers Build or Ship or Bedrock.", "The summit", ["Build or Ship", "Bedrock"]);
  both(smOr, smOr, "CLEAR");
  both(smAnd, smAnd, "CLEAR");
  both(bsAnd, bsAnd, "CLEAR");
  both(smOr, smAnd, "HOLD"); // the gap connector is still the operator
  both(bsAnd, bsOr, "HOLD");
});

test("inv18 topics: real mixed gaps still HOLD mixed and/or, both ways", () => {
  const mix = covers("The summit covers Kiro and Bedrock or Sales and Marketing.", "The summit", ["Kiro", "Bedrock", "Sales and Marketing"]);
  const or3 = covers("The summit covers Kiro or Bedrock or Sales and Marketing.", "The summit", ["Kiro", "Bedrock", "Sales and Marketing"]);
  assert.equal(pair(mix, mix).reason, "mixed and/or");
  both(mix, or3, "HOLD");
});

test("inv18 topics: and/or in the subject or a report prefix is not a connector, both ways", () => {
  const subjOr = covers("Build and Ship covers Kiro or Bedrock.", "Build and Ship", ["Kiro", "Bedrock"]);
  const subjAnd = covers("Build and Ship covers Kiro and Bedrock.", "Build and Ship", ["Kiro", "Bedrock"]);
  both(subjOr, subjOr, "CLEAR");
  both(subjOr, subjAnd, "HOLD");
  const rep = (op: string) => covers(`The organiser confirmed that Build and Ship covers Kiro ${op} Bedrock.`, "Build and Ship", ["Kiro", "Bedrock"]);
  both(rep("or"), rep("or"), "CLEAR");
  both(rep("or"), rep("and"), "HOLD");
});

test("inv18 topics: an and/or outside every topic gap fails closed", () => {
  // the leading "And" is uncovered text outside every topic gap: listConnectors' own HOLD
  const stray = covers("And the summit covers Kiro or Bedrock.", "the summit", ["Kiro", "Bedrock"]);
  const plain = covers("The summit covers Kiro or Bedrock.", "The summit", ["Kiro", "Bedrock"]);
  assert.equal(pair(stray, stray).reason, "mixed and/or");
  both(stray, plain, "HOLD");
  // a comma gap with no connector word is a plain AND list, read from the gap alone
  const comma = covers("The summit covers Kiro, Bedrock.", "The summit", ["Kiro", "Bedrock"]);
  both(comma, comma, "CLEAR");
  both(comma, plain, "HOLD");
});

const said = (prefix: string, status: string) => one(`${prefix} wrote that payment is ${status}.`, "F9", { subject: "payment", status });

test("inv18 reporter: aliases of one reporter compare without a second determiner, both ways", () => {
  both(said("The Quay Desk", "open"), said("Our Quay Desk", "open"), "CLEAR");
  both(said("The Quay Desk", "open"), said("Our Quay Desk", "closed"), "HOLD");
  both(said("The Quay Desk", "open"), said("The Dock Desk", "open"), "HOLD"); // a different reporter entity
  both(said("The Quay Desk", "open"), one("Payment is open.", "F9", { subject: "Payment", status: "open" }), "HOLD");
  // undeclared (proper) aliases keep exact per-alias identity
  const proper: Policy = { ...POLICY, caseInsensitive: ["payment"] };
  both(said("The Quay Desk", "open"), said("Our Quay Desk", "open"), "HOLD", proper);
  both(said("The Quay Desk", "open"), said("The quay desk", "open"), "HOLD", proper);
  // a closed reporter noun keeps its determiner
  both(said("The organiser", "open"), said("The organiser", "open"), "CLEAR");
});

const incl = (s: string) => one(`${s} includes maps.`, "F6", { subject: s, relationVerb: "includes", object: "maps" });
const objIncl = (o: string) => one(`The workshop includes ${o}.`, "F6", { subject: "The workshop", relationVerb: "includes", object: o });

test("inv18 proper synonyms: declared forms written exactly compare as the entity, both ways and positions", () => {
  both(incl("Harbour Hall"), incl("Pier Hall"), "CLEAR", FORMS);
  both(objIncl("Harbour Hall"), objIncl("Pier Hall"), "CLEAR", FORMS);
  both(incl("Harbour Hall"), incl("Harbour Hall"), "CLEAR", FORMS);
});

test("inv18 proper synonyms: nothing else is loosened, both ways", () => {
  both(incl("Harbour Hall"), incl("Pier Hall"), "HOLD"); // no declared forms
  both(incl("HARBOUR HALL"), incl("Pier Hall"), "HOLD", FORMS); // not the declared form
  both(incl("Harbour Hall"), incl("harbour hall"), "HOLD", FORMS); // same alias, other case
  both(incl("Harbour Hall"), incl("Dock Hall"), "HOLD", FORMS); // a different entity
  both(objIncl("Harbour Hall"), objIncl("Dock Hall"), "HOLD", FORMS);
  const wrongForm: Policy = { ...POLICY, properForms: { "harbour hall": "Harbor Hall", "pier hall": "Pier Hall" } };
  both(incl("Harbour Hall"), incl("Pier Hall"), "HOLD", wrongForm); // a form that is not its key is ignored
  const halfForm: Policy = { ...POLICY, properForms: { "harbour hall": "Harbour Hall" } };
  both(incl("Harbour Hall"), incl("Pier Hall"), "HOLD", halfForm); // each side needs its own form
});

// ---------------------------------------------------------------------------
// Source scan
// ---------------------------------------------------------------------------
const PIPE = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
const PARSE = readFileSync(new URL("../src/parse.ts", import.meta.url), "utf8");
const code = (s: string) => s.split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
const body = (srcText: string, header: string) => {
  const i = srcText.indexOf(header);
  assert.ok(i >= 0, `missing ${header}`);
  return srcText.slice(i, srcText.indexOf("\n}\n", i));
};

test("inv18 scan: each rule is where the report says", () => {
  const p = code(PIPE);
  const lr = body(p, "function linkReason(");
  assert.match(lr, /if \(!URI_SCHEME\.test\(link\)\) return null;/);
  assert.match(lr, /catch \{ return "url form"; \}/);
  assert.match(lr, /if \(BAD_PERCENT\.test\(link\)\) return "url form";/);
  const tc = body(p, "export function typeClause(");
  assert.ok(!/lowText/.test(tc), "topic connectors read from the whole clause text");
  assert.match(tc, /const lc = listConnectors\(text, sc\.list, /);
  assert.match(body(p, "export function reportAttribution("), /parse\.det \? /);
  assert.match(body(p, "export function parseReportPrefix("), /det = "";/);
  assert.match(body(p, "function aliasIdentity("), /form === exact/);
  const nu = body(code(PARSE), "export function normalizeUrl(");
  assert.match(nu, /canonPercent\(url\.pathname\)/);
  assert.match(nu, /canonPercent\(url\.search\)\}\$\{canonPercent\(url\.hash\)\}/);
});
