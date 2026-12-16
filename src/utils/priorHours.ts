import type { PriorHours } from "@/types";
import type { StateRules } from "@/states";

/** Most any state asks for; anything past it is a typo */
const MAX_MINUTES = 200 * 60;

/** The hours fields as typed: "42.5", "42:30" (hours:minutes, as paper logs total them) or blank */
export interface PriorInput {
  total: string;
  night: string;
  weather: string;
  challenging: string;
}

export const EMPTY_PRIOR: PriorInput = { total: "", night: "", weather: "", challenging: "" };

const hm = (min: number) => (min % 60 === 0 ? String(min / 60) : `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`);

/** Saved earlier hours back into the fields */
export function priorInputOf(prior: PriorHours | undefined): PriorInput {
  if (!prior) return EMPTY_PRIOR;
  return {
    total: hm(prior.totalMinutes),
    night: prior.nightMinutes ? hm(prior.nightMinutes) : "",
    weather: prior.weatherMinutes ? hm(prior.weatherMinutes) : "",
    challenging: prior.challengingMinutes ? hm(prior.challengingMinutes) : "",
  };
}

/** Minutes from "42.5", "42:30" or "" (0); NaN when it isn't either */
export function parseHours(s: string): number {
  const t = s.trim();
  if (!t) return 0;
  const colon = /^(\d{1,3}):([0-5]\d)$/.exec(t);
  if (colon) return Number(colon[1]) * 60 + Number(colon[2]);
  if (!/^\d{0,3}(\.\d*)?$/.test(t)) return NaN;
  return Math.round(Number(t) * 60);
}

/**
 * The earlier hours to save from the fields, or what's wrong with them. Blank total = none (null),
 * which also clears hours saved before.
 */
export function buildPrior(
  input: PriorInput,
  rules: Pick<StateRules, "nightMinutes" | "weatherMinutes" | "challengingMinutes">,
  enteredBy: string,
  now: number
): { prior: PriorHours | null } | { error: string } {
  const total = parseHours(input.total);
  const night = rules.nightMinutes ? parseHours(input.night) : 0;
  const weather = rules.weatherMinutes ? parseHours(input.weather) : 0;
  const challenging = rules.challengingMinutes ? parseHours(input.challenging) : 0;
  if ([total, night, weather, challenging].some(Number.isNaN)) return { error: "Type the hours as a number, like 12.5 or 12:30" };
  if (total === 0) {
    return night || weather || challenging ? { error: "Fill in the total hours too" } : { prior: null };
  }
  if (total > MAX_MINUTES) return { error: "That's more hours than any state asks for. Check the total." };
  if (night > total || weather > total || challenging > total) return { error: "Part of the hours can't be more than the total" };
  return {
    prior: {
      totalMinutes: total,
      nightMinutes: night,
      ...(rules.weatherMinutes ? { weatherMinutes: weather } : {}),
      // Night driving counts toward Alaska's "night or bad weather" hours, so it's at least the night
      ...(rules.challengingMinutes ? { challengingMinutes: Math.max(challenging, night) } : {}),
      enteredBy,
      enteredAt: now,
    },
  };
}
