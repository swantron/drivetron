import type { ReactNode } from "react";
import { FitToWidth } from "@/components/public/FitToWidth";
import { QrCode } from "@/components/public/QrCode";
import { scanUrl } from "@/lib/sheet";

/** Rows on one letter-size sheet, with room left for the totals and signatures */
const ROWS = 16;

/** A row of a filled-in example sheet; blank rows have none */
export type ExampleRow = { date: string; start: string; end: string; notes: string; weather?: string; total: string; night: string; initials: string };

/**
 * An illustration of a kept sheet, not anyone's real drives, shown on /printable-driving-log and each state's
 * printable log ("40 hour driving log filled out", "60 hour driving log filled out maryland"). No day or week
 * goes past the tightest count limit (Texas: 2 hours a day).
 */
export const EXAMPLE_ROWS: ExampleRow[] = [
  { date: "3/2", start: "4:10 pm", end: "5:05 pm", notes: "Parking lot, quiet streets: turns, stops", total: "0:55", night: "0:00", initials: "K.M." },
  { date: "3/4", start: "6:30 pm", end: "7:40 pm", notes: "Two-lane roads after dark, headlights", total: "1:10", night: "0:55", initials: "K.M." },
  { date: "3/7", start: "9:00 am", end: "10:15 am", notes: "Highway: merging, lane changes", total: "1:15", night: "0:00", initials: "D.M." },
  { date: "3/9", start: "5:20 pm", end: "5:50 pm", notes: "Rain: following distance, wipers", weather: "Rain", total: "0:30", night: "0:00", initials: "K.M." },
  { date: "3/12", start: "8:00 pm", end: "9:00 pm", notes: "Night, city streets, parallel parking", total: "1:00", night: "1:00", initials: "D.M." },
];

/**
 * The blank one-page practice log, shared by each state's printable log and the any-state one at
 * /printable-driving-log. Paper on screen too, whatever the theme. Keep it to one letter page.
 */
export function LogSheet({
  title,
  subtitle,
  fields,
  weatherColumn = false,
  nightColumn = true,
  notes,
  footer,
  slug,
  example,
}: {
  title: string;
  subtitle: ReactNode;
  /** The blanks above the table; "Page ___ of ___" is added after them */
  fields: string[];
  weatherColumn?: boolean;
  nightColumn?: boolean;
  /** The small print under the table */
  notes: ReactNode;
  footer: ReactNode;
  /** The state whose page the QR code opens; without one it opens the home page */
  slug?: string;
  /** Filled-in rows, for showing how a sheet is kept (shown on screen only, never printed) */
  example?: ExampleRow[];
}) {
  const rows: (ExampleRow | null)[] = example ?? Array.from({ length: ROWS }, () => null);
  const cell = "border border-black px-1 text-xs";
  return (
    <FitToWidth width={640} className="text-sm">
      <header className="text-center">
        <h2 className="text-lg font-bold uppercase tracking-wide">{title}</h2>
        <p>{subtitle}</p>
      </header>

      <div className="mt-4 grid grid-cols-[2fr_1fr] gap-x-6 gap-y-3">
        {[...fields, "Page ___ of ___"].map((label) =>
          label.startsWith("Page") ? (
            <p key={label} className="self-end">
              {label}
            </p>
          ) : (
            <div key={label} className="flex items-end gap-2">
              <span className="whitespace-nowrap font-semibold">{label}:</span>
              <span className="h-5 flex-1 border-b border-black" />
            </div>
          )
        )}
      </div>

      <table className="mt-4 w-full table-fixed border-collapse">
        <thead>
          <tr className="text-left text-xs">
            <th className="w-[13%] border border-black px-1 py-1">Date</th>
            <th className="w-[10%] border border-black px-1 py-1">Start</th>
            <th className="w-[10%] border border-black px-1 py-1">End</th>
            <th className="border border-black px-1 py-1">Conditions &amp; skills practiced</th>
            {weatherColumn && <th className="w-[9%] border border-black px-1 py-1">Bad weather</th>}
            <th className="w-[10%] border border-black px-1 py-1">Total time</th>
            {nightColumn && <th className="w-[10%] border border-black px-1 py-1">Night time</th>}
            <th className="w-[12%] border border-black px-1 py-1">Supervisor initials</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="h-8">
              <td className={cell}>{r?.date}</td>
              <td className={cell}>{r?.start}</td>
              <td className={cell}>{r?.end}</td>
              <td className={cell}>{r?.notes}</td>
              {weatherColumn && <td className={cell}>{r?.weather}</td>}
              <td className={cell}>{r?.total}</td>
              {nightColumn && <td className={cell}>{r?.night}</td>}
              <td className={cell}>{r?.initials}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          {/* The example is a first page, so its running total is the page's */}
          {["This page", "Running total"].map((label) => (
            <tr key={label} className="h-8 font-bold">
              <td colSpan={weatherColumn ? 5 : 4} className="border border-black px-1 text-right">
                {label}
              </td>
              <td className={cell}>{example ? sum(example, "total") : null}</td>
              {nightColumn && <td className={cell}>{example ? sum(example, "night") : null}</td>}
              <td className="border border-black bg-gray-100" />
            </tr>
          ))}
        </tfoot>
      </table>

      <p className="mt-2 text-xs">{notes}</p>

      {!example && (
        <div className="mt-6 flex items-end gap-8 break-inside-avoid">
          {["Parent/Guardian", "Teen Driver"].map((who) => (
            <div key={who} className="flex-1">
              <div className="h-8 border-b border-black" />
              <p className="mt-1 text-xs">{who}</p>
            </div>
          ))}
          {/* Sheets ride in the car, where the other parent, grandparents and instructors see them */}
          <div className="flex items-center gap-3">
            <p className="w-20 text-right text-[10px] leading-tight">Keep this log on your phone instead</p>
            <QrCode url={scanUrl("sheet", slug)} className="size-[76px]" />
          </div>
        </div>
      )}
      <p className="mt-3 text-center text-[10px] text-gray-600">{footer}</p>
    </FitToWidth>
  );
}

/** "1:05"-style times in the example, added up the way a parent would at the bottom of the page */
function sum(rows: ExampleRow[], key: "total" | "night"): string {
  const minutes = rows.reduce((m, r) => {
    const [h, mm] = (r[key] || "0:00").split(":").map(Number);
    return m + h * 60 + mm;
  }, 0);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}
