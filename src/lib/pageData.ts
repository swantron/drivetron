/**
 * Next's static export keeps each page's data beside it (/home.txt next to /home). It's for the router to fetch, never
 * to look at, but Next 15 (our builds before 2026-12-27) opened that file itself when it couldn't fetch or read it: on a
 * dropped connection, or on the first tap after the Next 16 upgrade, whose format it can't read. The visitor saw raw text.
 *
 * Returns the page (path and query) to open instead, or null when `url` isn't one of our pages' data files.
 */
export function pageForDataFile(url: URL, pages: ReadonlySet<string>): string | null {
  if (!url.pathname.endsWith(".txt")) return null;
  const path = url.pathname === "/index.txt" ? "/" : url.pathname.slice(0, -".txt".length);
  if (!pages.has(path)) return null;
  const params = new URLSearchParams(url.search);
  params.delete("_rsc");
  const query = params.toString();
  return path + (query ? `?${query}` : "");
}
