"use client";

import Link from "next/link";
import { useFamily } from "@/components/FamilyProvider";
import { computeProgress, formatDate, formatMinutes, MIN_HISTORY_WEEKS } from "@/utils/progress";
import { useNow } from "@/hooks/useNow";
import { card, muted } from "@/components/ui/styles";
import { countLimitText, holdText } from "@/states";
import { FreeHoursNotice } from "@/components/UnlockCard";
import { BAD_WEATHER } from "@/utils/practice";
import { OfficialSource } from "@/components/OfficialSource";

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div className="h-3 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function ProgressCard() {
  const { learner, drives, rules, activeDrive } = useFamily();
  // The running drive isn't counted until it's stopped; say so, so the total doesn't look stuck
  const tick = useNow(30000, activeDrive !== null);
  if (!learner) return null;
  const now = new Date();
  const runningMinutes = activeDrive ? Math.max(0, Math.floor((tick - activeDrive.startedAt) / 60000)) : 0;
  const p = computeProgress(drives, learner.permitDate, now, rules, learner.prior);
  const REQUIRED_TOTAL_MINUTES = rules.totalMinutes;
  const REQUIRED_NIGHT_MINUTES = rules.nightMinutes;
  const holdPassed = now >= p.holdDate;
  const daysToHold = Math.ceil((p.holdDate.getTime() - now.getTime()) / 86400000);

  // The day they can test is whichever comes last: the hours or the hold period.
  const readyDate =
    p.projectedHoursDate && (p.projectedHoursDate > p.holdDate ? p.projectedHoursDate : p.holdDate);
  // A pace from a week or two of drives swings a lot; only warn once it has settled
  const settled = p.historyWeeks >= MIN_HISTORY_WEEKS;
  const behindExpiry = settled && readyDate && p.expiryDate && readyDate > p.expiryDate;
  const totalToGo = Math.max(0, REQUIRED_TOTAL_MINUTES - p.totalMinutes);
  const nightToGo = Math.max(0, REQUIRED_NIGHT_MINUTES - p.nightMinutes);
  const stillToGo = [
    nightToGo > 0 && `${formatMinutes(nightToGo)} at night`,
    p.weatherRemaining > 0 && `${formatMinutes(p.weatherRemaining)} in bad weather`,
    p.challengingRemaining > 0 && `${formatMinutes(p.challengingRemaining)} at night or in bad weather`,
  ].filter((s): s is string => !!s);

  return (
    <section className={`${card} space-y-4`}>

      <FreeHoursNotice />

      {rules.noHours ? (
        // No target to fill: show what's been practiced, and the hold is the only gate
        <div>
          <div className="flex items-baseline justify-between">
            <span className="font-semibold">Practiced</span>
            <span className="tabular-nums">
              {formatMinutes(p.totalMinutes)}
              {p.nightMinutes > 0 && <span className="text-indigo-600 dark:text-indigo-400"> · 🌙 {formatMinutes(p.nightMinutes)}</span>}
            </span>
          </div>
          <p className={`${muted} mt-1`}>{rules.name} doesn&apos;t require a set number of supervised hours. The log is your own record.</p>
        </div>
      ) : (
      <>
      <div>
        <div className="mb-1 flex items-baseline justify-between">
          <span className="font-semibold">Total</span>
          <span className="tabular-nums">
            {formatMinutes(p.totalMinutes)} <span className={muted}>/ {formatMinutes(rules.totalMinutes)}</span>
          </span>
        </div>
        <Bar value={p.totalMinutes} max={REQUIRED_TOTAL_MINUTES} color="bg-emerald-700 dark:bg-emerald-600" />
        {runningMinutes > 0 && (
          <p className={`${muted} mt-1 text-xs`}>+{formatMinutes(runningMinutes)} from the drive in progress, once it&apos;s stopped.</p>
        )}
        {p.priorMinutes > 0 && (
          <p className={`${muted} mt-1 text-xs`}>Includes {formatMinutes(p.priorMinutes)} driven before the log.</p>
        )}
      </div>

      {/* Massachusetts requires no night hours */}
      {REQUIRED_NIGHT_MINUTES > 0 && (
        <div>
          <div className="mb-1 flex items-baseline justify-between">
            <span className="font-semibold">Night</span>
            <span className="tabular-nums">
              {formatMinutes(p.nightMinutes)} <span className={muted}>/ {formatMinutes(rules.nightMinutes)}</span>
            </span>
          </div>
          <Bar value={p.nightMinutes} max={REQUIRED_NIGHT_MINUTES} color="bg-indigo-500" />
        </div>
      )}
      </>
      )}

      {rules.challengingMinutes ? (
        <div>
          <div className="mb-1 flex items-baseline justify-between">
            <span className="font-semibold">Night or bad weather</span>
            <span className="tabular-nums">
              {formatMinutes(p.challengingMinutes)} <span className={muted}>/ {formatMinutes(rules.challengingMinutes)}</span>
            </span>
          </div>
          <Bar value={p.challengingMinutes} max={rules.challengingMinutes} color="bg-indigo-500" />
          <p className={`${muted} mt-1 text-xs`}>Night minutes, plus whole drives tagged with bad weather.</p>
        </div>
      ) : null}

      {rules.weatherMinutes ? (
        <div>
          <div className="mb-1 flex items-baseline justify-between">
            <span className="font-semibold">Bad weather</span>
            <span className="tabular-nums">
              {formatMinutes(p.weatherMinutes)} <span className={muted}>/ {formatMinutes(rules.weatherMinutes)}</span>
            </span>
          </div>
          <Bar value={p.weatherMinutes} max={rules.weatherMinutes} color="bg-sky-600" />
          <p className={`${muted} mt-1 text-xs`}>Drives tagged {BAD_WEATHER.join(", ").replace(/, ([^,]*)$/, " or $1")}.</p>
        </div>
      ) : null}

      {p.instructorMinutes > 0 && (
        <p className={muted}>
          {rules.name} doesn&apos;t count time with a driving instructor, so {formatMinutes(p.instructorMinutes)} of
          instructor drives isn&apos;t in these totals.
        </p>
      )}

      {p.overLimitMinutes > 0 && (
        <p className={muted}>
          {rules.name} counts practice up to {countLimitText(rules)}, so {formatMinutes(p.overLimitMinutes)} of driving
          isn&apos;t in these totals.
        </p>
      )}

      <dl className="grid grid-cols-2 gap-3 text-sm">
        {!rules.noHours && (
        <div>
          <dt className={muted}>Still to drive</dt>
          <dd className="font-medium">
            {/* Total done but night or bad weather short: name what's left instead of "0m" */}
            {p.hoursDone ? "Done ✓" : totalToGo > 0 ? formatMinutes(totalToGo) : stillToGo.join(", ")}
            {!p.hoursDone && totalToGo > 0 && stillToGo.length > 0 && (
              <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">incl. {stillToGo.join(", ")}</span>
            )}
          </dd>
        </div>
        )}
        <div>
          <dt className={muted}>Pace</dt>
          <dd className="font-medium">
            {p.driveCount < 2 && !p.priorMinutes ? "—" : `${formatMinutes(p.minutesPerWeek)} / week`}
            {p.neededPace && (
              <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">
                Needs about {formatMinutes(p.neededPace.minutesPerWeek)} / week to finish{" "}
                {p.neededPace.target === "hold" ? `by ${formatDate(p.neededPace.by)}` : `before the ${rules.permitName} expires`}
              </span>
            )}
          </dd>
        </div>
        <div>
          {/* The hold period: the earliest the next license can be applied for */}
          <dt className={muted}>{holdPassed ? "Waiting period" : "Earliest test date"}</dt>
          <dd className="font-medium">
            {holdPassed ? "Done ✓" : formatDate(p.holdDate)}
            {!holdPassed && (
              <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">
                {daysToHold} {daysToHold === 1 ? "day" : "days"} to go
                <span className="block">Hold of {holdText(rules)}</span>
              </span>
            )}
          </dd>
        </div>
        {p.expiryDate && (
          <div>
            <dt className={`${muted} first-letter:uppercase`}>{rules.permitName} expires</dt>
            <dd className="font-medium">{formatDate(p.expiryDate)}</dd>
          </div>
        )}
        {!rules.noHours && (
        <div className="col-span-2">
          <dt className={muted}>{p.eligible ? "Test-ready" : "At this pace"}</dt>
          <dd className="font-medium">
            {p.eligible
              ? "Now"
              : readyDate && !holdPassed && readyDate === p.holdDate
              ? // The hours finish first, so the hold sets the date; it's already shown just above
                "On track for the earliest test date"
              : readyDate
              ? formatDate(readyDate)
              : p.driveCount < 2
              ? "Log a couple of drives to see a date"
              : "Needs some night driving to project"}
          </dd>
          {!p.eligible && readyDate && p.weatherRemaining > 0 && (
            <p className={`${muted} mt-1`}>Plus {formatMinutes(p.weatherRemaining)} in bad weather, whenever the weather allows.</p>
          )}
          {!p.eligible && readyDate && !settled && (
            <p className={`${muted} mt-1`}>An early guess. It settles after a few weeks of drives.</p>
          )}
          {behindExpiry && (
            <p className="mt-1 text-amber-700 dark:text-amber-400">
              That&apos;s after the {rules.permitName} expires ({formatDate(p.expiryDate!)}) — pick up the pace.
            </p>
          )}
        </div>
        )}
      </dl>

      <OfficialSource rules={rules} />
    </section>
  );
}

/** Home, above everything: hours and waiting period are done, so lead with what to do next. */
export function ReadyBanner() {
  const { learner, drives, rules } = useFamily();
  if (!learner) return null;
  const p = computeProgress(drives, learner.permitDate, new Date(), rules, learner.prior);
  if (!p.eligible) return null;
  return (
    <section className="space-y-2 rounded-2xl bg-emerald-50 p-4 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">
      {rules.certification ? (
        <>
          <p className="font-semibold">Hours and waiting period done</p>
          <p className="text-sm">
            Print the log, then sign{" "}
            <a className="underline" href={rules.certification.url} target="_blank" rel="noreferrer">
              {rules.certification.label}
            </a>{" "}
            and bring both when your teen applies for the next license.
          </p>
        </>
      ) : (
        <>
          <p className="font-semibold">Waiting period done</p>
          <p className="text-sm">
            The {rules.permitName} has been held long enough. {rules.name} doesn&apos;t ask for an hours certification, so check its other
            requirements (age, driver&apos;s education) on the Log tab before your teen applies. Print the log if you&apos;d like a record.
          </p>
        </>
      )}
      <Link href="/log" className="block rounded-xl bg-emerald-700 px-4 py-3 text-center font-semibold text-white">
        Print the log
      </Link>
    </section>
  );
}
