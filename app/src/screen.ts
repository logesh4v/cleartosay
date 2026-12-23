// CLEAR/HOLD screen logic. Turns a VerifyResult into the view model the author
// sees: one verdict, and either every fact beside the team's approved source
// lines (CLEAR), or the exact mismatch and a fix hint for each held claim
// (HOLD). Pure and deterministic, so it is unit-tested without a browser.

import type { VerifyResult, ClaimResult, Slots } from "../../verifier/src/types.ts";
import type { CheckResult } from "./verifyService.ts";

export interface SlotView {
  subject?: string;
  relation?: string;
  object?: string;
  recipient?: string;
  value?: string; // number [range] [unit], with comparator and negation shown
  date?: string;
  scope?: string; // authority tags + context
  tense?: string;
  modality?: string;
}

export interface FactRow {
  clauseId: string;
  text: string; // the draft clause, quoted
  slots: SlotView;
  sourceId?: string; // the approved source this fact matched exactly (CLEAR)
  sourceLine?: string; // that source's text, quoted beside the fact
}

export interface SourceLine {
  sourceId: string;
  text: string;
}

export interface HoldDetail {
  clauseId: string;
  draftQuote: string; // the clause that failed
  reason: string; // the verifier reason code, as shown
  differingSlots?: string[]; // which slots differ, when the reason is a mismatch
  sourceId?: string; // the source it conflicts with / the nearest source
  sourceLine?: string; // that source's text, quoted
  fixHint: string; // one next action
}

export interface ClearScreen {
  verdict: "CLEAR";
  facts: FactRow[]; // each matched exactly one approved source
  framing: string[]; // greeting / call-to-action clauses, not checked as facts
  sources: SourceLine[]; // the approved source lines for this event
}

export interface HoldScreen {
  verdict: "HOLD";
  headline: string; // the first blocking reason, one sentence
  details: HoldDetail[]; // every held fact clause, each with its own mismatch + fix
  framing: string[];
  // Additive (app UI): the fact clauses of this same draft that did match an
  // approved source, so the author sees which parts are fine. Present only
  // when there is at least one. It never changes the verdict: the draft is HOLD.
  cleared?: FactRow[];
}

export type ScreenModel = ClearScreen | HoldScreen;

// The verifier encodes a resolved entity key as
// "<canonical>|proper:<alias>|case:<WrittenForm>|". For display, show the
// written form when present, else the canonical head before the first "|".
export function readable(v: string | null | undefined): string | undefined {
  if (v == null) return undefined;
  const cased = v.match(/\|case:([^|]*)\|/);
  if (cased) return cased[1];
  const bar = v.indexOf("|");
  return bar >= 0 ? v.slice(0, bar) : v;
}

const num = (s: Slots): string | undefined => {
  if (s.number === null || s.number === undefined) return undefined;
  const cmp = s.comparator && s.comparator !== "EQ" ? `${s.comparator} ` : "";
  const range = s.numberHigh ? `-${s.numberHigh}` : "";
  const unit = s.unit && s.unit !== "NONE" ? ` ${s.unit}` : "";
  const neg = s.negation ? "NOT " : "";
  return `${neg}${cmp}${s.number}${range}${unit}`;
};

const dateStr = (s: Slots): string | undefined => {
  const d = s.date;
  if (!d) return undefined;
  const parts: string[] = [];
  if (d.year) parts.push(String(d.year));
  if (d.month) parts.push(`m${d.month}`);
  if (d.day) parts.push(`d${d.day}`);
  if (d.weekday !== undefined) parts.push(`wd${d.weekday}`);
  if (d.hour !== undefined) parts.push(`${d.hour}:${String(d.minute ?? 0).padStart(2, "0")}${d.tz ? ` ${d.tz}` : ""}`);
  return parts.length ? parts.join(" ") : undefined;
};

const scopeStr = (s: Slots): string | undefined => {
  const auth = (s.authority ?? []).map((a) => `${a.tag}@${a.target}`);
  const ctx = (s.context ?? []).map((c) => readable(c) ?? c);
  const all = [...auth, ...ctx];
  return all.length ? all.join(", ") : undefined;
};

export function slotView(s: Slots | undefined): SlotView {
  if (!s) return {};
  const v: SlotView = {};
  if (s.subject) v.subject = readable(s.subject);
  if (s.relation) v.relation = s.relation;
  if (s.object) v.object = readable(s.object);
  if (s.recipient) v.recipient = readable(s.recipient);
  const n = num(s);
  if (n) v.value = n;
  const d = dateStr(s);
  if (d) v.date = d;
  const sc = scopeStr(s);
  if (sc) v.scope = sc;
  if (s.tense && s.tense !== "PRESENT") v.tense = s.tense;
  if (s.modality && s.modality !== "REALIS") v.modality = s.modality;
  return v;
}

// Plain words for the verifier's slot names, for the one-line next action.
const SLOT_WORDS: Record<string, string> = {
  context: "condition",
  relation: "verb",
  comparator: "comparison",
  negation: "negation (not)",
  authority: "status word",
  modality: "certainty",
  finite: "verb form",
  verbGroup: "verb form",
  quant: "quantity word",
  residue: "extra words",
  connectors: "linking words",
};

// One next action, from the verifier reason code. Kept short and plain.
export function fixHint(reason: string | undefined, differing: string[] | undefined): string {
  const r = reason ?? "";
  if (r.startsWith("slot ") || (differing && differing.length)) {
    const names = differing && differing.length ? differing : [r.replace(/^slot /, "")];
    const slots = [...new Set(names.map((s) => SLOT_WORDS[s] ?? s))].join(", ");
    return `Correct the ${slots} in the draft to match the source, or approve a source that states it.`;
  }
  if (r === "no approved fact") return "No approved source states this. Add or approve a source, or remove the claim.";
  if (r === "conflict") return "Two approved sources disagree. Retire the stale source or correct the draft.";
  if (r === "superseded") return "A newer approved source replaced this. Use the current figure, or re-check the sources.";
  if (r === "source error") return "The backing source has a bad approval timestamp. Re-approve it with a valid date.";
  if (r === "tainted source") return "An unreadable or unordered correction clouds this fact. An admin must resolve the sources.";
  if (r.startsWith("undeclared alias case")) return "Declare this name and its spelling in the entity list, then re-check.";
  if (r === "ambiguous alias") return "This name matches two entities. Fix the alias list so it names one, then re-check.";
  if (r === "unknown word") return "Use the wording of an approved source, or ask an owner or admin to approve a source or declare the name.";
  if (r.includes("unparsed") || r.includes("unreduced")) return "Rewrite the clause in plainer words the checker can read, or split it.";
  if (r === "unsafe text") return "Remove the quoted or embedded text the checker cannot treat as a plain claim.";
  return "Review the clause against the approved sources.";
}

export function buildScreen(check: CheckResult): ScreenModel {
  const { result } = check;
  const framing = result.claims.filter((c) => c.kind === "framing").map((c) => c.text);

  if (result.verdict === "CLEAR") {
    const facts: FactRow[] = result.claims
      .filter((c) => c.kind === "fact")
      .map((c) => ({
        clauseId: c.clauseId,
        text: c.text,
        slots: slotView(c.slots),
        // Pair each CLEAR fact with the exact source line it matched, from the
        // verifier's additive matchedFactId. Absent only if an older verifier
        // core returned no match id; the source list below is the fallback.
        sourceId: c.matchedFactId,
        sourceLine: c.matchedFactId ? check.sourceText[c.matchedFactId] : undefined,
      }));
    const sources: SourceLine[] = Object.entries(check.sourceText).map(([sourceId, text]) => ({ sourceId, text }));
    return { verdict: "CLEAR", facts, framing, sources };
  }

  const held: ClaimResult[] = result.claims.filter((c) => c.kind === "fact" && !c.ok);
  const details: HoldDetail[] = held.map((c) => ({
    clauseId: c.clauseId,
    draftQuote: c.text,
    reason: c.reason ?? "HOLD",
    differingSlots: c.differingSlots,
    sourceId: c.nearestFactId,
    sourceLine: c.nearestFactId ? check.sourceText[c.nearestFactId] : undefined,
    fixHint: fixHint(c.reason, c.differingSlots),
  }));
  const headline = result.reason ?? (details[0]?.reason ?? "HOLD");
  const cleared: FactRow[] = result.claims
    .filter((c) => c.kind === "fact" && c.ok)
    .map((c) => ({
      clauseId: c.clauseId,
      text: c.text,
      slots: slotView(c.slots),
      sourceId: c.matchedFactId,
      sourceLine: c.matchedFactId ? check.sourceText[c.matchedFactId] : undefined,
    }));
  return cleared.length ? { verdict: "HOLD", headline, details, framing, cleared } : { verdict: "HOLD", headline, details, framing };
}

// Convenience for a non-existent team: the service returns unknown_team.
export function unknownTeamScreen(): HoldScreen {
  return {
    verdict: "HOLD",
    headline: "unknown team",
    details: [
      {
        clauseId: "-",
        draftQuote: "",
        reason: "unknown_team",
        fixHint: "You are not a member of this team, or it has no approved sources yet.",
      },
    ],
    framing: [],
  };
}

export type { VerifyResult };
