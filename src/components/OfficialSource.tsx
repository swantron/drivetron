import type { StateRules } from "@/states/types";

/**
 * Wherever the app states a state's requirements: the official page they come from, and that
 * Drivetron isn't the government. Google Play's Misleading Claims policy asks for both.
 */
export function OfficialSource({ rules, className = "" }: { rules: StateRules; className?: string }) {
  const source = rules.sources[0];
  return (
    <p className={`text-xs text-gray-500 dark:text-gray-400 ${className}`}>
      Official source:{" "}
      <a className="underline" href={source.url} target="_blank" rel="noreferrer">
        {source.label}
      </a>
      . Drivetron isn&apos;t a government app and isn&apos;t affiliated with any state agency.
    </p>
  );
}
