import {
  buildImportRow,
  collectExistingTransactionHashes,
  detectDateOrder,
  parseAmount,
  parseCsvTable,
  parseDateValue,
  type CsvImportRow,
} from "./importer";
import { categoryColor } from "./ledgerGroups";
import { dateOrderFor, regionOf } from "./region";
import type { Account, AccountClass, AccountType, LedgerState, SplitPart } from "./types";

// Importing a YNAB export (YNAB_IMPORT_SPEC.md, with docs/ACTUAL_FEATURES_PLAN.md F7). YNAB exports
// two CSVs: the Register (every transaction, per account) and the Plan (categories by month). The
// Register's starting balances become accounts; its transactions go through the usual import
// review, each on its own YNAB account. Two things follow Actual Budget's YNAB importer
// (loot-core/src/server/importers/ynab5.ts, MIT, the idea not the code): "Transfer : Savings"
// payees link both accounts, and "Split (1/3)" rows become one transaction with parts.

export type YnabFileKind = "register" | "plan";

const normalizeHeader = (value: string) => value.replace(/^﻿/, "").trim().toLowerCase();

export function detectYnabFile(text: string): YnabFileKind | null {
  const firstLine = text.replace(/^﻿/, "").split(/\r?\n/, 1)[0] ?? "";
  const headers = parseCsvTable(firstLine)[0]?.map(normalizeHeader) ?? [];
  const has = (name: string) => headers.includes(name);
  if (has("account") && has("outflow") && has("inflow") && has("category group/category"))
    return "register";
  if (has("month") && has("assigned") && has("available") && has("category group/category"))
    return "plan";
  return null;
}

// "Bills: 🏠 Rent" → "Rent". YNAB's own system categories are not categories here.
export function cleanYnabCategory(raw: string): string {
  let value = raw.trim();
  if (!value) return "";
  if (/^inflow:\s*ready to assign$/i.test(value) || /^uncategori[sz]ed$/i.test(value)) return "";
  const colon = value.indexOf(": ");
  if (colon >= 0) value = value.slice(colon + 2);
  value = value
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}‍️]/gu, "")
    .replace(/[^\p{L}\p{N}&'()\-/,. ]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  return value;
}

export type YnabAccountDraft = {
  // The id the account will have: an existing account's when the name matches, else a new one.
  id: string;
  name: string;
  accountClass: AccountClass;
  type: AccountType;
  balance: number;
  // Day of the starting balance; transactions from then on move the balance.
  balanceDate: string;
  // An account already in the ledger with this name, whose balance this updates.
  matchExistingId: string | null;
  include: boolean;
};

export type YnabRegisterResult = {
  accounts: YnabAccountDraft[];
  rows: CsvImportRow[];
  errors: string[];
  totalRows: number;
};

type Cells = Record<string, string>;

const nameKey = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");

function classify(
  name: string,
  signed: number,
  cardNames: Set<string>,
): Pick<YnabAccountDraft, "accountClass" | "type"> {
  const debt =
    cardNames.has(nameKey(name)) || signed < 0 || /loan|credit|card|overdraft|mortgage/i.test(name);
  if (!debt) return { accountClass: "cash", type: "current" };
  if (/mortgage/i.test(name)) return { accountClass: "debt", type: "mortgage" };
  if (/loan/i.test(name)) return { accountClass: "debt", type: "loan" };
  if (/overdraft/i.test(name)) return { accountClass: "debt", type: "overdraft" };
  return { accountClass: "debt", type: "credit-card" };
}

const SPLIT_MEMO = /^split \((\d+)\/(\d+)\)\s*(.*)$/i;
const TRANSFER_PAYEE = /^transfer\s*:\s*(.+)$/i;

export function parseYnabRegister({
  text,
  state,
  fileName,
  // Credit-card account names from a Plan file, when one was imported first.
  cardAccountNames = [],
  createId,
}: {
  text: string;
  state: LedgerState;
  fileName: string;
  cardAccountNames?: string[];
  createId: (prefix: string) => string;
}): YnabRegisterResult {
  const table = parseCsvTable(text.replace(/^﻿/, "")).filter((row) =>
    row.some((cell) => cell.trim()),
  );
  if (table.length < 2)
    return {
      accounts: [],
      rows: [],
      errors: [`${fileName} has no transactions in it.`],
      totalRows: 0,
    };
  const headers = table[0].map(normalizeHeader);
  const records: Cells[] = table
    .slice(1)
    .map((cells) =>
      Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ""])),
    );
  const order = detectDateOrder(
    records.map((record) => record.date),
    dateOrderFor(regionOf(state.country)),
  );
  const cardNames = new Set(cardAccountNames.map(nameKey));
  const existingByName = new Map(
    state.accounts.map((account) => [nameKey(account.name), account.id]),
  );
  const fallbackMonth = state.selectedMonth;

  // ── Accounts from starting balances ──
  const drafts = new Map<string, YnabAccountDraft>();
  const draftFor = (name: string, signed = 0, date = `${fallbackMonth}-01`): YnabAccountDraft => {
    const key = nameKey(name);
    const existing = drafts.get(key);
    if (existing) return existing;
    const matchExistingId = existingByName.get(key) ?? null;
    const draft: YnabAccountDraft = {
      id: matchExistingId ?? createId("account"),
      name: name.trim(),
      ...classify(name, signed, cardNames),
      balance: Math.abs(signed),
      balanceDate: date,
      matchExistingId,
      include: true,
    };
    drafts.set(key, draft);
    return draft;
  };

  const signedOf = (record: Cells) =>
    (parseAmount(record.inflow ?? "") ?? 0) - (parseAmount(record.outflow ?? "") ?? 0);
  const dateOf = (record: Cells) =>
    parseDateValue(record.date ?? "", fallbackMonth, order) ?? `${fallbackMonth}-01`;

  for (const record of records) {
    if (/^starting balance$/i.test((record.payee ?? "").trim()) && record.account?.trim()) {
      const draft = draftFor(record.account, signedOf(record), dateOf(record));
      draft.balance = Math.abs(signedOf(record));
      draft.balanceDate = dateOf(record);
      Object.assign(draft, classify(draft.name, signedOf(record), cardNames));
    }
  }
  // Accounts that only appear in transactions (or as a transfer's other side) still get a draft.
  for (const record of records) {
    if (record.account?.trim()) draftFor(record.account);
    const transfer = TRANSFER_PAYEE.exec((record.payee ?? "").trim());
    if (transfer) draftFor(transfer[1]);
  }

  // ── Transactions ──
  const existingHashes = collectExistingTransactionHashes(state);
  const rows: CsvImportRow[] = [];
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    const payee = (record.payee ?? "").trim();
    if (/^starting balance$/i.test(payee)) continue;
    const account = record.account?.trim() ? draftFor(record.account) : null;
    const date = dateOf(record);

    // "Split (1/3)" rows that follow each other make one transaction with parts.
    const split = SPLIT_MEMO.exec((record.memo ?? "").trim());
    let group = [record];
    if (split && split[1] === "1") {
      const count = Number(split[2]);
      const candidate = records.slice(index, index + count);
      const sameTransaction = candidate.every(
        (other, at) =>
          other.account === record.account &&
          other.date === record.date &&
          (other.payee ?? "") === (record.payee ?? "") &&
          SPLIT_MEMO.exec((other.memo ?? "").trim())?.[1] === String(at + 1),
      );
      if (candidate.length === count && sameTransaction) {
        group = candidate;
        index += count - 1;
      }
    }

    const signed = Math.round(group.reduce((sum, item) => sum + signedOf(item), 0) * 100) / 100;
    if (!signed) continue;
    const description =
      payee || SPLIT_MEMO.exec(record.memo ?? "")?.[3] || record.memo?.trim() || "YNAB transaction";
    const category = cleanYnabCategory(record["category group/category"] || record.category || "");
    const row = buildImportRow({
      rowNumber: index + 2,
      date,
      description,
      amount: signed,
      bankCategory: category,
      state,
      existingHashes,
    });
    row.accountId = account?.id;
    const flag = (record.flag ?? "").trim();
    if (flag) row.tags = [flag.toLowerCase().replace(/\s+/g, "-")];

    const transfer = TRANSFER_PAYEE.exec(payee);
    if (transfer && account) {
      const other = draftFor(transfer[1]);
      // Both accounts list the same transfer; it is kept once, from the side the money left.
      if (signed > 0) {
        rows.push({ ...row, kind: "transfer", suggestedKind: "transfer", category: "Transfers", include: false, confidence: 0.97, note: `Other side of the transfer from ${other.name}` });
        continue;
      }
      const toDebt = other.accountClass === "debt";
      rows.push({
        ...row,
        name: toDebt ? `Payment to ${other.name}` : `Transfer to ${other.name}`,
        kind: toDebt ? "debt-payment" : "transfer",
        suggestedKind: toDebt ? "debt-payment" : "transfer",
        category: toDebt ? "Debt payments" : "Transfers",
        debtAccountId: toDebt ? other.id : undefined,
        transferAccountId: toDebt ? undefined : other.id,
        include: !row.duplicate,
        confidence: 0.97,
        note: toDebt ? `Pays ${other.name}` : `Moves money to ${other.name}`,
        categorySource: "bank",
      });
      continue;
    }

    if (group.length > 1) {
      const parts: SplitPart[] = group.map((item, at) => ({
        id: `part-${at + 1}`,
        category:
          cleanYnabCategory(item["category group/category"] || item.category || "") || "Unsorted",
        amount: Math.abs(Math.round(signedOf(item) * 100) / 100),
      }));
      row.splits = parts;
      row.category = parts[0].category;
      row.suggestedCategory = parts[0].category;
    }
    // Money YNAB filed under "Ready to Assign" is income.
    const readyToAssign = /ready to assign/i.test(record["category group/category"] || record.category || "");
    if (readyToAssign && signed > 0) {
      rows.push({ ...row, kind: "income", suggestedKind: "income", category: "Income", suggestedCategory: "Income", confidence: 0.95, note: "Income in YNAB", categorySource: "bank" });
      continue;
    }
    if (category || group.length > 1) {
      // The category the person chose in YNAB beats any guess.
      const chosen = group.length > 1 ? row.category : category;
      rows.push({
        ...row,
        kind: signed > 0 ? "income" : "expense",
        suggestedKind: signed > 0 ? "income" : "expense",
        category: signed > 0 && !chosen ? "Income" : chosen,
        suggestedCategory: chosen,
        color: categoryColor(chosen, index),
        confidence: 0.95,
        note:
          group.length > 1
            ? `Split in YNAB across ${group.length} categories`
            : "Category from YNAB",
        categorySource: "bank",
      });
    } else {
      rows.push(row);
    }
  }

  const accounts = Array.from(drafts.values());
  const errors =
    !accounts.length && !rows.length ? [`${fileName} has no accounts or transactions in it.`] : [];
  return { accounts, rows, errors, totalRows: records.length };
}

export type YnabPlan = {
  categories: string[];
  // Group name → categories in it, as YNAB arranges them.
  groups: Record<string, string[]>;
  // The latest month in the file and what was assigned to each category in it.
  latestMonth: string | null;
  assigned: Record<string, number>;
  // Accounts YNAB lists under "Credit Card Payments", which marks them as cards.
  cardAccountNames: string[];
};

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function planMonth(value: string): string | null {
  const text = value.trim();
  const named = /^([a-z]{3})[a-z]*\s+(\d{4})$/i.exec(text);
  if (named && MONTHS[named[1].toLowerCase()])
    return `${named[2]}-${String(MONTHS[named[1].toLowerCase()]).padStart(2, "0")}`;
  const iso = /^(\d{4})-(\d{2})/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]}`;
  const slashed = /^(\d{1,2})\/(?:\d{1,2}\/)?(\d{4})$/.exec(text);
  return slashed ? `${slashed[2]}-${slashed[1].padStart(2, "0")}` : null;
}

export function parseYnabPlan(text: string): YnabPlan {
  const table = parseCsvTable(text.replace(/^﻿/, "")).filter((row) =>
    row.some((cell) => cell.trim()),
  );
  const headers = (table[0] ?? []).map(normalizeHeader);
  const records: Cells[] = table
    .slice(1)
    .map((cells) =>
      Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ""])),
    );
  const groups: Record<string, string[]> = {};
  const categories: string[] = [];
  const cardAccountNames: string[] = [];
  let latestMonth: string | null = null;
  for (const record of records) {
    const month = planMonth(record.month ?? "");
    if (month && (!latestMonth || month > latestMonth)) latestMonth = month;
  }
  const assigned: Record<string, number> = {};
  for (const record of records) {
    const group = (record["category group"] ?? "").trim();
    const rawCategory = record["category group/category"] || record.category || "";
    if (/^inflow$/i.test(group)) continue;
    if (/^credit card payments$/i.test(group)) {
      if (record.category?.trim()) cardAccountNames.push(record.category.trim());
      continue;
    }
    const category = cleanYnabCategory(rawCategory);
    if (!category) continue;
    if (!categories.includes(category)) categories.push(category);
    const groupName = cleanYnabCategory(`x: ${group}`) || "Other";
    groups[groupName] ??= [];
    if (!groups[groupName].includes(category)) groups[groupName].push(category);
    if (planMonth(record.month ?? "") === latestMonth) {
      const amount = parseAmount(record.assigned ?? "") ?? 0;
      if (amount > 0) assigned[category] = (assigned[category] ?? 0) + amount;
    }
  }
  return {
    categories,
    groups,
    latestMonth,
    assigned,
    cardAccountNames: Array.from(new Set(cardAccountNames)),
  };
}

// Applies the review's account drafts: a matched account gets YNAB's balance as of its starting
// date (transactions after it move it, as for any typed balance); the rest are created with the
// ids their rows already point at.
export function applyYnabAccounts(
  accounts: Account[],
  drafts: YnabAccountDraft[],
  pickColor: (used: string[]) => string,
): Account[] {
  const next = accounts.map((account) => {
    const draft = drafts.find((item) => item.include && item.matchExistingId === account.id);
    if (!draft) return account;
    return { ...account, balance: draft.balance, balanceSetOn: draft.balanceDate, balanceAsOf: draft.balanceDate.slice(0, 7), ledgerOffset: 0 };
  });
  for (const draft of drafts) {
    if (!draft.include || draft.matchExistingId) continue;
    const debt = draft.accountClass === "debt";
    next.push({
      id: draft.id,
      name: draft.name,
      accountClass: draft.accountClass,
      type: draft.type,
      balance: draft.balance,
      rate: 0,
      promoRate: 0,
      promoMonths: 0,
      monthlyContribution: 0,
      creditLimit: 0,
      minimumPayment: 0,
      dueDay: 1,
      balanceAsOf: draft.balanceDate.slice(0, 7),
      promoAsOf: draft.balanceDate.slice(0, 7),
      balanceSetOn: draft.balanceDate,
      ledgerOffset: 0,
      includeInNetWorth: true,
      color: pickColor(next.map((account) => account.color)),
      note: debt ? "From YNAB. Add the rate and minimum payment to see payoff plans." : "From YNAB.",
    });
  }
  return next;
}
