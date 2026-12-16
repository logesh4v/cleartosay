// Pure parsers for the event an AgentCore Gateway Lambda target passes to each
// handler. The review confirmed against gateway-add-target-lambda.html that the
// inputSchema properties arrive as top-level event fields, so these read the
// top level. Kept pure (no SDK) so the unwrap is unit-tested under `node --test`
// with nothing installed (M6). Every field is coerced to the expected type; a
// missing field becomes an empty string and the tool logic then refuses it.

export interface CheckEvent {
  draft: string;
  // The signed-in user's Data API JWT, forwarded by the app's server function.
  // An authentication credential for Postgres RLS (postgresSourceStore.ts),
  // never a team, verdict or hash.
  userToken: string;
  // The app (Postgres) team the user picked in the app. Not trusted: it only
  // narrows which team rows are read, and RLS under userToken decides whether
  // this user may read them at all (a non-member sees no row -> unknown_team).
  // It never names the gateway tenant, the channel, the issuer or the verdict.
  appTeamId: string;
}
export interface VerifyEvent {
  receiptId: string;
}
export interface PublishEvent {
  receiptId: string;
  text: string;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

// Note: cts-check does not accept a caller gateway tenant. The tenant is the
// server-configured CTS_TEAM (N5), so any `team` field on the event is ignored
// here on purpose. appTeamId is the app's own team id, checked under RLS.
export function parseCheckEvent(event: unknown): CheckEvent {
  const e = (event ?? {}) as Record<string, unknown>;
  return { draft: str(e.draft), userToken: str(e.userToken), appTeamId: str(e.appTeamId) };
}

export function parseVerifyEvent(event: unknown): VerifyEvent {
  const e = (event ?? {}) as Record<string, unknown>;
  return { receiptId: str(e.receiptId) };
}

// Note: publish_post no longer accepts a caller channel. Delivery goes to the
// receipt's own stored channel (M1), so any channel field on the event is
// ignored here on purpose.
export function parsePublishEvent(event: unknown): PublishEvent {
  const e = (event ?? {}) as Record<string, unknown>;
  return { receiptId: str(e.receiptId), text: str(e.text) };
}
