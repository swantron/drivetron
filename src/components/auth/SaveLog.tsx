"use client";

import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { useFamily } from "@/components/FamilyProvider";
import { card, muted, primaryBtn } from "@/components/ui/styles";

/**
 * Where an anonymous user saves their log: the login page in save mode, which links Google or email to
 * the same account (`signInWithGoogle`, `finishEmailSignIn`) and then returns to `next`.
 */
export const saveHref = (next: string) => `/login?save=1&next=${encodeURIComponent(next)}`;

/**
 * On Home while the log was started without an account (`startWithoutAccount`): until it's saved it
 * lives only in this browser, so clearing it or losing the phone loses the log. Hidden while a supervisor
 * sees the unlock card: its button already saves the log, and two save buttons in a row is one too many.
 */
export function SaveLogBanner() {
  const { anonymous } = useAuth();
  const { locked, isSupervisor } = useFamily();
  if (!anonymous || (locked && isSupervisor)) return null;
  return (
    <section className={`${card} space-y-2 border-amber-300 dark:border-amber-700`} data-testid="save-log">
      <h2 className="font-semibold">Save this log</h2>
      <p className="text-sm text-gray-700 dark:text-gray-300">
        It&apos;s only on this phone until you sign in. Signing in keeps it if the phone is lost or the browser is cleared, and
        lets you open it on another phone.
      </p>
      <Link href={saveHref("/home")} className={`${primaryBtn} block text-center`}>
        Save with Google or email
      </Link>
    </section>
  );
}

/**
 * In place of an unlock button while the log isn't saved: a paid log shouldn't be one a cleared browser
 * can lose. Same look as the button it replaces.
 */
export function SaveToUnlock({ className }: { className: string }) {
  return (
    <Link href={saveHref("/home")} className={className}>
      Save the log to unlock it
    </Link>
  );
}

/** Under `SaveToUnlock` on the unlock card, in place of the checkout line: why saving comes first. */
export function SaveFirstNote() {
  return (
    <p className={muted}>
      Save the log to Google or email first, so a log you pay for can&apos;t be lost with this phone or browser. Then
      unlock it here. Nothing logged so far changes.
    </p>
  );
}
