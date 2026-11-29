import { expect, test } from "@playwright/test";
import { accessAgeFor, buildForecastConfig, forecastParams, summarizeForecast } from "../src/monteCarlo/fromLedger";
import { normalizeForecastSettings, resolveForecastSettings, UK_STATE_PENSION_ANNUAL } from "../src/monteCarlo/settings";
import { runMonteCarloSimulation } from "../src/monteCarlo/simulation";
import { mergeLedgerStates } from "../src/sync/merge";
import { createInitialState } from "../src/finance";
import { normalizeState } from "../src/ledgerState";
import type { Account, LedgerState } from "../src/types";

// The Forecast tool's bridge from the ledger to the engine (docs/ACTUAL_FEATURES_PLAN.md, F6).

function account(overrides: Partial<Account>): Account {
  return {
    id: "isa",
    name: "Stocks ISA",
    accountClass: "investment",
    type: "isa",
    balance: 0,
    rate: 0,
    promoRate: 0,
    promoMonths: 0,
    promoAsOf: "2026-11",
    monthlyContribution: 0,
    creditLimit: 0,
    minimumPayment: 0,
    dueDay: 1,
    balanceAsOf: "2026-11",
    includeInNetWorth: true,
    color: "#2f7fdd",
    note: "",
    ...overrides,
  };
}

const settings = (overrides = {}) =>
  resolveForecastSettings(
    {
      currentAge: 40,
      retireAge: 60,
      targetAge: 90,
      publicPensionAnnual: 0,
      inflation: 0,
      ...overrides,
    },
    "UK",
    2000,
  );

function run(accounts: Account[], overrides = {}) {
  const resolved = settings(overrides);
  const config = buildForecastConfig(accounts, resolved);
  return {
    config,
    summary: summarizeForecast(
      runMonteCarloSimulation(forecastParams(config)),
      resolved.currentAge,
    ),
  };
}

test.describe("settings", () => {
  test("defaults by region, and ages kept in order", () => {
    const uk = resolveForecastSettings(undefined, "GB", 1834.4);
    expect(uk).toMatchObject({
      retireAge: 67,
      targetAge: 95,
      publicPensionAnnual: UK_STATE_PENSION_ANNUAL,
      retiredMonthlySpending: 1834,
      risk: "balanced",
    });
    expect(resolveForecastSettings(undefined, "US", 0)).toMatchObject({
      retireAge: 65,
      publicPensionAnnual: 0,
    });
    const odd = resolveForecastSettings({ currentAge: 70, retireAge: 60, targetAge: 65 }, "GB", 0);
    expect(odd).toMatchObject({ currentAge: 70, retireAge: 70, targetAge: 71 });
  });

  test("stored settings are cleaned, keeping unknown keys", () => {
    expect(
      normalizeForecastSettings({ currentAge: "41.6", risk: "wild", inflation: 50, future: 1 }),
    ).toEqual({ currentAge: 42, inflation: 10, future: 1 });
    expect(normalizeForecastSettings(null)).toBeUndefined();
  });

  test("they load with the ledger and merge field by field across devices", () => {
    const base = normalizeState({
      ...createInitialState(),
      forecast: { currentAge: 40 },
    } as LedgerState);
    expect(base.forecast).toEqual({ currentAge: 40 });
    const local = { ...base, forecast: { currentAge: 41 } };
    const remote = { ...base, forecast: { currentAge: 40, retireAge: 60 } };
    expect(mergeLedgerStates(base, local, remote).forecast).toEqual({
      currentAge: 41,
      retireAge: 60,
    });
  });
});

test.describe("pots from accounts", () => {
  test("only investments in net worth become pots, after the surplus pot", () => {
    const { config } = run([
      account({ id: "isa", balance: 10_000 }),
      account({ id: "cash", accountClass: "savings", type: "savings", balance: 5_000 }),
      account({ id: "hidden", balance: 9_000, includeInNetWorth: false }),
    ]);
    expect(config.pots.map((pot) => pot.id)).toEqual(["surplus", "isa"]);
    expect(config.pots[1].startingBalance).toBe(1_000_000);
  });

  test("pensions open at their access age and are taxed on the way out", () => {
    expect(accessAgeFor(account({ type: "pension" }))).toBe(57);
    expect(accessAgeFor(account({ type: "lisa" }))).toBe(60);
    expect(accessAgeFor(account({ type: "401k" }))).toBe(60);
    expect(accessAgeFor(account({ type: "isa" }))).toBeNull();
    const { config } = run([account({ id: "p", type: "pension", balance: 100 })]);
    expect(config.pots[1]).toMatchObject({ accessAge: 57, withdrawalTaxRate: 0.15 });
    // Already past the access age: open now.
    expect(
      run([account({ id: "p", type: "pension" })], { currentAge: 58, retireAge: 60 }).config.pots[1]
        .accessAge,
    ).toBeNull();
  });

  test("contributions stop the year before retirement; nothing is drawn while working", () => {
    const { config } = run([account({ monthlyContribution: 500 })]);
    expect(config.contributions).toEqual([
      expect.objectContaining({ potId: "isa", toAge: 59, annualAmount: 600_000 }),
    ]);
    expect(config.spendingPhases).toEqual([
      expect.objectContaining({ fromAge: null, annualWithdrawal: 0 }),
      expect.objectContaining({ fromAge: 60, annualWithdrawal: 2_400_000 }),
    ]);
  });

  test("State Pension is an income stream from its age", () => {
    const { config } = run([account({ balance: 1 })], {
      publicPensionAnnual: 12_000,
      publicPensionAge: 67,
    });
    expect(config.incomeStreams).toEqual([
      expect.objectContaining({ fromAge: 67, annualAmount: 1_200_000 }),
    ]);
  });
});

test.describe("results", () => {
  test("the same inputs always give the same answer", () => {
    const accounts = [account({ balance: 200_000, monthlyContribution: 800 })];
    expect(run(accounts).summary).toEqual(run(accounts).summary);
  });

  test("a big enough pot lasts in every future; an empty one in none", () => {
    expect(run([account({ balance: 5_000_000 })]).summary).toMatchObject({
      inTen: 10,
      medianRunOutAge: null,
    });
    const empty = run([account({ balance: 1_000 })]).summary;
    expect(empty.inTen).toBe(0);
    expect(empty.medianRunOutAge).toBe(61);
  });

  test("a pension locked past retirement cannot pay for the years before it opens", () => {
    const locked = run([account({ type: "pension", balance: 2_000_000 })], {
      retireAge: 50,
    }).summary;
    expect(locked.inTen).toBe(0);
    expect(locked.medianRunOutAge).toBe(51);
  });

  test("more spending, lower chance; State Pension helps", () => {
    const accounts = [account({ balance: 500_000 })];
    const base = run(accounts, { retiredMonthlySpending: 2500 }).summary.successRate;
    expect(run(accounts, { retiredMonthlySpending: 3500 }).summary.successRate).toBeLessThan(base);
    expect(
      run(accounts, {
        retiredMonthlySpending: 2500,
        publicPensionAnnual: 12_000,
        publicPensionAge: 67,
      }).summary.successRate,
    ).toBeGreaterThan(base);
  });

  test("bands run from today's age to the target, lowest to highest", () => {
    const { summary } = run([account({ balance: 400_000, monthlyContribution: 1000 })]);
    expect(summary.bands[0].age).toBe(40);
    expect(summary.bands.at(-1)!.age).toBe(90);
    for (const band of summary.bands) {
      expect(band.p10).toBeLessThanOrEqual(band.p50);
      expect(band.p50).toBeLessThanOrEqual(band.p90);
    }
  });
});
