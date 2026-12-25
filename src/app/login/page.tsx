"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { LoginButton } from "@/components/auth/LoginButton";
import { EmailLinkSignIn } from "@/components/auth/EmailLinkSignIn";
import { muted, primaryBtn } from "@/components/ui/styles";
import { startWithoutAccount } from "@/lib/firebase/auth";
import { useToast } from "@/components/ui/Toast";
import { safeNext } from "@/utils/safeNext";
import { useAndroidWebView, usePlayApp } from "@/lib/platform";
import { FREE_HOURS_TEXT, PAYWALL_ON, PRICE_LABEL } from "@/lib/pricing";
import dynamic from "next/dynamic";

// Emulator builds only. The inlined env check folds to false in production, so the QA list (and its
// fake addresses) never reaches the production bundle.
const QaSignIn =
  process.env.NEXT_PUBLIC_FIREBASE_EMULATORS === "1"
    ? dynamic(() => import("@/components/auth/QaSignIn").then((m) => m.QaSignIn), { ssr: false })
    : () => null;

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}

function Login() {
  const { user, loading, anonymous } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"), typeof window === "undefined" ? undefined : window.location.origin);
  // "/" is the public landing page; after signing in, the app lives at /home
  const dest = next === "/" ? "/home" : next;
  // Saving a log started without an account (SaveLog.tsx): stay here while anonymous, so Google or the
  // emailed link can be linked to the same account; once it's linked, go back
  const saving = params.get("save") === "1" && anonymous;

  useEffect(() => {
    if (!loading && user && !saving) router.replace(dest);
  }, [user, loading, saving, router, dest]);

  const intent = useIntent(dest);
  const playApp = usePlayApp();
  const webView = useAndroidWebView();
  const { showToast } = useToast();
  const [starting, setStarting] = useState(false);
  // Starting a log, not signed in: it can begin right away, with an anonymous account saved later.
  // Not for joining a family, whose owner needs to see who's asking.
  const offerStartNow = !!intent?.starting && !user;
  const startNow = async () => {
    setStarting(true);
    try {
      await startWithoutAccount();
      // The redirect above runs once the auth state changes
    } catch (e) {
      console.error("Anonymous start failed:", e);
      showToast("That didn't work. Check your connection, or sign in instead.", "error");
      setStarting(false);
    }
  };

  // Until auth has restored, an unsaved log's anonymous user isn't known yet: rendering the sign-in form
  // now and the save form a moment later would finish a returning save link twice
  if (loading) return <main className="min-h-screen" />;

  if (saving) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon.svg" alt="" className="h-20 w-20" />
        <div>
          <h1 className="text-3xl font-bold text-balance">Save your log</h1>
          <p className="mt-2 text-gray-600 dark:text-gray-400">
            Sign in with Google or email. Everything logged so far stays as it is, now kept in your account and on any phone you
            sign in on.
          </p>
        </div>
        {!webView && <LoginButton />}
        <EmailLinkSignIn
          continueUrl={
            typeof window === "undefined"
              ? ""
              : `${window.location.origin}/login?save=1&next=${encodeURIComponent(dest)}${playApp ? "&source=play" : ""}`
          }
          startOpen={webView}
        />
        <p className={`${muted} max-w-xs`}>
          By signing in you agree to the{" "}
          <Link href="/terms" className="underline">
            terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline">
            privacy policy
          </Link>
          .
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon.svg" alt="" className="h-20 w-20" />
      <div>
        <h1 className="text-3xl font-bold text-balance">{intent?.title ?? "Drivetron"}</h1>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          {intent?.detail ?? "Log your teen’s supervised driving hours, day and night, from any phone, shared with the whole family."}
        </p>
        {/* Not in the Play app: Play's payments policy (src/lib/platform.ts) */}
        {intent?.starting && PAYWALL_ON && !playApp && (
          <p className={`${muted} mt-2`}>
            First {FREE_HOURS_TEXT} free, then {PRICE_LABEL} once per teen. No subscription.
          </p>
        )}
      </div>
      {offerStartNow && (
        <div className="w-full max-w-xs space-y-2">
          <button type="button" className={`${primaryBtn} w-full disabled:opacity-60`} onClick={startNow} disabled={starting}>
            {starting ? "Starting…" : "Start now, sign in later"}
          </button>
          <p className={muted}>No account needed to try it. Save the log to Google or email whenever you&apos;re ready.</p>
          <p className={`${muted} pt-2`}>Or sign in now:</p>
        </div>
      )}
      {/* Google blocks its sign-in in a WebView (the Play app on a phone without Chrome) */}
      {!webView && <LoginButton />}
      {/* The link comes back here with the same `next`, so it lands where Google sign-in would */}
      <EmailLinkSignIn
        continueUrl={
          typeof window === "undefined"
            ? ""
            : // Asked for in the Play app: the link opens the app afresh (a new session), so it carries
              // source=play to keep the Play app's rules (no Stripe price or checkout) after sign-in
              `${window.location.origin}/login?next=${encodeURIComponent(dest)}${playApp ? "&source=play" : ""}`
        }
        startOpen={webView}
      />
      <QaSignIn />
      <p className={`${muted} max-w-xs`}>
        Built around each state&apos;s teen driver rules. Not affiliated with any state government or motor vehicle agency.{" "}
        By {offerStartNow ? "starting a log or signing in" : "signing in"} you agree to the{" "}
        <Link href="/terms" className="underline">
          terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline">
          privacy policy
        </Link>
        .{" "}
        <Link href="/about" className="underline">
          About
        </Link>
      </p>
    </main>
  );
}

/**
 * What the person just decided to do on the page before, so sign-in reads as the next step rather
 * than a bare door: start a log (for a state, from its page), or join one. The state list loads only
 * when a state is named, so the login bundle doesn't carry every state's rules.
 */
function useIntent(dest: string): { title: string; detail: string; starting: boolean } | null {
  const url = new URL(dest, "https://drivetron.app");
  const setup = url.pathname === "/setup";
  // An invite link carries the code (/setup?code=…); "Join with a code" carries join=1
  const join = setup && (url.searchParams.has("join") || url.searchParams.has("code"));
  const slug = setup && !join ? url.searchParams.get("state") : null;
  const [state, setState] = useState<{ slug: string; name: string; requirement: string | null } | null>(null);
  useEffect(() => {
    if (!slug) return;
    let live = true;
    import("@/states").then(({ getStateBySlug, requirementText }) => {
      const r = getStateBySlug(slug);
      if (live && r) setState({ slug, name: r.name, requirement: r.noHours ? null : requirementText(r) });
    });
    return () => {
      live = false;
    };
  }, [slug]);

  if (!setup) return null;
  if (join) return { title: "Join your family’s log", detail: "Sign in to join the log your family already shares.", starting: false };
  const s = state && state.slug === slug ? state : null;
  return {
    title: s ? `Start your ${s.name} log` : "Start your family’s log",
    detail: s?.requirement
      ? `Track the ${s.requirement}, with every drive shared by both parents and your teen.`
      : "Both parents and your teen share one log, on any phone.",
    starting: true,
  };
}
