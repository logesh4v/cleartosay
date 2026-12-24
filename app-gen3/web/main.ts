// ClearToSay Gen 3 page. Signed out: the landing page (static HTML, with
// results recorded from this deployment; the example tabs work without the
// backend). Signed in: the checker. Sign-in and the team data use the Amplify
// Gen 3 managed auth and Data API, where row level security shows a user only
// the teams they belong to. Check calls this app's /api/check (Amazon Nova
// marks, the deterministic verifier decides); Publish goes through /api/receipt
// and /api/publish (publish.ts). The page never holds AWS keys and never
// decides a verdict. Sign-up is invite-only, so the page offers sign-in only.

import type { ScreenModel } from "../../app/src/screen.ts";
import { ApiError, api, authError, client, currentUser, getBackend, setSignedOutHandler } from "./api.ts";
import { esc, renderExampleOut, renderResult, type ExampleData } from "./render.ts";
import { clearPublish, renderPublish, setStale } from "./publish.ts";
import { createTeam, loadTeamView, renderTeamView, sourcesPanelHtml, wireAddForms, type TeamView } from "./sources.ts";
import exampleData from "./examples.json";

const DATA = exampleData as unknown as ExampleData;
const MAX_DRAFT = 4000;
const LOGO = `<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#1e9e6c"/><path d="M9 16.5l5 5 9-11" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// Example drafts for the seeded demo sources (shown when the team has them).
const EXAMPLES: [string, string][] = [
  ["Correct fact", "Hall B has 80 seats."],
  ["Wrong number", "Hall B has 120 seats."],
  ["Wrong date", "The meetup is on 24 January 2027."],
  ["Wrong condition", "Entry is free for everyone."],
  ["Unknown word", "The talks cover Kiro and SageMaker."],
  ["Three facts", "The meetup is on 23 January 2027. Hall B has 80 seats. Entry is free for students."],
  ["One wrong of two", "The meetup is on 23 January 2027. Hall B has 120 seats."],
];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T | null;

const state = {
  user: null as null | { id: string; email: string },
  teams: [] as { id: string; name: string }[],
  roles: {} as Record<string, string>,
  team: "",
  view: null as TeamView | null,
  checked: null as null | { draft: string; teamId: string; verdict: "CLEAR" | "HOLD" },
  busy: false,
};

// ---- landing -------------------------------------------------------------------

function wireLanding(): void {
  document.querySelectorAll<HTMLElement>("[data-signin]").forEach((b) => b.addEventListener("click", () => openSignIn()));
  const demo = $("demo");
  if (!demo) return;
  const tabs = Array.from(demo.querySelectorAll<HTMLButtonElement>(".tab"));
  const select = (t: HTMLButtonElement, focus = false) => {
    tabs.forEach((x) => {
      x.setAttribute("aria-selected", String(x === t));
      x.tabIndex = x === t ? 0 : -1;
    });
    $("demo-out")!.innerHTML = renderExampleOut(DATA, Number(t.dataset.ex));
    if (focus) t.focus();
  };
  tabs.forEach((t, i) => {
    t.tabIndex = t.getAttribute("aria-selected") === "true" ? 0 : -1;
    t.addEventListener("click", () => select(t));
    t.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      select(tabs[(i + d + tabs.length) % tabs.length], true);
    });
  });
}

// ---- public "Try it now" (POST /api/try, no sign-in) -----------------------------
// A live check against the demo team's five sources (server/publicTry.ts). The
// verdict is the server's; the page only draws it.
function wireTry(): void {
  const box = $("try-box");
  if (!box) return;
  const draftEl = $<HTMLTextAreaElement>("try-draft")!;
  const out = $("try-out")!;
  const btn = $<HTMLButtonElement>("try-check")!;
  const count = () => { $("try-count")!.textContent = `${draftEl.value.length} / 400`; };
  const words = [...DATA.sources, ...DATA.names];
  let busy = false;
  draftEl.addEventListener("input", count);
  box.querySelectorAll<HTMLButtonElement>("[data-try]").forEach((b) => b.addEventListener("click", () => {
    draftEl.value = b.dataset.try ?? "";
    count();
    draftEl.focus();
  }));
  draftEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void run(); }
  });
  btn.addEventListener("click", () => void run());
  count();
  async function run(): Promise<void> {
    const draft = draftEl.value;
    if (!draft.trim()) {
      out.innerHTML = `<div class="notice"><b>Nothing to check</b><p>Type a draft first, or tap an example.</p></div>`;
      return;
    }
    if (busy) return;
    busy = true;
    btn.disabled = true;
    btn.textContent = "Checking...";
    const t0 = performance.now();
    out.innerHTML = `<div class="progress"><span class="spinner" aria-hidden="true"></span><div><b>Checking against the demo team's five sources</b><span>Amazon Nova 2 Lite marks the parts of your draft, then the verifier compares every fact. <span class="elapsed" id="try-elapsed">0.0 s</span></span></div></div>`;
    const timer = setInterval(() => {
      const e = $("try-elapsed");
      if (e) e.textContent = `${((performance.now() - t0) / 1000).toFixed(1)} s`;
    }, 100);
    try {
      let r: Response;
      try {
        r = await fetch("/api/try", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ draft }) });
      } catch {
        throw new Error("Can't reach the server. Check your connection and try again.");
      }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const limit = r.status === 429;
        out.innerHTML = `<div class="notice ${limit ? "" : "bad"}"><b>${limit ? "Limit reached" : "Could not check the draft"}</b><p>${esc(typeof j.error === "string" ? j.error : `The server answered HTTP ${r.status}.`)}</p></div>`;
        return;
      }
      const ms = Math.round(performance.now() - t0);
      out.innerHTML = `${renderResult(j.screen as ScreenModel, { ms, vocab: words })}<p class="fine">Live check by Amazon Nova 2 Lite (<code>${esc(String(j.model ?? ""))}</code>) and the verifier. Sign in to check against your own team's sources and to publish.</p>`;
    } catch (e) {
      out.innerHTML = `<div class="notice bad"><b>Could not check the draft</b><p>${esc(e instanceof Error ? e.message : String(e))}</p></div>`;
    } finally {
      clearInterval(timer);
      busy = false;
      btn.disabled = false;
      btn.textContent = "Check draft";
    }
  }
}
// ---- sign in ---------------------------------------------------------------------

function openSignIn(msg = ""): void {
  const d = $<HTMLDialogElement>("signin")!;
  $("authMsg")!.textContent = msg;
  if (!d.open) d.showModal();
  $<HTMLInputElement>("email")!.focus();
}

function wireSignIn(): void {
  const d = $<HTMLDialogElement>("signin")!;
  $("signin-cancel")!.addEventListener("click", () => d.close());
  $("signin-form")!.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $<HTMLInputElement>("email")!.value.trim();
    const password = $<HTMLInputElement>("password")!.value;
    const msg = $("authMsg")!;
    if (!email || !password) return void (msg.textContent = "Enter the email and the password.");
    const btn = $<HTMLButtonElement>("signIn")!;
    btn.disabled = true;
    btn.textContent = "Signing in...";
    msg.textContent = "";
    try {
      const b = await getBackend();
      if (!b) return void (msg.textContent = "Can't reach the app's server. Try again in a minute.");
      const { error } = await b.auth.signIn.email({ email, password });
      if (error) return void (msg.textContent = authError(error as { code?: string; status?: number }));
      $<HTMLInputElement>("password")!.value = "";
      d.close();
      await enterApp();
    } catch {
      msg.textContent = "Can't reach the sign-in service. Try again.";
    } finally {
      btn.disabled = false;
      btn.textContent = "Sign in";
    }
  });
}

function showLanding(msg = ""): void {
  state.user = null;
  state.view = null;
  state.checked = null;
  $("app")!.hidden = true;
  $("app")!.innerHTML = "";
  $("landing")!.hidden = false;
  if (msg) openSignIn(msg);
}

// ---- signed in ---------------------------------------------------------------------

async function loadTeams(): Promise<void> {
  const b = client();
  const { data, error } = await b.from("teams").select("id, name").order("created_at");
  state.teams = error ? [] : (data as { id: string; name: string }[]);
  const m = await b.from("memberships").select("team_id, role").eq("user_id", state.user!.id);
  state.roles = Object.fromEntries(((m.data ?? []) as { team_id: string; role: string }[]).map((r) => [r.team_id, r.role]));
  if (!state.teams.some((t) => t.id === state.team)) state.team = state.teams[0]?.id ?? "";
}

async function enterApp(): Promise<void> {
  const user = await currentUser();
  if (!user) return showLanding();
  state.user = user;
  await loadTeams();
  $("landing")!.hidden = true;
  $("app")!.hidden = false;
  renderShell();
  window.scrollTo(0, 0);
}

function teamName(id: string): string {
  return state.teams.find((t) => t.id === id)?.name ?? "";
}

function renderShell(): void {
  const role = state.roles[state.team] ?? "";
  const options = state.teams.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("");
  $("app")!.innerHTML = `
  <header class="site app-head">
    <div class="wrap">
      <span class="brand">${LOGO}<span>Clear<span class="to">To</span>Say</span></span>
      ${state.teams.length ? `<span class="team-sel"><label for="team" class="sr-only">Team</label><select id="team">${options}</select><span class="role" id="rolePill">${esc(role)}</span></span>` : ""}
      <span class="spacer"></span>
      <span class="who" title="${esc(state.user!.email)}">${esc(state.user!.email)}</span>
      <button type="button" class="btn on-dark sm" id="signOut">Sign out</button>
    </div>
  </header>
  <main class="wrap app-main">
    ${state.teams.length ? `<div class="app-grid">
      <section class="panel" aria-labelledby="checkh">
        <div class="panel-head"><h2 id="checkh">Check a draft</h2><span class="muted" style="font-size:14px">against the approved sources of <b id="teamLabel">${esc(teamName(state.team))}</b></span></div>
        <label for="draft" class="sr-only">Draft</label>
        <textarea id="draft" rows="4" maxlength="${MAX_DRAFT}" placeholder="Paste the post you are about to send. Short factual sentences work best."></textarea>
        <div class="draft-foot"><span id="count">0 / ${MAX_DRAFT}</span><span>Ctrl or Cmd + Enter to check</span></div>
        <div class="ex-row" id="exRow" hidden><span class="lbl">Try</span>${EXAMPLES.map(([l, d]) => `<button type="button" class="ex" data-draft="${esc(d)}" title="${esc(d)}">${esc(l)}</button>`).join("")}</div>
        <div class="actions"><button type="button" class="btn primary" id="check">Check draft</button><span class="muted" style="font-size:13px">Amazon Nova 2 Lite marks the words; the verifier decides.</span></div>
        <div id="resultWrap"><div id="result" aria-live="polite"></div></div>
        <div id="publishBox"></div>
      </section>
      <div class="side-col">
        ${sourcesPanelHtml()}
        ${teamPanelHtml()}
      </div>
    </div>` : `<div class="app-grid"><section class="panel"><h2>No team yet</h2><p class="muted">You are not a member of any team. Create one here and you become its owner, or ask a team's owner or admin to add you.</p></section><div class="side-col">${teamPanelHtml()}</div></div>`}
  </main>`;

  $("signOut")!.addEventListener("click", async () => {
    try { await client().auth.signOut(); } catch { /* signed out locally anyway */ }
    showLanding();
  });
  wireTeamPanel();
  if (!state.teams.length) return;

  const sel = $<HTMLSelectElement>("team")!;
  sel.value = state.team;
  sel.addEventListener("change", () => {
    state.team = sel.value;
    $("rolePill")!.textContent = state.roles[state.team] ?? "";
    $("teamLabel")!.textContent = teamName(state.team);
    resetResult();
    void refreshTeam();
  });
  const draft = $<HTMLTextAreaElement>("draft")!;
  draft.value = EXAMPLES[0][1];
  updateCount();
  draft.addEventListener("input", onDraftInput);
  draft.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void onCheck(); }
  });
  $("exRow")!.querySelectorAll<HTMLButtonElement>(".ex").forEach((b) => b.addEventListener("click", () => {
    draft.value = b.dataset.draft ?? "";
    onDraftInput();
    draft.focus();
  }));
  $("check")!.addEventListener("click", () => void onCheck());
  wireAddForms(() => state.team, () => { markSourcesChanged(); void refreshTeam(); });
  void refreshTeam();
}

async function refreshTeam(): Promise<void> {
  const teamId = state.team;
  const v = await loadTeamView(teamId, state.roles[teamId] ?? "");
  if (teamId !== state.team || !$("sources")) return; // switched or signed out meanwhile
  if ("error" in v) {
    $("sources")!.innerHTML = `<li class="empty">${esc(v.error)}</li>`;
    return;
  }
  state.view = v;
  renderTeamView(v, () => { markSourcesChanged(); void refreshTeam(); });
  $("exRow")!.hidden = !v.sources.some((s) => s.text === "Hall B has 80 seats.");
}

// ---- check ---------------------------------------------------------------------------

function updateCount(): void {
  const n = $<HTMLTextAreaElement>("draft")?.value.length ?? 0;
  const c = $("count");
  if (c) c.textContent = `${n} / ${MAX_DRAFT}`;
}

function onDraftInput(): void {
  updateCount();
  const now = $<HTMLTextAreaElement>("draft")!.value;
  const stale = !!state.checked && now !== state.checked.draft;
  $("resultWrap")!.classList.toggle("stale", stale);
  const note = $("staleNote");
  if (stale && !note && state.checked) $("resultWrap")!.insertAdjacentHTML("afterbegin", `<p class="stale-note" id="staleNote">This result is for the earlier text. Press Check to check the new text.</p>`);
  if (!stale) note?.remove();
  setStale(stale);
}

function markSourcesChanged(): void {
  if (!state.checked) return;
  state.checked = null;
  $("resultWrap")!.classList.add("stale");
  $("staleNote")?.remove();
  $("resultWrap")!.insertAdjacentHTML("afterbegin", `<p class="stale-note" id="staleNote">The approved sources changed after this check. Press Check again.</p>`);
  clearPublish($("publishBox")!);
}

function resetResult(): void {
  state.checked = null;
  $("staleNote")?.remove();
  $("resultWrap")?.classList.remove("stale");
  const r = $("result");
  if (r) r.innerHTML = "";
  const p = $("publishBox");
  if (p) clearPublish(p);
}

function vocab(): string[] {
  return state.view ? [...state.view.sources.map((s) => s.text), ...state.view.entities.map((e) => e.canonical)] : [];
}

async function onCheck(): Promise<void> {
  const draftEl = $<HTMLTextAreaElement>("draft")!;
  const draft = draftEl.value;
  const teamId = state.team;
  const result = $("result")!;
  if (!draft.trim()) {
    result.innerHTML = `<div class="notice"><b>Nothing to check</b><p>Paste a draft first, or pick an example.</p></div>`;
    return;
  }
  if (state.busy) return;
  state.busy = true;
  resetResult();
  const btn = $<HTMLButtonElement>("check")!;
  btn.disabled = true;
  btn.textContent = "Checking...";
  const t0 = performance.now();
  result.innerHTML = `<div class="progress"><span class="spinner" aria-hidden="true"></span><div><b>Checking against ${esc(teamName(teamId))}</b><span>Amazon Nova 2 Lite marks the parts of the draft and of each approved source, then the verifier compares every fact. <span class="elapsed" id="elapsed">0.0 s</span></span></div></div>`;
  const timer = setInterval(() => {
    const e = $("elapsed");
    if (e) e.textContent = `${((performance.now() - t0) / 1000).toFixed(1)} s`;
  }, 100);
  try {
    const r = await api<{ screen: ScreenModel }>("/api/check", { teamId, draft });
    if (teamId !== state.team || !$("result")) return;
    const ms = Math.round(performance.now() - t0);
    result.innerHTML = renderResult(r.screen, { ms, vocab: vocab() });
    state.checked = { draft, teamId, verdict: r.screen.verdict };
    if (r.screen.verdict === "CLEAR") renderPublish($("publishBox")!, { teamId, draft });
    onDraftInput();
  } catch (e) {
    if (!$("result")) return;
    const limit = e instanceof ApiError && e.status === 429;
    const title = limit ? "Limit reached" : e instanceof ApiError && e.status === 401 ? "Signed out" : "Could not check the draft";
    result.innerHTML = `<div class="notice ${limit ? "" : "bad"}"><b>${title}</b><p>${esc(e instanceof Error ? e.message : String(e))}</p></div>`;
  } finally {
    clearInterval(timer);
    state.busy = false;
    const b = $<HTMLButtonElement>("check");
    if (b) { b.disabled = false; b.textContent = "Check draft"; }
  }
}

// ---- teams -----------------------------------------------------------------------------

function teamPanelHtml(): string {
  return `<section class="panel" aria-labelledby="teamh">
    <h2 id="teamh">New team</h2>
    <label class="f" for="newTeam" style="margin-top:0">Team name</label>
    <input type="text" id="newTeam" maxlength="100" placeholder="e.g. My club" />
    ${state.teams.length ? `<label class="check-l"><input type="checkbox" id="copySources" checked /> Start with a copy of this team's sources and names</label>` : ""}
    <button type="button" class="btn sm" id="createTeam" style="margin-top:6px">Create team</button>
    <p class="fine">You become its owner, so you can change its sources. You see only teams you belong to.</p>
    <p class="err" id="teamMsg" role="alert"></p>
  </section>`;
}

function wireTeamPanel(): void {
  $("createTeam")?.addEventListener("click", async () => {
    const name = $<HTMLInputElement>("newTeam")!.value.trim();
    const msg = $("teamMsg")!;
    if (!name) return void (msg.textContent = "Type a team name first.");
    const btn = $<HTMLButtonElement>("createTeam")!;
    btn.disabled = true;
    msg.textContent = "";
    try {
      const copy = $<HTMLInputElement>("copySources")?.checked ? state.view : null;
      state.team = await createTeam(name, copy);
      await loadTeams();
      renderShell();
    } catch (e) {
      msg.textContent = e instanceof Error ? e.message : String(e);
      btn.disabled = false;
    }
  });
}

// ---- start -------------------------------------------------------------------------------

async function start(): Promise<void> {
  wireLanding();
  wireTry();
  wireSignIn();
  setSignedOutHandler((msg) => showLanding(msg));
  if (await currentUser()) await enterApp();
}

void start();
