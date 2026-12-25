"use client";

import { useEffect, useRef, useState } from "react";
import {
  ACCOUNT_EXISTS,
  finishEmailSignIn,
  isEmailSignInLink,
  isReviewEmail,
  rememberedSignInEmail,
  SAVE_ELSEWHERE,
  sendEmailSignInLink,
  signInWithPassword,
} from "@/lib/firebase/auth";
import { input, muted, primaryBtn, secondaryBtn } from "@/components/ui/styles";
import { PLAY_PACKAGE, usePlayApp } from "@/lib/platform";

type Phase =
  | { kind: "form" }
  | { kind: "sending" }
  | { kind: "sent"; email: string }
  /** Opened a sign-in link on a device that didn't send it: ask which address it went to */
  | { kind: "confirm" }
  /** A link asked for in the Play app, opened in another browser on the phone: send it to the app */
  | { kind: "handoff"; href: string }
  | { kind: "finishing" }
  | { kind: "error"; message: string };

function errorMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  if (code === ACCOUNT_EXISTS)
    return "That address already has a Drivetron log. To keep this one, save it with another address or a Google account.";
  if (code === SAVE_ELSEWHERE) return "Open this link on the phone where you started the log, so it's saved to that log.";
  if (code === "auth/invalid-action-code" || code === "auth/expired-action-code")
    return "That sign-in link has expired or was already used. Send yourself a new one.";
  if (code === "auth/invalid-email") return "That doesn't look like an email address.";
  if (code === "auth/invalid-credential" || code === "auth/wrong-password") return "That password isn't right.";
  if (code === "auth/too-many-requests") return "Too many tries. Wait a few minutes and try again.";
  if (code === "auth/network-request-failed") return "No connection. Check your signal and try again.";
  return "Something went wrong. Try again, or sign in with Google.";
}

/**
 * The fallback for `sendEmailSignInLink`'s app link (an older email, or Android not handing the link to
 * the app). The Play app runs in Chrome, but Android opens the email's link in the default browser (Firefox,
 * Samsung Internet...), whose storage isn't the app's: signing in there leaves the app signed out.
 * An intent: link hands the same URL to the app instead, where the address it went to is remembered.
 * Only for links asked for in the Play app (source=play), on Android, in a browser that didn't send them.
 */
function playHandoff(href: string): string | null {
  if (!/Android/.test(navigator.userAgent)) return null;
  const url = new URL(href);
  if (url.searchParams.get("source") !== "play") return null;
  return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=https;package=${PLAY_PACKAGE};end`;
}

/**
 * Email-link sign-in: for parents and teens without a Google account (most often on iPhone).
 * `continueUrl` is where the link lands, which must be this /login page so it can finish the sign-in.
 */
export function EmailLinkSignIn({ continueUrl, startOpen = false }: { continueUrl: string; startOpen?: boolean }) {
  // Arriving from the emailed link? Then the address it went to ("" when another device sent it).
  // The login page renders only on the client (it's behind useSearchParams), so reading window here is safe.
  const [arrival] = useState<string | null>(() =>
    typeof window !== "undefined" && isEmailSignInLink(window.location.href) ? (rememberedSignInEmail() ?? "") : null
  );
  const [phase, setPhase] = useState<Phase>(() => {
    if (arrival === null) return { kind: "form" };
    // The Play app runs in Chrome (android/LauncherActivity.java), so in any other browser a Play
    // link is in the wrong place, even when that browser remembers the address from an earlier try
    const href = playHandoff(window.location.href);
    if (href && (arrival === "" || !/Chrome\//.test(navigator.userAgent))) return { kind: "handoff", href };
    return arrival === "" ? { kind: "confirm" } : { kind: "finishing" };
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [open, setOpen] = useState(arrival !== null);
  const playApp = usePlayApp();
  // A link sent to save a log started without an account (the login page's save mode) comes back with save=1
  const [saving] = useState(() => typeof window !== "undefined" && new URL(window.location.href).searchParams.get("save") === "1");
  // The Play review account signs in with a password (see REVIEW_EMAIL)
  const review = isReviewEmail(email);

  const finish = async (addr: string) => {
    try {
      await finishEmailSignIn(addr.trim(), window.location.href, saving);
      // The login page redirects once the auth state changes
    } catch (e) {
      setPhase({ kind: "error", message: errorMessage(e) });
      setOpen(true);
    }
  };

  // Opened on the device that asked for it: finish without asking for the address again
  // (not while offering the Play app hand-off: finishing here would use up the link)
  const finishing = phase.kind === "finishing";
  // A link works once, even when it fails (a save to an address that already has an account uses it
  // up), so a second run (React's dev double effects) would replace the real error with "already used"
  const finished = useRef(false);
  useEffect(() => {
    if (!arrival || !finishing || finished.current) return;
    finished.current = true;
    finishEmailSignIn(arrival, window.location.href, saving).catch((e) => {
      setPhase({ kind: "error", message: errorMessage(e) });
    });
  }, [arrival, finishing, saving]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phase.kind === "confirm") {
      setPhase({ kind: "finishing" });
      return finish(email);
    }
    if (review) {
      setPhase({ kind: "finishing" });
      try {
        await signInWithPassword(email, password);
        // The login page redirects once the auth state changes
      } catch (err) {
        setPhase({ kind: "error", message: errorMessage(err) });
      }
      return;
    }
    setPhase({ kind: "sending" });
    try {
      await sendEmailSignInLink(email.trim(), continueUrl, playApp);
      setPhase({ kind: "sent", email: email.trim() });
    } catch (err) {
      setPhase({ kind: "error", message: errorMessage(err) });
    }
  };

  if (phase.kind === "finishing") return <p className={muted}>Signing you in…</p>;

  if (phase.kind === "handoff") {
    return (
      <div className="w-full max-w-xs space-y-3 text-sm">
        <p>This link opened in your browser. Open it in the Drivetron app to sign in there.</p>
        <a href={phase.href} className={`${primaryBtn} block`}>
          Open in the Drivetron app
        </a>
        <button className="underline" onClick={() => setPhase(arrival ? { kind: "finishing" } : { kind: "confirm" })}>
          Sign in in this browser instead
        </button>
      </div>
    );
  }

  if (phase.kind === "sent") {
    return (
      <div className="w-full max-w-xs space-y-2 rounded-xl bg-emerald-50 p-4 text-left text-sm text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100" role="status">
        <p>
          <strong>Check your email.</strong> We sent a sign-in link to {phase.email}. Open it on this phone to sign in.
        </p>
        <p className="opacity-80">Not there? Check spam, or wait a minute. The link works once and expires in an hour.</p>
        <button className="underline" onClick={() => setPhase({ kind: "form" })}>
          Use a different address
        </button>
      </div>
    );
  }

  if (!open && !startOpen) {
    return (
      <button className="text-sm font-medium text-emerald-700 underline dark:text-emerald-400" onClick={() => setOpen(true)}>
        No Google account? Sign in with email
      </button>
    );
  }

  const confirming = phase.kind === "confirm";
  return (
    <form onSubmit={send} className="w-full max-w-xs space-y-2 text-left">
      <label htmlFor="signin-email" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
        {confirming ? "Confirm the email address the link was sent to" : "Email address"}
      </label>
      <input
        id="signin-email"
        type="email"
        required
        autoComplete="email"
        inputMode="email"
        className={input}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      {review && !confirming && (
        <>
          <label htmlFor="signin-password" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Password
          </label>
          <input
            id="signin-password"
            type="password"
            required
            autoComplete="current-password"
            className={input}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </>
      )}
      <button className={secondaryBtn} disabled={phase.kind === "sending"}>
        {confirming || review ? "Sign in" : phase.kind === "sending" ? "Sending…" : "Email me a sign-in link"}
      </button>
      {phase.kind === "error" && <p className="text-sm text-red-600">{phase.message}</p>}
      {!confirming && !review && <p className={muted}>No password: we email you a link that signs you in.</p>}
    </form>
  );
}
