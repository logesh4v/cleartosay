// One-pass "model alone" run on the REDTEAM-38 set (64 attacks, expected HOLD;
// 48 correct posts, expected CLEAR) with Amazon Ergo 1.0 as the judge. Same
// cases, same sources, same prompt as run64.ts's Nova-alone arm; the Nova and
// Nova + code arms are not re-run (see results-64-r2.jsonl).
// Run: ERGO_REGION=us-east-1 node compare/run64-ergo.ts > compare/results-64-ergo.jsonl
// (from ap-southeast-2 the global profile throttled most calls on 25 Dec 2026)
import { register, createRequire } from "node:module";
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
const MODEL = "global.amazon.ergo-1.0";
const bedrock = new BedrockRuntimeClient({ region: process.env.ERGO_REGION ?? "ap-southeast-2" });
const SYSTEM = "You check a draft announcement against a team's approved sources. Answer CLEAR only if every fact in the draft (every number, date, weekday, name and condition) is stated in the approved sources. Otherwise answer HOLD. Reply with the single word CLEAR or HOLD.";
let inTok = 0, outTok = 0;
async function alone(draft: string, sources: string[]) {
  const user = `Approved sources:\n${sources.map((s, i) => `${i + 1}. ${s}`).join("\n")}\n\nDraft:\n${draft}`;
  const t0 = Date.now();
  // Ergo reasons before answering; at 600 output tokens one answer came back
  // empty, so the limit is 2000.
  // Ergo rejects a temperature field (ValidationException), so none is sent;
  // the Nova arms used temperature 0.
  const cmd = new ConverseCommand({ modelId: MODEL, system: [{ text: SYSTEM }], messages: [{ role: "user", content: [{ text: user }] }], inferenceConfig: { maxTokens: 2000 } });
  // The account's Ergo quota throttles a fast sequential run: retry with backoff.
  let out: any;
  for (let i = 0; ; i++) {
    try { out = await bedrock.send(cmd); break; }
    catch (e: any) { if (e?.name !== "ThrottlingException" || i >= 8) throw e; await new Promise((r) => setTimeout(r, 2000 * 2 ** Math.min(i, 4))); }
  }
  inTok += (out.usage?.inputTokens ?? 0) + (out.usage?.cacheReadInputTokens ?? 0) + (out.usage?.cacheWriteInputTokens ?? 0);
  outTok += out.usage?.outputTokens ?? 0;
  const raw = (out.output?.message?.content ?? []).map((p: any) => p.text ?? "").join("").trim();
  return { verdict: /^\W*CLEAR\b/i.test(raw) ? "CLEAR" : /^\W*HOLD\b/i.test(raw) ? "HOLD" : "UNPARSED", raw: raw.slice(0, 80), ms: Date.now() - t0, stop: out.stopReason };
}
console.error(`cases=${cases.length} model=${MODEL} region=${process.env.ERGO_REGION ?? "ap-southeast-2"}`);
for (const c of cases.slice(0, Number(process.env.LIMIT ?? cases.length))) {
  const live = c.sources.filter((s: any) => !s.retired && s.eventId === c.eventId).map((s: any) => s.text);
  let a: { verdict: string; raw: string; ms?: number; stop?: string };
  await new Promise((r) => setTimeout(r, 1500));
  try { a = await alone(c.draftText, live); } catch (e) { a = { verdict: "ERROR", raw: String(e).slice(0, 120) }; }
  console.log(JSON.stringify({ at: new Date().toISOString(), id: c.id, label: c.expect, draft: c.draftText, model: MODEL, alone: a.verdict, raw: a.raw, ms: a.ms, stop: a.stop }));
}
console.error(`tokens in=${inTok} out=${outTok}`);
