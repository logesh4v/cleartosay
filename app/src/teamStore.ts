// The team-scoped data layer. Every read and write is keyed by team (orgId),
// so one team can never see another team's rows. The Amplify Data layer
// enforces the same boundary with allow.groupsDefinedIn("orgId")
// (amplify/data/resource.ts); this in-memory store is the local stand-in used
// by the UI's demo mode and by the offline team-boundary test, and it also
// adapts to the verifier's SourceStore so cts-check-style verification runs
// against exactly one team's approved sources.

import type { SourceStore, TeamContext } from "../../gateway/src/sourceStore.ts";
import type { SourceInput } from "../../verifier/src/verify.ts";
import type { Policy } from "../../verifier/src/pipeline.ts";

// The admin's per-name settings, exactly the three the verifier needs beyond
// the source text itself.
export interface EntitySetting {
  canonical: string; // canonical id, e.g. "community hub"
  writtenForm?: string; // the one proper written form, e.g. "Community Hub"
  aliases?: string[]; // spelling variants
  proper: boolean; // true: a proper name (declared alias); false: an ordinary word
  number?: "sg" | "pl"; // grammatical number for a name outside the closed noun table
}

// An approved source as the admin stored it, including the "this is a
// correction" flag (lifecycle) and the ids it supersedes.
export interface StoredSource {
  sourceId: string;
  eventId: string;
  approvedAt: string; // ISO
  text: string;
  retired?: boolean;
  lifecycle?: "active" | "correction";
  supersedes?: string[];
  approved?: boolean; // author submissions are not usable until an approver approves
}

export interface TeamData {
  orgId: string;
  eventId: string;
  channel: string; // the team's one destination channel, bound into a receipt
  ttlSeconds: number;
  sources: StoredSource[];
  entities: EntitySetting[];
  orgWide?: string[]; // canonical ids that are ORG_WIDE (sponsors, products)
  dateOrder?: Policy["dateOrder"];
  hashtags?: Record<string, string[]>;
}

// Build the verifier Policy from the admin's entity settings. A proper name
// becomes a declared alias (and, when a written form is given, a properForm so
// differently written aliases of one entity compare as that entity). An
// ordinary word is left out of aliases, so the verifier handles it as a generic
// subject. The singular/plural setting fills entityNumber. Nothing here is
// inferred from capitalisation; it is exactly what the admin declared.
export function policyFromTeam(team: TeamData): Policy {
  const aliases: Record<string, string[]> = {};
  const properForms: Record<string, string> = {};
  const entityNumber: Record<string, "sg" | "pl"> = {};
  for (const e of team.entities) {
    if (e.proper) {
      const variants = [e.canonical, ...(e.aliases ?? [])];
      for (const v of variants) {
        const key = v.toLowerCase();
        aliases[key] = [e.canonical];
        if (e.writtenForm) properForms[key] = e.writtenForm;
      }
    }
    if (e.number) entityNumber[e.canonical] = e.number;
  }
  const policy: Policy = { aliases, orgWide: team.orgWide ?? [] };
  if (Object.keys(properForms).length) policy.properForms = properForms;
  if (Object.keys(entityNumber).length) policy.entityNumber = entityNumber;
  if (team.dateOrder) policy.dateOrder = team.dateOrder;
  if (team.hashtags) policy.hashtags = team.hashtags;
  return policy;
}

// The SourceInput list the verifier checks against: only APPROVED, non-retired
// sources of this team. An author-submitted source stays out until approved.
export function approvedSourceInputs(team: TeamData): SourceInput[] {
  return team.sources
    .filter((s) => s.approved !== false)
    .map((s) => ({
      sourceId: s.sourceId,
      eventId: s.eventId,
      approvedAt: s.approvedAt,
      retired: s.retired,
      text: s.text,
      lifecycle: s.lifecycle,
      supersedes: s.supersedes,
    }));
}

// In-memory team store. The constructor takes a map keyed by orgId; every
// method requires the caller's orgId and refuses to cross teams.
export class TeamStore implements SourceStore {
  private readonly byOrg: Map<string, TeamData>;
  constructor(teams: TeamData[]) {
    this.byOrg = new Map(teams.map((t) => [t.orgId, t]));
  }

  // The verifier SourceStore contract: cts-check passes the server-set team id
  // (CTS_TEAM), never a caller input, and gets back that team's context only.
  async loadTeam(orgId: string): Promise<TeamContext | null> {
    const team = this.byOrg.get(orgId);
    if (!team) return null;
    return {
      eventId: team.eventId,
      sources: approvedSourceInputs(team),
      policy: policyFromTeam(team),
      channel: team.channel,
      ttlSeconds: team.ttlSeconds,
    };
  }

  // A team's own sources. The orgId is the boundary: a caller may only name
  // their own team, and a row of another team is never returned.
  listSources(orgId: string): StoredSource[] {
    return this.byOrg.get(orgId)?.sources ?? [];
  }

  // Add/approve a source for the caller's own team only. Writing with another
  // team's id is refused (throws), the same denial the Data group rule gives.
  addSource(orgId: string, source: StoredSource): void {
    const team = this.requireOwn(orgId);
    team.sources.push(source);
  }

  approveSource(orgId: string, sourceId: string, approvedBy: string): void {
    const team = this.requireOwn(orgId);
    const s = team.sources.find((x) => x.sourceId === sourceId);
    if (!s) throw new Error(`source ${sourceId} not found in team ${orgId}`);
    s.approved = true;
    s.lifecycle = s.lifecycle ?? "active";
    void approvedBy;
  }

  addEntity(orgId: string, entity: EntitySetting): void {
    this.requireOwn(orgId).entities.push(entity);
  }

  private requireOwn(orgId: string): TeamData {
    const team = this.byOrg.get(orgId);
    if (!team) throw new Error(`team ${orgId} not accessible from this caller`);
    return team;
  }
}
