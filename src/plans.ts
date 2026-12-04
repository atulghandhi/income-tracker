import { entryDate, isoToday } from "./accountFlow";
import type { ExpenseEntry, IncomeEntry, LedgerState, MonthBudget } from "./types";

// Plans: rows the user expects but that have not happened yet (docs/PLANNED_VS_ACTUAL.md). They
// count in the month's budget but move no balance until paid, replaced by a bank row, or (when
// the user chose it) their date arrives.

export type PlanRef = { monthKey: string; kind: "income" | "expense"; id: string; date: string; amount: number; label: string };

// Plans whose date has come and that still move nothing: the ones worth asking about.
export function duePlans(state: Pick<LedgerState, "months" | "autoConfirmPlans">, todayIso = isoToday()): PlanRef[] {
  if (state.autoConfirmPlans) return [];
  const due: PlanRef[] = [];
  for (const [monthKey, month] of Object.entries(state.months)) {
    for (const income of month.incomes) {
      const date = entryDate(monthKey, income);
      if (income.planned && date <= todayIso) due.push({ monthKey, kind: "income", id: income.id, date, amount: income.amount, label: income.source });
    }
    for (const expense of month.expenses) {
      const date = entryDate(monthKey, expense);
      if (expense.planned && date <= todayIso) due.push({ monthKey, kind: "expense", id: expense.id, date, amount: expense.amount, label: expense.name });
    }
  }
  return due.sort((a, b) => a.date.localeCompare(b.date));
}

// What marking one row paid changes: it is no longer a plan, a plan dated later is paid today
// (early), and a debt payment stops being the account's placeholder so the real payment stays.
export function paidPatch<T extends IncomeEntry | ExpenseEntry>(entry: T, todayIso = isoToday()): Partial<T> {
  const patch: Partial<IncomeEntry & ExpenseEntry> = { planned: undefined };
  if (entry.date && entry.date > todayIso) patch.date = todayIso;
  if ("debtAccountId" in entry && entry.debtAccountId) {
    patch.scheduledPayment = undefined;
    patch.seededFrom = undefined;
  }
  return patch as Partial<T>;
}

function markMonth(month: MonthBudget, ids: Set<string>, todayIso: string): MonthBudget {
  let changed = false;
  const incomes = month.incomes.map((income) => {
    if (!ids.has(income.id) || !income.planned) return income;
    changed = true;
    return { ...income, ...paidPatch(income, todayIso) };
  });
  const expenses = month.expenses.map((expense) => {
    if (!ids.has(expense.id) || !expense.planned) return expense;
    changed = true;
    return { ...expense, ...paidPatch(expense, todayIso) };
  });
  return changed ? { ...month, incomes, expenses } : month;
}

// Marks the given plans (default: every one that is due) as paid.
export function markPlansPaid<T extends Pick<LedgerState, "months" | "autoConfirmPlans">>(state: T, refs: PlanRef[] = duePlans({ ...state, autoConfirmPlans: false }), todayIso = isoToday()): T {
  if (!refs.length) return state;
  const byMonth = new Map<string, Set<string>>();
  for (const ref of refs) byMonth.set(ref.monthKey, (byMonth.get(ref.monthKey) ?? new Set()).add(ref.id));
  const months = { ...state.months };
  for (const [monthKey, ids] of byMonth) {
    if (months[monthKey]) months[monthKey] = markMonth(months[monthKey], ids, todayIso);
  }
  return { ...state, months };
}
