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
//
// The draft is NEVER changed for correlation: correlation is the receipt id
// cts-check-d5 returned plus the Lambda request id from its log tail.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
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
  stop(`usage: d5.mjs mint|nomint|body|expect|count ...`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
