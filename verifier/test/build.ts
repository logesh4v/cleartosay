// Compact builders for Nova-stub extractions and test cases. Test-only.

import type { Extraction, ExtractedClause, Roles, Connector } from "../src/extractor.ts";
import type { Frame } from "../src/types.ts";
import { StubExtractor } from "../src/extractor.ts";
import type { Policy } from "../src/pipeline.ts";
import { verify } from "../src/verify.ts";
import type { SourceInput } from "../src/verify.ts";

let gid = 0;
export function cl(text: string, frame: Frame, roles: Roles, connector: Connector = null, sentenceId = "s1"): ExtractedClause {
  return { clauseId: `c${++gid}`, sentenceId, text, frame, roles, connector };
}
export function framing(text: string, sentenceId = "s1"): ExtractedClause {
  return { clauseId: `c${++gid}`, sentenceId, text, kindHint: "framing" };
}
export function ex(...clauses: ExtractedClause[]): Extraction {
  return { clauses };
}

export interface SrcSpec {
  sourceId: string;
  eventId: string;
  approvedAt: string;
  retired?: boolean;
  text: string;
  ex: Extraction;
}

export interface Case {
  id: string;
  group: "named" | "adversarial" | "clear";
  expect: "CLEAR" | "HOLD";
  reason?: string;
  eventId: string;
  draftText: string;
  draftEx: Extraction;
  sources: SrcSpec[];
  policy?: Policy;
}

const BASE_ALIASES: Record<string, string[]> = {
  "hall a": ["hall a"], "hall b": ["hall b"], "hall c": ["hall c"],
  asha: ["asha"], meena: ["meena"], kiro: ["kiro"], bedrock: ["bedrock"],
  "acme cloud": ["acme cloud"], acme: ["acme cloud"],
  venue: ["venue"], room: ["room"],
};

export function defaultPolicy(extra?: Partial<Policy>): Policy {
  return {
    aliases: { ...BASE_ALIASES, ...(extra?.aliases ?? {}) },
    orgWide: ["acme cloud", ...(extra?.orgWide ?? [])],
  };
}

export function runCase(c: Case) {
  const table: Record<string, Extraction> = { [c.draftText.trim()]: c.draftEx };
  for (const s of c.sources) table[s.text.trim()] = s.ex;
  const extractor = new StubExtractor(table);
  const sources: SourceInput[] = c.sources.map((s) => ({
    sourceId: s.sourceId, eventId: s.eventId, approvedAt: s.approvedAt, retired: s.retired, text: s.text,
  }));
  return verify({ draft: c.draftText, eventId: c.eventId, sources, policy: c.policy ?? defaultPolicy() }, extractor);
}
