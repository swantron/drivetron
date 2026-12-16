"use client";

import Link from "next/link";
import { useFamily } from "@/components/FamilyProvider";
import { useInstall } from "@/hooks/useInstall";
import { usePlayApp } from "@/lib/platform";
import { PLAY_LISTED, PLAY_URL } from "@/lib/site";
import { card, muted } from "@/components/ui/styles";
import { firstName } from "@/utils/learners";
import { formatMinutes, takesPriorHours } from "@/utils/progress";
import { countLimitText } from "@/states";

/**
 * Home's checklist for a supervisor whose log has no drives yet. Most new logs are set up at home by
 * one parent, who then has to remember the app the next time the teen drives; this gets it onto the
 * phone, the family onto the log, and any hours already driven into it (as totals, or as past drives
 * where the state limits what counts per day or week). Gone after the first drive.
 */
export function GettingStarted() {
  const { family, learner, allDrives, drivesLoaded, isSupervisor, rules } = useFamily();
  const { installed, platform, install } = useInstall();
  const playApp = usePlayApp();
  if (!family || !learner || !isSupervisor || !drivesLoaded || allDrives.length > 0 || installed === null) return null;

  const teen = firstName(learner.name);
  const invited = Object.keys(family.members).length > 1;
  const onPhone = installed || playApp;
  const linkCls = "font-medium text-emerald-700 underline dark:text-emerald-400";

  return (
    <section className={`${card} space-y-3`}>
      <h2 className="font-semibold">Getting started</h2>
      <ol className="space-y-3 text-sm">
        <Step done={false}>
          <strong>Log the next drive.</strong> When {teen} gets behind the wheel, open Drivetron and tap Start drive. Tap Stop
          when you park; night minutes are worked out for you.
        </Step>
        <Step done={onPhone}>
          {onPhone ? (
            <>Drivetron is on this phone&apos;s home screen.</>
          ) : (
            <>
              <strong>Keep it on your home screen</strong> so it&apos;s there in the car.{" "}
              {install ? (
                <button className={linkCls} onClick={install}>
                  Install Drivetron
                </button>
              ) : platform === "android" && PLAY_LISTED ? (
                <>
                  <a href={PLAY_URL} className={linkCls}>
                    Get it on Google Play
                  </a>{" "}
                  (same log), or{" "}
                  <Link href="/about" className={linkCls}>
                    add it from Chrome
                  </Link>
                  .
                </>
              ) : (
                <Link href="/about" className={linkCls}>
                  How to install
                </Link>
              )}
            </>
          )}
        </Step>
        <Step done={invited}>
          {invited ? (
            <>Others have joined the log.</>
          ) : (
            <>
              <strong>Invite {teen} and the other parent.</strong> {teen} can time drives from their own phone, and either
              parent can supervise.{" "}
              <Link href="/family" className={linkCls}>
                Share the invite
              </Link>
            </>
          )}
        </Step>
        {takesPriorHours(rules) ? (
          <Step done={!!learner.prior}>
            {learner.prior ? (
              <>The {formatMinutes(learner.prior.totalMinutes)} {teen} drove before Drivetron are in the totals.</>
            ) : (
              <>
                <strong>Already driving?</strong>{" "}
                <Link href="/family#earlier-hours" className={linkCls}>
                  Add the hours so far
                </Link>{" "}
                so the totals start from where {teen} is, or{" "}
                <Link href="/drives/edit" className={linkCls}>
                  add past drives
                </Link>{" "}
                one by one.
              </>
            )}
          </Step>
        ) : (
          <Step done={false}>
            <strong>Already have hours on paper?</strong>{" "}
            <Link href="/drives/edit" className={linkCls}>
              Add them as past drives
            </Link>{" "}
            so the totals start from where {teen} is. {rules.name} counts at most {countLimitText(rules)}, so each goes in on its
            own date.
          </Step>
        )}
      </ol>
      <p className={muted}>This goes away once the first drive is logged.</p>
    </section>
  );
}

function Step({ done, children }: { done: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <span
        aria-hidden
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs ${
          done ? "border-emerald-700 bg-emerald-700 text-white" : "border-gray-300 dark:border-gray-600"
        }`}
      >
        {done ? "✓" : ""}
      </span>
      <span className={done ? "text-gray-500 dark:text-gray-400" : ""}>
        {done && <span className="sr-only">Done: </span>}
        {children}
      </span>
    </li>
  );
}
