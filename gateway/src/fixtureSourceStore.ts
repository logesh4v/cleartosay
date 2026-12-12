// D5 harness SourceStore (N4). Reads the bundled read-only two-team fixture and
// returns a team's approved sources, policy, receipt TTL and its own channel.
// An unknown team returns null, so cts-check fails closed to HOLD. This is the
// deny-test stand-in for PostgresSourceStore; it is NOT the product.

import type { SourceStore, TeamContext } from "./sourceStore.ts";
import { loadD5Fixture } from "./d5Fixture.ts";
import type { D5Fixture } from "./d5Fixture.ts";

// The one receiver's base URL; each team's channelSuffix is appended so the two
// teams resolve to distinguishable destinations (N7). Invalid by default so a
// misconfigured harness cannot deliver anywhere real.
const RECEIVER_BASE = process.env.CTS_D5_RECEIVER_BASE ?? "https://cts-d5-receiver.invalid";

export class FixtureSourceStore implements SourceStore {
  private readonly fx: D5Fixture;
  private readonly base: string;
  constructor(path: string | undefined, receiverBase?: string) {
    this.fx = loadD5Fixture(path);
    this.base = receiverBase ?? RECEIVER_BASE;
  }

  async loadTeam(team: string): Promise<TeamContext | null> {
    const spec = this.fx.teams[team];
    if (!spec) return null;
    return {
      eventId: spec.eventId,
      sources: spec.sources,
      policy: spec.policy,
      channel: this.base + spec.channelSuffix,
      ttlSeconds: spec.ttlSeconds,
    };
  }
}
