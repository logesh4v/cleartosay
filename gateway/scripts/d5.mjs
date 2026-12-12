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
//                                      production tool env + gateway target read-back (R4-M1).
//   node d5.mjs gate0 <dir>            no D5 receipt reachable: D5 artefacts gone + readback prod.
//
// The draft is NEVER changed for correlation: correlation is the receipt id
// cts-check-d5 returned plus the Lambda request id from its log tail.

import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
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
  if (cmd === "gate0") {
    const r = gate0(a);
    if (r.problems.length) stop(r.problems.join("; "));
    pass(r.summary);
  }
  stop(`usage: d5.mjs mint|nomint|body|expect|count|lambda|retarget|readback|gate0 ...`);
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
  return { problems, summary: `production tools on cts-receipts/team-a with allow-list ${host ? host[1] : "?"}; gateway targets -> ${want ? `${want.ctsVerify}, ${want.ctsPublish}` : "?"}` };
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
  ["gone-table-cts-receipts-d5.out", "ResourceNotFoundException"],
  ["gone-role-cts-check-d5-role.out", "NoSuchEntity"],
  ["gone-role-cts-tools-d5-role.out", "NoSuchEntity"],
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
  return { problems, summary: `no D5 receipt is reachable: D5 table, D5 functions, D5 roles and the gateway D5 invoke policy are gone; ${rb.summary}` };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
