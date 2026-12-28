import { PrintButton } from "@/components/public/PrintButton";
import { SHEET_IMAGE_SIZE, sheetImage, sheetPdf } from "@/lib/sheet";

/** The blank sheet as a PDF, with a picture of it (which image search can show), or straight to the printer. */
export function SheetDownload({ slug, name }: { slug?: string; name: string }) {
  return (
    <div className="mt-5 flex items-center gap-5">
      <a href={sheetPdf(slug)} target="_blank" rel="noopener" className="shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={sheetImage(slug)}
          {...SHEET_IMAGE_SIZE}
          alt={`Blank ${name} sheet, one page to print`}
          className="h-auto w-28 rounded-md border border-gray-300 bg-white shadow-sm sm:w-32"
        />
      </a>
      <div className="flex flex-col items-start gap-3">
        <a
          href={sheetPdf(slug)}
          target="_blank"
          rel="noopener"
          className="rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white shadow-sm active:bg-emerald-800"
        >
          Open the PDF
        </a>
        <PrintButton className="rounded-xl border border-gray-300 bg-white px-5 py-3 font-semibold text-gray-900 shadow-sm active:bg-gray-100 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100">
          Print this page
        </PrintButton>
      </div>
    </div>
  );
}
