import { isInvestable } from "../crossover";
import { accountInflow } from "../finance";
import type { Account, LedgerState } from "../types";
import type { ForecastRisk, ResolvedForecastSettings } from "./settings";
import {
  createMonteCarloPot,
  createMonteCarloSurplusPot,
  getMonteCarloHorizonYears,
  MONTE_CARLO_DEFAULTS,
  PRESET_ASSET_WEIGHTS,
  ALLOCATION_PRESETS,
  type MonteCarloConfig,
  type MonteCarloParams,
  type MonteCarloPot,
  type MonteCarloResult,
} from "./simulation";

// The Forecast tool's inputs (docs/ACTUAL_FEATURES_PLAN.md, F6): the person's accounts become the
// engine's pots, their regular spending its spending, and a few answers (age, when they stop work,
// State Pension or Social Security) fill the rest. Amounts are decimal in the ledger and integer
// minor units in the engine, so everything is converted here and nowhere else.

const RISK_PRESET: Record<ForecastRisk, "equity-40" | "equity-60" | "equity-80"> = {
  cautious: "equity-40",
  balanced: "equity-60",
  adventurous: "equity-80",
};

// Earliest age a pot can be drawn from, by account type. UK private pensions open at 57 from April
// 2028 and a Lifetime ISA at 60; US retirement accounts at 59½ (60 here, whole years); an HSA is
// spent on health costs before 65. ISAs and ordinary investments are open now.
export function accessAgeFor(account: Account): number | null {
  switch (account.type) {
    case "pension":
    case "sipp":
      return 57;
    case "lisa":
      return 60;
    case "401k":
    case "403b":
    case "traditional-ira":
    case "roth-ira":
      return 60;
    case "hsa":
      return 65;
    default:
      return null;
  }
}

// Effective tax on what is taken out, as a flat rate. A UK pension is 25% tax-free and the rest is
// income (20% basic rate → 15% overall); US pre-tax accounts are taxed as income (about 12–15%).
// ISAs, Roth accounts and money already taxed come out untaxed.
export function withdrawalTaxFor(account: Account): number {
  if (account.type === "pension" || account.type === "sipp") return 0.15;
  if (account.type === "401k" || account.type === "403b" || account.type === "traditional-ira")
    return account.taxTreatment === "roth" ? 0 : 0.15;
  return 0;
}

const minor = (value: number) => Math.round(Math.max(0, value) * 100);

export type ForecastPotSource = {
  id: string;
  name: string;
  balance: number;
  monthly: number;
  accessAge: number | null;
};

export function forecastPots(accounts: Account[]): ForecastPotSource[] {
  return accounts.filter(isInvestable).map((account) => ({
    id: account.id,
    name: account.name,
    balance: Math.max(0, account.balance || 0),
    monthly: Math.max(0, accountInflow(account, {})),
    accessAge: accessAgeFor(account),
  }));
}

export function buildForecastConfig(
  accounts: Account[],
  settings: ResolvedForecastSettings,
): MonteCarloConfig {
  const preset = RISK_PRESET[settings.risk];
  const investable = accounts.filter(isInvestable);
  const pots: MonteCarloPot[] = [
    createMonteCarloSurplusPot("surplus"),
    ...investable.map((account) => {
      const access = accessAgeFor(account);
      return {
        ...createMonteCarloPot(account.id),
        name: account.name,
        startingBalance: minor(account.balance),
        allocationPreset: preset,
        allocationStocks: PRESET_ASSET_WEIGHTS[preset].stocks,
        allocationBonds: PRESET_ASSET_WEIGHTS[preset].bonds,
        allocationCash: PRESET_ASSET_WEIGHTS[preset].cash,
        expectedReturnMean: ALLOCATION_PRESETS[preset].mean,
        returnStdDev: ALLOCATION_PRESETS[preset].stdDev,
        accessAge: access !== null && access > settings.currentAge ? access : null,
        accountId: account.id,
        withdrawalTaxRate: withdrawalTaxFor(account),
      } satisfies MonteCarloPot;
    }),
  ];
  // Contributions run until the year before stopping work, rising with inflation like pay.
  const lastWorkingAge = settings.retireAge - 1;
  const contributions =
    lastWorkingAge >= settings.currentAge
      ? investable
          .map((account) => ({ account, monthly: Math.max(0, accountInflow(account, {})) }))
          .filter(({ monthly }) => monthly > 0)
          .map(({ account, monthly }) => ({
            id: `contrib-${account.id}`,
            name: account.name,
            potId: account.id,
            fromAge: null,
            toAge: lastWorkingAge,
            annualAmount: minor(monthly * 12),
            adjustsWithInflation: true,
            sourceIncomeStreamId: null,
            beforeTax: false,
          }))
      : [];
  // Nothing is drawn while working (pay covers spending); retired spending from the retirement age.
  const retiring = settings.retireAge > settings.currentAge;
  const spendingPhases = [
    ...(retiring ? [{ id: "working", name: "Working", fromAge: null, annualWithdrawal: 0 }] : []),
    {
      id: "retired",
      name: "Retired",
      fromAge: retiring ? settings.retireAge : null,
      annualWithdrawal: minor(settings.retiredMonthlySpending * 12),
    },
  ];
  const incomeStreams =
    settings.publicPensionAnnual > 0
      ? [
          {
            id: "public-pension",
            name: "State Pension",
            fromAge:
              settings.publicPensionAge > settings.currentAge ? settings.publicPensionAge : null,
            toAge: null,
            annualAmount: minor(settings.publicPensionAnnual),
            adjustsWithInflation: true,
            // Usually within the personal allowance on its own; tax on pots is in their rate.
            taxRate: 0,
            taxableFraction: 1,
          },
        ]
      : [];
  return {
    ...MONTE_CARLO_DEFAULTS,
    pots,
    withdrawalStrategy: "proportional",
    returnModel: settings.returnModel,
    spendingPhases,
    contributions,
    incomeStreams,
    lumpSums: [],
    inflationMean: settings.inflation / 100,
    inflationStdDev: settings.returnModel === "normal" ? 0.01 : 0,
    taxModel: "flat",
    currentAge: settings.currentAge,
    targetAge: settings.targetAge,
    simulationCount: Math.max(200, Math.min(10_000, settings.runs)),
  };
}

export function forecastParams(config: MonteCarloConfig, seed = 1234): MonteCarloParams {
  const { targetAge: _targetAge, ...rest } = config;
  return {
    ...rest,
    horizonYears: getMonteCarloHorizonYears(config),
    seed,
    deflateToTodaysMoney: true,
  };
}

export type ForecastSummary = {
  // Out of ten, rounded: "in 9 of 10 futures".
  inTen: number;
  successRate: number;
  // Fan chart points by age, decimal amounts in today's money.
  bands: Array<{ age: number; p10: number; p50: number; p90: number }>;
  medianEnding: number;
  // Median age the money ran out in the futures where it did; null when it never did.
  medianRunOutAge: number | null;
};

export function summarizeForecast(result: MonteCarloResult, currentAge: number): ForecastSummary {
  const fromMinor = (value: number) => Math.round(value) / 100;
  return {
    inTen: Math.round(result.successRate * 10),
    successRate: result.successRate,
    bands: result.percentileBands.map((band) => ({
      age: currentAge + band.year,
      p10: fromMinor(band.p10),
      p50: fromMinor(band.p50),
      p90: fromMinor(band.p90),
    })),
    medianEnding: fromMinor(result.medianEndingBalance),
    medianRunOutAge:
      result.medianDepletionYear === null ? null : currentAge + result.medianDepletionYear,
  };
}

export function forecastHasPots(state: Pick<LedgerState, "accounts">): boolean {
  return state.accounts.some(isInvestable);
}
