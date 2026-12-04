import { expect, test } from "@playwright/test";
import { FEATURES_RELEASE, whatsNewFeatures, type FeatureContext } from "../src/features";
import { createInitialState } from "../src/finance";
import type { Account, ExpenseEntry, LedgerState } from "../src/types";

// The feature registry behind the What's new card (docs/ACTUAL_FEATURES_PLAN.md §4).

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
  expect(whatsNewFeatures(ctx, "2000-01-01", []).map((feature) => feature.id)).toEqual(["budgets", "rules", "tags"]);
  expect(whatsNewFeatures(ctx, "2000-01-01", ["budgets", "rules"]).map((feature) => feature.id)).toEqual(["tags"]);
});

test("someone who started after the release never gets the card", () => {
  expect(whatsNewFeatures(context(withSpending), FEATURES_RELEASE, [])).toEqual([]);
});

test("nothing applies to an empty ledger; CAMT only for Ireland or euros", () => {
  expect(whatsNewFeatures(context(), "2000-01-01", [])).toEqual([]);
  expect(whatsNewFeatures(context({ country: "IE", currency: "EUR" }), "2000-01-01", []).map((feature) => feature.id)).toEqual(["camt"]);
});
