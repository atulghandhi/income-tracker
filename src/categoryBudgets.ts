import { createId, shiftMonth } from "./finance";
import type { CategoryBudget, ExpenseEntry, LedgerState, MonthBudget } from "./types";

// Category budgets: a monthly limit on an expense category (docs/ACTUAL_FEATURES_PLAN.md, F2).
// Follows the idea of Actual Budget's tracking budget, rebuilt on this app's months. A budget counts
// exactly what its ledger folder counts, so the folder total and "£320 of £400" never disagree.
// Plans count the way they count in Left this month, but are reported apart from what was spent.

export type BudgetTone = "good" | "warning" | "danger";

export type CategoryBudgetStatus = {
  budgetId: string;
  category: string;
  // This month's limit, before anything carried in.
  limit: number;
  // What carried in from earlier months (unspent is positive, overspend negative). 0 without rollover.
  carried: number;
  // limit + carried: what this month can use.
  available: number;
  // Rows that happened.
  spent: number;
  // Rows still expected.
  planned: number;
  // available - spent - planned. Negative means over.
  remaining: number;
  // (spent + planned) / available, 0 when nothing is available.
  ratio: number;
  tone: BudgetTone;
};

// How far back a rollover looks. A budget set years ago does not drag ancient months in.
const MAX_CARRY_MONTHS = 12;

export function findBudget(
  budgets: CategoryBudget[] | undefined,
  category: string,
): CategoryBudget | undefined {
  const key = budgetKey(category);
  if (!key) return undefined;
  return (budgets ?? []).find((budget) => budgetKey(budget.category) === key);
}

export function budgetKey(category: string): string {
  return category.trim().toLowerCase();
}

// The limit for one month, or null when the budget does not cover that month (set later).
export function budgetLimitForMonth(budget: CategoryBudget, monthKey: string): number | null {
  if (monthKey < budget.startMonth) return null;
  const override = budget.overrides?.[monthKey];
  return Number.isFinite(override) ? Math.max(0, override as number) : budget.amount;
}

function categoryRows(month: MonthBudget | undefined, category: string): ExpenseEntry[] {
  if (!month) return [];
  const key = budgetKey(category);
  return month.expenses.filter((expense) => budgetKey(expense.category) === key);
}

export function categoryUsage(
  month: MonthBudget | undefined,
  category: string,
): { spent: number; planned: number } {
  let spent = 0;
  let planned = 0;
  for (const expense of categoryRows(month, category)) {
    const amount = Math.max(0, Number(expense.amount) || 0);
    if (expense.planned) planned += amount;
    else spent += amount;
  }
  return { spent: round(spent), planned: round(planned) };
}

// What carries into `monthKey` from the months before it. Months the ledger never held are skipped
// rather than counted as unspent, so a gap does not hand out free money.
export function carriedInto(
  budget: CategoryBudget,
  months: Record<string, MonthBudget>,
  monthKey: string,
): number {
  if (!budget.rollover) return 0;
  let start = shiftMonth(monthKey, -MAX_CARRY_MONTHS);
  if (start < budget.startMonth) start = budget.startMonth;
  let carried = 0;
  for (let key = start; key < monthKey; key = shiftMonth(key, 1)) {
    const limit = budgetLimitForMonth(budget, key);
    if (limit === null || !months[key]) continue;
    const usage = categoryUsage(months[key], budget.category);
    carried += limit - usage.spent - usage.planned;
  }
  return round(carried);
}

export function categoryBudgetStatus(
  budget: CategoryBudget,
  months: Record<string, MonthBudget>,
  monthKey: string,
): CategoryBudgetStatus | null {
  const limit = budgetLimitForMonth(budget, monthKey);
  if (limit === null) return null;
  const carried = carriedInto(budget, months, monthKey);
  const available = round(limit + carried);
  const { spent, planned } = categoryUsage(months[monthKey], budget.category);
  const used = spent + planned;
  const remaining = round(available - used);
  const ratio = available > 0 ? used / available : used > 0 ? Infinity : 0;
  const tone: BudgetTone = remaining < 0 ? "danger" : ratio >= 0.85 ? "warning" : "good";
  return {
    budgetId: budget.id,
    category: budget.category,
    limit,
    carried,
    available,
    spent,
    planned,
    remaining,
    ratio,
    tone,
  };
}

// Every budget that covers the month, closest to its limit first.
export function monthBudgetStatuses(
  state: Pick<LedgerState, "categoryBudgets" | "months">,
  monthKey: string,
): CategoryBudgetStatus[] {
  return (state.categoryBudgets ?? [])
    .map((budget) => categoryBudgetStatus(budget, state.months, monthKey))
    .filter((status): status is CategoryBudgetStatus => Boolean(status))
    .sort((a, b) => b.ratio - a.ratio || a.category.localeCompare(b.category));
}

// ─── Edits ────────────────────────────────────────────────────────────────────

export type BudgetEdit = {
  category: string;
  amount: number;
  rollover: boolean;
  // Change only this month (an override) rather than the standing amount.
  onlyThisMonth: boolean;
};

export function setCategoryBudget(
  budgets: CategoryBudget[] | undefined,
  edit: BudgetEdit,
  monthKey: string,
  now = new Date().toISOString(),
): CategoryBudget[] {
  const list = budgets ?? [];
  const amount = round(Math.max(0, edit.amount));
  const existing = findBudget(list, edit.category);
  if (!existing) {
    const created: CategoryBudget = {
      id: createId("budget"),
      category: edit.category.trim(),
      amount,
      startMonth: monthKey,
      ...(edit.rollover ? { rollover: true } : {}),
      createdAt: now,
      updatedAt: now,
    };
    return [...list, created];
  }
  return list.map((budget) => {
    if (budget.id !== existing.id) return budget;
    const next: CategoryBudget = { ...budget, updatedAt: now };
    if (edit.rollover) next.rollover = true;
    else delete next.rollover;
    if (edit.onlyThisMonth) {
      next.overrides = { ...budget.overrides, [monthKey]: amount };
    } else {
      // A new standing amount applies from this month on. Earlier months keep the limit they had,
      // so raising a budget in December does not turn October's overspend into an underspend.
      if (amount !== budget.amount && monthKey > budget.startMonth) {
        const frozen: Record<string, number> = { ...budget.overrides };
        for (let key = budget.startMonth, steps = 0; key < monthKey && steps < 600; key = shiftMonth(key, 1), steps += 1) {
          if (!Number.isFinite(frozen[key])) frozen[key] = budget.amount;
        }
        next.overrides = frozen;
      }
      next.amount = amount;
      // A standing change from an earlier month moves the start back so that month is covered too.
      if (monthKey < budget.startMonth) next.startMonth = monthKey;
      if (next.overrides?.[monthKey] !== undefined) {
        const { [monthKey]: _dropped, ...rest } = next.overrides;
        if (Object.keys(rest).length) next.overrides = rest;
        else delete next.overrides;
      }
    }
    return next;
  });
}

export function removeCategoryBudget(
  budgets: CategoryBudget[] | undefined,
  category: string,
): CategoryBudget[] {
  const key = budgetKey(category);
  return (budgets ?? []).filter((budget) => budgetKey(budget.category) !== key);
}

// A category renamed in the ledger takes its budget with it. When the new name already has a
// budget, that one stays and the old one goes, so a merge never leaves two budgets for one folder.
export function renameBudgetCategory(
  budgets: CategoryBudget[] | undefined,
  from: string,
  to: string,
  now = new Date().toISOString(),
): CategoryBudget[] {
  const list = budgets ?? [];
  if (budgetKey(from) === budgetKey(to)) {
    return list.map((budget) =>
      budgetKey(budget.category) === budgetKey(from) && budget.category !== to.trim()
        ? { ...budget, category: to.trim(), updatedAt: now }
        : budget,
    );
  }
  const source = findBudget(list, from);
  if (!source) return list;
  if (findBudget(list, to)) return list.filter((budget) => budget.id !== source.id);
  return list.map((budget) =>
    budget.id === source.id ? { ...budget, category: to.trim(), updatedAt: now } : budget,
  );
}

// ─── Storage ──────────────────────────────────────────────────────────────────

const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;

// Cleans stored budgets: drops ones without a category or a usable amount and keeps one per
// category (the most recently edited).
export function normalizeCategoryBudgets(raw: unknown): CategoryBudget[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const byKey = new Map<string, CategoryBudget>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const value = item as Partial<CategoryBudget> & Record<string, unknown>;
    const category = typeof value.category === "string" ? value.category.trim() : "";
    const amount = Number(value.amount);
    if (!category || !Number.isFinite(amount) || amount < 0) continue;
    const updatedAt =
      typeof value.updatedAt === "string" ? value.updatedAt : new Date(0).toISOString();
    const overrides: Record<string, number> = {};
    if (value.overrides && typeof value.overrides === "object") {
      for (const [key, override] of Object.entries(value.overrides as Record<string, unknown>)) {
        const number = Number(override);
        if (MONTH_KEY.test(key) && Number.isFinite(number) && number >= 0)
          overrides[key] = round(number);
      }
    }
    const budget: CategoryBudget = {
      ...(value as Record<string, unknown>),
      id: typeof value.id === "string" && value.id ? value.id : createId("budget"),
      category,
      amount: round(amount),
      startMonth:
        typeof value.startMonth === "string" && MONTH_KEY.test(value.startMonth)
          ? value.startMonth
          : "1970-01",
      createdAt: typeof value.createdAt === "string" ? value.createdAt : updatedAt,
      updatedAt,
    } as CategoryBudget;
    if (value.rollover === true) budget.rollover = true;
    else delete budget.rollover;
    if (Object.keys(overrides).length) budget.overrides = overrides;
    else delete budget.overrides;
    const key = budgetKey(category);
    const previous = byKey.get(key);
    if (!previous || previous.updatedAt < updatedAt) byKey.set(key, budget);
  }
  return [...byKey.values()];
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

// ─── Dashboard warnings ───────────────────────────────────────────────────────

export type BudgetSignal = { id: string; title: string; summary: string; detail: string; tone: "warning" | "danger" };

// At most three: budgets already over, then (in the month being lived) budgets being used faster
// than the month is passing. Ids carry the month, so dismissing one does not silence next month.
export function budgetSignals(statuses: CategoryBudgetStatus[], monthKey: string, todayIso: string, formatter: Intl.NumberFormat): BudgetSignal[] {
  const signals: BudgetSignal[] = [];
  const slug = (category: string) => budgetKey(category).replace(/[^a-z0-9]+/g, "-");
  for (const status of statuses) {
    if (status.remaining >= 0) continue;
    signals.push({
      id: `budget-over-${slug(status.category)}-${monthKey}`,
      title: `${status.category} is over budget`,
      summary: `${formatter.format(-status.remaining)} over its ${formatter.format(status.available)} budget.`,
      detail: status.planned > 0 ? `That includes ${formatter.format(status.planned)} still planned. Moving or dropping a plan, or raising the budget for this month, brings it back.` : "Raise the budget for this month, or carry the overspend into next month by turning on carry-over.",
      tone: "danger",
    });
  }
  if (todayIso.slice(0, 7) === monthKey) {
    const day = Number(todayIso.slice(8, 10));
    const [year, month] = monthKey.split("-").map(Number);
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const elapsed = day / daysInMonth;
    for (const status of statuses) {
      if (status.remaining < 0 || status.available <= 0) continue;
      const spentShare = status.spent / status.available;
      if (spentShare < 0.75 || spentShare - elapsed < 0.2) continue;
      const daysLeft = daysInMonth - day;
      signals.push({
        id: `budget-pace-${slug(status.category)}-${monthKey}`,
        title: `${status.category} is running ahead`,
        summary: `${Math.round(spentShare * 100)}% of its budget is spent with ${daysLeft} ${daysLeft === 1 ? "day" : "days"} to go.`,
        detail: `${formatter.format(Math.max(0, status.remaining))} is left for the rest of the month.`,
        tone: "warning",
      });
    }
  }
  return signals.slice(0, 3);
}
