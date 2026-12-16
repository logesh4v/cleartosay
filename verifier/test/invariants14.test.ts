// Fix round 14 controls: subject words outside the closed common-word fold set
// are compared by their exact case-preserving surface (internal capitals too);
// only the closed common set folds case.

import { test } from "./known.ts";
import assert from "node:assert/strict";
import { cl, ex, runCase, defaultPolicy } from "./build.ts";
import type { Case, SrcSpec } from "./build.ts";
import type { Extraction, Roles } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";

const E = "E_INV14";
const POLICY = defaultPolicy({ aliases: { mckay: ["mckay"], github: ["github"], may: ["may"], guests: ["guests"], "the conference": ["the conference"] } });
const one = (text: string, frame: Frame, roles: Roles): Extraction => ex(cl(text.replace(/\.$/, ""), frame, roles));
const src = (id: string, text: string, x: Extraction): SrcSpec => ({ sourceId: id, eventId: E, approvedAt: "2027-06-01T00:00:00Z", text, ex: x });
const kase = (id: string, expect: "CLEAR" | "HOLD", draftText: string, draftEx: Extraction, sources: SrcSpec[]): Case =>
  ({ id, group: expect === "CLEAR" ? "clear" : "adversarial", expect, eventId: E, draftText, draftEx, sources, policy: POLICY });
const includes = (subject: string, object: string) => {
  const t = `${subject} includes ${object}.`;
  return [t, one(t, "F6", { subject, relationVerb: "includes", object })] as const;
};
const verdict = (draft: string, source: string, object = "maps") => {
  const [dt, dx] = includes(draft, object);
  const [st, sx] = includes(source, object);
  return runCase(kase(`${draft}/${source}`, "HOLD", dt, dx, [src("s", st, sx)])).verdict;
};

test("inv14 exact proper-name surface matches itself", () => {
  assert.equal(verdict("McKay", "McKay"), "CLEAR");
  assert.equal(verdict("GitHub", "GitHub", "folders"), "CLEAR");
});

test("inv14 internal capital is identity: McKay vs Mckay and GitHub vs Github HOLD both ways", () => {
  assert.equal(verdict("McKay", "Mckay"), "HOLD");
  assert.equal(verdict("Mckay", "McKay"), "HOLD");
  assert.equal(verdict("GitHub", "Github", "folders"), "HOLD");
  assert.equal(verdict("Github", "GitHub", "folders"), "HOLD");
});

test("inv14 round-13 May vs may still HOLDs, May vs May still CLEARs", () => {
  assert.equal(verdict("May", "may", "snacks"), "HOLD");
  assert.equal(verdict("May", "May", "snacks"), "CLEAR");
});

// REDTEAM16 (RT16-A04/A08) supersedes this control: a lower-case word at a
// sentence start is not normal writing, so "guests receive badges." keeps its
// own identity and no longer backs "Guests receive badges." (HOLD). The
// orthographic fold is kept: "Guests" at a sentence start == "guests" mid-clause.
test("inv14 a sentence-initial closed common word still folds case", () => {
  const d = "Guests receive badges.";
  const dx = one(d, "F8", { subject: "Guests", relationVerb: "receive", recipient: "Guests", object: "badges" });
  const st = "guests receive badges.";
  const sx = one(st, "F8", { subject: "guests", relationVerb: "receive", recipient: "guests", object: "badges" });
  assert.equal(runCase(kase("fold-guests", "HOLD", d, dx, [src("s", st, sx)])).verdict, "HOLD");
  assert.equal(verdict("The conference", "the conference", "snacks"), "CLEAR");
});
