const pw = process.env.PLAYWRIGHT || "playwright";
const { chromium } = await import(pw + "/index.mjs").catch(() => import(pw));
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1672, height: 941 }, deviceScaleFactor: 1 });
await p.goto("file://" + new URL("./cover.html", import.meta.url).pathname);
await p.waitForTimeout(300);
await p.screenshot({ path: new URL("../cover.png", import.meta.url).pathname });
await b.close();
