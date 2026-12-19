// End-to-end check of AmpWatch in headless Chrome, at phone and laptop sizes.
// No npm packages: talks to Chrome over the DevTools protocol with Node's
// built-in WebSocket (Node 22+).
//
// Usage: npm start (in another terminal), then npm run test:browser
// Set CHROME to the Chrome path if it is not in the default place.

import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.APP_URL || 'http://127.0.0.1:8765/';
const PORT = 9333;
const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = join(HERE, 'screenshots');

const CHROME_PATHS = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

const VIEWPORTS = [
  { name: 'phone-375', width: 375, height: 740, mobile: true },
  { name: 'phone-320', width: 320, height: 640, mobile: true },
  { name: 'laptop-1280', width: 1280, height: 800, mobile: false },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(ok, label) {
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${label}`);
  if (!ok) failures++;
}

// ---- Chrome + DevTools protocol plumbing ----

async function startChrome() {
  const exe = CHROME_PATHS.find((p) => existsSync(p));
  if (!exe) throw new Error('Chrome not found; set CHROME to its path');
  const profile = mkdtempSync(join(tmpdir(), 'ampwatch-chrome-'));
  const proc = spawn(exe, [
    '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--hide-scrollbars', 'about:blank',
  ], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return { proc, profile, wsUrl: page.webSocketDebuggerUrl };
    } catch { /* not up yet */ }
    await sleep(200);
  }
  proc.kill();
  throw new Error('Chrome did not start');
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let id = 0;
    const pending = new Map();
    const listeners = [];
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
      } else if (msg.method) {
        listeners.forEach((fn) => fn(msg));
      }
    };
    ws.onerror = reject;
    ws.onopen = () => resolve({
      send(method, params = {}) {
        return new Promise((res, rej) => {
          pending.set(++id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
        });
      },
      on(fn) { listeners.push(fn); },
      close() { ws.close(); },
    });
  });
}

// ---- page helpers ----

function makePage(cdp) {
  const page = {
    appUrl: APP,
    async eval(expr) {
      const r = await cdp.send('Runtime.evaluate', {
        expression: expr, awaitPromise: true, returnByValue: true,
      });
      if (r.exceptionDetails) {
        throw new Error(`page eval failed: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
      }
      return r.result.value;
    },
    async load(url = APP) {
      await cdp.send('Page.navigate', { url });
      for (let i = 0; i < 50; i++) {
        await sleep(100);
        if (await page.eval('document.readyState') === 'complete') break;
      }
      await sleep(150);
    },
    reload() { return page.load(APP); },
    // Set an input or select value like a user would, then fire events.
    fill(sel, value) {
      return page.eval(`(() => {
        const el = document.querySelector(${JSON.stringify(sel)});
        if (!el) throw new Error('no element ' + ${JSON.stringify(sel)});
        el.value = ${JSON.stringify(String(value))};
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
    },
    async click(sel) {
      await page.eval(`(() => {
        const el = document.querySelector(${JSON.stringify(sel)});
        if (!el) throw new Error('no element ' + ${JSON.stringify(sel)});
        el.click();
      })()`);
      await sleep(80);
    },
    text(sel) {
      return page.eval(`(document.querySelector(${JSON.stringify(sel)}) || {}).textContent || ''`);
    },
    visible(sel) {
      return page.eval(`(() => {
        const el = document.querySelector(${JSON.stringify(sel)});
        return !!el && !el.closest('[hidden]') && el.getClientRects().length > 0;
      })()`);
    },
    value(sel) {
      return page.eval(`(document.querySelector(${JSON.stringify(sel)}) || {}).value`);
    },
    // R8 (A24, A25): drive the file input without a real file picker, by
    // building a File in the page and firing the change event the user's
    // pick would have fired.
    async dropFile(sel, text, name = 'backup.json') {
      await page.eval(`(() => {
        const el = document.querySelector(${JSON.stringify(sel)});
        if (!el) throw new Error('no element ' + ${JSON.stringify(sel)});
        const file = new File([${JSON.stringify(text)}], ${JSON.stringify(name)}, { type: 'application/json' });
        const dt = new DataTransfer();
        dt.items.add(file);
        el.files = dt.files;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await sleep(200);
    },
    // R9 (A26): cut the network at the browser, the way losing power does.
    async setOffline(offline) {
      await cdp.send('Network.emulateNetworkConditions', {
        offline, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
      });
    },
    // The worker only answers once it controls the page.
    async waitForServiceWorker(ms = 5000) {
      const until = Date.now() + ms;
      while (Date.now() < until) {
        if (await page.eval('!!navigator.serviceWorker.controller')) return true;
        await sleep(150);
      }
      return false;
    },
    noSidewaysScroll() {
      return page.eval('document.documentElement.scrollWidth <= window.innerWidth');
    },
    async screenshot(name) {
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(data, 'base64'));
    },
  };
  return page;
}

// ---- the scenario, run once per viewport ----

import { scenario } from './scenario.mjs';

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  const { proc, profile, wsUrl } = await startChrome();
  const cdp = await connect(wsUrl);
  const outside = [];
  const errors = [];
  cdp.on((msg) => {
    if (msg.method === 'Network.requestWillBeSent') {
      const url = msg.params.request.url;
      // R8 (A23): the Download button makes a blob: URL from the page's own
      // data. It is same-origin by construction and never goes to a server,
      // so it is not an outside request - but prove the origin, don't assume.
      // Parse it, don't prefix-match: "blob:http://127.0.0.1:8765@evil.com/x"
      // starts with the app origin but its real origin is evil.com.
      let sameOriginBlob = false;
      if (url.startsWith('blob:')) {
        try { sameOriginBlob = new URL(url.slice('blob:'.length)).origin === new URL(APP).origin; }
        catch { sameOriginBlob = false; }
      }
      if (!url.startsWith(APP) && !url.startsWith('data:') && !url.startsWith('about:') && !sameOriginBlob) outside.push(url);
    }
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || 'exception');
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(msg.params.entry.text);
  });
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Log.enable');
  // Dialogs (confirm) are answered by the scenario through this flag.
  cdp.on((msg) => {
    if (msg.method === 'Page.javascriptDialogOpening') {
      cdp.send('Page.handleJavaScriptDialog', { accept: globalThis.__acceptDialog !== false });
    }
  });

  const page = makePage(cdp);
  try {
    for (const vp of VIEWPORTS) {
      console.log(`\n${vp.name} (${vp.width}x${vp.height})`);
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: vp.mobile,
      });
      await page.load();
      await page.eval('localStorage.clear()');
      await page.reload();
      await scenario(page, check, vp.name);
    }
  } finally {
    console.log('\nwhole run');
    check(outside.length === 0, `A19 no requests to other sites${outside.length ? ': ' + outside.join(', ') : ''}`);
    check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
    cdp.close();
    proc.kill();
    await sleep(300);
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may hold files */ }
  }
  console.log(failures ? `\n${failures} check(s) FAILED` : '\nall browser checks passed');
  console.log(`screenshots in ${SHOTS}`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
