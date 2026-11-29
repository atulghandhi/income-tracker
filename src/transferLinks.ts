import { entryDate } from "./accountFlow";
import { nameMentionsAccount } from "./debtSync";
import { descriptionMatchesPattern, normalizeMerchant, type CsvImportRow, type LedgerMatch } from "./importer";
import type { Account, CategoryRule, ExpenseEntry, IncomeEntry, MonthBudget } from "./types";

// Transfers between the user's own accounts, from a bank statement (docs/PLANNED_VS_ACTUAL.md §5).
//
// A transfer row in the import review can be linked to the other account it moved money to or
// from. A linked transfer imports and moves both balances; an unlinked one is skipped as before.
//
// Whichever statement it arrives from, the same transfer is stored the same way, so importing the
// current account and then the savings account (or the other way round) gives one row, not two:
//
//   • into savings or investments: an expense on the account it left, `toAccountId` the account
//     it went into (money set aside, as a typed "Transfer to ISA" row is);
//   • out of savings or investments into a current account: an income on the current account,
//     `fromAccountId` the account it came from (money drawn back into the budget);
//   • anything else (current to current): an expense, as for savings.

const SAME_TRANSFER_DAYS = 3;

export function isSetAside(account: Account): boolean {
  return account.accountClass === "savings" || account.accountClass === "investment";
}

// The accounts a statement's transfer can be linked to: the user's other money accounts. Card
// payments are debt payments, not transfers.
export function transferAccountChoices(accounts: Account[], importAccountId: string | undefined): Account[] {
  return accounts.filter((account) => account.accountClass !== "debt" && account.id !== importAccountId);
}

function ruleFor(description: string, rules: CategoryRule[]): CategoryRule | undefined {
  const normalized = normalizeMerchant(description);
  if (!normalized) return undefined;
  return rules.find((rule) => rule.kind === "transfer" && !rule.conditions?.length && rule.transferAccountId && descriptionMatchesPattern(normalized, rule.pattern));
}

// The other account a transfer row is most likely about: the one a saved rule remembers, else the
// only account the bank text names.
export function guessTransferAccount(
  row: Pick<CsvImportRow, "description" | "name">,
  choices: Account[],
  rules: CategoryRule[],
): string | undefined {
  const remembered = ruleFor(row.description, rules)?.transferAccountId;
  if (remembered && choices.some((account) => account.id === remembered)) return remembered;
  const named = choices.filter((account) => nameMentionsAccount(`${row.description} ${row.name}`, account));
  return named.length === 1 ? named[0].id : undefined;
}

export type TransferLeg = { sourceId: string; destinationId: string; amount: number };

// Which way the money went, from the row's sign and the account being imported.
export function transferLeg(row: Pick<CsvImportRow, "amount">, importAccountId: string, otherAccountId: string): TransferLeg {
  const amount = Math.abs(Number(row.amount) || 0);
  return row.amount < 0
    ? { sourceId: importAccountId, destinationId: otherAccountId, amount }
    : { sourceId: otherAccountId, destinationId: importAccountId, amount };
}

// How the transfer is stored (see the top of this file).
export function transferShape(leg: TransferLeg, byId: Map<string, Account>): { kind: "income"; accountId: string; fromAccountId: string } | { kind: "expense"; accountId: string; toAccountId: string } {
  const source = byId.get(leg.sourceId);
  const destination = byId.get(leg.destinationId);
  if (destination && !isSetAside(destination) && source && isSetAside(source)) {
    return { kind: "income", accountId: leg.destinationId, fromAccountId: leg.sourceId };
  }
  return { kind: "expense", accountId: leg.sourceId, toAccountId: leg.destinationId };
}

function dayGap(a: string, b: string): number {
  return Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
}

function cents(amount: number): number {
  return Math.round(Math.abs(Number(amount) || 0) * 100);
}

// Two bank rows for one transfer land within a few days of each other. The user's own row (a typed
// or planned "Transfer to ISA") is a rough date, so anywhere in the same month will do.
function sameTransferTime(monthKey: string, entry: IncomeEntry | ExpenseEntry, date: string): boolean {
  if (entry.imported) return dayGap(entryDate(monthKey, entry), date) <= SAME_TRANSFER_DAYS;
  return monthKey === date.slice(0, 7);
}

export type ExistingTransfer = { monthKey: string; kind: "income" | "expense"; entry: IncomeEntry | ExpenseEntry };

// A row already in the ledger that is this same transfer: same two accounts, same amount, within
// a few days. Either way round it is stored.
export function findExistingTransfer(months: Record<string, MonthBudget>, leg: TransferLeg, date: string): ExistingTransfer | undefined {
  const target = cents(leg.amount);
  for (const [monthKey, month] of Object.entries(months)) {
    for (const expense of month.expenses) {
      if (expense.accountId !== leg.sourceId || expense.toAccountId !== leg.destinationId || cents(expense.amount) !== target) continue;
      if (sameTransferTime(monthKey, expense, date)) return { monthKey, kind: "expense", entry: expense };
    }
    for (const income of month.incomes) {
      if (income.accountId !== leg.destinationId || income.fromAccountId !== leg.sourceId || cents(income.amount) !== target) continue;
      if (sameTransferTime(monthKey, income, date)) return { monthKey, kind: "income", entry: income };
    }
  }
  return undefined;
}

function labelOf(entry: IncomeEntry | ExpenseEntry): string {
  return "source" in entry ? entry.source : entry.name;
}

// Links each transfer row to an account where one is known, and checks it against the ledger:
// already imported from the other account's statement → a duplicate; already there as the user's
// own row (a typed or planned "Transfer to ISA") → this bank row replaces it.
export function linkTransferRows(
  rows: CsvImportRow[],
  context: { accounts: Account[]; importAccountId: string | undefined; rules: CategoryRule[]; months: Record<string, MonthBudget>; accountName?: (id: string) => string },
): CsvImportRow[] {
  const { accounts, importAccountId, rules, months } = context;
  if (!importAccountId) return rows;
  const choices = transferAccountChoices(accounts, importAccountId);
  if (!choices.length) return rows;
  const name = context.accountName ?? ((id: string) => accounts.find((account) => account.id === id)?.name ?? "your other account");
  return rows.map((row) => {
    // "" is the user choosing Not tracked: leave the row skipped.
    if (row.kind !== "transfer" || row.transferAccountId === "") return row;
    const known = row.transferAccountId && choices.some((account) => account.id === row.transferAccountId) ? row.transferAccountId : undefined;
    const otherId = known ?? guessTransferAccount(row, choices, rules);
    if (!otherId) return row.transferAccountId ? { ...row, transferAccountId: undefined } : row;
    return checkTransferRow({ ...row, transferAccountId: otherId }, importAccountId, months, name(otherId));
  });
}

// Sets include/duplicate/replaces/note for a transfer row linked to `transferAccountId`.
export function checkTransferRow(row: CsvImportRow, importAccountId: string, months: Record<string, MonthBudget>, otherName: string): CsvImportRow {
  if (!row.transferAccountId) return row;
  const leg = transferLeg(row, importAccountId, row.transferAccountId);
  const existing = findExistingTransfer(months, leg, row.date);
  const direction = row.amount < 0 ? `to ${otherName}` : `from ${otherName}`;
  if (existing?.entry.imported) {
    return { ...row, include: false, duplicate: true, replaces: undefined, note: `Already in from the ${otherName} statement` };
  }
  if (existing) {
    const replaces: LedgerMatch = {
      monthKey: existing.monthKey,
      entryId: existing.entry.id,
      kind: existing.kind,
      label: labelOf(existing.entry),
      amount: existing.entry.amount,
      basis: "amount",
      rowName: row.name,
      rowCategory: row.category,
      rowColor: row.color,
      rowConfidence: row.confidence,
      rowNote: row.note,
    };
    return { ...row, include: true, duplicate: false, replaces, note: `Transfer ${direction}. Replaces your “${labelOf(existing.entry)}” row` };
  }
  return { ...row, include: true, duplicate: false, replaces: undefined, note: `Transfer ${direction}. Both balances move` };
}

// The ledger row a linked transfer replaces, if it is still there and not a bank row.
export function replacedTransferEntry(months: Record<string, MonthBudget>, row: CsvImportRow): IncomeEntry | ExpenseEntry | undefined {
  if (!row.replaces || row.kind !== "transfer") return undefined;
  const month = months[row.replaces.monthKey];
  const list: Array<IncomeEntry | ExpenseEntry> = row.replaces.kind === "income" ? (month?.incomes ?? []) : (month?.expenses ?? []);
  const entry = list.find((item) => item.id === row.replaces!.entryId);
  return entry && !entry.imported ? entry : undefined;
}
