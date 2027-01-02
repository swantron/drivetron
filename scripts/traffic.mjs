/**
 * Where drivetron.app's visits come from, from Firebase Hosting's request logs in Cloud Logging
 * (linked 2026-12-08, drive-mt-services only; kept 30 days, as the privacy policy says).
 *
 *   npm run traffic            # last 7 days
 *   npm run traffic -- 30      # last 30 days
 *
 * Counts page views (HTML pages, not assets) by people, grouped by referring site, with crawlers and scrapers
 * apart; and scans of the QR codes on printed sheets. Prints no IP
 * addresses or anything else about a person: the privacy policy promises the logs are only counted.
 * Uses your gcloud login, like `npm run stats`.
 */
import { execFileSync } from "node:child_process";

const PROJECT = "mt-services-swantron";
const days = Number(process.argv[2] ?? 7);
if (!Number.isFinite(days) || days <= 0 || days > 30) {
  console.error("Usage: npm run traffic -- [days, 1-30]");
  process.exit(1);
}

let token;
try {
  token = execFileSync("gcloud", ["auth", "print-access-token"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
} catch {
  console.error("gcloud isn't signed in. Run: gcloud auth login");
  process.exit(1);
}

const until = Date.now();
const start = until - days * 86400000;
const since = new Date(start).toISOString();

/** The log entries' requests from `from` to `to`, a page of 1000 at a time */
async function requestsBetween(from, to) {
  const filter = `logName="projects/${PROJECT}/logs/firebasehosting.googleapis.com%2Fwebrequests" AND timestamp>="${new Date(from).toISOString()}" AND timestamp<"${new Date(to).toISOString()}" AND httpRequest.requestMethod="GET"`;
  const out = [];
  let pageToken;
  let tries = 0;
  do {
    const res = await fetch("https://logging.googleapis.com/v2/entries:list", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ resourceNames: [`projects/${PROJECT}`], filter, pageSize: 1000, pageToken }),
    });
    // Cloud Logging allows so many reads a minute; wait for the next one
    if (res.status === 429 && tries++ < 5) {
      await new Promise((resolve) => setTimeout(resolve, 15_000));
      continue;
    }
    const data = await res.json();
    if (data.error) throw new Error(data.error.message);
    for (const e of data.entries ?? []) if (e.httpRequest) out.push({ ...e.httpRequest, timestamp: e.timestamp });
    pageToken = data.nextPageToken;
  } while (pageToken);
  return out;
}

/** Every request in the period, read as a few stretches at once */
async function requests() {
  const parts = 6;
  const at = (i) => start + ((until - start) * i) / parts;
  return (await Promise.all(Array.from({ length: parts }, (_, i) => requestsBetween(at(i), at(i + 1))))).flat();
}

const ASSET = /^\/(_next|icons|\.well-known|__)\/|\.(js|css|png|jpe?g|svg|ico|webp|woff2?|json|xml|txt|map|webmanifest)$|^\/(sw\.js|version\.json)$/;

/** Crawlers worth naming, by user agent; anything else that says bot/crawler/spider is "other bots" */
const BOTS = [
  // Our own traffic: the setup test pings (2026-12-08, with a ChatGPT referrer), hometron's uptime
  // check, the Android emulator used to test the Play app (sdk_gphone), and the live-site QA sweeps
  // (drivetron-qa, 2026-12-13)
  ["our own checks and tests", /drivetron-log-check|drivetron-qa|hometron-fleet-check|sdk_gphone/],
  // Play review: its policy checker (PlayStore-Google, plus a bare "Google" agent that fetches the same
  // pages) and its test phone, a OnePlus 8 Pro still on Chrome 90 (seen launching the app 2026-12-09)
  ["Google Play review", /PlayStore-Google|^Google$|OnePlus8Pro.*Chrome\/90\./],
  ["Googlebot", /Googlebot|Google-InspectionTool|GoogleOther|Google-Lens/i],
  ["Bingbot", /bingbot|BingPreview/i],
  ["OpenAI (GPTBot, search, ChatGPT-User)", /GPTBot|OAI-SearchBot|ChatGPT-User/i],
  ["Anthropic (ClaudeBot, Claude-User)", /ClaudeBot|Claude-User|Claude-SearchBot|anthropic/i],
  ["Perplexity", /Perplexity/i],
  ["Apple", /Applebot/i],
  ["DuckDuckGo", /DuckDuckBot|DuckAssistBot/i],
  // Monitors and scanners, and Chrome before version 140 (more than a year old by late 2026) or
  // iOS 13.2.3 (2019): scrapers pose as old browsers, and people's browsers update themselves.
  // 2026-12-15: two whole-site sweeps as "Chrome/131.0.0.0" (robots.txt first, no referrer)
  ["other bots", /bot|crawl|spider|slurp|fetch|curl|python|headless|monitor|scanner|sitewatch|mapper|analysis|dataprovider|Chrome\/([1-9]\d|1[0-3]\d)\.|iPhone OS 13_2_3 /i],
];

/** Referring sites grouped into the sources we care about */
const SOURCES = [
  ["Google", /(^|\.)google\./],
  ["Bing", /(^|\.)bing\.com$/],
  ["ChatGPT", /(^|\.)(chatgpt\.com|openai\.com)$/],
  ["Claude", /(^|\.)claude\.ai$/],
  ["Perplexity", /(^|\.)perplexity\.ai$/],
  ["Copilot", /(^|\.)copilot\.microsoft\.com$/],
  ["DuckDuckGo", /(^|\.)duckduckgo\.com$/],
  ["Yahoo", /(^|\.)yahoo\.com$/],
  ["Play app", /^android-app:/],
];

function sourceOf(referer, url) {
  // AI tools often add utm_source instead of (or as well as) a referrer
  const utm = url.searchParams.get("utm_source");
  if (utm) {
    for (const [name, re] of SOURCES) if (re.test(utm)) return name;
  }
  if (url.searchParams.get("source") === "play") return "Play app";
  if (!referer) return "direct / unknown";
  let host;
  try {
    host = referer.startsWith("android-app:") ? referer : new URL(referer).hostname;
  } catch {
    return "direct / unknown";
  }
  if (host === "drivetron.app" || host === "www.drivetron.app") return "within the site";
  for (const [name, re] of SOURCES) if (re.test(host)) return name;
  return `other: ${host}`;
}

const tally = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
const print = (title, map, limit = 15, order = (a, b) => b[1] - a[1]) => {
  console.log(`\n${title}`);
  const rows = [...map].sort(order).slice(0, limit);
  if (rows.length === 0) console.log("  (none)");
  for (const [k, n] of rows) console.log(`  ${String(n).padStart(5)}  ${k}`);
};

/**
 * Telling people from scrapers posing as current browsers. Both tests are on the browser string (user
 * agent) alone, never the IP, so they still follow no one:
 *
 * - A person's browser loads the site's JavaScript; most scrapers only take the HTML. A string that loaded
 *   none that day isn't counted. (2026-12-27: 1,160 of 1,393 views by strings that never swept, over 20
 *   days, had none.) It misses someone coming back with the scripts still cached, until the next deploy.
 * - Some scrapers do run it, and read the whole site. A person doesn't read 15 different pages in an hour
 *   here, so a string that ever did isn't counted at any hour (its quieter hours used to be, and were most
 *   of the "Start taps"). It misses anyone who shares that exact string.
 */
const SWEEP_PAGES = 15;
const hourKey = (r) => `${r.timestamp.slice(0, 13)} ${r.userAgent ?? ""}`;
const dayKey = (r) => `${r.timestamp.slice(0, 10)} ${r.userAgent ?? ""}`;
const served = (r) => Number(r.status) === 200 || Number(r.status) === 304;
const fromWorker = (r) => /\/sw\.js$/.test(r.referer ?? "");

const all = await requests();
const pathsByHour = new Map();
const ranScripts = new Set();
for (const r of all) {
  let path;
  try {
    path = new URL(r.requestUrl).pathname;
  } catch {
    continue;
  }
  if (fromWorker(r)) continue;
  if (served(r) && /^\/_next\/static\/.*\.js$/.test(path)) ranScripts.add(dayKey(r));
  if (ASSET.test(path)) continue;
  const key = hourKey(r);
  if (!pathsByHour.has(key)) pathsByHour.set(key, { ua: r.userAgent ?? "", paths: new Set() });
  pathsByHour.get(key).paths.add(path);
}
const sweepers = new Set([...pathsByHour.values()].filter((h) => h.paths.size >= SWEEP_PAGES).map((h) => h.ua));
const sources = new Map();
const bots = new Map();
const pages = new Map();
const aiPages = new Map();
const startTaps = new Map();
const signUps = [];
const leftFor = new Map();
const scans = new Map();
const pdfs = new Map();
const days_ = new Map();
let views = 0;
let precache = 0;
let probes = 0;

for (const r of all) {
  let url;
  try {
    url = new URL(r.requestUrl);
  } catch {
    continue;
  }
  // A Start button opens /login?next=/setup…, and the login page then makes requests of its own, so a request whose
  // referer is that page is a sign-up someone opened. Fetches of the login page's data aren't: until 2027-01 the
  // header's "Sign in" link prefetched it on every public page, and this report counted each one as a Start tap.
  // Those fetches (/login.txt before Next 16, /login/__next.login.__PAGE__.txt from it) and /login page loads only
  // say which page a sign-up was opened from.
  const internalFrom = (() => {
    try {
      const ref = new URL(r.referer);
      return ref.hostname === "drivetron.app" || ref.hostname === "www.drivetron.app" ? ref.pathname : null;
    } catch {
      return null;
    }
  })();
  // From the app's own pages it's not a Start tap but "Save this log", signing out, or what follows deleting
  // an account (seen 2026-12-25), so only the public pages count.
  const fromApp = /^\/(login|home|drives|log|family|setup|about|delete-account)(\/|$)/.test(internalFrom ?? "");
  const loginData = url.pathname === "/login.txt" || url.pathname === "/login/__next.login.__PAGE__.txt";
  const ua = r.userAgent ?? "";
  const person = !fromWorker(r) && !BOTS.some(([, re]) => re.test(ua)) && !sweepers.has(ua) && ranScripts.has(dayKey(r));
  if (person && internalFrom === "/login") {
    const next = new URL(r.referer).searchParams.get("next") ?? "";
    if (/^\/setup(\?|$)/.test(next)) signUps.push({ ua, next, at: Date.parse(r.timestamp) });
  }
  if (person && (loginData || url.pathname === "/login") && internalFrom && !fromApp) {
    if (!leftFor.has(ua)) leftFor.set(ua, []);
    leftFor.get(ua).push({ page: internalFrom, at: Date.parse(r.timestamp) });
  }
  if (ASSET.test(url.pathname)) continue;
  // Only pages actually served count. Missing pages and redirects are almost all scanners probing
  // for /.env, /wp-admin and the like (a real visitor's redirect is followed by the 200 it lands on)
  if (!served(r)) {
    probes++;
    continue;
  }
  // The service worker precaches every page when it installs or updates (referer /sw.js): about a
  // hundred requests per install, none of them a person looking at a page
  if (fromWorker(r)) {
    precache++;
    continue;
  }
  const bot = BOTS.find(([, re]) => re.test(ua));
  if (bot) {
    tally(bots, bot[0]);
    continue;
  }
  if (sweepers.has(ua)) {
    tally(bots, `browser strings that swept the site (${SWEEP_PAGES}+ pages in an hour)`);
    continue;
  }
  // A PDF opened from its page; the browser's PDF viewer runs none of our scripts, but the page did
  if (!ranScripts.has(dayKey(r))) {
    tally(bots, "browser strings that never loaded the site's scripts");
    continue;
  }
  if (url.pathname.endsWith(".pdf")) {
    tally(pdfs, url.pathname);
    continue;
  }
  // The QR code on a printed sheet (scanUrl in src/lib/sheet.ts)
  const from = url.searchParams.get("from");
  if ((from === "sheet" || from === "log") && !internalFrom) tally(scans, `${from === "sheet" ? "blank sheet" : "log printed from the app"}  ${url.pathname}`);
  views++;
  const source = sourceOf(r.referer, url);
  tally(sources, source);
  tally(pages, url.pathname);
  tally(days_, r.timestamp.slice(0, 10));
  if (["ChatGPT", "Claude", "Perplexity", "Copilot"].includes(source)) tally(aiPages, `${source}  ${url.pathname}`);
}

// One sign-up is many requests: the same browser string within half an hour is one
const HALF_HOUR = 30 * 60_000;
const lastOpen = new Map();
for (const s of signUps.sort((a, b) => a.at - b.at)) {
  const again = s.at - (lastOpen.get(s.ua) ?? 0) < HALF_HOUR;
  lastOpen.set(s.ua, s.at);
  if (again) continue;
  const from = (leftFor.get(s.ua) ?? []).filter((l) => l.at <= s.at + 5_000 && s.at - l.at < HALF_HOUR).sort((a, b) => a.at - b.at).at(-1);
  tally(startTaps, from?.page ?? `(opened directly) ${s.next.split("&")[0]}`);
}

console.log(`Drivetron traffic, last ${days} day${days === 1 ? "" : "s"} (from ${since.slice(0, 16)} UTC)`);
console.log(`page views by people: ${views}   (log entries read: ${all.length})`);
console.log(`service worker precache requests: ${precache}   (each new or updated install fetches every page)`);
console.log(`redirects and missing pages: ${probes}   (mostly scanners probing for files the site doesn't have)`);
print("Where visits came from", sources);
print("AI assistants: pages they sent people to", aiPages);
print("Top pages", pages);
print("Sign-ups opened (Start or join taps), by the page they were on", startTaps);
print("QR codes scanned, by the paper they were on", scans);
print("PDFs opened", pdfs);
print("Page views per day (UTC)", days_, 31, (a, b) => a[0].localeCompare(b[0]));
print("Crawler requests", bots);
