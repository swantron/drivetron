import type { Drive } from "@/types";
import { getState } from "@/states";
import { addMonths, computeProgress, formatMinutes, initialsOf, paceNeeded, parseLocalDate } from "../progress";

function drive(startedAt: Date, dayMinutes: number, nightMinutes: number, extra: Partial<Drive> = {}): Drive {
  return {
    id: String(startedAt.getTime()),
    startedAt: startedAt.getTime(),
    endedAt: startedAt.getTime() + (dayMinutes + nightMinutes) * 60000,
    dayMinutes,
    nightMinutes,
    supervisorUid: "u1",
    supervisorName: "Joe Swanson",
    supervisorInitials: "JS",
    conditions: [],
    skills: [],
    notes: "",
    lat: null,
    lng: null,
    manual: false,
    createdBy: "u1",
    updatedAt: 0,
    ...extra,
  };
}

describe("addMonths", () => {
  it("adds six months", () => {
    expect(addMonths(new Date(2026, 10, 9), 6)).toEqual(new Date(2027, 4, 9));
  });
  it("clamps to the end of a shorter month", () => {
    expect(addMonths(new Date(2026, 7, 31), 6)).toEqual(new Date(2027, 1, 28));
  });
});

describe("parseLocalDate", () => {
  it("parses as a local date, not UTC", () => {
    const d = parseLocalDate("2026-11-09");
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 10, 9]);
  });
});

describe("computeProgress", () => {
  const permit = "2026-11-01";

  it("starts at zero with the hold date six months and a day out (Montana MVD)", () => {
    const p = computeProgress([], permit, new Date(2026, 10, 9));
    expect(p.totalRemaining).toBe(3000);
    expect(p.nightRemaining).toBe(600);
    expect(p.holdDate).toEqual(new Date(2027, 4, 2));
    expect(p.expiryDate).toEqual(new Date(2027, 10, 1));
    expect(p.projectedHoursDate).toBeNull();
    expect(p.eligible).toBe(false);
  });

  it("ignores a drive still in progress", () => {
    const live = { ...drive(new Date(2026, 10, 9, 15), 0, 0), endedAt: null };
    expect(computeProgress([live], permit, new Date(2026, 10, 9, 16)).driveCount).toBe(0);
  });

  it("projects a finish date from the pace so far", () => {
    // 4 weeks in, 10 hours logged with 2 at night: 2.5h/week, 40h left -> 16 weeks;
    // night: 0.5h/week, 8h left -> 16 weeks.
    const now = new Date(2026, 10, 30); // 4 weeks after the first drive
    const drives = [drive(new Date(2026, 10, 2), 240, 60), drive(new Date(2026, 10, 20), 240, 60)];
    const p = computeProgress(drives, permit, now);
    expect(p.totalMinutes).toBe(600);
    expect(p.nightMinutes).toBe(120);
    const weeks = (p.projectedHoursDate!.getTime() - now.getTime()) / (7 * 86400000);
    expect(weeks).toBeCloseTo(16, 0);
  });

  it("can't project night hours with no night driving yet", () => {
    const drives = [drive(new Date(2026, 10, 2), 120, 0), drive(new Date(2026, 10, 5), 120, 0)];
    expect(computeProgress(drives, permit, new Date(2026, 10, 9)).projectedHoursDate).toBeNull();
  });

  it("is eligible only once both the hours and the hold are done", () => {
    const drives = [drive(new Date(2026, 11, 1), 2400, 600)];
    expect(computeProgress(drives, permit, new Date(2027, 2, 1)).eligible).toBe(false);
    expect(computeProgress(drives, permit, new Date(2027, 4, 1)).eligible).toBe(false); // six months, not yet the extra day
    expect(computeProgress(drives, permit, new Date(2027, 4, 2)).eligible).toBe(true);
  });

  it("tallies conditions and skills", () => {
    const drives = [
      drive(new Date(2026, 10, 2), 30, 0, { conditions: ["Snow", "Highway"], skills: ["Merging"] }),
      drive(new Date(2026, 10, 3), 30, 0, { conditions: ["Snow"] }),
    ];
    const p = computeProgress(drives, permit, new Date(2026, 10, 9));
    expect(p.conditionCounts).toEqual({ Snow: 2, Highway: 1 });
    expect(p.skillCounts).toEqual({ Merging: 1 });
  });
});

describe("paceNeeded", () => {
  const hold = new Date(2027, 4, 10);
  const expiry = new Date(2027, 10, 9);

  it("aims at the hold date, rounded up to the quarter hour", () => {
    // 2913 minutes left, 171 days (24.4 weeks) to the hold: 119.2 -> 2h
    const n = paceNeeded(2913, hold, expiry, new Date(2026, 10, 20));
    expect(n).toEqual({ minutesPerWeek: 120, by: hold, target: "hold" });
  });

  it("aims at the expiry once the hold has passed", () => {
    const n = paceNeeded(600, hold, expiry, new Date(2027, 6, 1));
    expect(n?.target).toBe("expiry");
    expect(n?.by).toEqual(expiry);
  });

  it("aims at the expiry when the hold would need more than 10 hours a week", () => {
    expect(paceNeeded(2913, hold, expiry, new Date(2027, 4, 1))?.target).toBe("expiry");
  });

  it("keeps the hold date when there's no expiry to fall back on", () => {
    expect(paceNeeded(2913, hold, null, new Date(2027, 4, 1))?.target).toBe("hold");
  });

  it("is null with nothing left, or no date left to aim at", () => {
    expect(paceNeeded(0, hold, expiry, new Date(2026, 10, 20))).toBeNull();
    expect(paceNeeded(600, hold, expiry, new Date(2027, 11, 1))).toBeNull();
  });
});

describe("historyWeeks", () => {
  it("counts weeks since the first drive, and is 0 with none", () => {
    const now = new Date(2026, 10, 15);
    expect(computeProgress([], "2026-11-01", now).historyWeeks).toBe(0);
    const p = computeProgress([drive(new Date(2026, 10, 1), 60, 0)], "2026-11-01", now);
    expect(p.historyWeeks).toBeCloseTo(2, 1);
  });
});

describe("formatting", () => {
  it("formats minutes", () => {
    expect(formatMinutes(45)).toBe("45m");
    expect(formatMinutes(120)).toBe("2h");
    expect(formatMinutes(95)).toBe("1h 35m");
  });
  it("makes initials", () => {
    expect(initialsOf("joe swanson")).toBe("JS");
    expect(initialsOf("  Mary Jane Watson Parker ")).toBe("MJW");
  });
});

describe("daily limit (Texas: 2 hours a day)", () => {
  const tx = getState("TX");
  it("counts at most the limit per calendar day, night first, and reports the rest", () => {
    const drives = [
      drive(new Date(2026, 10, 1, 9), 90, 0),
      drive(new Date(2026, 10, 1, 17), 30, 60), // same day: 3h total, 1h night → counts 2h, 1h night
      drive(new Date(2026, 10, 2, 18), 0, 150), // 2.5h at night → counts 2h night
      drive(new Date(2026, 10, 3, 10), 45, 0),
    ];
    const p = computeProgress(drives, "2026-10-01", new Date(2026, 10, 4), tx);
    expect(p.totalMinutes).toBe(120 + 120 + 45);
    expect(p.nightMinutes).toBe(60 + 120);
    expect(p.overLimitMinutes).toBe(60 + 30);
  });
  it("has no effect for states without one", () => {
    const drives = [drive(new Date(2026, 10, 1, 9), 200, 100)];
    const p = computeProgress(drives, "2026-10-01", new Date(2026, 10, 4), getState("MT"));
    expect([p.totalMinutes, p.nightMinutes, p.overLimitMinutes]).toEqual([300, 100, 0]);
  });
});

describe("bad-weather hours (Pennsylvania: 5)", () => {
  const pa = getState("PA");
  it("counts whole drives tagged with any weather but Clear, and holds back hoursDone until they're in", () => {
    const drives = [
      drive(new Date(2026, 10, 1, 9), 60 * 60, 0, { conditions: ["Clear", "Highway"] }),
      drive(new Date(2026, 10, 2, 18), 0, 10 * 60, { conditions: ["Rain"] }),
      drive(new Date(2026, 10, 3, 9), 90, 0, { conditions: ["Snow", "Fog"] }),
    ];
    const p = computeProgress(drives, "2026-01-01", new Date(2026, 10, 4), pa);
    expect(p.weatherMinutes).toBe(10 * 60 + 90);
    expect(p.weatherRemaining).toBe(0);
    expect(p.hoursDone).toBe(true);
    const dry = computeProgress(drives.slice(0, 1).concat(drive(new Date(2026, 10, 2, 18), 0, 10 * 60, { conditions: ["Clear"] })), "2026-01-01", new Date(2026, 10, 4), pa);
    expect([dry.weatherMinutes, dry.weatherRemaining, dry.hoursDone, dry.eligible]).toEqual([0, 300, false, false]);
  });
  it("is zero for states that don't require it", () => {
    const p = computeProgress([drive(new Date(2026, 10, 2, 18), 30, 0, { conditions: ["Rain"] })], "2026-01-01", new Date(2026, 10, 4), getState("MT"));
    expect([p.weatherMinutes, p.weatherRemaining]).toEqual([0, 0]);
  });
});

describe("weekly limit (North Carolina: 10 hours a week)", () => {
  const nc = getState("NC");
  it("counts at most 10 hours per Sunday-to-Saturday week, night first", () => {
    const drives = [
      // Week of Sun Nov 1, 2026: 12h logged (2h night) → 10h counts, 2h night
      ...[2, 3, 4, 5, 6, 7].map((day) => drive(new Date(2026, 10, day, 10), day === 7 ? 0 : 120, day === 7 ? 120 : 0)),
      // Sun Nov 8 starts a new week: 3h counts in full
      drive(new Date(2026, 10, 8, 10), 180, 0),
    ];
    const p = computeProgress(drives, "2026-06-01", new Date(2026, 10, 10), nc);
    expect(p.totalMinutes).toBe(600 + 180);
    expect(p.nightMinutes).toBe(120);
    expect(p.overLimitMinutes).toBe(120);
  });
});

describe("challenging hours (Alaska: 10 at night or in bad weather)", () => {
  const ak = getState("AK");
  it("counts night minutes, plus whole drives tagged with bad weather", () => {
    const drives = [
      drive(new Date(2026, 10, 1, 17), 30, 60, { conditions: ["Clear"] }), // 60 night
      drive(new Date(2026, 10, 2, 10), 90, 0, { conditions: ["Snow"] }), // 90, all of it
      drive(new Date(2026, 10, 3, 17), 20, 40, { conditions: ["Rain"] }), // 60, all of it (not 40 + 60)
      drive(new Date(2026, 10, 4, 10), 120, 0, { conditions: ["Clear"] }), // 0
    ];
    const p = computeProgress(drives, "2026-01-01", new Date(2026, 10, 5), ak);
    expect(p.challengingMinutes).toBe(60 + 90 + 60);
    expect(p.challengingRemaining).toBe(600 - 210);
    expect(p.hoursDone).toBe(false);
  });
  it("is zero for states that don't require it", () => {
    const p = computeProgress([drive(new Date(2026, 10, 2, 18), 0, 60)], "2026-01-01", new Date(2026, 10, 4), getState("MT"));
    expect([p.challengingMinutes, p.challengingRemaining]).toEqual([0, 0]);
  });
});

import { countedPerDrive } from "../progress";

describe("countedPerDrive", () => {
  const dr = (id: string, startedAt: number, minutes: number) =>
    ({ id, startedAt, endedAt: startedAt + minutes * 60000, dayMinutes: minutes, nightMinutes: 0, conditions: [], skills: [] }) as never;
  it("gives each day's allowance to drives in order", () => {
    const day = new Date(2026, 5, 1, 9).getTime();
    const m = countedPerDrive([dr("b", day + 3 * 3600000, 60), dr("a", day, 90), dr("c", day + 86400000, 60)], { countLimit: { minutes: 120, per: "day" } });
    expect([...m]).toEqual([["b", 30]]);
  });
  it("is empty without a limit", () => {
    expect(countedPerDrive([dr("a", 0, 300)], {}).size).toBe(0);
  });
});

describe("instructor time (Illinois)", () => {
  const instructor = { supervisorUid: "instructor", supervisorName: "Pat Lee", supervisorInitials: "PL" };
  const drives = [drive(new Date(2026, 10, 2, 9), 60, 0), drive(new Date(2026, 10, 3, 18), 30, 30, instructor)];

  it("leaves instructor drives out of Illinois's totals", () => {
    const p = computeProgress(drives, "2026-01-01", new Date(2026, 10, 4), getState("IL"));
    expect([p.totalMinutes, p.nightMinutes, p.instructorMinutes, p.overLimitMinutes]).toEqual([60, 0, 60, 0]);
  });
  it("counts them where the state doesn't exclude them", () => {
    const p = computeProgress(drives, "2026-01-01", new Date(2026, 10, 4), getState("MT"));
    expect([p.totalMinutes, p.nightMinutes, p.instructorMinutes]).toEqual([120, 30, 0]);
  });
  it("marks each instructor drive as counting 0, even alongside a daily limit", () => {
    const [own, taught] = drives;
    expect([...countedPerDrive(drives, { instructorTimeExcluded: true })]).toEqual([[taught.id, 0]]);
    expect(countedPerDrive(drives, {}).size).toBe(0);
    const sameDay = drive(new Date(2026, 10, 2, 8), 120, 0, instructor);
    // The instructor drive doesn't use up the day's 2 hours
    expect([...countedPerDrive([own, sameDay], { instructorTimeExcluded: true, countLimit: { minutes: 120, per: "day" } })]).toEqual([[sameDay.id, 0]]);
  });
});

describe("earlier hours (entered as totals)", () => {
  const prior = { totalMinutes: 40 * 60, nightMinutes: 6 * 60, weatherMinutes: 3 * 60, enteredBy: "Pat Doe", enteredAt: 0 };
  const now = new Date(2026, 11, 16);

  it("count toward the hours, night and bad weather", () => {
    const pa = getState("PA");
    const p = computeProgress([drive(new Date(2026, 11, 14, 19), 30, 30)], "2026-06-10", now, pa, prior);
    expect(p.totalMinutes).toBe(40 * 60 + 60);
    expect(p.nightMinutes).toBe(6 * 60 + 30);
    expect(p.weatherMinutes).toBe(3 * 60);
    expect(p.priorMinutes).toBe(40 * 60);
    expect(p.driveCount).toBe(1);
  });

  it("are ignored where a daily or weekly limit applies", () => {
    const p = computeProgress([], "2026-06-10", now, getState("TX"), prior);
    expect(p.totalMinutes).toBe(0);
    expect(p.priorMinutes).toBe(0);
  });

  it("finish the hours on their own", () => {
    const p = computeProgress([], "2026-06-10", now, getState("OH"), { ...prior, totalMinutes: 50 * 60, nightMinutes: 10 * 60 });
    expect(p.hoursDone).toBe(true);
    expect(p.eligible).toBe(true);
  });

  it("set the pace from the permit date, with no drives yet", () => {
    // 40 hours over the ~27 weeks since June 10
    const p = computeProgress([], "2026-06-10", now, getState("PA"), prior);
    expect(p.minutesPerWeek).toBeGreaterThan(80);
    expect(p.minutesPerWeek).toBeLessThan(100);
    expect(p.projectedHoursDate).not.toBeNull();
  });

  it("don't change the over-the-limit figure", () => {
    const p = computeProgress([drive(new Date(2026, 11, 14, 9), 60, 0)], "2026-06-10", now, getState("OH"), prior);
    expect(p.overLimitMinutes).toBe(0);
  });
});
