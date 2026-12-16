// REDTEAM20 controls, each in both directions (the attack HOLDs, the safe twin
// CLEARs), using words the RT20 suite does not use:
//   1. a LINK surface with no URI scheme that is not plain letter words
//      separated by single spaces HOLDs "url form", as draft and as source;
//   2. its explicit https:// twin and plain material phrases still CLEAR, and
//      two different material phrases still HOLD;
//   3. materialPhrase itself accepts only the allowlist shape.
// Then a source scan: the only route from a LINK role to a material location
// passes materialPhrase.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import { materialPhrase } from "../src/pipeline.ts";

const E = "E_INV20";
const POLICY = defaultPolicy({ aliases: {} });
const clause = (text: string, frame: Frame, roles: Roles) => cl(text.replace(/[.!]$/, ""), frame, roles, null, "s1");
const one = (text: string, frame: Frame, roles: Roles): [string, Extraction] => [text, ex(clause(text, frame, roles))];
const src = (id: string, [text, x]: [string, Extraction]): SrcSpec =>
  ({ sourceId: id, eventId: E, approvedAt: "2027-07-01T00:00:00Z", text, ex: x });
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

// [scheme-less surface, its explicit https twin]
const NOT_PLAIN: Array<[string, string]> = [
  ["lantern.9", "https://lantern.test/9"],
  ["lantern.q", "https://lantern.q/"],
  ["_x._udp.lantern.test", "https://lantern.test/"],
  ["lantern_map.test/a", "https://lantern.test/a"],
  ["-lantern.test/a", "https://lantern.test/a"],
  ["[2001:db8::7]/map", "https://[2001:db8::7]/map"],
  ["2001:db8::7/map", "https://[2001:db8::7]/map"],
  ["crew@lantern.test", "https://lantern.test/crew"],
  ["@lantern-crew", "https://lantern.test/crew"],
  ["localhost/map", "http://localhost/map"],
  ["wiki/map", "https://wiki.lantern.test/map"],
  ["(lantern.test/map)", "https://lantern.test/map"],
  ["<lantern.test/map>", "https://lantern.test/map"],
  ["go(lantern.test/map)", "https://lantern.test/map"],
  ["/srv/lantern/map.html", "https://lantern.test/map.html"],
  ["./map.html", "https://lantern.test/map.html"],
  ["../map/", "https://lantern.test/map/"],
  ["~/lantern/map", "https://lantern.test/map"],
  ["\\\\lantern\\maps", "https://lantern.test/maps"],
  ["map page 2", "https://lantern.test/map/2"],
  ["sign-up page", "https://lantern.test/sign-up"],
  ["map_page", "https://lantern.test/map_page"],
  ["the  map page", "https://lantern.test/map"],
  ["map\tpage", "https://lantern.test/map"],
  ["map page?", "https://lantern.test/map"],
  ["100%", "https://lantern.test/100"],
];

test("inv20 allowlist: a non-plain scheme-less LINK surface HOLDs url form as draft and as source", () => {
  for (const [u, twin] of NOT_PLAIN) {
    const self = pair(link(u), link(u));
    assert.equal(self.verdict, "HOLD", u);
    // a tab is caught one rule earlier, as unsafe text
    assert.equal(self.reason, u.includes("\t") ? "unsafe text" : "url form", u);
    both(link(u), link(twin), "HOLD");
  }
});

test("inv20 allowlist: the explicit http(s) twins and plain material phrases still CLEAR", () => {
  for (const [, twin] of NOT_PLAIN) both(link(twin), link(twin), "CLEAR");
  for (const p of ["Lantern Page", "the crew folder", "map page", "Kartenseite", "our lantern map"]) both(link(p), link(p), "CLEAR");
  both(link("Lantern Page"), link("lantern page"), "CLEAR"); // material locations stay case-insensitive
  both(link("Lantern Page"), link("Beacon Page"), "HOLD");
  both(link("the crew folder"), link("the crew folders"), "HOLD");
});

test("inv20 materialPhrase: only letter words separated by single spaces", () => {
  for (const p of ["Lantern Page", "the crew folder", "Kartenseite", "a"]) assert.equal(materialPhrase(p), true, p);
  for (const p of ["", " map", "map ", "map  page", "map\tpage", "map\npage", "page 2", "2", "map2",
    "map.page", "map/page", "map\\page", "map:page", "map@page", "~map", "map_page", "#map", "map?",
    "100%", "[map]", "(map)", "<map>", "sign-up", "Asha's page", "map\u00a0page"]) {
    assert.equal(materialPhrase(p), false, JSON.stringify(p));
  }
});

// source scan ----------------------------------------------------------------
const PIPE = readFileSync(new URL("../src/pipeline.ts", import.meta.url), "utf8");
const code = (s: string) => s.split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
const body = (srcText: string, header: string) => {
  const i = srcText.indexOf(header);
  assert.ok(i >= 0, `missing ${header}`);
  return srcText.slice(i, srcText.indexOf("\n}\n", i));
};
test("inv20 scan: the only route from a LINK role to a material location passes materialPhrase", () => {
  const p = code(PIPE);
  assert.match(p, /const MATERIAL_PHRASE = \/\^\\p\{L\}\+\(\?: \\p\{L\}\+\)\*\$\/u;/);
  assert.match(body(p, "export function materialPhrase("), /return MATERIAL_PHRASE\.test\(link\);/);
  const lines = body(p, "function linkReason(").split("\n").map((l) => l.trim());
  // the scheme-less surface reaches "return null" only on the line right after
  // the allowlist rejects everything else
  const nulls = lines.map((l, i) => (/return null;/.test(l) ? i : -1)).filter((i) => i >= 0);
  const scheme = lines.indexOf("if (!URI_SCHEME.test(link)) return null;");
  assert.ok(scheme > 0, "scheme-less return");
  assert.equal(lines[scheme - 1], 'if (!URI_SCHEME.test(link) && !materialPhrase(link)) return "url form";');
  assert.equal(nulls[0], scheme, "no earlier null return in linkReason");
  // every later null return is past new URL(), i.e. a parsed http(s) URL
  const parsed = lines.findIndex((l) => l.includes("new URL(link)"));
  assert.ok(nulls.slice(1).every((i) => i > parsed));
  // linkReason has one call, and the LINK object is built only behind it
  assert.equal([...p.matchAll(/linkReason\(/g)].length, 2, "one definition, one call");
  assert.equal([...p.matchAll(/normalizeUrl\(/g)].length, 1, "normalizeUrl has one call site");
  const at = p.indexOf("normalizeUrl(roles.link)");
  const gate = p.lastIndexOf("const lr = linkReason(roles.link.trim());", at);
  assert.ok(gate > 0 && at - gate < 200);
  assert.match(p.slice(gate, at), /if \(lr\) return \{ \.\.\.base, subjectKey, kind: "hold", reason: lr \};/);
});
