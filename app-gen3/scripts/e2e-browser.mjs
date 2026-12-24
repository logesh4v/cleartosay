// End-to-end browser test of the DEPLOYED app, as a judge would use it:
// landing page, wrong password, sign-in, every example draft, edit-after-check,
// Publish once, both "try to break it" refusals, sign-out, and a phone layout.
// Prints PASS/FAIL per step and saves a screenshot per step.
//
//   CTS_ACCESS_FILE=<owner's judge-access note> OUT=<dir> node scripts/e2e-browser.mjs
//
// The access note (gitignored submission/JUDGE-ACCESS.md) is read in memory;
// the password is never printed or written. This run spends about 9 checks of
// the account's daily quota and makes ONE delivery to the shared test receiver.

import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT ?? `${process.env.HOME}/.nvm/versions/node/v22.23.2/lib/node_modules/@playwright/cli/node_modules/playwright`);

const SITE = process.env.SITE ?? "https://preview-h2hs--cleartosay.amplify.app";
const OUT = (process.env.OUT ?? "/tmp/cts-e2e").replace(/\/$/, "") + "/";
mkdirSync(OUT, { recursive: true });
const access = readFileSync(process.env.CTS_ACCESS_FILE ?? "", "utf8");
const email = access.match(/Email:\s*(\S+)/)[1];
const password = access.match(/Password:\s*(\S+)/)[1];

let n = 0;
let failed = 0;
const errors = [];
const t0 = Date.now();
function check(name, ok, detail = "") {
  n++;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${String(n).padStart(2, "0")} ${name}${detail ? ` | ${detail}` : ""}`);
}
const shot = (page, name) => page.screenshot({ path: `${OUT}${String(n).padStart(2, "0")}-${name}.png`, fullPage: true });
const text = async (page, sel) => ((await page.textContent(sel)) ?? "").replace(/\s+/g, " ").trim();

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
// The browser also logs every 4xx as a console error; the response handler
// below judges those, so only other console errors count here.
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource: the server responded with a status of 4\d\d/.test(m.text())) errors.push(`console: ${m.text()}`); });
// 4xx answers the test causes on purpose (the wrong-password attempt) or that
// the auth client makes by design (a session lookup while signed out) are
// recorded, not counted as errors. Anything else 4xx or 5xx is an error.
const expected4xx = [];
page.on("response", (r) => {
  const s = r.status();
  if (s >= 500) errors.push(`http ${s} ${r.url()}`);
  else if (s >= 400) {
    const u = new URL(r.url());
    if (/\/auth\/(sign-in\/email|get-session|token)$/.test(u.pathname)) expected4xx.push(`${s} ${u.pathname}`);
    else errors.push(`http ${s} ${r.request().method()} ${u.pathname}`);
  }
});
page.on("dialog", (d) => d.accept());

// 1. Landing, signed out
await page.goto(SITE);
await page.waitForSelector("#demo .tab");
check("landing shows the hero result card and 7 recorded examples", (await page.locator(".hero-card .result").count()) === 1 && (await page.locator("#demo .tab").count()) === 7);
await page.click('#demo .tab[data-ex="4"]');
check("example tab switches the result (unknown word highlights SageMaker)", /SageMaker/.test(await text(page, "#demo-out mark")) && /HOLD/.test(await text(page, "#demo-out .verdict")));
await shot(page, "landing");
// 1b. Try it now, signed out: two live public checks (POST /api/try)
await page.fill("#try-draft", "Hall B has 120 seats.");
await page.click("#try-check");
await page.waitForSelector("#try-out .verdict", { timeout: 30000 });
check("try it now, signed out: a typed wrong number is HOLD with 120 and 80 marked", /HOLD/.test(await text(page, "#try-out .verdict")) && (await page.locator("#try-out mark").count()) >= 2, await text(page, "#try-out .verdict-text"));
await page.click('#try-box [data-try="Hall B has 80 seats."]');
await page.click("#try-check");
await page.waitForFunction(() => /CLEAR/.test(document.querySelector("#try-out .verdict")?.textContent ?? ""), null, { timeout: 30000 }).catch(() => {});
check("try it now, signed out: the Correct fact example is CLEAR with its source line", /CLEAR/.test(await text(page, "#try-out .verdict")) && /Hall B has 80 seats/.test(await text(page, "#try-out .facts")));
await shot(page, "try-it-now");

// 2. Wrong password
await page.click("header [data-signin]");
await page.fill("#email", email);
await page.fill("#password", "not-the-password-123");
await page.click("#signIn");
await page.waitForFunction(() => (document.getElementById("authMsg")?.textContent ?? "").length > 0, null, { timeout: 30000 });
check("wrong password is refused with a plain message", /Wrong email or password/.test(await text(page, "#authMsg")), await text(page, "#authMsg"));
await shot(page, "wrong-password");

// 3. Sign in
await page.fill("#password", password);
await page.click("#signIn");
await page.waitForSelector("#signOut", { timeout: 30000 });
await page.waitForSelector("#sources li .t", { timeout: 30000 });
const team = await page.$eval("#team", (s) => s.options[s.selectedIndex].text);
check("signed in: demo team, owner role, 5 sources, 3 names, example chips", team === "Cloud Club - Build Day 2027" && (await text(page, "#rolePill")) === "owner" && (await page.locator("#sources li .t").count()) === 5 && (await page.locator("#entities .name").count()) === 3 && (await page.isVisible("#exRow")), `${team} / ${await text(page, "#rolePill")}`);
await shot(page, "signed-in");

// 4. Every example draft
async function runExample(label) {
  await page.click(`#exRow .ex:text-is("${label}")`);
  const start = Date.now();
  await page.click("#check");
  await page.waitForSelector("#result .result", { timeout: 60000 });
  return { ms: Date.now() - start, verdict: await text(page, "#result .verdict"), all: await text(page, "#result") };
}
const expect = [
  ["Correct fact", "CLEAR", /Clear to say\. The fact matches/],
  ["Wrong number", "HOLD", /Number differs/],
  ["Wrong date", "HOLD", /Date differs/],
  ["Wrong condition", "HOLD", /Condition differs/],
  ["Unknown word", "HOLD", /Unknown word.*SageMaker/],
  ["Three facts", "CLEAR", /All 3 facts match/],
  ["One wrong of two", "HOLD", /Number differs.*This part matched/],
];
for (const [label, v, re] of expect) {
  const r = await runExample(label);
  check(`example "${label}" -> ${v}`, r.verdict === v && re.test(r.all), `${r.verdict}, ${(r.ms / 1000).toFixed(1)} s`);
  if (label === "Wrong number") check("HOLD marks 120 in the draft and 80 in the source", (await page.locator("#result mark").allTextContents()).join(",") === "120,80");
  if (label === "Correct fact" || label === "Wrong number" || label === "One wrong of two") await shot(page, label.toLowerCase().replace(/\s+/g, "-"));
}

// 5. Edit after a CLEAR check: publish turns off, and back on when reverted
await runExample("Correct fact");
await page.waitForSelector("#publish");
await page.fill("#draft", "Hall B has 81 seats.");
await page.dispatchEvent("#draft", "input");
check("editing after CLEAR disables Publish and marks the result stale", (await page.isDisabled("#publish")) && (await page.isVisible("#staleNote")));
await shot(page, "edited-after-check");
await page.fill("#draft", "Hall B has 80 seats.");
await page.dispatchEvent("#draft", "input");
check("reverting the text enables Publish again", !(await page.isDisabled("#publish")) && !(await page.isVisible("#staleNote")));

// 6. Publish once
await page.click("#publish");
await page.waitForFunction(() => /Published once|Not published/.test(document.getElementById("pubnote")?.textContent ?? ""), null, { timeout: 90000 });
const states = await page.$$eval(".steps li", (ls) => ls.map((l) => l.getAttribute("data-state")));
check("Publish: re-check, receipt, gateway and delivery all OK", states.join(",") === "ok,ok,ok,ok" && /Published once/.test(await text(page, "#pubnote")), `${states.join(",")} | ${await text(page, ".steps")}`);
check("Publish button stays off after the one delivery", await page.isDisabled("#publish"));
await shot(page, "published");

// 7. Try to break it
await page.click("#t-reuse");
await page.waitForFunction(() => /Refused|Delivered|Could not/.test(document.querySelector("#t-log li")?.textContent ?? ""), null, { timeout: 60000 });
const reuse = await text(page, "#t-log li:first-child");
check("same receipt again is refused: already_used by the verify check", /already_used/.test(reuse) && /verify check/.test(reuse), reuse);
await page.click("#t-edit");
await page.waitForFunction(() => /Edited text|Could not|did not mint/.test(document.querySelector("#t-log li")?.textContent ?? ""), null, { timeout: 90000 });
const edit = await text(page, "#t-log li:first-child");
check("edited text with a fresh receipt is refused: sha_mismatch by the publish check", /sha_mismatch/.test(edit) && /publish check/.test(edit), edit);
await shot(page, "try-to-break-it");

// 8. Empty draft and sign out
await page.fill("#draft", "   ");
await page.click("#check");
check("an empty draft gets a plain notice, no call", /Nothing to check/.test(await text(page, "#result")));
await page.click("#signOut");
await page.waitForSelector("#landing:not([hidden])");
check("sign out returns to the landing page", await page.isVisible(".hero"));

// 9. Phone layout, signed in
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p2 = await phone.newPage();
p2.on("pageerror", (e) => errors.push(`phone pageerror: ${e.message}`));
await p2.goto(SITE);
await p2.click("header [data-signin]");
await p2.fill("#email", email);
await p2.fill("#password", password);
await p2.click("#signIn");
await p2.waitForSelector("#sources li .t", { timeout: 30000 });
await p2.click('#exRow .ex:text-is("Wrong date")');
await p2.click("#check");
await p2.waitForSelector("#result .result", { timeout: 60000 });
const overflow = await p2.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
check("phone: check works and nothing overflows sideways", (await text(p2, "#result .verdict")) === "HOLD" && !overflow);
await p2.screenshot({ path: `${OUT}${String(n).padStart(2, "0")}-phone.png`, fullPage: true });
await phone.close();

await browser.close();
check("no page errors, console errors, unexpected 4xx or any 5xx", errors.length === 0, errors.join(" || ") || `expected auth 4xx: ${expected4xx.join(", ") || "none"}`);
console.log(`\n${n - failed}/${n} passed in ${((Date.now() - t0) / 1000).toFixed(0)} s. Screenshots: ${OUT}`);
process.exit(failed ? 1 : 0);
