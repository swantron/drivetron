export const SITE_URL = "https://drivetron.app";
export const SITE_NAME = "Drivetron";
/** Questions, corrections to a state's rules, and data deletion requests. */
export const CONTACT_EMAIL = "support@drivetron.app";
/** Who runs Drivetron, for the terms, privacy policy and footer: a Montana assumed business name. */
export const OPERATOR = "swantron";

/** Open Graph and Twitter tags for a public page, so shared links preview with a title and icon (or the page's own picture). */
export function socialMeta(
  title: string,
  description: string,
  path: string,
  image: { url: string; width: number; height: number; alt: string } = { url: "/icons/icon-512x512.png", width: 512, height: 512, alt: SITE_NAME }
) {
  return {
    openGraph: { type: "website" as const, siteName: SITE_NAME, title, description, url: path, images: [image] },
    twitter: { card: "summary" as const, title, description, images: [image.url] },
  };
}

/**
 * The Google Play listing (package app.drivetron, see android/). The utm tags put the website's
 * visitors under "Tracked channels (UTM)" in Play Console's store listing acquisition report: the
 * site's own logs never see the tap, since it leaves for play.google.com.
 */
export const PLAY_URL = "https://play.google.com/store/apps/details?id=app.drivetron&utm_source=drivetron.app&utm_campaign=site";
/**
 * Whether the public pages link to the Play listing. Set it to true once Play has approved the app
 * and the listing opens for everyone; until then the link would land on "not found".
 */
export const PLAY_LISTED = true;
