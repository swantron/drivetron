import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FORM_STATES, STATES, countLimitText, formSlug, formTitle, getStateBySlug, holdText, hoursText, requirementText, sourceLinks } from "@/states";
import type { StateRules } from "@/states/types";
import { socialMeta } from "@/lib/site";
import { PAYWALL_ON } from "@/lib/pricing";
import { formatMinutes } from "@/utils/progress";
import { PriceLine, SiteFooter, SiteHeader, startHref } from "@/components/public/SiteChrome";
import { PlayLink } from "@/components/public/PlayLink";
import { LicenseDateCalculator } from "@/components/public/LicenseDateCalculator";
import { calcRules } from "@/utils/licenseDate";

/** One public page per supported state, generated from its entry in src/states. */
export const dynamicParams = false;

export function generateStaticParams() {
  return STATES.map((s) => ({ state: s.slug }));
}

type Props = { params: Promise<{ state: string }> };

/** The stage people search for by name (`nextLicense`), with its title minus the "Step 2: " prefix. */
function nextLicenseStage(s: StateRules) {
  const stage = s.nextLicense && s.stages[s.nextLicense.stage];
  return stage ? { ...stage, title: stage.title.replace(/^Step \d+:\s*/, "") } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = getStateBySlug((await params).state);
  if (!s) return {};
  const hours = requirementText(s);
  // States with no hours requirement: people still search "Arkansas supervised driving hours", so answer it
  if (s.noHours) {
    const title = `${s.name} supervised driving hours: none required | Drivetron`;
    const description = `${s.name} doesn't require a set number of supervised driving hours; the ${s.permitName} is held at least ${holdText(s)}. Here are the rules, and an optional practice log the whole family can share${PAYWALL_ON ? ", free to start" : ", free"}.`;
    return { title, description, alternates: { canonical: `/${s.slug}` }, ...socialMeta(title, description, `/${s.slug}`), robots: { index: true, follow: true } };
  }
  const free = PAYWALL_ON ? ", free to start" : ", free";
  const next = nextLicenseStage(s);
  // People search by the form's number ("dl 180c") and by its name ("50 hour affidavit ohio"), so the
  // title names both when the state has a form; likewise the next license, when people search for its
  // rules ("ri provisional license rules")
  const form = formTitle(s);
  const title = next
    ? `${s.name} ${s.nextLicense!.name} rules & supervised driving log: ${hours} | Drivetron`
    : `${s.name} supervised driving log${form ? ` & ${form}` : ""}: ${hours} | Drivetron`;
  const need = `${s.name} teen drivers need ${hours}${s.noPermit ? "" : `, with the ${s.permitName} held at least ${holdText(s)}`}`;
  // Someone searching "dl 180c" wants the form, so the snippet leads with it
  const description = next
    ? `${s.name} ${next.title.toLowerCase()} rules: ${s.nextLicense!.summary} Plus the full rules, and a log the whole family can share${free}.`
    : form
      ? `${s.name} ${form}: what it asks for, and a log the whole family can share to fill it in from${free}. ${need}.`
      : `${need}. Here are the rules, and a log the whole family can share${free}.`;
  return {
    title,
    description,
    alternates: { canonical: `/${s.slug}` },
    ...socialMeta(title, description, `/${s.slug}`),
    robots: { index: true, follow: true },
  };
}

export default async function StatePage({ params }: Props) {
  const s = getStateBySlug((await params).state);
  if (!s) notFound();
  const next = nextLicenseStage(s);
  const facts = [
    { label: "Supervised hours", value: s.noHours ? "None required" : formatMinutes(s.totalMinutes) },
    ...(s.nightMinutes ? [{ label: "At night", value: formatMinutes(s.nightMinutes) }] : []),
    // A daily or weekly cap (Texas, North Carolina) is what surprises a parent later, so it sits with the hours
    ...(s.countLimit ? [{ label: "Most that counts", value: countLimitText(s)! }] : []),
    ...(s.weatherMinutes ? [{ label: "In bad weather", value: formatMinutes(s.weatherMinutes) }] : []),
    ...(s.challengingMinutes ? [{ label: "At night or in bad weather", value: formatMinutes(s.challengingMinutes) }] : []),
    ...(s.noPermit ? [] : [{ label: `Hold the ${s.permitName}`, value: holdText(s) }]),
    ...(s.permitValidMonths === null ? [] : [{ label: `${s.permitName} valid for`, value: `${s.permitValidMonths} months` }]),
  ];
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4">
        <nav className="text-sm text-gray-600 dark:text-gray-400">
          <Link href="/" className="underline">
            Drivetron
          </Link>{" "}
          › {s.name}
        </nav>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{s.name} supervised driving log</h1>
        <p className="mt-3 text-lg text-gray-600 dark:text-gray-400">
          {s.noHours ? (
            <>
              {s.name} doesn&apos;t require a set number of supervised driving hours. A teen on {/^[aeiou]/i.test(s.permitName) ? "an" : "a"} {s.permitName}{" "}
              holds it at least {holdText(s)}, driving with {s.supervisor.replace(/;.*/, "")}, before moving to the next license. A practice log is
              optional, but it&apos;s an easy way to see what your teen has and hasn&apos;t practiced.
            </>
          ) : (
          <>
          Under {s.name}&apos;s {s.program} rules, a teen{" "}
          {s.noPermit ? null : <>on {/^[aeiou]/i.test(s.permitName) ? "an" : "a"} {s.permitName} </>}needs {hoursText(s.totalMinutes)} of supervised
          driving{s.nightMinutes ? <>, {hoursText(s.nightMinutes)} of it at night</> : null}
          {s.weatherMinutes ? <> and {hoursText(s.weatherMinutes)} in bad weather</> : null}
          {s.challengingMinutes ? <>, {hoursText(s.challengingMinutes)} of it at night or in bad weather</> : null}
          {/* The comma closes a night clause; without one it would dangle ("50 hours of supervised driving, before…") */}
          {s.nightMinutes || s.challengingMinutes ? "," : ""} before moving to {next ? `the ${next.title.toLowerCase()}` : "the next license"}. A parent or guardian
          certifies the hours on {s.certification?.label}.
          </>
          )}
        </p>
        {/* The form asks a parent to swear to totals they may not have kept; this is what the log is for */}
        {s.certifiesTotals && s.formName && (
          <p className="mt-3 text-lg text-gray-600 dark:text-gray-400">
            On {s.formName}, a parent or guardian certifies {requirementText(s)}. Drivetron adds up the hours as you drive, so the numbers
            you sign are the ones you logged.
          </p>
        )}

        {/* On a phone the button comes before the fact cards: five of them push it below the first screen */}
        <div className="flex flex-col">
        <dl className={`order-2 mt-6 grid grid-cols-2 gap-3 sm:order-none ${facts.length === 4 ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
          {facts.map((f) => (
            <div key={f.label} className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
              <dt className="text-sm text-gray-600 first-letter:uppercase dark:text-gray-400">{f.label}</dt>
              {/* "6 months + 1 day": the extra day on its own small line instead of a ragged wrap */}
              <dd className="mt-1 text-2xl font-bold">
                {f.value.split(" + ")[0]}
                {f.value.includes(" + ") && <span className="block text-sm font-medium text-gray-600 dark:text-gray-400">+ {f.value.split(" + ").slice(1).join(" + ")}</span>}
              </dd>
            </div>
          ))}
        </dl>

        {/* The green card's button is a couple of screens down on a phone; this one is in the first view */}
        <div className="order-1 sm:order-none">
          <Link
            href={startHref(s.slug)} prefetch={false}
            className="mt-5 inline-block rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white shadow-sm active:bg-emerald-800"
          >
            {PAYWALL_ON ? `Start your ${s.name} log free` : `Start your free ${s.name} log`}
          </Link>
          <PriceLine className="mt-2" />
          <PlayLink className="mt-1" />
        </div>
        </div>

        {/* Answer-first for people searching the next license's rules by name; the full steps are further down */}
        {next && (
          <section className="mt-8">
            <h2 className="text-xl font-bold">
              {s.name} {next.title.toLowerCase()} rules
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-gray-700 dark:text-gray-300">
              {next.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-8">
          <h2 className="text-xl font-bold">When can your teen move up in {s.name}?</h2>
          <p className="mt-1 mb-3 text-gray-600 dark:text-gray-400">
            {s.noHours ? `The ${s.permitName} hold is the only clock to beat.` : `The later of the ${s.noPermit ? "hours" : `${s.permitName} hold and the hours`} at your pace.`}
          </p>
          <LicenseDateCalculator states={[calcRules(s)]} />
        </section>

        <section className="mt-8 rounded-2xl bg-emerald-50 p-6 dark:bg-emerald-950">
          <h2 className="text-xl font-bold">{s.noHours ? "Keep a practice log with Drivetron" : `Track the ${hoursText(s.totalMinutes)} with Drivetron`}</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-gray-700 dark:text-gray-300">
            <li>One log shared by both parents and your teen, on iPhone or Android.</li>
            <li>Night minutes counted from sunset and sunrise where you drove{s.nightOffsetMinutes ? `, using ${s.name}\u2019s definition` : ""}.</li>
            <li>
              {s.practiceLog
                ? `A printable log laid out like ${s.name}'s own practice log, ready to sign.`
                : "A printable log of every drive, with day and night minutes split out."}
            </li>
          </ul>
          {s.logAtTest && <p className="mt-3 text-gray-700 dark:text-gray-300">{s.logAtTest} Drivetron&apos;s log opens on your phone, or prints.</p>}
          <p className="mt-3 text-gray-700 dark:text-gray-300">
            Prefer paper?{" "}
            <Link href={`/${s.slug}/printable-log`} className="font-semibold text-emerald-800 underline dark:text-emerald-300">
              Print a free blank {s.name} log
            </Link>
            .
          </p>
          <Link
            href={startHref(s.slug)} prefetch={false}
            className="mt-4 inline-block rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white shadow-sm active:bg-emerald-800"
          >
            {PAYWALL_ON ? `Start your ${s.name} log free` : `Start your free ${s.name} log`}
          </Link>
          <PriceLine className="mt-2" />
        </section>

        {s.formGuide && (
          <section className="mt-10">
            <h2 className="text-2xl font-bold">{s.formGuide.title}</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-gray-700 dark:text-gray-300">
              {s.formGuide.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {s.formGuide.form && (
              <p className="mt-3 text-sm">
                The form:{" "}
                <a href={s.formGuide.form.url} className="text-emerald-700 underline dark:text-emerald-400" target="_blank" rel="noreferrer">
                  {s.formGuide.form.label}
                </a>
              </p>
            )}
            {FORM_STATES.includes(s) && (
              <p className="mt-2 text-sm">
                <Link href={`/${s.slug}/${formSlug(s)}`} className="font-semibold text-emerald-700 underline dark:text-emerald-400">
                  The full {s.formName!.replace(/^form /i, "")} guide
                </Link>
                : what it certifies, who signs it and where.
              </p>
            )}
          </section>
        )}

        <section className="mt-10 space-y-6">
          <h2 className="text-2xl font-bold">
            {s.name}&apos;s {s.program} steps
          </h2>
          {s.stages.map((stage) => (
            <div key={stage.title}>
              <h3 className="text-lg font-semibold">{stage.title}</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-gray-700 dark:text-gray-300">
                {stage.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-bold">Who can supervise</h2>
          <p className="mt-2 text-gray-700 dark:text-gray-300 first-letter:uppercase">{s.supervisor}.</p>
          <h2 className="mt-8 text-2xl font-bold">What counts as night</h2>
          <p className="mt-2 text-gray-700 dark:text-gray-300">
            {s.nightDefinition ??
              `${s.name}'s materials don't define “night” precisely. Drivetron counts the minutes between sunset and sunrise at the drive's location; check any drive close to dusk or dawn.`}
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-bold">Official sources</h2>
          <ul className="mt-2 space-y-1">
            {sourceLinks(s).map((l) => (
              <li key={l.url}>
                <a href={l.url} className="text-emerald-700 underline dark:text-emerald-400" target="_blank" rel="noreferrer">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-gray-600 dark:text-gray-400">
            <Link href="/driving-hours-by-state" className="underline">
            Compare {s.name} with other states
          </Link>
          . Checked against these sources on {s.verified}. Requirements can change, so confirm with the state before your teen
            applies. Drivetron is not affiliated with {s.notAffiliatedWith}.
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
