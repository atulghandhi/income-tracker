import type { ExpenseEntry, IncomeEntry, MonthBudget, SplitPart } from "./types";

// Split transactions and tags (docs/ACTUAL_FEATURES_PLAN.md, F8). A split keeps the transaction's
// amount on the row, so an older client still totals the month correctly, and lists the parts
// that make it up. Everything that totals spending by category goes through expenseParts, so the
// ledger folders, budgets, the dashboard and Money flow all agree. Tags follow Actual Budget's
// idea: "#holiday" in a name is a tag, and a transaction can carry tags of its own as well.

const CENT = 0.005;

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

// The parts, when they make a valid split: two or more, each with a category and a positive
// amount, adding up to the transaction. Anything else is not a split.
export function validSplits(expense: Pick<ExpenseEntry, "amount" | "splits">): SplitPart[] | null {
  const parts = expense.splits;
  if (!Array.isArray(parts) || parts.length < 2) return null;
  if (parts.some((part) => !part.category?.trim() || !(part.amount > 0))) return null;
  const sum = parts.reduce((total, part) => total + part.amount, 0);
  return Math.abs(sum - expense.amount) < CENT ? parts : null;
}

export function isSplit(expense: Pick<ExpenseEntry, "amount" | "splits">): boolean {
  return validSplits(expense) !== null;
}

// What the transaction adds to each category: its parts, or all of it to its own category.
export function expenseParts(
  expense: Pick<ExpenseEntry, "amount" | "splits" | "category">,
): Array<{ category: string; amount: number }> {
  const parts = validSplits(expense);
  if (!parts) return [{ category: expense.category.trim(), amount: expense.amount }];
  return parts.map((part) => ({ category: part.category.trim(), amount: part.amount }));
}

// How much of the transaction belongs to a category.
export function partAmountIn(
  expense: Pick<ExpenseEntry, "amount" | "splits" | "category">,
  category: string,
): number {
  const key = category.trim().toLowerCase();
  return round(
    expenseParts(expense)
      .filter((part) => part.category.toLowerCase() === key)
      .reduce((sum, part) => sum + part.amount, 0),
  );
}

// Left to assign while the parts are being typed (negative = over).
export function splitRemaining(amount: number, parts: Array<{ amount: number }>): number {
  return round(
    amount - parts.reduce((sum, part) => sum + (Number.isFinite(part.amount) ? part.amount : 0), 0),
  );
}

// Cleans stored splits: a split that no longer adds up (its amount was edited somewhere that does
// not know about splits) is dropped, and the transaction falls back to its own category.
export function normalizeSplits(raw: unknown, amount: number): SplitPart[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const parts = raw
    .filter((part) => part && typeof part === "object")
    .map((part, index) => ({
      ...part,
      id: typeof part.id === "string" && part.id ? part.id : `part-${index + 1}`,
      category: typeof part.category === "string" ? part.category.trim() : "",
      amount: round(Number(part.amount)),
      ...(typeof part.note === "string" && part.note.trim() ? { note: part.note.trim() } : {}),
    })) as SplitPart[];
  return validSplits({ amount, splits: parts }) ? parts : undefined;
}

// ── Tags ──────────────────────────────────────────────────────────────────────

const TAG_PATTERN = /(?:^|\s)#([\p{L}\p{N}][\p{L}\p{N}_-]*)/gu;

export function normalizeTag(tag: string): string {
  return tag.replace(/^#/, "").trim().toLowerCase();
}

export function parseTags(text: string | undefined): string[] {
  if (!text) return [];
  return Array.from(
    new Set(Array.from(text.matchAll(TAG_PATTERN), (match) => normalizeTag(match[1]))),
  );
}

export function normalizeTags(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const tags = Array.from(
    new Set(
      raw
        .filter((tag): tag is string => typeof tag === "string")
        .map(normalizeTag)
        .filter(Boolean),
    ),
  );
  return tags.length ? tags : undefined;
}

type Tagged = Pick<IncomeEntry, "tags"> & { source?: string; name?: string };

// A transaction's tags: its own, and any "#word" in its name.
export function entryTags(entry: Tagged): string[] {
  return Array.from(
    new Set([...(entry.tags ?? []).map(normalizeTag), ...parseTags(entry.source ?? entry.name)]),
  );
}

export function hasTag(entry: Tagged, tag: string): boolean {
  return entryTags(entry).includes(normalizeTag(tag));
}

export type TagTotals = {
  tag: string;
  spent: number;
  received: number;
  count: number;
  months: Array<{ monthKey: string; spent: number; received: number }>;
};

// Totals for one tag across every month, for the ledger's tag search.
export function tagTotals(months: Record<string, MonthBudget>, tag: string): TagTotals {
  const key = normalizeTag(tag);
  let count = 0;
  const byMonth: TagTotals["months"] = [];
  for (const monthKey of Object.keys(months).sort()) {
    const month = months[monthKey];
    const spent = month.expenses
      .filter((expense) => hasTag(expense, key))
      .reduce((sum, expense) => sum + expense.amount, 0);
    const received = month.incomes
      .filter((income) => hasTag(income, key))
      .reduce((sum, income) => sum + income.amount, 0);
    const hits =
      month.expenses.filter((expense) => hasTag(expense, key)).length +
      month.incomes.filter((income) => hasTag(income, key)).length;
    if (!hits) continue;
    count += hits;
    byMonth.push({ monthKey, spent: round(spent), received: round(received) });
  }
  return {
    tag: key,
    spent: round(byMonth.reduce((sum, month) => sum + month.spent, 0)),
    received: round(byMonth.reduce((sum, month) => sum + month.received, 0)),
    count,
    months: byMonth,
  };
}

// Every tag in the ledger with how many transactions carry it, most used first.
export function allTags(
  months: Record<string, MonthBudget>,
): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const month of Object.values(months)) {
    for (const entry of [...month.incomes, ...month.expenses]) {
      for (const tag of entryTags(entry)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}
