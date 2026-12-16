// Live cross-role and quota check for FIX-ROUND-2 (migrations 20261216090000
// and 20261216091000) against the DEPLOYED preview environment.
// Two admin-created throwaway users: A (team owner) and B (added by an admin
// SQL seed as author, then approver, then admin). Never prints a password or token.
//
//   node scripts/roles-check.mjs setup   <dir>   A creates a team with a name and a source
//   node scripts/roles-check.mjs member  <dir>   B (any role) reads, writes, deletes, checks
//   node scripts/roles-check.mjs daily   <dir>   B spends its daily quota, then /api/check
//   node scripts/roles-check.mjs monthly <dir>   A /api/check while the monthly cap is full
//
// <dir> holds pw.txt, users.txt (A then B) and state.json.

import { createClient } from "@aws-amplifygen3/backend-client-js";
import { readFileSync, writeFileSync } from "node:fs";

const [phase, dir, label = ""] = process.argv.slice(2);
const SITE = "https://preview-h2hs--cleartosay.amplify.app";
const password = readFileSync(`${dir}/pw.txt`, "utf8");
const [emailA, emailB] = readFileSync(`${dir}/users.txt`, "utf8").trim().split("\n");
const statePath = `${dir}/state.json`;
const log = (name, data) => console.log(`${new Date().toISOString()} ${name} ${JSON.stringify(data)}`);
const cfg = await (await fetch(`${SITE}/api/config`)).json();

async function signIn(email) {
  const backend = createClient(cfg.backendUrl, cfg.publishableKey);
  const r = await backend.auth.signIn.email({ email, password });
  if (r.error) throw new Error(`signIn: ${r.error.code}`);
  return { backend, jwt: async () => (await backend.auth.getSession()).data.session.access_token };
}
async function check(who, teamId, draft) {
  const r = await fetch(`${SITE}/api/check`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${await who.jwt()}` },
    body: JSON.stringify({ teamId, draft }),
  });
  const b = await r.json().catch(() => null);
  return { status: r.status, verdict: b?.screen?.verdict, quota: b?.quota, error: b?.error };
}

if (phase === "setup") {
  const a = await signIn(emailA);
  const t = await a.backend.rpc("create_team", { team_name: "Roles test team" });
  const teamId = String(t.data);
  const e = await a.backend.from("entities").insert({ team_id: teamId, canonical: "Hall B", proper: true, number: "sg" });
  const s = await a.backend.from("sources").insert({ team_id: teamId, text: "Hall B has 80 seats." });
  log("A owner adds name and source", { teamId, entityOk: !e.error, sourceOk: !s.error });
  writeFileSync(statePath, JSON.stringify({ teamId }));
} else if (phase === "member") {
  const { teamId } = JSON.parse(readFileSync(statePath, "utf8"));
  const b = await signIn(emailB);
  const role = await b.backend.from("memberships").select("role").eq("team_id", teamId);
  const mine = (role.data ?? []).map((r) => r.role);
  const read = await b.backend.from("sources").select("id, text").eq("team_id", teamId);
  const ins = await b.backend.from("sources").insert({ team_id: teamId, text: `Hall B has 81 seats. (${label})` });
  const insE = await b.backend.from("entities").insert({ team_id: teamId, canonical: `Hall Z ${label}`, proper: true, number: "sg" });
  const del = await b.backend.from("sources").delete().eq("team_id", teamId).eq("text", "Hall B has 80 seats.").select("id");
  const after = await b.backend.from("sources").select("text").eq("team_id", teamId);
  const c = await check(b, teamId, "Hall B has 80 seats.");
  log(`B as ${label}`, {
    rolesSeenInTeam: mine,
    readSources: read.data?.length ?? read.error?.code,
    insertSource: ins.error ? `refused ${ins.error.code}` : "allowed",
    insertName: insE.error ? `refused ${insE.error.code}` : "allowed",
    deleteSourceRows: del.error ? `refused ${del.error.code}` : del.data.length,
    sourcesAfter: (after.data ?? []).map((r) => r.text),
    check: c,
  });
  // Put the original source back if an admin delete removed it.
  if (!del.error && del.data.length) await b.backend.from("sources").insert({ team_id: teamId, text: "Hall B has 80 seats." });
} else if (phase === "daily") {
  const { teamId } = JSON.parse(readFileSync(statePath, "utf8"));
  const b = await signIn(emailB);
  let n = 0;
  let last = "";
  for (; n < 120; n++) {
    const r = await b.backend.rpc("take_check_quota", { team: teamId });
    last = String(r.data ?? r.error?.code);
    if (last !== "ok") break;
  }
  log("B direct take_check_quota until refused", { okCalls: n, then: last });
  log("B /api/check after the daily limit", await check(b, teamId, "Hall B has 80 seats."));
} else if (phase === "monthly") {
  const { teamId } = JSON.parse(readFileSync(statePath, "utf8"));
  const a = await signIn(emailA);
  log(`A /api/check ${label}`, await check(a, teamId, "Hall B has 80 seats."));
} else {
  throw new Error("phase must be setup, member, daily or monthly");
}
