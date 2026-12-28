import { describe, expect, it } from "vitest";
import qrcode from "qrcode-generator";
import { STATES } from "@/states";
import { scanUrl, sheetImage, sheetPdf } from "@/lib/sheet";

describe("printed sheet QR codes", () => {
  it("open the state's page, marked with the paper they were on", () => {
    expect(scanUrl("sheet", "maryland")).toBe("https://drivetron.app/maryland?from=sheet");
    expect(scanUrl("log", "new-hampshire")).toBe("https://drivetron.app/new-hampshire?from=log");
    expect(scanUrl("sheet")).toBe("https://drivetron.app/?from=sheet");
  });

  it("stay coarse enough to scan at the size they're printed", () => {
    for (const s of STATES) {
      const qr = qrcode(0, "M");
      qr.addData(scanUrl("sheet", s.slug));
      qr.make();
      // 33 modules in 76px is 0.6mm each
      expect(qr.getModuleCount(), s.slug).toBeLessThanOrEqual(33);
    }
  });
});

describe("printable log files", () => {
  it("are named for the state, with the picture beside the PDF", () => {
    expect(sheetPdf("maryland")).toBe("/maryland/maryland-driving-log-sheet.pdf");
    expect(sheetImage("maryland")).toBe("/maryland/maryland-driving-log-sheet.png");
    expect(sheetImage()).toBe("/driving-log-sheet.png");
  });
});
