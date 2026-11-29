import { expect, test } from "@playwright/test";
import { createInitialState } from "../src/finance";
import {
  buildImportRow,
  reapplyAccountRules,
  ruleRowFor,
  suggestCategory,
  type CsvImportRow,
} from "../src/importer";
import { normalizeState } from "../src/ledgerState";
import { applyRuleToLedger, countRuleMatches, saveConditionRule } from "../src/ruleApply";
import {
  conditionMatches,
  conditionProblem,
  describeRuleConditions,
  findConditionRule,
  normalizeConditions,
  patternFromConditions,
} from "../src/ruleConditions";
import { mergeLedgerStates } from "../src/sync/merge";
import type { CategoryRule, ExpenseEntry, LedgerState, RuleCondition } from "../src/types";

// Richer rules (docs/ACTUAL_FEATURES_PLAN.md, F5).

const NOW = "2026-11-10T09:00:00.000Z";

function row(
  description: string,
  amount = -20,
  context: { date?: string; accountId?: string } = {},
) {
  return ruleRowFor(description, amount, context);
}

function rule(overrides: Partial<CategoryRule>): CategoryRule {
  return {
    id: "r1",
    pattern: "",
    category: "Groceries",
    kind: "expense",
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

const name = (op: RuleCondition["op"], value: RuleCondition["value"]): RuleCondition => ({
  field: "name",
  op,
  value,
});
const amount = (op: RuleCondition["op"], value: RuleCondition["value"]): RuleCondition => ({
  field: "amount",
  op,
  value,
});

test.describe("operators", () => {
  test("name contains, is, starts with, ends with, one of", () => {
    const tesco = row("CARD PAYMENT TO TESCO STORES 3297");
    expect(conditionMatches(name("contains", "tesco"), tesco)).toBe(true);
    expect(conditionMatches(name("contains", "Tesco Stores"), tesco)).toBe(true);
    expect(conditionMatches(name("contains", "aldi"), tesco)).toBe(false);
    expect(conditionMatches(name("is", "card payment to tesco stores 3297"), tesco)).toBe(true);
    expect(conditionMatches(name("is", "tesco"), tesco)).toBe(false);
    expect(conditionMatches(name("startsWith", "card payment"), tesco)).toBe(true);
    expect(conditionMatches(name("endsWith", "3297"), tesco)).toBe(true);
    expect(conditionMatches(name("oneOf", ["Netflix", "Spotify"]), row("NETFLIX"))).toBe(true);
    expect(conditionMatches(name("oneOf", "netflix, spotify"), row("Spotify"))).toBe(true);
    expect(conditionMatches(name("oneOf", ["Netflix"]), row("Netflix Gift"))).toBe(false);
  });

  test("name matches a regular expression, ignoring case", () => {
    expect(conditionMatches(name("matches", "^tfl|oyster"), row("TFL TRAVEL CH"))).toBe(true);
    expect(conditionMatches(name("matches", "^tfl|oyster"), row("Lunch"))).toBe(false);
    // A broken expression never matches and the editor says why.
    expect(conditionMatches(name("matches", "(tesco"), row("tesco"))).toBe(false);
    expect(conditionProblem(name("matches", "(tesco"))).toMatch(/valid regular expression/);
  });

  test("amounts compare their size, whichever way the money went", () => {
    expect(conditionMatches(amount("gt", 50), row("Amazon", -60))).toBe(true);
    expect(conditionMatches(amount("gt", 50), row("Amazon", 60))).toBe(true);
    expect(conditionMatches(amount("lt", 50), row("Amazon", -60))).toBe(false);
    expect(conditionMatches(amount("is", 9.99), row("Netflix", -9.99))).toBe(true);
    expect(conditionMatches(amount("between", [10, 20]), row("x", -10))).toBe(true);
    expect(conditionMatches(amount("between", [20, 10]), row("x", -15))).toBe(true);
    expect(conditionMatches(amount("between", [10, 20]), row("x", -20.01))).toBe(false);
  });

  test("is about allows 7.5% either way, like Actual", () => {
    expect(conditionMatches(amount("isApprox", 100), row("Gas", -107.5))).toBe(true);
    expect(conditionMatches(amount("isApprox", 100), row("Gas", -92.5))).toBe(true);
    expect(conditionMatches(amount("isApprox", 100), row("Gas", -108))).toBe(false);
  });

  test("account and day of the month", () => {
    const card = row("Shell", -40, { accountId: "amex", date: "2026-11-28" });
    expect(conditionMatches({ field: "account", op: "is", value: "amex" }, card)).toBe(true);
    expect(conditionMatches({ field: "account", op: "oneOf", value: ["visa", "amex"] }, card)).toBe(
      true,
    );
    expect(conditionMatches({ field: "account", op: "is", value: "amex" }, row("Shell"))).toBe(
      false,
    );
    expect(conditionMatches({ field: "day", op: "gt", value: 25 }, card)).toBe(true);
    expect(conditionMatches({ field: "day", op: "between", value: [1, 5] }, card)).toBe(false);
    expect(conditionMatches({ field: "day", op: "is", value: 28 }, row("x", -1))).toBe(false);
  });
});

test.describe("rules", () => {
  test("all needs every condition; any needs one", () => {
    const conditions = [name("contains", "amazon"), amount("gt", 500)];
    const big = row("AMAZON.CO.UK", -650);
    const small = row("AMAZON.CO.UK", -20);
    expect(findConditionRule([rule({ conditions })], big)?.id).toBe("r1");
    expect(findConditionRule([rule({ conditions })], small)).toBeUndefined();
    expect(findConditionRule([rule({ conditions, match: "any" })], small)?.id).toBe("r1");
  });

  test("the most specific rule wins, then the most recently edited", () => {
    const broad = rule({
      id: "broad",
      category: "Shopping",
      conditions: [name("contains", "amazon")],
    });
    const narrow = rule({
      id: "narrow",
      category: "Household",
      conditions: [name("contains", "amazon"), amount("gt", 500)],
    });
    expect(findConditionRule([broad, narrow], row("Amazon", -650))?.id).toBe("narrow");
    expect(findConditionRule([broad, narrow], row("Amazon", -20))?.id).toBe("broad");
    const newer = rule({
      id: "newer",
      category: "Gifts",
      conditions: [name("contains", "amazon")],
      updatedAt: "2026-11-11T00:00:00.000Z",
    });
    expect(findConditionRule([broad, newer], row("Amazon", -20))?.id).toBe("newer");
  });

  test("rules with conditions come before plain pattern rules", () => {
    const plain = rule({ id: "plain", pattern: "amazon", category: "Shopping" });
    const conditioned = rule({
      id: "big",
      pattern: "amazon",
      category: "Household",
      conditions: [name("contains", "amazon"), amount("gt", 500)],
    });
    expect(suggestCategory("AMAZON MKTP", -650, [plain, conditioned], "").category).toBe(
      "Household",
    );
    // A rule with conditions that do not match is not used as a plain pattern rule.
    expect(suggestCategory("AMAZON MKTP", -20, [plain, conditioned], "").category).toBe("Shopping");
    expect(suggestCategory("AMAZON MKTP", -20, [conditioned], "").category).not.toBe("Household");
  });

  test("existing plain rules behave as before", () => {
    const plain = rule({ id: "plain", pattern: "tesco", category: "Groceries" });
    const suggestion = suggestCategory("TESCO STORES 3297", -12, [plain], "");
    expect(suggestion).toMatchObject({
      category: "Groceries",
      source: "rule",
      note: "Matched your saved rule",
    });
    expect(suggestion.ruleId).toBeUndefined();
  });

  test("a rule can rename what it matches on import", () => {
    const state = normalizeState({
      ...createInitialState(),
      categoryRules: [
        rule({ conditions: [name("contains", "tfl")], category: "Travel", rename: "Commute" }),
      ],
    } as LedgerState);
    const imported = buildImportRow({
      rowNumber: 1,
      date: "2026-11-03",
      description: "TFL TRAVEL CH",
      amount: -7.2,
      bankCategory: "",
      state,
      existingHashes: { consume: () => false } as never,
    });
    expect(imported).toMatchObject({
      name: "Commute",
      category: "Travel",
      ruleId: "r1",
      categorySource: "rule",
    });
  });

  test("the import account is applied once chosen; a category the person chose stays", () => {
    const rules = [
      rule({
        id: "card-fuel",
        category: "Car",
        conditions: [name("contains", "shell"), { field: "account", op: "is", value: "amex" }],
      }),
    ];
    const base: CsvImportRow = {
      id: "d1",
      rowNumber: 1,
      date: "2026-11-03",
      monthKey: "2026-11",
      description: "SHELL 1234",
      name: "Shell",
      amount: -40,
      rawAmount: "-40.00",
      kind: "expense",
      suggestedKind: "expense",
      category: "Unsorted",
      suggestedCategory: "Unsorted",
      color: "#000",
      include: true,
      duplicate: false,
      confidence: 0.3,
      note: "",
      hash: "h",
      categorySource: "heuristic",
    };
    const [onCard] = reapplyAccountRules([base], rules, "amex");
    expect(onCard).toMatchObject({ category: "Car", ruleId: "card-fuel" });
    const [moved] = reapplyAccountRules([onCard], rules, "current");
    expect(moved.ruleId).toBeUndefined();
    expect(moved.category).not.toBe("Car");
    const [chosen] = reapplyAccountRules(
      [{ ...base, category: "Fuel", categorySource: "user" }],
      rules,
      "amex",
    );
    expect(chosen.category).toBe("Fuel");
  });
});

test.describe("storage and older clients", () => {
  test("pattern follows the first plain name condition", () => {
    const norm = (value: string) => value.toLowerCase().trim();
    expect(patternFromConditions([amount("gt", 5), name("contains", "Tesco")], norm)).toBe("tesco");
    expect(patternFromConditions([name("matches", "^tfl")], norm)).toBe("");
    const { rule: saved } = saveConditionRule(
      [],
      {
        conditions: [name("contains", "TESCO Stores"), amount("gt", "50")],
        match: "all",
        kind: "expense",
        category: "Groceries",
      },
      NOW,
    );
    expect(saved.pattern).toBe("tesco stores");
    expect(saved.conditions?.[1]).toEqual({ field: "amount", op: "gt", value: 50 });
  });

  test("broken conditions are dropped when loading; a rule with none left and no pattern is dropped", () => {
    expect(
      normalizeConditions([{ field: "colour", op: "is", value: "red" }, name("contains", "aldi")]),
    ).toEqual([name("contains", "aldi")]);
    const state = normalizeState({
      ...createInitialState(),
      categoryRules: [
        rule({ id: "ok", conditions: [name("matches", "^tfl")] }),
        rule({ id: "gone", conditions: [name("matches", "(")] }),
        rule({ id: "plain", pattern: "Tesco" }),
      ],
    } as LedgerState);
    expect(state.categoryRules.map((item) => item.id)).toEqual(["ok", "plain"]);
    expect(state.categoryRules[1].pattern).toBe("tesco");
    expect(state.categoryRules[1].conditions).toBeUndefined();
  });

  test("sync keeps a condition edit on one device and a category edit on the other", () => {
    const original = rule({ conditions: [name("contains", "amazon")], category: "Shopping" });
    const base = normalizeState({
      ...createInitialState(),
      categoryRules: [original],
    } as LedgerState);
    const local = {
      ...base,
      categoryRules: [
        {
          ...base.categoryRules[0],
          conditions: [name("contains", "amazon"), amount("gt", 500)],
          updatedAt: "2026-11-11T00:00:00.000Z",
        },
      ],
    };
    const remote = {
      ...base,
      categoryRules: [
        { ...base.categoryRules[0], category: "Household", updatedAt: "2026-11-12T00:00:00.000Z" },
      ],
    };
    const merged = mergeLedgerStates(base, local, remote, NOW);
    expect(merged.categoryRules[0].conditions).toHaveLength(2);
    expect(merged.categoryRules[0].category).toBe("Household");
  });

  test("the rules list describes a rule as a sentence", () => {
    const text = describeRuleConditions(
      rule({ conditions: [name("contains", "tesco"), amount("gt", 50)] }),
      {
        formatAmount: (value) => `£${value}`,
        accountName: (id) => id,
      },
    );
    expect(text).toBe("When name contains “tesco” and amount is over £50");
  });
});

test.describe("applying to the ledger", () => {
  function ledgerWith(expenses: ExpenseEntry[]): LedgerState {
    const state = createInitialState();
    const monthKey = "2026-11";
    return normalizeState({
      ...state,
      selectedMonth: monthKey,
      months: { [monthKey]: { incomes: [], expenses, note: "" } },
    } as LedgerState);
  }

  const entry = (
    id: string,
    nameText: string,
    value: number,
    overrides: Partial<ExpenseEntry> = {},
  ): ExpenseEntry => ({
    id,
    name: nameText,
    category: "Unsorted",
    amount: value,
    color: "#000",
    recurring: false,
    date: "2026-11-04",
    imported: {
      batchId: "b",
      originalDescription: nameText.toUpperCase(),
      importedAt: NOW,
    } as never,
    categorySource: "heuristic",
    ...overrides,
  });

  test("sorts matching entries nobody sorted by hand", () => {
    const state = ledgerWith([
      entry("big", "Amazon", 600),
      entry("small", "Amazon", 20),
      entry("mine", "Amazon", 700, { category: "Gifts", categorySource: "user" }),
    ]);
    const amazonBig = rule({
      category: "Household",
      conditions: [name("contains", "amazon"), amount("gt", 500)],
    });
    expect(countRuleMatches(state, amazonBig)).toBe(2);
    const { state: next, applied } = applyRuleToLedger(state, amazonBig);
    expect(applied).toBe(1);
    const byId = Object.fromEntries(
      next.months["2026-11"].expenses.map((item) => [item.id, item.category]),
    );
    expect(byId).toEqual({ big: "Household", small: "Unsorted", mine: "Gifts" });
  });
});
