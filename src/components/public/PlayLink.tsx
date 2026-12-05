"use client";

import { PLAY_LISTED, PLAY_URL } from "@/lib/site";
import { usePlayApp } from "@/lib/platform";

/**
 * "On Android? Get it on Google Play", under a public Start button. Hidden until PLAY_LISTED, and
 * inside the Play app itself. Rendered into the static page (usePlayApp is false while prerendering),
 * so search engines see it too.
 */
export function PlayLink({ className = "" }: { className?: string }) {
  const inPlayApp = usePlayApp();
  if (!PLAY_LISTED || inPlayApp) return null;
  return (
    <p className={`text-sm text-gray-600 dark:text-gray-400 ${className}`}>
      On Android?{" "}
      <a href={PLAY_URL} className="font-medium text-emerald-700 underline dark:text-emerald-400">
        Get it on Google Play
      </a>
    </p>
  );
}
