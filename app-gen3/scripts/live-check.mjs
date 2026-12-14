// Live end-to-end check against a DEPLOYED ClearToSay Gen 3 environment
// (preview only, never production). It makes the same calls the page makes:
// sign-up/sign-in on the managed backend, team + name + source rows in the
// managed Postgres through the Data API (RLS applies), and /api/check on the
// app's own server route, which calls live Amazon Nova.
//
//   SITE_URL=https://... CHECK_LOGIN_PASSWORD="$(openssl rand -base64 18)" node scripts/live-check.mjs
//
// It creates two test users and prints their emails; delete both afterwards:
//   aws amplifygen3 backend user delete --env preview --email <email> --yes
// Deleting a user cascades to the teams it created and their rows.
// Never prints the password or any token.

import { createClient } from "@aws-amplifygen3/backend-client-js";

const site = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const password = process.env.CHECK_LOGIN_PASSWORD;
if (!site || !password) throw new Error("set SITE_URL and CHECK_LOGIN_PASSWORD");

const out = { site, at: new Date().toISOString(), steps: [] };
const step = (name, data) => { out.steps.push({ name, ...data }); console.log(name, JSON.stringify(data)); };

const page = await fetch(`${site}/`);
const html = await page.text();
step("GET /", { status: page.status, loadsAppJs: html.includes("/app.js") });
const js = await fetch(`${site}/app.js`);
step("GET /app.js", { status: js.status, bytes: (await js.arrayBuffer()).byteLength });
const cfgRes = await fetch(`${site}/api/config`);
const cfg = await cfgRes.json();
step("GET /api/config", { status: cfgRes.status, backendHost: new URL(cfg.backendUrl).host, model: cfg.model, region: cfg.region });

async function user(tag) {
  const backend = createClient(cfg.backendUrl, cfg.publishableKey); // in Node each client is its own session
  const email = `cts-check-${tag}-${Date.now()}@example.com`;
  const up = await backend.auth.signUp.email({ email, password, name: `check ${tag}` });
  if (up.error) throw new Error(`signUp ${tag}: ${up.error.code} ${up.error.message}`);
  const inn = await backend.auth.signIn.email({ email, password });
  if (inn.error) throw new Error(`signIn ${tag}: ${inn.error.code} ${inn.error.message}`);
  const { data } = await backend.auth.getSession();
  step(`user ${tag}`, { email, signedUp: true, signedIn: !!data.session, userId: data.session?.user?.id });
  return { backend, email, jwt: () => backend.auth.getSession().then((r) => r.data.session.access_token) };
}

async function post(path, who, body) {
  const r = await fetch(`${site}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(who ? { authorization: `Bearer ${await who.jwt()}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: r.status, body: await r.json().catch(() => null) };
}

const summary = (s) => s.verdict === "CLEAR"
  ? { verdict: s.verdict, facts: s.facts.map((f) => ({ fact: f.text, sourceLine: f.sourceLine })) }
  : { verdict: s.verdict, headline: s.headline, details: s.details.map((d) => ({ draft: d.draftQuote, reason: d.reason, differing: d.differingSlots, sourceLine: d.sourceLine })) };

const a = await user("a");
const b = await user("b");
const emails = [a.email, b.email];
try {
  const team = await a.backend.rpc("create_team", { team_name: "Madurai Cloud Study Group" });
  if (team.error) throw new Error(`create_team: ${team.error.code} ${team.error.message}`);
  const teamId = String(team.data);
  step("A create_team", { teamId });

  const ent = await a.backend.from("entities").insert({ team_id: teamId, canonical: "Hall B", proper: true, number: "sg" }).select("id");
  step("A declare name 'Hall B' (proper, singular)", { ok: !ent.error, error: ent.error?.code });
  const src = await a.backend.from("sources").insert({ team_id: teamId, text: "Hall B has 80 seats." }).select("id, text");
  step("A add source", { ok: !src.error, error: src.error?.code, source: src.data?.[0]?.text });
  const listed = await a.backend.from("sources").select("text").eq("team_id", teamId);
  step("A list sources", { rows: listed.data?.length, error: listed.error?.code });

  for (const draft of ["Hall B has 80 seats.", "Hall B has 90 seats.", "Hall B has 120 seats."]) {
    const r = await post("/api/check", a, { teamId, draft });
    step(`A /api/check "${draft}"`, { status: r.status, model: r.body?.model, ms: r.body?.ms, ...(r.body?.screen ? summary(r.body.screen) : { body: r.body }) });
  }
  const pub = await post("/api/publish", a, { teamId, draft: "Hall B has 80 seats." });
  step("A /api/publish", { status: pub.status, state: pub.body?.state, published: pub.body?.published, detail: pub.body?.detail });

  // Team boundary: B is not a member of A's team.
  const bTeams = await b.backend.from("teams").select("id").eq("id", teamId);
  const bSrc = await b.backend.from("sources").select("text").eq("team_id", teamId);
  step("B reads A's team and sources", { teams: bTeams.data?.length ?? null, sources: bSrc.data?.length ?? null, error: bSrc.error?.code });
  const bIns = await b.backend.from("sources").insert({ team_id: teamId, text: "Hall B has 500 seats." });
  step("B writes a source into A's team", { refused: !!bIns.error, error: bIns.error?.code });
  const bCheck = await post("/api/check", b, { teamId, draft: "Hall B has 80 seats." });
  step("B /api/check on A's team", { status: bCheck.status, ...(bCheck.body?.screen ? summary(bCheck.body.screen) : { body: bCheck.body }) });
  const anon = createClient(cfg.backendUrl, cfg.publishableKey);
  const anonSrc = await anon.from("sources").select("text");
  step("signed-out reads sources", { rows: anonSrc.data?.length ?? null, error: anonSrc.error?.code ?? null });
  const noAuth = await post("/api/check", null, { teamId, draft: "Hall B has 80 seats." });
  step("/api/check with no sign-in", { status: noAuth.status, body: noAuth.body });
} finally {
  console.log("TEST USERS TO DELETE:", emails.join(" "));
}
console.log("RESULT_JSON", JSON.stringify(out));
