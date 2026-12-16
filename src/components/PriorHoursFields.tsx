"use client";

import type { StateRules } from "@/states";
import type { PriorInput } from "@/utils/priorHours";
import { input, label, muted } from "@/components/ui/styles";

/**
 * Hours driven before the log, as totals: for a family that finds Drivetron months into the permit
 * with the hours on paper (or in their heads). Asks only for the parts the state requires.
 */
export function PriorHoursFields({
  rules,
  value,
  onChange,
  idPrefix,
}: {
  rules: Pick<StateRules, "nightMinutes" | "weatherMinutes" | "challengingMinutes" | "instructorTimeExcluded" | "noHours">;
  value: PriorInput;
  onChange: (v: PriorInput) => void;
  idPrefix: string;
}) {
  const field = (key: keyof PriorInput, text: string) => (
    <div>
      <label className={label} htmlFor={`${idPrefix}-${key}`}>{text}</label>
      <input
        id={`${idPrefix}-${key}`}
        className={input}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0"
        value={value[key]}
        onChange={(e) => onChange({ ...value, [key]: e.target.value })}
      />
    </div>
  );
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-3">
        {field("total", rules.noHours ? "Hours practiced" : "Supervised hours")}
        {rules.nightMinutes > 0 && field("night", "Of them, at night")}
        {rules.weatherMinutes ? field("weather", "Of them, in bad weather") : null}
        {rules.challengingMinutes ? field("challenging", "At night or in bad weather") : null}
      </div>
      <p className={muted}>
        From your paper log, or your best count, like 12.5 or 12:30.
        {rules.instructorTimeExcluded && " Don't count driving-school lessons."} The printed log shows them as one line with
        your name, and the drives you log from here are listed one by one.
      </p>
    </div>
  );
}
