import { validSplits } from "./splits";
import { calculateProjection, colors } from "./finance";
import type { ExpenseEntry, IncomeEntry, LedgerState, MonthBudget, Projection } from "./types";

// Pure grouping helpers shared by the ledger, the dashboard and the insights
// widgets. They used to live in App.tsx; nothing here touches the DOM.

export type ExpenseGroup = {
  id: string;
  category: string;
  color: string;
  // What the category spent: its rows, counting only their parts in this category when split,
  // plus parts of split rows that live in other folders.
  total: number;
  items: ExpenseEntry[];
  // Parts of split rows in other folders that belong here (F8).
  incoming?: Array<{ entry: ExpenseEntry; amount: number; from: string }>;
};

// Income grouped the same way, but in the order the income column is already showing (the
// person's own order, largest first, or names together): a group sits where its first row
// would, so grouping never fights the chosen order. Ungrouped rows stay in place.
export type IncomeGroup = { id: string; category: string; color: string; total: number; items: IncomeEntry[] };

export function buildIncomeGroups(incomes: IncomeEntry[]): IncomeGroup[] {
  const out: IncomeGroup[] = [];
  const byCategory = new Map<string, IncomeGroup>();
  incomes.forEach((income, index) => {
    const category = (income.category ?? "").trim();
    if (!category) {
      out.push({ id: `income-${income.id}`, category: "", color: income.color, total: income.amount, items: [income] });
      return;
    }
    const existing = byCategory.get(category);
    if (existing) {
      existing.items.push(income);
      existing.total += income.amount;
      return;
    }
    const group = { id: `income-category-${category}`, category, color: income.color || categoryColor(category, index), total: income.amount, items: [income] };
    byCategory.set(category, group);
    out.push(group);
  });
  return out;
}

export type CategoryRow = { name: string; annual: number; monthly: number; share: number; color: string; count: number };

export function categoryColor(category: string, fallbackIndex: number) {
  const normalized = category.trim().toLowerCase();
  const defaultCategories = ["home", "food", "bills", "travel", "health", "personal", "work", "subscriptions", "savings", "other"];
  const knownIndex = defaultCategories.findIndex((item) => item === normalized);
  return colors[(knownIndex >= 0 ? knownIndex : fallbackIndex + 2) % colors.length];
}

// A friendly emoji for a category name. Categories are free text, so this matches on keywords;
// the more specific words are listed first ("eating out" before "food"). Unknown names get none.
const CATEGORY_EMOJI: Array<[RegExp, string]> = [
  [/\b(eat(ing)? out|restaurant|dining|takeaway|take-away|fast food|bars?|pubs?)\b/, "🍔"],
  [/\b(coffee|caf[eé])\b/, "☕"],
  [/\b(groceries|grocery|supermarket|food)\b/, "🛒"],
  [/\b(rent|mortgage|housing|home|house|council tax)\b/, "🏠"],
  [/\b(debt|loan|credit card|card payments?|repayments?)\b/, "💳"],
  [/\b(phone|mobile|internet|broadband|wifi)\b/, "📱"],
  [/\b(bills?|utilit(y|ies)|energy|electric(ity)?|gas|water)\b/, "💡"],
  [/\b(holidays?|flights?|vacation|hotels?)\b/, "✈️"],
  [/\b(travel|transport|commute|fuel|petrol|car|auto|train|bus|taxi|uber)\b/, "🚗"],
  [/\b(gym|fitness|sport)\b/, "🏋️"],
  [/\b(health|medical|doctor|dental|pharmacy|prescriptions?)\b/, "🩺"],
  [/\b(subscriptions?|streaming|netflix|spotify)\b/, "📺"],
  [/\b(entertainment|fun|hobbies|games?|going out)\b/, "🎉"],
  [/\b(clothes|clothing|fashion|shopping|amazon)\b/, "🛍️"],
  [/\b(personal|beauty|hair|self care)\b/, "💅"],
  [/\b(kids|children|childcare|baby|school)\b/, "🧸"],
  [/\b(pets?|dog|cat|vet)\b/, "🐾"],
  [/\b(insurance)\b/, "☂️"],
  [/\b(education|courses?|books?|tuition)\b/, "🎓"],
  [/\b(gifts?|charity|donations?)\b/, "🎁"],
  [/\b(tax|taxes)\b/, "🧾"],
  [/\b(savings?|investments?|invest|pension|isa|401k)\b/, "🐷"],
  [/\b(work|business|office)\b/, "💼"],
];

export function categoryEmoji(category: string): string {
  const name = category.trim().toLowerCase();
  if (!name) return "";
  return CATEGORY_EMOJI.find(([pattern]) => pattern.test(name))?.[1] ?? "";
}

// Expenses grouped by category (largest group first, items largest first),
// followed by every ungrouped expense as its own single-item group.
export function buildExpenseGroups(expenses: ExpenseEntry[]): ExpenseGroup[] {
  type WorkingGroup = ExpenseGroup & { order: number };
  const positions = new Map(expenses.map((expense, index) => [expense.id, index]));
  const groups = new Map<string, WorkingGroup>();
  const ungrouped: WorkingGroup[] = [];

  const ensure = (category: string, color: string, index: number): WorkingGroup => {
    const existing = groups.get(category);
    if (existing) return existing;
    const group: WorkingGroup = { id: `category-${category}`, category, color, total: 0, items: [], order: index };
    groups.set(category, group);
    return group;
  };

  expenses.forEach((expense, index) => {
    const category = expense.category.trim();
    const parts = validSplits(expense);
    if (parts && category) {
      // A split row sits in its own folder; each part counts where it belongs.
      const home = ensure(category, expense.color || categoryColor(category, index), index);
      home.items.push(expense);
      for (const part of parts) {
        const target = part.category.trim();
        const group = target.toLowerCase() === category.toLowerCase() ? home : ensure(target, categoryColor(target, index), index);
        group.total += part.amount;
        if (group !== home) (group.incoming ??= []).push({ entry: expense, amount: part.amount, from: category });
      }
      return;
    }
    if (!category) {
      ungrouped.push({
        id: `expense-${expense.id}`,
        category: "",
        color: expense.color,
        total: expense.amount,
        items: [expense],
        order: index,
      });
      return;
    }

    const existing = groups.get(category);
    if (existing) {
      existing.items.push(expense);
      existing.total += expense.amount;
    } else {
      groups.set(category, {
        id: `category-${category}`,
        category,
        color: expense.color || categoryColor(category, index),
        total: expense.amount,
        items: [expense],
        order: index,
      });
    }
  });

  const categoryGroups = Array.from(groups.values())
    .map((group) => ({
      ...group,
      total: Math.round(group.total * 100) / 100,
      items: [...group.items].sort((a, b) => b.amount - a.amount || (positions.get(a.id) ?? 0) - (positions.get(b.id) ?? 0)),
    }))
    .sort((a, b) => b.total - a.total || a.order - b.order);

  return [...categoryGroups, ...ungrouped].map(({ order: _order, ...group }) => group);
}

// Category share of the month's spend. `annual` is the month's figure × 12,
// which is what the projection panel always showed; `monthly` is the raw figure.
export function buildCategoryRows(month: MonthBudget, projection: Projection): CategoryRow[] {
  const total = Math.max(projection.monthlyExpenses, 1);
  return buildExpenseGroups(month.expenses)
    .filter((group) => group.category)
    .map((group) => ({
      name: group.category,
      annual: group.total * 12,
      monthly: group.total,
      share: (group.total / total) * 100,
      color: group.color,
      count: group.items.length + (group.incoming?.length ?? 0),
    }))
    .sort((a, b) => b.annual - a.annual);
}

export type MonthlyBar = { label: string; value: number; height: number };

// Surplus per calendar month of the selected year, scaled to the largest.
export function buildMonthlyBars(ledger: Pick<LedgerState, "selectedMonth" | "months">): MonthlyBar[] {
  const [year] = ledger.selectedMonth.split("-").map(Number);
  const values = Array.from({ length: 12 }, (_, index) => {
    const key = `${year}-${String(index + 1).padStart(2, "0")}`;
    const month = ledger.months[key] ?? { incomes: [], expenses: [], note: "" };
    const projection = calculateProjection(month);
    return {
      label: new Date(year, index, 1).toLocaleString("en", { month: "short" }),
      value: projection.monthlySurplus,
    };
  });
  const max = Math.max(...values.map((item) => Math.abs(item.value)), 1);
  return values.map((item) => ({
    ...item,
    height: (Math.abs(item.value) / max) * 100,
  }));
}
