// ClearToSay Gen 3 page. Sign-up and sign-in use the Amplify Gen 3 backend's
// managed auth; teams, sources and names live in its managed Postgres, where
// row level security shows a user only the teams they belong to. Checking a
// draft calls this app's own /api/check server route, which reads the team as
// the same user and runs Amazon Nova + the deterministic verifier. Publish
// asks the server for a receipt (/api/receipt: the production cts-check
// re-checks the exact text and mints one only on CLEAR), then has the server
// publish it through the AgentCore Gateway (/api/publish). The page never
// holds AWS keys and never decides a verdict. Sign-up is invite-only: an admin
// creates accounts, so the page offers sign-in only.

import { createClient } from "@aws-amplifygen3/backend-client-js";
import type { ScreenModel } from "../../app/src/screen.ts";

const DRAFT_CLEAR = "Hall B has 80 seats.";
const DRAFT_HOLD = "Hall B has 120 seats.";

type Backend = ReturnType<typeof createClient>;
let backend: Backend;
let teams: { id: string; name: string }[] = [];
let currentTeam = "";
// The caller's role per team. Only owner/admin may add or remove sources and
// names; RLS enforces it (migration 20261216090000), the page only hides the controls.
let roles: Record<string, string> = {};
const canEdit = () => roles[currentTeam] === "owner" || roles[currentTeam] === "admin";

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const val = (id: string) => el<HTMLInputElement>(id).value;

async function token(): Promise<string | null> {
  const { data } = await backend.auth.getSession();
  return data.session?.access_token ?? null;
}

async function api(path: string, body: unknown): Promise<any> {
  const jwt = await token();
  const r = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", ...(jwt ? { authorization: `Bearer ${jwt}` } : {}) },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
  return j;
}

// ---- signed out ----------------------------------------------------------
function renderSignedOut(msg = ""): void {
  el("who").textContent = "";
  el("app").innerHTML = `
    <section class="panel" style="max-width:420px">
      <h2>Sign in</h2>
      <p class="muted">ClearToSay is invite-only. Ask your team admin for an account.</p>
      <label for="email">Email</label><input type="email" id="email" autocomplete="username" />
      <label for="password">Password (8 or more characters)</label><input type="password" id="password" autocomplete="current-password" />
      <p style="margin-top:10px"><button id="signIn">Sign in</button></p>
      <p id="authMsg" class="err">${esc(msg)}</p>
    </section>`;
  el("signIn").addEventListener("click", async () => {
    const { error } = await backend.auth.signIn.email({ email: val("email"), password: val("password") });
    if (error) return void (el("authMsg").textContent = authError(error));
    await start();
  });
}

function authError(e: { code?: string; status?: number; message?: string }): string {
  if (e.status === 0) return "Can't reach the server. Try again.";
  if (e.code === "INVALID_EMAIL_OR_PASSWORD") return "Wrong email or password.";
  if (e.code === "PASSWORD_TOO_SHORT") return "The password is too short.";
  return "Sign-in failed. Check the email and password.";
}

// ---- signed in -----------------------------------------------------------
async function loadTeams(userId: string): Promise<void> {
  const { data, error } = await backend.from("teams").select("id, name").order("created_at");
  teams = error ? [] : (data as { id: string; name: string }[]);
  const m = await backend.from("memberships").select("team_id, role").eq("user_id", userId);
  roles = Object.fromEntries(((m.data ?? []) as { team_id: string; role: string }[]).map((r) => [r.team_id, r.role]));
  if (!teams.some((t) => t.id === currentTeam)) currentTeam = teams[0]?.id ?? "";
}

function renderShell(email: string): void {
  el("who").innerHTML = `${esc(email)} <button class="secondary" id="signOut" style="margin-left:8px">Sign out</button>`;
  el("signOut").addEventListener("click", async () => { await backend.auth.signOut(); renderSignedOut(); });
  const options = teams.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("");
  el("app").innerHTML = `
    <div class="bar">
      <label style="margin:0">Team</label>
      ${teams.length ? `<select id="team">${options}</select>` : `<span class="muted">no team yet</span>`}
      <input type="text" id="newTeam" placeholder="New team name" style="width:200px" />
      <button class="secondary" id="createTeam">Create team</button>
      <span class="muted">you see only teams you belong to</span>
    </div>
    <p id="teamMsg" class="err"></p>
    ${teams.length ? `
    <div class="row">
      <section class="panel">
        <h2>Admin &mdash; approved sources</h2>
        <div id="sources"></div>
        <p id="roleNote" class="muted"></p>
        <div class="adminOnly">
        <label for="newSource">Add a source (pasted text)</label>
        <textarea id="newSource" placeholder="e.g. Hall B has 80 seats."></textarea>
        <label><input type="checkbox" id="isCorrection" /> this is a correction</label>
        <button id="addSource">Approve source</button>
        </div>
        <h2 style="margin-top:16px">Names</h2>
        <div id="entities"></div>
        <div class="adminOnly">
        <label for="newName">Declare a name</label>
        <input type="text" id="newName" placeholder="e.g. Hall B" />
        <label><input type="checkbox" id="isProper" checked /> proper name (not an ordinary word)</label>
        <label for="number">Singular or plural</label>
        <select id="number"><option value="sg">singular</option><option value="pl">plural</option><option value="">not set</option></select>
        <p><button id="addName">Save name</button></p>
        </div>
        <p id="adminMsg" class="err"></p>
      </section>
      <section class="panel">
        <h2>Author &mdash; check a draft</h2>
        <label for="draft">Draft</label>
        <textarea id="draft">${esc(DRAFT_CLEAR)}</textarea>
        <div style="margin:6px 0">
          <button class="secondary" id="fillClear">Demo: CLEAR</button>
          <button class="secondary" id="fillHold">Demo: HOLD</button>
          <button id="check">Check</button>
        </div>
        <div id="result"></div>
      </section>
    </div>` : `<p class="muted">Create a team to start. You become its owner.</p>`}`;
  el("createTeam").addEventListener("click", onCreateTeam);
  if (!teams.length) return;
  el<HTMLSelectElement>("team").value = currentTeam;
  el("team").addEventListener("change", (e) => { currentTeam = (e.target as HTMLSelectElement).value; el("result").innerHTML = ""; applyRole(); void renderTeamData(); });
  applyRole();
  el("addSource").addEventListener("click", onAddSource);
  el("addName").addEventListener("click", onAddName);
  el("fillClear").addEventListener("click", () => { el<HTMLTextAreaElement>("draft").value = DRAFT_CLEAR; });
  el("fillHold").addEventListener("click", () => { el<HTMLTextAreaElement>("draft").value = DRAFT_HOLD; });
  el("check").addEventListener("click", onCheck);
  void renderTeamData();
}

function applyRole(): void {
  const edit = canEdit();
  document.querySelectorAll<HTMLElement>(".adminOnly").forEach((n) => { n.style.display = edit ? "" : "none"; });
  el("roleNote").textContent = edit ? "" : `Your role here is ${roles[currentTeam] ?? "member"}: only an owner or admin can add or remove sources and names.`;
}

async function renderTeamData(): Promise<void> {
  const [src, ent] = await Promise.all([
    backend.from("sources").select("id, text, lifecycle, approved_at").eq("team_id", currentTeam).order("approved_at"),
    backend.from("entities").select("id, canonical, proper, number").eq("team_id", currentTeam).order("created_at"),
  ]);
  // The view may have changed while the rows loaded (sign-out, team switch).
  if (!el("sources") || !el("entities")) return;
  const srows = (src.data ?? []).map((s: any) => `<tr><td>${esc(s.text)}</td><td>${esc(s.lifecycle)}</td><td>${esc(String(s.approved_at).slice(0, 10))}</td></tr>`).join("");
  el("sources").innerHTML = src.error ? `<p class="err">Could not load sources.</p>`
    : srows ? `<table><tr><th>text</th><th>kind</th><th>approved</th></tr>${srows}</table>` : `<p class="muted">no sources yet</p>`;
  const erows = (ent.data ?? []).map((e: any) => `<tr><td>${esc(e.canonical)}</td><td>${e.proper ? "proper name" : "ordinary word"}</td><td>${esc(e.number ?? "-")}</td></tr>`).join("");
  el("entities").innerHTML = erows ? `<table><tr><th>name</th><th>kind</th><th>number</th></tr>${erows}</table>` : `<p class="muted">no names declared</p>`;
}

async function onCreateTeam(): Promise<void> {
  const name = val("newTeam").trim();
  if (!name) return;
  const { data, error } = await backend.rpc("create_team", { team_name: name });
  if (error) return void (el("teamMsg").textContent = "Could not create the team.");
  currentTeam = String(data);
  await refresh();
}

async function onAddSource(): Promise<void> {
  const text = el<HTMLTextAreaElement>("newSource").value.trim();
  if (!text) return;
  const lifecycle = el<HTMLInputElement>("isCorrection").checked ? "correction" : "active";
  const { error } = await backend.from("sources").insert({ team_id: currentTeam, text, lifecycle });
  if (error) return void (el("adminMsg").textContent = "Could not save the source.");
  el<HTMLTextAreaElement>("newSource").value = "";
  el<HTMLInputElement>("isCorrection").checked = false;
  el("adminMsg").textContent = "";
  await renderTeamData();
}

async function onAddName(): Promise<void> {
  const canonical = val("newName").trim();
  if (!canonical) return;
  const number = el<HTMLSelectElement>("number").value || null;
  const proper = el<HTMLInputElement>("isProper").checked;
  const { error } = await backend.from("entities").insert({ team_id: currentTeam, canonical, proper, number });
  if (error) return void (el("adminMsg").textContent = "Could not save the name.");
  el<HTMLInputElement>("newName").value = "";
  el("adminMsg").textContent = "";
  await renderTeamData();
}

async function onCheck(): Promise<void> {
  const draft = el<HTMLTextAreaElement>("draft").value;
  el("result").innerHTML = `<p class="muted">Checking with Amazon Nova...</p>`;
  try {
    const r = await api("/api/check", { teamId: currentTeam, draft });
    renderResult(r.screen as ScreenModel);
  } catch (e) {
    el("result").innerHTML = `<p class="err">${esc(e instanceof Error ? e.message : e)}</p>`;
  }
}

function renderResult(screen: ScreenModel): void {
  if (screen.verdict === "CLEAR") {
    const facts = screen.facts.map((f) => `<tr><td>${esc(f.text)}</td><td>${f.sourceLine ? esc(f.sourceLine) : "<span class='muted'>see sources</span>"}</td><td><code>${esc(JSON.stringify(f.slots))}</code></td></tr>`).join("");
    const framing = screen.framing.length ? `<p class="muted">Not checked as facts: ${screen.framing.map(esc).join(" / ")}</p>` : "";
    el("result").innerHTML = `
      <p><span class="verdict CLEAR">CLEAR</span> every fact matched an approved source.</p>
      <table><tr><th>fact</th><th>matched source line</th><th>typed slots</th></tr>${facts}</table>
      ${framing}
      <p style="margin-top:10px"><button id="publish">Publish</button> <span id="pubnote" class="muted"></span></p>`;
    el("publish").addEventListener("click", onPublish);
  } else {
    const details = screen.details.map((d) => `
      <tr><td>${esc(d.draftQuote)}</td>
      <td>${esc(d.reason)}${d.differingSlots?.length ? ` (${esc(d.differingSlots.join(", "))})` : ""}</td>
      <td>${d.sourceLine ? esc(d.sourceLine) : "<span class='muted'>none</span>"}</td>
      <td>${esc(d.fixHint)}</td></tr>`).join("");
    el("result").innerHTML = `
      <p><span class="verdict HOLD">HOLD</span> ${esc(screen.headline)}</p>
      <table><tr><th>draft</th><th>reason</th><th>source</th><th>next</th></tr>${details}</table>
      <p class="muted">Publish is disabled while the draft is held.</p>`;
  }
}

async function onPublish(): Promise<void> {
  const draft = el<HTMLTextAreaElement>("draft").value;
  const btn = el<HTMLButtonElement>("publish");
  btn.disabled = true;
  el("pubnote").textContent = "Re-checking the exact text and asking for a receipt...";
  try {
    const rc = await api("/api/receipt", { teamId: currentTeam, draft });
    if (rc.verdict !== "CLEAR") {
      el("pubnote").textContent = `Not published: the server check returned HOLD (${rc.reason}). No receipt was made.`;
      return;
    }
    el("pubnote").textContent = "Publishing through the gateway...";
    const r = await api("/api/publish", { receiptId: rc.receiptId, draft });
    el("pubnote").textContent = r.published
      ? `Published once to the shared test receiver (delivery ${r.deliveryId ?? "recorded"}).`
      : `Not published: ${r.reason} (refused by the ${r.layer}).`;
  } catch (e) {
    el("pubnote").textContent = e instanceof Error ? e.message : String(e);
  }
}

async function refresh(): Promise<void> {
  const { data } = await backend.auth.getSession();
  const user = data.session?.user;
  if (!user) return renderSignedOut();
  await loadTeams(user.id);
  renderShell(user.email ?? "signed in");
}

async function start(): Promise<void> {
  if (!backend) {
    const r = await fetch("/api/config");
    if (!r.ok) { el("app").innerHTML = `<p class="err">The app's backend is not reachable yet.</p>`; return; }
    const cfg = await r.json();
    backend = createClient(cfg.backendUrl, cfg.publishableKey);
  }
  await refresh();
}

void start();
