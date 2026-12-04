# Features from Actual Budget: master plan

Branch: `claude/actual-features`, built on `claude/planned-vs-actual-money`; trimmed on
`claude/actual-features-trimmed`.
Status: **built, then trimmed** (see below) · Written 2026-11-28 · Trimmed 2026-11-29.

> **Trimmed after review (2026-11-29).** To keep the app light for newcomers, four features were
> taken out again: **F3 Crossover**, **F4 Age of money**, **F6 the Forecast tool** (and with it the
> Monte Carlo engine and Actual's ported tests) and the **splits** half of **F8**. Tags stay. The two
> late checklist items (§4) and the Settings → What's new switch went too: the What's new card
> already shows each line once and dismisses for good. A YNAB "Split (1/n)" row now imports as one
> transaction per part. Fixes made at the same time: changing a debt's interest terms re-anchors it
> at today's live balance first (no interest charged backwards), YNAB debts start their interest
> from the import month (YNAB's register already holds every interest charge), changing a budget's
> standing amount keeps earlier months at the limit they had, and a bank row that replaces a planned
> row keeps that row's tags. The rule editor and YNAB screens load only when opened. The iOS code
> still reads and merges `splits` and `forecast` (it was not changed here, for want of a Swift
> toolchain); nothing on the web writes them any more, and the merge rules keep both platforms in
> step. The sections below describe the original plan; F3, F4, F6 and splits are not in the app.

Actual Budget (github.com/actualbudget/actual, MIT, "Copyright James Long") has several features The
Income Tracker lacks. This plan says which ones we take, how each fits the app as it is today, how
people find them without the app getting heavier, and how we test them. It builds on the
plans-and-actuals model (`docs/PLANNED_VS_ACTUAL.md`): every feature below must respect "a row is a
plan or something that happened, and only things that happened move money".

## 1. What we are taking, and what we are not

| #   | Feature                                                 | Where it lives in Actual                                                     | How we take it                                                                                    |
| --- | ------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| F1  | CAMT.053 statement import                               | `loot-core/src/server/transactions/import/xmlcamt2json.ts`                   | Port the parser; use the browser's `DOMParser` instead of `xml2js`.                               |
| F2  | Category budgets (a monthly limit per expense category) | `loot-core/src/server/budget/tracking.ts`                                    | The idea only. Actual's version sits on its spreadsheet engine.                                   |
| F3  | Crossover date (investments cover spending)             | `reports/reports/Crossover.tsx`                                              | The idea; built on our own net-worth outlook.                                                     |
| F4  | Age of money                                            | `reports/reports/AgeOfMoney.tsx`                                             | The idea (first in, first out over dated rows).                                                   |
| F5  | Richer rules (conditions and actions)                   | `loot-core/src/server/rules/{condition,action,rule}.ts`                      | Port the matching operators; keep our rule records and precedence.                                |
| F6  | Monte Carlo retirement forecast                         | `reports/reports/monte-carlo/monteCarloSimulation.ts` (+ historical returns) | Port the engine nearly as-is; new UI in our style.                                                |
| F7  | YNAB import                                             | `loot-core/src/server/importers/ynab5.ts` (reference)                        | Build `YNAB_IMPORT_SPEC.md` (CSV export), borrowing Actual's transfer and split handling. |
| F8  | Split transactions and tags                             | Actual transactions, `server/tags`                                           | The idea; additive fields on our entries.                                                         |

Not taken: Actual's CRDT sync (we have Sync v2), its dashboard framework (we have ours), Sankey and
spending reports (Money flow and Spending pace cover them), bank-sync providers (feeds cover them),
Actual's undo (we have ours) and its UI kit (ours has its own look).

**Licence.** Both projects are MIT. Any file ported from Actual keeps a header comment naming the
source file, and `THIRD_PARTY_NOTICES.md` carries Actual's copyright and licence text.

## 2. Principles

These apply to every feature and are checked in review.

1. **Nothing changes for someone who does nothing.** Every new field is optional. A ledger with none
   of them renders exactly as today: same totals, same balances, same layout. New things appear
   because the person's own data makes them useful, or because they chose them.
2. **One home per feature.** Each feature extends a page that already exists. Only the Monte Carlo
   forecast gets a page, and it is a _tool_: off the sidebar until chosen or suggested.
3. **The app's voice.** Plain sentences, British spelling in the UK and American in the US (through
   `t()` and region copy), amounts with `FinancialText`-style tabular figures, estimates labelled as
   estimates, no jargon without a glossary entry.
4. **The app's look.** Only the tokens in `src/styles.css` (`--surface`, `--ink`, `--mint`, `--red`,
   `--amber`, `--line`, the radii and shadows) and the frame from `src/frame.css`. Quiet at rest,
   detail on hover or focus (the ledger rows' rule). Charts are inline SVG like the existing widgets;
   no chart library. Every colour pairing passes in light, dark and every frame colour.
5. **Plans are not facts.** Budgets, forecasts and age of money count planned rows the way the
   budget does (Left this month) but say so where it matters ("£40 of this is planned").
6. **Local first.** Parsing, simulation and matching run in the browser. Nothing new is uploaded.
7. **Privacy mode hides it.** Every new amount goes through the masked formatter.
8. **Works on a phone.** Each feature is checked in the `mobile-chrome` Playwright project and the
   native-style mobile shell.

## 3. Feature specifications

### F1. CAMT.053 import

_Who it is for:_ banks in Ireland and the EU export ISO 20022 CAMT.053 XML. The app supports Ireland
and EUR already, but only takes CSV, OFX, QIF and PDF.

- **Logic.** `src/camt.ts`: `isCamt(text, fileName)` and `parseCamt(text)` return the same
  `ParsedStatementRow` shape the OFX parser returns, so the import review needs nothing new. Handles
  `Ntry` with `NtryDtls/TxDtls` (one row per `TxDtls` when a booking is batched), `CdtDbtInd` for
  sign, `BookgDt`/`ValDt` (`Dt` or `DtTm`), payee from `RltdPties` (`Cdtr`/`Dbtr` `Nm`) falling back
  to `RmtInf/Ustrd` and `AddtlNtryInf`, and skips `Sts` = `PDNG`/`INFO` entries (pending is not
  money that moved). Accepts namespaced and un-namespaced XML.
- **Integration.** `importer.ts` routes to it by content (`<BkToCstmrStmt`) or `.xml` extension,
  before CSV detection. The file picker's `accept` gains `.xml`. Import copy lists CAMT.
- **UI.** None beyond the format list. The landing page and bank guides mention it for Irish banks.
- **Tests.** `tests/camt.spec.ts`: credit and debit, batched entry splits into its details, pending
  skipped, namespaced and bare XML, DtTm dates, missing payee falls back to remittance text, garbage
  XML gives a clear error. One e2e: drop a `.xml` file, rows reach the review.

### F2. Category budgets

_Who it is for:_ anyone who wants "£400 on groceries" to mean something. Today expense categories
are folders with totals but no limit.

- **Data.** `LedgerState.categoryBudgets?: CategoryBudget[]`, synced as a per-entity collection:
  `{ id, category, amount, rollover?: boolean, createdAt, updatedAt }`. `amount` applies to every
  month from the month it was set; `overrides?: Record<monthKey, number>` changes one month. A
  budget keyed by category name follows a rename (the rename code updates it).
- **Logic.** `src/categoryBudgets.ts`: `budgetForMonth(budgets, category, monthKey)`,
  `categoryBudgetStatus(month, budget)` → `{ limit, spent, planned, remaining, carried, tone }`
  where `spent` is actual rows, `planned` is planned rows, tone is `good` under 85%, `warning` up to
  100%, `danger` over. With `rollover`, last month's unspent (or overspend) carries in, capped at
  12 months back. A budget counts exactly what its ledger folder counts (debt payments included if
  the person filed them there), so "£320 of £400" never disagrees with the folder total. Months the
  ledger never held do not carry anything in.
- **UI.** On a ledger category folder header: a thin progress line under the total, coloured by
  thread colour, with the planned part hatched. The total reads "£320 of £400". At rest nothing else;
  on hover/focus the folder header shows "Budget" (set or edit). Setting a budget is a small popover:
  amount, "Carry what's left into next month", Save / Remove. Over budget: the remainder turns red;
  no banners. On phones (no hover) the button for an unset budget appears once the folder name is
  tapped, so long names keep their room, and the "left" figure sits under the rail.
- **Dashboard.** A "Budgets" widget: categories with a budget, sorted by how close they are, with
  "On track" summary. Suggested by `widgetRecs` once one budget exists.
- **Signals.** `budgetSignals` adds "Groceries is over budget" (danger) and, in the month being
  lived, "Groceries is running ahead: 85% spent with 20 days to go" (warning). They join Detected
  anomalies; ids carry the month so a dismissal does not silence next month.
- **Tests.** `tests/categoryBudgets.spec.ts`: limit per month, override for one month, rollover
  carries unspent and overspend, planned counted separately, missing months carry nothing,
  rename follows, sync merge of two devices editing different budgets, normalize drops malformed
  entries. E2E: set a budget from a folder, see the progress, privacy mode masks it, mobile.

### F3. Crossover date

_Who it is for:_ people with investments or pensions who want to know when the money they have
could pay for the life they have.

- **Logic.** `src/crossover.ts`: from the same inputs as `buildNetWorthOutlook` (investable assets,
  contributions, expected return), project month by month; the crossover month is the first where
  `investable × withdrawalRate / 12 ≥ recurring monthly expenses`. Withdrawal rate defaults to 4%
  (editable, 2–6%), labelled as a rule of thumb. Returns `null` beyond 60 years. Pensions count only
  from their access age (UK 57, US 59½) unless the person says otherwise.
- **UI.** A "Crossover" dashboard widget: the date and age if known, a two-line SVG chart (monthly
  spending vs what the investments could pay), and the main lever ("£200 more a month brings it
  forward 3 years"). Lives on the Dashboard; also a section on the Forecast tool (F6).
- **Tests.** `tests/crossover.spec.ts`: already crossed, never crosses, contributions bring it
  forward, higher spending pushes it back, pension access age respected, zero-return edge case.

### F4. Age of money

_Who it is for:_ people coming from YNAB, and anyone who wants a sense of how far ahead of their
bills they are.

- **Logic.** `src/ageOfMoney.ts`: walk actual (not planned) dated rows oldest first, put each income
  into a first-in-first-out queue, take each expense out of the queue, and record how many days old
  the money spent was. Age of money is the average over the last 10 outflows (YNAB's definition).
  Transfers between the person's own accounts are skipped. `null` until there are 30 days of data.
- **UI.** A small "Age of money" widget (number of days, a sparkline of the last six months, one
  sentence of meaning) and a glossary entry. Suggested after two months of data.
- **Tests.** `tests/ageOfMoney.spec.ts`: simple FIFO, spending more than received, transfers
  ignored, planned rows ignored, not enough data.

### F5. Richer rules

_Who it is for:_ people whose bank text is messy ("CARD PAYMENT TO TESCO STORES 3297") or who want
"anything over £500 from Amazon is Household".

- **Data.** `CategoryRule` gains optional `conditions?: RuleCondition[]`, `match?: "all" | "any"`,
  and actions `rename?: string`, `accountId?: string`. A condition is
  `{ field: "name" | "amount" | "account" | "day", op, value }` with ops ported from Actual:
  `contains`, `is`, `startsWith`, `endsWith`, `oneOf`, `matches` (regex, validated), `gt`, `lt`,
  `between`, `isApprox` (±7.5% like Actual). `pattern` stays, and is kept equal to the first
  `contains`/`is` name condition, so older clients (the iOS app) still apply a sensible version.
- **Logic.** `src/ruleConditions.ts`: `ruleMatches(rule, row)` and `applyRules(rules, row)`. Order:
  the user's own choice (`categorySource: "user"`) is never touched; then rules with conditions, most
  specific first; then plain pattern rules as today; then AI. Existing rules behave identically.
- **UI.** Settings → Rules keeps its list. "Edit" on a rule opens a sentence-style editor: "When
  **name contains** `tesco` and **amount is over** `£50`, set category to **Groceries**". Advanced
  parts are behind "Add a condition". The import review's "Always do this" stays one click and makes
  a plain rule; "More options" opens the editor prefilled.
- **Tests.** `tests/ruleConditions.spec.ts`: every operator, all/any, precedence over plain rules,
  user category untouched, invalid regex rejected, `pattern` kept in sync for old clients, sync merge
  keeps edits on both sides.
- **As built.** `src/ruleConditions.ts` (operators, order, validation, sentences), `src/ruleApply.ts`
  (save, count, sweep earlier entries nobody sorted by hand) and `src/RuleEditor.tsx`. Two changes
  from the spec: there is no `accountId` action, because an import's account is chosen for the whole
  statement in the review (account _conditions_ are applied when it is chosen, by
  `reapplyAccountRules`); and the import review has no "Always do this" button on this branch, so
  the editor opens from Settings → Category rules (New rule, or the pencil on any rule). Import
  learning never replaces a rule with conditions, and a row such a rule decided teaches nothing.

### F6. Monte Carlo forecast (new tool)

_Who it is for:_ people with pensions, ISAs, 401(k)s or investments asking "will it last?". The
net-worth outlook gives one line; this gives the spread.

- **Logic.** Port `monteCarloSimulation.ts` and `monteCarloHistoricalReturns.ts` into
  `src/monteCarlo/` with a source header. Replace the one Actual import (`MAX_SAFE_NUMBER`). Our
  amounts are decimal; convert at the boundary (`× 100`, round) so the engine's integer maths is
  untouched. `src/monteCarlo/fromLedger.ts` builds the inputs from accounts: one pot per investment,
  pension and tax-advantaged account (access age by type and country), contributions from
  `monthlyContribution` and employer money, spending from recurring expenses, State Pension / Social
  Security as an income stream the person can edit. Runs in a Web Worker so the page never freezes;
  1,000 runs by default.
- **UI.** A new tool, **Forecast** (`/forecast`), added to `TOOL_VIEWS`. Top: one sentence ("In 9 of
  10 futures your money lasts past 95"), a fan chart (10th, 50th and 90th percentile balances) in
  mint with soft bands, retirement age marked. Below, three cards: _When you stop work_ (age,
  spending), _What you hold_ (pots from Accounts, read-only with a link), _Assumptions_ (return
  preset, inflation, runs). The crossover date sits under the chart. Everything advanced (historical
  block bootstrap, tax bands, withdrawal rules) is behind "More assumptions".
- **As built.** `src/monteCarlo/simulation.ts` (the engine, with Actual's 150 tests passing in
  `tests/monteCarloActual.spec.ts`), `settings.ts` (saved answers, kept apart so loading a ledger
  never loads the engine), `fromLedger.ts`, `forecast.worker.ts` and `useForecast.ts`;
  `src/ForecastView.tsx` is the page. Defaults: State Pension £12,548 from 67 in the UK (2026/27 full
  rate), Social Security 0 in the US until typed; pensions open at 57, LISA at 60, US retirement
  accounts at 60 (59½ rounded); pensions taxed 15% on the way out. Withdrawal rules and tax bands are
  not offered yet; "More assumptions" switches to historical returns. Forecast is never pinned
  automatically, even for someone with data on a new device.
- **Discovery.** Suggested in "More tools" once a pension, retirement or investment account exists;
  the Retirement widget gets a "See the range" link.
- **Tests.** `tests/monteCarlo.spec.ts` (seeded random): deterministic result for a fixed seed,
  zero-volatility run equals the straight-line projection, access age respected, contributions stop
  at retirement, inputs from a sample UK and US ledger. Port Actual's `monteCarloSimulation.test.ts`
  cases that apply. E2E: open the tool, change retirement age, result updates, mobile.

### F7. YNAB import

_Who it is for:_ people switching from YNAB, the most common budgeting app our visitors already use.

- **Build `YNAB_IMPORT_SPEC.md` as written**, with two additions from Actual's importer:
  transfers ("Transfer : Savings" payees) link both accounts using the transfer model from
  `PLANNED_VS_ACTUAL.md` §5, and split rows ("Split (1/3)" memos) become one entry with splits (F8).
- **Tests.** `tests/ynab.spec.ts` as listed in the spec, plus transfers and splits. E2E: drop both
  files, review, apply.
- **As built.** See the note at the top of `YNAB_IMPORT_SPEC.md`.

### F8. Split transactions and tags

_Who it is for:_ one Amazon order across three categories; anyone who wants "#holiday" across
categories and months.

- **Data.** `ExpenseEntry.splits?: { id, category, amount, note? }[]` (sum must equal `amount`;
  the parent keeps its amount, so old clients still total correctly). `tags?: string[]` on incomes
  and expenses, also parsed from `#words` in a name or note the way Actual does.
- **Logic.** Category totals (`buildExpenseGroups`, `buildCategoryRows`, budgets, Money flow) use
  the splits when present. `tagTotals(months, tag)` for search and the tag view.
- **UI.** Row menu → "Split" opens an inline editor under the row (amount left to assign shown as
  you type). A split row shows a small fork icon and its parts on expand. Tags are chips after the
  name; the ledger search understands `#holiday`; a tag filter shows totals across months.
- **Tests.** Split sums enforced, category totals use splits, budgets use splits, sync merge, CSV
  export columns appended at the end, tags parsed from names, search by tag.
- **As built.** `src/splits.ts` and `src/SplitEditor.tsx`. A split row stays in its folder (moving
  to its first part's if its own category is not a part) and every category total counts parts:
  `buildExpenseGroups` gives each folder its share and lists parts from rows elsewhere as
  "part of a split in …" lines, so ledger folders, budgets, the Dashboard and Money flow agree.
  The editor opens from the top of the row menu (right-click) or the row's split badge. Changing a
  split row's amount undoes the split. Tags come from "#words" in a name and from `tags` (set by
  imports); chips show only tags not already in the name. The ledger search takes "#tag" and shows
  its total across months.

## 4. Onboarding

### New people

The setup wizard (`Onboarding.tsx`) does not get longer. New features arrive through the surfaces
that already exist:

- **Getting-started checklist.** After the current items, two late items appear only once they make
  sense: "Set a budget for your biggest category" (after a month with spending) and "See the range
  of your retirement" (after a retirement account). Each ticks itself from data.
- **Widget suggestions** (`widgetRecs.ts`): Budgets once a budget exists; Age of money after two
  months; Crossover once investments exist.
- **Tool suggestions** ("More tools"): Forecast when a pension, retirement or investment account
  exists.
- **Tutorial chapters** (`GuidedTour.tsx` `CHAPTERS`): one chapter on the Ledger for budgets and
  splits, one for the Forecast tool.
- **Sample data** (`sampleData.ts`, `demoData.ts`): two budgets (one near its limit), one split, a
  `#holiday` tag, a CAMT-imported batch name, so "See it with sample data" shows them working.

### Existing people

- **One "What's new" card**, on the Dashboard, once: at most three lines, each with a "Show me" that
  deep-links and spotlights the thing (reusing the tour's spotlight). Dismiss hides it for good on
  this device. Never a modal, never on first run for new people (they get the checklist instead).
- Each line appears only if it applies: "Budgets" for anyone with expense categories; "Forecast" for
  anyone with a retirement or investment account; "CAMT import" only for IE and EUR ledgers.
- `src/features.ts` is the registry: `{ id, since, appliesTo(state), whatsNew, checklist?, tool? }`.
  The card, checklist and suggestions all read it, so adding a feature is one entry.
- **As built.** `src/features.ts` (registry, device markers), `src/WhatsNewCard.tsx`,
  `src/WhatsNewSetting.tsx`. A device counts as an existing user when it first opens the app with
  data already there (`it_first_seen`); the dev `?sample=` never marks it. The card waits while
  widget suggestions show, so there is one new prompt at a time. Show me spotlights with a short
  mint ring rather than the tour overlay. Sample data has two budgets sized from last month; the
  split and tag arrive with F8.

## 5. Avoiding overwhelm

- **Progressive disclosure by data.** A feature's surface shows only when the person's data gives it
  something to say (no budget widget without budgets; no Forecast without investments).
- **At most one new prompt at a time.** The registry orders prompts; the Dashboard shows the first
  unseen one that applies. Suggestions already have a per-device dismissed list.
- **Quiet by default.** Budget progress is a 2px line; the budget control shows on hover/focus; rule
  conditions hide behind "Add a condition"; forecast assumptions behind "More assumptions".
- **Hideable.** Forecast is a tool (hide or pin from the sidebar). New widgets come and go through
  Customise. Settings → _Show what's new_ turns the card off.
- **No new vocabulary without a definition.** Glossary entries for Budget, Carry over, Crossover,
  Age of money, Percentile, Split, Tag.

## 6. Integrating with what already works

- **Ledger schema.** All fields are optional, so no migration and no `schemaVersion` bump.
  `normalizeStateFields` cleans each new field (drop malformed budgets, clamp amounts, dedupe tags,
  drop splits that do not sum).
- **Sync.** `categoryBudgets` joins `COLLECTION_KEYS` in `src/sync/merge.ts` (per-entity merge).
  `splits` and `tags` are entry fields and merge field by field already; `["amount", "splits"]`
  joins `TRANSACTION_GROUPS` so a split and its total never mix between devices.
- **iOS.** `ios/.../UnknownFields.swift` copies unknown root keys and entity keys back before a push,
  so the iPhone app never erases them. It will not show them yet. Follow-up: iOS parity (budgets on
  category headers, split display). Confirm with a LinuxTests case that `categoryBudgets`, `splits`
  and `tags` survive a round trip.
  **As built (step 10):** the Swift merge (`LedgerMerge.swift`) matches the web for budgets (by
  id, overrides by month), `["amount", "scheduledPayment", "splits"]` and `forecast`, checked by the
  shared merge fixtures, which now include budgets, splits, tags and forecast edits. The Swift models
  read and write `splits`, `tags`, `categoryBudgets` and rule `conditions`/`match`/`rename`, and a
  rule with conditions but no plain pattern is no longer dropped (before, an iPhone save would have
  deleted it). `Engine/ActualFeatures.swift` ports split totals, tags, budget status and rule
  conditions; the importer applies rules with conditions first and its learning leaves them alone.
  The ledger shows a budget bar under each budgeted category, split-aware category totals, a split
  icon and tags. `ios/LinuxTests/run.sh` now runs `ActualFeaturesTests.swift` too. Not on iOS yet:
  setting budgets, editing splits or rules, the Forecast tool and YNAB import (all web-only);
  a rule's rename; and planned rows count as spent in iOS budgets, because this build does not read
  the plan flag.
- **Imports.** CSV, OFX, QIF and PDF paths do not change; CAMT and YNAB are new branches before
  them. The dedupe and plan-pairing rules apply to the new formats unchanged.
- **Rules.** Plain rules keep matching exactly as before (a test pins this on a ledger of real-world
  rules). New rule kinds only run when a rule has conditions.
- **Exports.** JSON export carries everything already. CSV export appends `Tags` and `Split` columns
  at the end so re-import of old files and spreadsheets built on the old columns keep working.
- **Undo.** Setting or removing a budget, splitting, and editing a rule go through the existing undo
  toast.
- **Analytics.** Events: `budget_set`, `budget_removed`, `rule_conditions_saved`, `forecast_opened`,
  `forecast_changed`, `import_camt`, `import_ynab`, `split_saved`, `tag_added`, `whats_new_shown`,
  `whats_new_clicked`. No amounts or names in properties.
- **Performance.** Budget status is computed per visible month only. Monte Carlo runs in a worker
  and is cancelled when inputs change.

## 7. Tests

- **Logic** (Playwright tests importing modules, like `tests/plannedActual.spec.ts`), one spec per
  feature as listed above, added to `npm run test:calc`.
- **Regression.** The existing suites must pass unchanged: `finance`, `plannedActual`, `allocate`,
  `subscriptions`, `widgets`, `dashboard-*`, `ledgerlite`, sync tests (`npm run test:sync`).
- **Merge.** A sync merge test per new collection or field group.
- **E2E** per feature in both projects (`chromium`, `mobile-chrome`), plus privacy mode and dark
  theme checks for each new UI.
- **No change for idle ledgers.** A test loads the sample ledgers and a ledger with none of the new
  fields, and checks totals, balances and the dashboard layout are identical before and after.
- `npx tsc --noEmit` and `npm run build` (which runs the SEO checks) pass.

## 8. Order of work

Each phase ships on its own and leaves the app working.

1. **Foundations:** this plan and `THIRD_PARTY_NOTICES.md`. _Done._ (`src/features.ts` moves to
   step 7, where the What's new card first needs it.)
2. **F1 CAMT import.** _Done:_ `src/camt.ts`, `tests/camt.spec.ts`.
3. **F2 Category budgets** (logic, ledger UI, widget, signal, sync). _Done:_
   `src/categoryBudgets.ts`, `src/CategoryBudgetPopover.tsx`, `tests/categoryBudgets*.spec.ts`.
4. **F3 Crossover and F4 Age of money** (logic and widgets). _Done:_ `src/crossover.ts`,
   `src/ageOfMoney.ts`, `src/CrossoverWidget.tsx`, `src/AgeOfMoneyWidget.tsx`,
   `tests/crossoverAgeOfMoney.spec.ts`. Glossary entries added.
5. **F5 Richer rules.**
6. **F6 Forecast tool** (engine port, worker, page).
7. **What's new card** (with the `src/features.ts` registry), checklist items, tutorial chapters,
   sample data (budgets, a split, a tag).
8. **F8 Splits and tags.**
9. **F7 YNAB import** (needs F8 for splits).
10. **iOS parity** (separate work, Swift).

## 9. Things easy to miss

- **Region copy:** "Budget" is the same word in both; "Carry over" vs "Roll over" (US). Pension
  access ages and State Pension vs Social Security differ.
- **Currency:** CAMT carries a currency per entry; warn when it differs from the ledger's.
- **Months with plans only:** budgets for future months show planned spending against the limit,
  which is a feature ("you have planned £380 of £400").
- **Category rename and merge** must carry budgets; deleting the last expense in a category keeps the
  budget (the category still exists for the budget).
- **The landing page and bank guides** can mention CAMT for Irish banks, budgets and the forecast;
  check prerender and SEO tests after copy changes.
- **Accessibility:** progress lines have text equivalents ("£320 of £400 spent, 80%"); the fan chart
  has a table fallback; popovers trap focus and return it.
- **Command palette** gets "Set a budget", "Open Forecast", "Find tag".
- **Docs:** README sections for each feature; `docs/COUNTRIES.md` for the region bits.
