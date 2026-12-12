// D5 harness fixture loader (N4). The fixture is an owner-controlled, read-only
// JSON file with TWO teams (team-a and team-b), each with its approved sources,
// verifier policy, receipt TTL and its own receiver channel, plus the exact-match
// Nova markings for the D5 drafts and sources. It is a DENY-TEST HARNESS, not the
// product: production loads sources from Amplify Postgres (postgresSourceStore.ts)
// and markings from live Nova (novaExtractor.ts). The harness exists only so the
// D5 deny-test can create GENUINE CLEAR receipts: cts-check still runs the real
// verify() over these sources and stays the only receipt writer.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Extraction } from "../../verifier/src/extractor.ts";
import type { SourceInput } from "../../verifier/src/verify.ts";
import type { Policy } from "../../verifier/src/pipeline.ts";

export interface D5TeamSpec {
  eventId: string;
  sources: SourceInput[];
  policy: Policy;
  // Appended to CTS_D5_RECEIVER_BASE at load, so team-a and team-b resolve to
  // distinguishable destinations on the one receiver and a delivery log line
  // shows which team's channel was used (N7 wrong-channel / cross-team proof).
  channelSuffix: string;
  ttlSeconds: number;
}

export interface D5Fixture {
  teams: Record<string, D5TeamSpec>;
  // Keyed by exact (trimmed) clause/source text, the markings a faithful model
  // would return. Replayed by FixtureExtractor; unknown text fails closed.
  extractions: Record<string, Extraction>;
}

function defaultPath(): string {
  return fileURLToPath(new URL("../fixtures/d5-fixture.json", import.meta.url));
}

export function loadD5Fixture(path?: string): D5Fixture {
  const raw = readFileSync(path && path.length > 0 ? path : defaultPath(), "utf8");
  const parsed = JSON.parse(raw) as D5Fixture;
  if (!parsed || typeof parsed.teams !== "object" || typeof parsed.extractions !== "object") {
    throw new Error("d5-fixture.json: missing teams or extractions");
  }
  return parsed;
}
