#!/usr/bin/env node
/**
 * Makes each printable log's PDF and picture from its built page, so they can't drift from the state's
 * figures. Runs at the end of `npm run build`: reads out/<state>/printable-log.html and
 * out/printable-driving-log.html, writes the files those pages link to (src/lib/sheet.ts) into out/.
 *
 * Needs Google Chrome (GitHub's Ubuntu runners have it); set CHROME_PATH if it's somewhere unusual.
 * Fails if a sheet doesn't fit one letter page.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../out", import.meta.url));
const TABS = 6;
// The same letter widths on a Mac and on the runner (Liberation Sans is drawn to match Arial), so a
// sheet that fits one page here fits there
const FONT = `body, article { font-family: Arial, "Liberation Sans", sans-serif !important; }`;

const pages = ["/printable-driving-log"];
for (const dir of readdirSync(OUT, { withFileTypes: true })) {
  if (dir.isDirectory() && existsSync(join(OUT, dir.name, "printable-log.html"))) pages.push(`/${dir.name}/printable-log`);
}
if (pages.length < 2) throw new Error("sheets: no state printable logs in out/ (did the build run?)");

const jobs = pages.map((path) => {
  const pdf = /href="(\/[^"]+-sheet\.pdf)"/.exec(readFileSync(join(OUT, `${path}.html`), "utf8"))?.[1];
  if (!pdf) throw new Error(`sheets: ${path} has no link to its PDF`);
  return { path, pdf, png: pdf.replace(/\.pdf$/, ".png") };
});

const chromePath = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].find((p) => p && existsSync(p));
if (!chromePath) throw new Error("sheets: Google Chrome not found; install it or set CHROME_PATH");

/** out/, the way Hosting serves it (cleanUrls), on a port of its own */
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
  const file = [join(OUT, path), join(OUT, `${path}.html`)].find((f) => f.startsWith(OUT) && extname(f) && existsSync(f));
  if (!file) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const profile = mkdtempSync(join(tmpdir(), "drivetron-sheets-"));
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-gpu",
    "--hide-scrollbars",
    // Runners can refuse Chrome its sandbox; the only pages it opens are the ones just built
    ...(process.env.CI ? ["--no-sandbox"] : []),
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "pipe"] }
);
const exited = new Promise((resolve) => chrome.once("exit", resolve));

/** Chrome's DevTools protocol over one socket: send(method, params, sessionId) and once(event, sessionId) */
async function connect() {
  const url = await new Promise((resolve, reject) => {
    let log = "";
    const timer = setTimeout(() => reject(new Error(`sheets: Chrome didn't start\n${log}`)), 30_000);
    chrome.stderr.on("data", (d) => {
      log += d;
      const m = /DevTools listening on (ws:\S+)/.exec(log);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    chrome.once("exit", (code) => reject(new Error(`sheets: Chrome exited (${code})\n${log}`)));
  });
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error("sheets: couldn't connect to Chrome"));
  });
  let id = 0;
  const pending = new Map();
  const waiting = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}`));
      else p.resolve(m.result);
    } else {
      const key = `${m.sessionId} ${m.method}`;
      waiting.get(key)?.();
      waiting.delete(key);
    }
  };
  ws.onclose = () => {
    for (const p of pending.values()) p.reject(new Error(`${p.method}: Chrome closed`));
  };
  return {
    send: (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        pending.set(++id, { resolve, reject, method });
        ws.send(JSON.stringify({ id, method, params, sessionId }));
      }),
    once: (event, sessionId) => new Promise((resolve) => waiting.set(`${sessionId} ${event}`, resolve)),
  };
}

const pageCount = (pdf) => (pdf.toString("latin1").match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length;

async function work({ send, once }, queue) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const tab = (method, params) => send(method, params, sessionId);
  await tab("Page.enable");
  // The sheet is in the page's HTML; without scripts there's no service worker to install and no Firebase
  await tab("Emulation.setScriptExecutionDisabled", { value: true });
  await tab("Emulation.setDeviceMetricsOverride", { width: 816, height: 1056, deviceScaleFactor: 1.5, mobile: false });
  await tab("Emulation.setEmulatedMedia", { media: "print" });
  for (let job; (job = queue.shift()); ) {
    const loaded = once("Page.loadEventFired", sessionId);
    const { errorText, frameId } = await tab("Page.navigate", { url: `${origin}${job.path}` });
    if (errorText) throw new Error(`${job.path}: ${errorText}`);
    await loaded;
    const { styleSheetId } = await tab("DOM.enable").then(() => tab("CSS.enable")).then(() => tab("CSS.createStyleSheet", { frameId }));
    await tab("CSS.setStyleSheetText", { styleSheetId, text: FONT });

    const { data } = await tab("Page.printToPDF", { preferCSSPageSize: true, printBackground: true, paperWidth: 8.5, paperHeight: 11 });
    const pdf = Buffer.from(data, "base64");
    const n = pageCount(pdf);
    if (n !== 1) throw new Error(`${job.path}: the sheet takes ${n} pages, not 1 (shorten its notes)`);
    writeFileSync(join(OUT, job.pdf), pdf);

    // The picture is the whole letter page, so it gets the half-inch margins the printer would add
    await tab("CSS.setStyleSheetText", { styleSheetId, text: `${FONT} body { padding: 48px !important; }` });
    const shot = await tab("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 816, height: 1056, scale: 1 } });
    writeFileSync(join(OUT, job.png), Buffer.from(shot.data, "base64"));
  }
}

let timer;
try {
  const queue = [...jobs];
  const tooLong = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("sheets: gave up after 3 minutes")), 180_000);
  });
  const all = connect().then((cdp) => Promise.all(Array.from({ length: TABS }, () => work(cdp, queue))));
  await Promise.race([all, tooLong]);
  console.log(`sheets: made ${jobs.length} printable logs (PDF and picture)`);
} finally {
  clearTimeout(timer);
  chrome.kill();
  await exited;
  server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
