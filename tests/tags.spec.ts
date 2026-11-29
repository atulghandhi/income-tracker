import { expect, test } from "@playwright/test";
import { buildCsvExport, createInitialState } from "../src/finance";
import { normalizeState } from "../src/ledgerState";
import { allTags, carriedTags, entryTags, parseTags, tagTotals } from "../src/tags";
import type { ExpenseEntry, LedgerState, MonthBudget } from "../src/types";

// Tags (docs/ACTUAL_FEATURES_PLAN.md, F8).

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

test("the CSV export appends a tags column at the end", () => {
  const state = { ...createInitialState(), months: { "2026-11": { incomes: [], expenses: [expense("Dinner #holiday", "Eating out", 40, { tags: ["family"] })], note: "" } } } as LedgerState;
  const [header, row] = buildCsvExport(state).trim().split("\n");
  expect(header.split(",").slice(-2)).toEqual(["note", "tags"]);
  expect(row).toContain("family holiday");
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

test("a bank row that replaces a planned row keeps its tags", () => {
  expect(carriedTags({ tags: ["blue"] }, { tags: ["holiday"] })).toEqual({ tags: ["holiday", "blue"] });
  expect(carriedTags({}, { tags: ["holiday"] })).toEqual({ tags: ["holiday"] });
  expect(carriedTags({}, undefined)).toEqual({});
});
