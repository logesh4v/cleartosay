// REDTEAM19 controls, each in both directions (the attack HOLDs, the safe twin
// CLEARs), using words the RT19 suite does not use:
//   1. a network-shaped link with no explicit http(s) scheme HOLDs "url form"
//      on either side; a plain material phrase is still a material location;
//   2. URL comparison keeps a trailing path slash and a present empty "?" or
//      "#"; the proven safe folds still CLEAR;
//   3a. a determiner-led proper reporter alias validates against its full
//       written form, then compares the shared canonical id;
//   3b. for a closed reporter noun, the/our/this are grammar;
//   3c. a common alias and a proper alias of one id compare equal once each
//       passes its own case rule; a wrong proper spelling still HOLDs.
// Then a source scan: no LINK comparison bypasses the network-shape check.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import type { Policy } from "../src/pipeline.ts";
import { networkShaped } from "../src/pipeline.ts";

const E = "E_INV19";
const POLICY: Policy = {
  ...defaultPolicy({ aliases: {
    refunds: ["refunds"], parking: ["parking"],
    "the dock office": ["dock-office"], "our dock office": ["dock-office"], "the pier office": ["pier-office"],
    "info booth": ["info-point"], "welcome kiosk": ["info-point"], "side door": ["side-door"],
    "west lobby": ["west-lobby"], "lobby west": ["west-lobby"],
  } }),
  caseInsensitive: ["refunds", "parking", "info booth", "west lobby"],
  properForms: {
    "the dock office": "The Dock Office", "our dock office": "Our Dock Office", "the pier office": "The Pier Office",
    "welcome kiosk": "Welcome Kiosk", "side door": "Side Door", "lobby west": "Lobby West",
  },
};

const clause = (text: string, frame: Frame, roles: Roles) => cl(text.replace(/[.!]$/, ""), frame, roles, null, "s1");
const one = (text: string, frame: Frame, roles: Roles): [string, Extraction] => [text, ex(clause(text, frame, roles))];
const src = (id: string, [text, x]: [string, Extraction], extra: Partial<SrcSpec> = {}): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-06-01T00:00:00Z", text, ex: x, ...extra });
const pair = ([draftText, draftEx]: [string, Extraction], b: [string, Extraction]) =>
  runCase({ id: draftText, group: "adversarial", expect: "HOLD", eventId: E, draftText, draftEx, sources: [src("s", b)], policy: POLICY } as Case);
function both(a: [string, Extraction], b: [string, Extraction], verdict: "CLEAR" | "HOLD", reason?: string) {
  for (const [d, s] of [[a, b], [b, a]] as const) {
    const r = pair(d, s);
    assert.equal(r.verdict, verdict, `${d[0]} vs ${s[0]} (${r.reason})`);
    if (reason) assert.equal(r.reason, reason, `${d[0]} vs ${s[0]}`);
  }
}
const link = (u: string) => one(`The guide link is ${u}.`, "F11", { subject: "the event", link: u });
const status = (subject: string, value: string): Roles => ({ subject, status: value });
const include = (subject: string, object: string): Roles => ({ subject, relationVerb: "includes", object });

// 1. network shape -----------------------------------------------------------
const NETWORK = [
  "//harbour.test/map", "www.harbour.test", "WWW.harbour.test/map", "198.51.100.7/map", "198.51.100.7",
  "xn--hrbour-bua.test/map", "hárbour.test", "harbour.test/map", "harbour.test?hall=2", "harbour.test:8080/map",
  "harbour.test", "the page at www.harbour.test", "see https://harbour.test/map",
];
test("inv19 network shape: a scheme-less network destination HOLDs url form, on its own and against its http(s) twin", () => {
  for (const u of NETWORK) {
    const bad = link(u);
    const self = pair(bad, bad);
    assert.equal(self.verdict, "HOLD", u);
    // "harbour.test:8080/map" reads as the URI scheme "harbour.test:" and
    // HOLDs one rule earlier
    assert.equal(self.reason, u.includes(":8080") ? "url scheme" : "url form", u);
    const twin = link(`https://${u.replace(/^\/\//, "").replace(/^.* /, "").replace(/^https:\/\//, "")}`);
    assert.equal(pair(bad, twin).verdict, "HOLD", `draft ${u}`);
    assert.equal(pair(twin, bad).verdict, "HOLD", `source ${u}`);
  }
});
test("inv19 network shape: the explicit http(s) twins and plain material phrases still CLEAR", () => {
  for (const u of ["https://www.harbour.test/map", "http://198.51.100.7/map", "https://xn--hrbour-bua.test/map", "https://harbour.test?hall=2"]) {
    both(link(u), link(u), "CLEAR");
  }
  const page = (p: string) => one(`The guide link is the ${p}.`, "F11", { subject: "the event", link: p });
  both(page("Harbour Page"), page("Harbour Page"), "CLEAR");
  both(page("visitor page"), page("visitor page"), "CLEAR");
  both(page("Harbour Page"), page("Pier Page"), "HOLD");
  for (const p of ["Harbour Page", "visitor page", "page 2", "Hall 2.5"]) assert.equal(networkShaped(p), false, p);
});

// 2. URL components ----------------------------------------------------------
test("inv19 URL components: trailing slash and empty ? / # are kept, both directions", () => {
  for (const [a, b] of [
    ["https://harbour.test/crew/", "https://harbour.test/crew"],
    ["https://harbour.test/map?", "https://harbour.test/map"],
    ["https://harbour.test/map#", "https://harbour.test/map"],
    ["https://harbour.test/map?#x", "https://harbour.test/map#x"],
    ["https://harbour.test/map?q#", "https://harbour.test/map?q"],
    ["https://harbour.test/map?#", "https://harbour.test/map#"],
  ]) both(link(a), link(b), "HOLD", "slot object");
});
test("inv19 URL components: the proven safe folds still CLEAR, and an identical empty delimiter CLEARs", () => {
  for (const [a, b] of [
    ["https://HARBOUR.test/crew/", "https://harbour.test/crew/"],
    ["HTTPS://harbour.test/map", "https://harbour.test/map"],
    ["https://harbour.test:443/map", "https://harbour.test/map"],
    ["https://harbour.test./map?", "https://harbour.test/map?"],
    ["https://harbour.test/map#", "https://harbour.test/map#"],
    ["https://harbour.test/%7Emap", "https://harbour.test/~map"],
    ["https://harbour.test/a%2fb", "https://harbour.test/a%2Fb"],
    ["https://harbour.test", "https://harbour.test/"],
  ]) both(link(a), link(b), "CLEAR");
});

// 3. reporter and alias identity ------------------------------------------
const report = (prefix: string, fact = "refunds are open") => one(`${prefix} ${fact}.`, "F9", status("refunds", "open"));
test("inv19 reporter 3a: determiner-led proper reporter aliases of one id CLEAR; a different reporter or wrong case HOLDs", () => {
  both(report("The Dock Office wrote that"), report("Our Dock Office wrote that"), "CLEAR");
  both(report("The Dock Office wrote that"), report("The Dock Office wrote that"), "CLEAR");
  both(report("The Dock Office wrote that"), report("The Pier Office wrote that"), "HOLD");
  both(report("The Dock office wrote that"), report("Our Dock Office wrote that"), "HOLD");
  both(report("The dock office wrote that"), report("The Dock Office wrote that"), "HOLD");
});
test("inv19 reporter 3b: the/our/this before a closed reporter noun is grammar; noun, number and verb are identity", () => {
  both(report("Our organiser noted that"), report("The organiser noted that"), "CLEAR");
  both(report("This organiser noted that"), report("Our organiser noted that"), "CLEAR");
  both(report("The organiser noted that"), report("The organisers noted that"), "HOLD");
  both(report("The organiser noted that"), report("The organiser wrote that"), "HOLD");
  both(report("Our organiser noted that"), one("Refunds are open.", "F9", status("Refunds", "open")), "HOLD");
});
test("inv19 alias 3c: a common and a proper synonym of one id CLEAR as subject and object; a wrong proper spelling HOLDs", () => {
  const subj = (s: string) => one(`${s} includes lockers.`, "F6", include(s, "lockers"));
  const obj = (o: string) => one(`The workshop includes ${o}.`, "F6", include("The workshop", o));
  for (const f of [subj, obj]) {
    both(f("Info Booth"), f("Welcome Kiosk"), "CLEAR");
    both(f("info booth"), f("Welcome Kiosk"), "CLEAR");
    both(f("West Lobby"), f("Lobby West"), "CLEAR");
    both(f("Info Booth"), f("Welcome kiosk"), "HOLD");
    both(f("Info Booth"), f("WELCOME KIOSK"), "HOLD");
    both(f("Info Booth"), f("Side Door"), "HOLD");
  }
});

// source scan ---------------------------------------------------------------
const PIPE = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
const PARSE = readFileSync(new URL("../src/parse.ts", import.meta.url), "utf8");
const code = (s: string) => s.split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
const body = (srcText: string, header: string) => {
  const i = srcText.indexOf(header);
  assert.ok(i >= 0, `missing ${header}`);
  return srcText.slice(i, srcText.indexOf("\n}\n", i));
};
test("inv19 scan: every LINK comparison passes linkReason, whose first rule is the network-shape check", () => {
  const p = code(PIPE);
  const lr = body(p, "function linkReason(");
  assert.match(lr.split("\n")[1], /if \(!URI_SCHEME\.test\(link\) && networkShaped\(link\)\) return "url form";/);
  // normalizeUrl is called in exactly one place, right after the linkReason gate
  const calls = [...p.matchAll(/normalizeUrl\(/g)].length;
  assert.equal(calls, 1, "normalizeUrl must have exactly one call site");
  const at = p.indexOf("normalizeUrl(roles.link)");
  const gate = p.lastIndexOf("const lr = linkReason(roles.link.trim());", at);
  assert.ok(gate > 0 && at - gate < 200, "the LINK object is built right after the linkReason gate");
  assert.match(p.slice(gate, at), /if \(lr\) return \{ \.\.\.base, subjectKey, kind: "hold", reason: lr \};/);
  assert.equal([...p.matchAll(/linkReason\(/g)].length, 2, "one definition, one call");
  const nu = body(code(PARSE), "export function normalizeUrl(");
  assert.ok(!/pathname\)\.replace/.test(nu), "the path trailing slash is not folded");
  assert.match(nu, /emptyQuery/);
  assert.match(nu, /emptyFragment/);
  const ai = body(p, "function aliasIdentity(");
  assert.ok(!/case:\*declared\*|proper-form/.test(ai), "common and proper synonyms share canonKey");
  assert.equal([...ai.matchAll(/canonKey\(base\)/g)].length, 2);
  const rp = body(p, "export function parseReportPrefix(");
  assert.match(rp, /aliasIdentity\(key, exact\.slice\(0, best\)\.join\(" "\), key, policy\)/);
});
