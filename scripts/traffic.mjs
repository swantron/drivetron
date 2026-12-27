/**
 * Where drivetron.app's visits come from, from Firebase Hosting's request logs in Cloud Logging
 * (linked 2026-12-08, drive-mt-services only; kept 30 days, as the privacy policy says).
 *
 *   npm run traffic            # last 7 days
 *   npm run traffic -- 30      # last 30 days
 *
 * Counts page views (HTML pages, not assets), grouped by referring site and by crawler. Prints no IP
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

const since = new Date(Date.now() - days * 86400000).toISOString();
const filter = `logName="projects/${PROJECT}/logs/firebasehosting.googleapis.com%2Fwebrequests" AND timestamp>="${since}" AND httpRequest.requestMethod="GET"`;

/** Every log entry's request since `since`, a page of 1000 at a time */
async function requests() {
  const out = [];
  let pageToken;
  do {
    const res = await fetch("https://logging.googleapis.com/v2/entries:list", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ resourceNames: [`projects/${PROJECT}`], filter, pageSize: 1000, pageToken }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error.message);
    for (const e of data.entries ?? []) if (e.httpRequest) out.push({ ...e.httpRequest, timestamp: e.timestamp });
    pageToken = data.nextPageToken;
  } while (pageToken);
  return out;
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
const print = (title, map, limit = 15) => {
  console.log(`\n${title}`);
  const rows = [...map].sort((a, b) => b[1] - a[1]).slice(0, limit);
  if (rows.length === 0) console.log("  (none)");
  for (const [k, n] of rows) console.log(`  ${String(n).padStart(5)}  ${k}`);
};

/**
 * Whole-site sweeps by scrapers posing as current browsers (2026-12-19/20: Chrome 149, Firefox 138
 * and 151 reading every state page within ten minutes). A person doesn't read 15 different pages in
 * an hour here, so one user-agent string doing that in one clock hour is counted as a sweep. Keyed on
 * the user agent and the hour only, never the IP, so it still follows no one.
 */
const SWEEP_PAGES = 15;
const sweepKey = (r) => `${r.timestamp.slice(0, 13)} ${r.userAgent ?? ""}`;

const all = await requests();
const pathsByKey = new Map();
for (const r of all) {
  let path;
  try {
    path = new URL(r.requestUrl).pathname;
  } catch {
    continue;
  }
  if (ASSET.test(path) || /\/sw\.js$/.test(r.referer ?? "")) continue;
  const key = sweepKey(r);
  if (!pathsByKey.has(key)) pathsByKey.set(key, new Set());
  pathsByKey.get(key).add(path);
}
const isSweep = (r) => (pathsByKey.get(sweepKey(r))?.size ?? 0) >= SWEEP_PAGES;
const sources = new Map();
const bots = new Map();
const pages = new Map();
const aiPages = new Map();
const startTaps = new Map();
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
  // A tap on a Start button is a client-side navigation: Next fetches the login page's data from the page it was on
  // (the referer): /login.txt before Next 16, /login/__next.login.__PAGE__.txt from it (2026-12-27; it also fetches
  // the _tree and _index segments, so only the page segment counts). Start links don't prefetch (from 2026-12-25),
  // so each fetch is a tap; a /login page load with a referer on the site is one opened in a new tab or without
  // JavaScript.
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
  const startTap = (loginData || url.pathname === "/login") && !!internalFrom && !fromApp;
  if (ASSET.test(url.pathname) && !(startTap && loginData)) continue;
  // Only pages actually served count. Missing pages and redirects are almost all scanners probing
  // for /.env, /wp-admin and the like (a real visitor's redirect is followed by the 200 it lands on)
  const status = Number(r.status);
  if (status !== 200 && status !== 304) {
    probes++;
    continue;
  }
  // The service worker precaches every page when it installs or updates (referer /sw.js): about a
  // hundred requests per install, none of them a person looking at a page
  if (/\/sw\.js$/.test(r.referer ?? "")) {
    precache++;
    continue;
  }
  const ua = r.userAgent ?? "";
  const bot = BOTS.find(([, re]) => re.test(ua));
  if (bot) {
    tally(bots, bot[0]);
    continue;
  }
  if (isSweep(r)) {
    tally(bots, `site sweeps (one browser string, ${SWEEP_PAGES}+ pages in an hour)`);
    continue;
  }
  if (startTap) tally(startTaps, internalFrom);
  if (loginData) continue;
  views++;
  const source = sourceOf(r.referer, url);
  tally(sources, source);
  tally(pages, url.pathname);
  tally(days_, r.timestamp.slice(0, 10));
  if (["ChatGPT", "Claude", "Perplexity", "Copilot"].includes(source)) tally(aiPages, `${source}  ${url.pathname}`);
}

console.log(`Drivetron traffic, last ${days} day${days === 1 ? "" : "s"} (from ${since.slice(0, 16)} UTC)`);
console.log(`page views by people: ${views}   (log entries read: ${all.length})`);
console.log(`service worker precache requests: ${precache}   (each new or updated install fetches every page)`);
console.log(`redirects and missing pages: ${probes}   (mostly scanners probing for files the site doesn't have)`);
print("Where visits came from", sources);
print("AI assistants: pages they sent people to", aiPages);
print("Top pages", pages);
print("Start taps, by the page they were on", startTaps);
print("Page views per day (UTC)", new Map([...days_].sort()), 31);
print("Crawler requests", bots);
