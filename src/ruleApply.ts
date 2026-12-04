import { entryDate } from "./accountFlow";
import { colors } from "./finance";
import { normalizeMerchant, ruleRowFor } from "./importer";
import {
  normalizeConditions,
  patternFromConditions,
  ruleMatchesConditions,
} from "./ruleConditions";
import type { CategoryRule, ExpenseEntry, IncomeEntry, LedgerState, MonthBudget, RuleCondition } from "./types";

// Saving a rule with conditions and sweeping it over the ledger (docs/ACTUAL_FEATURES_PLAN.md, F5).

export type RuleDraft = {
  conditions: RuleCondition[];
  match: "all" | "any";
  kind: "expense" | "income";
  category: string;
  rename?: string;
};

export function createRuleId(): string {
  return `rule-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// Adds or replaces the rule, keeping `pattern` equal to the first name condition for older clients.
export function saveConditionRule(
  rules: CategoryRule[],
  draft: RuleDraft,
  timestamp: string,
  id?: string,
): { rules: CategoryRule[]; rule: CategoryRule } {
  const conditions = normalizeConditions(draft.conditions) ?? [];
  const existing = id ? rules.find((rule) => rule.id === id) : undefined;
  const rule: CategoryRule = {
    ...existing,
    id: existing?.id ?? id ?? createRuleId(),
    pattern: patternFromConditions(conditions, normalizeMerchant),
    category: draft.category.trim(),
    kind: draft.kind,
    conditions,
    match: draft.match === "any" && conditions.length > 1 ? "any" : undefined,
    rename: draft.rename?.trim() || undefined,
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };
  const next = existing
    ? rules.map((item) => (item.id === existing.id ? rule : item))
    : [...rules, rule];
  return { rules: next, rule };
}

type Candidate = {
  monthKey: string;
  entry: IncomeEntry | ExpenseEntry;
  kind: "income" | "expense";
};

// Entries a rule may sort: anything no person sorted by hand. A category the person chose, a row
// they typed and filed themselves, plans, and moves between their own accounts are left alone.
function sweepable(candidate: Candidate): boolean {
  const { entry, kind } = candidate;
  if (entry.categorySource === "user" || entry.planned) return false;
  if ("toAccountId" in entry && entry.toAccountId) return false;
  if ("fromAccountId" in entry && entry.fromAccountId) return false;
  if ("debtAccountId" in entry && entry.debtAccountId) return false;
  const category = (entry as ExpenseEntry).category ?? "";
  const humanSorted =
    !entry.imported &&
    !entry.categorySource &&
    (kind === "income" ? Boolean(category) : category && category !== "Unsorted");
  return !humanSorted;
}

function candidates(state: LedgerState, kind: "income" | "expense"): Candidate[] {
  const list: Candidate[] = [];
  for (const [monthKey, month] of Object.entries(state.months)) {
    const entries = kind === "income" ? month.incomes : month.expenses;
    for (const entry of entries) list.push({ monthKey, entry, kind });
  }
  return list;
}

function matches(rule: CategoryRule, candidate: Candidate): boolean {
  const { entry, monthKey } = candidate;
  const label = "source" in entry ? entry.source : entry.name;
  const text = entry.imported?.originalDescription || label;
  const signed = candidate.kind === "income" ? entry.amount : -entry.amount;
  const row = ruleRowFor(text, signed, {
    date: entryDate(monthKey, entry),
    accountId: entry.accountId,
  });
  if (text !== label) row.texts.push(label.toLowerCase());
  return ruleMatchesConditions(rule, row);
}

// How many entries already in the ledger the rule matches (any, sorted by hand or not).
export function countRuleMatches(state: LedgerState, rule: CategoryRule): number {
  const kind = rule.kind === "income" ? "income" : "expense";
  return candidates(state, kind).filter((candidate) => matches(rule, candidate)).length;
}

// Gives the rule's category to the earlier entries it matches that nobody sorted by hand.
export function applyRuleToLedger(
  state: LedgerState,
  rule: CategoryRule,
): { state: LedgerState; applied: number } {
  const kind = rule.kind === "income" ? "income" : "expense";
  const hits = new Set(
    candidates(state, kind)
      .filter((candidate) => sweepable(candidate) && matches(rule, candidate))
      .filter((candidate) => ((candidate.entry as ExpenseEntry).category ?? "") !== rule.category)
      .map((candidate) => candidate.entry.id),
  );
  if (!hits.size) return { state, applied: 0 };
  const entriesOf = (month: MonthBudget): Array<IncomeEntry | ExpenseEntry> =>
    kind === "income" ? month.incomes : month.expenses;
  const anchor =
    Object.values(state.months)
      .flatMap(entriesOf)
      .find((entry) => (entry as ExpenseEntry).category === rule.category)?.color ??
    colors[rule.category.length % colors.length];
  const sort = <T extends IncomeEntry | ExpenseEntry>(entry: T): T =>
    hits.has(entry.id) ? { ...entry, category: rule.category, color: anchor, categorySource: "rule" as const } : entry;
  const months: Record<string, MonthBudget> = {};
  for (const [monthKey, month] of Object.entries(state.months)) {
    if (!entriesOf(month).some((entry) => hits.has(entry.id))) months[monthKey] = month;
    else if (kind === "income") months[monthKey] = { ...month, incomes: month.incomes.map(sort) };
    else months[monthKey] = { ...month, expenses: month.expenses.map(sort) };
  }
  return { state: { ...state, months }, applied: hits.size };
}
