// Records the landing page's example results from the DEPLOYED app: signs in
// as a member of the seeded demo team, runs /api/check on each example draft
// and writes web/examples.json (the drafts, the full screens, the round-trip
// time, the team's sources and names). Rebuild and redeploy afterwards.
//
//   CTS_ACCESS_FILE=<owner's judge-access note> node scripts/capture-examples.mjs
//
// The access note is the owner-only, gitignored submission/JUDGE-ACCESS.md: its
// "Email:", "Password:" and team "(id <uuid>)" lines are read in memory. The
// password and tokens are never printed or written. Each draft spends one
// check of the account's daily quota.

import { createClient } from "@aws-amplifygen3/backend-client-js";
import { readFileSync, writeFileSync } from "node:fs";

const SITE = process.env.SITE ?? "https://preview-h2hs--cleartosay.amplify.app";
const accessFile = process.env.CTS_ACCESS_FILE;
if (!accessFile) throw new Error("set CTS_ACCESS_FILE to the owner's judge-access note");
const access = readFileSync(accessFile, "utf8");
const email = access.match(/Email:\s*(\S+)/)?.[1];
const password = access.match(/Password:\s*(\S+)/)?.[1];
const teamId = access.match(/\(id ([0-9a-f-]{36})\)/)?.[1];
if (!email || !password || !teamId) throw new Error("the access note has no Email, Password or team id line");

export const EXAMPLES = [
  ["Correct fact", "Hall B has 80 seats."],
  ["Wrong number", "Hall B has 120 seats."],
  ["Wrong date", "The meetup is on 24 January 2027."],
  ["Wrong condition", "Entry is free for everyone."],
  ["Unknown word", "The talks cover Kiro and SageMaker."],
  ["Three facts", "The meetup is on 23 January 2027. Hall B has 80 seats. Entry is free for students."],
  ["One wrong of two", "The meetup is on 23 January 2027. Hall B has 120 seats."],
];

const cfg = await (await fetch(`${SITE}/api/config`)).json();
const backend = createClient(cfg.backendUrl, cfg.publishableKey);
const si = await backend.auth.signIn.email({ email, password });
if (si.error) throw new Error(`signIn: ${si.error.code}`);
const jwt = async () => (await backend.auth.getSession()).data.session.access_token;

const team = await backend.from("teams").select("name").eq("id", teamId);
const src = await backend.from("sources").select("text").eq("team_id", teamId).order("approved_at");
const ent = await backend.from("entities").select("canonical").eq("team_id", teamId).order("created_at");
if (team.error || !team.data?.length || src.error || ent.error) throw new Error("could not read the demo team as this user");

const examples = [];
for (const [label, draft] of EXAMPLES) {
  const t0 = Date.now();
  const r = await fetch(`${SITE}/api/check`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${await jwt()}` },
    body: JSON.stringify({ teamId, draft }),
  });
  const body = await r.json();
  const ms = Date.now() - t0;
  if (r.status !== 200 || !body.screen) throw new Error(`${label}: HTTP ${r.status} ${JSON.stringify(body).slice(0, 200)}`);
  examples.push({ label, draft, ms, screen: body.screen });
  console.log(JSON.stringify({ label, verdict: body.screen.verdict, headline: body.screen.headline, ms }));
}

const out = {
  capturedAt: new Date().toISOString(),
  site: SITE,
  model: cfg.model,
  team: team.data[0].name,
  sources: src.data.map((s) => s.text),
  names: ent.data.map((e) => e.canonical),
  examples,
};
writeFileSync(new URL("../web/examples.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log("wrote web/examples.json");
