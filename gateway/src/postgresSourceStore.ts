// The real SourceStore: reads a team's approved sources and declared names from
// the ClearToSay Amplify Gen 3 managed Postgres through its Data API
// (`<backend>/rest/<table>`, PostgREST syntax), AS THE SIGNED-IN USER.
//
// TEAM BOUNDARY: every request carries the user's own JWT, so Postgres row
// level security (app-gen3/migrations, policy "member of the team") decides
// which rows exist for this call. A user who is not a member of the bound team
// sees no team row, and loadTeam returns null (cts-check then HOLDs
// unknown_team). No key that bypasses RLS is used anywhere.
//
// WHICH TEAM: the caller never names the gateway tenant (N5); that is the
// server-set CTS_TEAM ("team-a"). The Postgres team is the one the user picked
// in the app (appTeamId on the cts-check event). It is not trusted: RLS under
// the user's own JWT decides whether any row of it is visible, so a user can
// only check against a team they are a member of. The destination channel and receipt TTL are admin configuration
// too (CTS_CHANNEL, CTS_RECEIPT_TTL); the publish Lambda's host allow-list
// still guards the channel.
// shortcut: every app team shares one gateway tenant and one CTS_CHANNEL, so
// all teams publish to the same receiver; give each team its own channel
// column when real teams need separate destinations.
//
// The row -> verifier mapping (policyFromTeam, approvedSourceInputs) is the
// app's own, so the app's Check and cts-check judge the same team the same way.

import type { SourceStore, TeamContext } from "./sourceStore.ts";
import { policyFromTeam, approvedSourceInputs } from "../../app/src/teamStore.ts";
import type { TeamData } from "../../app/src/teamStore.ts";

export interface DataApiConfig {
  url: string; // AMPLIFY_BACKEND_URL of the app's environment
  key: string; // the publishable key (a client key; RLS protects the data)
}

export type FetchLike = (url: string, init: { headers: Record<string, string> }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

async function getRows(api: DataApiConfig, jwt: string, path: string, f: FetchLike): Promise<any[]> {
  const res = await f(`${api.url.replace(/\/$/, "")}/rest/${path}`, {
    headers: { apikey: api.key, authorization: `Bearer ${jwt}`, accept: "application/json" },
  });
  if (!res.ok) throw new Error(`data api ${path.split("?")[0]}: HTTP ${res.status}`);
  const body = await res.json();
  if (!Array.isArray(body)) throw new Error(`data api ${path.split("?")[0]}: not a row list`);
  return body;
}

// Load one team as the user sees it under RLS. null = not a member, or no such
// team: the caller learns nothing about other teams. Shared by the app's
// /api/check (through its SDK client) shape and by cts-check.
export async function loadTeamData(
  api: DataApiConfig,
  jwt: string,
  teamId: string,
  opts: { channel: string; ttlSeconds: number; fetch?: FetchLike },
): Promise<TeamData | null> {
  if (!UUID.test(teamId)) throw new Error("team id is not a uuid");
  if (!JWT.test(jwt)) return null;
  const f = opts.fetch ?? (fetch as unknown as FetchLike);
  const id = encodeURIComponent(teamId);
  const teams = await getRows(api, jwt, `teams?select=id,event_id&id=eq.${id}`, f);
  if (teams.length !== 1) return null;
  const [src, ent] = await Promise.all([
    getRows(api, jwt, `sources?select=id,text,lifecycle,approved,approved_at&team_id=eq.${id}&order=approved_at.asc`, f),
    getRows(api, jwt, `entities?select=canonical,proper,number&team_id=eq.${id}`, f),
  ]);
  const eventId = String(teams[0].event_id);
  return {
    orgId: teamId,
    eventId,
    channel: opts.channel,
    ttlSeconds: opts.ttlSeconds,
    sources: src.map((s) => ({
      sourceId: String(s.id),
      eventId,
      approvedAt: new Date(s.approved_at).toISOString(),
      text: String(s.text),
      lifecycle: s.lifecycle === "correction" ? ("correction" as const) : ("active" as const),
      approved: s.approved !== false,
    })),
    entities: ent.map((e) => {
      const canonical = String(e.canonical).trim().toLowerCase();
      return { canonical, aliases: [canonical], proper: e.proper !== false, number: e.number === "pl" ? ("pl" as const) : e.number === "sg" ? ("sg" as const) : undefined };
    }),
    orgWide: [],
  };
}

export interface PostgresStoreConfig {
  api: DataApiConfig;
  tenant: string; // CTS_TEAM, the gateway tenant this function serves
  channel: string; // CTS_CHANNEL
  ttlSeconds: number; // CTS_RECEIPT_TTL
  fetch?: FetchLike;
}

// One store per cts-check call: it holds that call's user JWT.
export class PostgresSourceStore implements SourceStore {
  private readonly cfg: PostgresStoreConfig;
  private readonly userToken: string;
  private readonly appTeamId: string;
  constructor(cfg: PostgresStoreConfig, userToken: string, appTeamId: string) {
    this.cfg = cfg;
    this.userToken = userToken;
    this.appTeamId = appTeamId;
  }

  async loadTeam(team: string): Promise<TeamContext | null> {
    if (team !== this.cfg.tenant) return null;
    if (!UUID.test(this.appTeamId)) return null;
    const data = await loadTeamData(this.cfg.api, this.userToken, this.appTeamId, {
      channel: this.cfg.channel,
      ttlSeconds: this.cfg.ttlSeconds,
      fetch: this.cfg.fetch,
    });
    if (!data) return null;
    return {
      eventId: data.eventId,
      sources: approvedSourceInputs(data),
      policy: policyFromTeam(data),
      channel: data.channel,
      ttlSeconds: data.ttlSeconds,
    };
  }
}

// Read the store config from the function's environment. Any missing value is
// a misconfiguration: throw, so the function errors and mints nothing.
export function postgresConfigFromEnv(env: Record<string, string | undefined>, tenant: string): PostgresStoreConfig {
  const need = (k: string) => {
    const v = env[k];
    if (!v) throw new Error(`cts-check: ${k} is not set`);
    return v;
  };
  const ttl = Number(env.CTS_RECEIPT_TTL ?? "3600");
  if (!Number.isInteger(ttl) || ttl < 60 || ttl > 86400) throw new Error("cts-check: CTS_RECEIPT_TTL must be 60..86400");
  const url = need("CTS_DATA_API_URL");
  if (!/^https:\/\//.test(url)) throw new Error("cts-check: CTS_DATA_API_URL must be https");
  return { api: { url, key: need("CTS_DATA_API_KEY") }, tenant, channel: need("CTS_CHANNEL"), ttlSeconds: ttl };
}
