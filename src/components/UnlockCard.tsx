"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { CONTACT_EMAIL } from "@/lib/site";
import { FREE_HOURS_TEXT, FREE_WARN_MINUTES, PRICE_LABEL, unlockUrl } from "@/lib/pricing";
import { rememberPendingUnlock } from "@/lib/pendingUnlock";
import { card, muted, primaryBtn } from "@/components/ui/styles";
import { firstName } from "@/utils/learners";
import { formatMinutes } from "@/utils/progress";
import { nowMs } from "@/utils/time";
import { usePlayApp } from "@/lib/platform";
import { buyWithPlay, finishPendingPlayPurchases, playDiagnostic, playPrice, type PlayOutcome } from "@/lib/playBilling";

/** The unlock's price from Google Play: undefined while asking, null when Play Billing isn't available. */
function usePlayPrice(enabled: boolean): string | null | undefined {
  const [price, setPrice] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    playPrice().then((p) => {
      if (live) setPrice(p);
    });
    return () => {
      live = false;
    };
  }, [enabled]);
  return enabled ? price : null;
}

/**
 * Buys the selected learner's unlock through Google Play (the Play app's only allowed way to pay).
 * The unlock arrives through the family's listener, which hides the card.
 */
function PlayUnlockButton({ price, className, children }: { price: string; className: string; children?: React.ReactNode }) {
  const { family, learner } = useFamily();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<PlayOutcome | null>(null);
  if (!family || !learner) return null;
  const buy = async () => {
    setBusy(true);
    setOutcome(null);
    setOutcome(await buyWithPlay(family.id, learner.id));
    setBusy(false);
  };
  return (
    <>
      <button type="button" className={className} onClick={buy} disabled={busy}>
        {busy ? "Opening Google Play…" : (children ?? `Unlock for ${price}`)}
      </button>
      {outcome === "unlocked" && <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">✓ Unlocked. Thank you!</p>}
      {outcome === "pending" && (
        <p className="text-sm">
          Google Play is still confirming the payment. {firstName(learner.name)}&apos;s log unlocks on every family phone as
          soon as it goes through.
        </p>
      )}
      {outcome === "failed" && (
        <p className="text-sm text-red-700 dark:text-red-400">
          That didn&apos;t go through. You won&apos;t be charged twice for one unlock; try again, or email{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="underline">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      )}
    </>
  );
}

/** The link to Stripe for the selected learner. Remembers the learner so the return page can follow the unlock. */
function UnlockLink({ className, children }: { className: string; children: React.ReactNode }) {
  const { family, learner } = useFamily();
  if (!family || !learner) return null;
  return (
    <a
      href={unlockUrl(family.id, learner.id)}
      className={className}
      onClick={() => rememberPendingUnlock(family.id, learner.id, nowMs())}
    >
      {children}
    </a>
  );
}

/**
 * Shown in place of "Start drive" once a learner has used the free hours. Logged drives stay
 * visible and printable; a running drive can always be stopped.
 */
export function UnlockCard() {
  const { family, learner, isSupervisor } = useFamily();
  const playApp = usePlayApp();
  if (!family || !learner) return null;
  const name = firstName(learner.name);

  // Google Play app: Google Play Billing only, never Stripe or a pointer to it (Play payments policy;
  // see lib/platform.ts). Without Play Billing (the WebView fallback) it can't be bought here at all.
  if (playApp) {
    return <PlayUnlockCard />;
  }

  return (
    <section className={`${card} space-y-3`} data-testid="unlock-card">
      <h2 className="text-lg font-bold">Keep logging {name}&apos;s drives</h2>
      <p className="text-gray-700 dark:text-gray-300">
        The first {FREE_HOURS_TEXT} are free. Unlock the rest of {name}&apos;s log for a one-time {PRICE_LABEL}: every
        drive until the license, for the whole family, on every phone. No subscription.
      </p>
      {isSupervisor ? (
        <>
          <UnlockLink className={`${primaryBtn} block text-center`}>Unlock for {PRICE_LABEL}</UnlockLink>
          <p className={muted}>
            Secure checkout by Stripe. It unlocks on every family phone within a minute of paying. Problems or refunds:{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline">
              {CONTACT_EMAIL}
            </a>
            .{" "}
            <Link href="/terms" className="underline">
              Terms
            </Link>
          </p>
        </>
      ) : (
        <p className={muted}>Ask a parent or guardian in the family to unlock it from their phone.</p>
      )}
      <p className={muted}>Everything logged so far stays here, and the printable log still works.</p>
    </section>
  );
}

/** A heads-up in the last stretch of the free hours, so the paywall isn't a surprise. */
export function FreeHoursNotice() {
  const { learner, freeLeft, isSupervisor } = useFamily();
  const playApp = usePlayApp();
  const playPriceNow = usePlayPrice(playApp);
  if (!learner || freeLeft === null || freeLeft === 0 || freeLeft > FREE_WARN_MINUTES) return null;
  const name = firstName(learner.name);
  if (playApp) {
    return (
      <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100" data-testid="free-hours-notice">
        <p>
          <strong>{formatMinutes(freeLeft)}</strong> of free logging left for {name}.
          {playPriceNow && <> After that, a one-time {playPriceNow} unlocks the rest of the log for the whole family.</>}
        </p>
        {playPriceNow && isSupervisor && (
          <PlayUnlockButton price={playPriceNow} className="mt-1 inline-block font-semibold underline disabled:opacity-60">
            Unlock now
          </PlayUnlockButton>
        )}
      </div>
    );
  }
  return (
    <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100" data-testid="free-hours-notice">
      <p>
        <strong>{formatMinutes(freeLeft)}</strong> of free logging left for {name}. After that, a one-time {PRICE_LABEL}{" "}
        unlocks the rest of the log for the whole family.
      </p>
      {isSupervisor ? (
        <UnlockLink className="mt-1 inline-block font-semibold underline">Unlock now</UnlockLink>
      ) : (
        <p className="mt-1">A parent or guardian can unlock it from their phone.</p>
      )}
    </div>
  );
}

/** The Play app's unlock card: Play's price and purchase sheet, or a note when Play Billing isn't there. */
/** Temporary, for the Play Billing test: which browser this runs in and how it was opened */
function browserDiagnostic(): string {
  if (typeof navigator === "undefined") return "";
  const ua = navigator.userAgent;
  const browser = ua.match(/(Firefox|SamsungBrowser|Chrome)\/[\d.]+/)?.[0] ?? ua.slice(0, 60);
  const standalone = window.matchMedia("(display-mode: standalone)").matches ? "standalone" : "tab";
  const from = document.referrer ? new URL(document.referrer).protocol.replace(":", "") : "none";
  return `${browser}${/; wv\)/.test(ua) ? " WebView" : ""} · ${standalone} · from ${from} · ${window.location.host}`;
}

/**
 * In the Play app, for supervising adults, on every page: finishes Play purchases that were paid but
 * never confirmed or consumed (app closed mid-way, or Play's consume call failed). Play refunds a
 * purchase that isn't consumed within 3 days, so this can't wait for the unlock card, which is gone
 * once the learner is unlocked. Rendered by AppShell.
 */
export function PlayPurchaseRetry() {
  const { family, isSupervisor } = useFamily();
  const playApp = usePlayApp();
  const familyId = family?.id;
  useEffect(() => {
    if (playApp && familyId && isSupervisor) void finishPendingPlayPurchases(familyId);
  }, [playApp, familyId, isSupervisor]);
  return null;
}

function PlayUnlockCard() {
  const { family, learner, isSupervisor } = useFamily();
  const price = usePlayPrice(true);

  if (!family || !learner) return null;
  const name = firstName(learner.name);
  if (price === undefined) return null;
  if (price === null) {
    return (
      <section className={`${card} space-y-3`} data-testid="unlock-card">
        <h2 className="text-lg font-bold">{name} has used the free hours</h2>
        <p className="text-gray-700 dark:text-gray-300">
          Logging more of {name}&apos;s drives needs an unlock, which Google Play can&apos;t sell on this phone.
        </p>
        <p className={muted}>Everything logged so far stays here, and the printable log still works.</p>
        <p className="text-xs text-gray-400" data-testid="play-diagnostic">
          Play Billing: {playDiagnostic() ?? "unavailable"} · {browserDiagnostic()}
        </p>
      </section>
    );
  }
  return (
    <section className={`${card} space-y-3`} data-testid="unlock-card">
      <h2 className="text-lg font-bold">Keep logging {name}&apos;s drives</h2>
      <p className="text-gray-700 dark:text-gray-300">
        The first {FREE_HOURS_TEXT} are free. Unlock the rest of {name}&apos;s log for a one-time {price}: every drive
        until the license, for the whole family, on every phone. No subscription.
      </p>
      {isSupervisor ? (
        <>
          <PlayUnlockButton price={price} className={`${primaryBtn} block w-full text-center disabled:opacity-60`} />
          <p className={muted}>
            Paid through Google Play; refunds go through Google Play too. It unlocks on every family phone.{" "}
            <Link href="/terms" className="underline">
              Terms
            </Link>
          </p>
        </>
      ) : (
        <p className={muted}>Ask a parent or guardian in the family to unlock it from their phone.</p>
      )}
      <p className={muted}>Everything logged so far stays here, and the printable log still works.</p>
    </section>
  );
}
