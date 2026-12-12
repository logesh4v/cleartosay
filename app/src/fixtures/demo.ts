// Demo data and fixture Nova markings for local runs and tests. Two teams, so
// the team boundary is real (team-b's source must never back team-a's draft),
// and one approved source that a draft either matches (CLEAR) or contradicts
// (HOLD). The synthetic running example from the spec: the Madurai Cloud Study
// Group, Hall B, 80 seats.
//
// The markings are built with the verifier's own test helper (cl/ex), which
// turns role strings into the offset spans a span-returning model emits. They
// are untrusted hints: the deterministic core re-derives every cue.

import { cl, ex } from "../../../verifier/test/build.ts";
import type { Extraction } from "../../../verifier/src/extractor.ts";
import type { TeamData } from "../teamStore.ts";

export const DEMO_EVENT = "E_MAR";
export const TEAM_A = "team-madurai";
export const TEAM_B = "team-chennai";

export const SRC_HALL_B = "Hall B has 80 seats.";
export const DRAFT_CLEAR = "Hall B has 80 seats.";
export const DRAFT_HOLD = "Hall B has 120 seats.";

// team-b's private source: never visible to team-a, and its figure differs so a
// cross-team leak would change team-a's verdict if the boundary failed.
export const SRC_TEAM_B = "Main Hall has 300 seats.";

export const demoTeams: TeamData[] = [
  {
    orgId: TEAM_A,
    eventId: DEMO_EVENT,
    channel: "#madurai-announce",
    ttlSeconds: 3600,
    sources: [
      {
        sourceId: "venue-email-2-feb",
        eventId: DEMO_EVENT,
        approvedAt: "2027-02-01",
        text: SRC_HALL_B,
        approved: true,
        lifecycle: "active",
      },
    ],
    entities: [
      // "Hall B" declared a proper name (becomes a declared alias) and singular.
      { canonical: "hall b", aliases: ["hall b"], proper: true, number: "sg" },
    ],
    orgWide: [],
  },
  {
    orgId: TEAM_B,
    eventId: DEMO_EVENT,
    channel: "#chennai-announce",
    ttlSeconds: 3600,
    sources: [
      {
        sourceId: "chennai-venue-1",
        eventId: DEMO_EVENT,
        approvedAt: "2027-02-01",
        text: SRC_TEAM_B,
        approved: true,
        lifecycle: "active",
      },
    ],
    entities: [{ canonical: "main hall", aliases: ["main hall"], proper: true, number: "sg" }],
    orgWide: [],
  },
];

// Fixture Nova markings, keyed by exact text. Covers both drafts and the source.
export const demoFixtureTable: Record<string, Extraction> = {
  [SRC_HALL_B]: ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })),
  [DRAFT_HOLD]: ex(cl("Hall B has 120 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "120 seats" })),
  [SRC_TEAM_B]: ex(cl("Main Hall has 300 seats", "F1", { subject: "Main Hall", relationVerb: "has", value: "300 seats" })),
};
