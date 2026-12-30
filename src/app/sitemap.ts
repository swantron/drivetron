import type { MetadataRoute } from "next";
import { FORM_STATES, STATES, formSlug } from "@/states";
import { sheetImage } from "@/lib/sheet";

export const dynamic = "force-static";

/** When the printable logs last changed beyond their state's figures (the link to the form's page, the questions) */
const PRINTABLE_UPDATED = "2026-12-30";
/** When the `questions` on form pages last changed */
const QUESTIONS_UPDATED = "2026-12-30";

/** The public pages: the landing page, the calculator, the any-state printable log, the state comparison, and per state its page, blank printable log, and form guide (where its form has a number). App pages (and About, for now) are noindex. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://drivetron.app";
  return [
    { url: `${base}/`, changeFrequency: "monthly", priority: 1 },
    { url: `${base}/license-date-calculator`, lastModified: "2026-12-19", changeFrequency: "monthly", priority: 0.9 },
    { url: `${base}/printable-driving-log`, lastModified: PRINTABLE_UPDATED, changeFrequency: "monthly", priority: 0.9, images: [`${base}${sheetImage()}`] },
    { url: `${base}/driving-hours-by-state`, lastModified: STATES.map((s) => s.verified).sort().at(-1), changeFrequency: "monthly", priority: 0.9 },
    ...STATES.map((s) => ({ url: `${base}/${s.slug}`, lastModified: s.verified, changeFrequency: "monthly" as const, priority: 0.8 })),
    ...STATES.map((s) => ({ url: `${base}/${s.slug}/printable-log`, lastModified: [s.verified, PRINTABLE_UPDATED].sort().at(-1), changeFrequency: "monthly" as const, priority: 0.7, images: [`${base}${sheetImage(s.slug)}`] })),
    ...FORM_STATES.map((s) => ({ url: `${base}/${s.slug}/${formSlug(s)}`, lastModified: s.questions?.some((x) => x.on === "form") ? [s.verified, QUESTIONS_UPDATED].sort().at(-1) : s.verified, changeFrequency: "monthly" as const, priority: 0.7 })),
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/terms`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/delete-account`, changeFrequency: "yearly", priority: 0.1 },
  ];
}
