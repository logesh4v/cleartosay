// Renders the compositor frame by frame with headless Chromium and writes
// JPEG frames to <work>/frames/. Several browsers render disjoint ranges.
//
//   node render.mjs [work dir] [--workers 4] [--at 12.5,40,77]   (--at: preview stills only)
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { fork } from "node:child_process";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT ?? `${process.env.HOME}/.nvm/versions/node/v22.23.2/lib/node_modules/@playwright/cli/node_modules/playwright`);

const HERE = new URL(".", import.meta.url).pathname;
const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const WORK = args[0] && !args[0].startsWith("--") ? args[0] : `${HERE}work`;
const tl = JSON.parse(readFileSync(`${WORK}/timeline.json`, "utf8"));
const N = Math.ceil(tl.total * tl.fps);

async function renderRange(from, to, outDir, times) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => console.error("pageerror", e.message));
  await page.goto(`file://${HERE}compose/compose.html`);
  await page.evaluate((t) => window.setup(t), tl);
  const list = times ?? Array.from({ length: to - from }, (_, k) => (from + k) / tl.fps);
  for (let k = 0; k < list.length; k++) {
    const t = list[k];
    await page.evaluate(async (tt) => { window.renderAt(tt); await window.settle(); }, t);
    const name = times ? `still-${t.toFixed(2)}.jpg` : `${String(from + k).padStart(6, "0")}.jpg`;
    await page.screenshot({ path: `${outDir}/${name}`, type: "jpeg", quality: 95 });
    if (!times && k % 600 === 0) process.send?.({ done: k, from });
  }
  await browser.close();
}

if (process.env.CTS_WORKER) {
  const [from, to] = process.env.CTS_WORKER.split(":").map(Number);
  await renderRange(from, to, `${WORK}/frames`);
  process.send?.({ finished: true, from, to });
  process.exit(0);
}

const at = flag("--at");
if (at) {
  mkdirSync(`${WORK}/stills`, { recursive: true });
  await renderRange(0, 0, `${WORK}/stills`, at.split(",").map(Number));
  console.log("stills in", `${WORK}/stills`);
} else {
  const W = Number(flag("--workers", 4));
  mkdirSync(`${WORK}/frames`, { recursive: true });
  const t0 = Date.now();
  const size = Math.ceil(N / W);
  await Promise.all(Array.from({ length: W }, (_, w) => new Promise((res, rej) => {
    const from = w * size, to = Math.min(N, from + size);
    const ch = fork(new URL(import.meta.url).pathname, [WORK], { env: { ...process.env, CTS_WORKER: `${from}:${to}` } });
    ch.on("message", (m) => { if (m.done !== undefined) console.log(`worker ${w}: ${m.done}/${to - from}`); });
    ch.on("exit", (c) => (c === 0 ? res() : rej(new Error(`worker ${w} exited ${c}`))));
  })));
  const missing = Array.from({ length: N }, (_, i) => i).filter((i) => !existsSync(`${WORK}/frames/${String(i).padStart(6, "0")}.jpg`));
  writeFileSync(`${WORK}/frames/RENDERED.json`, JSON.stringify({ frames: N, fps: tl.fps, total: tl.total, seconds: (Date.now() - t0) / 1000, missing: missing.length }));
  console.log(`rendered ${N} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s, missing ${missing.length}`);
  if (missing.length) process.exit(1);
}
