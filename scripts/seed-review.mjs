#!/usr/bin/env node
/**
 * The made-up family Google Play's reviewers sign in to (the account behind REVIEW_EMAIL in
 * src/lib/firebase/auth.ts). Writes production Firestore, but only families/playReview and its
 * invite, so it never touches a real family. Rerun it to reset the log after a review.
 *
 *   1. Firebase console > Authentication > Users > Add user: review@drivetron.app with a strong
 *      password (keep it in your password manager; it goes in Play Console's Sign in details).
 *   2. npm run seed:review -- <that user's UID>
 *
 * Uses your gcloud login like `npm run stats`. The reviewer owns the log as a parent; the other
 * parent and the teen are names only, with no accounts. The teen is marked unlocked so review
 * never meets the paywall (which the Play app can't sell anyway), and `npm run stats` skips this family.
 */
import { execFileSync } from "node:child_process";

const PROJECT = "mt-services-swantron";
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const REVIEW_FAMILY_ID = "playReview";
const INVITE = "PLAYRVW7";

const UID = process.argv[2];
if (!UID || !/^[A-Za-z0-9]{20,40}$/.test(UID)) {
  console.error("Usage: npm run seed:review -- <UID of review@drivetron.app from the Firebase console>");
  process.exit(1);
}

let token;
try {
  token = execFileSync("gcloud", ["auth", "print-access-token"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
} catch {
  console.error("gcloud isn't signed in. Run: gcloud auth login");
  process.exit(1);
}
const headers = { Authorization: `Bearer ${token}`, "x-goog-user-project": PROJECT, "Content-Type": "application/json" };

function val(v) {
  if (v === null) return { nullValue: null };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(val) } };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === "string") return { stringValue: v };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } };
}
async function put(path, obj) {
  const r = await fetch(`${BASE}/${path}`, { method: "PATCH", headers, body: JSON.stringify({ fields: val(obj).mapValue.fields }) });
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
}
async function del(path) {
  const r = await fetch(`${BASE}/${path}`, { method: "DELETE", headers });
  if (!r.ok && r.status !== 404) throw new Error(`${path}: ${r.status} ${await r.text()}`);
}

// Start clean: drives a reviewer added last time go, so the log matches the plan below
const FID = REVIEW_FAMILY_ID;
const existing = await fetch(`${BASE}/families/${FID}/drives?pageSize=300&mask.fieldPaths=startedAt`, { headers });
if (existing.ok) for (const d of (await existing.json()).documents ?? []) await del(d.name.split("/documents/")[1]);

const P1 = UID;
const P2 = "reviewDemoParent";
const L1 = "reviewDemoTeen";
const members = {
  [P1]: { name: "Dana Rivera", initials: "DR", role: "supervisor" },
  [P2]: { name: "Chris Rivera", initials: "CR", role: "supervisor" },
  [L1]: { name: "Maya Rivera", initials: "MR", role: "learner" },
};
const NOW = Date.now();
const DAY = 86_400_000;
await put(`families/${FID}`, {
  learners: { primary: { name: "Maya Rivera", dob: "2010-05-14", permitDate: new Date(NOW - 100 * DAY).toISOString().slice(0, 10) } },
  vehicles: { v1: { name: "Subaru Outback" }, v2: { name: "Ford F-150" } },
  ownerUid: P1,
  memberUids: [P1, P2, L1],
  members,
  inviteCode: INVITE,
  state: "MT",
  lastLat: 45.68,
  lastLng: -111.04,
  createdAt: NOW - 100 * DAY,
});
await put(`invites/${INVITE}`, { familyId: FID });
await put(`families/${FID}/unlocks/primary`, { sessionId: "play-review", at: new Date() });

// [daysAgo, startLocalHour, minutes, nightMinutes, who, vehicle, conditions, skills, notes]
const plan = [
  [84, 10, 35, 0, P1, "v1", ["Clear", "Parking lot"], ["Backing up", "Parking"], "First time behind the wheel."],
  [82, 17, 40, 0, P2, "v1", ["Clear", "Residential"], ["Full stops", "Intersections"], ""],
  [79, 9, 55, 0, P1, "v1", ["Clear", "Residential"], ["Left turns", "Yielding"], ""],
  [76, 16, 70, 0, P2, "v2", ["Wind", "Rural"], ["Following distance", "Wildlife awareness"], "Deer on the road, handled it well."],
  [72, 11, 60, 0, P1, "v1", ["Rain", "City traffic"], ["Lane changes", "Scanning for hazards"], ""],
  [69, 19, 75, 25, P2, "v1", ["Clear", "Highway"], ["Merging", "Following distance"], "First night drive."],
  [65, 14, 90, 0, P1, "v1", ["Clear", "Interstate"], ["Merging", "Lane changes"], ""],
  [61, 18, 65, 20, P2, "v2", ["Clear", "Rural"], ["Wildlife awareness"], ""],
  [58, 10, 45, 0, P1, "v1", ["Clear", "City traffic"], ["Roundabouts"], ""],
  [54, 15, 80, 0, P1, "v1", ["Clear", "Mountain pass"], ["Following distance", "Scanning for hazards"], ""],
  [50, 19, 60, 45, P2, "v1", ["Rain", "Highway"], ["Scanning for hazards"], ""],
  [43, 13, 95, 0, P2, "v1", ["Clear", "Interstate"], ["Merging", "Lane changes"], ""],
  [40, 17, 55, 30, P1, "v1", ["Fog", "Rural"], ["Scanning for hazards"], ""],
  [33, 18, 70, 55, P2, "v1", ["Clear", "Highway"], ["Following distance"], ""],
  [29, 8, 60, 20, P1, "v1", ["Snow", "Residential"], ["Following distance", "Full stops"], "First snow. Slow and steady."],
  [22, 12, 50, 0, P1, "v1", ["Clear", "City traffic"], ["Left turns", "Intersections"], ""],
  [15, 10, 75, 0, P1, "v1", ["Clear", "Interstate"], ["Merging"], ""],
  [8, 14, 90, 0, P2, "v2", ["Wind", "Mountain pass"], ["Following distance"], ""],
  [2, 16, 70, 35, P2, "v1", ["Snow", "Highway"], ["Following distance", "Scanning for hazards"], "Good snow driving."],
];
const vname = { v1: "Subaru Outback", v2: "Ford F-150" };
let i = 0;
for (const [ago, hour, min, night, who, v, cond, skills, notes] of plan) {
  const day = new Date(NOW - ago * DAY);
  const start = Date.parse(`${day.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:05:00-07:00`);
  const m = members[who];
  await put(`families/${FID}/drives/r${String(++i).padStart(2, "0")}`, {
    learnerId: "primary",
    vehicleId: v,
    vehicleName: vname[v],
    startedAt: start,
    endedAt: start + min * 60000,
    dayMinutes: min - night,
    nightMinutes: night,
    supervisorUid: who,
    supervisorName: m.name,
    supervisorInitials: m.initials,
    conditions: cond,
    skills,
    notes,
    lat: 45.68,
    lng: -111.04,
    manual: false,
    createdBy: who,
    updatedAt: start + min * 60000,
    syncedAt: new Date(start + 3000),
  });
}
console.log(`Seeded families/${FID} with ${i} drives for ${UID}.`);
