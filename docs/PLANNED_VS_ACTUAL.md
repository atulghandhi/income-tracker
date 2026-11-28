# Planned vs actual money

Branch: `claude/planned-vs-actual-money`. This plan replaces the ad-hoc rules about when a
transaction moves an account balance with one model: **a row is either a plan or something that
happened, and only things that happened move money.** Budget totals still count both.

## Why

An audit of the money rules (November 2026) found five places where the numbers disagree with what
the screen tells the user:

| Gap | What the user sees today |
| --- | --- |
| A. Balance window vs account dot | Clicking a dot on a row dated before the balance was typed says the money moved; nothing moves. |
| B. Plans counted as facts | Rows carried forward from last month (and every hand-typed row repeats by default) take money off real balances on their date, whether or not it was paid. |
| C. Two clocks for debt payments | The debt side counts a month's planned payment from the 1st (and assumes it was paid if nothing was recorded); the current-account side only counts it on the due date. |
| D. Transfers depend on how they got in | A typed "£500 to savings" moves both accounts; the same transfer from a bank statement is dropped and moves neither. The transfer sweep can delete typed rows. |
| E. Skipped months | Opening the app in January after last using it in October seeds January only; November and December stay empty. |
| F. Identical same-day purchases | Two £3.20 coffees on one day share a fingerprint; re-importing an overlapping file can skip both. |
| H. Two recurrence engines | Dashboard "subscriptions" and the Subscriptions page use different detectors and disagree. |

## The model

### 1. Every row is a plan or an actual

* `planned: true` on an `IncomeEntry` / `ExpenseEntry` means *expected, not yet happened*. No flag
  means it happened.
* **Plans:** rows carried forward because they repeat (`seededFrom`), scheduled debt-payment
  placeholders (`scheduledPayment`), and rows typed by hand into a *future* month.
* **Actuals:** every imported or bank-feed row, rows typed into the current month (dated today) or a
  past month, and any plan the user marks as paid.
* Budget figures (Left this month, run-rate, forecasts, goals, Allocate) count plans and actuals
  alike, exactly as today. Only **account balances** distinguish them.

### 2. Plans become actual in one of three ways

1. **A bank row replaces it.** Import pairing (`dedupe.ts`) already swaps a planned row for the
   matching bank row; the bank row is actual.
2. **The user marks it paid.** A "Planned" / "Due" chip on the row is a button. Marking paid clears
   the flag; a plan dated in the future is re-dated to today (paid early).
3. **Auto mode.** Settings → *Count plans as paid on their date* (`autoConfirmPlans`). When on, a
   plan counts as actual once its date has passed. Off by default.

When plans in any month up to today are past their date, the Ledger shows a banner: *“3 planned
transactions are past their date”* with **Mark all paid** and **Count them automatically**.

### 3. One rule moves balances

`accountFlow.ts` is the only place that moves a balance. A row moves an account when it is
**effective** (actual, or a plan past its date in auto mode) and its date is between the day that
account's balance was typed (`balanceSetOn`) and today.

| Row | Effect |
| --- | --- |
| Income on asset account | + amount |
| Expense on asset account | − amount |
| Expense on a debt account (card spending) | + owed |
| Income on a debt account (refund) | − owed |
| Debt payment (`debtAccountId`) | − from the dot's account, − owed on the debt |
| Transfer out (`toAccountId`) | − from the dot's account, + into the destination |
| Transfer in (`fromAccountId`, new) | + into the dot's account, − from the source |

### 4. Debts on the same clock

`rollForwardDebtBalances` no longer subtracts payments or *assumes* the planned payment was made.
Payments reach the debt through rule 3, on the day they happen. The roll-forward only adds
interest: at the start of each month after the balance was typed, on whatever is owed then, at the
promo rate inside the promo window. New card spending therefore attracts interest from the next
month (no grace period modelled).

### 5. Transfers from statements are linked, not dropped

* In the import review a *Transfer* row gets a second picker: **Between this account and …** with
  the user's other current, savings and investment accounts, plus *Not tracked*.
* It is pre-filled when the bank text names an account (`nameMentionsAccount`) or a learned
  transfer rule remembers one (`CategoryRule.transferAccountId`, new).
* A linked transfer **imports**: money out becomes an expense with `toAccountId` (category
  Transfers); money in becomes an income with `fromAccountId`. Both accounts move.
* *Not tracked* keeps today's behaviour: skipped, rule learned.
* **Two statements, one transfer.** Importing the savings statement after the current-account one
  finds the transfer already recorded (same two accounts, same amount, within 3 days) and marks
  the row as a duplicate.
* The transfer sweep only removes **imported** rows that are not linked to an account. Typed rows
  are never swept.

### 6. Skipped months are filled with plans

On load, every month between the last month worked in and the current month is seeded in order
(capped at 24). The seeded rows are plans, so they never move a balance until paid or replaced by
an import, and the Due banner points at them.

### 7. Duplicate fingerprints count occurrences

Within one file, the *n*th row with a given fingerprint is a duplicate only when the ledger already
holds *n* rows with it. Two identical coffees import as two; re-importing the file skips both.

### 8. One recurrence engine

Expense recurrence (dashboard subscriptions, "mark as recurring" suggestions, missed payments) comes
from `detectSubscriptions`, the Subscriptions page's engine. `recurrence.ts` keeps incomes only.
Subscription grouping also joins names that share the same original bank text, so a merchant the
user renamed in one month no longer splits into two histories.

### 9. The ledger explains itself

* Account dots on rows that do not move a balance are hollow rings, with the reason in the hint:
  *before this balance was set*, *planned, moves it once paid*, or *moves it on 28 Nov*.
* Moving such a row to another account says so in the toast: *“Moved to Marcus. Balances unchanged:
  it’s dated before Marcus’s balance was set.”*

## Migration (schema 10 → 11)

Run once, inside `normalizeStateFields`, when a stored ledger's `schemaVersion` is below 11. The
goal is that **no balance on screen changes on the day this ships.**

1. Rows that are not imported and are dated after today (or sit undated in a future month) get
   `planned: true`. Everything dated up to today stays actual, exactly as it was being counted.
2. Each debt account is rebased: its live balance under the old rules becomes the typed balance,
   `balanceAsOf` becomes the current month, `balanceSetOn` today, and `ledgerOffset` cancels
   whatever the new rules count for today. From tomorrow the new rules apply.
3. Asset accounts need nothing: the rows that counted before still count.

## Tests

Unit (`tests/plannedActual.spec.ts`, plus updates to existing suites):

* Effective rows: actual counts; plan does not; plan past its date counts in auto mode only.
* Mark paid: clears the flag; a future plan is re-dated to today and moves the balance.
* Seeding marks rows planned; filling a three-month gap seeds every month in order; cap holds.
* Debt: a payment dated after today does not reduce the debt or the current account; on its date
  both move together. No payment recorded means interest only. Interest compounds on card spending
  from the next month. Promo window respected.
* Transfer in/out flows move both accounts; transfer into the account it came from moves nothing.
* Migration: balances before and after are identical for assets and debts on a ledger with seeded
  rows, a debt with a scheduled payment and months of history; future rows become plans; running
  it twice changes nothing.
* Import transfer linking: name mention pre-fills; rule remembers; second statement's leg is a
  duplicate; unlinked transfer is skipped as before.
* Sweep ignores typed rows and linked transfers.
* Fingerprints: two identical same-day rows import as two; re-import skips both; ledger with one
  imports the other.
* Subscriptions: renamed merchant with the same bank text forms one history; dashboard and
  Subscriptions page list the same items.

End to end (`tests/plannedActual-e2e.spec.ts`, desktop and phone projects):

* Carried-forward row shows as Planned, balance unchanged; Due chip after its date; marking paid
  moves the balance; Mark all paid; auto-mode switch in Settings.
* Hollow dot and explanatory toast on a row before the balance date.
* Import a statement with a transfer to a savings account: both balances move; import the savings
  statement: the transfer is flagged duplicate.
* No horizontal scroll at 390, 768 and 1440 px (existing `mobileShell` suite plus screenshots).

## Edge cases

| Case | Behaviour |
| --- | --- |
| Plan edited (amount or name) | Still a plan. Debt placeholders keep their existing rule: editing the amount confirms it. |
| Plan deleted | Gone; a debt placeholder deletion still records a skipped month. |
| Plan moved to another account | Moves the label only, nothing to undo. |
| Mark paid on a plan in a past month | Becomes actual with its own date; moves balances only if after the balance date. |
| Undo import | Restores the replaced row with its `planned` flag intact. |
| Auto mode switched off again | Plans past their date stop counting; balances step back. The banner says how many. |
| Transfer to an account that is later deleted | `assignMissingAccounts` relabels the dot; a dangling `toAccountId`/`fromAccountId` moves nothing. |
| Transfer between two debts / to a debt | Not offered in the transfer picker; card payments stay *Debt payment* rows. |
| Pots within one statement (out and back in) | Pair-detected as before and skipped unless the user links an account. |
| Older client saves a v10 ledger after migration | Migration runs again; debts rebased already sit at the current month so the legacy calculation returns the same figure. Unknown keys (`planned`) are preserved by the normalisers. |
| Gap longer than 24 months | Only the most recent 24 are filled. |
| Debt paid down to zero | Clamped at zero; refunds beyond that are ignored as today. |
| Future-dated imported rows (pending card transactions) | Actual, but not counted until their date. |
| Income “from” a debt (cash advance) | Not offered; import as income on the account it landed in. |

## Out of scope

* Server-side Web Push for the month-end reminder.
* Card grace periods and minimum-payment rules beyond the typed payment.
* Budget totals that exclude transfers (transfers into savings keep counting as money set aside,
  as they do for typed rows).
