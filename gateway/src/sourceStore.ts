// SourceStore - the boundary cts-check loads a team's approved sources through
// (B1). cts-check, not any caller, decides what text is checked against what
// sources: it is handed only { draft, team } and loads everything else here.
//
// The real implementation reads the team's approved sources, verifier policy,
// destination channel and receipt TTL from Amplify Postgres (tenant-scoped, row
// level security keyed by team). That store is NOT built yet; see GATEWAY-FIX-1.md
// "What the real SourceStore needs". This file ships the interface and a local
// in-memory fake so cts-check and its tests are exercised end to end now.

import type { SourceInput } from "../../verifier/src/verify.ts";
import type { Policy } from "../../verifier/src/pipeline.ts";

export interface TeamContext {
  eventId: string; // the event scope the draft is checked within
  sources: SourceInput[]; // the team's approved sources (admin-approved facts)
  policy: Policy; // the team's verifier policy (aliases, org-wide, hashtags ...)
  channel: string; // the team's ONE destination channel, bound into the receipt (M1)
  ttlSeconds: number; // receipt lifetime
}

export interface SourceStore {
  // Load the team's approved sources, policy, destination channel and receipt
  // TTL. Returns null for an unknown team. Server-side only: the draft author
  // cannot influence what is loaded here.
  loadTeam(team: string): Promise<TeamContext | null>;
}

// Local fake for tests and for the deterministic core until the Postgres store
// exists. Keyed by team id; a missing team returns null.
export class InMemorySourceStore implements SourceStore {
  private readonly byTeam: Record<string, TeamContext>;
  constructor(byTeam: Record<string, TeamContext>) {
    this.byTeam = byTeam;
  }
  async loadTeam(team: string): Promise<TeamContext | null> {
    return this.byTeam[team] ?? null;
  }
}
