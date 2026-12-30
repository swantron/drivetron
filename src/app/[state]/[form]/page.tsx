import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FORM_STATES, countLimitText, formSlug, getStateByForm, holdText, hoursText, nightRangeText, requirementText, sourceLinks, upperFirst } from "@/states";
import type { StateRules } from "@/states/types";
import { SITE_URL, socialMeta } from "@/lib/site";
import { PAYWALL_ON } from "@/lib/pricing";
import { Questions } from "@/components/public/Questions";
import { PriceLine, SiteFooter, SiteHeader, startHref } from "@/components/public/SiteChrome";

/**
 * One page per state form that people search for by number ("dl 180c", "bmv 5791 form"): what it
 * certifies, who signs it and where, from the state's entry in src/states (its `formGuide`,
 * `certification` and `logAtTest`). The state page has the same guide in brief and links here.
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return FORM_STATES.map((s) => ({ state: s.slug, form: formSlug(s) }));
}

type Props = { params: Promise<{ state: string; form: string }> };

const path = (s: StateRules) => `/${s.slug}/${formSlug(s)}`;

/** "DL-180C", "State Form 54706" */
const formNumber = (s: StateRules) => s.formName!.replace(/^form /i, "");

/** The form's name without its number: "Parent or Guardian Certification Form", or the label as is when the number is part of it ("MVD form 21-1600") */
function formLabel(s: StateRules): string {
  const label = s.certification!.label.replace(/^the /, "");
  const m = /^(.*?) \(([^)]+)\)/.exec(label);
  return m && m[2].toLowerCase().includes(formNumber(s).toLowerCase()) ? m[1] : label;
}

const namesNumber = (s: StateRules) => formLabel(s).toLowerCase().includes(formNumber(s).toLowerCase());

/** "Driving Experience Affidavit (DDS-7)": the name with its number, without the label's asides (", signed at DDS") */
const fullName = (s: StateRules) => (namesNumber(s) ? formLabel(s) : `${formLabel(s)} (${formNumber(s)})`);

function titleOf(s: StateRules): string {
  if (s.formGuide!.searchTitle) return s.formGuide!.searchTitle;
  return namesNumber(s)
    ? `${s.name} ${formLabel(s)}: how to fill it in`
    : `${s.name} ${formNumber(s)}: how to fill in the ${formLabel(s)}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { state, form } = await params;
  const s = getStateByForm(state, form);
  if (!s) return {};
  const title = `${titleOf(s)} | Drivetron`;
  const description = `${s.name}'s ${fullName(s)}: what it certifies (${requirementText(s)}), who signs it and where, and how to keep the log behind it. With the official form and ${s.name}'s sources.`;
  return { title, description, alternates: { canonical: path(s) }, ...socialMeta(title, description, path(s)), robots: { index: true, follow: true } };
}

export default async function FormPage({ params }: Props) {
  const { state, form } = await params;
  const s = getStateByForm(state, form);
  if (!s) notFound();
  const guide = s.formGuide!;
  const official = guide.form ?? s.certification!;
  const limit = countLimitText(s);
  const facts = [
    { label: "Supervised hours", value: hoursText(s.totalMinutes) },
    ...(s.nightMinutes ? [{ label: "At night", value: `${hoursText(s.nightMinutes)} (night: ${nightRangeText(s)})` }] : []),
    ...(s.weatherMinutes ? [{ label: "In bad weather", value: hoursText(s.weatherMinutes) }] : []),
    ...(s.challengingMinutes ? [{ label: "At night or in bad weather", value: hoursText(s.challengingMinutes) }] : []),
    ...(limit ? [{ label: "Most that counts", value: limit }] : []),
    { label: "Supervisor", value: upperFirst(s.supervisor) },
    ...(s.noPermit ? [] : [{ label: `Hold the ${s.permitName}`, value: `at least ${holdText(s)}` }]),
  ];
  const others = FORM_STATES.filter((o) => o.code !== s.code).sort((a, b) => a.name.localeCompare(b.name));
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Drivetron", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: s.name, item: `${SITE_URL}/${s.slug}` },
      { "@type": "ListItem", position: 3, name: formNumber(s), item: `${SITE_URL}${path(s)}` },
    ],
  };

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <nav className="text-sm text-gray-600 dark:text-gray-400">
          <Link href="/" className="underline">
            Drivetron
          </Link>{" "}
          ›{" "}
          <Link href={`/${s.slug}`} className="underline">
            {s.name}
          </Link>{" "}
          › {formNumber(s)}
        </nav>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{guide.title}</h1>
        <p className="mt-3 text-lg text-gray-600 dark:text-gray-400">
          {s.name} uses the {fullName(s)} for its supervised driving requirement: {requirementText(s)}
          {s.noPermit ? "" : `, with the ${s.permitName} held at least ${holdText(s)}`}.
        </p>

        <p className="mt-5 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <span className="font-semibold">The official form: </span>
          <a href={official.url} className="text-emerald-700 underline dark:text-emerald-400" target="_blank" rel="noreferrer">
            {official.label}
          </a>
          <span className="mt-1 block text-sm text-gray-600 dark:text-gray-400">
            From {s.name}&apos;s own site. Drivetron isn&apos;t affiliated with {s.notAffiliatedWith}.
          </span>
        </p>

        <section className="mt-8">
          <h2 className="text-2xl font-bold">Step by step</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-gray-700 dark:text-gray-300">
            {guide.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>

        <section className="mt-8">
          <h2 className="text-2xl font-bold">What the hours have to add up to</h2>
          <dl className="mt-3 divide-y divide-gray-200 rounded-2xl border border-gray-200 bg-white text-sm dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
            {facts.map((f) => (
              <div key={f.label} className="grid grid-cols-[10rem_1fr] gap-3 px-4 py-2">
                <dt className="font-semibold">{f.label}</dt>
                <dd className="text-gray-700 dark:text-gray-300">{f.value}</dd>
              </div>
            ))}
          </dl>
          {s.nightDefinition && <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">{s.nightDefinition}</p>}
        </section>

        {s.logAtTest && (
          <section className="mt-8">
            <h2 className="text-2xl font-bold">At the test</h2>
            <p className="mt-2 text-gray-700 dark:text-gray-300">{s.logAtTest}</p>
            {s.practiceLog && (
              <p className="mt-2 text-gray-700 dark:text-gray-300">
                {s.name}&apos;s own log:{" "}
                <a href={s.practiceLog.url} className="text-emerald-700 underline dark:text-emerald-400" target="_blank" rel="noreferrer">
                  {s.practiceLog.label}
                </a>
                .
              </p>
            )}
          </section>
        )}

        <Questions items={(s.questions ?? []).filter((x) => x.on === "form")} className="mt-8" />

        <section className="mt-10 rounded-2xl bg-emerald-50 p-6 dark:bg-emerald-950">
          <h2 className="text-xl font-bold">Keep the record behind the form</h2>
          <p className="mt-2 text-gray-700 dark:text-gray-300">
            Drivetron times each drive, splits the night minutes using sunset and sunrise where you drove, and adds them up against{" "}
            {s.name}&apos;s {requirementText(s)}. Both parents and your teen share one log, and the totals are ready when it&apos;s time to
            fill in the {formNumber(s)}.
          </p>
          <Link
            href={startHref(s.slug)} prefetch={false}
            className="mt-4 inline-block rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white shadow-sm active:bg-emerald-800"
          >
            {PAYWALL_ON ? `Start your ${s.name} log free` : `Start your free ${s.name} log`}
          </Link>
          <PriceLine className="mt-2" />
          <p className="mt-4 text-sm text-gray-700 dark:text-gray-300">
            Prefer paper?{" "}
            <Link href={`/${s.slug}/printable-log`} className="font-semibold text-emerald-800 underline dark:text-emerald-300">
              Print a free blank {s.name} log
            </Link>
            .
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-bold">Sources</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {sourceLinks(s).map((l) => (
              <li key={l.url}>
                <a href={l.url} className="text-emerald-700 underline dark:text-emerald-400" target="_blank" rel="noreferrer">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">
            Checked against these sources on {s.verified}. Requirements can change, so confirm with the state before your teen applies. More on{" "}
            <Link href={`/${s.slug}`} className="underline">
              {s.name}&apos;s rules
            </Link>
            .
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-bold">Other states&apos; forms</h2>
          <ul className="mt-2 columns-1 gap-x-6 text-sm sm:columns-2">
            {others.map((o) => (
              <li key={o.code} className="mb-1 break-inside-avoid">
                <Link href={path(o)} className="text-emerald-700 underline dark:text-emerald-400">
                  {o.name}: {formNumber(o)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
