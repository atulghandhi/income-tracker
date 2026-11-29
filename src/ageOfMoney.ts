import { entryDate } from "./accountFlow";
import { shiftMonth } from "./finance";
import type { ExpenseEntry, IncomeEntry, MonthBudget } from "./types";

// Age of money (docs/ACTUAL_FEATURES_PLAN.md, F4): how many days old the money spent recently was.
// The idea follows Actual Budget's Age of Money report and YNAB's definition: income goes into a
// first-in-first-out queue, each outflow takes the oldest money first, and the figure is the average
// age over the last ten outflows. Only money that moved counts (plans wait until paid), and moving
// money between the person's own accounts is neither income nor spending.

export type AgeOfMoneyResult = {
  // Days, rounded; null until there is enough history to say.
  days: number | null;
  // The figure at the end of each of the last six months that had one, oldest first.
  history: Array<{ monthKey: string; days: number }>;
  // Outflows that came before any recorded income, so their age is unknown.
  unaged: number;
};

const OUTFLOWS_AVERAGED = 10;
const MIN_SPAN_DAYS = 30;
const HISTORY_MONTHS = 6;

type Flow = { date: string; amount: number; order: number };

function isOwnTransfer(entry: IncomeEntry | ExpenseEntry): boolean {
  return Boolean(
    ("toAccountId" in entry && entry.toAccountId) ||
    ("fromAccountId" in entry && entry.fromAccountId),
  );
}

function dayNumber(iso: string): number {
  return Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
}

function collectFlows(
  months: Record<string, MonthBudget>,
  todayIso: string,
): { inflows: Flow[]; outflows: Flow[] } {
  const inflows: Flow[] = [];
  const outflows: Flow[] = [];
  let order = 0;
  for (const monthKey of Object.keys(months).sort()) {
    const month = months[monthKey];
    for (const income of month.incomes) {
      const date = entryDate(monthKey, income);
      if (income.planned || date > todayIso || isOwnTransfer(income) || !(income.amount > 0))
        continue;
      inflows.push({ date, amount: income.amount, order: order++ });
    }
    for (const expense of month.expenses) {
      const date = entryDate(monthKey, expense);
      if (expense.planned || date > todayIso || isOwnTransfer(expense) || !(expense.amount > 0))
        continue;
      outflows.push({ date, amount: expense.amount, order: order++ });
    }
  }
  const byDate = (a: Flow, b: Flow) => a.date.localeCompare(b.date) || a.order - b.order;
  return { inflows: inflows.sort(byDate), outflows: outflows.sort(byDate) };
}

// Ages each outflow against the income queue. Income on the same day as a payment is available to
// it, which is how a salary-day bill reads in a bank statement.
function ageOutflows(
  inflows: Flow[],
  outflows: Flow[],
): Array<{ date: string; age: number | null }> {
  const queue = inflows.map((flow) => ({ ...flow }));
  let head = 0;
  let next = 0;
  const available: typeof queue = [];
  const aged: Array<{ date: string; age: number | null }> = [];
  for (const outflow of outflows) {
    while (next < queue.length && queue[next].date <= outflow.date) available.push(queue[next++]);
    let remaining = outflow.amount;
    let weighted = 0;
    let covered = 0;
    while (remaining > 1e-9 && head < available.length) {
      const source = available[head];
      const take = Math.min(source.amount, remaining);
      weighted += take * (dayNumber(outflow.date) - dayNumber(source.date));
      covered += take;
      source.amount -= take;
      remaining -= take;
      if (source.amount <= 1e-9) head += 1;
    }
    aged.push({ date: outflow.date, age: covered > 0 ? weighted / covered : null });
  }
  return aged;
}

function averageOfLast(
  aged: Array<{ date: string; age: number | null }>,
  uptoIso: string,
): number | null {
  const known = aged
    .filter((item) => item.date <= uptoIso && item.age !== null)
    .slice(-OUTFLOWS_AVERAGED);
  if (known.length < Math.min(OUTFLOWS_AVERAGED, 3)) return null;
  return known.reduce((sum, item) => sum + (item.age as number), 0) / known.length;
}

export function ageOfMoney(
  months: Record<string, MonthBudget>,
  todayIso: string,
): AgeOfMoneyResult {
  const { inflows, outflows } = collectFlows(months, todayIso);
  const aged = ageOutflows(inflows, outflows);
  const unaged = aged.filter((item) => item.age === null).length;
  const first = [...inflows, ...outflows].reduce<string | null>(
    (earliest, flow) => (earliest === null || flow.date < earliest ? flow.date : earliest),
    null,
  );
  if (!first || dayNumber(todayIso) - dayNumber(first) < MIN_SPAN_DAYS)
    return { days: null, history: [], unaged };

  const current = averageOfLast(aged, todayIso);
  const history: AgeOfMoneyResult["history"] = [];
  const thisMonth = todayIso.slice(0, 7);
  for (let offset = HISTORY_MONTHS - 1; offset >= 0; offset -= 1) {
    const monthKey = shiftMonth(thisMonth, -offset);
    const [year, month] = monthKey.split("-").map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    const end = lastDay < todayIso ? lastDay : todayIso;
    if (end < first) continue;
    const value = averageOfLast(aged, end);
    if (value !== null) history.push({ monthKey, days: Math.round(value) });
  }
  return { days: current === null ? null : Math.round(current), history, unaged };
}
