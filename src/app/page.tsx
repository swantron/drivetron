import type { Metadata } from "next";
import Link from "next/link";
import { STATES_BY_NAME, holdText } from "@/states";
import { PLAY_LISTED, SITE_NAME, SITE_URL, socialMeta } from "@/lib/site";
import { FREE_HOURS_TEXT, PAYWALL_ON, PRICE_LABEL } from "@/lib/pricing";
import { formatMinutes } from "@/utils/progress";
import { PhonePreview } from "@/components/public/PhonePreview";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { LandingRedirect, SIGNED_IN_HINT_SCRIPT } from "@/components/public/LandingRedirect";
import { JOIN_HREF, PriceLine, SiteFooter, SiteHeader, START_HREF } from "@/components/public/SiteChrome";
import { PlayLink } from "@/components/public/PlayLink";

const title = "Drivetron — the supervised driving log the whole family shares";
const description =
  "Log your teen's supervised driving hours from any phone, iPhone or Android, in one shared log. Night hours are counted from sunset, and the printable log follows your state's rules.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/" },
  ...socialMeta(title, description, "/"),
  robots: { index: true, follow: true },
};

const features = [
  {
    title: "One log, every phone",
    body: "Parents and teen each use their own phone, iPhone or Android, and see the same log. Start a drive on one phone and stop it on another.",
  },
  {
    title: "Night hours counted for you",
    body: "Each drive is split into day and night minutes using sunset and sunrise where you drove.",
  },
  {
    title: "Hours a parent can sign for",
    body: "Teens time their own drives but can't type in past ones or stretch the times. Anything typed in or edited afterward is marked on the log.",
  },
  {
    title: "Ready for the license office",
    body: "Print the log or save it as a PDF, with totals and signature lines, to sign and bring with your state's form. Where your state has its own practice log, it's laid out the same way.",
  },
  {
    title: "Works without signal",
    body: "Install it to your home screen. Drives logged on a back road save on the phone and sync when you're back in coverage.",
  },
  {
    title: "Private by default",
    body: "Only people you approve can see your log. No ads, no tracking, and nothing is sold.",
  },
];

const steps = [
  "Create your log and pick your state.",
  "Invite the other parent and your teen. You approve each person.",
  "Tap Start drive when your teen gets behind the wheel, and Stop when you park.",
  "When the hours are done, print the log and sign your state's form.",
];

/**
 * Says what Drivetron is to search engines and AI assistants. A bare "drivetron" also names an
 * electric-scooter maker, and Gemini answered with the scooters first (2026-12-20); the site had no
 * structured data to tell the two apart. Kept to what the page itself says.
 */
const jsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    alternateName: ["Drivetron driving log", "drivetron.app"],
    url: `${SITE_URL}/`,
  },
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: SITE_NAME,
    alternateName: "Drivetron supervised driving log",
    url: `${SITE_URL}/`,
    description,
    applicationCategory: "EducationalApplication",
    operatingSystem: "Any (web browser); Android",
    browserRequirements: "Works in any current browser and installs to the home screen",
    audience: { "@type": "Audience", audienceType: "Parents of teen drivers with a learner's permit" },
    ...(PLAY_LISTED ? { sameAs: ["https://play.google.com/store/apps/details?id=app.drivetron"] } : {}),
    offers: PAYWALL_ON
      ? [
          { "@type": "Offer", name: `First ${FREE_HOURS_TEXT} per teen`, price: "0", priceCurrency: "USD" },
          { "@type": "Offer", name: "Unlock per teen, one-time, no subscription", price: PRICE_LABEL.replace("$", ""), priceCurrency: "USD" },
        ]
      : { "@type": "Offer", price: "0", priceCurrency: "USD" },
  },
];

export default function LandingPage() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SIGNED_IN_HINT_SCRIPT }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <LandingRedirect />
      <div className="dt-redirecting min-h-screen items-center justify-center">
        <LoadingSpinner />
      </div>
      <div className="dt-landing">
        <SiteHeader />
        <main className="mx-auto max-w-5xl px-4">
          <section className="grid items-center gap-10 py-10 sm:py-16 lg:grid-cols-[1fr_19rem]">
            <div>
              <h1 className="max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">
                The supervised driving log the whole family shares.
              </h1>
              <p className="mt-4 max-w-xl text-lg text-gray-600 dark:text-gray-400">
                Time your teen&apos;s practice drives from any phone, see the same log on every phone in the family, and print it
                when it&apos;s time for the license test.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={START_HREF} prefetch={false}
                  className="rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white shadow-sm active:bg-emerald-800"
                >
                  {PAYWALL_ON ? "Start your log free" : "Start your free log"}
                </Link>
                <a href="#how" className="rounded-xl border border-gray-300 px-5 py-3 font-medium dark:border-gray-700">
                  How it works
                </a>
              </div>
              <PriceLine className="mt-3" />
              <PlayLink className="mt-2" />
              <p className="mt-4 text-sm text-gray-600 dark:text-gray-400">
                Already invited? Open the link the other parent sent you, or{" "}
                <Link href={JOIN_HREF} prefetch={false} className="font-medium text-emerald-700 underline dark:text-emerald-400">
                  join with a code
                </Link>
                . Each family shares one log.
              </p>
            </div>
            <PhonePreview />
          </section>

          <section aria-labelledby="features" className="py-6">
            <h2 id="features" className="sr-only">
              Features
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((f) => (
                <li key={f.title} className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
                  <h3 className="font-semibold">{f.title}</h3>
                  <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{f.body}</p>
                </li>
              ))}
            </ul>
          </section>

          <section id="how" aria-labelledby="how-title" className="scroll-mt-4 py-10">
            <h2 id="how-title" className="text-2xl font-bold">
              How it works
            </h2>
            <ol className="mt-4 grid gap-3 sm:grid-cols-2">
              {steps.map((s, i) => (
                <li key={s} className="flex gap-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-sm font-bold text-white">
                    {i + 1}
                  </span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="states-title" className="py-6">
            <h2 id="states-title" className="text-2xl font-bold">
              Built around your state&apos;s rules
            </h2>
            {/* Compact: two columns on a phone, so 49 states don't become a 4,000-pixel scroll */}
            <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {STATES_BY_NAME.map((s) => (
                <li key={s.code}>
                  <Link
                    href={`/${s.slug}`}
                    className="block h-full rounded-xl border border-gray-200 bg-white px-3 py-2 hover:border-emerald-700 dark:border-gray-800 dark:bg-gray-900"
                  >
                    <span className="block text-sm font-semibold">{s.name}</span>
                    <span className="block text-xs text-gray-600 dark:text-gray-400">
                      {s.noHours ? "No hours required" : formatMinutes(s.totalMinutes)}
                      {s.nightMinutes ? ` · ${formatMinutes(s.nightMinutes)} night` : ""}
                      {s.noPermit ? " · no permit" : ` · hold ${holdText(s)}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">
              <Link href="/driving-hours-by-state" className="font-medium text-emerald-700 underline dark:text-emerald-400">
                Compare every state&apos;s hours
              </Link>
              : night, bad-weather and daily limits, side by side.
            </p>
          </section>

          <section className="mt-6 rounded-2xl bg-emerald-50 p-6 dark:bg-emerald-950">
            <h2 className="text-xl font-bold">Free to start</h2>
            <p className="mt-1 text-gray-700 dark:text-gray-300">
              Set up your family&apos;s log in a couple of minutes, with no sign-up. Save it to a Google account or an
              email address whenever you&apos;re ready.
              {PAYWALL_ON && (
                <>
                  {" "}
                  The first {FREE_HOURS_TEXT} for each teen are free; after that it&apos;s a one-time {PRICE_LABEL} per
                  teen for the rest of their log. No subscription, no ads.
                </>
              )}
            </p>
            <Link
              href={START_HREF} prefetch={false}
              className="mt-4 inline-block rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white shadow-sm active:bg-emerald-800"
            >
              {PAYWALL_ON ? "Start your log free" : "Start your free log"}
            </Link>
          </section>
        </main>
        <SiteFooter />
      </div>
    </>
  );
}
