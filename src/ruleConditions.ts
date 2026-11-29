import type { CategoryRule, RuleCondition, RuleConditionField, RuleConditionOp } from "./types";

// Richer rules (docs/ACTUAL_FEATURES_PLAN.md, F5): conditions on a transaction's name, amount,
// account and day of the month, joined by "all" or "any". The operators follow Actual Budget's
// rule conditions (loot-core/src/server/rules/condition.ts, MIT, Copyright James Long), including
// its ±7.5% "is approximately". The rule records and precedence are this app's own: a category the
// person chose is never touched, rules with conditions come before plain pattern rules, and the
// most specific rule wins.
//
// This module knows nothing about merchant cleaning, so the importer passes the texts to match
// (raw, normalised, alias-expanded, cleaned) and no import cycle forms.

export type RuleRow = {
  // Lowercase texts the name conditions are tested against. The first is the raw description.
  texts: string[];
  // Signed amount; conditions compare its size.
  amount: number;
  accountId?: string;
  // YYYY-MM-DD, for day-of-month conditions.
  date?: string;
};

export const APPROX_TOLERANCE = 0.075;

export const OPS_BY_FIELD: Record<RuleConditionField, RuleConditionOp[]> = {
  name: ["contains", "is", "startsWith", "endsWith", "oneOf", "matches"],
  amount: ["is", "isApprox", "gt", "lt", "between"],
  account: ["is", "oneOf"],
  day: ["is", "gt", "lt", "between"],
};

const FIELDS = Object.keys(OPS_BY_FIELD) as RuleConditionField[];

export function hasConditions(rule: Pick<CategoryRule, "conditions">): boolean {
  return Array.isArray(rule.conditions) && rule.conditions.length > 0;
}

function text(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function num(value: unknown): number {
  const parsed =
    typeof value === "number" ? value : Number(String(value ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function pair(value: RuleCondition["value"]): [number, number] {
  const [a, b] = Array.isArray(value) ? value : [Number.NaN, Number.NaN];
  const low = num(a);
  const high = num(b);
  return low <= high ? [low, high] : [high, low];
}

function list(value: RuleCondition["value"]): string[] {
  const items = Array.isArray(value) ? value : String(value ?? "").split(",");
  return items.map(text).filter(Boolean);
}

// A regular expression from the person's text, or null when it does not compile. Matching is
// case-insensitive, like every other name condition.
export function safeRegex(source: string): RegExp | null {
  if (!source || source.length > 200) return null;
  try {
    return new RegExp(source, "i");
  } catch {
    return null;
  }
}

function compareNumber(
  op: RuleConditionOp,
  actual: number,
  value: RuleCondition["value"],
): boolean {
  if (!Number.isFinite(actual)) return false;
  if (op === "between") {
    const [low, high] = pair(value);
    return (
      Number.isFinite(low) && Number.isFinite(high) && actual >= low - 1e-9 && actual <= high + 1e-9
    );
  }
  const target = num(value);
  if (!Number.isFinite(target)) return false;
  if (op === "is") return Math.abs(actual - target) < 0.005;
  if (op === "gt") return actual > target;
  if (op === "lt") return actual < target;
  if (op === "isApprox")
    return Math.abs(actual - target) <= Math.abs(target) * APPROX_TOLERANCE + 0.005;
  return false;
}

export function conditionMatches(condition: RuleCondition, row: RuleRow): boolean {
  const { field, op, value } = condition;
  if (field === "name") {
    const texts = row.texts.map(text).filter(Boolean);
    if (!texts.length) return false;
    if (op === "matches") {
      const regex = safeRegex(String(value ?? ""));
      return Boolean(regex) && row.texts.some((item) => regex!.test(item));
    }
    if (op === "oneOf") {
      const options = list(value);
      return options.some((option) => texts.includes(option));
    }
    const needle = text(value);
    if (!needle) return false;
    if (op === "contains") return texts.some((item) => item.includes(needle));
    if (op === "is") return texts.includes(needle);
    if (op === "startsWith") return texts.some((item) => item.startsWith(needle));
    if (op === "endsWith") return texts.some((item) => item.endsWith(needle));
    return false;
  }
  if (field === "amount") return compareNumber(op, Math.abs(row.amount), value);
  if (field === "day") {
    const day = row.date ? Number(row.date.slice(8, 10)) : Number.NaN;
    return compareNumber(op, day, value);
  }
  if (field === "account") {
    if (!row.accountId) return false;
    if (op === "is") return String(value) === row.accountId;
    if (op === "oneOf")
      return (Array.isArray(value) ? value : [value]).map(String).includes(row.accountId);
  }
  return false;
}

export function ruleMatchesConditions(rule: CategoryRule, row: RuleRow): boolean {
  if (!hasConditions(rule)) return false;
  const conditions = rule.conditions!;
  return rule.match === "any"
    ? conditions.some((condition) => conditionMatches(condition, row))
    : conditions.every((condition) => conditionMatches(condition, row));
}

// More conditions first ("all" counts for more than "any"), then the most recently edited.
export function conditionRulesInOrder(rules: CategoryRule[]): CategoryRule[] {
  const weight = (rule: CategoryRule) =>
    (rule.conditions?.length ?? 0) * (rule.match === "any" ? 1 : 2);
  return rules
    .filter(hasConditions)
    .sort((a, b) => weight(b) - weight(a) || (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
}

export function findConditionRule(rules: CategoryRule[], row: RuleRow): CategoryRule | undefined {
  return conditionRulesInOrder(rules).find((rule) => ruleMatchesConditions(rule, row));
}

// What is wrong with a condition, in a sentence for the editor, or null when it is fine.
export function conditionProblem(condition: RuleCondition): string | null {
  const { field, op, value } = condition;
  if (!FIELDS.includes(field) || !OPS_BY_FIELD[field].includes(op)) return "Choose what to check.";
  if (field === "name") {
    if (op === "oneOf")
      return list(value).length ? null : "Add at least one name, separated by commas.";
    if (!text(value)) return "Type the text to look for.";
    if (op === "matches" && !safeRegex(String(value)))
      return "That pattern isn’t a valid regular expression.";
    return null;
  }
  if (field === "account") {
    const ids = Array.isArray(value) ? value : [value];
    return ids.filter((id) => String(id ?? "").trim()).length ? null : "Choose an account.";
  }
  if (op === "between") {
    const [low, high] = pair(value);
    if (!Number.isFinite(low) || !Number.isFinite(high)) return "Enter both numbers.";
  } else if (!Number.isFinite(num(value))) {
    return "Enter a number.";
  }
  if (field === "day") {
    const days = op === "between" ? pair(value) : [num(value)];
    if (days.some((day) => day < 1 || day > 31)) return "A day of the month is 1 to 31.";
  }
  if (
    field === "amount" &&
    (op === "between" ? pair(value) : [num(value)]).some((amount) => amount < 0)
  )
    return "Amounts are sizes, so use a positive number.";
  return null;
}

// Cleans conditions read from storage or sync: unknown fields, operators and broken values are
// dropped rather than failing the whole ledger. Returns undefined when nothing usable is left.
export function normalizeConditions(raw: unknown): RuleCondition[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const conditions = raw
    .filter((item): item is RuleCondition => Boolean(item) && typeof item === "object")
    .map((item) => ({ field: item.field, op: item.op, value: tidyValue(item) }) as RuleCondition)
    .filter((condition) => conditionProblem(condition) === null);
  return conditions.length ? conditions : undefined;
}

// Numbers stored as numbers, lists as lists, text trimmed: what the editor's inputs hold becomes
// what sync and the iOS app read.
function tidyValue({ field, op, value }: RuleCondition): RuleCondition["value"] {
  if (field === "amount" || field === "day") {
    if (op === "between") return pair(value);
    return num(Array.isArray(value) ? value[0] : value);
  }
  if (field === "account") {
    if (op === "oneOf") return (Array.isArray(value) ? value : [value]).map(String).filter(Boolean);
    return String(Array.isArray(value) ? value[0] ?? "" : value ?? "");
  }
  if (op === "oneOf") return (Array.isArray(value) ? value : String(value ?? "").split(",")).map((item) => String(item).trim()).filter(Boolean);
  return String(value ?? "").trim();
}

// The plain pattern older clients apply: the first plain name condition, normalised the way the
// importer normalises bank text. "" when there is none, which plain matching never matches.
export function patternFromConditions(
  conditions: RuleCondition[] | undefined,
  normalize: (value: string) => string,
): string {
  const first = conditions?.find(
    (condition) =>
      condition.field === "name" &&
      ["contains", "is", "startsWith", "endsWith"].includes(condition.op),
  );
  return first ? normalize(String(first.value)) : "";
}

const OP_WORDS: Record<RuleConditionField, Partial<Record<RuleConditionOp, string>>> = {
  name: {
    contains: "name contains",
    is: "name is",
    startsWith: "name starts with",
    endsWith: "name ends with",
    oneOf: "name is one of",
    matches: "name matches",
  },
  amount: {
    is: "amount is",
    isApprox: "amount is about",
    gt: "amount is over",
    lt: "amount is under",
    between: "amount is between",
  },
  account: { is: "account is", oneOf: "account is one of" },
  day: {
    is: "day of the month is",
    gt: "day of the month is after",
    lt: "day of the month is before",
    between: "day of the month is between",
  },
};

export function opLabel(field: RuleConditionField, op: RuleConditionOp): string {
  return OP_WORDS[field][op] ?? op;
}

type DescribeOptions = {
  formatAmount: (value: number) => string;
  accountName: (id: string) => string;
};

export function describeCondition(condition: RuleCondition, options: DescribeOptions): string {
  const { field, op, value } = condition;
  const words = opLabel(field, op);
  const show = (item: unknown) =>
    field === "amount"
      ? options.formatAmount(num(item))
      : field === "account"
        ? options.accountName(String(item))
        : field === "day"
          ? String(num(item))
          : `“${String(item).trim()}”`;
  if (op === "between") {
    const [low, high] = pair(value);
    return `${words} ${show(low)} and ${show(high)}`;
  }
  if (op === "oneOf") {
    const items =
      field === "account" ? (Array.isArray(value) ? value : [value]).map(String) : list(value);
    return `${words} ${items.map(show).join(", ")}`;
  }
  return `${words} ${show(value)}`;
}

// "When name contains “tesco” and amount is over £50", for the rules list.
export function describeRuleConditions(rule: CategoryRule, options: DescribeOptions): string {
  const joiner = rule.match === "any" ? " or " : " and ";
  return `When ${(rule.conditions ?? []).map((condition) => describeCondition(condition, options)).join(joiner)}`;
}
