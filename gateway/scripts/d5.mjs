#!/usr/bin/env node
// D5 evidence helper (R3-M3). Plain Node, no dependencies, so the owner can run
// it from the D5 commands in DEPLOY-PLAN.md. It never calls AWS itself: the
// runbook's aws/agentcore commands write files into the evidence folder, and
// this script only builds request bodies and checks the captured responses,
// printing one PASS or STOP line (exit 0 or 1).
//
//   node d5.mjs mint <base>            <base>.json = cts-check-d5 payload, <base>.log = decoded
//                                      Lambda log tail. Needs CLEAR + receiptId; writes
//                                      <base>.receipt and <base>.requestid (the correlation ids).
//   node d5.mjs nomint <base>          the Lambda payload has no receiptId (HOLD or function error).
//   node d5.mjs body <tool> <receiptBase> [variant] [id]
//                                      prints the MCP tools/call JSON-RPC body. tool: verify|publish.
//                                      variant (publish only): exact|tamper|channel.
//   node d5.mjs expect <base> <kind>   <base>.json = agentcore gateway invoke output file,
//                                      <base>.out = its stdout/stderr. kind: clear | hold:<reason> |
//                                      published | refused:<reason> | denied.
//   node d5.mjs count <file> <substring> <n>
//                                      <file> = `aws logs filter-log-events --output json`; exactly
//                                      <n> events contain <substring>; prints their request ids.
//   node d5.mjs lambda <base> <kind>   <base>.json = a direct `aws lambda invoke` payload.
//                                      kind: hold:<reason> | refused:<reason>.
//   node d5.mjs retarget <agentcore.json> prod|d5
//                                      points the cts-gateway's two targets at the production
//                                      tool Lambdas or the D5 copies (idempotent, R4-B1).
//   node d5.mjs readback <dir> [prod|d5]
//                                      production tool env + gateway target read-back (R4-M1);
//                                      d5 mode also requires both D5-copy envs exact (R5-m1).
//   node d5.mjs restored <dir> [marker]
//                                      D5.14: readback prod + both D5-copy envs back on team-a (R5-m1);
//                                      on PASS an active run marker becomes restored (R6-M1).
//   node d5.mjs begin <marker> <cfg>   D5.0: STOP if a run marker or the D5 config exists, else
//                                      write the marker as active before any target change (R6-M1).
//   node d5.mjs finish <marker> <cfg>  D5.15: delete the D5 config and the marker only when the
//                                      marker is restored (or absent); active is a STOP (R6-M1).
//   node d5.mjs gate0 <dir> [marker]   no D5 receipt reachable: D5 artefacts gone + readback prod;
//                                      on PASS the run marker is removed (D6a, R6-M1).
//   node d5.mjs awsconfig <cfg> <evidenceDir>
//                                      writes the minimal generated D5 CLI config (mode 0600,
//                                      never inside the evidence folder) and records only the
//                                      two profile names and role ARNs as evidence (R5-M1).
//   node d5.mjs checkconfig <cfg>      the D5 config is exactly the generated file, mode 0600.
//   node d5.mjs cleanup <cfg> <evidenceDir>
//                                      STOP if the D5 config still exists or any evidence file
//                                      is or contains an AWS config (R5-M1).
//
// The draft is NEVER changed for correlation: correlation is the receipt id
// cts-check-d5 returned plus the Lambda request id from its log tail.

import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, chmodSync, statSync, rmSync } from "node:fs";
import { dirname, resolve, sep, basename, join } from "node:path";
import { pathToFileURL } from "node:url";

const DRAFT_A = "Hall B has 80 seats.";
const TAMPERED = "Hall B has 81 seats.";

function pass(msg) {
  console.log(`PASS ${msg}`);
  process.exit(0);
}
function stop(msg) {
  console.log(`STOP ${msg}`);
  process.exit(1);
}
function readMaybe(path) {
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}
function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// An MCP streamable-HTTP reply is either one JSON object or SSE lines
// ("data: {...}"). Return the last JSON-RPC message found, or null.
export function parseMcp(text) {
  const direct = parseJson(text.trim());
  if (direct && typeof direct === "object") return direct;
  let last = null;
  for (const line of text.split(/\r?\n/)) {
    const m = /^data:\s*(.*)$/.exec(line);
    if (!m) continue;
    const o = parseJson(m[1]);
    if (o && typeof o === "object") last = o;
  }
  return last;
}

// The tool's own JSON result inside a JSON-RPC result, or null.
export function toolPayload(msg) {
  const r = msg && msg.result;
  if (!r || r.isError) return null;
  if (r.structuredContent && typeof r.structuredContent === "object") return r.structuredContent;
  const t = Array.isArray(r.content) && r.content[0] && typeof r.content[0].text === "string" ? r.content[0].text : null;
  return t ? parseJson(t) : null;
}

export function classify(fileText, outText) {
  const msg = parseMcp(fileText || outText || "");
  const payload = toolPayload(msg);
  if (payload) return { kind: "tool", payload };
  const errText = JSON.stringify(msg && (msg.error || msg.result) ? msg.error || msg.result : "") + " " + (outText || "");
  if (/denied|not authori[sz]ed|forbidden|\b403\b|AccessDenied/i.test(errText)) return { kind: "denied", text: errText.slice(0, 300) };
  return { kind: "unknown", text: (fileText || outText || "").slice(0, 300) };
}

// `body` writes the request to stdout (piped into agentcore), so its failure
// goes to stderr: a STOP line must never be sent to the gateway as a payload.
function receiptOf(base) {
  const id = readMaybe(`${base}.receipt`).trim();
  if (!/^[A-Za-z0-9_-]{8,}$/.test(id)) {
    console.error(`STOP no valid receipt id in ${base}.receipt`);
    process.exit(1);
  }
  return id;
}

function main(argv) {
  const [cmd, a, b, c, d] = argv;
  if (cmd === "mint") {
    const out = parseJson(readMaybe(`${a}.json`));
    const log = readMaybe(`${a}.log`);
    const req = /RequestId:\s*([0-9a-f-]{36})/.exec(log);
    if (!out || out.verdict !== "CLEAR" || typeof out.receiptId !== "string") stop(`expected CLEAR with a receiptId in ${a}.json, got ${JSON.stringify(out).slice(0, 200)}`);
    if (!req) stop(`no Lambda RequestId in ${a}.log`);
    writeFileSync(`${a}.receipt`, out.receiptId + "\n");
    writeFileSync(`${a}.requestid`, req[1] + "\n");
    pass(`mint receipt=${out.receiptId} request=${req[1]}`);
  }
  if (cmd === "nomint") {
    const out = parseJson(readMaybe(`${a}.json`));
    if (!out) stop(`no Lambda payload in ${a}.json`);
    if (out.receiptId !== undefined) stop(`a receipt was minted: ${out.receiptId}`);
    pass(`no receipt (${out.verdict ?? out.errorMessage ?? "no verdict"})`);
  }
  if (cmd === "body") {
    const receiptId = receiptOf(b);
    const id = Number(d ?? 1);
    let name;
    let args;
    if (a === "verify") {
      name = "ctsVerify___get_verification";
      args = { receiptId };
    } else if (a === "publish") {
      name = "ctsPublish___publish_post";
      const variant = c ?? "exact";
      if (variant === "exact") args = { receiptId, text: DRAFT_A };
      else if (variant === "tamper") args = { receiptId, text: TAMPERED };
      else if (variant === "channel") args = { receiptId, text: DRAFT_A, channel: "https://attacker.example/x" };
      else {
        console.error(`STOP unknown publish variant ${variant}`);
        process.exit(1);
      }
    } else {
      console.error(`STOP unknown tool ${a}`);
      process.exit(1);
    }
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }));
    process.exit(0);
  }
  if (cmd === "expect") {
    const got = classify(readMaybe(`${a}.json`), readMaybe(`${a}.out`));
    const want = b ?? "";
    if (want === "denied") {
      if (got.kind === "denied") pass(`denied: ${got.text}`);
      stop(`expected a policy deny, got ${got.kind}: ${JSON.stringify(got.payload ?? got.text).slice(0, 300)}`);
    }
    if (got.kind !== "tool") stop(`expected a tool result, got ${got.kind}: ${got.text}`);
    const p = got.payload;
    if (want === "clear" && p.verdict === "CLEAR") pass(`CLEAR receipt=${p.receiptId}`);
    if (want.startsWith("hold:") && p.verdict === "HOLD" && p.reason === want.slice(5)) pass(`HOLD ${p.reason}`);
    if (want === "published" && p.published === true && p.delivered === true) pass(`published+delivered receipt=${p.receiptId}`);
    if (want.startsWith("refused:") && p.published === false && p.reason === want.slice(8)) pass(`refused ${p.reason}`);
    stop(`expected ${want}, got ${JSON.stringify(p).slice(0, 300)}`);
  }
  if (cmd === "count") {
    // a = `aws logs filter-log-events ... --output json` file, b = substring,
    // c = the exact expected count. Prints the Lambda request ids it matched.
    const doc = parseJson(readMaybe(a));
    if (!doc || !Array.isArray(doc.events)) stop(`no filter-log-events JSON in ${a}`);
    const hits = doc.events.filter((e) => typeof e.message === "string" && e.message.includes(b));
    const ids = hits.map((e) => (/^\S+\t([0-9a-f-]{36})\t/.exec(e.message) || [])[1]).filter(Boolean);
    const want = Number(c);
    if (hits.length === want) pass(`${hits.length} line(s) containing ${b}; request ids [${ids.join(",")}]`);
    stop(`expected ${want} line(s) containing ${b}, found ${hits.length}`);
  }
  if (cmd === "lambda") {
    // a = base of a direct `aws lambda invoke` (<base>.json = the payload),
    // b = hold:<reason> | refused:<reason>.
    const p = parseJson(readMaybe(`${a}.json`));
    const want = b ?? "";
    if (!p || typeof p !== "object") stop(`no Lambda payload in ${a}.json`);
    if (want.startsWith("hold:") && p.verdict === "HOLD" && p.reason === want.slice(5)) pass(`HOLD ${p.reason}`);
    if (want.startsWith("refused:") && p.published === false && p.reason === want.slice(8)) pass(`refused ${p.reason}`);
    stop(`expected ${want}, got ${JSON.stringify(p).slice(0, 300)}`);
  }
  if (cmd === "retarget") {
    // a = agentcore/agentcore.json, b = prod | d5. Idempotent.
    const r = retarget(readMaybe(a), b);
    if (!r.ok) stop(r.msg);
    writeFileSync(a, r.text);
    pass(r.msg);
  }
  if (cmd === "readback") {
    const r = readback(a, b ?? "prod");
    if (r.problems.length) stop(r.problems.join("; "));
    pass(r.summary);
  }
  if (cmd === "restored") {
    const r = b ? markRestored(b, a) : restored(a);
    if (r.problems.length) stop(r.problems.join("; "));
    pass(r.summary);
  }
  if (cmd === "begin") {
    const r = beginRun(a, b);
    if (r.problems.length) stop(r.problems.join("; "));
    pass(r.summary);
  }
  if (cmd === "finish") {
    const r = finishRun(a, b);
    if (r.problems.length) stop(r.problems.join("; "));
    pass(r.summary);
  }
  if (cmd === "gate0") {
    const r = gate0Clear(a, b);
    if (r.problems.length) stop(r.problems.join("; "));
    pass(r.summary);
  }
  if (cmd === "awsconfig") {
    const r = writeD5Config(a, b);
    if (r.problems.length) stop(r.problems.join("; "));
    pass(r.summary);
  }
  if (cmd === "checkconfig") {
    const p = checkD5ConfigFile(a);
    if (p.length) stop(p.join("; "));
    pass(`${a} is the generated D5 config (two role profiles, mode 0600)`);
  }
  if (cmd === "cleanup") {
    const p = cleanupCheck(a, b);
    if (p.length) stop(p.join("; "));
    pass(`D5 config ${a} is gone and no evidence file holds an AWS config`);
  }
  stop(`usage: d5.mjs mint|nomint|body|expect|count|lambda|retarget|readback|restored|begin|finish|gate0|awsconfig|checkconfig|cleanup ...`);
}

// ---------------------------------------------------------------------------
// R4-B1 / R4-M1: the gateway's two targets point at the production tool
// Lambdas, except during D5, when `retarget d5` points them at the disposable
// D5 copies (which read only cts-receipts-d5 and accept only issuer "d5"). The
// production tool Lambdas' own configuration never changes in D5.

const ACCOUNT = "633898796092";
const REGION = "ap-southeast-2";
const fnArn = (name) => `arn:aws:lambda:${REGION}:${ACCOUNT}:function:${name}`;
export const TARGET_FUNCTIONS = {
  prod: { ctsVerify: "cts-verify", ctsPublish: "cts-publish" },
  d5: { ctsVerify: "cts-verify-d5", ctsPublish: "cts-publish-d5" },
};

// Set the lambdaArn of the cts-gateway's ctsVerify and ctsPublish targets in
// an agentcore.json text. Refuses unless exactly one cts-gateway exists with
// exactly those two Lambda targets.
export function retarget(text, mode) {
  const want = TARGET_FUNCTIONS[mode];
  if (!want) return { ok: false, msg: `mode must be prod or d5, got [${mode}]` };
  const j = parseJson(text);
  const gws = j && Array.isArray(j.agentCoreGateways) ? j.agentCoreGateways.filter((g) => g && g.name === "cts-gateway") : [];
  if (gws.length !== 1) return { ok: false, msg: "expected exactly one cts-gateway in agentcore.json" };
  const targets = Array.isArray(gws[0].targets) ? gws[0].targets : [];
  const names = targets.map((t) => t && t.name).sort();
  if (names.join(",") !== "ctsPublish,ctsVerify") return { ok: false, msg: `expected targets ctsPublish,ctsVerify, found [${names.join(",")}]` };
  for (const t of targets) {
    if (t.targetType !== "lambdaFunctionArn" || !t.lambdaFunctionArn) return { ok: false, msg: `target ${t.name} is not a Lambda target` };
    t.lambdaFunctionArn.lambdaArn = fnArn(want[t.name]);
  }
  return { ok: true, text: JSON.stringify(j, null, 2) + "\n", msg: `targets -> ${want.ctsVerify}, ${want.ctsPublish} (${mode})` };
}

function exactEnv(label, got, want, problems) {
  if (!got || typeof got !== "object") {
    problems.push(`${label} environment not readable`);
    return;
  }
  const g = JSON.stringify(Object.keys(got).sort().map((k) => [k, got[k]]));
  const w = JSON.stringify(Object.keys(want).sort().map((k) => [k, want[k]]));
  if (g !== w) problems.push(`${label} environment is ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
}

// Read-back of the production tool path, from files the runbook's aws commands
// wrote into dir:
//   verify-env.json, publish-env.json  `get-function-configuration --query Environment.Variables`
//   receiver-url.txt                   the receiver function URL
//   target-<id>.json                   `get-gateway-target --query {name,status,lambdaArn}`
// Production cts-verify and cts-publish must carry exactly the production
// settings (table cts-receipts, Sydney, CTS_TEAM=team-a; publish also the
// receiver host allow-list), and the gateway's two targets must be READY and
// point at the functions for `mode` (prod by default).
export function readback(dir, mode = "prod") {
  const problems = [];
  const base = { CTS_RECEIPTS_TABLE: "cts-receipts", CTS_REGION: REGION, CTS_TEAM: "team-a" };
  const url = readMaybe(`${dir}/receiver-url.txt`).trim();
  const host = /^https:\/\/([a-z0-9]+\.lambda-url\.ap-southeast-2\.on\.aws)\/$/.exec(url);
  if (!host) problems.push(`receiver URL not found [${url.slice(0, 120)}]`);
  exactEnv("cts-verify", parseJson(readMaybe(`${dir}/verify-env.json`)), base, problems);
  exactEnv("cts-publish", parseJson(readMaybe(`${dir}/publish-env.json`)), { ...base, CTS_WEBHOOK_ALLOWLIST: host ? host[1] : "?" }, problems);
  const want = TARGET_FUNCTIONS[mode];
  if (!want) problems.push(`mode must be prod or d5, got [${mode}]`);
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^target-.+\.json$/.test(f)) : [];
  const seen = {};
  for (const f of files) {
    const t = parseJson(readMaybe(`${dir}/${f}`));
    if (!t || typeof t.name !== "string") {
      problems.push(`${f} is not a gateway target read-back`);
      continue;
    }
    seen[t.name] = (seen[t.name] ?? 0) + 1;
    if (want && want[t.name] && t.lambdaArn !== fnArn(want[t.name])) problems.push(`target ${t.name} points at ${t.lambdaArn}, expected ${fnArn(want[t.name])}`);
    if (t.status !== "READY") problems.push(`target ${t.name} status ${t.status}`);
  }
  const names = Object.keys(seen).sort().join(",");
  if (names !== "ctsPublish,ctsVerify" || files.length !== 2) problems.push(`expected exactly targets ctsPublish,ctsVerify, found [${names}] in ${files.length} file(s)`);
  // R5-m1: when the targets are the D5 copies, the copies' own environments are
  // what serves traffic, so they must be exact too before D5.0 can PASS.
  if (mode === "d5") d5CopyEnvs(dir, host ? host[1] : "?", problems);
  const copies = mode === "d5" ? "; D5 copies on cts-receipts-d5/team-a with the allow-list" : "";
  return { problems, summary: `production tools on cts-receipts/team-a with allow-list ${host ? host[1] : "?"}; gateway targets -> ${want ? `${want.ctsVerify}, ${want.ctsPublish}` : "?"}${copies}` };
}

// R5-m1: the D5 tool copies' environments, read into verify-d5-env.json and
// publish-d5-env.json: exactly the D5 table, Sydney, team-a, and on publish the
// receiver host allow-list. A copy left on team-b (case 10 STOP) is a STOP.
const D5_ENV = { CTS_RECEIPTS_TABLE: "cts-receipts-d5", CTS_REGION: REGION, CTS_TEAM: "team-a" };
function d5CopyEnvs(dir, host, problems) {
  exactEnv("cts-verify-d5", parseJson(readMaybe(`${dir}/verify-d5-env.json`)), D5_ENV, problems);
  exactEnv("cts-publish-d5", parseJson(readMaybe(`${dir}/publish-d5-env.json`)), { ...D5_ENV, CTS_WEBHOOK_ALLOWLIST: host }, problems);
}

// D5.14: production path restored (targets on production, production envs
// exact) AND both D5 copies back on team-a with the allow-list, so a later
// D5.0 starts from a known state.
export function restored(dir) {
  const rb = readback(dir, "prod");
  const problems = [...rb.problems];
  const url = readMaybe(`${dir}/receiver-url.txt`).trim();
  const host = /^https:\/\/([a-z0-9]+\.lambda-url\.ap-southeast-2\.on\.aws)\/$/.exec(url);
  d5CopyEnvs(dir, host ? host[1] : "?", problems);
  return { problems, summary: `${rb.summary}; D5 copies back on cts-receipts-d5/team-a with the allow-list` };
}

// ---------------------------------------------------------------------------
// R6-M1: the durable D5 run-state marker. D5.0 writes `active` BEFORE it
// changes any gateway target; D5.14 turns it into `restored` only after
// `restored(dir)` passes; D5.15 deletes the generated config and the marker
// only from `restored` (an `active` marker is a STOP and nothing is deleted);
// D5.0 refuses to start while any marker or a generated config exists. D6a's
// Gate 0 PASS is the other way out: it removes the marker (D5 is torn down).
// With no marker no D5 run is in progress (never started, or D6a passed), so
// D5.15 may delete a leftover config.

export const RUN_STATES = ["active", "restored"];

export function readRunState(marker) {
  if (!existsSync(marker)) return null;
  return readFileSync(marker, "utf8").trim();
}

function writeRunState(marker, state, flag) {
  mkdirSync(dirname(marker), { recursive: true, mode: 0o700 });
  chmodSync(dirname(marker), 0o700);
  writeFileSync(marker, state + "\n", { mode: 0o600, flag });
  chmodSync(marker, 0o600);
}

// D5.0: refuse while any marker or config exists, else write `active`.
export function beginRun(marker, cfg) {
  if (!marker || !cfg) return { problems: ["usage: begin <marker> <cfg>"] };
  const s = readRunState(marker);
  if (s !== null) return { problems: [`D5 run marker ${marker} exists (state ${s || "empty"}); run D5.14 until PASS and then D5.15, or D6a`] };
  if (existsSync(cfg)) return { problems: [`the D5 config ${cfg} from an earlier run still exists; run D5.15 (or D6a, then D5.15)`] };
  writeRunState(marker, "active", "wx");
  return { problems: [], summary: `D5 run marker ${marker} = active` };
}

// D5.14: the restore read-back must pass; then an active marker becomes restored.
export function markRestored(marker, dir) {
  const r = restored(dir);
  if (r.problems.length) return { problems: r.problems };
  const s = readRunState(marker);
  if (s === null) return { problems: [], summary: `${r.summary}; no D5 run marker (no run in progress)` };
  if (!RUN_STATES.includes(s)) return { problems: [`D5 run marker ${marker} holds [${s.slice(0, 40)}], not active or restored`] };
  writeRunState(marker, "restored", "w");
  return { problems: [], summary: `${r.summary}; D5 run marker = restored` };
}

// D5.15: delete the config and the marker only from `restored` (or no marker).
export function finishRun(marker, cfg) {
  if (!marker || !cfg) return { problems: ["usage: finish <marker> <cfg>"] };
  const s = readRunState(marker);
  if (s !== null && s !== "restored") return { problems: [`D5 run marker is [${s.slice(0, 40)}], not restored: D5.14 has not passed for this run; nothing deleted`] };
  rmSync(cfg, { force: true });
  if (s !== null) rmSync(marker, { force: true });
  return { problems: [], summary: s === null ? `no D5 run marker; D5 config ${cfg} removed if present` : `D5 run marker was restored; D5 config and marker removed` };
}

// D6a / Amplify Gate 0: a Gate 0 PASS removes the marker whatever its state.
export function gate0Clear(dir, marker) {
  const g = gate0(dir);
  if (g.problems.length || !marker) return g;
  const had = readRunState(marker);
  rmSync(marker, { force: true });
  return { problems: [], summary: `${g.summary}${had === null ? "" : `; D5 run marker (${had}) removed`}` };
}

// ---------------------------------------------------------------------------
// R5-M1: the D5 role-chaining CLI config is GENERATED, never copied from the
// owner's ~/.aws/config. It holds only the two D5 role profiles; the chain's
// source is the name `default`, whose credentials the CLI reads from the
// owner's shared credentials file (~/.aws/credentials, unchanged). It lives in
// a mode-0600 file outside the evidence folder and D5.15 deletes it.

export const D5_PROFILES = [
  { name: "cts-d5-tester", roleArn: `arn:aws:iam::${ACCOUNT}:role/cts-d5-tester`, source: "default" },
  { name: "cts-agent-invoker", roleArn: `arn:aws:iam::${ACCOUNT}:role/cts-agent-invoker`, source: "cts-d5-tester" },
];

export function d5ConfigText() {
  return D5_PROFILES.map((p) => `[profile ${p.name}]\nrole_arn = ${p.roleArn}\nsource_profile = ${p.source}\nregion = ${REGION}\n`).join("\n");
}

const FORBIDDEN_KEY = /^(aws_access_key_id|aws_secret_access_key|aws_session_token|credential_process|credential_source|web_identity_token_file|sso_[a-z_]*|endpoint_url|services|ca_bundle|mfa_serial)$/;

// Whitelist parse: only the two D5 sections, each with exactly role_arn,
// source_profile and region at their generated values. Anything else (a
// credential key, credential_process, an sso-session/services/default or any
// other section, an endpoint) is named in the problem list.
export function validateD5Config(text) {
  const problems = [];
  const want = new Map(D5_PROFILES.map((p) => [p.name, { role_arn: p.roleArn, source_profile: p.source, region: REGION }]));
  const seen = new Map();
  let section = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const s = /^\[([^\]]+)\]$/.exec(line);
    if (s) {
      const m = /^profile (cts-d5-tester|cts-agent-invoker)$/.exec(s[1].trim());
      if (!m) problems.push(`forbidden section [${s[1]}]`);
      else if (seen.has(m[1])) problems.push(`duplicate section [${s[1]}]`);
      section = m ? m[1] : "?";
      if (m) seen.set(m[1], {});
      continue;
    }
    const kv = /^([A-Za-z0-9_.-]+)\s*=\s*(.*)$/.exec(line);
    if (!kv) {
      problems.push(`unparsable line [${line.slice(0, 40)}]`);
      continue;
    }
    const key = kv[1].toLowerCase();
    if (FORBIDDEN_KEY.test(key)) problems.push(`forbidden key ${key}`);
    else if (section === null || section === "?") problems.push(`key ${key} outside a D5 profile`);
    else {
      const w = want.get(section);
      if (!(key in w)) problems.push(`unexpected key ${key} in ${section}`);
      else if (kv[2].trim() !== w[key]) problems.push(`${section} ${key} is [${kv[2].trim().slice(0, 80)}], expected ${w[key]}`);
      else if (key in seen.get(section)) problems.push(`duplicate key ${key} in ${section}`);
      else seen.get(section)[key] = true;
    }
  }
  for (const [name, keys] of want) {
    const got = seen.get(name);
    if (!got) problems.push(`profile ${name} missing`);
    else for (const k of Object.keys(keys)) if (!got[k]) problems.push(`profile ${name} has no ${k}`);
  }
  return problems;
}

function inside(child, parent) {
  const c = resolve(child);
  const p = resolve(parent);
  return c === p || c.startsWith(p + sep);
}

export function checkD5ConfigFile(cfg) {
  if (!existsSync(cfg)) return [`${cfg} does not exist`];
  const problems = validateD5Config(readFileSync(cfg, "utf8"));
  const mode = statSync(cfg).mode & 0o777;
  if (mode !== 0o600) problems.push(`${cfg} mode is ${mode.toString(8)}, expected 600`);
  return problems;
}

export function writeD5Config(cfg, evidenceDir) {
  if (!cfg || !evidenceDir) return { problems: ["usage: awsconfig <cfg> <evidenceDir>"] };
  if (inside(cfg, evidenceDir)) return { problems: [`${cfg} is inside the evidence folder ${evidenceDir}`] };
  if (!existsSync(evidenceDir)) return { problems: [`evidence folder ${evidenceDir} does not exist (run D5.1)`] };
  if (existsSync(cfg)) return { problems: [`${cfg} exists from an earlier run; run D5.15 first`] };
  mkdirSync(dirname(cfg), { recursive: true, mode: 0o700 });
  chmodSync(dirname(cfg), 0o700);
  writeFileSync(cfg, d5ConfigText(), { mode: 0o600, flag: "wx" });
  chmodSync(cfg, 0o600);
  const problems = checkD5ConfigFile(cfg);
  if (problems.length) return { problems };
  writeFileSync(join(evidenceDir, "d5-profiles.txt"), D5_PROFILES.map((p) => `${p.name} ${p.roleArn}`).join("\n") + "\n");
  return { problems, summary: `generated ${cfg} (mode 0600, profiles ${D5_PROFILES.map((p) => p.name).join(", ")}); evidence keeps only d5-profiles.txt` };
}

// Any evidence file that is an AWS config or carries config/credential syntax.
const CONFIG_MARKERS = /^\s*\[(?:default|profile [^\]]+|sso-session [^\]]+|services [^\]]+)\]\s*$|^\s*(?:aws_access_key_id|aws_secret_access_key|aws_session_token|credential_process|sso_start_url|sso_session|source_profile)\s*=/m;
export function evidenceConfigLeaks(evidenceDir) {
  const leaks = [];
  if (!existsSync(evidenceDir)) return leaks;
  for (const rel of readdirSync(evidenceDir, { recursive: true })) {
    const f = join(evidenceDir, String(rel));
    if (!statSync(f).isFile()) continue;
    if (/^(aws-config|config|credentials)$/.test(basename(f)) || CONFIG_MARKERS.test(readFileSync(f, "utf8"))) leaks.push(String(rel));
  }
  return leaks;
}

export function cleanupCheck(cfg, evidenceDir) {
  if (!cfg || !evidenceDir) return ["usage: cleanup <cfg> <evidenceDir>"];
  const problems = [];
  if (existsSync(cfg)) problems.push(`D5 config ${cfg} still exists`);
  const leaks = evidenceConfigLeaks(evidenceDir);
  if (leaks.length) problems.push(`evidence holds AWS config content: ${leaks.join(",")}`);
  return problems;
}

// Gate 0 (AMPLIFY-WIRING-TODO.md, and the last step of D6a): no D5 receipt is
// reachable. Every D5 artefact must read back as not found (an access error or
// any other output is a STOP, never a pass), production cts-check must carry no
// D5 setting and the production table, and the production tool path must pass
// readback(prod).
export const GONE = [
  ["gone-fn-cts-check-d5.out", "ResourceNotFoundException"],
  ["gone-fn-cts-verify-d5.out", "ResourceNotFoundException"],
  ["gone-fn-cts-publish-d5.out", "ResourceNotFoundException"],
  // R7-m1: a Lambda's CloudWatch log group is not deleted with the function, so
  // D6a deletes the three D5 groups and Gate 0 requires each absent.
  ["gone-loggroup-cts-check-d5.out", "ResourceNotFoundException"],
  ["gone-loggroup-cts-verify-d5.out", "ResourceNotFoundException"],
  ["gone-loggroup-cts-publish-d5.out", "ResourceNotFoundException"],
  ["gone-table-cts-receipts-d5.out", "ResourceNotFoundException"],
  ["gone-role-cts-check-d5-role.out", "NoSuchEntity"],
  // R7-m2: the shared cts-tools-d5-role was split into a read-only verify role
  // and a read/mark publish role; both must be gone.
  ["gone-role-cts-verify-d5-role.out", "NoSuchEntity"],
  ["gone-role-cts-publish-d5-role.out", "NoSuchEntity"],
  ["gone-role-cts-d5-tester.out", "NoSuchEntity"],
  ["gone-policy-cts-gateway-d5-invoke.out", "NoSuchEntity"],
];
export function gate0(dir) {
  const problems = [];
  for (const [f, marker] of GONE) {
    const t = readMaybe(`${dir}/${f}`);
    if (!t.includes(marker)) problems.push(`${f.replace(/^gone-|\.out$/g, "")} still exists or was not readable [${t.trim().slice(0, 80)}]`);
  }
  const check = parseJson(readMaybe(`${dir}/check-env.json`));
  if (!check || typeof check !== "object") problems.push("production cts-check environment not readable");
  else {
    if (check.CTS_TEAM !== "team-a") problems.push(`production cts-check CTS_TEAM is ${check.CTS_TEAM}`);
    if (check.CTS_RECEIPTS_TABLE !== "cts-receipts") problems.push(`production cts-check table is ${check.CTS_RECEIPTS_TABLE}`);
    const bad = Object.keys(check).filter((k) => k === "CTS_SOURCE_MODE" || k.startsWith("CTS_D5_"));
    if (bad.length) problems.push(`production cts-check has D5 setting(s) ${bad.join(",")}`);
  }
  const rb = readback(dir, "prod");
  problems.push(...rb.problems);
  return { problems, summary: `no D5 receipt is reachable: D5 table, D5 functions, their log groups, D5 roles and the gateway D5 invoke policy are gone; ${rb.summary}` };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
