// The public "Try it now" check (POST /api/try in server.ts): a real check for
// visitors who are not signed in, against a fixed copy of the demo team
// "Cloud Club - Build Day 2027": the five sources and three names that
// scripts/demo-setup.mjs seeds and the recorded results in web/examples.json
// use. The team is built the way gateway/src/postgresSourceStore.ts
// loadTeamData builds one from Postgres (names lower-cased, declared proper,
// singular), so a public check runs the same verifier on the same inputs as a
// signed-in check of the demo team.
//
// Amazon Nova 2 Lite marks the visitor's draft live on every check. The five
// sources' markings are cached per server instance for an hour, so a public
// check makes one Nova call. A source whose marking failed is not cached and
// replays fail-closed until it is asked again, which can only cause a HOLD.
// No receipt and no publish here: those stay behind sign-in.
import { TeamStore, type TeamData } from "../../app/src/teamStore.ts";
import { createExtractor } from "../../app/src/extractorPort.ts";
import { runCheck } from "../../app/src/verifyService.ts";
import { buildScreen, unknownTeamScreen, type ScreenModel } from "../../app/src/screen.ts";
import { CTS_REGION, NOVA_MODEL_ID } from "../../app/src/config.ts";
import type { Extractor, Extraction } from "../../verifier/src/extractor.ts";
import type { AsyncExtractorSource } from "../../gateway/src/checkTool.ts";

export const PUBLIC_SOURCES: [string, string][] = [
  ["3fa2697b-3d34-4ae4-a2fa-c1c4381d86d3", "The meetup is on 23 January 2027."],
  ["2a8293e1-6db3-4865-aee9-d10234b0fc3b", "Registration closes on 16 January 2027."],
  ["afd7fbe6-1205-4266-a194-5799c9e5f042", "Hall B has 80 seats."],
  ["440d1cd4-1009-40d2-ac1a-84e7f9b5b7e2", "Entry is free for students."],
  ["a01fa6ae-b71d-4b48-83a6-43fcffe421b1", "The talks cover Kiro and Bedrock."],
];
export const PUBLIC_NAMES = ["Hall B", "Kiro", "Bedrock"];

export const PUBLIC_TEAM: TeamData = {
  orgId: "public-demo",
  eventId: "E_MAR", // the teams.event_id default the demo team has
  channel: "app-check",
  ttlSeconds: 3600,
  sources: PUBLIC_SOURCES.map(([sourceId, text], i) => ({
    sourceId,
    eventId: "E_MAR",
    approvedAt: new Date(Date.UTC(2026, 11, 14, 15, i)).toISOString(), // seed order
    text,
    lifecycle: "active" as const,
    approved: true,
  })),
  entities: PUBLIC_NAMES.map((n) => ({ canonical: n.toLowerCase(), aliases: [n.toLowerCase()], proper: true, number: "sg" as const })),
  orgWide: [],
};
const STORE = new TeamStore([PUBLIC_TEAM]);
const SOURCE_TTL_MS = 60 * 60 * 1000;
const sourceMarks = new Map<string, { at: number; ex: Extractor }>();
const failed = (ex: Extraction) => ex.clauses.length === 0 || ex.clauses.some((c) => (c.start ?? -1) < 0);

const liveNova = (): AsyncExtractorSource =>
  createExtractor({ mode: "live", nova: { region: CTS_REGION, modelId: NOVA_MODEL_ID } }) as AsyncExtractorSource;

// The draft is marked now; each source comes from the hour cache, or is marked
// now (concurrently with the draft) when missing or stale.
async function publicExtractor(draft: string, nova: AsyncExtractorSource): Promise<Extractor> {
  const now = Date.now();
  const stale = PUBLIC_SOURCES.map(([, t]) => t).filter((t) => (sourceMarks.get(t.trim())?.at ?? 0) + SOURCE_TTL_MS < now);
  const [forDraft, ...forSources] = await Promise.all([nova.prepare([draft]), ...stale.map((t) => nova.prepare([t]))]);
  stale.forEach((t, i) => {
    if (!failed(forSources[i].extractSource(t))) sourceMarks.set(t.trim(), { at: now, ex: forSources[i] });
  });
  const fresh = new Map(stale.map((t, i) => [t.trim(), forSources[i]]));
  // a text that is neither fresh nor cached replays fail-closed through forDraft's lookup
  return {
    extractDraft: (text, eventId) => forDraft.extractDraft(text, eventId),
    extractSource: (text) => (fresh.get(text.trim()) ?? sourceMarks.get(text.trim())?.ex ?? forDraft).extractSource(text),
  };
}

// One public check. `nova` defaults to the live Nova 2 Lite extractor; tests
// pass a fixture source with the same prepare() shape.
export async function publicCheck(draft: string, nova: AsyncExtractorSource = liveNova()): Promise<{ screen: ScreenModel; cachedSources: number }> {
  const checked = await runCheck({ orgId: PUBLIC_TEAM.orgId, draft }, STORE, await publicExtractor(draft, nova));
  const screen = "error" in checked ? unknownTeamScreen() : buildScreen(checked);
  return { screen, cachedSources: PUBLIC_SOURCES.filter(([, t]) => sourceMarks.has(t.trim())).length };
}

// Tests only: forget the cached source markings.
export function clearPublicCache(): void {
  sourceMarks.clear();
}
