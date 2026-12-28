import type { NextConfig } from "next";
import { randomUUID } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import withSerwistInit from "@serwist/next";
import { FORM_STATES, STATES, formSlug } from "./src/states";

// Every page is a static shell that loads its data client-side, so precache
// them all: the installed app then opens any page with no signal, not just
// ones the phone happened to load before. Paths match Hosting's cleanUrls.
// The dynamic [state] segment (/[state], /[state]/printable-log) is expanded to the real state
// pages, and /[state]/[form] to the states with a form page (/pennsylvania/dl-180c). Every URL here must exist: one 404 fails the whole service worker install, and installed
// apps then stay on their old build for good (Nov 2026: /[state]/printable-log did exactly that).
const pageUrls = readdirSync("src/app", { recursive: true, encoding: "utf8" })
  .filter((file) => /(^|\/)page\.tsx$/.test(file))
  .map((file) => "/" + file.replace(/\/?page\.tsx$/, ""))
  .flatMap((url) =>
    url.includes("[form]")
      ? FORM_STATES.map((s) => url.replace("[state]", s.slug).replace("[form]", formSlug(s)))
      : url.includes("[state]")
        ? STATES.map((s) => url.replace("[state]", s.slug))
        : [url]
  );
const unexpanded = pageUrls.filter((url) => /\[|\]/.test(url));
if (unexpanded.length) throw new Error(`Dynamic routes the precache can't list: ${unexpanded.join(", ")}`);
// Next loads this config more than once per build (build workers too); the env var keeps one id
// for all of them, so version.json and the bundled NEXT_PUBLIC_BUILD_ID always agree.
const buildId = (process.env.DRIVETRON_BUILD_ID ??= randomUUID());
// What the live site is running, for UpdateWatcher to compare with its own NEXT_PUBLIC_BUILD_ID
// and notice when a phone is stuck on an old build. Never precached (public/ files aren't).
writeFileSync("public/version.json", JSON.stringify({ build: buildId }) + "\n");

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
  // On by default: it reloads the page the moment signal returns, wiping a half-typed drive.
  // Firestore reconnects and syncs by itself, and UpdateWatcher handles new builds.
  reloadOnOnline: false,
  additionalPrecacheEntries: pageUrls.map((url) => ({ url, revision: buildId })),
});

// Shown on the About page so a family can tell which version a phone is running.
const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
function commit(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "dev";
  }
}

const nextConfig: NextConfig = {
  output: "export",
  env: {
    NEXT_PUBLIC_APP_VERSION: version,
    NEXT_PUBLIC_BUILD_COMMIT: commit(),
    NEXT_PUBLIC_BUILD_ID: buildId,
    NEXT_PUBLIC_BUILD_TIME: new Date().toISOString(),
    // Always defined, so emulator-only code (the QA sign-in list) is dropped from production builds
    // at compile time instead of shipping as an unused chunk.
    NEXT_PUBLIC_FIREBASE_EMULATORS: process.env.NEXT_PUBLIC_FIREBASE_EMULATORS ?? "0",
  },
  images: {
    unoptimized: true,
  },
};

export default withSerwist(nextConfig);
