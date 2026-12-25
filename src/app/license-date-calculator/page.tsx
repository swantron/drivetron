import type { Metadata } from "next";
import Link from "next/link";
import { STATES_BY_NAME, holdDays, type StateRules } from "@/states";
import { socialMeta } from "@/lib/site";
import { PAYWALL_ON } from "@/lib/pricing";
import { PriceLine, SiteFooter, SiteHeader, START_HREF } from "@/components/public/SiteChrome";
import { LicenseDateCalculator } from "@/components/public/LicenseDateCalculator";
import { calcRules } from "@/utils/licenseDate";

/** "When can my teen get their license?", for every state, from the same rules data as the state pages. */

const PATH = "/license-date-calculator";
/**
 * States grouped by how long the permit is held, for the "if I got my permit in March, when can I get my
 * license?" searches: most hold it about 6 months (6 months, or 180 days), some 9 or 12.
 */
const HOLDS: { months: number; states: StateRules[] }[] = [6, 9, 12].map((months) => ({
  months,
  states: STATES_BY_NAME.filter((s) => !s.noPermit && Math.abs(holdDays(s) - months * 30.44) <= 10),
}));
const otherHolds = STATES_BY_NAME.filter((s) => !s.noPermit && !HOLDS.some((h) => h.states.includes(s)));
const noPermit = STATES_BY_NAME.filter((s) => s.noPermit);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const after = (m: number, months: number) => `${MONTHS[(m + months) % 12]}${m + months >= 12 ? " next year" : ""}`;
const names = (ss: StateRules[]) => (ss.length <= 1 ? (ss[0]?.name ?? "") : `${ss.slice(0, -1).map((s) => s.name).join(", ")} and ${ss.at(-1)!.name}`);

// Searchers phrase it as the teen ("if I got my permit in March when can I get my license"), so the title does too
const TITLE = "Got my permit: when can I get my license? Date calculator by state | Drivetron";
// The description used to answer the question itself ("March? September at the earliest"), and Google
// showed it as the snippet: 407 impressions at position 6 and no clicks (week to 2026-12-18). It now
// says what only the page can give: the date for your state and your permit date.
const DESCRIPTION = `Pick your state and the date you got your permit to see the earliest day you can get your license, counting the permit hold and the supervised hours. All 50 states and DC.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  ...socialMeta(TITLE, DESCRIPTION, PATH),
  robots: { index: true, follow: true },
};

export default function LicenseDateCalculatorPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4">
        <nav className="text-sm text-gray-600 dark:text-gray-400">
          <Link href="/" className="underline">
            Drivetron
          </Link>{" "}
          › License date calculator
        </nav>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">When can my teen get their driver&apos;s license?</h1>
        <p className="mt-3 text-lg text-gray-600 dark:text-gray-400">
          Two things decide it in most states: how long the learner&apos;s permit has to be held, and when the supervised driving hours are done.
          Whichever comes later is the earliest your teen can move to the next license.
        </p>

        <div className="mt-6">
          <LicenseDateCalculator states={STATES_BY_NAME.map(calcRules)} />
        </div>

        <section className="mt-10">
          <h2 className="text-2xl font-bold">If you got your permit in March, when can you get your license?</h2>
          <p className="mt-2 text-gray-700 dark:text-gray-300">
            In most states, about six months later: September. The earliest month by how long your state has the permit held, if the
            supervised hours are done by then (the calculator above checks both):
          </p>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-gray-200 dark:border-gray-800">
            <table className="w-full min-w-[28rem] border-collapse bg-white text-left text-sm dark:bg-gray-900">
              <thead className="bg-gray-50 dark:bg-gray-950">
                <tr>
                  <th scope="col" className="px-3 py-2">Permit issued in</th>
                  {HOLDS.map((h) => (
                    <th key={h.months} scope="col" className="px-3 py-2">
                      {h.months}-month hold
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MONTHS.map((month, m) => (
                  <tr key={month} className="border-t border-gray-200 dark:border-gray-800">
                    <th scope="row" className="px-3 py-1.5 font-semibold">
                      {month}
                    </th>
                    {HOLDS.map((h) => (
                      <td key={h.months} className="px-3 py-1.5">
                        {after(m, h.months)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-4 space-y-2 text-sm text-gray-700 dark:text-gray-300">
            {HOLDS.map((h) => (
              <li key={h.months}>
                <span className="font-semibold">{h.months} months:</span> {names(h.states)}.
              </li>
            ))}
            {otherHolds.length > 0 && (
              <li>
                <span className="font-semibold">Other:</span>{" "}
                {otherHolds.map((s) => `${s.name} (${holdDays(s)} days)`).join(", ")}.
              </li>
            )}
            {noPermit.length > 0 && (
              <li>
                <span className="font-semibold">No learner&apos;s permit:</span> {names(noPermit)}.
              </li>
            )}
          </ul>
          <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">
            Some states count the hold in days (180 days rather than 6 months), so the date can land a few days earlier or later in the month.
            Minimum ages also apply.
          </p>
        </section>

        <section className="mt-10 space-y-3 text-gray-700 dark:text-gray-300">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">How it&apos;s figured</h2>
          <p>
            The hold period runs from the date the permit was issued: six months in many states, a year in others, and in a few a set number
            of days. The hours are counted from today at the pace you enter, since practice before the permit doesn&apos;t count. Each
            state&apos;s figures come from its own DMV pages, statutes and forms, listed on its page.
          </p>
          <p>
            It doesn&apos;t check minimum ages, driver&apos;s education, or the knowledge and road tests, which vary by state and by age. Each
            state&apos;s page has its steps. Requirements change, so confirm with the state before your teen applies.
          </p>
        </section>

        <section className="mt-8 rounded-2xl bg-emerald-50 p-6 dark:bg-emerald-950">
          <h2 className="text-xl font-bold">Let the date update itself</h2>
          <p className="mt-2 text-gray-700 dark:text-gray-300">
            Drivetron times each practice drive, counts night minutes from sunset and sunrise where you drove, and projects the test-ready date from
            your actual pace. One log shared by both parents and your teen.
          </p>
          <Link
            href={START_HREF} prefetch={false}
            className="mt-4 inline-block rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white shadow-sm active:bg-emerald-800"
          >
            {PAYWALL_ON ? "Start your log free" : "Start your free log"}
          </Link>
          <PriceLine className="mt-2" />
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-bold">Rules by state</h2>
          <ul className="mt-3 columns-2 gap-x-6 text-sm sm:columns-3">
            {STATES_BY_NAME.map((s) => (
              <li key={s.code} className="mb-1 break-inside-avoid">
                <Link href={`/${s.slug}`} className="text-emerald-700 underline dark:text-emerald-400">
                  {s.name}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-gray-600 dark:text-gray-400">
            Or <Link href="/driving-hours-by-state" className="underline">compare every state&apos;s hours side by side</Link>.
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
