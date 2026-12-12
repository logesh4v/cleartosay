// The Publish seam. Publishing is the ONE real agent action: after deploy it
// goes through the AgentCore Gateway (assume cts-agent-invoker, call cts-check
// to get a fresh receipt for the exact text, then cts-publish, which the
// gateway Cedar policy governs). None of that exists locally and this build
// does not stand it up, so Publish is stubbed behind this one interface and
// NEVER reports a fake success: the stub returns state "not_wired" with a plain
// message. The UI shows that state as "not wired yet", not as published.
//
// Wiring notes for later live here and in ../../gateway/AMPLIFY-WIRING-TODO.md.

export interface PublishRequest {
  orgId: string; // the caller's own team (server-set, never a cross-team id)
  decisionId: string; // the CLEAR decision being published
  channel: string; // the team's destination channel
  draftText: string; // the exact text that was cleared
  receiptId?: string; // a receipt minted by cts-check for this text, when present
}

export type PublishState = "not_wired" | "allow" | "deny" | "error";

export interface PublishResult {
  state: PublishState;
  detail: string;
  receiptId?: string;
  published: boolean; // only ever true on a real gateway "allow"
}

export interface PublishPort {
  publish(req: PublishRequest): Promise<PublishResult>;
}

// The local stub. It records the attempt and returns not_wired. It does not
// publish, does not mint a receipt, and does not claim success.
export class UnwiredPublishPort implements PublishPort {
  async publish(req: PublishRequest): Promise<PublishResult> {
    return {
      state: "not_wired",
      published: false,
      detail:
        "Publish is not wired in this local build. After deploy it will call the " +
        "AgentCore Gateway (cts-check then cts-publish, Cedar-governed) for team " +
        `${req.orgId}, channel ${req.channel}. No post was sent and no receipt was minted.`,
    };
  }
}
