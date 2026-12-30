import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { Serwist } from "serwist";
import { pageForDataFile } from "@/lib/pageData";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// Never cache Firebase traffic (Firestore has its own offline cache; tokens and family data
// don't belong in Cache Storage) or Firebase Hosting's reserved /__/ paths, which carry the
// OAuth sign-in handler and its callback URLs.
const firebaseHostnames = [
  "firestore.googleapis.com",
  "identitytoolkit.googleapis.com",
  "securetoken.googleapis.com",
  "www.googleapis.com",
  "apis.google.com",
  "accounts.google.com",
  // App Check and its reCAPTCHA challenge
  "firebaseappcheck.googleapis.com",
  "content-firebaseappcheck.googleapis.com",
  "www.google.com",
  "www.gstatic.com",
  "www.recaptcha.net",
];
const bypass = (url: URL) =>
  firebaseHostnames.includes(url.hostname) ||
  url.hostname.endsWith(".firebaseio.com") ||
  url.hostname.endsWith(".firebaseapp.com") ||
  (url.origin === self.location.origin && (url.pathname.startsWith("/__/") || url.pathname === "/version.json"));

// Registered before Serwist's listener so it runs first. Not calling respondWith() leaves the
// request to the browser, and stopping propagation keeps Serwist from answering it. This matters
// beyond caching: Firestore holds a streaming request open for minutes, and while the worker is
// answering it the fetch event stays alive, which blocks a new worker from activating (even with
// skipWaiting). That was the multi-minute delay before updates reached open apps.
self.addEventListener("fetch", (event) => {
  if (bypass(new URL(event.request.url))) event.stopImmediatePropagation();
});

// A page's data file opened as if it were a page (see pageForDataFile): go to the page.
const manifest = self.__SW_MANIFEST ?? [];
const pages = new Set(manifest.map((entry) => (typeof entry === "string" ? entry : entry.url)));
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  const url = new URL(event.request.url);
  const page = url.origin === self.location.origin ? pageForDataFile(url, pages) : null;
  if (!page) return;
  event.stopImmediatePropagation();
  event.respondWith(Response.redirect(new URL(page, url.origin).href, 302));
});

const serwist = new Serwist({
  precacheEntries: manifest,
  precacheOptions: {
    // Query strings carry ids (/fleet?van=…, /vehicles/detail?id=…), not
    // different pages, so /fleet?van=x is served the precached /fleet.
    ignoreURLParametersMatching: [/.*/],
  },
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: defaultCache,
});

serwist.addEventListeners();

// Builds before 0.3 cached Firestore responses and sign-in URLs in these runtime caches. Drop them
// whenever a new worker activates; they only ever hold re-fetchable responses, and with the
// NetworkOnly rule above nothing sensitive goes back in.
self.addEventListener("activate", (event) => {
  event.waitUntil(Promise.all(["cross-origin", "others"].map((name) => caches.delete(name))));
});

// Someone already looking at a data file got there from an older copy of the app, and that page runs none of our code, so
// only a new worker can move them on. Opening it made the browser check for one.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      for (const client of await self.clients.matchAll({ type: "window" })) {
        const page = pageForDataFile(new URL(client.url), pages);
        // Not awaited: the page can't load until this worker has finished activating
        if (page) client.navigate(page).catch(() => {});
      }
    })()
  );
});
