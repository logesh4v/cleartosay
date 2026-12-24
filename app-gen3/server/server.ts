// ClearToSay Gen 3 server: the Node HTTP server the Amplify Node.js adapter
// runs for every request under /api. Everything else is the static two-screen
// page in public/.
//
//   GET  /api/config   backend URL + publishable key for the browser client
//                      (both are meant for clients; RLS protects the data)
//   POST /api/check    { teamId, draft } with the user's JWT -> CLEAR/HOLD
//   POST /api/try      { draft }, no sign-in -> CLEAR/HOLD against a fixed copy
//                      of the demo team's sources (own public budget, no publish)
//   POST /api/receipt  { teamId, draft } with the user's JWT -> invokes the
//                      production cts-check Lambda, which re-checks the exact
//                      text against that team (read under this user's RLS) and
//                      writes a receipt only on CLEAR
//   POST /api/publish  { receiptId, draft } with the user's JWT -> AgentCore
//                      Gateway get_verification + publish_post, as
//                      cts-agent-invoker, in one policy session
//
// AWS access: this server runs on Amplify compute with the environment role
// app-gen3/iam/cts-amplify-preview-role.json (full role-permissions mode). That
// role may invoke cts-check, assume cts-agent-invoker, and call the pinned Nova
// profile; nothing else. The browser gets no AWS credentials and no verdict
// comes from it: every answer is read from cts-check or the gateway.
//
// /api/check reads the team's sources AS THE SIGNED-IN USER (their JWT goes to
// the Data API), so Postgres RLS decides which team rows exist for this call:
// a user who is not a member of teamId gets no team row and an "unknown team"
// HOLD. Nova (Amazon Nova 2 Lite, the only model this app calls) marks the
// clauses; the deterministic verifier owns the verdict.

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { TeamStore, type TeamData } from "../../app/src/teamStore.ts";
import { loadTeamData } from "../../gateway/src/postgresSourceStore.ts";
import { requestReceipt, publishWithReceipt, makeAwsTransports, type Transports } from "../../gateway/src/appPublishClient.ts";
import { createExtractor } from "../../app/src/extractorPort.ts";
import { runCheck } from "../../app/src/verifyService.ts";
import { buildScreen, unknownTeamScreen } from "../../app/src/screen.ts";
import { CTS_REGION, NOVA_MODEL_ID } from "../../app/src/config.ts";
import { createHash, randomBytes } from "node:crypto";
import { publicCheck } from "./publicTry.ts";

const MAX_BODY = 64 * 1024;
const MAX_DRAFT = 4000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RECEIPT = /^[0-9a-f]{64}$/;

// The live gateway and the production cts-check (GATEWAY-LIVE-1 section 4).
// Not secrets; fixed here so the wiring is reviewable in code.
const PUBLISH = {
  region: CTS_REGION,
  checkFunction: "cts-check",
  invokerRoleArn: "arn:aws:iam::633898796092:role/cts-agent-invoker",
  gatewayUrl: "https://ctsgateway-default-cts-gateway-vk0eae1n7x.gateway.bedrock-agentcore.ap-southeast-2.amazonaws.com/mcp",
};
let transports: Promise<Transports> | null = null;
const aws = () => (transports ??= makeAwsTransports(PUBLISH));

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

// Load one team as the caller sees it under RLS (the same Data API reader
// cts-check uses). null = not a member (or no such team).
async function loadTeamAsUser(jwt: string, teamId: string): Promise<TeamData | null> {
  const env = backendEnv();
  if (!env) throw new Error("backend not configured");
  return loadTeamData(env, jwt, teamId, { channel: "app-check", ttlSeconds: 3600 });
}

// FIX-ROUND-2 (M5): spend one check from the caller's quota BEFORE any Nova
// call. The database function (migration 20261216091000) checks membership,
// counts the Nova calls this check will make (draft + each source), and
// enforces 100 checks per account per UTC day and 3000 Nova calls per month.
// Anything other than "ok" (including an error) means Nova is not called.
type Quota = "ok" | "not_member" | "account_daily_limit" | "monthly_nova_cap" | "sign_in" | "error";
async function takeQuota(jwt: string, teamId: string): Promise<Quota> {
  const env = backendEnv();
  if (!env) return "error";
  const r = await fetch(`${env.url.replace(/\/$/, "")}/rest/rpc/take_check_quota`, {
    method: "POST",
    headers: { apikey: env.key, authorization: `Bearer ${jwt}`, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ team: teamId }),
  });
  if (!r.ok) return r.status === 401 ? "sign_in" : "error";
  const v = await r.json().catch(() => null);
  return v === "ok" || v === "not_member" || v === "account_daily_limit" || v === "monthly_nova_cap" || v === "sign_in" ? v : "error";
}

const QUOTA_MESSAGE: Record<string, string> = {
  account_daily_limit: "This account has used its 100 checks for today (UTC). Try again tomorrow.",
  monthly_nova_cap: "The app has reached its monthly Amazon Nova call cap. Checks are paused until next month.",
  sign_in: "sign in first",
  error: "The usage check failed, so no check was run. Try again.",
};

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
  const quota = await takeQuota(jwt, teamId);
  if (quota === "not_member") return send(res, 200, { screen: unknownTeamScreen(), model: NOVA_MODEL_ID, ms: Date.now() - t0 });
  if (quota !== "ok") {
    console.log(JSON.stringify({ at: "check", refused: quota }));
    return send(res, quota === "sign_in" ? 401 : quota === "error" ? 503 : 429, { error: QUOTA_MESSAGE[quota], quota });
  }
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

// ---- public "Try it now" ---------------------------------------------------------
// POST /api/try { draft } with no sign-in: a real check against a fixed copy of
// the demo team "Cloud Club - Build Day 2027" (the five sources and three names
// that scripts/demo-setup.mjs seeds and the recorded results use), built the
// same way loadTeamData builds a team from Postgres. Amazon Nova 2 Lite marks
// the visitor's draft live on every check, and the deterministic verifier
// decides, exactly as for a signed-in check. The five sources' markings are
// cached per server instance for an hour, so a public check makes one Nova
// call. No receipt and no publish: those stay behind sign-in.
//
// Budget: take_public_quota (migration 20261225090000), 20 checks per visitor
// per UTC day and 1,500 a month, separate from the signed-in quota and its
// 3,000-call Nova cap, so visitors can never spend a judge's checks. The
// visitor key is the SHA-256 of the client IP and a salt that never leaves the
// server (CTS_VISITOR_SALT, else random per instance). No IP and no draft text
// is logged or stored.
const PUBLIC_MAX_DRAFT = 400;
const VISITOR_SALT = process.env.CTS_VISITOR_SALT || randomBytes(32).toString("hex");
const PUBLIC_MESSAGE: Record<string, string> = {
  visitor_daily_limit: "You have used today's 20 free checks (UTC day). Come back tomorrow, or sign in.",
  public_monthly_cap: "The public demo has used this month's 1,500 checks. The recorded results on this page show the same flow, and judges can sign in.",
  error: "The usage check failed, so no check was run. Try again.",
};

function visitorKey(req: IncomingMessage): string {
  // left-most X-Forwarded-For entry (the viewer as the CDN received it), else the socket
  const fwd = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim();
  const ip = fwd || req.socket.remoteAddress || "unknown";
  return createHash("sha256").update(`${VISITOR_SALT}|${ip}`).digest("hex");
}

async function takePublicQuota(who: string): Promise<string> {
  const env = backendEnv();
  if (!env) return "error";
  const r = await fetch(`${env.url.replace(/\/$/, "")}/rest/rpc/take_public_quota`, {
    method: "POST",
    headers: { apikey: env.key, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ who }),
  });
  if (!r.ok) return "error";
  const v = await r.json().catch(() => null);
  return v === "ok" || v === "visitor_daily_limit" || v === "public_monthly_cap" ? v : "error";
}

async function onTry(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = await readJson(req);
  const draft = body?.draft;
  if (typeof draft !== "string" || draft.trim().length === 0 || draft.length > PUBLIC_MAX_DRAFT) {
    return send(res, 400, { error: `draft must be 1 to ${PUBLIC_MAX_DRAFT} characters` });
  }
  const t0 = Date.now();
  const quota = await takePublicQuota(visitorKey(req));
  if (quota !== "ok") {
    console.log(JSON.stringify({ at: "try", refused: quota }));
    return send(res, quota === "error" ? 503 : 429, { error: PUBLIC_MESSAGE[quota] ?? PUBLIC_MESSAGE.error, quota });
  }
  const { screen, cachedSources } = await publicCheck(draft);
  console.log(JSON.stringify({ at: "try", verdict: screen.verdict, cachedSources, ms: Date.now() - t0 }));
  send(res, 200, { screen, model: NOVA_MODEL_ID, ms: Date.now() - t0 });
}

async function onReceipt(req: IncomingMessage, res: ServerResponse): Promise<void> {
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
  const quota = await takeQuota(jwt, teamId);
  if (quota === "not_member") return send(res, 200, { verdict: "HOLD", reason: "unknown_team", layer: "membership check" });
  if (quota !== "ok") {
    console.log(JSON.stringify({ at: "receipt", refused: quota }));
    return send(res, quota === "sign_in" ? 401 : quota === "error" ? 503 : 429, { error: QUOTA_MESSAGE[quota], quota });
  }
  const out = await requestReceipt(await aws(), draft, jwt, teamId);
  console.log(JSON.stringify({ at: "receipt", verdict: out.verdict, reason: out.reason, ms: Date.now() - t0 }));
  send(res, 200, { ...out, layer: out.verdict === "CLEAR" ? undefined : "cts-check verifier" });
}

async function onPublish(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!bearer(req)) return send(res, 401, { error: "sign in first" });
  const body = await readJson(req);
  const receiptId = body?.receiptId;
  const draft = body?.draft;
  if (typeof receiptId !== "string" || !RECEIPT.test(receiptId)) return send(res, 400, { error: "receiptId must be a receipt id" });
  if (typeof draft !== "string" || draft.length === 0 || draft.length > MAX_DRAFT) {
    return send(res, 400, { error: `draft must be 1 to ${MAX_DRAFT} characters` });
  }
  const t0 = Date.now();
  const out = await publishWithReceipt(await aws(), receiptId, draft);
  console.log(JSON.stringify({ at: "publish", published: out.published, reason: out.reason, layer: out.layer, ms: Date.now() - t0 }));
  send(res, 200, out);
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
    if (req.method === "POST" && path === "/api/try") return await onTry(req, res);
    if (req.method === "POST" && path === "/api/receipt") return await onReceipt(req, res);
    if (req.method === "POST" && path === "/api/publish") return await onPublish(req, res);
    send(res, 404, { error: "not found" });
  } catch (e) {
    console.error(JSON.stringify({ at: "error", path, message: e instanceof Error ? e.message : String(e) }));
    send(res, 500, { error: "server error" });
  }
});

server.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? "127.0.0.1");
