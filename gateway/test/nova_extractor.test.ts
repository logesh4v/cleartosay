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

// APP-DEPLOY-1 gap 2: live Nova 2 Lite replies recorded 2026-12-14 for these
// exact drafts. The surface is right; the offsets are not ("120 seats" ends at
// 19, one short; "1200" ends at 17, two long).
const LIVE_120 = '```json\n{"clauses":[{"clauseId":"c1","sentenceId":"s1","text":"Hall B has 120 seats.","frame":"F1","spans":{"subject":{"start":0,"end":6,"surface":"Hall B"},"relationVerb":{"start":7,"end":10,"surface":"has"},"value":{"start":11,"end":19,"surface":"120 seats"}}}]}\n```';
const LIVE_1200 = '{"clauses":[{"clauseId":"c1","sentenceId":"s1","text":"Hall B has 1200 seats.","frame":"F1","spans":{"subject":{"start":0,"end":6,"surface":"Hall B"},"relationVerb":{"start":7,"end":10,"surface":"has"},"value":{"start":11,"end":17,"surface":"1200"}}}]}';

function valueSpan(reply: string, raw: string) {
  const c = parseNovaExtraction(reply, raw).clauses[0];
  return c.spans!.value as { start: number; end: number; surface: string };
}

test("span repair: a miscounted end is fixed from the surface at the same start (live '120 seats' and '1200')", () => {
  const v = valueSpan(LIVE_120, "Hall B has 120 seats.");
  assert.deepEqual(v, { start: 11, end: 20, surface: "120 seats" });
  assert.equal("Hall B has 120 seats.".slice(v.start, v.end), v.surface);
  const w = valueSpan(LIVE_1200, "Hall B has 1200 seats.");
  assert.deepEqual(w, { start: 11, end: 15, surface: "1200" });
});

test("span repair: a wrong start moves only to a unique occurrence; a repeated or absent surface is left for the core to reject", () => {
  const mk = (text: string, value: object) =>
    JSON.stringify({ clauses: [{ clauseId: "c1", sentenceId: "s1", text, frame: "F1", spans: { value } }] });
  // unique occurrence, wrong start -> moved
  assert.deepEqual(valueSpan(mk("Hall B has 120 seats.", { start: 3, end: 9, surface: "120 seats" }), "Hall B has 120 seats."), { start: 11, end: 20, surface: "120 seats" });
  // two occurrences, wrong start -> unchanged (ambiguous)
  const twice = "Room 12 has 12 seats.";
  assert.deepEqual(valueSpan(mk(twice, { start: 1, end: 3, surface: "12" }), twice), { start: 1, end: 3, surface: "12" });
  // surface not in the text -> unchanged; the surface is never rewritten
  assert.deepEqual(valueSpan(mk("Hall B has 120 seats.", { start: 11, end: 19, surface: "200 seats" }), "Hall B has 120 seats."), { start: 11, end: 19, surface: "200 seats" });
  // a correct span and the "implied" subject pass through untouched
  const ok = JSON.parse(mk("Hall B has 80 seats.", { start: 11, end: 19, surface: "80 seats" }));
  ok.clauses[0].spans.subject = "implied";
  const c = parseNovaExtraction(JSON.stringify(ok), "Hall B has 80 seats.").clauses[0];
  assert.equal(c.spans!.subject, "implied");
  assert.deepEqual(c.spans!.value, { start: 11, end: 19, surface: "80 seats" });
});

// Recorded live Converse reply, 2026-12-23, for the three-fact draft below. The
// first clause is 32 characters long, but Nova put the date span at {17, 33}
// (one past the end) and the subject at {0, 11}. String.slice clamps 33 to 32,
// so before the fix the slice equalled the surface, the span was kept, and the
// core rejected it out of bounds: HOLD "role span" on a correct draft.
const THREE = "The meetup is on 23 January 2027. Hall B has 80 seats. Entry is free for students.";
const LIVE_THREE = '```json { "clauses": [ { "clauseId": "c1", "sentenceId": "s1", "text": "The meetup is on 23 January 2027", "frame": "F4", "spans": { "subject": { "start": 0, "end": 11, "surface": "The meetup" }, "relationVerb": { "start": 12, "end": 16, "surface": "is on" }, "date": { "start": 17, "end": 33, "surface": "23 January 2027" } } }, { "clauseId": "c2", "sentenceId": "s1", "text": "Hall B has 80 seats", "frame": "F1", "spans": { "subject": { "start": 0, "end": 6, "surface": "Hall B" }, "relationVerb": { "start": 7, "end": 10, "surface": "has" }, "value": { "start": 11, "end": 17, "surface": "80 seats" } } }, { "clauseId": "c3", "sentenceId": "s1", "text": "Entry is free for students", "frame": "F9", "spans": { "subject": { "start": 0, "end": 5, "surface": "Entry" }, "status": { "start": 6, "end": 10, "surface": "free" }, "context": [ { "start": 11, "end": 21, "surface": "for students" } ] } } ] } ```';

test("span repair: an end past the clause text is not kept just because slice() clamps it (live date {17, 33} on 32 characters)", () => {
  const c = parseNovaExtraction(LIVE_THREE, THREE).clauses[0];
  assert.equal(c.text.length, 32);
  assert.deepEqual(c.spans!.date, { start: 17, end: 32, surface: "23 January 2027" });
  assert.deepEqual(c.spans!.subject, { start: 0, end: 10, surface: "The meetup" });
  assert.deepEqual(c.spans!.relationVerb, { start: 11, end: 16, surface: "is on" });
  // A surface that is not in the text still stays as sent, for the core to reject.
  const bad = JSON.stringify({ clauses: [{ clauseId: "c1", sentenceId: "s1", text: "Hall B has 80 seats", frame: "F1", spans: { value: { start: 11, end: 40, surface: "90 seats" } } }] });
  assert.deepEqual(parseNovaExtraction(bad, "Hall B has 80 seats.").clauses[0].spans!.value, { start: 11, end: 40, surface: "90 seats" });
});

test("span repair end to end: the live three-fact reply now CLEARs against its three sources; a wrong date still HOLDs on the date", async () => {
  const { verify } = await import("../../verifier/src/verify.ts");
  const { defaultPolicy } = await import("../../verifier/test/build.ts");
  const src = (text: string, frame: string, spans: object) =>
    "```json\n" + JSON.stringify({ clauses: [{ clauseId: "c1", sentenceId: "s1", text: text.replace(/\.$/, ""), frame, spans }] }) + "\n```";
  const S_DATE = "The meetup is on 23 January 2027.";
  const S_SEATS = "Hall B has 80 seats.";
  const S_FREE = "Entry is free for students.";
  const WRONG = "The meetup is on 24 January 2027. Hall B has 80 seats. Entry is free for students.";
  const replies: Record<string, string> = {
    [THREE]: LIVE_THREE,
    [WRONG]: LIVE_THREE.replace('"23 January 2027"', '"24 January 2027"').replace('"The meetup is on 23 January 2027"', '"The meetup is on 24 January 2027"'),
    [S_DATE]: src(S_DATE, "F4", { subject: { start: 0, end: 10, surface: "The meetup" }, relationVerb: { start: 11, end: 16, surface: "is on" }, date: { start: 17, end: 32, surface: "23 January 2027" } }),
    [S_SEATS]: src(S_SEATS, "F1", { subject: { start: 0, end: 6, surface: "Hall B" }, relationVerb: { start: 7, end: 10, surface: "has" }, value: { start: 11, end: 19, surface: "80 seats" } }),
    [S_FREE]: src(S_FREE, "F9", { subject: { start: 0, end: 5, surface: "Entry" }, status: { start: 9, end: 13, surface: "free" }, context: [{ start: 14, end: 26, surface: "for students" }] }),
  };
  const nova = new NovaExtractor({ converse: async (t) => replies[t.trim()] ?? "" });
  const sources = [S_DATE, S_SEATS, S_FREE].map((text, i) => ({ sourceId: `s${i + 1}`, eventId: "E_MAR", approvedAt: "2026-12-01T00:00:00.000Z", text }));
  const run = async (draft: string) =>
    verify({ draft, eventId: "E_MAR", sources, policy: defaultPolicy() }, await nova.prepare([draft, ...sources.map((s) => s.text)]));
  const ok = await run(THREE);
  assert.equal(ok.verdict, "CLEAR", `reason ${ok.reason}`);
  const held = await run(WRONG);
  assert.equal(held.verdict, "HOLD");
  assert.equal(held.reason, "slot date");
});

// Recorded live reply, 2026-12-23, for the source "Entry is free for students.":
// the context span names only "students" (and both offsets are off by a few).
const SRC_FREE = "Entry is free for students.";
const LIVE_SRC_FREE = '```json { "clauses": [ { "clauseId": "c1", "sentenceId": "s1", "text": "Entry is free for students.", "frame": "F9", "spans": { "subject": { "start": 0, "end": 5, "surface": "Entry" }, "status": { "start": 7, "end": 11, "surface": "free" }, "context": [ { "start": 15, "end": 23, "surface": "students" } ] } } ] } ```';

test("context repair: a condition span right after its preposition is widened to include it", () => {
  const c = parseNovaExtraction(LIVE_SRC_FREE, SRC_FREE).clauses[0];
  assert.deepEqual(c.spans!.status, { start: 9, end: 13, surface: "free" });
  assert.deepEqual(c.spans!.context, [{ start: 14, end: 26, surface: "for students" }]);
  const mk = (text: string, spans: object) => JSON.stringify({ clauses: [{ clauseId: "c1", sentenceId: "s1", text, frame: "F9", spans }] });
  // already includes the preposition: unchanged
  const full = parseNovaExtraction(mk("Entry is free for students", { subject: { start: 0, end: 5, surface: "Entry" }, status: { start: 9, end: 13, surface: "free" }, context: [{ start: 14, end: 26, surface: "for students" }] }), "Entry is free for students.").clauses[0];
  assert.deepEqual(full.spans!.context, [{ start: 14, end: 26, surface: "for students" }]);
  // the word before is not a preposition: unchanged
  const all = parseNovaExtraction(mk("Entry is free for all students", { subject: { start: 0, end: 5, surface: "Entry" }, status: { start: 9, end: 13, surface: "free" }, context: [{ start: 22, end: 30, surface: "students" }] }), "Entry is free for all students.").clauses[0];
  assert.deepEqual(all.spans!.context, [{ start: 22, end: 30, surface: "students" }]);
  // the preposition is inside another span: unchanged
  const taken = parseNovaExtraction(mk("Entry is free for students", { subject: { start: 0, end: 5, surface: "Entry" }, status: { start: 9, end: 17, surface: "free for" }, context: [{ start: 18, end: 26, surface: "students" }] }), "Entry is free for students.").clauses[0];
  assert.deepEqual(taken.spans!.context, [{ start: 18, end: 26, surface: "students" }]);
});

test("context repair end to end: draft 'for students' CLEARs against the live 'students' source marking; 'for everyone' and 'with students' still HOLD on the condition", async () => {
  const { verify } = await import("../../verifier/src/verify.ts");
  const { defaultPolicy } = await import("../../verifier/test/build.ts");
  const draftReply = (text: string, ctx: string) => JSON.stringify({ clauses: [{ clauseId: "c1", sentenceId: "s1", text, frame: "F9", spans: { subject: { start: 0, end: 5, surface: "Entry" }, status: { start: 9, end: 13, surface: "free" }, context: [{ start: text.indexOf(ctx), end: text.indexOf(ctx) + ctx.length, surface: ctx }] } }] });
  const replies: Record<string, string> = {
    [SRC_FREE]: LIVE_SRC_FREE,
    "Entry is free for students": draftReply("Entry is free for students", "for students"),
    "Entry is free for everyone": draftReply("Entry is free for everyone", "for everyone"),
    "Entry is free with students": draftReply("Entry is free with students", "with students"),
  };
  const nova = new NovaExtractor({ converse: async (t) => replies[t.trim()] ?? "" });
  const source = { sourceId: "s1", eventId: "E_MAR", approvedAt: "2026-12-01T00:00:00.000Z", text: SRC_FREE };
  const run = async (draft: string) =>
    verify({ draft, eventId: "E_MAR", sources: [source], policy: defaultPolicy() }, await nova.prepare([draft, source.text]));
  const ok = await run("Entry is free for students");
  assert.equal(ok.verdict, "CLEAR", `reason ${ok.reason}`);
  for (const wrong of ["Entry is free for everyone", "Entry is free with students"]) {
    const r = await run(wrong);
    assert.equal(r.verdict, "HOLD", wrong);
    assert.equal(r.reason, "slot context", wrong);
  }
});

test("span repair end to end: live '120 seats' vs source '80 seats' now HOLDs on the number, not on the span; the CLEAR control stays CLEAR", async () => {
  const { verify } = await import("../../verifier/src/verify.ts");
  const { defaultPolicy } = await import("../../verifier/test/build.ts");
  const LIVE_80 = '```json\n{"clauses":[{"clauseId":"c1","sentenceId":"s1","text":"Hall B has 80 seats.","frame":"F1","spans":{"subject":{"start":0,"end":6,"surface":"Hall B"},"relationVerb":{"start":7,"end":10,"surface":"has"},"value":{"start":11,"end":19,"surface":"80 seats"}}}]}\n```';
  const replies: Record<string, string> = { "Hall B has 80 seats.": LIVE_80, "Hall B has 120 seats.": LIVE_120 };
  const nova = new NovaExtractor({ converse: async (t) => replies[t.trim()] ?? "" });
  const source = { sourceId: "s1", eventId: "E_MAR", approvedAt: "2026-12-01T00:00:00.000Z", text: "Hall B has 80 seats." };
  const run = async (draft: string) =>
    verify({ draft, eventId: "E_MAR", sources: [source], policy: defaultPolicy() }, await nova.prepare([draft, source.text]));
  const hold = await run("Hall B has 120 seats.");
  assert.equal(hold.verdict, "HOLD");
  assert.notEqual(hold.reason, "role span");
  assert.equal(hold.reason, "slot number");
  assert.equal((await run("Hall B has 80 seats.")).verdict, "CLEAR");
});
