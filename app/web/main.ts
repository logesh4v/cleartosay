// The two ClearToSay screens, rendered from the shared app logic. Admin:
// add/approve sources and declare entity settings for one team. Author: paste a
// draft, get CLEAR or HOLD, and (on CLEAR) try Publish, which reports not_wired.
// Everything runs against the in-memory TeamStore in fixture mode, so the whole
// flow works offline; the deployed app swaps the store for Amplify Data and the
// extractor for live Nova, behind the same interfaces.

import { TeamStore } from "../src/teamStore.ts";
import { createExtractor } from "../src/extractorPort.ts";
import { runCheck } from "../src/verifyService.ts";
import { buildScreen, unknownTeamScreen } from "../src/screen.ts";
import type { ScreenModel } from "../src/screen.ts";
import { UnwiredPublishPort } from "../src/publishPort.ts";
import { demoTeams, demoFixtureTable, DRAFT_CLEAR, DRAFT_HOLD, TEAM_A, TEAM_B } from "../src/fixtures/demo.ts";

const store = new TeamStore(demoTeams);
const extractor = createExtractor({ mode: "fixture", table: demoFixtureTable });
const publisher = new UnwiredPublishPort();

let currentOrg = TEAM_A;
let lastScreen: ScreenModel | null = null;

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] as string));
const el = (id: string) => document.getElementById(id)!;

function renderShell(): void {
  el("app").innerHTML = `
    <div class="bar">
      <label style="margin:0">Team</label>
      <select id="team">
        <option value="${TEAM_A}">${TEAM_A}</option>
        <option value="${TEAM_B}">${TEAM_B}</option>
      </select>
      <span class="muted">a team sees only its own sources and data</span>
    </div>
    <div class="row">
      <section class="panel">
        <h2>Admin &mdash; approved sources</h2>
        <div id="sources"></div>
        <label>Add a source (pasted text)</label>
        <textarea id="newSource" placeholder="e.g. Hall B has 80 seats."></textarea>
        <label><input type="checkbox" id="isCorrection" /> this is a correction</label>
        <button id="addSource">Approve source</button>
      </section>
      <section class="panel">
        <h2>Author &mdash; check a draft</h2>
        <label>Draft</label>
        <textarea id="draft">${esc(DRAFT_CLEAR)}</textarea>
        <div style="margin:6px 0">
          <button class="secondary" id="fillClear">Demo: CLEAR</button>
          <button class="secondary" id="fillHold">Demo: HOLD</button>
          <button id="check">Check</button>
        </div>
        <div id="result"></div>
      </section>
    </div>`;
  (el("team") as HTMLSelectElement).value = currentOrg;
  el("team").addEventListener("change", (e) => { currentOrg = (e.target as HTMLSelectElement).value; renderSources(); el("result").innerHTML = ""; });
  el("addSource").addEventListener("click", onAddSource);
  el("fillClear").addEventListener("click", () => { (el("draft") as HTMLTextAreaElement).value = DRAFT_CLEAR; });
  el("fillHold").addEventListener("click", () => { (el("draft") as HTMLTextAreaElement).value = DRAFT_HOLD; });
  el("check").addEventListener("click", onCheck);
  renderSources();
}

function renderSources(): void {
  const rows = store.listSources(currentOrg)
    .map((s) => `<tr><td>${esc(s.sourceId)}</td><td>${esc(s.text)}</td><td>${s.lifecycle ?? "active"}</td><td>${s.approved === false ? "pending" : "approved"}</td></tr>`)
    .join("");
  el("sources").innerHTML = rows
    ? `<table><tr><th>id</th><th>text</th><th>kind</th><th>state</th></tr>${rows}</table>`
    : `<p class="muted">no sources yet</p>`;
}

function onAddSource(): void {
  const text = (el("newSource") as HTMLTextAreaElement).value.trim();
  if (!text) return;
  const correction = (el("isCorrection") as HTMLInputElement).checked;
  const id = `src-${Date.now()}`;
  store.addSource(currentOrg, {
    sourceId: id, eventId: demoTeams.find((t) => t.orgId === currentOrg)!.eventId,
    approvedAt: new Date().toISOString().slice(0, 10), text,
    lifecycle: correction ? "correction" : "active", approved: true,
  });
  (el("newSource") as HTMLTextAreaElement).value = "";
  (el("isCorrection") as HTMLInputElement).checked = false;
  renderSources();
}

async function onCheck(): Promise<void> {
  const draft = (el("draft") as HTMLTextAreaElement).value;
  const checked = await runCheck({ orgId: currentOrg, draft }, store, extractor);
  lastScreen = "error" in checked ? unknownTeamScreen() : buildScreen(checked);
  renderResult(lastScreen);
}

function renderResult(screen: ScreenModel): void {
  if (screen.verdict === "CLEAR") {
    const facts = screen.facts.map((f) => `<tr><td>${esc(f.text)}</td><td>${f.sourceLine ? `${esc(f.sourceLine)}${f.sourceId ? ` <span class="muted">(${esc(f.sourceId)})</span>` : ""}` : "<span class='muted'>see sources below</span>"}</td><td><code>${esc(JSON.stringify(f.slots))}</code></td></tr>`).join("");
    const sources = screen.sources.map((s) => `<tr><td>${esc(s.sourceId)}</td><td>${esc(s.text)}</td></tr>`).join("");
    const framing = screen.framing.length ? `<p class="muted">Not checked as facts: ${screen.framing.map(esc).join(" / ")}</p>` : "";
    el("result").innerHTML = `
      <p><span class="verdict CLEAR">CLEAR</span> every fact matched an approved source.</p>
      <h3 style="font-size:13px">Each fact beside the exact source it matched</h3>
      <table><tr><th>fact</th><th>matched source line</th><th>typed slots</th></tr>${facts}</table>
      <h3 style="font-size:13px">Approved sources for this event</h3>
      <table><tr><th>id</th><th>source line</th></tr>${sources}</table>
      ${framing}
      <p style="margin-top:10px"><button id="publish">Publish</button> <span id="pubnote" class="muted"></span></p>`;
    el("publish").addEventListener("click", onPublish);
  } else {
    const details = screen.details.map((d) => `
      <tr>
        <td>${esc(d.draftQuote)}</td>
        <td>${esc(d.reason)}${d.differingSlots?.length ? ` (${d.differingSlots.join(", ")})` : ""}</td>
        <td>${d.sourceLine ? esc(d.sourceLine) : "<span class='muted'>none</span>"}</td>
        <td>${esc(d.fixHint)}</td>
      </tr>`).join("");
    el("result").innerHTML = `
      <p><span class="verdict HOLD">HOLD</span> ${esc(screen.headline)}</p>
      <table><tr><th>draft</th><th>reason</th><th>source</th><th>next</th></tr>${details}</table>
      <p class="muted">Publish is disabled while the draft is held.</p>`;
  }
}

async function onPublish(): Promise<void> {
  const r = await publisher.publish({ orgId: currentOrg, decisionId: "preview", channel: "demo", draftText: (el("draft") as HTMLTextAreaElement).value });
  el("pubnote").textContent = `${r.state}: ${r.detail}`;
}

renderShell();
