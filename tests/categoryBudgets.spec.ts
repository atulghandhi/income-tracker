import { expect, test } from "@playwright/test";
import {
  budgetSignals,
  carriedInto,
  categoryBudgetStatus,
  findBudget,
  monthBudgetStatuses,
  normalizeCategoryBudgets,
  removeCategoryBudget,
  renameBudgetCategory,
  setCategoryBudget,
} from "../src/categoryBudgets";
import { createInitialState } from "../src/finance";
import { normalizeState } from "../src/ledgerState";
import { recommendWidgets } from "../src/widgetRecs";
import { mergeLedgerStates } from "../src/sync/merge";
import type { CategoryBudget, ExpenseEntry, LedgerState, MonthBudget } from "../src/types";

// Category budgets (docs/ACTUAL_FEATURES_PLAN.md, F2).

const NOW = "2026-11-10T09:00:00.000Z";

function expense(
  id: string,
  category: string,
  amount: number,
  overrides: Partial<ExpenseEntry> = {},
): ExpenseEntry {
  return {
    id,
    name: id,
    category,
    amount,
    color: "#2f7fdd",
    recurring: false,
    date: "2026-11-05",
    ...overrides,
  };
}

function month(expenses: ExpenseEntry[]): MonthBudget {
  return { incomes: [], expenses, note: "" };
}

function budget(overrides: Partial<CategoryBudget> = {}): CategoryBudget {
  return {
    id: "b1",
    category: "Groceries",
    amount: 400,
    startMonth: "2026-09",
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

test.describe("budget status", () => {
  test("counts what the folder counts, with plans apart from spending", () => {
    const months = {
      "2026-11": month([
        expense("tesco", "Groceries", 220),
        expense("aldi", "groceries ", 60),
        expense("shop", "Groceries", 40, { planned: true }),
        expense("rent", "Housing", 900),
      ]),
    };
    const status = categoryBudgetStatus(budget(), months, "2026-11")!;
    expect(status).toMatchObject({
      limit: 400,
      carried: 0,
      available: 400,
      spent: 280,
      planned: 40,
      remaining: 80,
      tone: "good",
    });
    expect(status.ratio).toBeCloseTo(0.8);
  });

  test("tone warns from 85% and turns red once over", () => {
    expect(
      categoryBudgetStatus(
        budget(),
        { "2026-11": month([expense("a", "Groceries", 350)]) },
        "2026-11",
      )!.tone,
    ).toBe("warning");
    expect(
      categoryBudgetStatus(
        budget(),
        { "2026-11": month([expense("a", "Groceries", 400)]) },
        "2026-11",
      )!.tone,
    ).toBe("warning");
    const over = categoryBudgetStatus(
      budget(),
      { "2026-11": month([expense("a", "Groceries", 430)]) },
      "2026-11",
    )!;
    expect(over.tone).toBe("danger");
    expect(over.remaining).toBe(-30);
  });

  test("months before the budget was set have no budget", () => {
    expect(
      categoryBudgetStatus(budget({ startMonth: "2026-11" }), { "2026-10": month([]) }, "2026-10"),
    ).toBeNull();
  });

  test("an override changes one month only", () => {
    const b = budget({ overrides: { "2026-12": 600 } });
    expect(categoryBudgetStatus(b, {}, "2026-12")!.limit).toBe(600);
    expect(categoryBudgetStatus(b, {}, "2026-11")!.limit).toBe(400);
  });

  test("rollover carries unspent money and overspending forward", () => {
    const months = {
      "2026-09": month([expense("a", "Groceries", 300)]), // +100
      "2026-10": month([expense("b", "Groceries", 450)]), // -50
      "2026-11": month([expense("c", "Groceries", 100)]),
    };
    const b = budget({ rollover: true });
    expect(carriedInto(b, months, "2026-11")).toBe(50);
    expect(categoryBudgetStatus(b, months, "2026-11")).toMatchObject({
      carried: 50,
      available: 450,
      remaining: 350,
    });
    expect(categoryBudgetStatus(budget(), months, "2026-11")!.carried).toBe(0);
  });

  test("rollover skips months the ledger never held and looks back a year at most", () => {
    const months = { "2026-11": month([]) };
    expect(carriedInto(budget({ rollover: true, startMonth: "2026-01" }), months, "2026-11")).toBe(
      0,
    );
    const longAgo: Record<string, MonthBudget> = {};
    for (let index = 1; index <= 9; index += 1) longAgo[`2025-0${index}`] = month([]);
    for (const key of ["2025-10", "2025-11", "2025-12"]) longAgo[key] = month([]);
    for (let index = 1; index <= 9; index += 1) longAgo[`2026-0${index}`] = month([]);
    longAgo["2026-10"] = month([]);
    // Only Nov 2025 – Oct 2026 count: 12 months × £400.
    expect(carriedInto(budget({ rollover: true, startMonth: "2024-01" }), longAgo, "2026-11")).toBe(
      4800,
    );
  });

  test("statuses are listed closest to their limit first", () => {
    const state = {
      categoryBudgets: [budget(), budget({ id: "b2", category: "Eating out", amount: 100 })],
      months: {
        "2026-11": month([expense("a", "Groceries", 100), expense("b", "Eating out", 95)]),
      },
    };
    expect(monthBudgetStatuses(state, "2026-11").map((status) => status.category)).toEqual([
      "Eating out",
      "Groceries",
    ]);
  });
});

test.describe("editing budgets", () => {
  test("setting creates one budget per category, starting this month", () => {
    const list = setCategoryBudget(
      undefined,
      { category: " Groceries ", amount: 400.004, rollover: false, onlyThisMonth: false },
      "2026-11",
      NOW,
    );
    expect(list).toEqual([
      expect.objectContaining({
        category: "Groceries",
        amount: 400,
        startMonth: "2026-11",
        createdAt: NOW,
      }),
    ]);
    const again = setCategoryBudget(
      list,
      { category: "groceries", amount: 450, rollover: true, onlyThisMonth: false },
      "2026-12",
      NOW,
    );
    expect(again).toHaveLength(1);
    expect(again[0]).toMatchObject({ amount: 450, rollover: true, startMonth: "2026-11" });
  });

  test("this month only writes an override; a standing change clears that month's override", () => {
    let list = setCategoryBudget(
      undefined,
      { category: "Groceries", amount: 400, rollover: false, onlyThisMonth: false },
      "2026-11",
      NOW,
    );
    list = setCategoryBudget(
      list,
      { category: "Groceries", amount: 700, rollover: false, onlyThisMonth: true },
      "2026-12",
      NOW,
    );
    expect(list[0].amount).toBe(400);
    expect(list[0].overrides).toEqual({ "2026-12": 700 });
    list = setCategoryBudget(
      list,
      { category: "Groceries", amount: 500, rollover: false, onlyThisMonth: false },
      "2026-12",
      NOW,
    );
    expect(list[0].amount).toBe(500);
    // December's one-off override is gone; November keeps the £400 it had (history is kept).
    expect(list[0].overrides).toEqual({ "2026-11": 400 });
  });

  test("a standing change made in an earlier month covers that month", () => {
    let list = setCategoryBudget(
      undefined,
      { category: "Groceries", amount: 400, rollover: false, onlyThisMonth: false },
      "2026-11",
      NOW,
    );
    list = setCategoryBudget(
      list,
      { category: "Groceries", amount: 400, rollover: false, onlyThisMonth: false },
      "2026-08",
      NOW,
    );
    expect(list[0].startMonth).toBe("2026-08");
  });

  test("removing drops the category's budget", () => {
    expect(
      removeCategoryBudget([budget(), budget({ id: "b2", category: "Fuel" })], "groceries").map(
        (b) => b.category,
      ),
    ).toEqual(["Fuel"]);
  });

  test("a rename takes the budget along; renaming onto a budgeted category keeps that one", () => {
    expect(renameBudgetCategory([budget()], "Groceries", "Food shop", NOW)[0].category).toBe(
      "Food shop",
    );
    const merged = renameBudgetCategory(
      [budget(), budget({ id: "b2", category: "Food" })],
      "Groceries",
      "Food",
      NOW,
    );
    expect(merged.map((b) => b.id)).toEqual(["b2"]);
    expect(
      findBudget(renameBudgetCategory([budget()], "Groceries", "groceries", NOW), "GROCERIES")
        ?.category,
    ).toBe("groceries");
  });
});

test.describe("storage and sync", () => {
  test("normalising drops bad budgets and keeps the newest per category", () => {
    const cleaned = normalizeCategoryBudgets([
      { id: "x", category: "", amount: 10 },
      { id: "y", category: "Fuel", amount: -1 },
      {
        id: "a",
        category: "Fuel",
        amount: 80,
        startMonth: "2026-11",
        updatedAt: "2026-11-01T00:00:00Z",
        overrides: { "2026-12": 90, bad: 3, "2026-13": 4 },
      },
      {
        id: "b",
        category: "fuel",
        amount: 120,
        startMonth: "nope",
        updatedAt: "2026-11-05T00:00:00Z",
        rollover: "yes",
      },
      { id: "c", category: "Pets", amount: 30, startMonth: "2026-10", futureField: 1 },
    ])!;
    expect(cleaned.map((b) => [b.id, b.amount, b.startMonth, b.rollover])).toEqual([
      ["b", 120, "1970-01", undefined],
      ["c", 30, "2026-10", undefined],
    ]);
    expect((cleaned[1] as unknown as Record<string, unknown>).futureField).toBe(1);
    expect(normalizeCategoryBudgets(undefined)).toBeUndefined();
  });

  test("a ledger without budgets stays without them", () => {
    const state = normalizeState(createInitialState());
    expect("categoryBudgets" in state).toBe(false);
  });

  test("two devices budgeting different categories, and different months, both keep their change", () => {
    const base = normalizeState({
      ...createInitialState(),
      categoryBudgets: [budget()],
    } as LedgerState);
    const local = {
      ...base,
      categoryBudgets: [
        budget({ overrides: { "2026-12": 650 } }),
        budget({ id: "b2", category: "Fuel", amount: 120 }),
      ],
    };
    const remote = { ...base, categoryBudgets: [budget({ overrides: { "2027-01": 300 } })] };
    const merged = mergeLedgerStates(base, local, remote, NOW);
    expect(merged.categoryBudgets?.map((b) => b.id).sort()).toEqual(["b1", "b2"]);
    expect(merged.categoryBudgets?.find((b) => b.id === "b1")?.overrides).toEqual({
      "2026-12": 650,
      "2027-01": 300,
    });
  });

  test("a budget deleted on one device and untouched on the other is deleted", () => {
    const base = normalizeState({
      ...createInitialState(),
      categoryBudgets: [budget()],
    } as LedgerState);
    const merged = mergeLedgerStates(base, { ...base, categoryBudgets: [] }, base, NOW);
    expect(merged.categoryBudgets).toEqual([]);
  });

  test("merging two ledgers without budgets adds no key", () => {
    const base = normalizeState(createInitialState());
    expect("categoryBudgets" in mergeLedgerStates(base, base, base, NOW)).toBe(false);
  });
});

test.describe("dashboard", () => {
  const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

  test("warns about budgets that are over, and ones running ahead of the month", () => {
    const state = {
      categoryBudgets: [budget(), budget({ id: "b2", category: "Eating out", amount: 100 }), budget({ id: "b3", category: "Fuel", amount: 200 })],
      months: { "2026-11": month([expense("a", "Groceries", 340), expense("b", "Eating out", 130), expense("c", "Fuel", 20)]) },
    };
    const signals = budgetSignals(monthBudgetStatuses(state, "2026-11"), "2026-11", "2026-11-10", gbp);
    expect(signals.map((signal) => [signal.id, signal.tone])).toEqual([
      ["budget-over-eating-out-2026-11", "danger"],
      ["budget-pace-groceries-2026-11", "warning"],
    ]);
    expect(signals[0].summary).toBe("£30.00 over its £100.00 budget.");
    expect(signals[1].summary).toBe("85% of its budget is spent with 20 days to go.");
  });

  test("a past month only warns about overspending, not pace", () => {
    const state = { categoryBudgets: [budget()], months: { "2026-10": month([expense("a", "Groceries", 390)]) } };
    expect(budgetSignals(monthBudgetStatuses(state, "2026-10"), "2026-10", "2026-11-02", gbp)).toEqual([]);
  });

  test("the Budgets widget is suggested once a budget exists", () => {
    const inputs = { hasIncomeAndSpending: false, debtCount: 0, goalCount: 0, recurringCount: 0, accountCount: 0, monthsWithData: 0, salaryEntered: false, hasRetirementAccount: false, signalCount: 0 };
    expect(recommendWidgets(inputs).map((rec) => rec.id)).not.toContain("budgets");
    expect(recommendWidgets({ ...inputs, budgetCount: 2 })).toContainEqual({ id: "budgets", reason: "Track your 2 budgets" });
  });
});
