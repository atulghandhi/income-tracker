import { expect, test } from "@playwright/test";
import { categoryUsage } from "../src/categoryBudgets";
import { buildCsvExport, createInitialState } from "../src/finance";
import { buildCategoryRows, buildExpenseGroups } from "../src/ledgerGroups";
import { calculateProjection } from "../src/finance";
import { normalizeState } from "../src/ledgerState";
import { allTags, entryTags, expenseParts, normalizeSplits, parseTags, splitRemaining, tagTotals, validSplits } from "../src/splits";
import { mergeLedgerStates } from "../src/sync/merge";
import type { ExpenseEntry, LedgerState, MonthBudget } from "../src/types";

// Split transactions and tags (docs/ACTUAL_FEATURES_PLAN.md, F8).

const expense = (id: string, category: string, amount: number, overrides: Partial<ExpenseEntry> = {}): ExpenseEntry => ({
  id,
  name: id,
  category,
  amount,
  color: "#000",
  recurring: false,
  date: "2026-11-05",
  ...overrides,
});

const amazon = expense("Amazon", "Shopping", 50, {
  splits: [
    { id: "a", category: "Shopping", amount: 30 },
    { id: "b", category: "Food", amount: 20 },
  ],
});

test.describe("splits", () => {
  test("a split only counts when its parts add up", () => {
    expect(validSplits(amazon)).toHaveLength(2);
    expect(validSplits({ ...amazon, amount: 55 })).toBeNull();
    expect(validSplits({ ...amazon, splits: [{ id: "a", category: "Food", amount: 50 }] })).toBeNull();
    expect(validSplits({ ...amazon, splits: [{ id: "a", category: "", amount: 30 }, { id: "b", category: "Food", amount: 20 }] })).toBeNull();
    expect(expenseParts({ ...amazon, amount: 55 })).toEqual([{ category: "Shopping", amount: 55 }]);
    expect(splitRemaining(50, [{ amount: 30 }, { amount: 12.5 }])).toBe(7.5);
  });

  test("folders total the parts; a part elsewhere shows as incoming", () => {
    const groups = buildExpenseGroups([amazon, expense("Tesco", "Food", 40)]);
    const food = groups.find((group) => group.category === "Food")!;
    const shopping = groups.find((group) => group.category === "Shopping")!;
    expect(food.total).toBe(60);
    expect(food.incoming).toEqual([{ entry: amazon, amount: 20, from: "Shopping" }]);
    expect(shopping.total).toBe(30);
    expect(shopping.items.map((item) => item.id)).toEqual(["Amazon"]);
    // A part in a category with no rows of its own still gets a folder.
    const only = buildExpenseGroups([amazon]);
    expect(only.map((group) => [group.category, group.total])).toEqual([["Shopping", 30], ["Food", 20]]);
  });

  test("the dashboard's category rows and budgets use the parts", () => {
    const month: MonthBudget = { incomes: [], expenses: [amazon, expense("Tesco", "Food", 40)], note: "" };
    const rows = buildCategoryRows(month, calculateProjection(month));
    expect(rows.find((row) => row.name === "Food")).toMatchObject({ monthly: 60, count: 2 });
    expect(categoryUsage(month, "Food")).toEqual({ spent: 60, planned: 0 });
    expect(categoryUsage(month, "Shopping")).toEqual({ spent: 30, planned: 0 });
  });

  test("loading drops a split that no longer adds up", () => {
    expect(normalizeSplits(amazon.splits, 50)).toHaveLength(2);
    expect(normalizeSplits(amazon.splits, 60)).toBeUndefined();
    const state = normalizeState({
      ...createInitialState(),
      months: { "2026-11": { incomes: [], expenses: [{ ...amazon, amount: 60 }], note: "" } },
    } as LedgerState);
    expect(state.months["2026-11"].expenses[0].splits).toBeUndefined();
  });

  test("sync keeps a split and its amount together", () => {
    const base = normalizeState({ ...createInitialState(), months: { "2026-11": { incomes: [], expenses: [expense("Amazon", "Shopping", 50)], note: "" } } } as LedgerState);
    const local = structuredClone(base);
    local.months["2026-11"].expenses[0] = { ...amazon };
    const remote = structuredClone(base);
    remote.months["2026-11"].expenses[0] = { ...remote.months["2026-11"].expenses[0], name: "Amazon order" };
    const merged = mergeLedgerStates(base, local, remote).months["2026-11"].expenses[0];
    expect(merged.name).toBe("Amazon order");
    expect(merged.splits).toHaveLength(2);
    expect(validSplits(merged)).not.toBeNull();
  });

  test("the CSV export appends tags and split columns at the end", () => {
    const state = { ...createInitialState(), months: { "2026-11": { incomes: [], expenses: [{ ...amazon, tags: ["holiday"] }], note: "" } } } as LedgerState;
    const [header, row] = buildCsvExport(state).trim().split("\n");
    expect(header.split(",").slice(-3)).toEqual(["note", "tags", "split"]);
    expect(row).toContain("holiday");
    expect(row).toContain("Shopping: 30; Food: 20");
  });
});

test.describe("tags", () => {
  test("#words in a name are tags, alongside a transaction's own", () => {
    expect(parseTags("Hotel #Holiday #trip-2026, dinner")).toEqual(["holiday", "trip-2026"]);
    expect(parseTags("Price #1 deal")).toEqual(["1"]);
    expect(parseTags("email@example.com no#tag")).toEqual([]);
    expect(entryTags({ name: "Hotel #holiday", tags: ["Work", "holiday"] }).sort()).toEqual(["holiday", "work"]);
  });

  test("totals for a tag across months, and every tag by use", () => {
    const months: Record<string, MonthBudget> = {
      "2026-10": { incomes: [], expenses: [expense("Flight #holiday", "Travel", 300)], note: "" },
      "2026-11": {
        incomes: [{ id: "r", source: "Refund #holiday", amount: 40, color: "#000", recurring: false }],
        expenses: [expense("Hotel", "Travel", 200, { tags: ["holiday"] }), expense("Lunch", "Food", 12)],
        note: "",
      },
    };
    expect(tagTotals(months, "#Holiday")).toEqual({
      tag: "holiday",
      spent: 500,
      received: 40,
      count: 3,
      months: [
        { monthKey: "2026-10", spent: 300, received: 0 },
        { monthKey: "2026-11", spent: 200, received: 40 },
      ],
    });
    expect(allTags(months)).toEqual([{ tag: "holiday", count: 3 }]);
  });

  test("tags load deduped and lowercased", () => {
    const state = normalizeState({
      ...createInitialState(),
      months: { "2026-11": { incomes: [], expenses: [expense("Hotel", "Travel", 200, { tags: ["Holiday", "#holiday", 3 as never] })], note: "" } },
    } as LedgerState);
    expect(state.months["2026-11"].expenses[0].tags).toEqual(["holiday"]);
  });
});
