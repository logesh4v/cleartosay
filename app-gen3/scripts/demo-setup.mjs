// Seeds the judge demo team as the demo user, through the public app's own
// backend (the same calls the page makes). The demo account is created first
// by an admin (sign-up is closed):
//   cat <dir>/pw.txt | aws amplifygen3 backend user create --env preview --email <e> --email-verified
//
//   node scripts/demo-setup.mjs <dir> <email>     creates the team, names and sources
//   node scripts/demo-setup.mjs <dir> <email> check "<draft>"   runs /api/check on it
//
// <dir> holds pw.txt and gets state.json. Never prints the password or a token.
// All sources are synthetic: a made-up college cloud club event.

import { createClient } from "@aws-amplifygen3/backend-client-js";
import { readFileSync, writeFileSync } from "node:fs";

const [dir, email, phase, draft] = process.argv.slice(2);
const SITE = "https://preview-h2hs--cleartosay.amplify.app";
const password = readFileSync(`${dir}/pw.txt`, "utf8");
const cfg = await (await fetch(`${SITE}/api/config`)).json();
const backend = createClient(cfg.backendUrl, cfg.publishableKey);
const si = await backend.auth.signIn.email({ email, password });
if (si.error) throw new Error(`signIn: ${si.error.code}`);
const jwt = async () => (await backend.auth.getSession()).data.session.access_token;

export const TEAM_NAME = "Cloud Club - Build Day 2027";
export const NAMES = [
  { canonical: "Hall B", proper: true, number: "sg" },
  { canonical: "Kiro", proper: true, number: "sg" },
  { canonical: "Bedrock", proper: true, number: "sg" },
];
export const SOURCES = [
  "The meetup is on 23 January 2027.",
  "Registration closes on 16 January 2027.",
  "Hall B has 80 seats.",
  "Entry is free for students.",
  "The talks cover Kiro and Bedrock.",
];

if (!phase || phase === "reseed") {
  let teamId;
  if (phase === "reseed") {
    teamId = JSON.parse(readFileSync(`${dir}/state.json`, "utf8")).teamId;
    for (const t of ["sources", "entities"]) {
      const r = await backend.from(t).delete().eq("team_id", teamId);
      if (r.error) throw new Error(`clear ${t}: ${r.error.code}`);
    }
  } else {
    const team = await backend.rpc("create_team", { team_name: TEAM_NAME });
    if (team.error) throw new Error(`create_team: ${team.error.code}`);
    teamId = String(team.data);
  }
  for (const n of NAMES) {
    const r = await backend.from("entities").insert({ team_id: teamId, ...n });
    if (r.error) throw new Error(`entity ${n.canonical}: ${r.error.code}`);
  }
  for (const text of SOURCES) {
    const r = await backend.from("sources").insert({ team_id: teamId, text });
    if (r.error) throw new Error(`source: ${r.error.code}`);
  }
  writeFileSync(`${dir}/state.json`, JSON.stringify({ teamId }));
  console.log(JSON.stringify({ teamId, names: NAMES.length, sources: SOURCES.length }));
} else if (phase === "publish") {
  // One CLEAR draft through /api/receipt then /api/publish, as the demo user.
  const { teamId } = JSON.parse(readFileSync(`${dir}/state.json`, "utf8"));
  const post = async (path, body) => {
    const r = await fetch(`${SITE}${path}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await jwt()}` }, body: JSON.stringify(body) });
    return { status: r.status, ...(await r.json()) };
  };
  const rc = await post("/api/receipt", { teamId, draft });
  console.log(new Date().toISOString(), "receipt", JSON.stringify(rc));
  if (rc.verdict === "CLEAR") console.log(new Date().toISOString(), "publish", JSON.stringify(await post("/api/publish", { receiptId: rc.receiptId, draft })));
} else if (phase === "check") {
  const { teamId } = JSON.parse(readFileSync(`${dir}/state.json`, "utf8"));
  const r = await fetch(`${SITE}/api/check`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${await jwt()}` },
    body: JSON.stringify({ teamId, draft }),
  });
  const s = (await r.json()).screen;
  console.log(JSON.stringify({ draft, verdict: s?.verdict, headline: s?.headline, reasons: s?.details?.map((d) => d.reason) }));
}
