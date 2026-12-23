// The approved-sources panel: the team's sources and declared names, read
// through the Data API as the signed-in user (row level security decides what
// exists). Owners and admins can add and remove them; the migration
// 20261216090000 enforces that in the database, the page only hides controls.

import { client } from "./api.ts";
import { esc } from "./render.ts";

export interface Source { id: string; text: string; lifecycle: string; approved_at: string }
export interface Entity { id: string; canonical: string; proper: boolean; number: string | null }

export interface TeamView {
  teamId: string;
  role: string; // owner | admin | approver | author
  sources: Source[];
  entities: Entity[];
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T | null;
export const canEdit = (role: string) => role === "owner" || role === "admin";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function day(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export async function loadTeamView(teamId: string, role: string): Promise<TeamView | { error: string }> {
  const b = client();
  const [src, ent] = await Promise.all([
    b.from("sources").select("id, text, lifecycle, approved_at").eq("team_id", teamId).order("approved_at"),
    b.from("entities").select("id, canonical, proper, number").eq("team_id", teamId).order("created_at"),
  ]);
  if (src.error || ent.error) return { error: "Could not load this team's sources. Reload the page to try again." };
  return { teamId, role, sources: (src.data ?? []) as Source[], entities: (ent.data ?? []) as Entity[] };
}

export function sourcesPanelHtml(): string {
  return `<section class="panel" id="sourcesPanel" aria-labelledby="srch">
    <div class="panel-head"><h2 id="srch">Approved sources</h2><span class="pill" id="srcCount"></span></div>
    <ul class="srclist edit" id="sources"><li class="empty">Loading...</li></ul>
    <h3 class="sec">Declared names</h3>
    <div class="names" id="entities"></div>
    <p class="fine" id="roleNote"></p>
    <details class="add" id="addBox" hidden>
      <summary>Add a source or a name</summary>
      <label class="f" for="newSource">Approved source (one or two short sentences)</label>
      <textarea id="newSource" rows="2" maxlength="2000" placeholder="e.g. Hall B has 80 seats."></textarea>
      <label class="check-l"><input type="checkbox" id="isCorrection" /> This corrects an earlier source</label>
      <button type="button" class="btn sm" id="addSource">Approve source</button>
      <label class="f" for="newName" style="margin-top:18px">Declare a name (a place, product or person)</label>
      <input type="text" id="newName" maxlength="200" placeholder="e.g. Hall B" />
      <div class="inline" style="margin-top:8px">
        <label class="check-l" style="margin:0"><input type="checkbox" id="isProper" checked /> Proper name</label>
        <select id="number" aria-label="Singular or plural"><option value="sg">singular</option><option value="pl">plural</option><option value="">not set</option></select>
        <button type="button" class="btn sm" id="addName">Save name</button>
      </div>
    </details>
    <p class="err" id="adminMsg" role="alert"></p>
  </section>`;
}

export function renderTeamView(v: TeamView, onChange: () => void): void {
  const edit = canEdit(v.role);
  const list = $("sources");
  const names = $("entities");
  if (!list || !names) return;
  $("srcCount")!.textContent = String(v.sources.length);
  list.innerHTML = v.sources.length
    ? v.sources.map((s) => `<li><span class="t">${esc(s.text)}<span class="m">${s.lifecycle === "correction" ? "correction &middot; " : ""}approved ${esc(day(s.approved_at))}</span></span>${edit ? `<button type="button" class="x" data-del-src="${esc(s.id)}" title="Remove this source" aria-label="Remove source: ${esc(s.text)}">&times;</button>` : ""}</li>`).join("")
    : `<li class="empty">No approved sources yet.${edit ? " Add the first one below." : " Ask an owner or admin to add them."}</li>`;
  names.innerHTML = v.entities.length
    ? v.entities.map((e) => `<span class="name" title="${e.proper ? "proper name" : "ordinary word"}${e.number ? `, ${e.number === "pl" ? "plural" : "singular"}` : ""}">${esc(e.canonical)}${edit ? `<button type="button" class="x" data-del-ent="${esc(e.id)}" title="Remove this name" aria-label="Remove name: ${esc(e.canonical)}">&times;</button>` : ""}</span>`).join("")
    : `<span class="muted" style="font-size:14px">No names declared.</span>`;
  $("roleNote")!.textContent = edit
    ? `You are ${v.role === "owner" ? "the owner" : "an admin"} of this team: you can add and remove sources and names. Changes apply to every member's next check.`
    : `Your role here is ${v.role || "member"}: you can check and publish. Only an owner or admin can change the sources.`;
  $("addBox")!.hidden = !edit;
  $("adminMsg")!.textContent = "";

  list.querySelectorAll<HTMLButtonElement>("[data-del-src]").forEach((b) => b.addEventListener("click", async () => {
    const s = v.sources.find((x) => x.id === b.dataset.delSrc);
    if (!s || !confirm(`Remove this approved source?\n\n"${s.text}"\n\nDrafts that rely on it will HOLD.`)) return;
    b.disabled = true;
    const r = await client().from("sources").delete().eq("id", s.id).select("id");
    if (r.error || !(r.data ?? []).length) $("adminMsg")!.textContent = "Not removed. Only an owner or admin can remove sources.";
    onChange();
  }));
  names.querySelectorAll<HTMLButtonElement>("[data-del-ent]").forEach((b) => b.addEventListener("click", async () => {
    const e = v.entities.find((x) => x.id === b.dataset.delEnt);
    if (!e || !confirm(`Remove the declared name "${e.canonical}"?\n\nDrafts that use it may HOLD as an unknown word.`)) return;
    b.disabled = true;
    const r = await client().from("entities").delete().eq("id", e.id).select("id");
    if (r.error || !(r.data ?? []).length) $("adminMsg")!.textContent = "Not removed. Only an owner or admin can remove names.";
    onChange();
  }));
}

export function wireAddForms(getTeam: () => string, onChange: () => void): void {
  $("addSource")?.addEventListener("click", async () => {
    const text = $<HTMLTextAreaElement>("newSource")!.value.trim();
    if (!text) return void ($("adminMsg")!.textContent = "Type the source text first.");
    const lifecycle = $<HTMLInputElement>("isCorrection")!.checked ? "correction" : "active";
    const { error } = await client().from("sources").insert({ team_id: getTeam(), text, lifecycle });
    if (error) return void ($("adminMsg")!.textContent = "Could not save the source. Only an owner or admin can add sources.");
    $<HTMLTextAreaElement>("newSource")!.value = "";
    $<HTMLInputElement>("isCorrection")!.checked = false;
    onChange();
  });
  $("addName")?.addEventListener("click", async () => {
    const canonical = $<HTMLInputElement>("newName")!.value.trim();
    if (!canonical) return void ($("adminMsg")!.textContent = "Type the name first.");
    const number = $<HTMLSelectElement>("number")!.value || null;
    const proper = $<HTMLInputElement>("isProper")!.checked;
    const { error } = await client().from("entities").insert({ team_id: getTeam(), canonical, proper, number });
    if (error) return void ($("adminMsg")!.textContent = "Could not save the name. Only an owner or admin can declare names.");
    $<HTMLInputElement>("newName")!.value = "";
    onChange();
  });
}

// Create a team (the caller becomes its owner) and optionally copy the current
// team's sources and names into it, so it can be changed freely.
export async function createTeam(name: string, copyFrom: TeamView | null): Promise<string> {
  const b = client();
  const { data, error } = await b.rpc("create_team", { team_name: name });
  if (error || !data) throw new Error("Could not create the team. Use 1 to 100 characters.");
  const id = String(data);
  if (copyFrom) {
    if (copyFrom.entities.length) {
      const r = await b.from("entities").insert(copyFrom.entities.map((e) => ({ team_id: id, canonical: e.canonical, proper: e.proper, number: e.number })));
      if (r.error) throw new Error("The team was created, but its names could not be copied.");
    }
    if (copyFrom.sources.length) {
      const r = await b.from("sources").insert(copyFrom.sources.map((s) => ({ team_id: id, text: s.text, lifecycle: s.lifecycle })));
      if (r.error) throw new Error("The team was created, but its sources could not be copied.");
    }
  }
  return id;
}
