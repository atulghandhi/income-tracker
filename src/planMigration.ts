import { countedFlowFor, entryDate, isoToday } from "./accountFlow";
import { getMonthKey, isInPromoWindow, isValidMonthKey, monthlyRateFromAnnual, monthsBetween, shiftMonth } from "./finance";
import type { Account, ExpenseEntry, IncomeEntry, LedgerState, MonthBudget } from "./types";

// Schema 10 → 11: plans and actuals (docs/PLANNED_VS_ACTUAL.md).
//
// The goal is that no balance on screen changes on the day this ships:
//   1. Rows that were not imported and are dated after today become plans. Everything up to today
//      stays actual, exactly as it was being counted.
//   2. Each debt is rebased: the balance the old rules showed becomes the typed balance, as of
//      today, so the new rules (no assumed payments, payments on their day) apply from now on.
//   3. Asset accounts need nothing: the rows that counted before still count.

export const PLANNED_SCHEMA_VERSION = 11;

// ─── The old rules, kept only to compute the figure the user was looking at ─────────────────────

function legacyEffects(kind: "income" | "expense", entry: IncomeEntry | ExpenseEntry, byId: Map<string, Account>) {
  const effects: Array<{ accountId: string; amount: number }> = [];
  const amount = Math.max(0, Number(entry.amount) || 0);
  const own = entry.accountId ? byId.get(entry.accountId) : undefined;
  const sign = (account: Account, k: "income" | "expense") => (k === "income" ? 1 : -1) * (account.accountClass === "debt" ? -1 : 1);
  if (kind === "income") {
    if (own) effects.push({ accountId: own.id, amount: sign(own, "income") * amount });
    return effects;
  }
  const expense = entry as ExpenseEntry;
  const into = expense.toAccountId ? byId.get(expense.toAccountId) : undefined;
  if (own && own.id !== expense.debtAccountId && own.id !== into?.id) effects.push({ accountId: own.id, amount: sign(own, "expense") * amount });
  if (into && into.accountClass !== "debt") effects.push({ accountId: into.id, amount });
  return effects;
}

function legacyFlowTotals(accounts: Account[], months: Record<string, MonthBudget>, todayIso: string): Map<string, number> {
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const totals = new Map<string, number>();
  for (const [monthKey, month] of Object.entries(months)) {
    const rows: Array<["income" | "expense", IncomeEntry | ExpenseEntry]> = [
      ...month.incomes.map((income) => ["income", income] as ["income", IncomeEntry]),
      ...month.expenses.map((expense) => ["expense", expense] as ["expense", ExpenseEntry]),
    ];
    for (const [kind, entry] of rows) {
      const date = entryDate(monthKey, entry);
      for (const effect of legacyEffects(kind, entry, byId)) {
        const account = byId.get(effect.accountId);
        if (!account || date < (account.balanceSetOn ?? "0000-00-00") || date > todayIso) continue;
        totals.set(account.id, (totals.get(account.id) ?? 0) + effect.amount);
      }
    }
  }
  return totals;
}

function legacyRolledDebt(account: Account, months: Record<string, MonthBudget>, currentMonthKey: string): number {
  const anchor = isValidMonthKey(account.balanceAsOf) ? account.balanceAsOf : currentMonthKey;
  const steps = Math.min(600, monthsBetween(anchor, currentMonthKey));
  let balance = Math.max(0, Number(account.balance) || 0);
  if (steps <= 0) return balance;
  const paid = new Map<string, number>();
  for (const [monthKey, month] of Object.entries(months)) {
    for (const expense of month.expenses) {
      if (expense.debtAccountId !== account.id) continue;
      const amount = Math.abs(Number(expense.amount) || 0);
      if (amount > 0) paid.set(monthKey, (paid.get(monthKey) ?? 0) + amount);
    }
  }
  const scheduled = Math.max(0, Number(account.minimumPayment) || 0);
  for (let step = 1; step <= steps && balance > 0; step += 1) {
    const monthKey = shiftMonth(anchor, step);
    const linked = paid.get(monthKey) ?? 0;
    const skipped = account.skippedPaymentMonths?.includes(monthKey) ?? false;
    const payment = linked > 0 ? linked : skipped ? 0 : scheduled;
    if (payment <= 0) continue;
    const rate = isInPromoWindow(account, monthKey) ? Number(account.promoRate) || 0 : Number(account.rate) || 0;
    balance = Math.max(0, balance + balance * monthlyRateFromAnnual(rate) - payment);
  }
  return Math.round(balance * 100) / 100;
}

// What each debt showed under the old rules.
export function legacyLiveDebtBalances(state: Pick<LedgerState, "accounts" | "months">, today = new Date()): Map<string, number> {
  const todayIso = isoToday(today);
  const currentMonthKey = getMonthKey(today);
  const flows = legacyFlowTotals(state.accounts, state.months, todayIso);
  const result = new Map<string, number>();
  for (const account of state.accounts) {
    if (account.accountClass !== "debt") continue;
    const rolled = legacyRolledDebt(account, state.months, currentMonthKey);
    const moved = (flows.get(account.id) ?? 0) + (Number(account.ledgerOffset) || 0);
    result.set(account.id, Math.round(Math.max(0, rolled + moved) * 100) / 100);
  }
  return result;
}

// ─── The migration ───────────────────────────────────────────────────────────────────────────────

function markFuturePlans<T extends IncomeEntry | ExpenseEntry>(monthKey: string, entries: T[], todayIso: string): T[] {
  let changed = false;
  const next = entries.map((entry) => {
    if (entry.imported || entry.planned || entryDate(monthKey, entry) <= todayIso) return entry;
    changed = true;
    return { ...entry, planned: true };
  });
  return changed ? next : entries;
}

export function migrateToPlannedModel<T extends Pick<LedgerState, "accounts" | "months" | "autoConfirmPlans">>(state: T, today = new Date()): T {
  const todayIso = isoToday(today);
  const currentMonthKey = getMonthKey(today);
  const oldDebts = legacyLiveDebtBalances(state, today);

  const months: Record<string, MonthBudget> = {};
  for (const [monthKey, month] of Object.entries(state.months)) {
    const incomes = markFuturePlans(monthKey, month.incomes, todayIso);
    const expenses = markFuturePlans(monthKey, month.expenses, todayIso);
    months[monthKey] = incomes === month.incomes && expenses === month.expenses ? month : { ...month, incomes, expenses };
  }

  let accounts = state.accounts.map((account) =>
    account.accountClass === "debt" && oldDebts.has(account.id)
      ? { ...account, balance: oldDebts.get(account.id)!, balanceAsOf: currentMonthKey, balanceSetOn: todayIso, ledgerOffset: 0 }
      : account,
  );
  // Whatever the new rules count for today is already inside the rebased figure.
  accounts = accounts.map((account) => {
    if (account.accountClass !== "debt" || !oldDebts.has(account.id)) return account;
    const counted = countedFlowFor(account.id, accounts, months, todayIso, { autoConfirmPlans: state.autoConfirmPlans });
    return counted ? { ...account, ledgerOffset: -counted } : account;
  });

  return { ...state, months, accounts };
}
