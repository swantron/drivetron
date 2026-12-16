import type { Drive, PriorHours } from "@/types";
import { getState, type StateRules } from "@/states";
import { isBadWeather } from "@/utils/practice";
import { isInstructor } from "@/utils/instructors";
import { addMonths, parseLocalDate } from "@/utils/dates";

export { addMonths, formatDate, parseLocalDate } from "@/utils/dates";



/**
 * Minutes that count toward the state's hours. With a limit (Texas: 2 hours a day; North Carolina:
 * 10 hours a week), each calendar day or Sunday-to-Saturday week, by the drive's local start date,
 * counts up to it; night counts first within it, since the parent fills in the state's log and
 * would put the night time on it.
 */
export function countedMinutes(
  done: Drive[],
  limit?: StateRules["countLimit"]
): { totalMinutes: number; nightMinutes: number; weatherMinutes: number; challengingMinutes: number } {
  const len = (d: Drive) => d.dayMinutes + d.nightMinutes;
  // Night or bad weather (Alaska): a bad-weather drive counts whole, any other its night minutes
  const challenging = (d: Drive) => (isBadWeather(d) ? len(d) : d.nightMinutes);
  if (!limit) {
    return {
      totalMinutes: done.reduce((s, d) => s + len(d), 0),
      nightMinutes: done.reduce((s, d) => s + d.nightMinutes, 0),
      weatherMinutes: done.reduce((s, d) => s + (isBadWeather(d) ? len(d) : 0), 0),
      challengingMinutes: done.reduce((s, d) => s + challenging(d), 0),
    };
  }
  const days = new Map<string, { total: number; night: number; weather: number; challenging: number }>();
  for (const d of done) {
    const s = new Date(d.startedAt);
    // A week is keyed by its Sunday
    if (limit.per === "week") s.setDate(s.getDate() - s.getDay());
    const key = `${s.getFullYear()}-${s.getMonth()}-${s.getDate()}`;
    const day = days.get(key) ?? { total: 0, night: 0, weather: 0, challenging: 0 };
    day.total += len(d);
    day.night += d.nightMinutes;
    if (isBadWeather(d)) day.weather += len(d);
    day.challenging += challenging(d);
    days.set(key, day);
  }
  let totalMinutes = 0;
  let nightMinutes = 0;
  let weatherMinutes = 0;
  let challengingMinutes = 0;
  for (const day of days.values()) {
    totalMinutes += Math.min(day.total, limit.minutes);
    nightMinutes += Math.min(day.night, limit.minutes);
    weatherMinutes += Math.min(day.weather, limit.minutes);
    challengingMinutes += Math.min(day.challenging, limit.minutes);
  }
  return { totalMinutes, nightMinutes, weatherMinutes, challengingMinutes };
}

/**
 * Whether a state takes driving done before the log as a typed-in total. Not where a daily or weekly
 * limit applies (Texas, North Carolina): a lump sum can't be checked against it, so those hours go
 * in drive by drive.
 */
export const takesPriorHours = (rules: Pick<StateRules, "countLimit">) => !rules.countLimit;

/** The earlier hours that count under these rules (none where a limit applies) */
export function countedPrior(prior: PriorHours | undefined, rules: Pick<StateRules, "countLimit">): PriorHours | null {
  return prior && takesPriorHours(rules) && prior.totalMinutes > 0 ? prior : null;
}

export interface Progress {
  /** Minutes that count toward the state's hours (after any daily or weekly limit), earlier hours included */
  totalMinutes: number;
  nightMinutes: number;
  /** Of totalMinutes, driven before the log and entered as totals (0 when none, or the state has a limit) */
  priorMinutes: number;
  priorNightMinutes: number;
  /** Driving logged beyond the state's daily or weekly limit, which doesn't count (0 without one) */
  overLimitMinutes: number;
  /** Driving with an instructor, which the state doesn't count (Illinois; else 0) */
  instructorMinutes: number;
  totalRemaining: number;
  nightRemaining: number;
  /** Minutes on drives tagged with bad weather, for states that require some (else 0) */
  weatherMinutes: number;
  weatherRemaining: number;
  /** Minutes at night or in bad weather, for states that require some (Alaska; else 0) */
  challengingMinutes: number;
  challengingRemaining: number;
  driveCount: number;
  /** Earliest date the permit has been held long enough (the state's hold period) */
  holdDate: Date;
  /** Learner license expiry */
  /** null when the state gives the permit no term of its own */
  expiryDate: Date | null;
  /** When the hours will be done at the current pace; null if not enough history */
  projectedHoursDate: Date | null;
  /** Average logged minutes per week since the permit date */
  minutesPerWeek: number;
  /** Weeks of logging behind that pace (from the permit date or first drive, whichever is later); 0 with no drives */
  historyWeeks: number;
  /**
   * The weekly pace that would finish the hours by the hold date (or, once that's passed or out of
   * reach, by the permit's expiry); null when the hours are done or there's no date left to aim at
   */
  neededPace: { minutesPerWeek: number; by: Date; target: "hold" | "expiry" } | null;
  hoursDone: boolean;
  /** Hours done and hold passed: ready to take form 21-1600 to the exam station */
  eligible: boolean;
  conditionCounts: Record<string, number>;
  skillCounts: Record<string, number>;
}

const WEEK_MS = 7 * 86400000;

/** Weeks of logging before the pace is steady enough to warn that it runs past the permit's expiry */
export const MIN_HISTORY_WEEKS = 4;

/** Past this weekly pace, aiming at the hold date isn't realistic, so aim at the expiry instead */
const MAX_REASONABLE_PACE_MINUTES = 10 * 60;

/**
 * Minutes a week, rounded up to the quarter hour, to drive `remaining` by the hold date, or by the
 * permit's expiry once the hold has passed or would need more than 10 hours a week.
 */
export function paceNeeded(
  remaining: number,
  holdDate: Date,
  expiryDate: Date | null,
  now: Date
): { minutesPerWeek: number; by: Date; target: "hold" | "expiry" } | null {
  if (remaining <= 0) return null;
  const perWeek = (by: Date) => Math.ceil(remaining / Math.max(1, (by.getTime() - now.getTime()) / WEEK_MS) / 15) * 15;
  const expiryAhead = expiryDate && expiryDate > now ? expiryDate : null;
  if (holdDate > now) {
    const pace = perWeek(holdDate);
    if (pace <= MAX_REASONABLE_PACE_MINUTES || !expiryAhead || expiryAhead <= holdDate) {
      return { minutesPerWeek: pace, by: holdDate, target: "hold" };
    }
  }
  return expiryAhead ? { minutesPerWeek: perWeek(expiryAhead), by: expiryAhead, target: "expiry" } : null;
}

export function computeProgress(
  drives: Drive[],
  permitDate: string,
  now: Date = new Date(),
  rules: StateRules = getState(null),
  priorHours?: PriorHours
): Progress {
  const REQUIRED_TOTAL_MINUTES = rules.totalMinutes;
  const REQUIRED_NIGHT_MINUTES = rules.nightMinutes;
  const done = drives.filter((d) => d.endedAt !== null);
  // Instructor drives stay in the log, but some states don't count them toward the hours
  const countable = rules.instructorTimeExcluded ? done.filter((d) => !isInstructor(d)) : done;
  const length = (list: Drive[]) => list.reduce((s, d) => s + d.dayMinutes + d.nightMinutes, 0);
  const loggedMinutes = length(countable);
  const instructorMinutes = length(done) - loggedMinutes;
  const counted = countedMinutes(countable, rules.countLimit);
  // Earlier hours add to what counts; with no breakdown given, none of them are night or weather
  const prior = countedPrior(priorHours, rules);
  const priorMinutes = prior?.totalMinutes ?? 0;
  const priorNightMinutes = prior?.nightMinutes ?? 0;
  const totalMinutes = counted.totalMinutes + priorMinutes;
  const nightMinutes = counted.nightMinutes + priorNightMinutes;
  const weatherMinutes = rules.weatherMinutes ? counted.weatherMinutes + (prior?.weatherMinutes ?? 0) : 0;
  const totalRemaining = Math.max(0, REQUIRED_TOTAL_MINUTES - totalMinutes);
  const nightRemaining = Math.max(0, REQUIRED_NIGHT_MINUTES - nightMinutes);
  const weatherRemaining = Math.max(0, (rules.weatherMinutes ?? 0) - weatherMinutes);
  const challengingMinutes = rules.challengingMinutes ? counted.challengingMinutes + (prior?.challengingMinutes ?? 0) : 0;
  const challengingRemaining = Math.max(0, (rules.challengingMinutes ?? 0) - challengingMinutes);

  const permit = parseLocalDate(permitDate);
  const holdDate = addMonths(permit, rules.holdMonths);
  holdDate.setDate(holdDate.getDate() + (rules.holdExtraDays ?? 0));
  const expiryDate = rules.permitValidMonths === null ? null : addMonths(permit, rules.permitValidMonths);

  // Pace from the permit date (or first drive, if logging started later), at least one week. Earlier
  // hours were driven since the permit, so with them the pace runs from the permit date.
  const firstDrive = done.reduce((min, d) => Math.min(min, d.startedAt), Infinity);
  const paceStart = prior
    ? Math.min(permit.getTime(), now.getTime())
    : Math.max(permit.getTime(), Number.isFinite(firstDrive) ? Math.min(firstDrive, now.getTime()) : now.getTime());
  const historyWeeks = (now.getTime() - paceStart) / WEEK_MS;
  const weeks = Math.max(1, historyWeeks);
  const minutesPerWeek = totalMinutes / weeks;

  const hoursDone = totalRemaining === 0 && nightRemaining === 0 && weatherRemaining === 0 && challengingRemaining === 0;
  let projectedHoursDate: Date | null = null;
  if (hoursDone) {
    projectedHoursDate = now;
  } else if (minutesPerWeek > 0 && (done.length >= 2 || prior)) {
    // Night hours can lag behind total; project whichever finishes last at the overall rate,
    // scaling night by the share of driving that has been at night so far.
    const nightShare = totalMinutes > 0 ? nightMinutes / totalMinutes : 0;
    const weeksForTotal = totalRemaining / minutesPerWeek;
    const weeksForNight = nightRemaining === 0 ? 0 : nightShare > 0 ? nightRemaining / (minutesPerWeek * nightShare) : Infinity;
    // Bad-weather hours aren't projected: they wait on the weather, not the pace. The card notes them.
    const weeksNeeded = Math.max(weeksForTotal, weeksForNight);
    if (Number.isFinite(weeksNeeded)) {
      projectedHoursDate = new Date(now.getTime() + weeksNeeded * 7 * 86400000);
    }
  }

  const neededPace = hoursDone ? null : paceNeeded(Math.max(totalRemaining, nightRemaining), holdDate, expiryDate, now);

  const conditionCounts: Record<string, number> = {};
  const skillCounts: Record<string, number> = {};
  for (const d of done) {
    for (const c of d.conditions) conditionCounts[c] = (conditionCounts[c] ?? 0) + 1;
    for (const s of d.skills) skillCounts[s] = (skillCounts[s] ?? 0) + 1;
  }

  return {
    totalMinutes,
    nightMinutes,
    priorMinutes,
    priorNightMinutes,
    overLimitMinutes: loggedMinutes - counted.totalMinutes,
    instructorMinutes,
    totalRemaining,
    nightRemaining,
    weatherMinutes,
    weatherRemaining,
    challengingMinutes,
    challengingRemaining,
    driveCount: done.length,
    holdDate,
    expiryDate,
    projectedHoursDate,
    minutesPerWeek,
    historyWeeks,
    neededPace,
    hoursDone,
    eligible: hoursDone && now.getTime() >= holdDate.getTime(),
    conditionCounts,
    skillCounts,
  };
}

export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}


export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase())
    .slice(0, 3)
    .join("");
}

/**
 * With a daily or weekly limit (Texas, North Carolina), how many of each drive's minutes count.
 * Each day's or week's allowance goes to its drives in the order they were driven. Instructor drives
 * count 0 where the state excludes them (Illinois). Drives that count in full aren't in the map.
 */
export function countedPerDrive(
  done: Drive[],
  rules: Pick<StateRules, "countLimit" | "instructorTimeExcluded">
): Map<string, number> {
  const out = new Map<string, number>();
  const finished = done.filter((x) => x.endedAt !== null);
  // Where instructor time doesn't count (Illinois), none of those drives' minutes do
  const instructorExcluded = (d: Drive) => !!rules.instructorTimeExcluded && isInstructor(d);
  for (const d of finished) if (instructorExcluded(d)) out.set(d.id, 0);
  const limit = rules.countLimit;
  if (!limit) return out;
  const used = new Map<string, number>();
  for (const d of finished.filter((x) => !instructorExcluded(x)).sort((a, b) => a.startedAt - b.startedAt)) {
    const s = new Date(d.startedAt);
    if (limit.per === "week") s.setDate(s.getDate() - s.getDay());
    const key = `${s.getFullYear()}-${s.getMonth()}-${s.getDate()}`;
    const len = d.dayMinutes + d.nightMinutes;
    const before = used.get(key) ?? 0;
    const counts = Math.max(0, Math.min(len, limit.minutes - before));
    used.set(key, before + len);
    if (counts < len) out.set(d.id, counts);
  }
  return out;
}
