import { getState } from "@/states";
import { EMPTY_PRIOR, buildPrior, parseHours, priorInputOf } from "../priorHours";

describe("parseHours", () => {
  it("reads decimals and hours:minutes", () => {
    expect(parseHours("42.5")).toBe(2550);
    expect(parseHours("42:30")).toBe(2550);
    expect(parseHours(" 7 ")).toBe(420);
    expect(parseHours("")).toBe(0);
  });
  it("rejects anything else", () => {
    expect(parseHours("about 40")).toBeNaN();
    expect(parseHours("4:75")).toBeNaN();
    expect(parseHours("-3")).toBeNaN();
  });
});

describe("buildPrior", () => {
  const pa = getState("PA");
  const fill = (x: Partial<typeof EMPTY_PRIOR>) => ({ ...EMPTY_PRIOR, ...x });

  it("builds the totals the state asks for", () => {
    const r = buildPrior(fill({ total: "40", night: "6:30", weather: "3" }), pa, "Pat Doe", 5);
    expect(r).toEqual({
      prior: { totalMinutes: 2400, nightMinutes: 390, weatherMinutes: 180, enteredBy: "Pat Doe", enteredAt: 5 },
    });
  });
  it("leaves out what the state doesn't ask for", () => {
    const r = buildPrior(fill({ total: "40", weather: "3" }), getState("OH"), "Pat", 0);
    expect("prior" in r && r.prior).toEqual({ totalMinutes: 2400, nightMinutes: 0, enteredBy: "Pat", enteredAt: 0 });
  });
  it("counts night toward night-or-weather hours (Alaska's kind)", () => {
    const rules = { nightMinutes: 600, weatherMinutes: undefined, challengingMinutes: 600 };
    const r = buildPrior(fill({ total: "20", night: "5" }), rules, "Pat", 0);
    expect("prior" in r && r.prior?.challengingMinutes).toBe(300);
    // Alaska itself asks for no night hours: only the night-or-weather figure
    const ak = buildPrior(fill({ total: "20", night: "5", challenging: "4" }), getState("AK"), "Pat", 0);
    expect("prior" in ak && ak.prior).toMatchObject({ nightMinutes: 0, challengingMinutes: 240 });
  });
  it("blank means none", () => {
    expect(buildPrior(EMPTY_PRIOR, pa, "Pat", 0)).toEqual({ prior: null });
  });
  it("catches parts bigger than the total, missing totals and typos", () => {
    expect(buildPrior(fill({ total: "5", night: "6" }), pa, "Pat", 0)).toHaveProperty("error");
    expect(buildPrior(fill({ night: "6" }), pa, "Pat", 0)).toHaveProperty("error");
    expect(buildPrior(fill({ total: "lots" }), pa, "Pat", 0)).toHaveProperty("error");
    expect(buildPrior(fill({ total: "500" }), pa, "Pat", 0)).toHaveProperty("error");
  });
  it("round-trips through the fields", () => {
    const r = buildPrior(fill({ total: "42:30", night: "6", weather: "1:15" }), pa, "Pat", 0);
    expect("prior" in r && priorInputOf(r.prior ?? undefined)).toEqual({ total: "42:30", night: "6", weather: "1:15", challenging: "" });
  });
});
