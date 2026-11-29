import { accountInflow, monthlyRateFromAnnual, shiftMonth } from "./finance";
import type { Account } from "./types";

// The crossover point (docs/ACTUAL_FEATURES_PLAN.md, F3): the month the money in investments could
// pay for the life the ledger shows, at a sustainable withdrawal rate. The idea follows Actual
// Budget's Crossover report; the projection is this app's own. Everything is in today's money:
// returns are reduced by inflation and spending is held flat.

export type CrossoverInputs = {
  accounts: Account[];
  // Recurring monthly spending (the run rate), in today's money.
  monthlyExpenses: number;
  // Return used for an investment account with no rate of its own, % a year.
  assumedReturn: number;
  // Sustainable share of the pot to spend each year, e.g. 0.04.
  withdrawalRate?: number;
  inflation?: number;
  // Added to every month's contributions, to show what a change would do.
  extraMonthly?: number;
  startMonth: string;
  maxYears?: number;
};

export type CrossoverPoint = {
  monthIndex: number;
  monthKey: string;
  pot: number;
  capacity: number;
};

export type CrossoverResult = {
  // Investable today, and what it could pay each month today.
  potNow: number;
  capacityNow: number;
  // The pot needed: a year's spending divided by the withdrawal rate.
  target: number;
  // 0 = already crossed; null = not within maxYears (or no investments and no contributions).
  monthIndex: number | null;
  monthKey: string | null;
  // One point a year, for the chart.
  points: CrossoverPoint[];
  monthlyContributions: number;
};

export const DEFAULT_WITHDRAWAL_RATE = 0.04;
export const DEFAULT_INFLATION = 2.5;

// Investments, pensions and tax-advantaged accounts. Cash savings are a buffer, not a pot to live on.
export function isInvestable(account: Account): boolean {
  return account.accountClass === "investment" && account.includeInNetWorth !== false;
}

export function projectCrossover({
  accounts,
  monthlyExpenses,
  assumedReturn,
  withdrawalRate = DEFAULT_WITHDRAWAL_RATE,
  inflation = DEFAULT_INFLATION,
  extraMonthly = 0,
  startMonth,
  maxYears = 60,
}: CrossoverInputs): CrossoverResult {
  const rate = Math.min(0.1, Math.max(0.01, withdrawalRate));
  const pots = accounts.filter(isInvestable).map((account) => ({
    balance: Math.max(0, account.balance || 0),
    contribution: Math.max(0, accountInflow(account, {})),
    realRate: (account.rate > 0 ? account.rate : assumedReturn) - inflation,
  }));
  // Extra money goes in at the average real rate of what is held (or the assumed one).
  const averageRate = pots.length
    ? pots.reduce((sum, pot) => sum + pot.realRate, 0) / pots.length
    : assumedReturn - inflation;
  if (extraMonthly > 0)
    pots.push({ balance: 0, contribution: extraMonthly, realRate: averageRate });

  const spending = Math.max(0, monthlyExpenses);
  const target = (spending * 12) / rate;
  const monthlyContributions = pots.reduce((sum, pot) => sum + pot.contribution, 0);
  const total = () => pots.reduce((sum, pot) => sum + pot.balance, 0);
  const capacityOf = (pot: number) => (pot * rate) / 12;

  const potNow = total();
  const points: CrossoverPoint[] = [
    { monthIndex: 0, monthKey: startMonth, pot: potNow, capacity: capacityOf(potNow) },
  ];
  let crossed: number | null = spending <= 0 || potNow >= target ? 0 : null;

  const horizon = Math.max(1, Math.round(maxYears)) * 12;
  if (crossed === null && (potNow > 0 || monthlyContributions > 0)) {
    for (let month = 1; month <= horizon; month += 1) {
      for (const pot of pots) {
        pot.balance += pot.contribution;
        pot.balance *= 1 + monthlyRateFromAnnual(pot.realRate);
        pot.balance = Math.max(0, pot.balance);
      }
      const pot = total();
      if (month % 12 === 0)
        points.push({
          monthIndex: month,
          monthKey: shiftMonth(startMonth, month),
          pot,
          capacity: capacityOf(pot),
        });
      if (pot >= target) {
        crossed = month;
        if (month % 12 !== 0)
          points.push({
            monthIndex: month,
            monthKey: shiftMonth(startMonth, month),
            pot,
            capacity: capacityOf(pot),
          });
        break;
      }
    }
  }

  return {
    potNow: round(potNow),
    capacityNow: round(capacityOf(potNow)),
    target: round(target),
    monthIndex: crossed,
    monthKey: crossed === null ? null : shiftMonth(startMonth, crossed),
    points: points.map((point) => ({
      ...point,
      pot: round(point.pot),
      capacity: round(point.capacity),
    })),
    monthlyContributions: round(monthlyContributions),
  };
}

// How many months sooner the crossover comes with `extra` more invested each month. null when
// neither run crosses within the horizon.
export function crossoverLever(inputs: CrossoverInputs, extra: number): number | null {
  const base = projectCrossover(inputs);
  const boosted = projectCrossover({ ...inputs, extraMonthly: (inputs.extraMonthly ?? 0) + extra });
  if (boosted.monthIndex === null) return null;
  if (base.monthIndex === null) return null;
  return base.monthIndex - boosted.monthIndex;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
