import { expect, test } from "@playwright/test";
import { accountFlowTotals, uncountedReason } from "../src/accountFlow";
import { createInitialState, deriveLiveAccounts, seedMonthFromPrevious } from "../src/finance";
import { parseBankText } from "../src/importer";
import { fillMonthsUpTo, normalizeState } from "../src/ledgerState";
import { legacyLiveDebtBalances, migrateToPlannedModel } from "../src/planMigration";
import { duePlans, markPlansPaid, paidPatch } from "../src/plans";
import { detectSubscriptions } from "../src/subscriptions";
import { checkTransferRow, linkTransferRows, transferLeg, transferShape } from "../src/transferLinks";
import type { Account, ExpenseEntry, IncomeEntry, LedgerState, MonthBudget } from "../src/types";

// The plans-and-actuals model (docs/PLANNED_VS_ACTUAL.md).

function account(overrides: Partial<Account>): Account {
  return {
    id: "current",
    name: "Monzo",
    accountClass: "cash",
    type: "current",
    balance: 1000,
    rate: 0,
    promoRate: 0,
    promoMonths: 0,
    promoAsOf: "2026-01",
    monthlyContribution: 0,
    creditLimit: 0,
    minimumPayment: 0,
    dueDay: 1,
    balanceAsOf: "2026-01",
    balanceSetOn: "2026-01-01",
    ledgerOffset: 0,
    includeInNetWorth: true,
    color: "#2f7fdd",
    note: "",
    ...overrides,
  } as Account;
}

const current = account({});
const savings = account({ id: "savings", name: "Marcus saver", accountClass: "savings", type: "savings", balance: 5000, color: "#1baf7a" });
const card = account({ id: "card", name: "Barclaycard", accountClass: "debt", type: "credit-card", balance: 1200, minimumPayment: 100, creditLimit: 3000, color: "#e05656" });

function expense(overrides: Partial<ExpenseEntry>): ExpenseEntry {
  return { id: "e1", name: "Rent", category: "Home", amount: 900, color: "#6c5ce7", recurring: true, accountId: "current", ...overrides };
}

function income(overrides: Partial<IncomeEntry>): IncomeEntry {
  return { id: "i1", source: "Salary", amount: 2500, color: "#12b886", recurring: true, accountId: "current", ...overrides };
}

const month = (incomes: IncomeEntry[], expenses: ExpenseEntry[]): MonthBudget => ({ incomes, expenses, note: "" });

function balances(accounts: Account[], months: Record<string, MonthBudget>, todayIso: string, autoConfirmPlans = false) {
  const live = deriveLiveAccounts({ accounts, months, currentMonthKey: todayIso.slice(0, 7), todayIso, autoConfirmPlans });
  return Object.fromEntries(live.map((item) => [item.id, item.balance]));
}

test.describe("only money that moved moves a balance", () => {
  test("an actual counts, a plan does not, and a plan past its date counts only in auto mode", () => {
    const months = { "2026-03": month([], [expense({ date: "2026-03-01" }), expense({ id: "e2", name: "Gym", amount: 30, date: "2026-03-05", planned: true })]) };
    expect(balances([current], months, "2026-03-10").current).toBe(100);
    expect(balances([current], months, "2026-03-10", true).current).toBe(70);
    // A plan dated after today never counts, auto or not.
    const later = { "2026-03": month([], [expense({ id: "e3", amount: 30, date: "2026-03-20", planned: true })]) };
    expect(balances([current], later, "2026-03-10", true).current).toBe(1000);
  });

  test("a transfer out moves both accounts; a transfer in does too", () => {
    const months = {
      "2026-03": month(
        [income({ id: "in", source: "From Marcus", amount: 200, date: "2026-03-08", fromAccountId: "savings" })],
        [expense({ id: "out", name: "To Marcus", category: "Transfers", amount: 500, date: "2026-03-02", toAccountId: "savings" })],
      ),
    };
    const result = balances([current, savings], months, "2026-03-10");
    expect(result.current).toBe(1000 - 500 + 200);
    expect(result.savings).toBe(5000 + 500 - 200);
  });

  test("a debt payment takes money from the current account and the card on the same day", () => {
    const months = { "2026-03": month([], [expense({ id: "pay", name: "Card payment", category: "Debt payments", amount: 100, date: "2026-03-15", debtAccountId: "card" })]) };
    const before = balances([current, { ...card, balanceAsOf: "2026-03" }], months, "2026-03-14");
    const after = balances([current, { ...card, balanceAsOf: "2026-03" }], months, "2026-03-15");
    expect(before).toEqual({ current: 1000, card: 1200 });
    expect(after).toEqual({ current: 900, card: 1100 });
  });

  test("explains why a dot moves nothing", () => {
    const set = { ...current, balanceSetOn: "2026-03-10" };
    expect(uncountedReason(set, "2026-03", { date: "2026-03-01" }, "2026-03-12")).toEqual({ kind: "before-balance", since: "2026-03-10" });
    expect(uncountedReason(set, "2026-03", { date: "2026-03-20" }, "2026-03-12")).toEqual({ kind: "future", date: "2026-03-20" });
    expect(uncountedReason(set, "2026-03", { date: "2026-03-11", planned: true }, "2026-03-12")).toEqual({ kind: "planned" });
    expect(uncountedReason(set, "2026-03", { date: "2026-03-11" }, "2026-03-12")).toBeNull();
  });
});

test.describe("plans", () => {
  test("carried-forward rows are plans", () => {
    const seeded = seedMonthFromPrevious(month([income({ date: "2026-02-25" })], [expense({ date: "2026-02-01" })]), { fromMonthKey: "2026-02", toMonthKey: "2026-03" });
    expect(seeded.incomes[0].planned).toBe(true);
    expect(seeded.expenses[0].planned).toBe(true);
    expect(seeded.expenses[0].date).toBe("2026-03-01");
  });

  test("lists plans past their date, and none in auto mode", () => {
    const state = { months: { "2026-03": month([income({ planned: true, date: "2026-03-25" })], [expense({ planned: true, date: "2026-03-01" })]) } };
    expect(duePlans(state, "2026-03-10").map((plan) => plan.label)).toEqual(["Rent"]);
    expect(duePlans({ ...state, autoConfirmPlans: true }, "2026-03-10")).toEqual([]);
  });

  test("marking paid clears the flag; paying early dates it today; a debt payment stops being the placeholder", () => {
    expect(paidPatch(expense({ planned: true, date: "2026-03-20" }), "2026-03-10")).toEqual({ planned: undefined, date: "2026-03-10" });
    expect(paidPatch(expense({ planned: true, date: "2026-03-01" }), "2026-03-10")).toEqual({ planned: undefined });
    expect(paidPatch(expense({ planned: true, debtAccountId: "card", scheduledPayment: true }), "2026-03-10")).toEqual({
      planned: undefined,
      scheduledPayment: undefined,
      seededFrom: undefined,
    });
  });

  test("mark all paid moves the balances", () => {
    const state = { months: { "2026-03": month([], [expense({ planned: true, date: "2026-03-01" }), expense({ id: "e2", planned: true, amount: 30, date: "2026-03-28" })]) } };
    const paid = markPlansPaid(state, duePlans(state, "2026-03-10"), "2026-03-10");
    expect(paid.months["2026-03"].expenses.map((entry) => Boolean(entry.planned))).toEqual([false, true]);
    expect(balances([current], paid.months, "2026-03-10").current).toBe(100);
  });

  test("a gap of months is filled with plans, in order, and capped", () => {
    const months = { "2026-01": month([], [expense({ date: "2026-01-03" })]) };
    const filled = fillMonthsUpTo(months, "2026-01", "2026-04");
    expect(Object.keys(filled).sort()).toEqual(["2026-01", "2026-02", "2026-03", "2026-04"]);
    expect(filled["2026-02"].expenses[0]).toMatchObject({ planned: true, date: "2026-02-03" });
    expect(filled["2026-03"].expenses[0].seededFrom?.monthKey).toBe("2026-02");
    const long = fillMonthsUpTo(months, "2026-01", "2029-01");
    expect(Object.keys(long).length).toBe(1 + 24);
    expect(long["2029-01"].expenses[0].planned).toBe(true);
  });
});

test.describe("migration to schema 11", () => {
  const today = new Date(2026, 10, 15); // 15 Nov 2026

  function v10Ledger(): LedgerState {
    const state = createInitialState("GB");
    state.schemaVersion = 10;
    state.accounts = [
      account({ balanceSetOn: "2026-09-01", balanceAsOf: "2026-09" }),
      account({ id: "card", name: "Barclaycard", accountClass: "debt", type: "credit-card", balance: 1200, rate: 22.9, minimumPayment: 100, balanceAsOf: "2026-09", balanceSetOn: "2026-09-01", color: "#e05656" }),
    ];
    state.months = {
      "2026-09": month([income({ date: "2026-09-25" })], [expense({ date: "2026-09-01" }), expense({ id: "pay9", name: "Barclaycard payment", amount: 150, date: "2026-09-20", debtAccountId: "card", category: "Debt payments" })]),
      "2026-10": month(
        [income({ id: "i10", date: "2026-10-25", seededFrom: { monthKey: "2026-09", entryId: "i1" } })],
        [expense({ id: "e10", date: "2026-10-01", seededFrom: { monthKey: "2026-09", entryId: "e1" } }), expense({ id: "spend", name: "Shopping", amount: 80, date: "2026-10-12", accountId: "card", recurring: false })],
      ),
      "2026-11": month(
        [income({ id: "i11", date: "2026-11-25", seededFrom: { monthKey: "2026-10", entryId: "i10" } })],
        [expense({ id: "e11", date: "2026-11-01", seededFrom: { monthKey: "2026-10", entryId: "e10" } }), expense({ id: "tv", name: "TV licence", amount: 15, date: "2026-11-28" })],
      ),
    };
    state.selectedMonth = "2026-11";
    return state;
  }

  test("no balance on screen changes", () => {
    const before = v10Ledger();
    const oldDebt = legacyLiveDebtBalances(before, today).get("card")!;
    // The old rules assumed £100 in November (nothing recorded) and took the £150 off in September's roll.
    expect(oldDebt).toBeGreaterThan(0);
    const oldCurrent = 1000 + 2500 - 900 - 150 + 2500 - 900 - 900; // everything dated up to today
    const migrated = migrateToPlannedModel(before, today);
    const live = balances(migrated.accounts, migrated.months, "2026-11-15");
    expect(live.card).toBe(oldDebt);
    expect(live.current).toBe(oldCurrent);
  });

  test("rows after today become plans; rows up to today stay actual", () => {
    const migrated = migrateToPlannedModel(v10Ledger(), today);
    const nov = migrated.months["2026-11"];
    expect(nov.incomes[0].planned).toBe(true); // salary on the 25th
    expect(nov.expenses.find((entry) => entry.id === "tv")?.planned).toBe(true);
    expect(nov.expenses.find((entry) => entry.id === "e11")?.planned).toBeUndefined();
  });

  test("debts are rebased to today and the new rules take over from there", () => {
    const migrated = migrateToPlannedModel(v10Ledger(), today);
    const debt = migrated.accounts.find((item) => item.id === "card")!;
    expect(debt).toMatchObject({ balanceAsOf: "2026-11", balanceSetOn: "2026-11-15" });
  });

  test("running it twice changes nothing", () => {
    const once = migrateToPlannedModel(v10Ledger(), today);
    const twice = migrateToPlannedModel(once, today);
    expect(balances(twice.accounts, twice.months, "2026-11-15")).toEqual(balances(once.accounts, once.months, "2026-11-15"));
  });

  test("loading a v10 ledger runs it and saves as v11", () => {
    const loaded = normalizeState(v10Ledger());
    expect(loaded.schemaVersion).toBe(11);
  });
});

test.describe("transfers from statements", () => {
  const byId = new Map([current, savings].map((item) => [item.id, item]));

  test("stored one way, whichever statement it came from", () => {
    // Monzo statement: −£500 to Marcus. Marcus statement: +£500 from Monzo. Same row either way.
    const fromCurrent = transferShape(transferLeg({ amount: -500 }, "current", "savings"), byId);
    const fromSavings = transferShape(transferLeg({ amount: 500 }, "savings", "current"), byId);
    expect(fromCurrent).toEqual({ kind: "expense", accountId: "current", toAccountId: "savings" });
    expect(fromSavings).toEqual(fromCurrent);
    // Drawing savings back into the current account is money into the budget.
    expect(transferShape(transferLeg({ amount: 300 }, "current", "savings"), byId)).toEqual({ kind: "income", accountId: "current", fromAccountId: "savings" });
  });

  const row = (overrides: Record<string, unknown>) =>
    ({
      id: "r1",
      rowNumber: 2,
      date: "2026-03-05",
      monthKey: "2026-03",
      description: "TRANSFER TO MARCUS",
      name: "Transfer to Marcus",
      amount: -500,
      rawAmount: "-500",
      kind: "transfer",
      suggestedKind: "transfer",
      category: "Transfers",
      suggestedCategory: "Transfers",
      color: "#000",
      include: false,
      duplicate: false,
      confidence: 0.8,
      note: "",
      hash: "h",
      categorySource: "keyword",
      ...overrides,
    }) as Parameters<typeof checkTransferRow>[0];

  test("links to the account the bank text names, or the one a rule remembers", () => {
    const [linked] = linkTransferRows([row({})], { accounts: [current, savings], importAccountId: "current", rules: [], months: {} });
    expect(linked).toMatchObject({ transferAccountId: "savings", include: true });
    const rule = { id: "x", pattern: "standing order", category: "Transfers", kind: "transfer" as const, transferAccountId: "savings", createdAt: "", updatedAt: "" };
    const [remembered] = linkTransferRows([row({ description: "STANDING ORDER 0042", name: "Standing order" })], { accounts: [current, savings], importAccountId: "current", rules: [rule], months: {} });
    expect(remembered.transferAccountId).toBe("savings");
    // Not tracked stays skipped.
    const [skipped] = linkTransferRows([row({ transferAccountId: "" })], { accounts: [current, savings], importAccountId: "current", rules: [], months: {} });
    expect(skipped.include).toBe(false);
  });

  test("the other statement's leg is a duplicate; a typed transfer is replaced", () => {
    const imported = { "2026-03": month([], [expense({ id: "t", name: "To Marcus", amount: 500, date: "2026-03-04", toAccountId: "savings", imported: { batchId: "b", fileName: "monzo.csv", rowNumber: 2, hash: "x", originalDescription: "TO MARCUS", importedAt: "" } })]) };
    const fromSavingsStatement = checkTransferRow(row({ amount: 500, transferAccountId: "current", description: "FROM MONZO" }), "savings", imported, "Monzo");
    expect(fromSavingsStatement).toMatchObject({ duplicate: true, include: false });

    const typed = { "2026-03": month([], [expense({ id: "typed", name: "Transfer to Marcus", amount: 500, date: "2026-03-01", toAccountId: "savings", planned: true })]) };
    const replacing = checkTransferRow(row({ transferAccountId: "savings" }), "current", typed, "Marcus saver");
    expect(replacing.include).toBe(true);
    expect(replacing.replaces?.entryId).toBe("typed");
  });
});

test.describe("duplicate fingerprints count occurrences", () => {
  const csv = ["Date,Description,Amount", "05/03/2026,COSTA COFFEE,-3.20", "05/03/2026,COSTA COFFEE,-3.20"].join("\n");

  test("two identical coffees import as two; re-importing skips both; holding one imports the other", () => {
    const empty = createInitialState("GB");
    const first = parseBankText({ text: csv, fileName: "a.csv", state: empty, fallbackMonthKey: "2026-03" });
    expect(first.rows.map((item) => item.duplicate)).toEqual([false, false]);

    const withOne = createInitialState("GB");
    const [one] = first.rows;
    withOne.months["2026-03"] = month([], [expense({ id: "c1", name: "Costa", amount: 3.2, date: one.date, imported: { batchId: "b", fileName: "a.csv", rowNumber: 2, hash: one.hash, originalDescription: one.description, importedAt: "" } })]);
    expect(parseBankText({ text: csv, fileName: "b.csv", state: withOne, fallbackMonthKey: "2026-03" }).rows.map((item) => item.duplicate)).toEqual([true, false]);

    const withBoth = structuredClone(withOne);
    withBoth.months["2026-03"].expenses.push({ ...withOne.months["2026-03"].expenses[0], id: "c2" });
    expect(parseBankText({ text: csv, fileName: "c.csv", state: withBoth, fallbackMonthKey: "2026-03" }).rows.map((item) => item.duplicate)).toEqual([true, true]);
  });
});

test.describe("subscriptions", () => {
  test("a payee renamed in one month stays one history when the bank text is the same", () => {
    const state = createInitialState("GB");
    const bankRow = (monthKey: string, name: string) =>
      expense({
        id: `n-${monthKey}`,
        name,
        category: "Subscriptions",
        amount: 10.99,
        recurring: false,
        date: `${monthKey}-14`,
        imported: { batchId: "b", fileName: "x.csv", rowNumber: 2, hash: monthKey, originalDescription: "NETFLIX.COM 866-579-7172", importedAt: "" },
      });
    state.months = {
      "2026-01": month([], [bankRow("2026-01", "Netflix")]),
      "2026-02": month([], [bankRow("2026-02", "Telly")]),
      "2026-03": month([], [bankRow("2026-03", "Netflix")]),
      "2026-04": month([], [bankRow("2026-04", "Netflix")]),
    };
    const report = detectSubscriptions(state, { today: "2026-04-20" });
    const found = [...report.subscriptions, ...report.bills];
    expect(found).toHaveLength(1);
    expect(found[0].occurrences).toBe(4);
  });
});

test("flow totals ignore plans unless asked", () => {
  const months = { "2026-03": month([], [expense({ planned: true, date: "2026-03-01" })]) };
  expect(accountFlowTotals([current], months, "2026-03-10").get("current") ?? 0).toBe(0);
  expect(accountFlowTotals([current], months, "2026-03-10", { autoConfirmPlans: true }).get("current")).toBe(-900);
});
