import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FORM_STATES, STATES, aState, countLimitText, formSlug, formTitle, getStateBySlug, holdText, nightRangeText, requirementText, upperFirst } from "@/states";
import type { StateRules } from "@/states";
import { socialMeta } from "@/lib/site";
import { PAYWALL_ON } from "@/lib/pricing";
import { PriceLine, SiteFooter, SiteHeader, startHref } from "@/components/public/SiteChrome";
import { EXAMPLE_ROWS, LogSheet } from "@/components/public/LogSheet";
import { Questions } from "@/components/public/Questions";
import { SheetDownload } from "@/components/public/SheetDownload";
import { SHEET_IMAGE_SIZE, sheetImage } from "@/lib/sheet";

/**
 * A free blank log per state, for parents searching "printable <state> driving log". The sheet is the
 * same shape as the app's printed log, with the state's figures on it, so a family that later moves to
 * the app gets the filled-in version of what they were keeping by hand.
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return STATES.map((s) => ({ state: s.slug }));
}

type Props = { params: Promise<{ state: string }> };

const path = (s: StateRules) => `/${s.slug}/printable-log`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = getStateBySlug((await params).state);
  if (!s) return {};
  // Name the state's form, unless it's a log of its own that this sheet doesn't match (Texas's
  // DES150N, North Carolina's DL-4A), so the title doesn't promise a stand-in for it
  const form = s.formName && (s.practiceLog || !/log/i.test(s.certification?.label ?? "")) ? ` for ${s.formName}` : "";
  // "log sheet" is how people search for it ("driving log sheet mn", "kentucky driver log sheet"), and they
  // name the hours and the agency ("ohio 50 hour driving log", "mva driving log", "indiana bmv driving log",
  // from Search Console 2026-12-27), so the title leads with those; the night hours are in the description
  const agency = s.agency && !form.includes(s.agency) ? ` ${s.agency}` : "";
  const hours = s.totalMinutes % 60 === 0 ? `${s.totalMinutes / 60}-hour ` : "";
  const title = s.noHours
    ? `Free printable ${s.name}${agency} practice driving log sheet (PDF) | Drivetron`
    : `${s.name}${agency} ${hours}driving log sheet${form}: free printable PDF | Drivetron`;
  // People also search for one "filled out", so the page shows an example and the description says so
  const description = s.noHours
    ? `A free blank practice driving log sheet for ${s.name} teen drivers: date, times, conditions, total and night time, supervisor initials and signatures, with an example filled out. ${s.name} sets no hour requirement, so it's your own record.`
    : form
    ? `A free blank driving log sheet to fill in ${s.name}'s ${formTitle(s)} from, with ${s.name}'s ${requirementText(s)} printed on it: date, times, conditions, total and night time, supervisor initials and signatures. With an example filled out.`
    : `A free blank supervised driving log sheet for ${s.name}, with ${s.name}'s ${requirementText(s)} printed on it: date, times, conditions, total and night time, supervisor initials and signatures. With an example filled out.`;
  const image = { url: sheetImage(s.slug), ...SHEET_IMAGE_SIZE, alt: `Blank ${s.name} driving log sheet` };
  return { title, description, alternates: { canonical: path(s) }, ...socialMeta(title, description, path(s), image), robots: { index: true, follow: true } };
}

export default async function PrintableLogPage({ params }: Props) {
  const s = getStateBySlug((await params).state);
  if (!s) notFound();
  // Pennsylvania and Alaska count bad-weather driving, so the sheet needs somewhere to mark it
  const weatherColumn = !!(s.weatherMinutes || s.challengingMinutes);
  const limit = countLimitText(s);
  // People search for "60 hour driving log filled out"
  const hours = !s.noHours && s.totalMinutes % 60 === 0 ? `${s.totalMinutes / 60}-hour ` : "";
  // Massachusetts and Mississippi need no night hours; a state with no hours at all still gets one, as a record
  const nightColumn = s.nightMinutes > 0 || !!s.noHours;
  // The blank sheet and the filled-out example below it are the same sheet
  const sheet = {
    subtitle: (
      <>
        {s.noHours ? "No set number of supervised hours required" : `Required: ${requirementText(s)}`}
        {s.noPermit ? null : `. Hold the ${s.permitName} at least ${holdText(s)}.`}
      </>
    ),
    fields: ["Teen driver", "Date of birth", s.noPermit ? "Started practicing" : `${upperFirst(s.permitName)} issued`],
    weatherColumn,
    nightColumn,
    notes: (
      <>
        {nightColumn && <>Night = {nightRangeText(s)}. </>}
        {limit && <>Only up to {limit} counts toward the hours. </>}
        {weatherColumn && <>Mark bad weather (rain, snow, fog, ice). </>}
        Supervisor: {s.supervisor}.
      </>
    ),
  };

  return (
    <>
      <div className="print:hidden">
        <SiteHeader />
      </div>
      <main className="mx-auto max-w-3xl px-4 print:max-w-none print:px-0">
        <div className="print:hidden">
          <nav className="text-sm text-gray-600 dark:text-gray-400">
            <Link href="/" className="underline">
              Drivetron
            </Link>{" "}
            ›{" "}
            <Link href={`/${s.slug}`} className="underline">
              {s.name}
            </Link>{" "}
            › Printable log
          </nav>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Printable {s.name} driving log sheet</h1>
          <p className="mt-3 text-lg text-gray-600 dark:text-gray-400">
            A free blank log to print and keep in the glovebox.{" "}
            {s.noHours
              ? `${s.name} doesn't require a set number of supervised hours, so this is your family's own record of what your teen has practiced.`
              : `It has ${s.name}'s requirement on it (${requirementText(s)}) and a night column, so you can add up the hours a parent certifies.`}{" "}
            Print as many sheets as you need.
          </p>
          {s.practiceLog && (
            <p className="mt-3 text-gray-700 dark:text-gray-300">
              {s.name} also publishes{" "}
              <a href={s.practiceLog.url} className="text-emerald-700 underline dark:text-emerald-400" target="_blank" rel="noreferrer">
                its own practice log
              </a>
              . If the state asks to see a log, bring that one.
            </p>
          )}
          {s.certification && (
            <p className="mt-3 text-gray-700 dark:text-gray-300">
              When the hours are done, a parent or guardian signs{" "}
              <a href={s.certification.url} className="text-emerald-700 underline dark:text-emerald-400" target="_blank" rel="noreferrer">
                {s.certification.label}
              </a>
              . This log is the record behind it.
              {FORM_STATES.includes(s) && (
                <>
                  {" "}
                  See{" "}
                  <Link href={`/${s.slug}/${formSlug(s)}`} className="text-emerald-700 underline dark:text-emerald-400">
                    how to fill in {s.formName}
                  </Link>
                  .
                </>
              )}
            </p>
          )}
          <SheetDownload slug={s.slug} name={`${s.name} driving log`} />
          {/* Most visitors print and leave; the full pitch is below the sheet, so name the alternative before it */}
          <p className="mt-4 text-gray-700 dark:text-gray-300">
            Rather not fill it in by hand?{" "}
            <Link href={startHref(s.slug)} prefetch={false} className="font-semibold text-emerald-700 underline dark:text-emerald-400">
              Drivetron keeps this log on your phone
            </Link>
            , adds up the {s.noHours ? "hours" : "totals"}, and prints it filled in.
          </p>
        </div>

        {/* The sheet: paper on screen too, whatever the theme */}
        <article className="mt-6 overflow-x-auto rounded-2xl border border-gray-300 bg-white p-4 text-black shadow-sm sm:p-6 print:mt-0 print:overflow-visible print:rounded-none print:border-0 print:p-0 print:shadow-none">
          <LogSheet
            {...sheet}
            slug={s.slug}
            title={`${s.name} Practice Driving Log`}
            footer={<>Blank log from drivetron.app{path(s)}. Not an official {s.name} form; confirm requirements with the state.</>}
          />
        </article>

        {/* For the "driving log filled out" searches: the same sheet with a few drives on it */}
        <section className="mt-10 print:hidden">
          <h2 className="text-2xl font-bold">Example: {aState(s.name)} {hours}driving log filled out</h2>
          <p className="mt-2 text-gray-700 dark:text-gray-300">
            Fill in a row after every drive, with the total time and {nightColumn ? "how much of it was after dark" : "what you practiced"}, and
            have the supervising adult initial it. Add up each page at the bottom and carry the running total to the next.
            {s.noHours ? null : <> When it reaches {requirementText(s)}, the totals go on {s.name}&apos;s certification{s.formName ? ` (${s.formName})` : ""}.</>}
          </p>
          <div className="mt-3 overflow-x-auto rounded-2xl border border-gray-300 bg-white p-4 text-black shadow-sm sm:p-6">
            <LogSheet {...sheet} title={`${s.name} Practice Driving Log (example)`} footer="Example only, not anyone's real drives." example={EXAMPLE_ROWS} />
          </div>
        </section>

        <Questions items={(s.questions ?? []).filter((x) => x.on === "log")} className="mt-10 print:hidden" />

        <section className="mt-10 rounded-2xl bg-emerald-50 p-6 print:hidden dark:bg-emerald-950">
          <h2 className="text-xl font-bold">Rather not add it up by hand?</h2>
          <p className="mt-2 text-gray-700 dark:text-gray-300">
            Drivetron is this log on your phone. Tap Start and Stop and it fills in the row, splits the night minutes using sunset and sunrise where
            you drove, and keeps the running total{s.noHours ? "" : ` against ${s.name}'s ${requirementText(s)}`}. Both parents and your teen share
            one log, and it prints filled in, ready to sign.
          </p>
          <Link
            href={startHref(s.slug)} prefetch={false}
            className="mt-4 inline-block rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white shadow-sm active:bg-emerald-800"
          >
            {PAYWALL_ON ? `Start your ${s.name} log free` : `Start your free ${s.name} log`}
          </Link>
          <PriceLine className="mt-2" />
          <p className="mt-4 text-sm text-gray-600 dark:text-gray-400">
            More on{" "}
            <Link href={`/${s.slug}`} className="underline">
              {s.name}&apos;s rules and official forms
            </Link>
            , or{" "}
            <Link href="/printable-driving-log" className="underline">
              printable logs for every state
            </Link>
            .
          </p>
        </section>
      </main>
      <div className="print:hidden">
        <SiteFooter />
      </div>
    </>
  );
}
