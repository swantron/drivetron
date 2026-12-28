import { SITE_URL } from "@/lib/site";

/**
 * The printable logs' files and QR codes. scripts/sheets.mjs makes the PDF and the picture of each sheet
 * from the built page (it reads the PDF's address from the page's link), so they always match the
 * state's figures. In `next dev` they don't exist.
 */
export const sheetPdf = (slug?: string) => (slug ? `/${slug}/${slug}-driving-log-sheet.pdf` : "/driving-log-sheet.pdf");
export const sheetImage = (slug?: string) => sheetPdf(slug).replace(/\.pdf$/, ".png");
/** Letter paper at 144 dots per inch: the size scripts/sheets.mjs takes the picture at */
export const SHEET_IMAGE_SIZE = { width: 1224, height: 1584 };

/**
 * Where a printed QR code goes: the state's page (or the home page), marked with the paper it was on, a
 * blank sheet or a log printed from the app. `npm run traffic` counts the marks; nothing else reads them.
 */
export const scanUrl = (from: "sheet" | "log", slug = "") => `${SITE_URL}/${slug}?from=${from}`;
