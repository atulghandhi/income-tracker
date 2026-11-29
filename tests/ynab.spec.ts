import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { createInitialState } from "../src/finance";
import { cleanYnabCategory, detectYnabFile, parseYnabPlan, parseYnabRegister } from "../src/ynab";
import type { Account, LedgerState } from "../src/types";

// YNAB import (YNAB_IMPORT_SPEC.md, docs/ACTUAL_FEATURES_PLAN.md F7).

const register = readFileSync("tests/fixtures/ynab/Register.csv", "utf8");
const plan = readFileSync("tests/fixtures/ynab/Plan.csv", "utf8");
let counter = 0;
const createId = (prefix: string) => `${prefix}-${++counter}`;
const state = (overrides: Partial<LedgerState> = {}) => ({ ...createInitialState("GB"), selectedMonth: "2026-10", ...overrides }) as LedgerState;

test("detects which YNAB file it is, and leaves bank CSVs alone", () => {
  expect(detectYnabFile(register)).toBe("register");
  expect(detectYnabFile(plan)).toBe("plan");
  expect(detectYnabFile("Date,Description,Amount\n2026-10-01,Tesco,-5")).toBeNull();
});

test("category names lose their group and emoji; system categories are dropped", () => {
  expect(cleanYnabCategory("Bills: 🏠 Rent")).toBe("Rent");
  expect(cleanYnabCategory("✈️ Holidays")).toBe("Holidays");
  expect(cleanYnabCategory("Inflow: Ready to Assign")).toBe("");
  expect(cleanYnabCategory("Uncategorized")).toBe("");
});

test("starting balances become accounts, classified as the spec says", () => {
  const { accounts } = parseYnabRegister({ text: register, state: state(), fileName: "Register.csv", createId });
  expect(accounts.map((account) => [account.name, account.accountClass, account.type, account.balance, account.balanceDate])).toEqual([
    ["natwest", "debt", "credit-card", 9500, "2026-10-01"],
    ["hsbc", "debt", "credit-card", 4730, "2026-10-01"],
    ["b-loan", "debt", "loan", 8500, "2026-10-01"],
    ["natwest debit", "cash", "current", 150, "2026-10-01"],
  ]);
});

test("a re-import matches accounts by name instead of duplicating them", () => {
  const existing = { id: "acc-hsbc", name: "HSBC", accountClass: "debt", type: "credit-card", balance: 100 } as Account;
  const { accounts } = parseYnabRegister({ text: register, state: state({ accounts: [existing] }), fileName: "Register.csv", createId });
  expect(accounts.find((account) => account.name === "hsbc")).toMatchObject({ id: "acc-hsbc", matchExistingId: "acc-hsbc", balance: 4730 });
});

test("transactions keep YNAB's categories, accounts, flags and splits", () => {
  const { rows, accounts } = parseYnabRegister({ text: register, state: state(), fileName: "Register.csv", createId });
  const id = (name: string) => accounts.find((account) => account.name === name)!.id;
  const byName = (name: string) => rows.find((row) => row.description === name)!;

  expect(byName("Acme Ltd")).toMatchObject({ kind: "income", amount: 2400, category: "Income", accountId: id("natwest debit") });
  expect(byName("Tesco")).toMatchObject({ kind: "expense", amount: -62.4, category: "Groceries", categorySource: "bank" });
  expect(byName("Premier Inn")).toMatchObject({ category: "Holidays", tags: ["blue"] });
  expect(byName("Pret A Manger")).toMatchObject({ accountId: id("natwest"), category: "Eating out" });

  const amazon = rows.filter((row) => row.description === "Amazon");
  expect(amazon).toHaveLength(1);
  expect(amazon[0]).toMatchObject({ amount: -55.5, category: "Groceries" });
  expect(amazon[0].splits).toEqual([
    { id: "part-1", category: "Groceries", amount: 20 },
    { id: "part-2", category: "Household", amount: 35.5 },
  ]);
});

test("a card payment between two YNAB accounts is kept once, as a payment to the card", () => {
  const { rows, accounts } = parseYnabRegister({ text: register, state: state(), fileName: "Register.csv", createId });
  const transfers = rows.filter((row) => /^Transfer/.test(row.description));
  expect(transfers).toHaveLength(2);
  const kept = transfers.find((row) => row.include)!;
  expect(kept).toMatchObject({
    kind: "debt-payment",
    amount: -300,
    debtAccountId: accounts.find((account) => account.name === "natwest")!.id,
    accountId: accounts.find((account) => account.name === "natwest debit")!.id,
  });
  expect(transfers.find((row) => !row.include)!.note).toMatch(/Other side/);
});

test("a transfer between two money accounts links both, whichever side comes first", () => {
  const text = `"Account","Flag","Date","Payee","Category Group/Category","Category Group","Category","Memo","Outflow","Inflow","Cleared"
"Savings","","10/02/2026","Transfer : Current","","","","","£0.00","£100.00","Cleared"
"Current","","10/02/2026","Transfer : Savings","","","","","£100.00","£0.00","Cleared"`;
  const { rows, accounts } = parseYnabRegister({ text, state: state(), fileName: "Register.csv", createId });
  const kept = rows.filter((row) => row.include);
  expect(kept).toHaveLength(1);
  expect(kept[0]).toMatchObject({ kind: "transfer", transferAccountId: accounts.find((account) => account.name === "Savings")!.id });
});

test("the plan gives categories, YNAB's groups, the latest month's assigned amounts and card names", () => {
  const parsed = parseYnabPlan(plan);
  expect(parsed.categories).toEqual(["Groceries", "Eating out", "Household", "Holidays"]);
  expect(parsed.groups).toEqual({ Everyday: ["Groceries", "Eating out"], Home: ["Household"], Fun: ["Holidays"] });
  expect(parsed.latestMonth).toBe("2026-10");
  expect(parsed.assigned).toEqual({ Groceries: 300, "Eating out": 60, Household: 50 });
  expect(parsed.cardAccountNames).toEqual(["natwest", "hsbc"]);
});

test("an empty register explains itself", () => {
  const result = parseYnabRegister({ text: register.split("\n")[0], state: state(), fileName: "Register.csv", createId });
  expect(result.errors[0]).toMatch(/no transactions/);
});
