import type { RegionKey } from "../region";
// The Forecast tool's saved answers (docs/ACTUAL_FEATURES_PLAN.md, F6). Kept apart from the
// engine so loading a ledger never pulls the simulation in.

export type ForecastRisk = "cautious" | "balanced" | "adventurous";
export type ForecastReturnModel = "normal" | "historical-block-bootstrap";

// Saved on the ledger (synced, merged field by field). Every field is optional: an unset field
// falls back to forecastDefaults, so nothing is stored until the person changes something.
export type ForecastSettings = {
  currentAge?: number;
  retireAge?: number;
  // Age the money has to last to.
  targetAge?: number;
  // Monthly spending once retired, today's money; unset = today's regular spending.
  retiredMonthlySpending?: number;
  // State Pension (UK) or Social Security (US) a year, today's money, and the age it starts.
  publicPensionAnnual?: number;
  publicPensionAge?: number;
  risk?: ForecastRisk;
  returnModel?: ForecastReturnModel;
  // % a year.
  inflation?: number;
  runs?: number;
};

export type ResolvedForecastSettings = Required<ForecastSettings>;

// Full new State Pension for 2026/27 (£241.30 a week) with 35 qualifying years. Social Security
// depends on a person's record, so the US starts at 0 and asks for the figure from their statement.
export const UK_STATE_PENSION_ANNUAL = 12_548;
export const UK_STATE_PENSION_AGE = 67;
export const US_FULL_RETIREMENT_AGE = 67;


export function forecastDefaults(
  region: RegionKey,
  monthlySpending: number,
): ResolvedForecastSettings {
  return {
    currentAge: 40,
    retireAge: region === "GB" ? 67 : 65,
    targetAge: 95,
    retiredMonthlySpending: Math.max(0, Math.round(monthlySpending)),
    publicPensionAnnual: region === "GB" ? UK_STATE_PENSION_ANNUAL : 0,
    publicPensionAge: region === "GB" ? UK_STATE_PENSION_AGE : US_FULL_RETIREMENT_AGE,
    risk: "balanced",
    returnModel: "normal",
    inflation: 2.5,
    runs: 1000,
  };
}

function whole(value: unknown, min: number, max: number): number | undefined {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, Math.round(number))) : undefined;
}

function amount(value: unknown): number | undefined {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : undefined;
}

// Cleans stored settings; unknown keys are kept for newer clients.
export function normalizeForecastSettings(raw: unknown): ForecastSettings | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const item = raw as Record<string, unknown>;
  const cleaned: ForecastSettings = {
    currentAge: whole(item.currentAge, 16, 100),
    retireAge: whole(item.retireAge, 18, 100),
    targetAge: whole(item.targetAge, 50, 110),
    retiredMonthlySpending: amount(item.retiredMonthlySpending),
    publicPensionAnnual: amount(item.publicPensionAnnual),
    publicPensionAge: whole(item.publicPensionAge, 50, 80),
    risk: ["cautious", "balanced", "adventurous"].includes(item.risk as string)
      ? (item.risk as ForecastRisk)
      : undefined,
    returnModel:
      item.returnModel === "historical-block-bootstrap" || item.returnModel === "normal"
        ? item.returnModel
        : undefined,
    inflation:
      Number.isFinite(Number(item.inflation)) && item.inflation !== null && item.inflation !== ""
        ? Math.min(10, Math.max(0, Number(item.inflation)))
        : undefined,
    runs: whole(item.runs, 200, 10_000),
  };
  const kept = Object.fromEntries(
    Object.entries({ ...item, ...cleaned }).filter(([, value]) => value !== undefined),
  );
  return kept as ForecastSettings;
}

export function resolveForecastSettings(
  stored: ForecastSettings | undefined,
  region: RegionKey,
  monthlySpending: number,
): ResolvedForecastSettings {
  const defaults = forecastDefaults(region, monthlySpending);
  const merged = {
    ...defaults,
    ...Object.fromEntries(Object.entries(stored ?? {}).filter(([, value]) => value !== undefined)),
  };
  // Ages that make sense together: retirement after today, the target after retirement.
  const currentAge = merged.currentAge;
  const retireAge = Math.max(currentAge, merged.retireAge);
  const targetAge = Math.max(retireAge + 1, currentAge + 1, merged.targetAge);
  return { ...merged, currentAge, retireAge, targetAge } as ResolvedForecastSettings;
}

