/**
 * Where public Start buttons go. Kept apart from SiteChrome (which loads every state) so the
 * license date calculator, a client component, can link into setup without carrying the rules.
 */
export const START_HREF = "/login?next=%2Fsetup";

/**
 * From a state's page: login says which state's log this starts, and setup starts with that state
 * picked. The calculator also passes what was typed into it (the permit date and hours so far), so
 * setup doesn't ask for them again.
 */
export function startHref(slug: string, filled?: { permit?: string; hours?: number }): string {
  const q = new URLSearchParams({ state: slug });
  if (filled?.permit && /^\d{4}-\d{2}-\d{2}$/.test(filled.permit)) q.set("permit", filled.permit);
  if (filled?.hours && filled.hours > 0) q.set("hours", String(filled.hours));
  return `/login?next=${encodeURIComponent(`/setup?${q}`)}`;
}
