import { expect, test } from "@playwright/test";
import { budgetLimitForMonth, categoryBudgetStatus, setCategoryBudget } from "../src/categoryBudgets";
import { deriveLiveAccounts, monthlyRateFromAnnual, rebaseDebtToToday } from "../src/finance";
import { applyYnabAccounts, type YnabAccountDraft } from "../src/ynab";
import type { Account, MonthBudget } from "../src/types";

// Fixes from the review of the Actual-inspired features (docs/ACTUAL_FEATURES_PLAN.md, "Trimmed").

const month = (expenses: MonthBudget["expenses"]): MonthBudget => ({ incomes: [], expenses, note: "" });
const groceries = (id: string, amount: number, date: string) => ({ id, name: "Tesco", category: "Groceries", amount, color: "#000", recurring: false, date });

const card = (overrides: Partial<Account> = {}): Account => ({
  id: "card",
  name: "Amex",
  accountClass: "debt",
  type: "credit-card",
  balance: 1000,
  rate: 0,
  promoRate: 0,
  promoMonths: 0,
  promoAsOf: "2026-01",
  monthlyContribution: 0,
  creditLimit: 5000,
  minimumPayment: 0,
  dueDay: 1,
  balanceAsOf: "2026-01",
  balanceSetOn: "2026-01-10",
  ledgerOffset: 0,
  includeInNetWorth: true,
  color: "#e05656",
  note: "",
  ...overrides,
});

test.describe("budgets keep their history", () => {
  test("raising a budget in December leaves October at the limit it had", () => {
    const months = { "2026-10": month([groceries("a", 450, "2026-10-05")]), "2026-12": month([groceries("b", 450, "2026-12-05")]) };
    let budgets = setCategoryBudget(undefined, { category: "Groceries", amount: 400, rollover: false, onlyThisMonth: false }, "2026-10");
    budgets = setCategoryBudget(budgets, { category: "Groceries", amount: 500, rollover: false, onlyThisMonth: false }, "2026-12");
    const [budget] = budgets;
    expect(categoryBudgetStatus(budget, months, "2026-10")).toMatchObject({ limit: 400, remaining: -50, tone: "danger" });
    expect(categoryBudgetStatus(budget, months, "2026-12")).toMatchObject({ limit: 500, remaining: 50 });
    // November was never touched, yet it keeps the old limit too; January onwards takes the new one.
    expect(budgetLimitForMonth(budget, "2026-11")).toBe(400);
    expect(budgetLimitForMonth(budget, "2027-01")).toBe(500);
  });

  test("a one-month change and an earlier override both survive a standing change", () => {
    let budgets = setCategoryBudget(undefined, { category: "Groceries", amount: 400, rollover: false, onlyThisMonth: false }, "2026-09");
    budgets = setCategoryBudget(budgets, { category: "Groceries", amount: 250, rollover: false, onlyThisMonth: true }, "2026-10");
    budgets = setCategoryBudget(budgets, { category: "Groceries", amount: 450, rollover: false, onlyThisMonth: false }, "2026-12");
    const [budget] = budgets;
    expect(["2026-09", "2026-10", "2026-11", "2026-12"].map((key) => budgetLimitForMonth(budget, key))).toEqual([400, 250, 400, 450]);
  });

  test("with rollover, an increase today does not hand earlier months extra money", () => {
    const months = { "2026-10": month([groceries("a", 400, "2026-10-05")]), "2026-11": month([groceries("b", 400, "2026-11-05")]), "2026-12": month([]) };
    let budgets = setCategoryBudget(undefined, { category: "Groceries", amount: 400, rollover: true, onlyThisMonth: false }, "2026-10");
    budgets = setCategoryBudget(budgets, { category: "Groceries", amount: 600, rollover: true, onlyThisMonth: false }, "2026-12");
    // October and November each spent exactly their £400: nothing carries into December.
    expect(categoryBudgetStatus(budgets[0], months, "2026-12")).toMatchObject({ carried: 0, available: 600 });
  });
});

test.describe("interest applies from the day it is set", () => {
  const today = new Date(2026, 10, 29); // 29 Nov 2026

  test("adding a rate to a debt typed months ago charges nothing for the months before", () => {
    const old = card({ balanceAsOf: "2026-01", balanceSetOn: "2026-01-10", rate: 0 });
    const state = { accounts: [old], months: {} };
    const rebased = rebaseDebtToToday(state, "card", today);
    const withRate = rebased.map((account) => ({ ...account, rate: 22.9 }));
    const live = (accounts: Account[], monthKey: string) =>
      deriveLiveAccounts({ accounts, months: {}, currentMonthKey: monthKey, todayIso: `${monthKey}-28` })[0].balance;
    expect(live(withRate, "2026-11")).toBe(1000);
    // From next month the new rate applies as normal.
    expect(live(withRate, "2026-12")).toBeCloseTo(1000 * (1 + monthlyRateFromAnnual(22.9)), 2);
    expect(rebased[0]).toMatchObject({ balanceAsOf: "2026-11", balanceSetOn: "2026-11-29" });
  });

  test("the debt keeps what it showed before the change, interest and payments included", () => {
    const old = card({ rate: 12, balanceAsOf: "2026-09", balanceSetOn: "2026-09-01" });
    const months = { "2026-10": month([{ id: "p", name: "Amex payment", category: "Debt payments", amount: 100, color: "#000", recurring: false, date: "2026-10-05", debtAccountId: "card" }]) };
    const before = deriveLiveAccounts({ accounts: [old], months, currentMonthKey: "2026-11", todayIso: "2026-11-29" })[0].balance;
    const rebased = rebaseDebtToToday({ accounts: [old], months }, "card", today);
    const after = deriveLiveAccounts({ accounts: rebased, months, currentMonthKey: "2026-11", todayIso: "2026-11-29" })[0].balance;
    expect(after).toBe(before);
  });

  test("a debt already anchored this month is left alone, as are asset accounts", () => {
    const current = card({ balanceAsOf: "2026-11", balanceSetOn: "2026-11-02" });
    const state = { accounts: [current], months: {} };
    expect(rebaseDebtToToday(state, "card", today)).toBe(state.accounts);
    const saver = { ...card({ id: "isa", accountClass: "savings", type: "isa" }) } as Account;
    expect(rebaseDebtToToday({ accounts: [saver], months: {} }, "isa", today)[0]).toBe(saver);
  });
});

test.describe("YNAB debts", () => {
  const draft = (overrides: Partial<YnabAccountDraft> = {}) =>
    ({ id: "y", name: "Amex", include: true, balance: 1000, balanceDate: "2022-01-15", accountClass: "debt", type: "credit-card", ...overrides }) as YnabAccountDraft;

  test("a matched card with a rate is not charged interest since YNAB's starting date", () => {
    const [applied] = applyYnabAccounts([card({ rate: 22.9 })], [draft({ matchExistingId: "card" })], () => "#000", "2026-11");
    expect(applied).toMatchObject({ balanceAsOf: "2026-11", balanceSetOn: "2022-01-15" });
    const [live] = deriveLiveAccounts({ accounts: [applied], months: {}, currentMonthKey: "2026-11", todayIso: "2026-11-29" });
    expect(live.balance).toBe(1000);
  });

  test("every YNAB transaction since the starting date still moves the card", () => {
    const [applied] = applyYnabAccounts([], [draft()], () => "#000", "2026-11");
    const months = { "2023-05": month([{ id: "s", name: "Shop", category: "Shopping", amount: 200, color: "#000", recurring: false, date: "2023-05-02", accountId: "y" }]) };
    const [live] = deriveLiveAccounts({ accounts: [applied], months, currentMonthKey: "2026-11", todayIso: "2026-11-29" });
    expect(live.balance).toBe(1200);
  });

  test("current accounts keep YNAB's starting month", () => {
    const [applied] = applyYnabAccounts([], [draft({ accountClass: "cash", type: "current" })], () => "#000", "2026-11");
    expect(applied.balanceAsOf).toBe("2022-01");
  });
});
