import { expect, test } from "@playwright/test";
import { biggestCategory, featureChecklistItems, FEATURES_RELEASE, whatsNewFeatures, type FeatureContext } from "../src/features";
import { createInitialState } from "../src/finance";
import type { Account, ExpenseEntry, LedgerState } from "../src/types";

// The feature registry behind What's new and the late checklist items (docs/ACTUAL_FEATURES_PLAN.md §4).

const expense = (category: string, amount: number): ExpenseEntry => ({
  id: `${category}-${amount}`,
  name: category,
  category,
  amount,
  color: "#000",
  recurring: false,
  date: "2026-11-03",
});

function context(overrides: Partial<LedgerState> = {}, region: "GB" | "US" = "GB"): FeatureContext {
  return { state: { ...createInitialState(), ...overrides } as LedgerState, region };
}

const withSpending = { months: { "2026-11": { incomes: [], expenses: [expense("Food", 120), expense("Transport", 40)], note: "" } } };
const pension = { id: "p", name: "Pension", accountClass: "investment", type: "pension", balance: 1000, includeInNetWorth: true } as Account;

test("an existing user sees what applies to them, at most three, once", () => {
  const ctx = context({ ...withSpending, accounts: [pension], importBatches: [{ id: "b" } as never] });
  expect(whatsNewFeatures(ctx, "2000-01-01", []).map((feature) => feature.id)).toEqual(["budgets", "forecast", "rules"]);
  expect(whatsNewFeatures(ctx, "2000-01-01", ["budgets"]).map((feature) => feature.id)).toEqual(["forecast", "rules", "splits"]);
});

test("someone who started after the release never gets the card", () => {
  expect(whatsNewFeatures(context(withSpending), FEATURES_RELEASE, [])).toEqual([]);
});

test("nothing applies to an empty ledger; CAMT only for Ireland or euros", () => {
  expect(whatsNewFeatures(context(), "2000-01-01", [])).toEqual([]);
  expect(whatsNewFeatures(context({ country: "IE", currency: "EUR" }), "2000-01-01", []).map((feature) => feature.id)).toEqual(["camt"]);
});

test("late checklist items appear when they make sense and tick themselves", () => {
  expect(featureChecklistItems(context(), false)).toEqual([]);
  const items = featureChecklistItems(context({ ...withSpending, accounts: [pension] }), false);
  expect(items.map((item) => [item.id, item.done])).toEqual([["budget", false], ["forecast", false]]);
  const done = featureChecklistItems(
    context({ ...withSpending, accounts: [pension], categoryBudgets: [{ id: "b" } as never] }, "US"),
    true,
  );
  expect(done.map((item) => item.done)).toEqual([true, true]);
  expect(done[1].label).toBe("See the range for your retirement");
});

test("the biggest category leaves out unsorted money and debt payments", () => {
  const months = { "2026-11": { incomes: [], expenses: [expense("Unsorted", 900), expense("Debt payments", 500), ...withSpending.months["2026-11"].expenses], note: "" } };
  expect(biggestCategory({ months }, "2026-11")).toBe("Food");
  expect(biggestCategory({ months }, "2026-10")).toBeNull();
});
