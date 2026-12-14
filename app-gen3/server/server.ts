// ClearToSay Gen 3 server: the Node HTTP server the Amplify Node.js adapter
// runs for every request under /api. Everything else is the static two-screen
// page in public/.
//
//   GET  /api/config   backend URL + publishable key for the browser client
//                      (both are meant for clients; RLS protects the data)
//   POST /api/check    { teamId, draft } with the user's JWT -> CLEAR/HOLD
//   POST /api/publish  placeholder: always "not_wired", never a fake success
//
// /api/check reads the team's sources AS THE SIGNED-IN USER (their JWT goes to
// the Data API), so Postgres RLS decides which team rows exist for this call:
// a user who is not a member of teamId gets no team row and an "unknown team"
// HOLD. Nova (Amazon Nova 2 Lite, the only model this app calls) marks the
// clauses; the deterministic verifier owns the verdict.

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { TeamStore, type TeamData } from "../../app/src/teamStore.ts";
import { createExtractor } from "../../app/src/extractorPort.ts";
import { runCheck } from "../../app/src/verifyService.ts";
import { buildScreen, unknownTeamScreen } from "../../app/src/screen.ts";
import { UnwiredPublishPort } from "../../app/src/publishPort.ts";
import { CTS_REGION, NOVA_MODEL_ID } from "../../app/src/config.ts";

const MAX_BODY = 64 * 1024;
const MAX_DRAFT = 4000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const publisher = new UnwiredPublishPort();

function backendEnv() {
  const url = process.env.AMPLIFY_BACKEND_URL;
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown> | null> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY) return null;
    chunks.push(c as Buffer);
  }
  try {
    const v = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

function bearer(req: IncomingMessage): string | null {
  const h = req.headers.authorization ?? "";
  const m = /^Bearer\s+([A-Za-z0-9._-]+)$/.exec(h);
  return m ? m[1] : null;
}

// Load one team as the caller sees it under RLS. null = not a member (or no
// such team): the caller learns nothing about other teams.
async function loadTeamAsUser(jwt: string, teamId: string): Promise<TeamData | null> {
  const env = backendEnv();
  if (!env) throw new Error("backend not configured");
  const db = createClient(env.url, env.key, { webTokenProvider: () => jwt });
  const team = await db.from("teams").select("id, event_id").eq("id", teamId).maybeSingle();
  if (team.error) throw new Error(`teams: ${team.error.code} ${team.error.message}`);
  if (!team.data) return null;
  const [src, ent] = await Promise.all([
    db.from("sources").select("id, text, lifecycle, approved, approved_at").eq("team_id", teamId),
    db.from("entities").select("canonical, proper, number").eq("team_id", teamId),
  ]);
  if (src.error) throw new Error(`sources: ${src.error.code} ${src.error.message}`);
  if (ent.error) throw new Error(`entities: ${ent.error.code} ${ent.error.message}`);
  const eventId = String(team.data.event_id);
  return {
    orgId: teamId,
    eventId,
    channel: "not-wired",
    ttlSeconds: 3600,
    sources: (src.data ?? []).map((s: any) => ({
      sourceId: String(s.id),
      eventId,
      approvedAt: new Date(s.approved_at).toISOString(),
      text: String(s.text),
      lifecycle: s.lifecycle === "correction" ? "correction" : "active",
      approved: s.approved !== false,
    })),
    entities: (ent.data ?? []).map((e: any) => {
      const canonical = String(e.canonical).trim().toLowerCase();
      return { canonical, aliases: [canonical], proper: e.proper !== false, number: e.number === "pl" ? "pl" : e.number === "sg" ? "sg" : undefined };
    }),
    orgWide: [],
  };
}

async function onCheck(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const jwt = bearer(req);
  if (!jwt) return send(res, 401, { error: "sign in first" });
  const body = await readJson(req);
  const teamId = body?.teamId;
  const draft = body?.draft;
  if (typeof teamId !== "string" || !UUID.test(teamId)) return send(res, 400, { error: "teamId must be a team id" });
  if (typeof draft !== "string" || draft.trim().length === 0 || draft.length > MAX_DRAFT) {
    return send(res, 400, { error: `draft must be 1 to ${MAX_DRAFT} characters` });
  }
  const t0 = Date.now();
  const team = await loadTeamAsUser(jwt, teamId);
  if (!team) return send(res, 200, { screen: unknownTeamScreen(), model: NOVA_MODEL_ID, ms: Date.now() - t0 });
  const store = new TeamStore([team]);
  // Nova only: the model id is the gateway's pinned Amazon Nova 2 Lite profile.
  const extractor = createExtractor({ mode: "live", nova: { region: CTS_REGION, modelId: NOVA_MODEL_ID } });
  const checked = await runCheck({ orgId: teamId, draft }, store, extractor);
  const screen = "error" in checked ? unknownTeamScreen() : buildScreen(checked);
  console.log(JSON.stringify({ at: "check", verdict: screen.verdict, sources: team.sources.length, ms: Date.now() - t0 }));
  send(res, 200, { screen, model: NOVA_MODEL_ID, ms: Date.now() - t0 });
}

async function onPublish(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!bearer(req)) return send(res, 401, { error: "sign in first" });
  const body = await readJson(req);
  const r = await publisher.publish({
    orgId: String(body?.teamId ?? ""),
    decisionId: "preview",
    channel: "demo",
    draftText: String(body?.draft ?? ""),
  });
  // Same not_wired state as the shared stub, with wording for the hosted app.
  send(res, 200, {
    ...r,
    detail: "Publish is not connected yet. Nothing was posted and no receipt was minted. " +
      "It will go through the AgentCore Gateway once that wiring is approved.",
  });
}

const server = createServer(async (req, res) => {
  const path = (req.url ?? "/").split("?")[0];
  try {
    if (req.method === "GET" && path === "/api/config") {
      const env = backendEnv();
      return env ? send(res, 200, { backendUrl: env.url, publishableKey: env.key, region: CTS_REGION, model: NOVA_MODEL_ID })
                 : send(res, 503, { error: "backend not configured" });
    }
    if (req.method === "GET" && path === "/api/health") return send(res, 200, { ok: true });
    if (req.method === "POST" && path === "/api/check") return await onCheck(req, res);
    if (req.method === "POST" && path === "/api/publish") return await onPublish(req, res);
    send(res, 404, { error: "not found" });
  } catch (e) {
    console.error(JSON.stringify({ at: "error", path, message: e instanceof Error ? e.message : String(e) }));
    send(res, 500, { error: "server error" });
  }
});

server.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? "127.0.0.1");
