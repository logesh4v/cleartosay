// Records the live ClearToSay app for the demo video: one real end-to-end run
// (paste a post, HOLD, fix, CLEAR, Publish once, both "try to break it"
// refusals) on https://preview-h2hs--cleartosay.amplify.app.
//
//   CTS_ACCESS_FILE=<owner's judge-access note> node record.mjs [work dir]
//
// Capture: Chrome DevTools screencast of a 1440x1800 window at a forced device
// scale of 2 (2880x3600 JPEG frames with their timestamps; an emulated scale
// would give 1440x1600 frames), so the compositor can frame
// and zoom the real pixels without re-rendering anything. The waits between
// actions come from the narration lengths in <work>/tts/tts.json, so each
// action happens after the line that describes it. Sign-in happens in a
// separate context that is not recorded; the account email is blurred in the
// recorded page. Makes one real delivery to the shared test receiver.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync, existsSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT ?? `${process.env.HOME}/.nvm/versions/node/v22.23.2/lib/node_modules/@playwright/cli/node_modules/playwright`);

const HERE = new URL(".", import.meta.url).pathname;
const WORK = process.argv[2] ?? `${HERE}work`;
const FINAL = `${WORK}/rec`;
const OUT = `${WORK}/rec.new`; // swapped in for rec/ only when the take completes
const SITE = process.env.SITE ?? "https://preview-h2hs--cleartosay.amplify.app";
const access = readFileSync(process.env.CTS_ACCESS_FILE ?? "", "utf8");
const email = access.match(/Email:\s*(\S+)/)[1];
const password = access.match(/Password:\s*(\S+)/)[1];
const tts = Object.fromEntries(JSON.parse(readFileSync(`${WORK}/tts/tts.json`, "utf8")).map((r) => [r.id, r.dur]));
const GAP = 0.45; // seconds between narration lines
const say = (...ids) => ids.reduce((s, id) => s + tts[id] + GAP, 0) * 1000;

const DRAFT = "The meetup is on 23 January 2027. Hall B has 120 seats.";
const VIEW = { width: 1440, height: 1800 };

rmSync(OUT, { recursive: true, force: true });
mkdirSync(`${OUT}/frames`, { recursive: true });

// Warm every server path right before recording, without a delivery: one check,
// one receipt (unused; it expires) and one publish with a made-up receipt, which
// the gateway refuses (no_receipt). Cold functions otherwise add seconds.
async function warmUp() {
  const { createClient } = require(`${HERE}../../../app-gen3/node_modules/@aws-amplifygen3/backend-client-js`);
  const cfg = await (await fetch(`${SITE}/api/config`, { signal: AbortSignal.timeout(30000) })).json();
  const backend = createClient(cfg.backendUrl, cfg.publishableKey);
  const si = await backend.auth.signIn.email({ email, password });
  if (si.error) throw new Error(`warm-up sign-in: ${si.error.code}`);
  const jwt = (await backend.auth.getSession()).data.session.access_token;
  const teamId = (await backend.from("teams").select("id").eq("name", "Cloud Club - Build Day 2027")).data[0].id;
  const post = async (path, body) => {
    const s = Date.now();
    const r = await fetch(`${SITE}${path}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${jwt}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
    const j = await r.json().catch(() => ({}));
    return `${path} ${r.status} ${Date.now() - s} ms ${j.screen?.verdict ?? j.verdict ?? j.reason ?? ""}`;
  };
  const ok = "The meetup is on 23 January 2027. Hall B has 80 seats.";
  console.log("warm-up:", await post("/api/check", { teamId, draft: ok }), "|", await post("/api/receipt", { teamId, draft: ok }), "|", await post("/api/publish", { receiptId: "0".repeat(64), draft: ok }));
  console.log("warm-up:", await post("/api/check", { teamId, draft: DRAFT }));
}
await Promise.race([warmUp(), new Promise((_, rej) => setTimeout(() => rej(new Error("warm-up took over 3 minutes")), 180000))]);

const browser = await chromium.launch({ args: ["--force-device-scale-factor=2", `--window-size=${VIEW.width},${VIEW.height}`] });
// 1) sign in, not recorded
const c1 = await browser.newContext();
const p1 = await c1.newPage();
await p1.goto(SITE);
await p1.click("header [data-signin]");
await p1.fill("#email", email);
await p1.fill("#password", password);
await p1.click("#signIn");
await p1.waitForSelector("#signOut", { timeout: 30000 });
const state = await c1.storageState();
await c1.close();

// 2) the recorded context
// The landing page, signed out, as one sharp full-page image for the compositor.
const c0 = await browser.newContext({ viewport: null });
const p0 = await c0.newPage();
await p0.goto(SITE);
await p0.waitForSelector("#demo .tab");
await p0.waitForTimeout(800);
await p0.screenshot({ path: `${OUT}/landing-full.png`, fullPage: true });
const landingBoxes = {};
for (const s of [".hero h1", ".hero .lead", ".hero-card", ".hero .cta", "#results", "#demo", "#gate", "#tested", "#how"]) landingBoxes[s] = await p0.locator(s).first().boundingBox();
await c0.close();

const ctx = await browser.newContext({ storageState: state, viewport: null });
await ctx.addInitScript(() => {
  const css = `
    .who { filter: blur(7px); }
    html { scrollbar-width: none; } ::-webkit-scrollbar { display: none; }
    #fx-cursor { position: fixed; left: 0; top: 0; width: 26px; height: 38px; z-index: 2147483647; pointer-events: none; transform: translate(-100px, -100px); }
    .fx-ripple { position: fixed; z-index: 2147483646; pointer-events: none; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%;
      border: 3px solid rgba(30, 158, 108, .85); background: rgba(30, 158, 108, .16); animation: fxr .5s ease-out forwards; }
    @keyframes fxr { from { transform: scale(.3); opacity: 1; } to { transform: scale(1.35); opacity: 0; } }`;
  const add = () => {
    if (document.getElementById("fx-cursor")) return;
    const st = document.createElement("style");
    st.textContent = css;
    document.head.appendChild(st);
    const c = document.createElement("div");
    c.id = "fx-cursor";
    c.innerHTML = `<svg viewBox="0 0 26 38" width="26" height="38"><path d="M2 2 L2 30 L9 23.5 L13.6 34.5 L18.4 32.4 L13.9 21.6 L23.2 21.6 Z" fill="#111" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
    document.body.appendChild(c);
    document.addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX - 2}px, ${e.clientY - 2}px)`; }, true);
    document.addEventListener("mousedown", (e) => {
      const r = document.createElement("div");
      r.className = "fx-ripple";
      r.style.left = `${e.clientX}px`;
      r.style.top = `${e.clientY}px`;
      document.body.appendChild(r);
      setTimeout(() => r.remove(), 600);
    }, true);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", add); else add();
});
const page = await ctx.newPage();
const dpr = await page.evaluate(() => [devicePixelRatio, innerWidth, innerHeight]);
if (dpr[0] !== 2 || dpr[1] !== VIEW.width || dpr[2] !== VIEW.height) throw new Error(`unexpected window ${JSON.stringify(dpr)}`);
const cdp = await ctx.newCDPSession(page);
const frames = [];
let frameNo = 0;
cdp.on("Page.screencastFrame", async (f) => {
  const name = `${String(frameNo++).padStart(6, "0")}.jpg`;
  writeFileSync(`${OUT}/frames/${name}`, Buffer.from(f.data, "base64"));
  frames.push({ f: name, t: f.metadata.timestamp });
  try { await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }); } catch { /* stopped */ }
});

const marks = [];
const now = () => Date.now() / 1000;
const box = async (sel) => {
  const all = await page.$$(sel);
  const out = [];
  for (const el of all) { const b = await el.boundingBox(); if (b) out.push({ x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) }); }
  return out;
};
async function mark(name, sels = []) {
  const m = { name, t: now(), boxes: {} };
  for (const s of sels) m.boxes[s] = await box(s);
  marks.push(m);
  console.log(`${(m.t - marks[0]?.t || 0).toFixed(2).padStart(6)} ${name}`);
}
const wait = (ms) => page.waitForTimeout(Math.max(0, ms));

// Cursor movement with ease-in-out, about 60 moves a second.
let cur = { x: 1160, y: 1180 };
async function glide(x, y, ms = 700) {
  const n = Math.max(2, Math.round(ms / 16));
  const from = { ...cur };
  for (let i = 1; i <= n; i++) {
    const u = i / n, e = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
    await page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e);
    await wait(ms / n);
  }
  cur = { x, y };
}
async function center(sel) {
  const b = await page.locator(sel).first().boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function clickAt(sel, ms = 650) {
  const c = await center(sel);
  await glide(c.x, c.y, ms);
  await wait(120);
  await page.mouse.down();
  await wait(90);
  await page.mouse.up();
}

await page.goto(SITE);
await page.waitForSelector("#sources li .t", { timeout: 30000 });
await page.mouse.move(cur.x, cur.y);
await page.evaluate(() => { const d = document.getElementById("draft"); d.value = ""; d.dispatchEvent(new Event("input")); });
await wait(600);
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: VIEW.width * 2, maxHeight: VIEW.height * 2, everyNthFrame: 1 });
await wait(400);

// ---- sources (L07, L08) ------------------------------------------------------
await mark("start", ["#sourcesPanel", "#sources li", "#draft", "#check", ".app-head", "#checkh"]);
await wait(600);
await mark("L07");
await wait(say("L07") - 200);
const src80 = page.locator("#sources li", { hasText: "Hall B has 80 seats." });
const sb = await src80.boundingBox();
await mark("L08", ["#sources li"]);
await glide(sb.x + sb.width * 0.55, sb.y + sb.height * 0.6, 900);
await wait(say("L08") - 900);

// ---- paste the post and check (L09) --------------------------------------------
await mark("L09");
await clickAt("#draft", 700);
await wait(150);
await page.keyboard.insertText(DRAFT);
await mark("pasted", ["#draft"]);
await wait(Math.max(500, say("L09") - 1900));
await clickAt("#check", 600);
await mark("check1");
await page.waitForSelector("#result .result", { timeout: 60000 });
await wait(80);
// ---- HOLD (L10, L11) ---------------------------------------------------------
await mark("verdict1", ["#result .result", "#result mark", "#result .fact.held", "#result .sub", "#result .fact.ok", "#result .verdict-row"]);
await glide(1000, 1250, 900);
await wait(say("L10", "L11") - 900);

// ---- fix the number (L12) ------------------------------------------------------
await mark("L12");
await clickAt("#draft", 650);
await page.evaluate(() => {
  const d = document.getElementById("draft");
  const i = d.value.indexOf("120");
  d.focus();
  d.setSelectionRange(i, i + 3);
});
await wait(450);
await page.keyboard.type("80", { delay: 140 });
await mark("fixed", ["#draft", "#staleNote"]);
await wait(Math.max(300, say("L12") - 2000));
await clickAt("#check", 550);
await mark("check2");
await page.waitForSelector("#result .result.is-clear", { timeout: 60000 });
await wait(80);
// ---- CLEAR (L13) -----------------------------------------------------------------
await mark("verdict2", ["#result .result", "#result .fact.ok", "#publishBox .publish", "#publish"]);
await wait(say("L13"));

// ---- publish (L14, L15, L16) -------------------------------------------------
await mark("L14", ["#publishBox .publish", "#publish", ".steps li"]);
await wait(Math.max(0, say("L14") - 1100));
await clickAt("#publish", 800);
await mark("publishClick");
await page.waitForFunction(() => /Published once|Not published/.test(document.getElementById("pubnote")?.textContent ?? ""), null, { timeout: 90000 });
await wait(60);
await mark("published", [".steps li", "#tamper", "#t-reuse", "#t-edit", "#pubnote"]);
const pubAt = marks[marks.length - 1].t;
const clickAtT = marks.find((m) => m.name === "publishClick").t;
// The narration for L15 and L16 starts at the click; wait until it ends.
await wait((clickAtT + say("L15", "L16") / 1000 - pubAt) * 1000);

// ---- reuse (L17) -----------------------------------------------------------------
await mark("L17");
await clickAt("#t-reuse", 800);
await mark("reuseClick");
await page.waitForFunction(() => /Refused|Delivered|Could not/.test(document.querySelector("#t-log li")?.textContent ?? ""), null, { timeout: 60000 });
await wait(60);
await mark("reused", ["#t-log li", "#tamper"]);
await wait(Math.max(600, say("L17") - 700));

// ---- edit after the check (L18) -----------------------------------------------
await mark("L18");
await clickAt("#t-edit", 700);
await mark("editClick");
await page.waitForFunction(() => /Edited text|Could not|did not mint/.test(document.querySelector("#t-log li")?.textContent ?? ""), null, { timeout: 90000 });
await wait(60);
await mark("edited", ["#t-log li", "#tamper"]);
const editAt = marks[marks.length - 1].t;
const editClickT = marks.find((m) => m.name === "editClick").t;
await wait(Math.max(1200, (editClickT + say("L18") / 1000 + 0.8 - editAt) * 1000));
await mark("end", [".publish", "#tamper", "#result .result"]);

await cdp.send("Page.stopScreencast");
await wait(300);
const texts = {
  result: (await page.textContent("#result"))?.replace(/\s+/g, " ").trim(),
  steps: (await page.textContent(".steps"))?.replace(/\s+/g, " ").trim(),
  log: (await page.textContent("#t-log"))?.replace(/\s+/g, " ").trim(),
};
await page.screenshot({ path: `${OUT}/final-full.png`, fullPage: true });
await browser.close();
const t0 = marks[0].t;
writeFileSync(`${OUT}/rec.json`, JSON.stringify({
  site: SITE, recordedAt: new Date(t0 * 1000).toISOString(), view: VIEW, scale: 2, draft: DRAFT, landingBoxes,
  frames: frames.map((x) => ({ f: x.f, t: +(x.t - t0).toFixed(4) })),
  marks: marks.map((m) => ({ ...m, t: +(m.t - t0).toFixed(3) })),
  texts,
}, null, 1));
console.log(`frames ${frames.length} over ${(frames[frames.length - 1].t - frames[0].t).toFixed(1)} s`);
const mt = Object.fromEntries(marks.map((m) => [m.name, m.t]));
const waits = { check1: mt.verdict1 - mt.check1, check2: mt.verdict2 - mt.check2, publish: mt.published - mt.publishClick, reuse: mt.reused - mt.reuseClick, edit: mt.edited - mt.editClick };
const slow = waits.check1 > 3.4 || waits.check2 > 3.4 || waits.publish > 8.5 || waits.edit > 6;
console.log(`waits ${Object.entries(waits).map(([k, v]) => `${k} ${v.toFixed(1)} s`).join(", ")} -> ${slow ? "SLOW TAKE" : "good take"}`);
console.log(JSON.stringify(texts, null, 1).slice(0, 1500));
rmSync(`${FINAL}.old`, { recursive: true, force: true });
if (existsSync(FINAL)) renameSync(FINAL, `${FINAL}.old`);
renameSync(OUT, FINAL);
rmSync(`${FINAL}.old`, { recursive: true, force: true });
console.log("take saved to", FINAL);
process.exit(0);
