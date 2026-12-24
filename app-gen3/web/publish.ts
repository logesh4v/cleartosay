// The Publish panel shown under a CLEAR result. Every step is a real call:
// /api/receipt (the production cts-check re-checks the exact text and mints a
// single-use receipt only on CLEAR), then /api/publish (AgentCore Gateway
// get_verification + publish_post in one Cedar policy session). Each refusal
// names the layer that made it. "Try to break it" sends the two attacks the
// gate must refuse, through the same API the button uses.

import { api, ApiError, short } from "./api.ts";
import { esc } from "./render.ts";
import { reasonInfo } from "./render.ts";

type StepId = "recheck" | "receipt" | "gate" | "deliver";
type StepState = "run" | "ok" | "fail";

interface ReceiptReply { verdict: "CLEAR" | "HOLD"; receiptId?: string; reason?: string; layer?: string }
interface PublishReply { published: boolean; delivered?: boolean; deliveryId?: string; receiptId: string; reason?: string; layer?: string }

const STEPS: [StepId, string, string][] = [
  ["recheck", "Re-check on the server", "cts-check runs Amazon Nova and the verifier again on the exact text"],
  ["receipt", "Single-use receipt", "a random 256-bit id bound to the SHA-256 of this text"],
  ["gate", "AgentCore Gateway", "the Cedar policy allows publish only after a CLEAR verification of this receipt"],
  ["deliver", "Delivered once", "to the shared synthetic test receiver"],
];

export interface PublishTarget { teamId: string; draft: string }

let target: PublishTarget | null = null;
let published: { receiptId: string; draft: string } | null = null;
let running = false;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T | null;

export function renderPublish(box: HTMLElement, t: PublishTarget): void {
  target = t;
  published = null;
  running = false;
  box.innerHTML = `<section class="publish" aria-labelledby="pubh">
    <div class="pub-head"><h3 id="pubh">Publish</h3><p>Only this exact text can be published, and only once. The server checks it again before it mints a receipt.</p></div>
    <ol class="steps">${STEPS.map(([id, b, d]) => `<li data-step="${id}"><span class="st" aria-hidden="true"></span><div><b>${b}</b><span class="sd">${d}</span><span class="res"></span></div></li>`).join("")}</ol>
    <div class="pub-actions"><button type="button" class="btn primary" id="publish">Publish once</button><span id="pubnote" class="muted" aria-live="polite"></span></div>
    <div id="tamper"></div>
  </section>`;
  $("publish")!.addEventListener("click", () => void onPublish());
}

export function clearPublish(box: HTMLElement): void {
  target = null;
  published = null;
  box.innerHTML = "";
}

// The draft was edited after its check: Publish is off until it is checked again.
export function setStale(stale: boolean): void {
  const btn = $<HTMLButtonElement>("publish");
  if (!btn || published || running) return;
  btn.disabled = stale;
  note(stale ? "The draft changed after the check. Press Check again to publish it." : "");
}

function note(text: string): void {
  const n = $("pubnote");
  if (n) n.textContent = text;
}

function step(id: StepId, state: StepState, res = ""): void {
  const li = document.querySelector<HTMLElement>(`.steps li[data-step="${id}"]`);
  if (!li) return;
  li.dataset.state = state;
  const r = li.querySelector(".res");
  if (r) r.textContent = res;
}

async function onPublish(): Promise<void> {
  const t = target;
  const btn = $<HTMLButtonElement>("publish");
  if (!t || !btn || running) return;
  running = true;
  btn.disabled = true;
  note("");
  let current: StepId = "recheck";
  step("recheck", "run", "checking the exact text again...");
  try {
    const rc = await api<ReceiptReply>("/api/receipt", { teamId: t.teamId, draft: t.draft });
    if (rc.verdict !== "CLEAR" || !rc.receiptId) {
      const why = rc.reason ? `${reasonInfo(rc.reason).tag} (${rc.reason})` : "HOLD";
      step("recheck", "fail", `HOLD on the server: ${why}. No receipt was made.`);
      note("Not published. Fix the draft and check it again.");
      return;
    }
    step("recheck", "ok", "CLEAR again on the server");
    step("receipt", "ok", `receipt ${short(rc.receiptId, 12)} minted`);
    current = "gate";
    step("gate", "run", "verifying the receipt, then calling publish...");
    const r = await api<PublishReply>("/api/publish", { receiptId: rc.receiptId, draft: t.draft });
    if (r.published) {
      step("gate", "ok", "get_verification CLEAR, then publish_post allowed");
      step("deliver", "ok", r.deliveryId ? `delivery ${short(r.deliveryId, 8)}` : "delivered");
      btn.textContent = "Published";
      note("Published once. This receipt is now used.");
      published = { receiptId: rc.receiptId, draft: t.draft };
      renderTamper();
      return;
    }
    if (r.layer === "publish check") {
      step("gate", "ok", "allowed by the policy");
      step("deliver", "fail", `Refused: ${r.reason} (publish check)`);
    } else {
      step("gate", "fail", `Refused: ${r.reason} (${r.layer ?? "gateway"})`);
    }
    note("Not published.");
  } catch (e) {
    step(current, "fail", e instanceof Error ? e.message : String(e));
    note(e instanceof ApiError && e.status === 429 ? "" : "Not published. You can try again.");
    if (!(e instanceof ApiError && e.status === 401)) btn.disabled = false;
  } finally {
    running = false;
  }
}

// ---- try to break it ------------------------------------------------------------

// The same draft with its last number changed (80 -> 800), or a sentence
// added. The last number, so "The meetup is on 23 January 2027. Hall B has 80
// seats." becomes "... Hall B has 800 seats." rather than "230 January".
export function tampered(s: string): string {
  const all = [...s.matchAll(/\d+/g)];
  const m = all[all.length - 1];
  if (m && m.index !== undefined) return s.slice(0, m.index + m[0].length) + "0" + s.slice(m.index + m[0].length);
  return `${s.replace(/\s+$/, "")} Free entry for everyone.`;
}

function renderTamper(): void {
  const box = $("tamper");
  if (!box || !published) return;
  box.innerHTML = `<div class="tamper">
    <h4>Try to break it</h4>
    <p class="fine" style="margin-top:4px">Each button makes real calls to the same API the Publish button uses. The gate should refuse both and name the layer.</p>
    <div class="tamper-actions">
      <button type="button" class="btn sm" id="t-reuse">Publish again with the same receipt</button>
      <button type="button" class="btn sm" id="t-edit">Change the text after the check</button>
    </div>
    <ul class="tlog" id="t-log" aria-live="polite"></ul>
  </div>`;
  $("t-reuse")!.addEventListener("click", () => void tryReuse());
  $("t-edit")!.addEventListener("click", () => void tryEdit());
}

function logLine(html: string, cls = ""): HTMLLIElement {
  const li = document.createElement("li");
  li.className = cls;
  li.innerHTML = html;
  $("t-log")?.prepend(li);
  return li;
}

function verdictLine(r: PublishReply): [string, string] {
  if (r.published) return [`<b>Delivered.</b> The gate did not refuse this.`, "bad"];
  return [`<b>Refused:</b> <code>${esc(r.reason)}</code>, by the ${esc(r.layer ?? "gateway")}.`, "refused"];
}

async function guarded(id: string, f: () => Promise<void>): Promise<void> {
  const b = $<HTMLButtonElement>(id);
  if (!b || b.disabled) return;
  b.disabled = true;
  try {
    await f();
  } finally {
    b.disabled = false;
  }
}

function tryReuse(): Promise<void> {
  return guarded("t-reuse", async () => {
    const p = published!;
    const li = logLine(`Publishing &ldquo;${esc(p.draft)}&rdquo; again with receipt <code>${esc(short(p.receiptId, 12))}</code>...`);
    try {
      const r = await api<PublishReply>("/api/publish", { receiptId: p.receiptId, draft: p.draft });
      const [html, cls] = verdictLine(r);
      li.className = cls;
      li.innerHTML = `Same receipt again: ${html}`;
    } catch (e) {
      li.className = "bad";
      li.textContent = `Could not run the test: ${e instanceof Error ? e.message : e}`;
    }
  });
}

function tryEdit(): Promise<void> {
  return guarded("t-edit", async () => {
    const p = published!;
    const t = target!;
    const edited = tampered(p.draft);
    const li = logLine(`Getting a fresh receipt for &ldquo;${esc(p.draft)}&rdquo;...`);
    try {
      const rc = await api<ReceiptReply>("/api/receipt", { teamId: t.teamId, draft: p.draft });
      if (rc.verdict !== "CLEAR" || !rc.receiptId) {
        li.className = "bad";
        li.textContent = `The server did not mint a fresh receipt (${rc.reason ?? "HOLD"}), so the test could not run.`;
        return;
      }
      li.innerHTML = `Sending &ldquo;${esc(edited)}&rdquo; with the receipt <code>${esc(short(rc.receiptId, 12))}</code> for &ldquo;${esc(p.draft)}&rdquo;...`;
      const r = await api<PublishReply>("/api/publish", { receiptId: rc.receiptId, draft: edited });
      const [html, cls] = verdictLine(r);
      li.className = cls;
      li.innerHTML = `Edited text &ldquo;${esc(edited)}&rdquo; with a receipt for &ldquo;${esc(p.draft)}&rdquo;: ${html}`;
    } catch (e) {
      li.className = "bad";
      li.textContent = `Could not run the test: ${e instanceof Error ? e.message : e}`;
    }
  });
}
