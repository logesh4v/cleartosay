// The real SourceStore, reading a team's approved sources, verifier policy,
// destination channel and receipt TTL from Amplify Postgres (tenant-scoped, row
// level security keyed by team). NOT built yet; see GATEWAY-FIX-1.md "What the
// real SourceStore needs" for the exact table/columns, connection and IAM. The
// local InMemorySourceStore fake in sourceStore.ts stands in for it in tests.

import type { SourceStore, TeamContext } from "./sourceStore.ts";

export class PostgresSourceStore implements SourceStore {
  async loadTeam(_team: string): Promise<TeamContext | null> {
    throw new Error("PostgresSourceStore not implemented: the Amplify Postgres source store is not built yet");
  }
}
