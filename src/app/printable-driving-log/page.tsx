import type { Metadata } from "next";
import Link from "next/link";
import { STATES_BY_NAME, requirementText } from "@/states";
import { SITE_URL, socialMeta } from "@/lib/site";
import { PAYWALL_ON } from "@/lib/pricing";
import { PriceLine, SiteFooter, SiteHeader, START_HREF } from "@/components/public/SiteChrome";
import { PrintButton } from "@/components/public/PrintButton";
import { LogSheet, type ExampleRow } from "@/components/public/LogSheet";

/**
 * The any-state blank log, for the searches that don't name a state ("driving log sheet", "50 hour
 * driving log printable", "40 hour driving log filled out"), which otherwise land on whichever state's
 * sheet Google picks. Links every state's own sheet, and shows a filled-in example.
 */

const PATH = "/printable-driving-log";
const TITLE = "Free printable driving log sheet for teen drivers, any state | Drivetron";
const withHours = STATES_BY_NAME.filter((s) => !s.noHours);
const hourCounts = [...new Set(withHours.map((s) => s.totalMinutes / 60))].sort((a, b) => a - b);
const DESCRIPTION = `A free blank supervised driving log sheet to print: date, times, conditions, total and night time, supervisor initials and signatures. Works for any state's ${hourCounts[0]} to ${hourCounts.at(-1)} hours, with an example filled out and a sheet for each state.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  ...socialMeta(TITLE, DESCRIPTION, PATH),
  robots: { index: true, follow: true },
};

/** An illustration of a kept sheet, not anyone's real drives */
const EXAMPLE: ExampleRow[] = [
  { date: "3/2", start: "4:10 pm", end: "5:05 pm", notes: "Parking lot, quiet streets: turns, stops", total: "0:55", night: "0:00", initials: "K.M." },
  { date: "3/4", start: "6:30 pm", end: "7:40 pm", notes: "Two-lane roads after dark, headlights", total: "1:10", night: "0:55", initials: "K.M." },
  { date: "3/7", start: "9:00 am", end: "10:15 am", notes: "Highway: merging, lane changes", total: "1:15", night: "0:00", initials: "D.M." },
  { date: "3/9", start: "5:20 pm", end: "5:50 pm", notes: "Rain: following distance, wipers", total: "0:30", night: "0:00", initials: "K.M." },
  { date: "3/12", start: "8:00 pm", end: "9:00 pm", notes: "Night, city streets, parallel parking", total: "1:00", night: "1:00", initials: "D.M." },
];

const ownLog = STATES_BY_NAME.filter((s) => s.practiceLog);
const listNames = (names: string[]) => (names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

const FAQ = [
  {
    q: "How many hours does a teen need to log?",
    a: `It depends on the state: from ${hourCounts[0]} to ${hourCounts.at(-1)} hours of supervised driving, most with some at night. ${listNames(STATES_BY_NAME.filter((s) => s.noHours).map((s) => s.name))} set no number. Each state's sheet below has its own requirement printed on it.`,
  },
  {
    q: "What counts as night driving?",
    a: "Usually sunset to sunrise. A few states narrow it (California counts from half an hour after sunset) or widen it, and each state's sheet prints its own definition. Write down the minutes after dark on each drive, not just whether it was at night.",
  },
  {
    q: "Can I hand in this log instead of my state's form?",
    a: `No. When the hours are done, a parent signs the state's own certification or affidavit, and this sheet is the record behind it. ${listNames(ownLog.map((s) => s.name))} also publish a practice log of their own; if your state asks to see a log, bring that one.`,
  },
];

export default function PrintableDrivingLogPage() {
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Drivetron", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Printable driving log", item: `${SITE_URL}${PATH}` },
      ],
    },
  ];

  return (
    <>
      <div className="print:hidden">
        <SiteHeader />
      </div>
      <main className="mx-auto max-w-3xl px-4 print:max-w-none print:px-0">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <div className="print:hidden">
          <nav className="text-sm text-gray-600 dark:text-gray-400">
            <Link href="/" className="underline">
              Drivetron
            </Link>{" "}
            › Printable driving log
          </nav>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Printable driving log sheet</h1>
          <p className="mt-3 text-lg text-gray-600 dark:text-gray-400">
            A free blank log for a teen&apos;s supervised practice driving, whatever your state requires (from{" "}
            {hourCounts[0]} to {hourCounts.at(-1)} hours). Print as many sheets as you need and keep them in the glovebox. For a sheet with your state&apos;s
            requirement and night rule already on it, pick your state below.
          </p>
          <PrintButton className="mt-5 rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white shadow-sm active:bg-emerald-800">
            Print / Save as PDF
          </PrintButton>
          <p className="mt-4 text-gray-700 dark:text-gray-300">
            Rather not fill it in by hand?{" "}
            <Link href={START_HREF} prefetch={false} className="font-semibold text-emerald-700 underline dark:text-emerald-400">
              Drivetron keeps this log on your phone
            </Link>
            , adds up the totals, and prints it filled in.
          </p>
        </div>

        <article className="mt-6 overflow-x-auto rounded-2xl border border-gray-300 bg-white p-4 text-black shadow-sm sm:p-6 print:mt-0 print:overflow-visible print:rounded-none print:border-0 print:p-0 print:shadow-none">
          <LogSheet
            title="Practice Driving Log"
            subtitle="Required: ______ hours, ______ of them at night"
            fields={["Teen driver", "State", "Permit issued"]}
            notes="Night: as your state defines it, usually sunset to sunrise. Supervisor: a licensed adult your state allows, usually a parent or guardian."
            footer={<>Blank log from drivetron.app{PATH}. Not an official state form; confirm requirements with your state.</>}
          />
        </article>

        <div className="print:hidden">
          <section className="mt-10">
            <h2 className="text-2xl font-bold">Your state&apos;s driving log sheet</h2>
            <p className="mt-2 text-gray-700 dark:text-gray-300">Each one has the state&apos;s hours, night rule and permit hold printed on it.</p>
            <ul className="mt-4 grid grid-cols-1 gap-x-6 text-sm sm:grid-cols-2">
              {STATES_BY_NAME.map((s) => (
                <li key={s.code} className="flex justify-between gap-3 border-b border-gray-200 py-1.5 dark:border-gray-800">
                  <Link href={`/${s.slug}/printable-log`} className="text-emerald-700 underline dark:text-emerald-400">
                    {s.name} driving log
                  </Link>
                  <span className="text-right text-gray-600 dark:text-gray-400">{s.noHours ? "no hours required" : requirementText(s)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-10">
            <h2 className="text-2xl font-bold">How to fill in a driving log</h2>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-gray-700 dark:text-gray-300">
              <li>Fill in a row after every drive: the date, when you started and stopped, and what you practiced.</li>
              <li>Write the total time, and how much of it was after dark, in hours and minutes.</li>
              <li>The supervising adult initials the row.</li>
              <li>At the bottom of each sheet, add up the page and carry the running total forward.</li>
              <li>When the total reaches your state&apos;s requirement, a parent signs the state&apos;s certification form.</li>
            </ol>
            <p className="mt-4 text-gray-700 dark:text-gray-300">Here&apos;s an example of a sheet filled out:</p>
            <div className="mt-3 overflow-x-auto rounded-2xl border border-gray-300 bg-white p-4 text-black shadow-sm sm:p-6">
              <LogSheet
                title="Practice Driving Log (example)"
                subtitle="Required: 50 hours, 10 of them at night"
                fields={["Teen driver", "State", "Permit issued"]}
                notes="Night time is the part of each drive after sunset."
                footer="Example only."
                example={EXAMPLE}
              />
            </div>
          </section>

          <section className="mt-10 rounded-2xl bg-emerald-50 p-6 dark:bg-emerald-950">
            <h2 className="text-xl font-bold">Rather not add it up by hand?</h2>
            <p className="mt-2 text-gray-700 dark:text-gray-300">
              Drivetron is this log on your phone. Tap Start and Stop and it fills in the row, splits the night minutes using sunset and sunrise
              where you drove, and keeps the running total against your state&apos;s requirement. Both parents and your teen share one log, and it
              prints filled in, ready to sign.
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
            <h2 className="text-2xl font-bold">Common questions</h2>
            <dl className="mt-4 space-y-5">
              {FAQ.map(({ q, a }) => (
                <div key={q}>
                  <dt className="font-semibold">{q}</dt>
                  <dd className="mt-1 text-gray-700 dark:text-gray-300">{a}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-6 text-sm text-gray-600 dark:text-gray-400">
              See also{" "}
              <Link href="/driving-hours-by-state" className="underline">
                every state&apos;s hours compared
              </Link>{" "}
              and the{" "}
              <Link href="/license-date-calculator" className="underline">
                license date calculator
              </Link>
              . Drivetron isn&apos;t affiliated with any state government or motor vehicle agency.
            </p>
          </section>
        </div>
      </main>
      <div className="print:hidden">
        <SiteFooter />
      </div>
    </>
  );
}
