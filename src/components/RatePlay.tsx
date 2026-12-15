"use client";

import { useSyncExternalStore } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { usePlayApp } from "@/lib/platform";
import { PLAY_LISTED } from "@/lib/site";
import { card, muted } from "@/components/ui/styles";

/** Set once the parent rates or says not now, so it never asks again on this phone */
const KEY = "drivetron.ratePlay";
/** Enough drives to have an opinion of the app */
const AFTER_DRIVES = 5;
const LISTING = "https://play.google.com/store/apps/details?id=app.drivetron";

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => (listeners.add(cb), () => void listeners.delete(cb));
const answered = () => localStorage.getItem(KEY) !== null;
const answer = (value: string) => {
  localStorage.setItem(KEY, value);
  listeners.forEach((cb) => cb());
};

/**
 * One ask for a Google Play rating, in the Play app only, to a supervising adult whose log has a few
 * drives. Ratings are most of how Play ranks a listing. Asked of everyone the same way, good or bad:
 * Play's policy forbids asking only happy users, and never offer anything for a rating.
 */
export function RatePlay() {
  const { allDrives, isSupervisor } = useFamily();
  const playApp = usePlayApp();
  // Hidden on the server and until localStorage has been read
  const done = useSyncExternalStore(subscribe, answered, () => true);
  const finished = allDrives.filter((d) => d.endedAt !== null).length;
  if (!PLAY_LISTED || !playApp || !isSupervisor || done || finished < AFTER_DRIVES) return null;

  return (
    <section className={`${card} space-y-2`}>
      <h2 className="font-semibold">How&apos;s Drivetron working for you?</h2>
      <p className="text-sm">A rating or review on Google Play, good or bad, helps other parents find the app, and tells me what to fix.</p>
      <div className="flex items-center gap-4 pt-1">
        <a
          href={LISTING}
          onClick={() => answer("rated")}
          className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white active:bg-emerald-800"
        >
          Rate on Google Play
        </a>
        <button onClick={() => answer("later")} className={`${muted} underline`}>
          Not now
        </button>
      </div>
    </section>
  );
}
