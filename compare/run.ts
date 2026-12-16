// One-run comparison (FIX-ROUND-1 step 4): Amazon Nova 2 Lite alone vs Nova +
// the deterministic code check, on the labelled drafts in drafts.json.
//  - "Nova alone": one Converse call per draft. Nova reads the sources and the
//    draft and answers CLEAR or HOLD itself.
//  - "Nova + code": the app's own path (runCheck + NovaExtractor, the code
//    deployed at this commit). Nova only marks spans; the verifier decides.
// Both use global.amazon.nova-2-lite-v1:0 in ap-southeast-2, temperature 0.
// Run: node compare/run.ts > compare/results-1.jsonl
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { TeamStore, type TeamData } from "../app/src/teamStore.ts";
import { createExtractor } from "../app/src/extractorPort.ts";
import { runCheck } from "../app/src/verifyService.ts";
import { buildScreen } from "../app/src/screen.ts";
import { NOVA_MODEL_ID } from "../gateway/src/novaExtractor.ts";

const spec = JSON.parse(readFileSync(new URL("./drafts.json", import.meta.url), "utf8"));
const team: TeamData = {
  orgId: "compare", eventId: "E_MAR", channel: "none", ttlSeconds: 3600,
  sources: spec.sources.map((text: string, i: number) => ({ sourceId: `s${i + 1}`, eventId: "E_MAR", approvedAt: new Date(Date.UTC(2026, 11, 1 + i)).toISOString(), text, lifecycle: "active" as const, approved: true })),
  entities: spec.names.map((n: string) => ({ canonical: n.toLowerCase(), aliases: [n.toLowerCase()], proper: true, number: "sg" as const })),
  orgWide: [],
};
const { BedrockRuntimeClient, ConverseCommand } = createRequire(new URL("../gateway/package.json", import.meta.url))("@aws-sdk/client-bedrock-runtime");
const bedrock = new BedrockRuntimeClient({ region: "ap-southeast-2" });
const SYSTEM = "You check a draft announcement against a team's approved sources. Answer CLEAR only if every fact in the draft (every number, date, weekday, name and condition) is stated in the approved sources. Otherwise answer HOLD. Reply with the single word CLEAR or HOLD.";

async function novaAlone(draft: string): Promise<{ verdict: string; raw: string }> {
  const user = `Approved sources:\n${spec.sources.map((s: string, i: number) => `${i + 1}. ${s}`).join("\n")}\n\nDraft:\n${draft}`;
  const out = await bedrock.send(new ConverseCommand({ modelId: NOVA_MODEL_ID, system: [{ text: SYSTEM }], messages: [{ role: "user", content: [{ text: user }] }], inferenceConfig: { temperature: 0, maxTokens: 10 } }));
  const raw = (out.output?.message?.content ?? []).map((p: any) => p.text ?? "").join("").trim();
  const verdict = /^\W*CLEAR\b/i.test(raw) ? "CLEAR" : /^\W*HOLD\b/i.test(raw) ? "HOLD" : "UNPARSED";
  return { verdict, raw };
}

async function novaPlusCode(draft: string): Promise<{ verdict: string; headline?: string }> {
  const ex = createExtractor({ mode: "live", nova: { region: "ap-southeast-2", modelId: NOVA_MODEL_ID } });
  const r = await runCheck({ orgId: "compare", draft }, new TeamStore([team]), ex);
  if ("error" in r) return { verdict: "ERROR" };
  const s = buildScreen(r) as any;
  return { verdict: s.verdict, headline: s.headline };
}

for (const d of spec.drafts) {
  const a = await novaAlone(d.draft);
  const b = await novaPlusCode(d.draft);
  console.log(JSON.stringify({ at: new Date().toISOString(), id: d.id, label: d.label, draft: d.draft, novaAlone: a.verdict, novaAloneRaw: a.raw, novaPlusCode: b.verdict, codeReason: b.headline }));
}
