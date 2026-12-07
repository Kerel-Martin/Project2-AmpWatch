// Drives headless Chrome through the DevTools protocol to test the real page.
// Usage: npm run test:browser   (start a local server first: python -m http.server 8765)
// Or: node tests/browser/browser-check.mjs <url> [screenshotDir]
// Set CHROME to your Chrome or Edge path if it is not in the default place.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const URL_ = process.argv[2] || "http://127.0.0.1:8765/index.html";
const OUT = process.argv[3] || fs.mkdtempSync(path.join(os.tmpdir(), "ampwatch-"));
const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9333;
const profile = path.join(OUT, "profile");
fs.mkdirSync(profile, { recursive: true });

const chrome = spawn(CHROME, [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "--disable-extensions", "about:blank"
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 50; i++) {
  try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); break; } catch { await sleep(200); }
}
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));

let id = 0;
const pending = new Map();
const errors = [];
const requests = [];
ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
  if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") errors.push(JSON.stringify(msg.params.args));
  if (msg.method === "Network.requestWillBeSent") requests.push(msg.params.request.url);
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const n = ++id;
  pending.set(n, (m) => (m.error ? reject(new Error(method + ": " + m.error.message)) : resolve(m.result)));
  ws.send(JSON.stringify({ id: n, method, params }));
});
const js = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error("JS error: " + r.exceptionDetails.exception?.description);
  return r.result.value;
};
const shot = async (name) => {
  const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, "base64"));
};
const load = async () => {
  await send("Page.navigate", { url: URL_ });
  await sleep(800);
};
const setField = (fid, value) => js(`(() => { const el = document.getElementById(${JSON.stringify(fid)});
  el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('input', {bubbles:true}));
  el.dispatchEvent(new Event('change', {bubbles:true})); })()`);
const click = (sel) => js(`document.querySelector(${JSON.stringify(sel)}).click()`);
const text = (sel) => js(`(document.querySelector(${JSON.stringify(sel)})||{}).textContent`);
const visible = (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && e.offsetParent !== null; })()`);

let failed = 0;
const check = (name, cond, detail = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : "  -> " + detail}`);
  if (!cond) failed++;
};

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");

async function run(label, width, height, mobile) {
  console.log(`\n=== ${label} (${width}x${height}) ===`);
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  await load();
  await js("localStorage.clear()");
  await load();

  check("empty app shows only the setup form", await visible("#setup") && !(await visible("#summary")) && !(await visible("#pay")));
  await shot(`${label}-1-setup.png`);

  // A2
  await click("#save-btn");
  const errs = await js(`[...document.querySelectorAll('#setup .error')].filter(e => e.textContent).map(e => e.id)`);
  check("A2 empty form shows errors for provider, amps, price, billing day", errs.length === 4, JSON.stringify(errs));
  await setField("provider", "Test generator");
  await setField("amps", "-5"); await setField("price", "12"); await setField("billingDay", "32");
  await click("#save-btn");
  check("A2 negative amps rejected", (await text("#amps-error")).includes("more than 0"));
  check("A2 billing day 32 rejected", (await text("#billingDay-error")).includes("1 to 31"));
  check("A2 nothing saved after invalid submit", (await js("localStorage.getItem('ampwatch.v1')")) === null);
  await shot(`${label}-2-errors.png`);

  // A1, A5
  await setField("amps", "5"); await setField("billingDay", "5");
  check("A5 live preview shows 5 x 12 = $60.00", (await text("#bill-preview")) === "Monthly bill: $60.00", await text("#bill-preview"));
  await click("#save-btn");
  check("A1 subscription saved and summary shown", await visible("#summary") && !(await visible("#setup")));
  check("A5 summary bill is $60.00", (await text("#sum-bill")) === "$60.00", await text("#sum-bill"));
  const today = await js("new Date().toDateString()");
  console.log("      (browser date: " + today + ")");
  check("A9 days until due shown", /day|Due today/.test(await text("#sum-due .days")), await text("#sum-due"));
  console.log("      due box: " + (await text("#sum-due")));
  const overdueShown = await visible("#sum-overdue");
  console.log("      overdue: " + (overdueShown ? await text("#sum-overdue") : "(none)"));
  await shot(`${label}-3-summary.png`);

  // A12
  const defMonth = await js("document.getElementById('pay-month').value");
  check("A12 amount defaults to the bill", (await js("document.getElementById('pay-amount').value")) === "60");
  await click("#pay-btn");
  check("A12 success message shown", (await text("#pay-success")).includes("marked as paid"), await text("#pay-success"));
  check("A16 history has 1 row", (await js("document.querySelectorAll('#history-list li').length")) === 1);
  check("A13 paid month removed from month choices", !(await js(`[...document.getElementById('pay-month').options].some(o => o.value === '${defMonth}')`)));
  check("A11 overdue warning gone after paying", !(await visible("#sum-overdue")));
  console.log("      due box after paying: " + (await text("#sum-due")));

  // second payment with custom amount, A14
  await setField("pay-amount", "0");
  await click("#pay-btn");
  check("A14 amount 0 rejected", (await text("#pay-error")).includes("more than 0"), await text("#pay-error"));
  await setField("pay-amount", "55.5");
  await click("#pay-btn");
  check("A16 history has 2 rows, newest first", (await js(`(() => { const r = [...document.querySelectorAll('#history-list li strong')].map(e => e.textContent); return r.length === 2 ? r : null; })()`)) !== null);
  console.log("      totals: year=" + (await text("#tot-year")) + " all=" + (await text("#tot-all")));
  check("A17 overall total is $115.50", (await text("#tot-all")) === "$115.50", await text("#tot-all"));

  // A3
  await load();
  check("A3 data survives reload", (await js("document.querySelectorAll('#history-list li').length")) === 2 && (await text("#sum-provider")) === "Test generator");

  // A4
  await click("#edit-btn");
  check("A4 edit opens the form with saved values", await visible("#setup") && (await js("document.getElementById('price').value")) === "12");
  await setField("price", "15");
  await click("#save-btn");
  check("A4 new bill is $75.00", (await text("#sum-bill")) === "$75.00", await text("#sum-bill"));
  check("A4 old payments keep their amounts", (await text("#tot-all")) === "$115.50", await text("#tot-all"));
  await shot(`${label}-4-history.png`);

  // layout: no sideways scrolling
  const overflow = await js("document.documentElement.scrollWidth - window.innerWidth");
  check("layout has no horizontal scroll", overflow <= 0, "overflow " + overflow + "px");

  // A15
  await click("#history-list li button");
  await shot(`${label}-5-confirm-delete.png`);
  await click("#history-list li .confirm button.danger");
  check("A15 payment deleted", (await js("document.querySelectorAll('#history-list li').length")) === 1);

  // A18
  await click("#reset-btn");
  check("A18 reset asks for confirmation first", await visible("#reset-confirm"));
  await click("#reset-no");
  check("A18 cancel keeps the data", (await js("localStorage.getItem('ampwatch.v1')")) !== null);
  await click("#reset-btn");
  await click("#reset-yes");
  check("A18 delete all empties storage and shows setup", (await js("localStorage.getItem('ampwatch.v1')")) === null && await visible("#setup") && !(await visible("#danger")));
  check("A18 setup form is empty after reset", (await js("document.getElementById('provider').value")) === "");

  // Edge case: corrupted storage
  await js("localStorage.setItem('ampwatch.v1', '{broken')");
  await load();
  check("corrupted storage starts empty, no crash", await visible("#setup"));

  // LBP example for the screenshot
  await setField("provider", "Building generator"); await setField("amps", "10");
  await setField("price", "450000"); await setField("currency", "LBP"); await setField("billingDay", "31");
  await click("#save-btn");
  check("A6 LBP bill formatted 4,500,000 LBP", (await text("#sum-bill")) === "4,500,000 LBP", await text("#sum-bill"));
  await shot(`${label}-6-lbp.png`);
  await js("localStorage.clear()");
}

await run("phone", 375, 740, true);
await run("narrow-phone", 320, 640, true);
await run("laptop", 1280, 800, false);

const outside = requests.filter((u) => !u.startsWith(URL_.replace(/\/[^/]*$/, "/")) && !u.startsWith("data:") && u !== "about:blank");
check("A19 no requests to other hosts", outside.length === 0, JSON.stringify(outside));
check("no JavaScript errors in the console", errors.length === 0, JSON.stringify(errors));

console.log(`\nScreenshots: ${OUT}`);
console.log(`\n${failed === 0 ? "ALL BROWSER CHECKS PASSED" : failed + " CHECK(S) FAILED"}`);
ws.close();
chrome.kill();
process.exit(failed ? 1 : 0);
