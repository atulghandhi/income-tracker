import type { IncomeEntry, MonthBudget } from "./types";

// Tags (docs/ACTUAL_FEATURES_PLAN.md, F8), after Actual Budget's idea: "#holiday" in a name is a
// tag, and a transaction can carry tags of its own as well (YNAB flags arrive as tags).

function round(value: number): number {
  return Math.round(value * 100) / 100;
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

// A bank row that replaces the user's own row keeps the tags they gave it, plus any the import
// brings (YNAB flags).
export function carriedTags(row: { tags?: string[] }, replaced: { tags?: string[] } | undefined): { tags?: string[] } {
  const tags = Array.from(new Set([...(replaced?.tags ?? []), ...(row.tags ?? [])].map(normalizeTag).filter(Boolean)));
  return tags.length ? { tags } : {};
}
