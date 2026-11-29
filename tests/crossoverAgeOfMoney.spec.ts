import { expect, test } from "@playwright/test";
import { ageOfMoney } from "../src/ageOfMoney";
import { crossoverLever, projectCrossover } from "../src/crossover";
import type { Account, ExpenseEntry, IncomeEntry, MonthBudget } from "../src/types";

// Crossover date and age of money (docs/ACTUAL_FEATURES_PLAN.md, F3 and F4).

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

const base = { monthlyExpenses: 2000, assumedReturn: 5, startMonth: "2026-11", inflation: 0 };

test.describe("crossover", () => {
  test("a pot already big enough has crossed", () => {
    // £2,000 a month at 4% needs £600,000.
    const result = projectCrossover({ ...base, accounts: [account({ balance: 650_000 })] });
    expect(result.target).toBe(600_000);
    expect(result.monthIndex).toBe(0);
    expect(result.monthKey).toBe("2026-11");
    expect(result.capacityNow).toBeCloseTo(2166.67, 1);
  });

  test("contributions alone at zero growth reach the target on the expected month", () => {
    const result = projectCrossover({
      ...base,
      assumedReturn: 0,
      accounts: [account({ balance: 0, monthlyContribution: 5000 })],
    });
    expect(result.monthIndex).toBe(120);
    expect(result.monthKey).toBe("2036-11");
    expect(result.points.at(-1)).toMatchObject({ monthIndex: 120, pot: 600_000 });
  });

  test("growth brings it forward; more spending pushes it back", () => {
    const accounts = [account({ balance: 100_000, monthlyContribution: 1000, rate: 6 })];
    const grow = projectCrossover({ ...base, accounts })!.monthIndex!;
    const spendMore = projectCrossover({ ...base, monthlyExpenses: 2500, accounts })!.monthIndex!;
    const flat = projectCrossover({
      ...base,
      accounts: [account({ balance: 100_000, monthlyContribution: 1000, rate: 0 })],
      assumedReturn: 0,
    })!.monthIndex!;
    expect(grow).toBeLessThan(flat);
    expect(spendMore).toBeGreaterThan(grow);
  });

  test("inflation is taken off returns, so the answer is in today's money", () => {
    const accounts = [account({ balance: 100_000, monthlyContribution: 1000, rate: 6 })];
    const nominal = projectCrossover({ ...base, accounts }).monthIndex!;
    const real = projectCrossover({ ...base, inflation: 2.5, accounts }).monthIndex!;
    expect(real).toBeGreaterThan(nominal);
  });

  test("cash savings and excluded accounts are not part of the pot", () => {
    const result = projectCrossover({
      ...base,
      accounts: [
        account({ id: "cash", accountClass: "savings", type: "savings", balance: 900_000 }),
        account({ id: "hidden", balance: 900_000, includeInNetWorth: false }),
      ],
    });
    expect(result.potNow).toBe(0);
    expect(result.monthIndex).toBeNull();
  });

  test("never crossing within the horizon gives null", () => {
    expect(
      projectCrossover({
        ...base,
        maxYears: 5,
        accounts: [account({ balance: 1000, monthlyContribution: 10 })],
      }).monthIndex,
    ).toBeNull();
  });

  test("the lever says how many months more saving brings it forward", () => {
    const inputs = {
      ...base,
      assumedReturn: 0,
      accounts: [account({ monthlyContribution: 5000 })],
    };
    // £6,000 a month instead of £5,000: 100 months instead of 120.
    expect(crossoverLever(inputs, 1000)).toBe(20);
  });
});

function income(date: string, amount: number, overrides: Partial<IncomeEntry> = {}): IncomeEntry {
  return {
    id: `i-${date}-${amount}`,
    source: "Pay",
    amount,
    color: "#1baf7a",
    recurring: false,
    date,
    ...overrides,
  };
}

function spend(date: string, amount: number, overrides: Partial<ExpenseEntry> = {}): ExpenseEntry {
  return {
    id: `e-${date}-${amount}`,
    name: "Spend",
    category: "",
    amount,
    color: "#2f7fdd",
    recurring: false,
    date,
    ...overrides,
  };
}

function ledger(rows: Array<IncomeEntry | ExpenseEntry>): Record<string, MonthBudget> {
  const months: Record<string, MonthBudget> = {};
  for (const row of rows) {
    const key = row.date!.slice(0, 7);
    months[key] ??= { incomes: [], expenses: [], note: "" };
    if ("source" in row) months[key].incomes.push(row);
    else months[key].expenses.push(row);
  }
  return months;
}

test.describe("age of money", () => {
  test("money spent ten days after it arrived is ten days old", () => {
    const rows = [
      income("2026-09-01", 3000),
      ...Array.from({ length: 10 }, (_, index) => spend("2026-09-11", 100 + index)),
    ];
    expect(ageOfMoney(ledger(rows), "2026-11-01").days).toBe(10);
  });

  test("the oldest money goes first", () => {
    // £300 arrives on 1 Sep and £300 on 21 Sep; three £200 bills on 1 Oct take the oldest first:
    // 30 days, then half 30 and half 10 (20), then 10. The average is 20.
    const rows = [income("2026-09-01", 300), income("2026-09-21", 300), spend("2026-10-01", 200), spend("2026-10-01", 200.0), spend("2026-10-01", 199.99)];
    expect(ageOfMoney(ledger(rows), "2026-11-01").days).toBe(20);
  });

  test("spending before any income is recorded cannot be aged", () => {
    const rows = [spend("2026-09-01", 50), income("2026-09-02", 300), spend("2026-10-01", 10), spend("2026-10-01", 10), spend("2026-10-01", 10)];
    const result = ageOfMoney(ledger(rows), "2026-11-01");
    expect(result.unaged).toBe(1);
    expect(result.days).toBe(29);
  });

  test("plans, future rows and moves between own accounts are left out", () => {
    const rows = [
      income("2026-09-01", 3000),
      income("2026-09-05", 5000, { fromAccountId: "savings" }),
      spend("2026-09-11", 100),
      spend("2026-09-11", 100),
      spend("2026-09-11", 100),
      spend("2026-09-12", 2000, { toAccountId: "isa" }),
      spend("2026-09-20", 500, { planned: true }),
      spend("2026-12-01", 500),
    ];
    expect(ageOfMoney(ledger(rows), "2026-11-01").days).toBe(10);
  });

  test("nothing to say with under a month of history", () => {
    expect(
      ageOfMoney(
        ledger([
          income("2026-11-01", 100),
          spend("2026-11-02", 1),
          spend("2026-11-02", 1),
          spend("2026-11-02", 1),
        ]),
        "2026-11-10",
      ).days,
    ).toBeNull();
  });

  test("history gives the figure at the end of each recent month", () => {
    const rows = [
      income("2026-08-01", 5000),
      spend("2026-08-06", 10),
      spend("2026-08-06", 10),
      spend("2026-08-06", 10),
      spend("2026-09-01", 10),
      spend("2026-09-01", 10),
      spend("2026-09-01", 10),
    ];
    const result = ageOfMoney(ledger(rows), "2026-10-15");
    expect(result.history).toEqual([
      { monthKey: "2026-08", days: 5 },
      { monthKey: "2026-09", days: 18 },
      { monthKey: "2026-10", days: 18 },
    ]);
  });
});
