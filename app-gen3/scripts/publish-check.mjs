// Live check for APP-PUBLISH-1 against the DEPLOYED preview environment.
// Test users are created beforehand by an admin (sign-up is closed):
//   openssl rand -base64 18 | tr -d '\n' > <dir>/pw.txt
//   cat <dir>/pw.txt | aws amplifygen3 backend user create --env preview --email <a> --email-verified
// and deleted afterwards with `aws amplifygen3 backend user delete --env preview --email <e> --yes`
// (deleting A cascades to the team it created and its rows).
//
//   node scripts/publish-check.mjs setup  <dir>   A creates a team, declares Hall B, adds the source
//   node scripts/publish-check.mjs direct <dir>   invokes cts-check with A's / B's JWT from this
//                                                 machine (before the app role exists)
//   node scripts/publish-check.mjs public <dir>   every check through the public URL only
//
// <dir> holds pw.txt, users.txt (A then B) and state.json. Never prints the
// password or a token.

import { createClient } from "@aws-amplifygen3/backend-client-js";
import { readFileSync, writeFileSync } from "node:fs";

const [phase, dir] = process.argv.slice(2);
const SITE = "https://preview-h2hs--cleartosay.amplify.app";
const password = readFileSync(`${dir}/pw.txt`, "utf8");
const [emailA, emailB] = readFileSync(`${dir}/users.txt`, "utf8").trim().split("\n");
const statePath = `${dir}/state.json`;
const log = (name, data) => console.log(`${new Date().toISOString()} ${name} ${JSON.stringify(data)}`);

const cfg = await (await fetch(`${SITE}/api/config`)).json();
async function signIn(email) {
  const backend = createClient(cfg.backendUrl, cfg.publishableKey);
  const r = await backend.auth.signIn.email({ email, password });
  if (r.error) throw new Error(`signIn ${email}: ${r.error.code}`);
  return { backend, email, jwt: async () => (await backend.auth.getSession()).data.session.access_token };
}
async function post(path, who, body) {
  const r = await fetch(`${SITE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(who ? { authorization: `Bearer ${await who.jwt()}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: r.status, body: await r.json().catch(() => null) };
}

if (phase === "setup") {
  const a = await signIn(emailA);
  const team = await a.backend.rpc("create_team", { team_name: "Madurai Cloud Study Group" });
  if (team.error) throw new Error(`create_team: ${team.error.code}`);
  const teamId = String(team.data);
  const ent = await a.backend.from("entities").insert({ team_id: teamId, canonical: "Hall B", proper: true, number: "sg" });
  const src = await a.backend.from("sources").insert({ team_id: teamId, text: "Hall B has 80 seats." });
  log("setup", { teamId, entityOk: !ent.error, sourceOk: !src.error });
  writeFileSync(statePath, JSON.stringify({ teamId }));
} else if (phase === "direct") {
  const { makeAwsTransports, requestReceipt } = await import("../../gateway/src/appPublishClient.ts");
  const t = await makeAwsTransports({ region: "ap-southeast-2", checkFunction: "cts-check", invokerRoleArn: "arn:aws:iam::633898796092:role/cts-agent-invoker", gatewayUrl: "https://unused.example/mcp" });
  const a = await signIn(emailA);
  const b = await signIn(emailB);
  for (const [who, u, draft] of [["A", a, "Hall B has 80 seats."], ["A", a, "Hall B has 120 seats."], ["B", b, "Hall B has 80 seats."]]) {
    const { teamId } = JSON.parse(readFileSync(statePath, "utf8"));
    const r = await requestReceipt(t, draft, await u.jwt(), teamId);
    log(`direct cts-check ${who} "${draft}"`, { verdict: r.verdict, reason: r.reason, receipt: r.receiptId ? `${r.receiptId.slice(0, 8)}...` : undefined });
  }
} else if (phase === "public") {
  const { teamId } = JSON.parse(readFileSync(statePath, "utf8"));
  const a = await signIn(emailA);
  const b = await signIn(emailB);
  const out = {};
  const signup = await fetch(`${cfg.backendUrl}/auth/sign-up/email`, {
    method: "POST",
    headers: { apikey: cfg.publishableKey, "content-type": "application/json", origin: SITE },
    body: JSON.stringify({ email: `cts-signup-probe-${Date.now()}@example.com`, password: "probe-password-123", name: "probe" }),
  });
  log("sign-up attempt (public backend)", { status: signup.status, body: await signup.json().catch(() => null) });
  for (const draft of ["Hall B has 80 seats.", "Hall B has 120 seats."]) {
    const r = await post("/api/check", a, { teamId, draft });
    const s = r.body?.screen;
    log(`A /api/check "${draft}"`, { status: r.status, verdict: s?.verdict, headline: s?.headline, reasons: s?.details?.map((d) => d.reason), differing: s?.details?.map((d) => d.differingSlots) });
  }
  // 1. CLEAR -> receipt -> publish once
  const rc = await post("/api/receipt", a, { teamId, draft: "Hall B has 80 seats." });
  log("A /api/receipt CLEAR draft", { status: rc.status, verdict: rc.body?.verdict, receipt: rc.body?.receiptId });
  const pub = await post("/api/publish", a, { receiptId: rc.body?.receiptId, draft: "Hall B has 80 seats." });
  log("A /api/publish same text", { status: pub.status, ...pub.body });
  const again = await post("/api/publish", a, { receiptId: rc.body?.receiptId, draft: "Hall B has 80 seats." });
  log("A /api/publish same receipt again", { status: again.status, ...again.body });
  out.publishedReceipt = rc.body?.receiptId;
  // 2. HOLD post: no receipt
  const hold = await post("/api/receipt", a, { teamId, draft: "Hall B has 120 seats." });
  log("A /api/receipt HOLD draft", { status: hold.status, ...hold.body });
  // 3. Edited text: receipt for the CLEAR text, publish different text
  const rc2 = await post("/api/receipt", a, { teamId, draft: "Hall B has 80 seats." });
  log("A /api/receipt CLEAR draft (second)", { status: rc2.status, verdict: rc2.body?.verdict, receipt: rc2.body?.receiptId });
  const edited = await post("/api/publish", a, { receiptId: rc2.body?.receiptId, draft: "Hall B has 800 seats." });
  log("A /api/publish edited text", { status: edited.status, ...edited.body });
  out.editedReceipt = rc2.body?.receiptId;
  // 4. Outsider B: RLS shows no team row
  const rb = await post("/api/receipt", b, { teamId, draft: "Hall B has 80 seats." });
  log("B (not a member) /api/receipt", { status: rb.status, ...rb.body });
  // 4b. Any team works: B creates its own team in the app and gets a CLEAR
  // receipt for it (not published, so the receiver keeps one line).
  const tb = await b.backend.rpc("create_team", { team_name: "Second test team" });
  const teamB = String(tb.data);
  await b.backend.from("entities").insert({ team_id: teamB, canonical: "Hall B", proper: true, number: "sg" });
  await b.backend.from("sources").insert({ team_id: teamB, text: "Hall B has 80 seats." });
  const rbOwn = await post("/api/receipt", b, { teamId: teamB, draft: "Hall B has 80 seats." });
  log("B own new team /api/receipt", { teamB, status: rbOwn.status, verdict: rbOwn.body?.verdict, receipt: rbOwn.body?.receiptId ? `${rbOwn.body.receiptId.slice(0, 8)}...` : undefined, reason: rbOwn.body?.reason });
  const aOnB = await post("/api/receipt", a, { teamId: teamB, draft: "Hall B has 80 seats." });
  log("A (not in B's team) /api/receipt with B's team id", { status: aOnB.status, ...aOnB.body });
  // 5. A made-up receipt id
  const fake = await post("/api/publish", a, { receiptId: "0".repeat(64), draft: "Hall B has 80 seats." });
  log("A /api/publish made-up receipt", { status: fake.status, ...fake.body });
  // 6. Signed out
  const anon = await post("/api/receipt", null, { teamId, draft: "Hall B has 80 seats." });
  log("signed-out /api/receipt", { status: anon.status, ...anon.body });
  writeFileSync(statePath, JSON.stringify({ teamId, ...out }));
} else {
  throw new Error("phase must be setup, direct or public");
}
