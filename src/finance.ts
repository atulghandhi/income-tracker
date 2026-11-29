import { entryTags } from "./tags";
import { accountFlowsByMonth, applyAccountFlows, countedFlowFor, isoToday } from "./accountFlow";
import type {
  Account,
  AccountClass,
  AllocationSettings,
  AssetSummary,
  CountryCode,
  CurrencyCode,
  DebtAccount,
  DebtSummary,
  ExpenseEntry,
  FinancialSignal,
  GoalMonthPoint,
  GoalOutcome,
  GoalSequenceResult,
  GoalStatus,
  HealthPlan,
  HealthAction,
  HealthScoreBreakdown,
  IncomeEntry,
  LedgerState,
  MonthBudget,
  MonthlyFlowPoint,
  NetWorthPoint,
  NetWorthSummary,
  Projection,
  SavingsGoal,
  TaxProfile,
} from "./types";

// v9 adds the country, tax profile, health plan and optional plan details on accounts.
// v10 adds the allocation plan (Allocate page).
export const CURRENT_SCHEMA_VERSION = 11;

export const DEFAULT_TAX_PROFILE: TaxProfile = {
  grossAnnualSalary: 0,
  payFrequency: "monthly",
  filingStatus: "single",
  state: "",
  stateRateOverride: null,
  studentLoanPlan: "none",
  postgradLoan: false,
  preTaxHealthPremiumMonthly: 0,
  pensionMonthly: 0,
  pensionMethod: "sacrifice",
  bonusAmount: 0,
  bonusOneOff: true,
};

export const DEFAULT_HEALTH_PLAN: HealthPlan = {
  planType: "",
  coverage: "self",
  premiumMonthly: 0,
  deductible: 0,
  outOfPocketMax: 0,
  planYearStartMonth: 1,
};

export const DEFAULT_INVESTMENT_RETURN = 6;

export const DEFAULT_ALLOCATION_SETTINGS: AllocationSettings = {
  priority: "interest",
  savingsPriority: "safe-rate",
  lumpSum: 0,
  monthlyExtraOverride: null,
  bufferMonths: 3,
  taxReserve: 0,
  taxDueInMonths: 6,
  horizonMonths: 36,
  promoGuard: true,
  rollover: true,
  safeSavingsRate: 4,
  customShares: { debts: 60, buffer: 20, savings: 20 },
  customMethod: "avalanche",
  debtIncluded: {},
  lumpSumTax: { taxable: false, source: "self-employed", monthlySalary: null, priorThisYear: 0, studentLoan: null },
};

export const ASSET_CLASSES: AccountClass[] = ["cash", "savings", "investment"];

export function isDebtClass(account: Account): boolean {
  return account.accountClass === "debt";
}

// Geometric monthly rate from an annual percentage — more accurate than a flat /12.
export function monthlyRateFromAnnual(annualPercent: number): number {
  const r = Math.max(-99.9, Number(annualPercent) || 0) / 100;
  return Math.pow(1 + r, 1 / 12) - 1;
}

// The rate in effect at a given simulated month: promo rate during the intro window, then standard.
export function effectiveAnnualRate(account: { rate: number; promoRate: number; promoMonths: number }, monthIndex: number): number {
  const promoMonths = Math.max(0, Math.round(Number(account.promoMonths) || 0));
  return monthIndex <= promoMonths ? Number(account.promoRate) || 0 : Number(account.rate) || 0;
}

// Categorical palette, assigned in this fixed order. Validated (CVD separation,
// lightness band, chroma floor) against both the light (#ffffff) and dark
// (#122131) card surfaces, so stored entry colors read correctly in either theme.
export const colors = ["#2f7fdd", "#1baf7a", "#c98500", "#008300", "#7a6cd6", "#e05656", "#d55181", "#e26030"];

export const currencyOptions: Array<{ code: CurrencyCode; label: string; locale: string }> = [
  { code: "GBP", label: "GBP (£)", locale: "en-GB" },
  { code: "USD", label: "USD ($)", locale: "en-US" },
  { code: "EUR", label: "EUR (€)", locale: "en-IE" },
  { code: "CAD", label: "CAD ($)", locale: "en-CA" },
  { code: "AUD", label: "AUD ($)", locale: "en-AU" },
  { code: "INR", label: "INR (₹)", locale: "en-IN" },
  { code: "JPY", label: "JPY (¥)", locale: "ja-JP" },
];

export function getCurrencyFormatter(currency: CurrencyCode): Intl.NumberFormat {
  const option = currencyOptions.find((item) => item.code === currency) ?? currencyOptions[0];
  return new Intl.NumberFormat(option.locale, {
    style: "currency",
    currency: option.code,
    maximumFractionDigits: option.code === "JPY" ? 0 : 0,
  });
}

// Same currency with its minor units: subscription prices are £10.99, not £11.
export function getPreciseCurrencyFormatter(currency: CurrencyCode): Intl.NumberFormat {
  const option = currencyOptions.find((item) => item.code === currency) ?? currencyOptions[0];
  return new Intl.NumberFormat(option.locale, {
    style: "currency",
    currency: option.code,
    minimumFractionDigits: option.code === "JPY" ? 0 : 2,
    maximumFractionDigits: option.code === "JPY" ? 0 : 2,
  });
}

export function getCurrencySymbol(currency: CurrencyCode): string {
  const formatter = getCurrencyFormatter(currency);
  return formatter.formatToParts(0).find((part) => part.type === "currency")?.value ?? currency;
}

export function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function getMonthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function formatMonth(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  return new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
}

export function shiftMonth(monthKey: string, offset: number): string {
  const [year, month] = monthKey.split("-").map(Number);
  return getMonthKey(new Date(year, month - 1 + offset, 1));
}

export const emptyBudget: MonthBudget = {
  incomes: [],
  expenses: [],
  note: "",
};

export function createInitialState(country: CountryCode = "GB", currency: CurrencyCode = country === "US" ? "USD" : "GBP"): LedgerState {
  const selectedMonth = getMonthKey();

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    currency,
    country,
    taxProfile: { ...DEFAULT_TAX_PROFILE },
    healthPlan: { ...DEFAULT_HEALTH_PLAN },
    selectedMonth,
    months: {
      [selectedMonth]: emptyBudget,
    },
    goals: [],
    goalPlannerSurplus: null,
    goalsHorizonMonths: 60,
    ledgerGoalId: null,
    savingsTarget: 20,
    accounts: [],
    assumedInvestmentReturn: DEFAULT_INVESTMENT_RETURN,
    categoryRules: [],
    nameRules: [],
    importBatches: [],
    subscriptionPrefs: [],
    privacyMode: false,
    allocation: { ...DEFAULT_ALLOCATION_SETTINGS, customShares: { ...DEFAULT_ALLOCATION_SETTINGS.customShares }, debtIncluded: {}, lumpSumTax: { ...DEFAULT_ALLOCATION_SETTINGS.lumpSumTax } },
    lastSavedAt: new Date().toISOString(),
  };
}

export type SeedMonthContext = {
  fromMonthKey: string;
  toMonthKey: string;
};

function daysInMonth(monthKey: string): number {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(year, month, 0).getDate();
}

// Same day-of-month in the target month, clamped to its length (31st → 30th in June).
function seedEntryDate(sourceDate: string | undefined, toMonthKey: string): string | undefined {
  if (!sourceDate) return undefined;
  const day = Number(sourceDate.slice(8, 10));
  if (!Number.isFinite(day) || day < 1) return undefined;
  const clamped = Math.min(day, daysInMonth(toMonthKey));
  return `${toMonthKey}-${String(clamped).padStart(2, "0")}`;
}

// Recurring entries carry forward into the new month automatically — the user's salary,
// rent, and direct debits should never need re-typing. Copies are tagged with seededFrom
// so the UI can badge them and a delete can offer "stop repeating" at the origin. Seeding
// only happens moving forward in time: opening an older empty month stays empty so
// history charts aren't polluted retroactively.
export function seedMonthFromPrevious(previous?: MonthBudget, context?: SeedMonthContext): MonthBudget {
  if (!previous) {
    return {
      incomes: [],
      expenses: [],
      note: "",
    };
  }

  const seedForward = Boolean(context && context.toMonthKey > context.fromMonthKey);
  if (!seedForward || !context) {
    return {
      incomes: [],
      expenses: [],
      note: previous.note,
    };
  }

  return {
    incomes: previous.incomes.filter(isRecurring).map((income) => ({
      ...income,
      id: createId("income"),
      recurring: true,
      date: seedEntryDate(income.date, context.toMonthKey),
      // A copy is what the user expects to happen, not something that has: it moves no balance
      // until it is paid or a bank row replaces it.
      planned: true,
      imported: undefined,
      keptApart: undefined,
      seededFrom: { monthKey: context.fromMonthKey, entryId: income.id },
    })),
    expenses: previous.expenses.filter(isRecurring).map((expense) => ({
      ...expense,
      id: createId("expense"),
      recurring: true,
      date: seedEntryDate(expense.date, context.toMonthKey),
      // A copy is what the user expects to happen, not something that has: it moves no balance
      // until it is paid or a bank row replaces it.
      planned: true,
      imported: undefined,
      keptApart: undefined,
      seededFrom: { monthKey: context.fromMonthKey, entryId: expense.id },
    })),
    note: previous.note,
  };
}

// A transaction repeats unless it has been explicitly flagged one-off. Treating undefined as
// recurring keeps the steady run rate stable for any data that predates the recurring flag.
export function isRecurring(item: { recurring?: boolean }): boolean {
  return item.recurring !== false;
}

export function calculateProjection(month: MonthBudget): Projection {
  const monthlyIncome = sumAmounts(month.incomes);
  const monthlyExpenses = sumAmounts(month.expenses);

  // Recurring-only run rate: the part of this month that repeats every month.
  const recurringMonthlyIncome = sumAmounts(month.incomes.filter(isRecurring));
  const recurringMonthlyExpenses = sumAmounts(month.expenses.filter(isRecurring));
  const recurringMonthlySurplus = recurringMonthlyIncome - recurringMonthlyExpenses;

  // One-offs happen once, not twelve times — so annual = recurring × 12 + this month's one-offs.
  const oneOffIncome = monthlyIncome - recurringMonthlyIncome;
  const oneOffExpenses = monthlyExpenses - recurringMonthlyExpenses;
  const oneOffCount =
    month.incomes.filter((income) => !isRecurring(income)).length +
    month.expenses.filter((expense) => !isRecurring(expense)).length;

  const paidTotal = month.expenses
    .filter((expense) => expense.category.trim())
    .reduce((sum, expense) => sum + expense.amount, 0);
  const unpaidTotal = monthlyExpenses - paidTotal;
  const monthlySurplus = monthlyIncome - monthlyExpenses;
  const annualIncome = recurringMonthlyIncome * 12 + oneOffIncome;
  const annualExpenses = recurringMonthlyExpenses * 12 + oneOffExpenses;
  const annualSurplus = annualIncome - annualExpenses;
  const savingsRate = monthlyIncome > 0 ? (monthlySurplus / monthlyIncome) * 100 : 0;

  return {
    monthlyIncome,
    monthlyExpenses,
    monthlySurplus,
    recurringMonthlyIncome,
    recurringMonthlyExpenses,
    recurringMonthlySurplus,
    annualIncome,
    annualExpenses,
    annualSurplus,
    savingsRate,
    paidTotal,
    unpaidTotal,
    oneOffCount,
  };
}

export function getDebtAccounts(accounts: Account[]): Account[] {
  return accounts.filter((account) => account.accountClass === "debt");
}

export function getAssetAccounts(accounts: Account[]): Account[] {
  return accounts.filter((account) => account.accountClass !== "debt");
}

// Credit utilisation only measures revolving card credit. Loans, overdrafts and other balances
// still count towards total debt, but a car loan has no "limit" to use up, so including it would
// inflate utilisation (and the credit-score estimate) for a perfectly normal borrowing pattern.
export function countsTowardUtilization(account: Account): boolean {
  return account.accountClass === "debt" && account.type === "credit-card";
}

export function calculateDebtSummary(accounts: DebtAccount[]): DebtSummary {
  const debts = getDebtAccounts(accounts);
  const activeDebts = debts.filter((debt) => debt.balance > 0);
  const totalDebt = activeDebts.reduce((sum, debt) => sum + Number(debt.balance || 0), 0);
  const cards = debts.filter(countsTowardUtilization);
  const totalCreditLimit = cards.reduce((sum, card) => sum + Math.max(0, Number(card.creditLimit || 0)), 0);
  const cardBalance = cards.reduce((sum, card) => sum + Math.max(0, Number(card.balance || 0)), 0);
  const availableCredit = Math.max(0, totalCreditLimit - cardBalance);
  const utilization = totalCreditLimit > 0 ? (cardBalance / totalCreditLimit) * 100 : 0;
  const monthlyMinimums = activeDebts.reduce((sum, debt) => sum + Math.max(0, Number(debt.minimumPayment || 0)), 0);
  const weightedApr =
    totalDebt > 0 ? activeDebts.reduce((sum, debt) => sum + Math.max(0, Number(debt.rate || 0)) * debt.balance, 0) / totalDebt : 0;
  const nextDueDay = activeDebts
    .map((debt) => clampDueDay(debt.dueDay))
    .sort((a, b) => a - b)[0] ?? null;

  return {
    totalDebt,
    totalCreditLimit,
    availableCredit,
    utilization,
    monthlyMinimums,
    weightedApr,
    nextDueDay,
  };
}

export function calculateAssetSummary(accounts: Account[]): AssetSummary {
  const assets = getAssetAccounts(accounts);
  const byClass = (cls: AccountClass) =>
    assets.filter((a) => a.accountClass === cls).reduce((sum, a) => sum + Math.max(0, Number(a.balance || 0)), 0);

  const totalCash = byClass("cash");
  const totalSavings = byClass("savings");
  const totalInvestments = byClass("investment");
  const totalAssets = totalCash + totalSavings + totalInvestments;
  // Everything that reaches the accounts each month, however it gets there.
  const employeeContributions = assets.reduce((sum, a) => sum + Math.max(0, Number(a.monthlyContribution || 0)), 0);
  const employerContributions = assets.reduce((sum, a) => sum + employerContribution(a), 0);
  const payrollContributions = assets.filter(isPayrollContribution).reduce((sum, a) => sum + Math.max(0, Number(a.monthlyContribution || 0)), 0);
  const cashContributions = employeeContributions - payrollContributions;
  const monthlyContributions = employeeContributions + employerContributions;
  const weightedAssetRate =
    totalAssets > 0
      ? assets.reduce((sum, a) => sum + Math.max(0, Number(a.rate || 0)) * Math.max(0, Number(a.balance || 0)), 0) / totalAssets
      : 0;

  return { totalAssets, totalCash, totalSavings, totalInvestments, monthlyContributions, cashContributions, payrollContributions, employerContributions, weightedAssetRate };
}

export function calculateNetWorthSummary(accounts: Account[]): NetWorthSummary {
  const totalAssets = getAssetAccounts(accounts)
    .filter((a) => a.includeInNetWorth !== false)
    .reduce((sum, a) => sum + Math.max(0, Number(a.balance || 0)), 0);
  const totalDebt = getDebtAccounts(accounts)
    .filter((a) => a.includeInNetWorth !== false)
    .reduce((sum, a) => sum + Math.max(0, Number(a.balance || 0)), 0);
  return { netWorth: totalAssets - totalDebt, totalAssets, totalDebt };
}

// ─── Debt balance roll-forward ───────────────────────────────────────────────
//
// Debt balances are stored as a snapshot anchored to the month they were entered
// (`balanceAsOf`). The balance the app shows and computes with is derived: the snapshot is
// rolled forward one month at a time to the current month. Each month the account is charged
// interest and pays either that month's linked ledger payments (expenses tagged with the
// account's id) or, when none exist, its scheduled `minimumPayment`. Linked payments REPLACE
// the schedule for their month rather than stack on it, so importing the regular payment via
// CSV never double-counts, while importing an overpayment reduces the debt by the real amount.
//
// Accounts with no scheduled payment and no linked payments stay untouched — the balance
// behaves like the static snapshot it always was, rather than silently growing with interest.

const MONTH_KEY_PATTERN = /^\d{4}-\d{2}$/;

export function isValidMonthKey(value: unknown): value is string {
  return typeof value === "string" && MONTH_KEY_PATTERN.test(value);
}

export function monthsBetween(fromMonthKey: string, toMonthKey: string): number {
  const [fromYear, fromMonth] = fromMonthKey.split("-").map(Number);
  const [toYear, toMonth] = toMonthKey.split("-").map(Number);
  return (toYear - fromYear) * 12 + (toMonth - fromMonth);
}

// Ledger payments linked to debt accounts, summed per account per month key. Plans included: the
// forecast and Allocate read this as "what is due".
export function collectLinkedDebtPayments(months: Record<string, MonthBudget>): Map<string, Map<string, number>> {
  const byAccount = new Map<string, Map<string, number>>();
  Object.entries(months).forEach(([monthKey, month]) => {
    month.expenses.forEach((expense) => {
      if (!expense.debtAccountId) return;
      const amount = Math.abs(Number(expense.amount) || 0);
      if (amount <= 0) return;
      const byMonth = byAccount.get(expense.debtAccountId) ?? new Map<string, number>();
      byMonth.set(monthKey, (byMonth.get(monthKey) ?? 0) + amount);
      byAccount.set(expense.debtAccountId, byMonth);
    });
  });
  return byAccount;
}

// A debt's live balance: the typed figure, then month by month from the month it was typed,
// interest on what is owed at the start of each later month (the promo rate inside the window),
// then that month's ledger movement — spending on it, refunds, and payments that have happened
// (accountFlow.ts). Nothing is assumed paid: a planned payment reduces the debt when it is paid.
function liveDebtBalance(account: Account, flowsByMonth: Map<string, number> | undefined, currentMonthKey: string): number {
  const anchor = isValidMonthKey(account.balanceAsOf) ? account.balanceAsOf : currentMonthKey;
  // Cap the horizon so a corrupt anchor far in the past cannot lock up the app.
  const steps = Math.max(0, Math.min(600, monthsBetween(anchor, currentMonthKey)));
  let balance = Math.max(0, Number(account.balance) || 0) + (Number(account.ledgerOffset) || 0);
  // Movement dated in or before the anchor month (the rest of the month the balance was typed in).
  flowsByMonth?.forEach((amount, monthKey) => {
    if (monthKey <= anchor) balance += amount;
  });
  for (let step = 1; step <= steps; step += 1) {
    const monthKey = shiftMonth(anchor, step);
    if (balance > 0) {
      const annualRate = isInPromoWindow(account, monthKey) ? Number(account.promoRate) || 0 : Number(account.rate) || 0;
      balance += balance * monthlyRateFromAnnual(annualRate);
    }
    balance += flowsByMonth?.get(monthKey) ?? 0;
  }
  return roundTo(Math.max(0, balance), 2);
}

// Debt balances moved on to the current month: interest for each elapsed month plus the ledger's
// movement (see liveDebtBalance). Asset accounts are returned untouched.
export function rollForwardDebtBalances({
  accounts,
  months,
  currentMonthKey = getMonthKey(),
  todayIso,
  autoConfirmPlans,
}: {
  accounts: Account[];
  months: Record<string, MonthBudget>;
  currentMonthKey?: string;
  todayIso?: string;
  autoConfirmPlans?: boolean;
}): Account[] {
  const today = todayIso ?? (currentMonthKey === getMonthKey() ? isoToday() : `${currentMonthKey}-31`);
  const debts = accounts.filter((account) => account.accountClass === "debt");
  if (!debts.length) return accounts;
  const flows = accountFlowsByMonth(accounts, months, today, { autoConfirmPlans });
  return accounts.map((account) => {
    if (account.accountClass !== "debt") return account;
    const balance = liveDebtBalance(account, flows.get(account.id), currentMonthKey);
    return balance === account.balance ? account : { ...account, balance };
  });
}

// ─── Promo window countdown ──────────────────────────────────────────────────
//
// `promoMonths` is what the user typed ("12 months left") and `promoAsOf` is the month they typed
// it. The live count is derived from the two, so it ticks down by itself each month instead of
// staying frozen at whatever was entered. Month m is inside the window while it is no more than
// `promoMonths` months after the anchor (month 1 is the month after it was entered), matching
// effectiveAnnualRate's `monthIndex <= promoMonths` in the forecast.

export function promoMonthsRemaining(account: Account, currentMonthKey = getMonthKey()): number {
  const promoMonths = Math.max(0, Math.round(Number(account.promoMonths) || 0));
  if (promoMonths <= 0) return 0;
  const anchor = isValidMonthKey(account.promoAsOf) ? account.promoAsOf : currentMonthKey;
  return Math.max(0, promoMonths - Math.max(0, monthsBetween(anchor, currentMonthKey)));
}

export function isInPromoWindow(account: Account, monthKey: string): boolean {
  const promoMonths = Math.max(0, Math.round(Number(account.promoMonths) || 0));
  if (promoMonths <= 0) return false;
  // No anchor means the count was entered "now", so every elapsed month sat inside the window.
  if (!isValidMonthKey(account.promoAsOf)) return true;
  return monthsBetween(account.promoAsOf, monthKey) <= promoMonths;
}

// Re-expresses each account's promo window as of the current month: months left, anchored to now.
export function tickPromoWindows(accounts: Account[], currentMonthKey = getMonthKey()): Account[] {
  return accounts.map((account) => {
    const remaining = promoMonthsRemaining(account, currentMonthKey);
    if (remaining === account.promoMonths && account.promoAsOf === currentMonthKey) return account;
    return { ...account, promoMonths: remaining, promoAsOf: currentMonthKey };
  });
}

// The accounts every screen reads: debt balances rolled forward and promo windows counted down
// to the current month, then moved by the ledger transactions that belong to each account
// (see accountFlow.ts). The stored ledger keeps the user's snapshots untouched.
export function deriveLiveAccounts({
  accounts,
  months,
  currentMonthKey = getMonthKey(),
  todayIso,
  autoConfirmPlans,
}: {
  accounts: Account[];
  months: Record<string, MonthBudget>;
  currentMonthKey?: string;
  // Defaults to today when the current month is the real one, else the end of that month.
  todayIso?: string;
  // Count plans past their date as paid (LedgerState.autoConfirmPlans).
  autoConfirmPlans?: boolean;
}): Account[] {
  const today = todayIso ?? (currentMonthKey === getMonthKey() ? isoToday() : `${currentMonthKey}-31`);
  const assetsMoved = applyAccountFlows(accounts, months, today, { autoConfirmPlans });
  const debtsRolled = rollForwardDebtBalances({ accounts, months, currentMonthKey, todayIso: today, autoConfirmPlans });
  const live = accounts.map((account, index) => (account.accountClass === "debt" ? debtsRolled[index] : assetsMoved[index]));
  return tickPromoWindows(live, currentMonthKey);
}

// Interest terms apply from the day they are set. A debt whose balance was typed months ago and
// only now gets a rate (or a new one) must not be charged it for the months before, so the debt is
// re-anchored at its live balance as of today first, exactly as retyping the balance would.
export function rebaseDebtToToday(
  state: Pick<LedgerState, "accounts" | "months" | "autoConfirmPlans">,
  accountId: string,
  today = new Date(),
): Account[] {
  const monthKey = getMonthKey(today);
  const todayIso = isoToday(today);
  const account = state.accounts.find((item) => item.id === accountId);
  if (!account || account.accountClass !== "debt") return state.accounts;
  if (isValidMonthKey(account.balanceAsOf) && account.balanceAsOf >= monthKey) return state.accounts;
  const options = { autoConfirmPlans: state.autoConfirmPlans };
  const live = deriveLiveAccounts({ accounts: state.accounts, months: state.months, currentMonthKey: monthKey, todayIso, ...options }).find((item) => item.id === accountId);
  if (!live) return state.accounts;
  const rebased = state.accounts.map((item) =>
    item.id === accountId ? { ...item, balance: live.balance, balanceAsOf: monthKey, balanceSetOn: todayIso, ledgerOffset: 0 } : item,
  );
  // Whatever counts for today is already inside the live figure.
  const counted = countedFlowFor(accountId, rebased, state.months, todayIso, options);
  return counted ? rebased.map((item) => (item.id === accountId ? { ...item, ledgerOffset: -counted } : item)) : rebased;
}

// When a live debt (already rolled forward and promo-ticked) is cleared at its scheduled payment,
// and what monthly payment would clear it before any 0% window closes. `monthsToPayoff` is null
// when there is no payment or the payment never outruns the interest.
export function estimateDebtPayoff(account: Account): {
  monthsToPayoff: number | null;
  promoMonthsLeft: number;
  paymentToClearInPromo: number;
} {
  const promoMonthsLeft = Math.max(0, Math.round(Number(account.promoMonths) || 0));
  const payment = Math.max(0, Number(account.minimumPayment) || 0);
  let balance = Math.max(0, Number(account.balance) || 0);

  let paymentToClearInPromo = 0;
  if (balance > 0 && promoMonthsLeft > 0) {
    const rate = monthlyRateFromAnnual(Number(account.promoRate) || 0);
    paymentToClearInPromo =
      rate > 0 ? (balance * rate) / (1 - Math.pow(1 + rate, -promoMonthsLeft)) : balance / promoMonthsLeft;
  }

  if (balance <= 0) return { monthsToPayoff: 0, promoMonthsLeft, paymentToClearInPromo };
  if (payment <= 0) return { monthsToPayoff: null, promoMonthsLeft, paymentToClearInPromo };

  for (let monthIndex = 1; monthIndex <= 600; monthIndex += 1) {
    balance += balance * monthlyRateFromAnnual(effectiveAnnualRate(account, monthIndex));
    balance -= payment;
    if (balance <= 0.005) return { monthsToPayoff: monthIndex, promoMonthsLeft, paymentToClearInPromo };
  }
  return { monthsToPayoff: null, promoMonthsLeft, paymentToClearInPromo };
}

// Projects net worth forward by routing each month's surplus into the user's accounts,
// then growing/shrinking every balance at its own (promo-aware, compounding) rate.
//
// The guiding rule: moving money between a person's own accounts does not change net worth.
// Only three things move it month to month — fresh surplus in, asset growth, and debt interest.
// So contributions and debt payments are modelled as transfers out of a "cash" bucket, never as
// extra inflows/outflows. Leftover surplus collects in that cash bucket (which may go negative,
// representing drawing down reserves).
// Recurring ledger rows linked to one of the user's accounts (a debt payment, or a transfer into
// savings), summed per account. These are the same money as that account's monthly payment or
// contribution, seen from the ledger side.
export function recurringAccountTransfersByAccount(month: MonthBudget): Record<string, number> {
  const byAccount: Record<string, number> = {};
  month.expenses.forEach((expense) => {
    const accountId = expense.debtAccountId ?? expense.toAccountId;
    if (!accountId || !isRecurring(expense)) return;
    byAccount[accountId] = (byAccount[accountId] ?? 0) + Math.max(0, Number(expense.amount) || 0);
  });
  return byAccount;
}

// What the user puts into an asset account a month: the linked ledger transfer when there is one
// (that is what the user really moves), otherwise the contribution set on the account.
export function effectiveContribution(account: Account, linkedTransfers: Record<string, number>): number {
  if (account.accountClass === "debt") return 0;
  return account.id in linkedTransfers ? Math.max(0, linkedTransfers[account.id]) : Math.max(0, Number(account.monthlyContribution) || 0);
}

// Money an employer adds on top (a 401(k) match, the employer's pension contribution). It never
// passes through the user's budget, so it only ever adds to the account.
export function employerContribution(account: Account): number {
  if (account.accountClass === "debt") return 0;
  return Math.max(0, Number(account.employerMonthlyContribution) || 0);
}

// Payroll contributions come out of gross pay before take-home, and the ledger's income is
// take-home — so they are already "gone" from the surplus and must not be taken out of cash again.
export function isPayrollContribution(account: Account): boolean {
  return account.accountClass !== "debt" && account.contributionSource === "payroll";
}

// What actually leaves the budget for this account each month. A linked ledger row is real money
// moving, whatever the account's contribution source says.
export function cashContribution(account: Account, linkedTransfers: Record<string, number>): number {
  if (account.accountClass === "debt") return 0;
  if (account.id in linkedTransfers) return Math.max(0, linkedTransfers[account.id]);
  return isPayrollContribution(account) ? 0 : effectiveContribution(account, linkedTransfers);
}

// Everything that lands in the account each month: the user's contribution plus the employer's.
export function accountInflow(account: Account, linkedTransfers: Record<string, number>): number {
  return effectiveContribution(account, linkedTransfers) + employerContribution(account);
}

export function buildNetWorthOutlook({
  accounts,
  projection,
  months,
  startDate = new Date(),
  linkedTransfers = {},
}: {
  accounts: Account[];
  projection: Projection;
  months: number;
  startDate?: Date;
  // From recurringAccountTransfersByAccount(month). A debt payment or savings transfer in the
  // ledger already lowers the recurring surplus; without this the forecast would also move it out
  // of cash, taking the same money twice. Linked accounts use the ledger amount, added back here.
  linkedTransfers?: Record<string, number>;
}): NetWorthPoint[] {
  const accountIds = new Set(accounts.map((account) => account.id));
  const linkedBack = Object.entries(linkedTransfers)
    .filter(([id]) => accountIds.has(id))
    .reduce((sum, [, amount]) => sum + Math.max(0, amount), 0);
  const working = accounts.map((account) => ({
    accountClass: account.accountClass,
    balance: Math.max(0, Number(account.balance || 0)),
    rate: Number(account.rate || 0),
    promoRate: Number(account.promoRate || 0),
    promoMonths: Math.max(0, Math.round(Number(account.promoMonths || 0))),
    // Inflow lands in the account; only the cash part is taken out of the budget's surplus.
    contribution: accountInflow(account, linkedTransfers),
    fromCash: cashContribution(account, linkedTransfers),
    payment:
      account.accountClass === "debt" && account.id in linkedTransfers
        ? Math.max(0, linkedTransfers[account.id])
        : Math.max(0, Number(account.minimumPayment || 0)),
    includeInNetWorth: account.includeInNetWorth !== false,
  }));

  // Surplus that has not been explicitly routed to a named account lands here. Always counted in
  // net worth (it is real money); allowed to go negative when contributions/payments outrun surplus.
  let unallocatedCash = 0;

  return Array.from({ length: months + 1 }, (_, monthIndex) => {
    let interestCharged = 0;
    let growthEarned = 0;

    if (monthIndex > 0) {
      // 1. Fresh surplus arrives. Only the recurring run rate repeats month to month — a one-off
      //    expense or windfall this month should not be extrapolated across the whole forecast.
      unallocatedCash += projection.recurringMonthlySurplus + linkedBack;

      // 2. Route contributions into asset accounts. The user's own money is a transfer out of cash
      //    (net worth unchanged); payroll and employer money arrives from outside the budget.
      working.forEach((account) => {
        if (account.accountClass === "debt" || account.contribution <= 0) return;
        account.balance += account.contribution;
        unallocatedCash -= account.fromCash;
      });

      // 3. Pay debts (transfer out of cash) and apply debt interest.
      working.forEach((account) => {
        if (account.accountClass !== "debt" || account.balance <= 0) return;
        const monthlyInterest = account.balance * monthlyRateFromAnnual(effectiveAnnualRate(account, monthIndex));
        interestCharged += monthlyInterest;
        const owed = account.balance + monthlyInterest;
        const actualPayment = Math.min(account.payment, owed);
        account.balance = Math.max(0, owed - actualPayment);
        unallocatedCash -= actualPayment;
      });

      // 4. Grow asset balances at their effective compounding rate.
      working.forEach((account) => {
        if (account.accountClass === "debt") return;
        const growth = account.balance * monthlyRateFromAnnual(effectiveAnnualRate(account, monthIndex));
        growthEarned += growth;
        account.balance += growth;
      });
    }

    let cashBalance = unallocatedCash;
    let savingsBalance = 0;
    let investmentBalance = 0;
    let debtBalance = 0;

    working.forEach((account) => {
      if (!account.includeInNetWorth) return;
      if (account.accountClass === "debt") debtBalance += account.balance;
      else if (account.accountClass === "savings") savingsBalance += account.balance;
      else if (account.accountClass === "investment") investmentBalance += account.balance;
      else cashBalance += account.balance;
    });

    const assetBalance = cashBalance + savingsBalance + investmentBalance;
    const date = new Date(startDate.getFullYear(), startDate.getMonth() + monthIndex, 1);

    return {
      monthIndex,
      label: new Intl.DateTimeFormat("en", { month: "short", year: monthIndex % 12 === 0 ? "2-digit" : undefined }).format(date),
      netWorth: assetBalance - debtBalance,
      assetBalance,
      cashBalance,
      savingsBalance,
      investmentBalance,
      debtBalance,
      interestCharged,
      growthEarned,
    };
  });
}

export function buildMonthlyFlowPoints(ledger: LedgerState): MonthlyFlowPoint[] {
  const [year] = ledger.selectedMonth.split("-").map(Number);

  return Array.from({ length: 12 }, (_, index) => {
    const monthKey = `${year}-${String(index + 1).padStart(2, "0")}`;
    const month = ledger.months[monthKey];
    const projection = calculateProjection(month ?? emptyBudget);

    return {
      monthKey,
      label: new Date(year, index, 1).toLocaleString("en", { month: "short" }),
      income: projection.monthlyIncome,
      expenses: projection.monthlyExpenses,
      surplus: projection.monthlySurplus,
      hasData: Boolean(month && (month.incomes.length || month.expenses.length || month.note)),
    };
  });
}

export function calculateHealthScore({
  projection,
  debtSummary,
  accounts,
  savingsTarget,
}: {
  projection: Projection;
  debtSummary: DebtSummary;
  accounts: Account[];
  savingsTarget: number;
}): HealthScoreBreakdown {
  const debts = getDebtAccounts(accounts);

  // Nothing entered yet — return a blank result rather than a misleading score.
  const hasAnyData =
    projection.monthlyIncome > 0 ||
    projection.monthlyExpenses > 0 ||
    debtSummary.totalDebt > 0 ||
    debtSummary.monthlyMinimums > 0;

  const NO_DATA_DETAIL =
    "Add income or expenses for the current month to generate a financial health score. The score requires at least some data to be meaningful.";

  if (!hasAnyData) {
    return {
      score: 0,
      estimatedCreditScore: 0,
      cashFlowScore: 0,
      debtLoadScore: 0,
      utilizationScore: 0,
      paymentPressureScore: 0,
      savingsScore: 0,
      summary: "N/A",
      detail: NO_DATA_DETAIL,
      noData: true,
      actions: [],
    };
  }

  const income = projection.monthlyIncome;
  const expenseRatio = income > 0 ? projection.monthlyExpenses / income : projection.monthlyExpenses > 0 ? 2 : 0;
  const paymentPressure = income > 0 ? debtSummary.monthlyMinimums / income : debtSummary.monthlyMinimums > 0 ? 1 : 0;
  const cardStats = calculateCreditCardStats(debts);
  const activeHighAprDebt = debts.some((debt) => debt.balance > 0 && debt.rate >= 20 && debt.promoMonths <= 0);
  const paymentNotReducingDebt = debts.some(paymentBelowInterest);

  const cashFlowScore = clampPercent(
    income <= 0
      ? projection.monthlyExpenses > 0 || debtSummary.monthlyMinimums > 0
        ? 20
        : 70
      : 100 - Math.max(0, expenseRatio - 0.65) * 115 + Math.max(0, projection.savingsRate) * 0.25,
  );
  const debtLoadScore = clampPercent(100 - Math.min(60, Math.max(0, debtSummary.totalDebt / Math.max(income * 12, 1)) * 45));
  const utilizationScore = clampPercent(100 - cardStats.totalUtilization * 0.95 - Math.max(0, cardStats.maxUtilization - 70) * 0.55);
  const paymentPressureScore = clampPercent(100 - paymentPressure * 190);
  const savingsScore = clampPercent(60 + projection.savingsRate * 1.7 - Math.max(0, savingsTarget - projection.savingsRate) * 1.1);

  // Each factor counts once. Running a deficit, maxed cards and heavy payments already pull their
  // own factor down; penalising them again on top used to drive a struggling month to a flat 0.
  // The two flags below are risks no factor captures on its own.
  const parts = { cashFlowScore, debtLoadScore, utilizationScore, paymentPressureScore, savingsScore };
  const flags = { activeHighAprDebt, paymentNotReducingDebt };
  const score = combineHealthScore(parts, flags);

  const estimatedCreditScore = estimateCreditScore({
    totalUtilization: cardStats.totalUtilization,
    maxUtilization: cardStats.maxUtilization,
    hasCards: cardStats.totalLimit > 0,
  });

  return {
    score: roundTo(score / 10, 1),
    estimatedCreditScore,
    cashFlowScore: roundTo(cashFlowScore, 0),
    debtLoadScore: roundTo(debtLoadScore, 0),
    utilizationScore: roundTo(utilizationScore, 0),
    paymentPressureScore: roundTo(paymentPressureScore, 0),
    savingsScore: roundTo(savingsScore, 0),
    summary: score >= 78 ? "Strong" : score >= 58 ? "Stable" : score >= 38 ? "Tight" : "Under pressure",
    detail:
      "Calculated from income cover, outflow, savings rate, debt balance, monthly payment pressure, card utilisation, active APR exposure, and whether payments appear to reduce balances. Next steps are ranked by how much each would lift the score. The credit score is a rough estimate from card utilisation, not a bureau score.",
    noData: false,
    actions: healthActions({ projection, debts, cardStats, paymentPressure, savingsTarget, parts, flags, score }),
  };
}

// A debt whose regular payment doesn't cover its interest, so the balance grows. Student loans
// repaid from income (UK plans, US federal) are left out: there that is normal, the balance is
// written off in the end, and overpaying them is often the wrong move.
function paymentBelowInterest(debt: DebtAccount): boolean {
  if (debt.balance <= 0 || debt.rate <= 0 || debt.promoMonths > 0) return false;
  if (debt.type === "student-loan" && debt.studentLoanType !== "private") return false;
  return debt.minimumPayment <= debt.balance * (debt.rate / 100 / 12);
}

type HealthParts = { cashFlowScore: number; debtLoadScore: number; utilizationScore: number; paymentPressureScore: number; savingsScore: number };
type HealthFlags = { activeHighAprDebt: boolean; paymentNotReducingDebt: boolean };

function combineHealthScore(parts: HealthParts, flags: HealthFlags): number {
  let score =
    parts.cashFlowScore * 0.32 + parts.debtLoadScore * 0.16 + parts.utilizationScore * 0.22 + parts.paymentPressureScore * 0.18 + parts.savingsScore * 0.12;
  if (flags.activeHighAprDebt) score -= 4;
  if (flags.paymentNotReducingDebt) score -= 9;
  return clampPercent(score);
}

// The concrete changes that would lift the score most, each with what it is worth (in points out
// of 10) and the money involved where the ledger can say. A factor already at the 75 target is left alone.
function healthActions({
  projection,
  debts,
  cardStats,
  paymentPressure,
  savingsTarget,
  parts,
  flags,
  score,
}: {
  projection: Projection;
  debts: DebtAccount[];
  cardStats: ReturnType<typeof calculateCreditCardStats>;
  paymentPressure: number;
  savingsTarget: number;
  parts: HealthParts;
  flags: HealthFlags;
  score: number;
}): HealthAction[] {
  const income = projection.monthlyIncome;
  const actions: HealthAction[] = [];
  const gain = (changes: Partial<HealthParts>, flagChanges: Partial<HealthFlags> = {}) =>
    roundTo((combineHealthScore({ ...parts, ...changes }, { ...flags, ...flagChanges }) - score) / 10, 1);
  const TARGET = 75;

  // Minimums that don't cover the interest: the balance grows however long it is paid.
  if (flags.paymentNotReducingDebt) {
    const trapped = debts.filter(paymentBelowInterest);
    const shortfall = trapped.reduce((sum, debt) => sum + debt.balance * (debt.rate / 100 / 12) - debt.minimumPayment, 0);
    actions.push({ id: "interest-trap", gain: gain({}, { paymentNotReducingDebt: false }), amount: Math.ceil(shortfall + 1), name: trapped[0]?.name });
  }

  if (parts.cashFlowScore < TARGET) {
    actions.push({
      id: "cash-flow",
      gain: gain({ cashFlowScore: TARGET }),
      amount: projection.monthlySurplus < 0 ? Math.ceil(-projection.monthlySurplus) : undefined,
      percent: income > 0 ? Math.round((projection.monthlyExpenses / income) * 100) : undefined,
    });
  }

  if (parts.utilizationScore < TARGET && cardStats.totalLimit > 0) {
    // Getting cards under 30% of their limits is the usual line lenders look for.
    const payDown = cardStats.totalBalance - cardStats.totalLimit * 0.3;
    if (payDown > 0) actions.push({ id: "cards", gain: gain({ utilizationScore: clampPercent(100 - 30 * 0.95) }), amount: Math.ceil(payDown), percent: Math.round(cardStats.totalUtilization) });
  }

  if (parts.paymentPressureScore < TARGET && income > 0) {
    // Clearing the smallest balance frees its minimum for good.
    const smallest = [...debts].filter((debt) => debt.balance > 0 && debt.minimumPayment > 0).sort((a, b) => a.balance - b.balance)[0];
    if (smallest) {
      const freed = clampPercent(100 - Math.max(0, paymentPressure - smallest.minimumPayment / income) * 190);
      actions.push({ id: "payments", gain: gain({ paymentPressureScore: freed }), amount: Math.round(smallest.minimumPayment), name: smallest.name, percent: Math.round(paymentPressure * 100) });
    }
  }

  if (parts.debtLoadScore < TARGET && income > 0) {
    const months = debts.reduce((sum, debt) => sum + Math.max(0, debt.balance), 0) / income;
    actions.push({ id: "debt", gain: gain({ debtLoadScore: TARGET }), percent: Math.round(months) });
  }

  // Saving more only makes sense once the month isn't already in the red.
  if (parts.savingsScore < TARGET && projection.monthlySurplus >= 0 && income > 0 && projection.savingsRate < savingsTarget) {
    actions.push({
      id: "savings",
      gain: gain({ savingsScore: clampPercent(60 + savingsTarget * 1.7) }),
      amount: Math.ceil(((savingsTarget - projection.savingsRate) / 100) * income),
      percent: savingsTarget,
    });
  }

  // Anything worth less than 0.2 of a point isn't worth a place on the card.
  return actions.filter((action) => action.gain >= 0.2).sort((a, b) => b.gain - a.gain);
}

export function buildFinancialSignals({
  projection,
  debtSummary,
  accounts,
  assetSummary,
  month,
  savingsTarget,
}: {
  projection: Projection;
  debtSummary: DebtSummary;
  accounts: Account[];
  assetSummary: AssetSummary;
  month: MonthBudget;
  savingsTarget: number;
}): FinancialSignal[] {
  const signals: FinancialSignal[] = [];
  const debts = getDebtAccounts(accounts);
  const income = projection.monthlyIncome;
  const expenseRatio = income > 0 ? (projection.monthlyExpenses / income) * 100 : projection.monthlyExpenses > 0 ? 100 : 0;
  const paymentPressure = income > 0 ? (debtSummary.monthlyMinimums / income) * 100 : debtSummary.monthlyMinimums > 0 ? 100 : 0;
  const cardStats = calculateCreditCardStats(debts);

  if (income <= 0 && (projection.monthlyExpenses > 0 || debtSummary.monthlyMinimums > 0)) {
    signals.push({
      id: "missing-income",
      title: "Income missing",
      summary: "Outflows or debt payments exist but no income is entered for this month.",
      detail: "Without income, cash-flow and debt pressure are likely overstated. Add regular pay or other inflows before trusting the forecast.",
      tone: "warning",
    });
  }

  if (income > 0 && projection.monthlyExpenses > income) {
    signals.push({
      id: "outflow-pressure",
      title: "Outflow is higher than income",
      summary: `Outflow is ${formatRatio(expenseRatio)} of income for the selected month.`,
      detail: "Spending more than income usually means savings fall or debt rises unless this is a planned one-off month.",
      tone: "danger",
    });
  }

  const over90Cards = cardStats.cards.filter((card) => card.utilization >= 90);
  over90Cards.slice(0, 3).forEach((card) => {
    signals.push({
      id: `card-utilization-${card.id}`,
      title: "Card utilisation over 90%",
      summary: `${card.name} is at ${formatRatio(card.utilization)} of its credit limit.`,
      detail: "Very high utilisation can drag down a credit-score estimate and leaves little room for interest, fees, or unexpected spending.",
      tone: "danger",
    });
  });

  if (cardStats.totalLimit > 0 && cardStats.totalUtilization >= 80) {
    signals.push({
      id: "total-credit-utilization",
      title: "Overall credit utilisation over 80%",
      summary: `Cards use ${formatRatio(cardStats.totalUtilization)} of available credit.`,
      detail: "High total utilisation is a classic pressure signal. Paying balances below 50%, then below 30%, usually gives the forecast more breathing room.",
      tone: cardStats.totalUtilization >= 90 ? "danger" : "warning",
    });
  }

  if (paymentPressure >= 35) {
    signals.push({
      id: "debt-payment-pressure-high",
      title: "Debt payments are heavy",
      summary: `Tracked monthly payments are ${formatRatio(paymentPressure)} of income.`,
      detail: "When debt payments take more than about a third of income, missed payments and new borrowing become easier to trigger.",
      tone: "danger",
    });
  } else if (paymentPressure >= 20) {
    signals.push({
      id: "debt-payment-pressure",
      title: "Debt payments need watching",
      summary: `Tracked monthly payments are ${formatRatio(paymentPressure)} of income.`,
      detail: "This payment load can limit saving and absorb cash-flow shocks, especially if income varies month to month.",
      tone: "warning",
    });
  }

  debts
    .filter((debt) => debt.balance > 0 && debt.rate >= 20 && debt.promoMonths <= 0)
    .slice(0, 2)
    .forEach((debt) => {
      signals.push({
        id: `high-apr-${debt.id}`,
        title: "High interest is active",
        summary: `${debt.name} has ${formatRatio(debt.rate)} APR applying now.`,
        detail: "High APR compounds the balance quickly, so paying above the monthly minimum has an outsized effect on future net worth.",
        tone: "warning",
      });
    });

  debts
    .filter((debt) => debt.balance > 0 && debt.rate > 0 && debt.promoMonths > 0 && debt.promoMonths <= 3)
    .slice(0, 2)
    .forEach((debt) => {
      signals.push({
        id: `promo-ending-${debt.id}`,
        title: "Interest-free period ending soon",
        summary: `${debt.name} has ${debt.promoMonths} interest-free ${debt.promoMonths === 1 ? "month" : "months"} left.`,
        detail: "The net-worth forecast starts applying APR after the 0% period. Plan payments before that date if the balance is still material.",
        tone: "warning",
      });
    });

  debts
    .filter((debt) => {
      if (debt.balance <= 0 || debt.rate <= 0 || debt.promoMonths > 0) return false;
      return debt.minimumPayment <= debt.balance * (debt.rate / 100 / 12);
    })
    .slice(0, 2)
    .forEach((debt) => {
      signals.push({
        id: `interest-only-${debt.id}`,
        title: "Payment may not reduce balance",
        summary: `${debt.name}'s monthly payment is at or below estimated monthly interest.`,
        detail: "If the payment only covers interest, the balance may stall or grow. Increase payment or reduce APR to improve the outlook.",
        tone: "danger",
      });
    });

  if (income > 0 && projection.savingsRate < 0) {
    signals.push({
      id: "negative-savings-rate",
      title: "Negative savings rate",
      summary: `Savings rate is ${formatRatio(projection.savingsRate)}.`,
      detail: "A negative savings rate means the month is funded from existing cash, credit, or overdraft unless there is a planned one-off reason.",
      tone: "danger",
    });
  } else if (income > 0 && projection.savingsRate < savingsTarget) {
    signals.push({
      id: "savings-target-gap",
      title: "Savings target gap",
      summary: `Savings rate is ${formatRatio(projection.savingsRate)} against a ${formatRatio(savingsTarget)} target.`,
      detail: "Missing the savings target is not always urgent, but repeated misses weaken the net-worth forecast.",
      tone: "info",
    });
  }

  // Emergency fund: liquid cash + savings against monthly outflow.
  const liquidReserve = assetSummary.totalCash + assetSummary.totalSavings;
  const monthlyOutflow = projection.monthlyExpenses + debtSummary.monthlyMinimums;
  if (monthlyOutflow > 0 && (assetSummary.totalCash > 0 || assetSummary.totalSavings > 0)) {
    const monthsCovered = liquidReserve / monthlyOutflow;
    if (monthsCovered < 3) {
      signals.push({
        id: "emergency-fund-low",
        title: "Emergency fund under 3 months",
        summary: `Liquid savings cover about ${roundTo(monthsCovered, 1)} ${monthsCovered === 1 ? "month" : "months"} of outflow.`,
        detail: "A common guideline is 3–6 months of essential outflow in easy-access cash or savings before locking money into investments.",
        tone: monthsCovered < 1 ? "warning" : "info",
      });
    }
  }

  // Over-allocation: routing more into accounts each month than the surplus can fund. Only money
  // that leaves the budget counts — payroll and employer contributions never touch the surplus.
  if (assetSummary.cashContributions > 0 && projection.monthlySurplus >= 0 && assetSummary.cashContributions > projection.monthlySurplus + 1) {
    signals.push({
      id: "contribution-over-allocation",
      title: "Contributions exceed surplus",
      summary: "Monthly contributions are more than this month's surplus.",
      detail: "Routing more into savings and investments than your surplus covers will draw down cash over time. The forecast lets cash go negative to show this — adjust contributions or income to stay sustainable.",
      tone: "warning",
    });
  }

  // Cash drag: a large idle cash pile earning nothing while reserves are already healthy.
  if (assetSummary.totalCash > 0 && monthlyOutflow > 0) {
    const cashMonths = assetSummary.totalCash / monthlyOutflow;
    if (cashMonths >= 9 && assetSummary.totalCash >= 5000) {
      signals.push({
        id: "cash-drag",
        title: "Large cash balance is idle",
        summary: `Cash covers about ${Math.round(cashMonths)} months of outflow.`,
        detail: "Beyond a healthy emergency fund, cash held at 0% loses value to inflation. Some of this could move to interest-bearing savings or longer-term investments, depending on your plans.",
        tone: "info",
      });
    }
  }

  const uncategorizedShare = projection.monthlyExpenses > 0 ? (projection.unpaidTotal / projection.monthlyExpenses) * 100 : 0;
  if (uncategorizedShare > 30 && month.expenses.length > 0) {
    signals.push({
      id: "categorization-gap",
      title: "Uncategorised spend is high",
      summary: `${formatRatio(uncategorizedShare)} of outflow is not categorised.`,
      detail: "This weakens category insights and can hide which spending area is causing pressure. Full categorisation is healthy, not an anomaly.",
      tone: "info",
    });
  }

  if (!signals.length) {
    signals.push({
      id: "no-urgent-signals",
      title: "No urgent financial signals",
      summary: "Income covers outflow and tracked credit pressure is under the main warning thresholds.",
      detail: "This does not guarantee everything is perfect, but nothing in the current local data crosses a high-risk threshold.",
      tone: "good",
    });
  }

  return signals.slice(0, 6);
}

export function sumAmounts(items: Array<IncomeEntry | ExpenseEntry>): number {
  return items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
}

export function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export function clampDueDay(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(31, Math.round(value)));
}

export function clampWholeNumber(value: number, max = 600): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(max, Math.round(value)));
}

function calculateCreditCardStats(debts: DebtAccount[]) {
  const cards = debts
    .filter((debt) => countsTowardUtilization(debt) && debt.creditLimit > 0)
    .map((debt) => ({
      id: debt.id,
      name: debt.name,
      balance: Math.max(0, Number(debt.balance || 0)),
      limit: Math.max(0, Number(debt.creditLimit || 0)),
      utilization: (Math.max(0, Number(debt.balance || 0)) / Math.max(1, Number(debt.creditLimit || 0))) * 100,
    }));
  const totalBalance = cards.reduce((sum, card) => sum + card.balance, 0);
  const totalLimit = cards.reduce((sum, card) => sum + card.limit, 0);
  const totalUtilization = totalLimit > 0 ? (totalBalance / totalLimit) * 100 : 0;
  const maxUtilization = cards.reduce((max, card) => Math.max(max, card.utilization), 0);

  return {
    cards,
    totalBalance,
    totalLimit,
    totalUtilization,
    maxUtilization,
  };
}

// Credit agencies never see income, spending or interest rates, so only card utilisation, the
// one scoring factor this ledger holds, moves the estimate. The baseline assumes payments are
// made on time; missed payments, account age and searches (which this app can't see) are why
// a real score can differ, and why someone can enter theirs instead.
function estimateCreditScore({ totalUtilization, maxUtilization, hasCards }: { totalUtilization: number; maxUtilization: number; hasCards: boolean }) {
  let estimate = 700;
  if (!hasCards) return estimate;

  if (totalUtilization >= 90) estimate -= 120;
  else if (totalUtilization >= 80) estimate -= 95;
  else if (totalUtilization >= 50) estimate -= 50;
  else if (totalUtilization >= 30) estimate -= 20;
  else if (totalUtilization > 0 && totalUtilization <= 10) estimate += 30;

  if (maxUtilization >= 90) estimate -= 40;
  else if (maxUtilization >= 80) estimate -= 24;

  return Math.max(300, Math.min(850, Math.round(estimate)));
}

function roundTo(value: number, digits: number) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function formatRatio(value: number) {
  return `${roundTo(value, 1).toLocaleString("en", { maximumFractionDigits: 1 })}%`;
}

export function buildCsvExport(state: LedgerState): string {
  // Tags are appended at the end so spreadsheets built on the older columns still work.
  const rows = [["month", "currency", "type", "date", "name", "category", "amount", "note", "tags"]];

  Object.entries(state.months).forEach(([monthKey, month]) => {
    month.incomes.forEach((income) => {
      rows.push([monthKey, state.currency, "income", income.date ?? "", income.source, income.category ?? "", String(income.amount), "", entryTags(income).join(" ")]);
    });

    month.expenses.forEach((expense) => {
      rows.push([monthKey, state.currency, "expense", expense.date ?? "", expense.name, expense.category, String(expense.amount), "", entryTags(expense).join(" ")]);
    });

    if (month.note) {
      rows.push([monthKey, state.currency, "note", "", "month note", "", "", month.note, ""]);
    }
  });

  return rows
    .map((row) =>
      row
        .map((cell) => {
          const value = String(cell);
          return value.includes(",") || value.includes("\"") || value.includes("\n") ? `"${value.replaceAll("\"", "\"\"")}"` : value;
        })
        .join(","),
    )
    .join("\n");
}

// ─── Goal sequencing engine ───────────────────────────────────────────────────

/**
 * Runs a month-by-month waterfall simulation over a list of SavingsGoals.
 *
 * Priority ordering: goals with lower `priority` number are funded first each month.
 * Fill goals (fundingMode === "fill") always receive leftover surplus after fixed goals.
 * Optional AER % compounds the accumulated balance monthly before the contribution is added.
 * When a goal completes, its monthly allocation is freed and available the following month.
 */
export function runGoalSequence({
  goals,
  monthlySurplus,
  horizonMonths,
  startDate = new Date(),
  dedicatedMonthly = {},
  analyzeGaps = true,
}: {
  goals: SavingsGoal[];
  monthlySurplus: number;
  horizonMonths: number;
  startDate?: Date;
  // Money that can only go to one goal, keyed by goal id: a linked account's monthly
  // contribution. Paid in before the shared surplus is split, and never shared with other goals.
  dedicatedMonthly?: Record<string, number>;
  // The gap solvers below re-run the simulation many times; those inner runs must not solve gaps
  // of their own or the recursion explodes (every at-risk deadline spawned 32 nested solves).
  analyzeGaps?: boolean;
}): GoalSequenceResult {
  const hasDedicated = goals.some((goal) => (dedicatedMonthly[goal.id] ?? 0) > 0);
  if (!goals.length || (monthlySurplus <= 0 && !hasDedicated)) {
    return {
      timeline: [],
      goals: goals.map((g) => ({
        goalId: g.id,
        name: g.name,
        color: g.color,
        target: g.target,
        completionMonth: null,
        completionDate: null,
        shortfall: Math.max(0, g.target - g.saved),
        extraMonthlyNeeded: 0,
        extraMonthsNeeded: 0,
        status: "no-deadline" as GoalStatus,
      })),
      horizonMonths,
      avgUnallocatedSurplus: Math.max(0, monthlySurplus),
    };
  }

  // Sort: fixed/auto before fill, then by priority ascending.
  const sorted = [...goals].sort((a, b) => {
    if (a.fundingMode === "fill" && b.fundingMode !== "fill") return 1;
    if (b.fundingMode === "fill" && a.fundingMode !== "fill") return -1;
    return a.priority - b.priority;
  });

  // Working state per goal.
  type WorkingGoal = {
    goal: SavingsGoal;
    accumulated: number;
    completionMonth: number | null;
  };

  function simulate(surplus: number, horizon: number): { working: WorkingGoal[]; timeline: GoalMonthPoint[] } {
    const working: WorkingGoal[] = sorted.map((g) => ({
      goal: g,
      accumulated: Math.min(g.saved, g.target),
      completionMonth: g.saved >= g.target ? 0 : null,
    }));

    const timeline: GoalMonthPoint[] = [];
    let totalUnallocated = 0;

    for (let month = 1; month <= horizon; month++) {
      const date = new Date(startDate.getFullYear(), startDate.getMonth() + month, 1);
      const label = new Intl.DateTimeFormat("en", { month: "short", year: "2-digit" }).format(date);

      let remaining = surplus;
      const perGoal: GoalMonthPoint["perGoal"] = {};
      // Interest is applied once per goal per month, whichever funding step reaches it first.
      const grown = new Set<string>();
      const grow = (w: WorkingGoal) => {
        if (grown.has(w.goal.id)) return;
        grown.add(w.goal.id);
        if (w.goal.interestRate > 0) {
          const monthlyRate = Math.pow(1 + w.goal.interestRate / 100, 1 / 12) - 1;
          w.accumulated *= 1 + monthlyRate;
        }
      };

      // Dedicated money (a linked account's contribution) goes in first, to its own goal only.
      for (const w of working) {
        const dedicated = dedicatedMonthly[w.goal.id] ?? 0;
        if (w.completionMonth !== null || dedicated <= 0) continue;
        grow(w);
        const contribution = Math.min(dedicated, Math.max(0, w.goal.target - w.accumulated));
        w.accumulated = Math.min(w.accumulated + contribution, w.goal.target);
        perGoal[w.goal.id] = { accumulated: w.accumulated, contribution, complete: false };
        if (w.accumulated >= w.goal.target) {
          w.completionMonth = month;
          perGoal[w.goal.id].complete = true;
        }
      }

      // Active = not yet complete.
      const active = working.filter((w) => w.completionMonth === null);
      const fillGoals = active.filter((w) => w.goal.fundingMode === "fill");
      const fixedGoals = active.filter((w) => w.goal.fundingMode !== "fill");

      // Fund fixed/auto goals first.
      for (const w of fixedGoals) {
        if (remaining <= 0) break;
        const contribution = Math.min(w.goal.monthlyAmount, remaining);

        // Apply monthly compounding on accumulated balance.
        grow(w);

        w.accumulated = Math.min(w.accumulated + contribution, w.goal.target);
        remaining = Math.max(0, remaining - contribution);

        const earlier = perGoal[w.goal.id]?.contribution ?? 0;
        perGoal[w.goal.id] = { accumulated: w.accumulated, contribution: earlier + contribution, complete: false };

        if (w.accumulated >= w.goal.target) {
          w.completionMonth = month;
          perGoal[w.goal.id].complete = true;
          // Refund unused allocation.
          remaining += Math.max(0, w.goal.monthlyAmount - contribution);
        }
      }

      // Fill goal(s) absorb remaining surplus.
      for (const w of fillGoals) {
        if (remaining <= 0) break;
        const contribution = remaining;

        grow(w);

        w.accumulated = Math.min(w.accumulated + contribution, w.goal.target);
        remaining = 0;

        const earlier = perGoal[w.goal.id]?.contribution ?? 0;
        perGoal[w.goal.id] = { accumulated: w.accumulated, contribution: earlier + contribution, complete: false };

        if (w.accumulated >= w.goal.target) {
          w.completionMonth = month;
          perGoal[w.goal.id].complete = true;
        }
      }

      // Already-complete goals: mark in timeline.
      for (const w of working) {
        if (!perGoal[w.goal.id]) {
          perGoal[w.goal.id] = { accumulated: w.accumulated, contribution: 0, complete: w.completionMonth !== null };
        }
      }

      totalUnallocated += remaining;
      timeline.push({ month, label, perGoal, unallocated: remaining });
    }

    return { working, timeline };
  }

  const { working, timeline } = simulate(hasDedicated ? Math.max(0, monthlySurplus) : monthlySurplus, horizonMonths);

  // Build outcomes + gap analysis.
  const outcomeGoals: GoalOutcome[] = sorted.map((g) => {
    const w = working.find((x) => x.goal.id === g.id)!;
    const completionMonth = w.completionMonth;
    const completionDate = completionMonth !== null && completionMonth > 0
      ? new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(
          new Date(startDate.getFullYear(), startDate.getMonth() + completionMonth, 1),
        )
      : completionMonth === 0 ? "Already complete" : null;

    const shortfall = Math.max(0, g.target - w.accumulated);

    let extraMonthlyNeeded = 0;
    let extraMonthsNeeded = 0;
    let status: GoalStatus = "no-deadline";

    if (g.saved >= g.target) {
      status = "complete";
    } else if (g.deadlineMonths > 0) {
      const withinDeadline = completionMonth !== null && completionMonth <= g.deadlineMonths;
      if (withinDeadline) {
        const monthsToSpare = g.deadlineMonths - (completionMonth ?? g.deadlineMonths);
        status = monthsToSpare <= 2 ? "tight" : "on-track";
      } else {
        status = "at-risk";
        if (analyzeGaps) {
          // Solve: how much extra monthly surplus is needed?
          extraMonthlyNeeded = solveExtraMonthly(g, sorted, monthlySurplus, g.deadlineMonths, startDate, dedicatedMonthly);
          // How many months past the deadline it lands: known when it completes inside the
          // horizon, otherwise searched for beyond it.
          extraMonthsNeeded =
            completionMonth !== null
              ? Math.max(0, completionMonth - g.deadlineMonths)
              : Math.max(0, solveExtraMonths(g, sorted, monthlySurplus, horizonMonths, startDate, dedicatedMonthly) + horizonMonths - g.deadlineMonths);
        }
      }
    } else {
      status = completionMonth !== null ? "no-deadline" : "no-deadline";
    }

    return {
      goalId: g.id,
      name: g.name,
      color: g.color,
      target: g.target,
      completionMonth,
      completionDate,
      shortfall,
      extraMonthlyNeeded,
      extraMonthsNeeded,
      status,
    };
  });

  const avgUnallocated = horizonMonths > 0 ? timeline.reduce((s, p) => s + p.unallocated, 0) / horizonMonths : 0;

  return { timeline, goals: outcomeGoals, horizonMonths, avgUnallocatedSurplus: roundTo(avgUnallocated, 2) };
}

/** Binary-search for how much extra monthly surplus makes goal g hit its deadline. */
function solveExtraMonthly(
  target: SavingsGoal,
  allGoals: SavingsGoal[],
  baseSurplus: number,
  deadlineMonths: number,
  startDate: Date,
  dedicatedMonthly: Record<string, number>,
): number {
  let lo = 0;
  let hi = target.target; // worst-case upper bound
  for (let iter = 0; iter < 32; iter++) {
    const mid = (lo + hi) / 2;
    const result = runGoalSequence({ goals: allGoals, monthlySurplus: baseSurplus + mid, horizonMonths: deadlineMonths, startDate, dedicatedMonthly, analyzeGaps: false });
    const outcome = result.goals.find((g) => g.goalId === target.id);
    const hits = outcome?.completionMonth !== null && outcome!.completionMonth! <= deadlineMonths;
    if (hits) hi = mid; else lo = mid;
    if (hi - lo < 0.5) break;
  }
  return Math.ceil(hi);
}

/** How far past its deadline the goal lands at the current surplus: one longer simulation tells. */
function solveExtraMonths(
  target: SavingsGoal,
  allGoals: SavingsGoal[],
  surplus: number,
  baseHorizon: number,
  startDate: Date,
  dedicatedMonthly: Record<string, number>,
): number {
  let lo = baseHorizon;
  let hi = baseHorizon + 120;
  for (let iter = 0; iter < 32; iter++) {
    const mid = Math.ceil((lo + hi) / 2);
    const result = runGoalSequence({ goals: allGoals, monthlySurplus: surplus, horizonMonths: mid, startDate, dedicatedMonthly, analyzeGaps: false });
    const outcome = result.goals.find((g) => g.goalId === target.id);
    const hits = outcome?.completionMonth !== null;
    if (hits) hi = mid; else lo = mid;
    if (hi - lo <= 1) break;
  }
  return Math.max(0, hi - baseHorizon);
}
