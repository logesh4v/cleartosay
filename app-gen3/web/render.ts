// Pure HTML renderers shared by the signed-out landing page (results recorded
// from this deployment) and the signed-in app (live results). Every value is
// escaped. Display only: nothing here decides or changes a verdict. It shows
// what the server's verifier returned, in plain words, and highlights the
// words that differ between a held draft and its closest approved source.

import type { ScreenModel, FactRow, HoldDetail, SlotView } from "../../app/src/screen.ts";

export const esc = (s: unknown): string =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

const ICON = {
  check: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  pause: `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="5" y="4" width="3.2" height="12" rx="1" fill="currentColor"/><rect x="11.8" y="4" width="3.2" height="12" rx="1" fill="currentColor"/></svg>`,
  eq: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7.5h12M4 12.5h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  ne: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7.5h12M4 12.5h12M13 3.5L7 16.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
};

export function verdictBadge(v: "CLEAR" | "HOLD"): string {
  return `<span class="verdict v-${v === "CLEAR" ? "clear" : "hold"}">${v === "CLEAR" ? ICON.check : ICON.pause}<span>${v}</span></span>`;
}

// ---- slot formatting (display of the verifier's typed slots) ---------------

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const CMP: Record<string, string> = { GT: "more than", GE: "at least", LT: "fewer than", LE: "at most", APPROX: "about", NEAR_BELOW: "nearly", RANGE: "" };
const PLURAL: Record<string, string> = { person: "people", child: "children" };

function rational(r: string): string {
  const m = /^(-?\d+)\/(\d+)$/.exec(r);
  if (!m) return r;
  const n = Number(m[1]);
  const d = Number(m[2]);
  if (!d || !Number.isFinite(n)) return r;
  const v = n / d;
  return Number.isInteger(v) ? v.toLocaleString("en-GB") : String(Math.round(v * 1000) / 1000);
}

// "80/1 seat" -> "80 seats"; "NOT GE 1/1-3/1 hour" -> "not at least 1 to 3 hours"
export function formatValue(v: string): string {
  let s = v.trim();
  const out: string[] = [];
  if (s.startsWith("NOT ")) { out.push("not"); s = s.slice(4); }
  const c = /^(GT|GE|LT|LE|APPROX|NEAR_BELOW|RANGE) /.exec(s);
  if (c) { if (CMP[c[1]]) out.push(CMP[c[1]]); s = s.slice(c[0].length); }
  const m = /^(-?\d+\/\d+)(?:-(-?\d+\/\d+))?(?: (.+))?$/.exec(s);
  if (!m) return v;
  const lo = rational(m[1]);
  const hi = m[2] ? rational(m[2]) : undefined;
  let unit = (m[3] ?? "").replace(/_/g, " ");
  const one = !hi && lo === "1";
  if (unit && !one && /^[a-z]+$/.test(unit)) unit = PLURAL[unit] ?? (unit.endsWith("s") ? unit : `${unit}s`);
  out.push(hi ? `${lo} to ${hi}` : lo);
  if (unit) out.push(unit);
  return out.join(" ");
}

// "2027 m1 d23 wd6 18:30 IST" -> "Saturday, 23 January 2027, 18:30 IST"
export function formatDate(d: string): string {
  let year = "", month = "", day = "", wd = "", time = "", tz = "";
  for (const p of d.split(" ")) {
    if (/^\d{4}$/.test(p)) year = p;
    else if (/^m\d{1,2}$/.test(p)) month = MONTHS[Number(p.slice(1)) - 1] ?? p;
    else if (/^d\d{1,2}$/.test(p)) day = p.slice(1);
    else if (/^wd\d$/.test(p)) wd = WEEKDAYS[Number(p.slice(2))] ?? p;
    else if (/^\d{1,2}:\d{2}$/.test(p)) time = p;
    else if (/^[A-Z]{2,5}$/.test(p)) tz = p;
  }
  const date = [day, month, year].filter(Boolean).join(" ");
  return [wd, date, time ? (tz ? `${time} ${tz}` : time) : ""].filter(Boolean).join(", ") || d;
}

const plainKey = (s: string) => (s === "THIS_EVENT" ? "the event" : /^[A-Z][A-Z_]+$/.test(s) ? s.toLowerCase().replace(/_/g, " ") : s);

// "FREE@self, for students" -> "free · for students"
export function formatScope(s: string): string {
  return s.split(", ").map((p) => {
    const t = /^([A-Z][A-Z_]*)@\w+$/.exec(p);
    return t ? t[1].toLowerCase().replace(/_/g, " ") : p;
  }).join(" · ");
}

const RELATION: Record<string, string> = { ON_DATE: "date", CAPACITY: "capacity", STATUS: "status" };

export function slotChips(s: SlotView | undefined): string {
  if (!s) return "";
  const chips: [string, string][] = [];
  if (s.subject) chips.push(["about", plainKey(s.subject)]);
  if (s.relation) chips.push(["fact", RELATION[s.relation] ?? plainKey(s.relation)]);
  if (s.object) chips.push(["object", plainKey(s.object)]);
  if (s.recipient) chips.push(["to", plainKey(s.recipient)]);
  if (s.value) chips.push(["value", formatValue(s.value)]);
  if (s.date) chips.push(["date", formatDate(s.date)]);
  if (s.scope) chips.push(["condition", formatScope(s.scope)]);
  if (s.tense) chips.push(["tense", s.tense.toLowerCase().replace(/_/g, " ")]);
  if (s.modality) chips.push(["certainty", s.modality.toLowerCase()]);
  if (!chips.length) return "";
  return `<div class="chips" aria-label="What the checker matched">${chips.map(([k, v]) => `<span class="chip"><span class="k">${esc(k)}</span>${esc(v)}</span>`).join("")}</div>`;
}

// ---- word-level diff between a held draft clause and its closest source ----

const TOKEN_RE = /([\p{L}\p{N}](?:[\p{L}\p{N}'’.,:-]*[\p{L}\p{N}])?)|([^\p{L}\p{N}]+)/gu;
const WORD_RE = /[\p{L}\p{N}](?:[\p{L}\p{N}'’.,:-]*[\p{L}\p{N}])?/gu;

function tokens(s: string): { t: string; w: boolean }[] {
  const out: { t: string; w: boolean }[] = [];
  for (const m of s.matchAll(TOKEN_RE)) out.push({ t: m[0], w: m[1] !== undefined });
  return out;
}

function marked(ts: { t: string; w: boolean }[], keep: (wordIndex: number, word: string) => boolean): string {
  let k = 0;
  return ts.map((x) => {
    if (!x.w) return esc(x.t);
    const i = k++;
    return keep(i, x.t) ? esc(x.t) : `<mark>${esc(x.t)}</mark>`;
  }).join("");
}

// Marks the words that are not part of the longest common word sequence.
export function diffHtml(a: string, b: string): [string, string] {
  const ta = tokens(a);
  const tb = tokens(b);
  const wa = ta.filter((x) => x.w).map((x) => x.t.toLowerCase());
  const wb = tb.filter((x) => x.w).map((x) => x.t.toLowerCase());
  const n = wa.length;
  const m = wb.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = wa[i] === wb[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const keepA = new Set<number>();
  const keepB = new Set<number>();
  for (let i = 0, j = 0; i < n && j < m;) {
    if (wa[i] === wb[j]) { keepA.add(i); keepB.add(j); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
  }
  return [marked(ta, (i) => keepA.has(i)), marked(tb, (i) => keepB.has(i))];
}

// Words of a draft clause that appear in no approved source text or name.
export function unknownWords(text: string, vocab: string[]): string[] {
  const known = new Set<string>();
  for (const v of vocab) for (const w of v.toLowerCase().match(WORD_RE) ?? []) known.add(w);
  const out: string[] = [];
  for (const w of text.match(WORD_RE) ?? []) if (!known.has(w.toLowerCase()) && !out.includes(w)) out.push(w);
  return out;
}

// ---- reasons in plain words -------------------------------------------------

interface Reason { tag: string; line: string }
const REASONS: Record<string, Reason> = {
  "slot number": { tag: "Number differs", line: "The number does not match the approved source." },
  "slot date": { tag: "Date differs", line: "The date does not match the approved source." },
  "slot context": { tag: "Condition differs", line: "The condition (who or what it applies to) does not match the approved source." },
  "slot subject": { tag: "Subject differs", line: "The sentence is about something else than the approved source." },
  "slot object": { tag: "Object differs", line: "The object does not match the approved source." },
  "slot recipient": { tag: "Recipient differs", line: "Who it is for does not match the approved source." },
  "slot relation": { tag: "Verb differs", line: "The verb does not match the approved source." },
  "slot unit": { tag: "Unit differs", line: "The unit does not match the approved source." },
  "slot comparator": { tag: "Comparison differs", line: "The comparison (more than, at least, about) does not match the approved source." },
  "slot negation": { tag: "Negation differs", line: "One of the two says not and the other does not." },
  "slot tense": { tag: "Tense differs", line: "The tense does not match the approved source." },
  "slot modality": { tag: "Certainty differs", line: "The certainty (may, will, planned) does not match the approved source." },
  "slot authority": { tag: "Status differs", line: "A status word (free, only, official, sold out) does not match the approved source." },
  "weekday mismatch": { tag: "Wrong weekday", line: "The weekday does not fall on that date." },
  "unknown word": { tag: "Unknown word", line: "A word in the draft is not in any approved source or declared name." },
  "no approved fact": { tag: "Not in the sources", line: "No approved source states this fact." },
  conflict: { tag: "Sources disagree", line: "Two approved sources disagree on this fact." },
  superseded: { tag: "Out of date", line: "A newer approved source replaced the one this matches." },
  too_complex: { tag: "Too complex", line: "The sentence is too long or complex for the checker." },
  provenance: { tag: "Could not read", line: "The checker could not tie every part of the draft to its words." },
  "role span": { tag: "Could not read", line: "The checker could not read one part of the sentence." },
  unknown_team: { tag: "Not your team", line: "You are not a member of this team, or it has no approved sources yet." },
  "unsafe text": { tag: "Unsafe text", line: "The draft contains text the checker will not treat as a plain claim." },
  question: { tag: "Question", line: "A question is not a claim the checker can clear." },
  "hashtag in clause": { tag: "Hashtag", line: "The draft uses a hashtag the team has not approved." },
  "sentence shape not supported": { tag: "Shape not supported", line: "The checker does not support this sentence shape yet." },
  "relative date": { tag: "Relative date", line: "A relative date (tomorrow, next week) cannot be checked against a source." },
  "relative number": { tag: "Relative number", line: "A relative number (more, fewer, double) cannot be checked against a source." },
  "pronoun subject": { tag: "Pronoun subject", line: "The subject is a pronoun (it, they). Name it instead." },
  imperative: { tag: "Instruction", line: "An instruction is not a fact the checker can clear." },
  quotation: { tag: "Quotation", line: "Quoted text is not checked as a claim." },
  "tainted source": { tag: "Unclear source", line: "An unreadable or unordered correction clouds this fact." },
  "source error": { tag: "Source error", line: "The backing source has a bad approval date." },
  "ambiguous alias": { tag: "Ambiguous name", line: "This name matches two declared names." },
};

export function reasonInfo(code: string | undefined): Reason {
  const c = code ?? "";
  if (REASONS[c]) return REASONS[c];
  if (c.startsWith("slot ")) {
    const s = c.slice(5);
    return { tag: `${s.charAt(0).toUpperCase()}${s.slice(1)} differs`, line: `The ${s} does not match the approved source.` };
  }
  if (/^(unparsed|unreduced|missing connector|undeclared alias|malformed|invalid)/.test(c)) return { tag: "Could not read", line: "The checker could not read part of this sentence." };
  return { tag: "Held", line: "The checker held this part of the draft." };
}

const GENERAL_NEXT = "Write short factual sentences, one fact each, in the wording of your approved sources. Leave greetings and calls to action out, or put them in a sentence of their own.";

// ---- result card --------------------------------------------------------------

export interface RenderOpts {
  ms?: number; // round trip shown beside the verdict
  vocab?: string[]; // approved source texts and names, for the unknown-word highlight
}

function quoteSide(label: string, html: string): string {
  return `<div class="side"><span class="lbl">${esc(label)}</span><span class="quote">${html}</span></div>`;
}

function factOk(f: FactRow): string {
  return `<li class="fact ok">
    <div class="pair">
      ${quoteSide("Your draft", esc(f.text))}
      <div class="rel" title="matches">${ICON.eq}</div>
      ${quoteSide("Approved source", f.sourceLine ? esc(f.sourceLine) : "<em>see the approved sources</em>")}
    </div>
    ${slotChips(f.slots)}
  </li>`;
}

function markWords(text: string, words: string[]): string {
  const set = new Set(words.map((w) => w.toLowerCase()));
  return marked(tokens(text), (_i, w) => !set.has(w.toLowerCase()));
}

function factHeld(d: HoldDetail, vocab?: string[]): string {
  const info = reasonInfo(d.reason);
  let draftHtml = esc(d.draftQuote);
  let srcHtml = d.sourceLine ? esc(d.sourceLine) : "";
  if (d.sourceLine && d.draftQuote && (d.reason?.startsWith("slot ") || d.differingSlots?.length)) [draftHtml, srcHtml] = diffHtml(d.draftQuote, d.sourceLine);
  let note = "";
  if (d.reason === "unknown word" && vocab?.length && d.draftQuote) {
    const u = unknownWords(d.draftQuote, vocab);
    if (u.length >= 1 && u.length <= 4) {
      draftHtml = markWords(d.draftQuote, u);
      note = `<p class="note">Not in any approved source or declared name: ${u.map((w) => `<mark>${esc(w)}</mark>`).join(", ")}</p>`;
    }
  }
  const pair = d.draftQuote
    ? `<div class="pair">
        ${quoteSide("Your draft", draftHtml)}
        <div class="rel ne" title="does not match">${ICON.ne}</div>
        ${quoteSide(d.sourceLine ? "Closest approved source" : "Approved source", d.sourceLine ? srcHtml : "<em>none states this</em>")}
      </div>`
    : `<p class="why-line">${esc(info.line)}</p>`;
  const differs = d.differingSlots?.length ? ` · differs: ${esc(d.differingSlots.join(", "))}` : "";
  return `<li class="fact held">
    <div class="why"><span class="tag">${esc(info.tag)}</span></div>
    ${pair}${note}
    <p class="next"><b>Next:</b> ${esc(d.fixHint)}</p>
    <p class="code">reason code <code>${esc(d.reason)}</code>${differs}</p>
  </li>`;
}

function framingLine(framing: string[]): string {
  return framing.length ? `<p class="framing">Not checked as facts: ${framing.map((f) => `&ldquo;${esc(f)}&rdquo;`).join(", ")}</p>` : "";
}

// ---- recorded examples (landing page) ----------------------------------------

export interface Example { label: string; draft: string; ms: number; screen: ScreenModel }
export interface ExampleData {
  capturedAt: string; // ISO time of the recording
  site: string;
  model: string;
  team: string;
  sources: string[];
  names: string[];
  examples: Example[];
}

export function fmtWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}, ${hh}:${mm} UTC`;
}

const vocabOf = (data: ExampleData) => [...data.sources, ...data.names];

export function renderExampleOut(data: ExampleData, i: number): string {
  const ex = data.examples[i];
  if (!ex) return "";
  return `<p class="draftline"><span class="lbl">Draft</span>${esc(ex.draft)}</p>${renderResult(ex.screen, { ms: ex.ms, vocab: vocabOf(data) })}`;
}

export function renderExamples(data: ExampleData, selected = 0): string {
  const tabs = data.examples.map((ex, i) => `<button type="button" class="tab" role="tab" data-ex="${i}" aria-selected="${i === selected}">
      <span class="dot ${ex.screen.verdict === "CLEAR" ? "c" : "h"}" aria-hidden="true"></span><span class="tab-l">${esc(ex.label)}</span><span class="tab-v">${ex.screen.verdict}</span></button>`).join("");
  return `<div class="demo" id="demo">
    <aside class="panel demo-src">
      <h3>Approved sources <span class="pill">${data.sources.length}</span></h3>
      <ul class="srclist">${data.sources.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      <h3 class="mt">Declared names</h3>
      <div class="names">${data.names.map((n) => `<span class="name">${esc(n)}</span>`).join("")}</div>
      <p class="fine">Team &ldquo;${esc(data.team)}&rdquo;, a made-up college cloud club meetup (synthetic data).</p>
    </aside>
    <div class="demo-main">
      <div class="tabs" role="tablist" aria-label="Example drafts">${tabs}</div>
      <div id="demo-out" role="tabpanel" aria-live="polite">${renderExampleOut(data, selected)}</div>
      <p class="fine">Recorded from this live app on ${esc(fmtWhen(data.capturedAt))}. Amazon Nova 2 Lite (<code>${esc(data.model)}</code>) marked the words, then the verifier decided. The time is the full round trip of each check.</p>
    </div>
  </div>`;
}

// The public "Try it now" box (POST /api/try): the same five sources and names
// as the recorded results, a draft box, the example drafts as one-tap fills.
export function renderTryBox(data: ExampleData): string {
  const chips = data.examples.map((ex) => `<button type="button" class="tab" data-try="${esc(ex.draft)}"><span class="dot ${ex.screen.verdict === "CLEAR" ? "c" : "h"}" aria-hidden="true"></span><span class="tab-l">${esc(ex.label)}</span></button>`).join("");
  return `<div class="demo" id="try-box">
    <aside class="panel demo-src">
      <h3>Approved sources <span class="pill">${data.sources.length}</span></h3>
      <ul class="srclist">${data.sources.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      <h3 class="mt">Declared names</h3>
      <div class="names">${data.names.map((n) => `<span class="name">${esc(n)}</span>`).join("")}</div>
      <p class="fine">Team &ldquo;${esc(data.team)}&rdquo;, a made-up college cloud club meetup (synthetic data).</p>
    </aside>
    <div class="demo-main">
      <label class="f" for="try-draft">Your draft <span class="fine">(short factual sentences, up to 400 characters)</span></label>
      <textarea id="try-draft" maxlength="400" rows="3" spellcheck="false">Hall B has 120 seats.</textarea>
      <div class="tabs try-ex" aria-label="Fill in an example draft">${chips}</div>
      <div class="try-row"><button type="button" class="btn primary" id="try-check">Check draft</button><span class="fine" id="try-count"></span><span class="fine try-kbd">Ctrl or Cmd + Enter</span></div>
      <div id="try-out" aria-live="polite"><p class="fine">Press Check draft. Amazon Nova 2 Lite marks the parts of your draft live, then the verifier compares every fact with the five sources. About two seconds.</p></div>
      <noscript><p class="fine">The live check needs JavaScript. The recorded results further down work without it.</p></noscript>
    </div>
  </div>`;
}
// The hero card: one recorded result, without the long footers.
export function renderHero(data: ExampleData, label: string): string {
  const i = Math.max(0, data.examples.findIndex((e) => e.label === label));
  return renderExampleOut(data, i);
}

// ---- result card --------------------------------------------------------------

export function renderResult(screen: ScreenModel, o: RenderOpts = {}): string {
  const timing = o.ms ? `<span class="timing" title="Time from pressing Check to the answer">${(o.ms / 1000).toFixed(1)} s</span>` : "";
  if (screen.verdict === "CLEAR") {
    const n = screen.facts.length;
    return `<div class="result is-clear">
      <div class="verdict-row">${verdictBadge("CLEAR")}<p class="verdict-text"><strong>Clear to say.</strong> ${n === 1 ? "The fact matches" : `All ${n} facts match`} an approved source.</p>${timing}</div>
      <ul class="facts">${screen.facts.map(factOk).join("")}</ul>
      ${framingLine(screen.framing)}
    </div>`;
  }
  const head = reasonInfo(screen.headline);
  const held = screen.details.map((d) => factHeld(d, o.vocab)).join("");
  const general = screen.details.length ? "" : `<div class="fact held solo">
      <p class="next"><b>Next:</b> ${esc(GENERAL_NEXT)}</p>
      <p class="code">reason code <code>${esc(screen.headline)}</code></p>
    </div>`;
  const cleared = screen.cleared?.length
    ? `<p class="sub ok-sub">${ICON.check} ${screen.cleared.length === 1 ? "This part matched" : "These parts matched"}</p><ul class="facts">${screen.cleared.map(factOk).join("")}</ul>`
    : "";
  return `<div class="result is-hold">
    <div class="verdict-row">${verdictBadge("HOLD")}<p class="verdict-text"><strong>Hold before you post.</strong> ${esc(head.line)}</p>${timing}</div>
    ${general}${held ? `<ul class="facts">${held}</ul>` : ""}
    ${cleared}
    ${framingLine(screen.framing)}
    <p class="hold-foot">Publish stays off while the draft is held.</p>
  </div>`;
}
