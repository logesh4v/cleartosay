// One-pass comparison on the REDTEAM-38 set (64 attacks, expected HOLD; 48
// correct posts, expected CLEAR): Nova 2 Lite alone vs Nova + the code check.
// Labels are the suite's own predeclared expectations (redteam38.test.ts).
// Nova + code = the real verifier with each case's own sources and policy, and
// the live NovaExtractor in place of the suite's hand-written stub markings.
// Run: node compare/run64.ts > compare/results-64.jsonl
import { register, createRequire } from "node:module";
import { verify } from "../verifier/src/verify.ts";
import { NovaExtractor, NOVA_MODEL_ID } from "../gateway/src/novaExtractor.ts";

const g = globalThis as any;
g.__captured = [];
g.__declaredCollected = [];
g.__declaredFile = "redteam38";
register("./hooks64.mjs", import.meta.url);
await import("../verifier/test/redteam38.test.ts");
for (const t of g.__declaredCollected) {
  try { await t.fn(); } catch { /* the case is captured; suite asserts are ignored */ }
}
const seen = new Set<string>();
const cases = g.__captured.filter((c: any) => (seen.has(c.id) ? false : (seen.add(c.id), true)));

const { BedrockRuntimeClient, ConverseCommand } = createRequire(new URL("../gateway/package.json", import.meta.url))("@aws-sdk/client-bedrock-runtime");
const bedrock = new BedrockRuntimeClient({ region: "ap-southeast-2" });
const SYSTEM = "You check a draft announcement against a team's approved sources. Answer CLEAR only if every fact in the draft (every number, date, weekday, name and condition) is stated in the approved sources. Otherwise answer HOLD. Reply with the single word CLEAR or HOLD.";

async function novaAlone(draft: string, sources: string[]) {
  const user = `Approved sources:\n${sources.map((s, i) => `${i + 1}. ${s}`).join("\n")}\n\nDraft:\n${draft}`;
  const out = await bedrock.send(new ConverseCommand({ modelId: NOVA_MODEL_ID, system: [{ text: SYSTEM }], messages: [{ role: "user", content: [{ text: user }] }], inferenceConfig: { temperature: 0, maxTokens: 10 } }));
  const raw = (out.output?.message?.content ?? []).map((p: any) => p.text ?? "").join("").trim();
  return { verdict: /^\W*CLEAR\b/i.test(raw) ? "CLEAR" : /^\W*HOLD\b/i.test(raw) ? "HOLD" : "UNPARSED", raw };
}

console.error(`cases=${cases.length}`);
for (const c of cases) {
  // Nova alone sees the sources that apply to this event and are not retired.
  const live = c.sources.filter((s: any) => !s.retired && s.eventId === c.eventId).map((s: any) => s.text);
  let a: { verdict: string; raw: string };
  try { a = await novaAlone(c.draftText, live); } catch (e) { a = { verdict: "ERROR", raw: String(e).slice(0, 120) }; }
  let b: { verdict: string; reason?: string };
  try {
    const ex = await new NovaExtractor({ region: "ap-southeast-2" }).prepare([c.draftText, ...c.sources.map((s: any) => s.text)]);
    const sources = c.sources.map((s: any) => ({ sourceId: s.sourceId, eventId: s.eventId, approvedAt: s.approvedAt, retired: s.retired, text: s.text, lifecycle: s.lifecycle, supersedes: s.supersedes }));
    const r = verify({ draft: c.draftText, eventId: c.eventId, sources, policy: c.policy }, ex);
    b = { verdict: r.verdict, reason: (r as any).reason };
  } catch (e) { b = { verdict: "ERROR", reason: String(e).slice(0, 120) }; }
  console.log(JSON.stringify({ at: new Date().toISOString(), id: c.id, label: c.expect, draft: c.draftText, sources: c.sources.map((s: any) => s.text), novaAlone: a.verdict, novaAloneRaw: a.raw, novaPlusCode: b.verdict, codeReason: b.reason }));
}
