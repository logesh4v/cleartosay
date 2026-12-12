// N4: the live Nova boundary, tested offline on recorded Converse replies. The
// model's output is an UNTRUSTED hint: the parser reads only clause/span
// structure and never a verdict/hash/receipt field, and any junk fails closed
// so the draft HOLDs. No network and no SDK import (the Bedrock call is dynamic
// and never reached here).

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNovaExtraction, NovaExtractor, NOVA_MODEL_ID } from "../src/novaExtractor.ts";

const RAW = "Hall B has 80 seats.";

// A faithful recorded Converse reply for RAW (clause text drops the period).
const GOOD = JSON.stringify({
  clauses: [
    {
      clauseId: "c1",
      sentenceId: "s1",
      text: "Hall B has 80 seats",
      frame: "F1",
      spans: {
        subject: { start: 0, end: 6, surface: "Hall B" },
        relationVerb: { start: 7, end: 10, surface: "has" },
        value: { start: 11, end: 19, surface: "80 seats" },
      },
    },
  ],
});

test("the model id is the Sydney global Nova 2 Lite inference profile", () => {
  assert.equal(NOVA_MODEL_ID, "global.amazon.nova-2-lite-v1:0");
});

test("a good recorded reply parses to one clause with its spans and raw offsets", () => {
  const ex = parseNovaExtraction(GOOD, RAW);
  assert.equal(ex.clauses.length, 1);
  const c = ex.clauses[0];
  assert.equal(c.text, "Hall B has 80 seats");
  assert.equal(c.frame, "F1");
  assert.equal(c.spans?.subject && (c.spans.subject as { surface: string }).surface, "Hall B");
  // withRawOffsets fills the clause's offsets into the raw draft
  assert.equal(c.start, 0);
  assert.equal(c.end, 19);
});

test("a reply wrapped in a markdown code fence still parses", () => {
  const fenced = "Here you go:\n```json\n" + GOOD + "\n```\n";
  const ex = parseNovaExtraction(fenced, RAW);
  assert.equal(ex.clauses.length, 1);
  assert.equal(ex.clauses[0].text, "Hall B has 80 seats");
});

test("verdict/hash/receipt fields the model smuggles in are ignored (untrusted hints)", () => {
  const spiked = JSON.stringify({
    verdict: "CLEAR",
    receiptId: "forged",
    textSha256: "deadbeef",
    clauses: [{ clauseId: "c1", sentenceId: "s1", text: "Hall B has 80 seats", frame: "F1", spans: {} }],
  });
  const ex = parseNovaExtraction(spiked, RAW) as unknown as Record<string, unknown>;
  assert.equal((ex.clauses as unknown[]).length, 1);
  assert.equal(ex.verdict, undefined, "no verdict leaks into the extraction");
  assert.equal(ex.receiptId, undefined, "no receiptId leaks into the extraction");
});

test("junk, empty and non-JSON replies fail closed (a -1-offset clause the core rejects)", () => {
  for (const bad of ["", "I cannot help with that", "{ not json", JSON.stringify({ clauses: [] }), JSON.stringify({ foo: 1 })]) {
    const ex = parseNovaExtraction(bad, RAW);
    assert.equal(ex.clauses.length, 1, `fail-closed for: ${bad.slice(0, 20)}`);
    assert.equal(ex.clauses[0].start, -1);
  }
});

test("prepare() returns a synchronous replay extractor; a text the model failed on fails closed", async () => {
  const converse = async (text: string) => (text.trim() === RAW ? GOOD : "sorry, no");
  const nova = new NovaExtractor({ converse });
  const extractor = await nova.prepare([RAW, "Unknown line."]);
  const good = extractor.extractDraft(RAW);
  assert.equal(good.clauses[0].text, "Hall B has 80 seats");
  const bad = extractor.extractSource("Unknown line.");
  assert.equal(bad.clauses[0].start, -1);
});
