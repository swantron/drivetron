/**
 * The one reminder email for a family log that has no drives a couple of days after setup. Kept free
 * of Firebase (like webhook.ts) so it's tested from src/utils/__tests__/reminder.test.ts; index.ts
 * wires it to Firestore, Auth and Resend on a daily schedule.
 *
 * Each family gets it at most once, ever, and only its owner, and only when the owner is a supervising
 * adult: never the teen. The claim (reminders/{familyId}) is written before sending, so a retry or an
 * overlapping run can't send twice; a failed send drops the claim so the next day's run tries again.
 */
import type { Log } from "./webhook.js";

const DAY = 24 * 60 * 60 * 1000;
/** Long enough to have had a drive; logs set up the evening before a weekend drive still get a chance */
export const REMIND_AFTER = 2 * DAY;
/** Past this, a log nobody used isn't worth an email out of the blue */
export const REMIND_WITHIN = 30 * DAY;
/** The made-up family the Play reviewer signs in to (scripts/seed-review.mjs) */
const SKIP = new Set(["playReview"]);

export interface ReminderFamily {
  id: string;
  createdAt?: number;
  ownerUid?: string;
  members?: Record<string, { name?: string; role?: string }>;
  /** `prior`: hours driven before the log, entered as totals (Family → Learners, or at setup) */
  learners?: Record<string, { name?: string; prior?: { totalMinutes?: number } }>;
  learnerName?: string;
  /** USPS code; missing = Montana */
  state?: string;
}

/**
 * States that cap what counts per day or week (`countLimit` in src/states: Texas, North Carolina),
 * where earlier hours can't go in as a total, only as past drives. The functions package can't
 * import the app's state rules, so reminder.test.ts checks this matches them.
 */
export const DRIVE_BY_DRIVE_STATES = new Set(["TX", "NC"]);

export interface ReminderStore {
  /** Families created at or after `since` (epoch ms) */
  familiesCreatedSince(since: number): Promise<ReminderFamily[]>;
  hasDrives(familyId: string): Promise<boolean>;
  /** Records that the family's reminder is being sent; false if it already was (or is being) */
  claim(familyId: string): Promise<boolean>;
  /** Drops a claim whose send failed, so a later run retries */
  release(familyId: string): Promise<void>;
  /** The account's email address, if it has one */
  emailOf(uid: string): Promise<string | null>;
}

export interface Email {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type Send = (email: Email, idempotencyKey: string) => Promise<void>;

const first = (name: string | undefined) => (name ?? "").trim().split(/\s+/)[0] ?? "";

/** The teen's first name, or "your teen" when there's none (or more than one) */
function learnerOf(f: ReminderFamily): string {
  const names = Object.values(f.learners ?? {}).map((l) => first(l.name)).filter(Boolean);
  if (names.length === 1) return names[0];
  if (names.length === 0 && f.learnerName) return first(f.learnerName) || "your teen";
  return names.length > 1 ? "your teens" : "your teen";
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The email itself: plain, short, and the only one we send */
export function compose(f: ReminderFamily, to: string): Email {
  const parent = first(f.members?.[f.ownerUid ?? ""]?.name);
  const teen = learnerOf(f);
  const possessive = teen === "your teens" ? "your teens'" : `${teen}'s`;
  const byDrive = DRIVE_BY_DRIVE_STATES.has(f.state ?? "MT");
  // Earlier hours already entered: the log isn't empty, and there's nothing to add from paper
  const hasPrior = !byDrive && Object.values(f.learners ?? {}).some((l) => (l.prior?.totalMinutes ?? 0) > 0);
  const steps = [
    `Next time ${teen} ${teen === "your teens" ? "drive" : "drives"}, open https://drivetron.app/home and tap Start. Tap Stop when you park. It works out the night minutes from sunset and sunrise where you drove.`,
    ...(hasPrior
      ? []
      : byDrive
      ? ["Already driving? Add that driving as past drives, one date at a time: https://drivetron.app/drives/edit"]
      : ["Already driving? Add the hours so far, as totals, on the Family tab: https://drivetron.app/family#earlier-hours"]),
    // Only while the parent is alone in the log
    ...(Object.keys(f.members ?? {}).length <= 1
      ? [`Invite ${teen} and the other parent from the Family tab, so anyone can start the timer: https://drivetron.app/family`]
      : []),
  ];
  const lines = [
    parent ? `Hi ${parent},` : "Hi,",
    "",
    hasPrior
      ? `You set up a Drivetron log for ${teen} with the hours driven so far, but no drives are logged in it yet. ${steps.length === 1 ? "To keep it going:" : "Two ways to keep it going:"}`
      : `You set up a Drivetron log for ${teen}, but there aren't any drives in it yet. ${steps.length === 3 ? "Three" : "Two"} ways to get it going:`,
    "",
    ...steps.map((step, i) => `${i + 1}. ${step}`),
    "",
    "This is the only reminder Drivetron sends. If something didn't work, reply and tell me.",
    "",
    "Drivetron",
    "https://drivetron.app",
  ];
  const text = lines.join("\n");
  const html =
    `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#111;max-width:560px">` +
    lines
      .map((l) => (l ? escape(l).replace(/https:\/\/drivetron\.app[^\s,]*/g, (u) => `<a href="${u}">${u}</a>`) : ""))
      .map((l) => (l ? `<p style="margin:0">${l}</p>` : `<p style="margin:0">&nbsp;</p>`))
      .join("") +
    `</div>`;
  return { to, subject: `Logging ${possessive} first drive`, text, html };
}

/**
 * Sends each due family its reminder. With `testTo` set, every email goes there instead and nothing is
 * claimed, so a deploy can be checked against the real families before anyone gets one.
 */
export async function sendReminders(
  now: number,
  store: ReminderStore,
  send: Send,
  log: Log,
  testTo?: string
): Promise<{ sent: number; skipped: number; failed: number }> {
  const counts = { sent: 0, skipped: 0, failed: 0 };
  const families = await store.familiesCreatedSince(now - REMIND_WITHIN);
  for (const f of families) {
    const owner = f.ownerUid ? f.members?.[f.ownerUid] : undefined;
    if (SKIP.has(f.id) || !f.createdAt || now - f.createdAt < REMIND_AFTER || owner?.role !== "supervisor") {
      counts.skipped++;
      continue;
    }
    if (await store.hasDrives(f.id)) {
      counts.skipped++;
      continue;
    }
    const to = await store.emailOf(f.ownerUid!);
    if (!to) {
      counts.skipped++;
      continue;
    }
    if (!testTo && !(await store.claim(f.id))) {
      counts.skipped++;
      continue;
    }
    try {
      await send(compose(f, testTo || to), `reminder-${f.id}${testTo ? `-test-${now}` : ""}`);
      counts.sent++;
    } catch (e) {
      counts.failed++;
      // A real failure: the alert policy watches ERROR. The family is tried again tomorrow.
      log.error("reminder email failed", { familyId: f.id, error: String(e) });
      if (!testTo) await store.release(f.id);
    }
  }
  log.info("reminders run", { ...counts, test: !!testTo });
  return counts;
}
