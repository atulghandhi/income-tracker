import { FinancialGlossary } from "./FinancialGlossary";
import { TutorialOverlay } from "./GuidedTour";
import { DashboardExportControls } from "./DashboardExportControls";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Analytics } from "@vercel/analytics/react";
import { applyFrame, readStoredGrain, readStoredHue, storeFrame } from "./frame";
import LandingPage from "./LandingPage";
import FramePicker from "./FramePicker";
import CommandPalette, { type PaletteItem } from "./CommandPalette";
import TransactionPeek, { type PeekTarget } from "./TransactionPeek";
import { isApple, matchShortcut, SHORTCUTS } from "./shortcuts";
import { hashRequestsHandoff, takeHandoffFile } from "./handoff";
import Onboarding, { type OnboardingResult } from "./Onboarding";
import type { CSSProperties, Dispatch, DragEvent, FormEvent, KeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode, Ref, SetStateAction } from "react";
import {
  Clock3,
  AlertCircle,
  Calculator,
  ChartSpline,
  Split,
  Hash,
  Landmark,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ClipboardPaste,
  Cloud,
  Coins,
  CreditCard,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  FileJson,
  FolderPlus,
  Gauge,
  GraduationCap,
  Info,
  LayoutDashboard,
  LineChart,
  LogIn,
  LogOut,
  Moon,
  PenLine,
  PiggyBank,
  Plus,
  ReceiptText,
  Repeat,
  TrendingUp,
  RotateCcw,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Trash2,
  Menu,
  X,
  Upload,
  WalletCards,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  CalendarDays,
  Tag,
  PanelRight,
} from "lucide-react";
import {
  isDebtClass,
  buildCsvExport,
  buildFinancialSignals,
  buildMonthlyFlowPoints,
  buildNetWorthOutlook,
  calculateAssetSummary,
  calculateHealthScore,
  calculateDebtSummary,
  calculateNetWorthSummary,
  calculateProjection,
  clampDueDay,
  clampPercent,
  clampWholeNumber,
  colors,
  createId,
  createInitialState,
  currencyOptions,
  DEFAULT_INVESTMENT_RETURN,
  formatMonth,
  getCurrencyFormatter,
  getPreciseCurrencyFormatter,
  getCurrencySymbol,
  getMonthKey,
  isValidMonthKey,
  deriveLiveAccounts,
  estimateDebtPayoff,
  recurringAccountTransfersByAccount,
  runGoalSequence,
  seedMonthFromPrevious,
  shiftMonth,
} from "./finance";
import { INCOME_SORT_OPTIONS, isIncomeSortMode, moveEntry, orderIncomes, type IncomeSortMode } from "./ledgerOrder";
import { buildRulePattern, canonicalizeMerchant, descriptionMatchesPattern, isPlainRule, isTransferDescription, normalizeMerchant, parseBankText, reapplyAccountRules, ruleRowFor, sortImportRows, type CsvImportResult, type CsvImportRow } from "./importer";
import { buildMerchantMemory } from "./merchantMemory";
import { extractPdfPages } from "./pdfExtract";
import { PDF_SUPPORTED_BANKS, PdfImportError, looksLikePdf, parsePdfStatementWithDetection, type PdfPageText } from "./pdfImporter";
import { countSameName, findRuleTargeting, renameEverywhere, type NameKind } from "./nameRules";
import { parseQuickAdd } from "./quickAdd";
import {
  countedFlowFor,
  defaultAccountId,
  distinctAccountColors,
  entryDate,
  guessAccountId,
  isoToday,
  nextAccountColor,
  nextAccountId,
  pickAccountColor,
  uncountedReason,
  type UncountedReason,
} from "./accountFlow";
import { goalPlanInputs } from "./accountLinks";
import { matchDebtPaymentRows, skipScheduledPayment } from "./debtSync";
import { applyRecurringFlag } from "./recurrence";
import { duePlans, markPlansPaid, paidPatch } from "./plans";
import { DuePlansCard, PlanSettingsPanel } from "./PlansPanels";
import { checkTransferRow, linkTransferRows, replacedTransferEntry, transferAccountChoices, transferLeg, transferShape } from "./transferLinks";
import { findLedgerDuplicates, keepDuplicateGroupApart, keepRowApart, matchLedgerEntries, mergeDuplicateGroup, removeEntries, replacedEntryFor, type DuplicateGroup } from "./dedupe";
import {
  deleteSubscription,
  detectSubscriptions,
  markSubscriptionCancelled,
  reactivateSubscription,
  restoreDeletedSubscriptions,
  confirmSubscription,
  setSubscriptionKind,
  setSubscriptionRecurring,
  setSubscriptionTolerance,
  type Subscription,
} from "./subscriptions";
import { aiCategorizeRows, applyAiSuggestions, isAiCategorizationAvailable } from "./aiCategorize";
import { bucketCount, identifyAnalytics, track } from "./analytics";
import { DebtRemindersPanel, InstallBanner, MonthlyReminderPanel, NewMonthNudge, NotifyOptInCard } from "./RetentionPanels";
import {
  INSTALL_DISMISSED_KEY,
  NUDGE_DISMISSED_KEY,
  isIosSafari,
  isStandalone,
  readBankSlug,
  recordVisit,
  shouldShowNewMonthNudge,
  STATEMENT_NOTIFIED_KEY,
  notificationsSupported,
  readStatementNotifyPref,
  showStatementNotification,
  statementNotificationDue,
  writeStatementNotifyPref,
  type StatementNotifyPref,
  writeBankSlug,
} from "./retention";

// The browser's install prompt event (not yet in lib.dom).
type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
import {
  BANK_FEED_SOURCE_NAME,
  completeBankConnection,
  consumeFeedCallbackCode,
  countStagedFeedRows,
  daysUntilConsentExpiry,
  disconnectBankConnection,
  fetchStagedFeedReview,
  isFeedBackendConfigured,
  isFeedsEnabled,
  listBankConnections,
  reconfirmBankConnection,
  resolveFeedRows,
  startBankConnection,
  syncFeedsNow,
  type BankConnection,
} from "./feeds";
import { GoalsView } from "./GoalsView";
import { clearSyncMeta, getDeviceId, loadLedgerState, loadSyncMeta, saveLedgerState, saveSyncMeta } from "./storage";
import { rebaseOnto, SyncEngine, type FirstSyncChoice } from "./sync/engine";
import {
  hasLocalData,
  ledgerSummary,
  normalizeState,
  syncLedgerLinks,
} from "./ledgerState";
import { SubscriptionsView, SubscriptionsWidget } from "./SubscriptionsView";
import {
  accountClassOptions,
  accountTypeOption,
  accountTypeOptions,
  accountTypeOptionsFor,
  countryOption,
  countryOptions,
  defaultContributionSource,
  defaultTaxTreatment,
  defaultTypeForClass,
  detectCountryFromBrowser,
  isLoanType,
  regionOf,
  supportsPlanDetails,
  textLocalizer,
  type RegionKey,
} from "./region";
import { buildPlanInputs, comparePlans } from "./allocate";
import { AllocateView, PayoffWidget } from "./AllocateView";
import { buildPlanSignals } from "./planSignals";
import { clearDismissedRecs, readDismissedRecs, recommendWidgets, writeDismissedRecs } from "./widgetRecs";
import {
  HIDEABLE_VIEWS,
  TOOL_VIEWS,
  canHide,
  initialPinned,
  isHideableView,
  isToolView,
  readNavTools,
  toolSuggestions,
  unseenSuggestionCount,
  withSidebarItem,
  writeNavTools,
  type NavToolsPrefs,
  type ToolView,
} from "./navTools";
import { APP_VIEWS, DEFAULT_VIEW, pathForView, titleForView, viewFromPath, type AppView } from "./routes";
import { chooseLandingRegion, initialCountry, isLandingPath, LANDING_COPY } from "./landingContent";
import { buildSampleLedger, sampleCountry } from "./sampleData";
import { WidgetGrid, type WidgetRenderer } from "./WidgetGrid";
import { INSIGHT_WIDGET_SPECS, InsightWidgetCard } from "./InsightWidgetCard";
import HealthPanel from "./HealthPanel";
import { AgeOfMoneyWidget } from "./AgeOfMoneyWidget";
import { ageOfMoney } from "./ageOfMoney";
import { CategoryBudgetPopover } from "./CategoryBudgetPopover";
import { RuleEditor } from "./RuleEditor";
import { SplitEditor } from "./SplitEditor";
import { allTags, expenseParts, hasTag, isSplit, normalizeTag, parseTags, tagTotals, validSplits } from "./splits";
import { ForecastView } from "./ForecastView";
import { WhatsNewCard } from "./WhatsNewCard";
import { YnabAccountsSection } from "./YnabAccountsSection";
import { YnabPlanDialog } from "./YnabPlanDialog";
import { applyYnabAccounts, detectYnabFile, parseYnabPlan, parseYnabRegister, type YnabAccountDraft, type YnabPlan } from "./ynab";
import { WhatsNewSetting } from "./WhatsNewSetting";
import {
  biggestCategory,
  featureChecklistItems,
  markFeaturesSeen,
  readFirstSeen,
  readForecastOpened,
  readSeenFeatures,
  readWhatsNewOff,
  whatsNewFeatures,
  writeForecastOpened,
  writeWhatsNewOff,
  type FeatureId,
} from "./features";
import { applyRuleToLedger, countRuleMatches, saveConditionRule, type RuleDraft } from "./ruleApply";
import { describeRuleConditions } from "./ruleConditions";
import { CrossoverWidget } from "./CrossoverWidget";
import { DEFAULT_WITHDRAWAL_RATE, crossoverLever, isInvestable, projectCrossover } from "./crossover";
import { budgetSignals, categoryBudgetStatus, findBudget, monthBudgetStatuses, removeCategoryBudget, renameBudgetCategory, setCategoryBudget, type BudgetEdit } from "./categoryBudgets";
import { buildCategoryRows, buildExpenseGroups, buildIncomeGroups, buildMonthlyBars, categoryColor, categoryEmoji } from "./ledgerGroups";
import { buildInsightsModel, visibleSignals } from "./insightsData";
import { normalizeInsightsState, setWidgetVariant } from "./insightsState";
import type { WidgetActions } from "./insightWidgets";
import { addWidget, availableWidgets, clearLayout, cycleWidgetSize, defaultLayout, hasStoredLayout, hiddenWidgets, loadLayout, starterLayout, moveWidget, moveWidgetBefore, removeWidget, resizeWidget, saveLayout, widgetDefinition, type LayoutPage, type PageLayout } from "./layout";
import {
  AccountPlanDetails,
  CreditScoreWidget,
  GoalsWidget,
  HousingWidget,
  LoanDetails,
  LoansWidget,
  MedicalWidget,
  PaycheckBreakdownWidget,
  RetirementWidget,
  TakeHomeEstimator,
  TakeHomeWidget,
} from "./RegionPanels";
import { computeTakeHome } from "./takeHome";
import {
  AnimatedCurrency,
  EmptyState,
  InfoHint,
  MetricCard,
  MoneyInput,
  NetWorthChart,
  NetWorthHorizonTabs,
  NumberInput,
  PanelTitle,
  ShowMoreList,
  blurOnEnter,
  focusNextFrame,
  formatDecimal,
  formatShortDate,
  handleDraftEnter,
  type NetWorthHorizon,
} from "./ui";
import {
  getCurrentSession,
  isSupabaseConfigured,
  ledgerTransport,
  subscribeLedgerChanges,
  sendPasswordReset,
  signInWithApple,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  updatePassword,
  signOut,
  submitFeedback,
  supabase,
  upsertUserProfile,
  type AuthSession,
  type FeedbackType,
} from "./supabase";
import type {
  SplitPart,
  Account,
  AccountClass,
  AccountType,
  AllocationSettings,
  CategoryRule,
  CountryCode,
  CurrencyCode,
  ExpenseEntry,
  FinancialSignal,
  GoalOutcome,
  GoalSequenceResult,
  GoalStatus,
  HealthScoreBreakdown,
  ImportBatch,
  ImportedTransactionMeta,
  ImportedTransactionRef,
  IncomeEntry,
  InsightsState,
  LedgerState,
  MonthBudget,
  MonthlyFlowPoint,
  NetWorthPoint,
  Projection,
  SavingsGoal,
  TransactionKind,
} from "./types";


// The day the "plans past their date" card was dismissed; it stays away for the rest of that day.
const DUE_PLANS_DISMISSED_KEY = "it_due_plans_dismissed";

type ProjectionView = "overview" | "category" | "month";

type ThemeMode = "light" | "dark";

const THEME_KEY = "it_theme";

function readStoredTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "dark" || stored === "light") return stored;
  } catch {
    // localStorage unavailable — fall through to the system preference.
  }
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

// Income column order is a per-device view preference, like the theme, so it
// lives in localStorage rather than in the synced ledger.
const INCOME_SORT_KEY = "it_income_sort";

function readStoredIncomeSort(): IncomeSortMode {
  try {
    const stored = localStorage.getItem(INCOME_SORT_KEY);
    if (isIncomeSortMode(stored)) return stored;
  } catch {
    // localStorage unavailable — fall back to the user's own order.
  }
  return "custom";
}

type TutorialStep = { heading: string; bullets: string[] };
type PageTutorial = { title: string; badge: string; steps: TutorialStep[] };

function capitalizeFirst(s: string) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

// Short, skimmable per-page walkthroughs, replayable anytime from the sidebar
// "Tutorial" button. They no longer auto-open on first visit — the setup wizard
// and the dashboard getting-started checklist cover first-run guidance instead.
const TUTORIALS_GB: Record<AppView, PageTutorial> = {
  ledger: {
    title: "Track a month in seconds",
    badge: "Ledger",
    steps: [
      {
        heading: "Add what comes in and goes out",
        bullets: [
          "Left column is income, right column is expenses.",
          "Type a name and an amount — totals update as you type.",
          "Use the arrows up top to move between months.",
        ],
      },
      {
        heading: "Organise it",
        bullets: [
          "Drag one expense onto another to group them into a category.",
          "Toggle the loop icon to mark an item recurring, so it counts every month.",
          "Use the search bar up top to filter rows fast.",
        ],
      },
      {
        heading: "See the picture",
        bullets: [
          "Your surplus (income minus expenses) updates live.",
          "Import a bank CSV to fill a whole month in one go.",
          "Rough estimates are fine — you still get useful insights.",
        ],
      },
    ],
  },
  dashboard: {
    title: "Your money at a glance",
    badge: "Dashboard",
    steps: [
      {
        heading: "",
        bullets: [
          "This month's snapshot and the money flow show where income came from and where it went — click a stream to see what is inside.",
          "The health score rates cash flow, debt and savings; spending pace and the savings rate say how the month is going against your target.",
          "Anomalies flag unusual spending worth a second look; dismiss any with the ×.",
          "Customise rearranges, resizes, adds and removes widgets, such as to-dos, notes, a spending calendar or where your pay goes. The layout is remembered on this device.",
        ],
      },
    ],
  },
  accounts: {
    title: "Your whole net worth",
    badge: "Accounts",
    steps: [
      {
        heading: "",
        bullets: [
          "Add savings, current and investment accounts as assets.",
          "Add credit cards, loans and overdrafts as debts.",
          "Net worth = assets minus debts, updated as you type.",
          "Set rates, limits and 0% intro periods to power the forecast.",
          "Open Plan details on a pension or retirement account for contributions, employer match and limits.",
        ],
      },
    ],
  },
  pay: {
    title: "From gross salary to take-home",
    badge: "Pay & tax",
    steps: [
      {
        heading: "",
        bullets: [
          "Enter your gross annual salary and how often you're paid.",
          "Pick your student loan plan; pension contributions set to come from pay on Accounts are deducted automatically.",
          "Income tax, National Insurance and student loan are worked out for the current tax year — an estimate, not a payslip.",
          "Use the net figure as this month's income with one click.",
        ],
      },
    ],
  },
  goals: {
    title: "Plan what you're saving for",
    badge: "Goals",
    steps: [
      {
        heading: "",
        bullets: [
          "Add a goal with a target amount and an optional deadline.",
          "Pick how it's funded: Fixed, Auto, or Fill from spare surplus.",
          "The timeline shows when each goal completes.",
          "Higher-priority goals are funded first.",
        ],
      },
    ],
  },
  allocate: {
    title: "Decide where spare money goes",
    badge: "Allocate",
    steps: [
      {
        heading: "",
        bullets: [
          "Type a one-off lump sum (a bonus, a refund) and check the spare-per-month figure from your ledger.",
          "Pick a priority: least interest (avalanche), quick wins (snowball), lower payments soonest, credit score recovery, a cash buffer or a tax bill first.",
          "Charts compare every strategy against paying minimums only: interest, debt-free date, payments and card utilisation.",
          "Choose where savings go too — highest safe rate, highest expected return, tax wrappers or your goals.",
          "Illustrations from your figures, not advice — free debt help is linked at the bottom.",
        ],
      },
    ],
  },
  forecast: {
    title: "Will your money last?",
    badge: "Forecast",
    steps: [
      {
        heading: "",
        bullets: [
          "Your pensions, ISAs and investments from Accounts are played out a thousand times, each with different returns and inflation.",
          "The headline says in how many of ten futures your money lasts to the age you choose. The shaded band is the middle 80% of futures; the line is a typical one.",
          "Change when you stop work, what you'll spend and your State Pension, and the answer updates.",
          "Pensions only open from 57, so the forecast won't draw on them before then.",
          "An estimate in today's money, not advice. Returns are assumptions; More assumptions lets you replay real market history instead.",
        ],
      },
    ],
  },
  subscriptions: {
    title: "Everything you pay for repeatedly",
    badge: "Subscriptions",
    steps: [
      {
        heading: "",
        bullets: [
          "Subscriptions, bills and renewals are detected from your ledger — nothing to set up.",
          "Each one shows what it costs per year; 4-weekly payments count 13 times, not 12.",
          "Price rises are flagged with the extra cost per year. Charges in another currency wobble with the exchange rate and are not flagged.",
          "Yearly renewals show their next date. Anything that stops being paid moves to Cancelled — or mark it cancelled yourself, and delete it from there.",
          "Open a row for its payment history, to widen the on-time window, or to say it is not a subscription.",
        ],
      },
    ],
  },
  settings: {
    title: "Data, privacy & rules",
    badge: "Settings",
    steps: [
      {
        heading: "",
        bullets: [
          "Export or import your whole vault as JSON or CSV.",
          "Transfer rules auto-skip money moved between your own accounts.",
          "Privacy mode hides amounts; switch country, currency or animations anytime.",
        ],
      },
    ],
  },
};

// The same walkthroughs for the US experience: American instruments, the gross-to-net estimate,
// medical tracking and month-first statements, in American English.
const TUTORIALS_US: Record<AppView, PageTutorial> = {
  ledger: {
    title: "Track a month in seconds",
    badge: "Ledger",
    steps: [
      {
        heading: "Add what comes in and goes out",
        bullets: [
          "Left column is income, right column is expenses.",
          "Type a name and an amount — totals update as you type.",
          "Enter your take-home pay as income; the Paycheck & tax page can work it out from your salary.",
          "Use the arrows up top to move between months.",
        ],
      },
      {
        heading: "Organize it",
        bullets: [
          "Drag one expense onto another to group them into a category — Housing, Utilities, Medical, Transportation.",
          "Toggle the loop icon to mark an item recurring, so it counts every month.",
          "Name medical bills clearly (doctor, pharmacy, dental) and they count toward your deductible automatically.",
        ],
      },
      {
        heading: "See the picture",
        bullets: [
          "Your surplus (income minus expenses) updates live.",
          "Import a CSV from Chase, Bank of America, Capital One or any bank — dates are read month-first.",
          "Rough estimates are fine — you still get useful insights.",
        ],
      },
    ],
  },
  dashboard: {
    title: "Your money at a glance",
    badge: "Dashboard",
    steps: [
      {
        heading: "",
        bullets: [
          "This month's snapshot and the money flow show where income came from and where it went — click a stream to see what is inside.",
          "Retirement & tax-advantaged accounts tracks 401(k), IRA and HSA contributions against this year's limits, plus your employer match.",
          "Where your paycheck goes charts the Paycheck & tax estimate; the credit estimate reads on the FICO and VantageScore scales.",
          "Anomalies flag unusual spending, an employer match left on the table, or an FSA about to expire; dismiss any with the ×.",
          "Customize rearranges, resizes, adds and removes widgets, such as to-dos, notes or a spending calendar. The layout is remembered on this device.",
        ],
      },
    ],
  },
  accounts: {
    title: "Your whole net worth",
    badge: "Accounts",
    steps: [
      {
        heading: "",
        bullets: [
          "Add checking, savings (HYSA, CD, money market), brokerage and retirement accounts as assets.",
          "Add credit cards, mortgages, auto loans and student loans as debts.",
          "Net worth = assets minus debts, updated as you type.",
          "Tap the i beside a type for a plain-English explanation — 401(k), Roth IRA, HSA, 529 and the rest.",
          "Open Plan details on a 401(k), IRA or HSA for contribution source, % of pay, employer match, tax treatment and annual limits.",
          "Open Loan details on a student loan to set federal vs private and the repayment plan; mortgages and auto loans take a remaining term.",
        ],
      },
    ],
  },
  pay: {
    title: "From gross salary to your paycheck",
    badge: "Paycheck & tax",
    steps: [
      {
        heading: "",
        bullets: [
          "Enter your gross annual salary, filing status, state and pay frequency.",
          "401(k), HSA and FSA contributions set to come from your paycheck on Accounts are deducted automatically; add your pre-tax health premium.",
          "Federal brackets, Social Security, Medicare and a state rate give the net paycheck — an estimate, not tax advice.",
          "Use the net figure as this month's income with one click.",
        ],
      },
    ],
  },
  goals: {
    title: "Plan what you're saving for",
    badge: "Goals",
    steps: [
      {
        heading: "",
        bullets: [
          "Add a goal with a target amount and an optional deadline.",
          "Pick how it's funded: Fixed, Auto, or Fill from spare surplus.",
          "Link a goal to a HYSA or brokerage account and its balance and contributions flow in automatically.",
          "The timeline shows when each goal completes; higher-priority goals are funded first.",
        ],
      },
    ],
  },
  allocate: {
    title: "Decide where spare money goes",
    badge: "Allocate",
    steps: [
      {
        heading: "",
        bullets: [
          "Type a one-off lump sum (a bonus, a tax refund) and check the spare-per-month figure from your ledger.",
          "Pick a priority: least interest (avalanche), quick wins (snowball), lower payments soonest, credit score recovery, a cash buffer or estimated taxes first.",
          "Charts compare every strategy against paying minimums only: interest, debt-free date, payments and card utilization.",
          "Choose where savings go too — highest safe APY, highest expected return, tax-advantaged accounts or your goals.",
          "Illustrations from your figures, not advice — free credit counseling is linked at the bottom.",
        ],
      },
    ],
  },
  forecast: {
    title: "Will your money last?",
    badge: "Forecast",
    steps: [
      {
        heading: "",
        bullets: [
          "Your pensions, 401(k)s, IRAs and investments from Accounts are played out a thousand times, each with different returns and inflation.",
          "The headline says in how many of ten futures your money lasts to the age you choose. The shaded band is the middle 80% of futures; the line is a typical one.",
          "Change when you stop work, what you'll spend and your Social Security, and the answer updates.",
          "401(k)s and IRAs only open from 59½, so the forecast won't draw on them before then.",
          "An estimate in today's money, not advice. Returns are assumptions; More assumptions lets you replay real market history instead.",
        ],
      },
    ],
  },
  subscriptions: {
    title: "Everything you pay for repeatedly",
    badge: "Subscriptions",
    steps: [
      {
        heading: "",
        bullets: [
          "Subscriptions, bills and renewals are detected from your ledger — nothing to set up.",
          "Each one shows what it costs per year; every-4-weeks payments count 13 times, not 12.",
          "Price increases are flagged with the extra cost per year. Charges in another currency move with the exchange rate and are not flagged.",
          "Annual renewals show their next date. Anything that stops being paid moves to Canceled — or mark it canceled yourself, and delete it from there.",
          "Open a row for its payment history, to widen the on-time window, or to say it is not a subscription.",
        ],
      },
    ],
  },
  settings: {
    title: "Data, privacy & rules",
    badge: "Settings",
    steps: [
      {
        heading: "",
        bullets: [
          "Export or import your whole vault as JSON or CSV.",
          "Transfer rules auto-skip money moved between your own accounts.",
          "Privacy mode hides amounts; switch country, currency or animations anytime.",
        ],
      },
    ],
  },
};

function tutorialsFor(region: RegionKey): Record<AppView, PageTutorial> {
  return region === "US" ? TUTORIALS_US : TUTORIALS_GB;
}

// Development only (never in a production build): the dev server starts a brand-new browser
// profile on a filled-in sample ledger for the detected country, so every screen can be tried
// without typing data in. ?sample=us / ?sample=uk force a country, ?sample=blank starts empty.
// Automated browsers (Playwright sets navigator.webdriver) start blank unless they ask.
const DEV_SAMPLE_PARAM = import.meta.env.DEV ? new URLSearchParams(window.location.search).get("sample") : null;
const DEV_SAMPLE_COUNTRY: CountryCode | null = import.meta.env.DEV ? sampleCountry(DEV_SAMPLE_PARAM) : null;
const DEV_AUTO_SAMPLE = import.meta.env.DEV && import.meta.env.VITE_DEV_SAMPLE !== "0" && DEV_SAMPLE_PARAM === null && !navigator.webdriver;

const TUTORIAL_SEEN_KEY = "tutorialSeenPages";
const ONBOARDING_KEY = "onboardingComplete";
const GETTING_STARTED_KEY = "gettingStartedDismissed";
// One-off announcement of PDF statement imports for people who were already using the app.
const PDF_NOTICE_KEY = "it_pdf_import_notice";
// The "Suggested for you" widget banner shows on a new user's first visit only, then
// retires for good; Customise still adds any widget. Existing users never see it again.
const WIDGET_RECS_SEEN_KEY = "it_widget_recs_seen";

function readFlag(key: string): boolean {
  try {
    return Boolean(localStorage.getItem(key));
  } catch {
    return false;
  }
}

function writeFlag(key: string) {
  try {
    localStorage.setItem(key, "1");
  } catch {
    // localStorage unavailable — the flag simply won't persist.
  }
}

function readSeenTutorials(): Set<AppView> {
  try {
    const raw = JSON.parse(localStorage.getItem(TUTORIAL_SEEN_KEY) ?? "[]");
    return new Set(Array.isArray(raw) ? (raw as AppView[]) : []);
  } catch {
    return new Set();
  }
}

type SaveState = "loading" | "saved" | "saving" | "offline" | "update";
type SyncConflict = { local: LedgerState; cloud: LedgerState };
type InsightChartView = "inflow-outflow" | "cash-flow" | "net-worth";
type ExpenseDropPreview =
  | { type: "reorder"; targetId: string; edge: "before" | "after" }
  | { type: "category"; category: string }
  | { type: "combine"; targetId: string }
  | null;
type ExpenseDropState = "before" | "after" | "combine";
type CategoryMenuState = { expenseId: string; x: number; y: number };
type RenamePrompt = { kind: NameKind; entryId: string; from: string; to: string; others: number; months: number };
type CategoryOption = { name: string; color: string; count: number; total: number };
type ImportReviewState = {
  fileName: string;
  rows: CsvImportRow[];
  errors: string[];
  totalRows: number;
  // Credit-card statements: amounts were auto-negated so charges count as
  // spending. canFlip is false for sources that can't re-parse (bank feeds).
  signInverted: boolean;
  canFlip: boolean;
  // Every row in one statement comes from one account; the user can change which.
  accountId?: string;
  // Where the rows came from, for the header ("PDF statement review") and analytics.
  format: ImportFormat;
  // Issuer read from a PDF's letterhead, when recognised.
  bank?: string;
  // A YNAB register: the accounts it brings, applied with the rows (ynab.ts). Each row carries its
  // own account, so the review's single account does not apply.
  ynab?: { accounts: YnabAccountDraft[] };
};
// What a review was parsed from. Text sources re-parse from the raw text when the
// sign-flip toggle is used; PDF sources re-parse from the extracted page text.
type ImportSource = { kind: "text"; text: string } | { kind: "pdf"; pages: PdfPageText[] };
type ImportFormat = "csv" | "ofx" | "qif" | "camt" | "pdf" | "paste" | "feed" | "ynab";
type LastImportAction = {
  batchId: string;
  fileName: string;
  importedRows: number;
};

type IncomeDraft = {
  source: string;
  amount: string;
};

type ExpenseDraft = {
  name: string;
  amount: string;
};

type AccountDraft = {
  name: string;
  accountClass: AccountClass;
  type: AccountType;
  balance: string;
  rate: string;
  promoRate: string;
  promoMonths: string;
  monthlyContribution: string;
  creditLimit: string;
  minimumPayment: string;
  dueDay: string;
};

// Account sub-types and their labels come from the user's country (region.ts): a UK user sees
// "Current account" and "Cash ISA", a US user "Checking account" and "401(k)".

const initialIncomeDraft: IncomeDraft = {
  source: "",
  amount: "",
};

const initialExpenseDraft: ExpenseDraft = {
  name: "",
  amount: "",
};

const initialAccountDraft: AccountDraft = {
  name: "",
  accountClass: "debt",
  type: "credit-card",
  balance: "",
  rate: "",
  promoRate: "",
  promoMonths: "",
  monthlyContribution: "",
  creditLimit: "",
  minimumPayment: "",
  dueDay: "",
};

function App() {
  // A deep link straight into an app page (/accounts) skips the marketing landing.
  const [showLanding, setShowLanding] = useState(() => !DEV_SAMPLE_COUNTRY && !viewFromPath(window.location.pathname) && !localStorage.getItem("hasSeenLanding"));
  // A brand-new ledger starts on the country the browser suggests; anything stored replaces it.
  const [budgetEditor, setBudgetEditor] = useState<{ category: string; x: number; y: number } | null>(null);
  // The rule editor (F5): an existing rule's id, or a new rule with an optional starting name.
  // The split editor (F8): which expense, and where to show it.
  // YNAB (F7): a Plan.csv waiting for its dialog, and what it taught for the register's review.
  const [ynabPlan, setYnabPlan] = useState<YnabPlan | null>(null);
  const [ynabCategories, setYnabCategories] = useState<string[]>([]);
  const ynabCardNamesRef = useRef<string[]>([]);
  const [splitEditor, setSplitEditor] = useState<{ expenseId: string; x: number; y: number } | null>(null);
  const [ruleEditor, setRuleEditor] = useState<{ ruleId?: string; initialName?: string; initialCategory?: string } | null>(null);
  const [ledger, setLedger] = useState<LedgerState>(() => createInitialState(initialCountry(window.location.pathname, detectCountryFromBrowser())));
  // Which homepage a first-time visitor sees: "/us/" or a US visitor on "/" gets the US copy.
  const [landingRegion] = useState(() => chooseLandingRegion(window.location.pathname));
  const [hydrated, setHydrated] = useState(false);
  // Arrived from a bank guide's drop zone with a statement file waiting (src/handoff.ts).
  const [handoffPending, setHandoffPending] = useState(() => hashRequestsHandoff(window.location.hash));
  const handoffImportedRef = useRef(false);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authWorking, setAuthWorking] = useState(false);
  const [cloudHydrated, setCloudHydrated] = useState(false);
  const authUserIdRef = useRef<string | null>(null);
  const [showSignInModal, setShowSignInModal] = useState(false);
  // Arrived from a password-reset email: ask for the new password.
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [showSyncNudge, setShowSyncNudge] = useState(false);
  const [syncConflict, setSyncConflict] = useState<SyncConflict | null>(null);
  const nudgeDismissedRef = useRef(false);
  const [saveState, setSaveState] = useState<SaveState>("loading");
  const [incomeDraft, setIncomeDraft] = useState<IncomeDraft>(initialIncomeDraft);
  const [expenseDraft, setExpenseDraft] = useState<ExpenseDraft>(initialExpenseDraft);
  const [accountDraft, setAccountDraft] = useState<AccountDraft>(initialAccountDraft);
  const [projectionView, setProjectionView] = useState<ProjectionView>("overview");
  const [insightChartView, setInsightChartView] = useState<InsightChartView>("inflow-outflow");
  const [netWorthHorizon, setNetWorthHorizon] = useState<NetWorthHorizon>(24);
  // Dashboard first: it matches the nav order and hosts the getting-started
  // checklist, so new users land on an overview instead of a data-entry screen.
  // The URL names the page (/ledger, /accounts, …) so a refresh stays put.
  const [activeView, setActiveViewState] = useState<AppView>(() => viewFromPath(window.location.pathname) ?? DEFAULT_VIEW);
  const [layoutEditing, setLayoutEditing] = useState<LayoutPage | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(readStoredTheme);
  const [frameHue, setFrameHue] = useState<number>(readStoredHue);
  const [frameGrain, setFrameGrain] = useState<number>(readStoredGrain);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [peek, setPeek] = useState<PeekTarget | null>(null);
  // Import moment: a statement dragged anywhere over the app, and the rows of a fresh import
  // arriving one after another. Runs once per import; Esc or a click settles it at once.
  const [fileDrag, setFileDrag] = useState(false);
  const [arrivingBatch, setArrivingBatch] = useState<string | null>(null);
  const peekOriginRef = useRef<HTMLElement | null>(null);
  // One-step undo for reversible changes. The ledger before the change is kept; the offer
  // lasts while its toast shows, and lapses the moment anything else changes the ledger, so
  // undoing never throws away a later edit.
  const [undoOffer, setUndoOffer] = useState<{ before: LedgerState; after: LedgerState | null; label: string; stamp: number } | null>(null);
  // Focus mode: the sidebar steps aside on wide screens. Remembered per device.
  const [focusMode, setFocusMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem("it_focus") === "1";
    } catch {
      return false;
    }
  });
  const [tutorialView, setTutorialView] = useState<AppView | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [checklistDismissed, setChecklistDismissed] = useState(() => readFlag(GETTING_STARTED_KEY));
  const [showPdfNotice, setShowPdfNotice] = useState(false);
  // Whether hydration found a saved ledger — the difference between a returning user and a new one.
  const storedLedgerRef = useRef(false);

  // Retention: remembered bank, the new-month nudge, and the install prompt.
  const [bankSlug, setBankSlugState] = useState(() => readBankSlug());
  const [nudgeDismissedMonth, setNudgeDismissedMonth] = useState<string | null>(() => {
    try {
      return localStorage.getItem(NUDGE_DISMISSED_KEY);
    } catch {
      return null;
    }
  });
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installDismissed, setInstallDismissed] = useState(() => readFlag(INSTALL_DISMISSED_KEY));
  const [visitCount] = useState(() => recordVisit());
  const [statementNotify, setStatementNotify] = useState<StatementNotifyPref>(() => readStatementNotifyPref());
  const [duePlansDismissed, setDuePlansDismissed] = useState<string | null>(() => {
    try {
      return localStorage.getItem(DUE_PLANS_DISMISSED_KEY);
    } catch {
      return null;
    }
  });

  function setBankSlug(slug: string) {
    setBankSlugState(slug);
    writeBankSlug(slug);
    if (slug) track("bank_selected", { bank: slug });
  }

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallEvent(null);
      track("app_installed");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  // Motion is on for everyone, except people who have asked their system to reduce it.
  const [animationsEnabled, setAnimationsEnabled] = useState(() => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!query) return;
    const onChange = () => setAnimationsEnabled(!query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  const [query, setQuery] = useState("");
  // Starts empty so nothing flashes on load — the toast effect ignores empty values.
  const [toast, setToast] = useState("");
  // Brief pill naming the account a transaction now belongs to, in that account's colour.
  const [accountToast, setAccountToast] = useState<{ name: string; color: string; stamp: number; note?: string } | null>(null);
  const [draggingExpenseId, setDraggingExpenseId] = useState<string | null>(null);
  const [groupingSourceId, setGroupingSourceId] = useState<string | null>(null);
  const [dropPreview, setDropPreview] = useState<ExpenseDropPreview>(null);
  const [incomeSort, setIncomeSort] = useState<IncomeSortMode>(readStoredIncomeSort);
  const [draggingIncomeId, setDraggingIncomeId] = useState<string | null>(null);
  const [incomeDropPreview, setIncomeDropPreview] = useState<ExpenseDropPreview>(null);
  const [categoryMenu, setCategoryMenu] = useState<CategoryMenuState | null>(null);
  const [renamePrompt, setRenamePrompt] = useState<RenamePrompt | null>(null);
  const [importReview, setImportReview] = useState<ImportReviewState | null>(null);
  const [lastImportAction, setLastImportAction] = useState<LastImportAction | null>(null);
  const [quickAddInput, setQuickAddInput] = useState("");
  const [seededBannerDismissed, setSeededBannerDismissed] = useState<Set<string>>(() => new Set());
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);
  const toastFirstRenderRef = useRef(true);
  const [bankConnections, setBankConnections] = useState<BankConnection[]>([]);
  const [stagedFeedCount, setStagedFeedCount] = useState(0);
  const [feedsReady, setFeedsReady] = useState(false);
  const [feedsBusy, setFeedsBusy] = useState(false);
  // review-row id → feed_transactions.id for the currently open bank-feed review.
  const feedRowMapRef = useRef<Map<string, string> | null>(null);
  // The last file/paste import's source, so the "flip in/out" toggle can re-parse.
  const lastImportSourceRef = useRef<{ source: ImportSource; sourceName: string } | null>(null);
  const [transferRuleInput, setTransferRuleInput] = useState("");
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(() => new Set());
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const incomeSourceInputRef = useRef<HTMLInputElement | null>(null);
  const incomeAmountInputRef = useRef<HTMLInputElement | null>(null);
  const expenseNameInputRef = useRef<HTMLInputElement | null>(null);
  const expenseAmountInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const user = session?.user ?? null;

  // ── Sync v2 (docs/ANDROID_APP_SPEC.md §4) ── the engine owns pushes, pulls and merges
  // with the cloud; React owns the ledger on screen. When the engine swaps in merged
  // data, anything typed since it read the ledger is rebased on top, never dropped.
  const ledgerRef = useRef(ledger);
  ledgerRef.current = ledger;
  const lastRemoteToastRef = useRef(0);
  const [realtimeJoined, setRealtimeJoined] = useState(false);
  const syncEngineRef = useRef<SyncEngine | null>(null);
  if (!syncEngineRef.current) {
    syncEngineRef.current = new SyncEngine(
      ledgerTransport,
      { load: loadSyncMeta, save: saveSyncMeta, clear: clearSyncMeta },
      {
        getLocal: () => ledgerRef.current,
        replaceLocal: (expected, next) => setLedger((current) => rebaseOnto(expected, current, next)),
        onStatus: (status) => setSaveState(status === "update-required" ? "update" : status),
        onRemoteApplied: () => {
          // At most one "updated" toast a minute, however chatty the other devices are.
          const now = Date.now();
          if (now - lastRemoteToastRef.current < 60_000) return;
          lastRemoteToastRef.current = now;
          setToast("Updated from another device");
        },
        onChoiceNeeded: (local, cloud) => setSyncConflict({ local, cloud }),
      },
      getDeviceId(),
    );
  }
  const syncEngine = syncEngineRef.current;

  function setActiveView(view: AppView) {
    // A different page starts at its top, as it would in a native app.
    if (view !== activeView) window.scrollTo(0, 0);
    setActiveViewState(view);
    const path = pathForView(view);
    if (window.location.pathname !== path) {
      window.history.pushState({ view }, "", path + window.location.search + window.location.hash);
    }
  }

  useEffect(() => {
    const onPopState = () => setActiveViewState(viewFromPath(window.location.pathname) ?? DEFAULT_VIEW);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Month-end statement reminder. Opted into after the first import; checked on load, when the tab
  // comes back into view and every half hour while it stays open. Clicking it opens the ledger.
  const setActiveViewRef = useRef(setActiveView);
  setActiveViewRef.current = setActiveView;
  const importDatesKey = ledger.importBatches.map((batch) => batch.importedAt).join("|");
  useEffect(() => {
    if (statementNotify !== "on" || !notificationsSupported()) return;
    const importDates = importDatesKey ? importDatesKey.split("|") : [];
    const check = () => {
      if (Notification.permission !== "granted") return;
      let lastNotifiedMonth: string | null = null;
      try {
        lastNotifiedMonth = localStorage.getItem(STATEMENT_NOTIFIED_KEY);
      } catch {
        // Storage unavailable: worst case the reminder repeats on a later visit.
      }
      const monthKey = statementNotificationDue({ today: new Date(), importDates, lastNotifiedMonth });
      if (!monthKey) return;
      try {
        localStorage.setItem(STATEMENT_NOTIFIED_KEY, monthKey);
      } catch {
        // As above.
      }
      void showStatementNotification(formatMonth(monthKey).replace(/ \d{4}$/, ""), bankSlug, () => setActiveViewRef.current("ledger")).then((shown) => {
        if (shown) track("statement_notification", { action: "shown" });
      });
    };
    check();
    const timer = window.setInterval(check, 30 * 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [statementNotify, importDatesKey, bankSlug]);

  // A click on the service worker's notification asks an open tab to show the ledger.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "open-view" && event.data.view === "ledger") setActiveViewRef.current("ledger");
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, []);

  function setAutoConfirmPlans(on: boolean) {
    updateLedger((current) => ({ ...current, autoConfirmPlans: on || undefined }));
    track("plans_auto", { on });
    setToast(on ? "Plans now count as paid on their date" : "Plans wait to be marked paid or imported");
  }

  async function changeStatementNotify(on: boolean) {
    if (!on) {
      writeStatementNotifyPref("off");
      setStatementNotify("off");
      track("statement_notification", { action: "off" });
      return;
    }
    if (!notificationsSupported()) return;
    const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (permission === "granted") {
      writeStatementNotifyPref("on");
      setStatementNotify("on");
      setToast("Month-end reminders are on");
      track("statement_notification", { action: "on" });
    } else {
      writeStatementNotifyPref("off");
      setStatementNotify("off");
      setToast("Notifications are blocked in this browser. A calendar reminder in Settings works instead.");
      track("statement_notification", { action: "blocked" });
    }
  }

  // Keep the address bar naming the page on show: "/" becomes "/dashboard" once the shell is up,
  // and going back to the homepage clears it again.
  useEffect(() => {
    const onLandingPath = isLandingPath(window.location.pathname);
    const path = showLanding ? (onLandingPath ? window.location.pathname : "/") : pathForView(activeView);
    if (window.location.pathname !== path) {
      window.history.replaceState({ view: activeView }, "", path + window.location.search + window.location.hash);
    }
    document.title = showLanding ? LANDING_COPY[landingRegion].meta.title : titleForView(activeView);
  }, [showLanding, activeView, landingRegion]);

  // index.html hides the prerendered UK homepage from a visitor its inline check thinks is in the
  // US, so they never see UK copy flash before the US version renders. Rendering is done by now.
  useEffect(() => {
    document.documentElement.removeAttribute("data-landing-pending");
  }, []);

  // Country decides the experience: US labels, account types and tools, or the UK-geared original.
  const region: RegionKey = regionOf(ledger.country);
  const t = useMemo(() => textLocalizer(region), [region]);
  const [dashboardLayout, setDashboardLayout] = useState<PageLayout>(() => loadLayout("dashboard", region));
  // Each region keeps its own arrangement; switching country loads that region's saved layout.
  useEffect(() => {
    setDashboardLayout(loadLayout("dashboard", region));
    setLayoutEditing(null);
  }, [region]);

  const currentMonth = ledger.months[ledger.selectedMonth] ?? seedMonthFromPrevious();
  const moneyFormatter = useMemo(() => getCurrencyFormatter(ledger.currency), [ledger.currency]);
  // Prices to the penny, for subscriptions where £10.99 → £12.99 is the whole story.
  const preciseFormatter = useMemo(() => getPreciseCurrencyFormatter(ledger.currency), [ledger.currency]);
  const currencySymbol = useMemo(() => getCurrencySymbol(ledger.currency), [ledger.currency]);
  const projection = useMemo(() => calculateProjection(currentMonth), [currentMonth]);
  // Debt balances rolled forward from their snapshot month to today, and 0%/intro windows
  // counted down — every summary, chart, and the accounts screen read these, so a card set up
  // months ago shows what's left after the scheduled (or linked) payments, and "12 months
  // interest-free" reads 11 a month later, not the stale snapshot.
  const effectiveAccounts = useMemo(
    () => deriveLiveAccounts({ accounts: ledger.accounts, months: ledger.months, autoConfirmPlans: ledger.autoConfirmPlans }),
    [ledger.accounts, ledger.months, ledger.autoConfirmPlans],
  );
  const debtSummary = useMemo(() => calculateDebtSummary(effectiveAccounts), [effectiveAccounts]);
  const assetSummary = useMemo(() => calculateAssetSummary(effectiveAccounts), [effectiveAccounts]);
  const netWorthSummary = useMemo(() => calculateNetWorthSummary(effectiveAccounts), [effectiveAccounts]);
  const netWorthOutlook = useMemo(
    () =>
      buildNetWorthOutlook({
        accounts: effectiveAccounts,
        projection,
        months: netWorthHorizon,
        linkedTransfers: recurringAccountTransfersByAccount(currentMonth),
      }),
    [effectiveAccounts, netWorthHorizon, projection, currentMonth],
  );
  const categoryRows = useMemo(() => buildCategoryRows(currentMonth, projection), [currentMonth, projection]);
  const expenseGroups = useMemo(() => buildExpenseGroups(currentMonth.expenses), [currentMonth.expenses]);
  const categoryOptions: CategoryOption[] = useMemo(
    () =>
      expenseGroups
        .filter((group) => group.category)
        .map((group) => ({ name: group.category, color: group.color, count: group.items.length, total: group.total })),
    [expenseGroups],
  );
  const importCategoryOptions = useMemo(() => {
    const names = new Set(
      region === "US"
        ? ["Unsorted", "Income", "Housing", "Food", "Utilities", "Transportation", "Subscriptions", "Medical", "Health", "Tax", "Debt payments", "Transfers"]
        : ["Unsorted", "Income", "Home", "Food", "Bills", "Travel", "Subscriptions", "Health", "Tax", "Debt payments", "Transfers"],
    );
    categoryOptions.forEach((option) => names.add(option.name));
    ynabCategories.forEach((name) => names.add(name));
    importReview?.rows.forEach((row) => {
      if (row.category) names.add(row.category);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [categoryOptions, importReview?.rows, region, ynabCategories]);
  const transferRules = useMemo(
    () => ledger.categoryRules.filter((rule) => rule.kind === "transfer"),
    [ledger.categoryRules],
  );
  const normalizedQuery = query.trim().toLowerCase();
  // "#holiday" searches by tag (F8): this month's tagged rows, with totals across every month.
  const searchTag = /^#[\p{L}\p{N}_-]+$/u.test(normalizedQuery) ? normalizeTag(normalizedQuery) : null;
  const tagSummary = useMemo(() => (searchTag ? tagTotals(ledger.months, searchTag) : null), [ledger.months, searchTag]);
  const visibleIncomes = useMemo(() => {
    const ordered = orderIncomes(currentMonth.incomes, incomeSort);
    if (!normalizedQuery) return ordered;
    if (searchTag) return ordered.filter((income) => hasTag(income, searchTag));
    return ordered.filter((income) => income.source.toLowerCase().includes(normalizedQuery) || (income.category ?? "").toLowerCase().includes(normalizedQuery));
  }, [currentMonth.incomes, incomeSort, normalizedQuery, searchTag]);
  const visibleExpenseGroups = useMemo(() => {
    if (!normalizedQuery) return expenseGroups;
    return buildExpenseGroups(
      currentMonth.expenses.filter((expense) =>
        searchTag
          ? hasTag(expense, searchTag)
          : expense.name.toLowerCase().includes(normalizedQuery) ||
            expense.category.toLowerCase().includes(normalizedQuery) ||
            (expense.splits ?? []).some((part) => part.category.toLowerCase().includes(normalizedQuery)),
      ),
    );
  }, [currentMonth.expenses, expenseGroups, normalizedQuery, searchTag]);
  useEffect(() => {
    if (searchTag) track("tag_searched", {});
  }, [Boolean(searchTag)]);
  const monthlyBars = useMemo(() => buildMonthlyBars(ledger), [ledger, currentMonth]);
  const monthlyFlowPoints = useMemo(() => buildMonthlyFlowPoints(ledger), [ledger]);
  const healthScore = useMemo(
    () => calculateHealthScore({ projection, debtSummary, accounts: effectiveAccounts, savingsTarget: ledger.savingsTarget }),
    [debtSummary, effectiveAccounts, ledger.savingsTarget, projection],
  );
  const financialSignals = useMemo(
    () => buildFinancialSignals({ projection, debtSummary, accounts: effectiveAccounts, assetSummary, month: currentMonth, savingsTarget: ledger.savingsTarget }),
    [currentMonth, debtSummary, assetSummary, effectiveAccounts, ledger.savingsTarget, projection],
  );
  // Plan-level signals (employer match left behind, limits exceeded, FSA expiring) join the
  // ledger-based anomalies.
  const planSignals = useMemo(
    () =>
      buildPlanSignals({
        accounts: effectiveAccounts,
        taxProfile: ledger.taxProfile,
        healthPlan: ledger.healthPlan,
        months: ledger.months,
        region,
        formatter: moneyFormatter,
      }),
    [effectiveAccounts, ledger.taxProfile, ledger.healthPlan, ledger.months, region, moneyFormatter],
  );
  // Budget warnings (over, or running ahead of the month) sit with the plan-level ones.
  const budgetWarnings = useMemo(
    () => (ledger.categoryBudgets?.length ? budgetSignals(monthBudgetStatuses(ledger, ledger.selectedMonth), ledger.selectedMonth, isoToday(), moneyFormatter) : []),
    [ledger.categoryBudgets, ledger.months, ledger.selectedMonth, moneyFormatter],
  );
  const allSignals = useMemo(() => {
    const extra = [...budgetWarnings, ...planSignals];
    if (!extra.length) return financialSignals;
    const ledgerSignals = financialSignals.filter((signal) => signal.id !== "no-urgent-signals");
    return [...ledgerSignals, ...extra].slice(0, 8);
  }, [financialSignals, planSignals, budgetWarnings]);
  // The Insights widgets' own data, and the model the money-flow family of widgets draws from.
  // The model walks every month of the ledger, so it is only built while the Dashboard is open.
  const insightsState = useMemo(() => normalizeInsightsState(ledger.insights), [ledger.insights]);
  const insightsModel = useMemo(
    () => (activeView === "dashboard" ? buildInsightsModel(ledger, ledger.selectedMonth, { formatter: moneyFormatter }) : null),
    [activeView, ledger, moneyFormatter],
  );
  // Anomalies: the ledger and plan signals, plus the month-on-month ones the insights model adds
  // (category spikes, subscription creep, bills that usually would have landed by now).
  const anomalySignals = useMemo(() => {
    if (!insightsModel) return allSignals;
    const known = new Set([...allSignals, ...financialSignals].map((signal) => signal.id));
    const extra = insightsModel.signals.filter((signal) => !known.has(signal.id) && signal.id !== "no-urgent-signals");
    if (!extra.length) return allSignals;
    return [...allSignals.filter((signal) => signal.id !== "no-urgent-signals"), ...extra].slice(0, 10);
  }, [allSignals, financialSignals, insightsModel]);
  const takeHome = useMemo(() => computeTakeHome(region, ledger.taxProfile, ledger.accounts), [region, ledger.taxProfile, ledger.accounts]);
  const payrollAccounts = useMemo(
    () => ledger.accounts.filter((account) => account.accountClass !== "debt" && account.contributionSource === "payroll" && Number(account.monthlyContribution) > 0),
    [ledger.accounts],
  );
  // Goals share only the money that isn't already routed into an account each month; a goal's
  // own account pays its contribution straight in.
  const goalPlan = useMemo(
    () =>
      goalPlanInputs({
        goals: ledger.goals,
        accounts: effectiveAccounts,
        month: currentMonth,
        recurringSurplus: projection.recurringMonthlySurplus,
        override: ledger.goalPlannerSurplus,
      }),
    [ledger.goals, effectiveAccounts, currentMonth, projection.recurringMonthlySurplus, ledger.goalPlannerSurplus],
  );
  const goalPlannerSurplus = goalPlan.monthlySurplus;
  const goalSequence = useMemo(
    () =>
      runGoalSequence({
        goals: ledger.goals,
        monthlySurplus: goalPlannerSurplus,
        horizonMonths: ledger.goalsHorizonMonths,
        dedicatedMonthly: goalPlan.dedicatedMonthly,
      }),
    [ledger.goals, goalPlannerSurplus, ledger.goalsHorizonMonths, goalPlan.dedicatedMonthly],
  );
  // The Allocate page and its widget: every payoff strategy simulated from the live debts, the
  // same spare-per-month figure the goal planner uses, and the saved plan settings.
  // "Spare each month" for the plan is the ledger's own figure, whatever the Goals page was told.
  const ledgerSpare = ledger.goalPlannerSurplus === null
    ? goalPlannerSurplus
    : goalPlanInputs({ goals: ledger.goals, accounts: effectiveAccounts, month: currentMonth, recurringSurplus: projection.recurringMonthlySurplus, override: null }).monthlySurplus;
  const allocationPlan = useMemo(
    () =>
      comparePlans(
        buildPlanInputs({
          accounts: effectiveAccounts,
          goals: ledger.goals,
          settings: ledger.allocation,
          monthlySurplus: ledgerSpare,
          monthlyExpenses: projection.recurringMonthlyExpenses,
          assumedInvestmentReturn: ledger.assumedInvestmentReturn,
          region,
          country: ledger.country,
          taxProfile: ledger.taxProfile,
        }),
        ledger.allocation.priority,
      ),
    [effectiveAccounts, ledger.goals, ledger.allocation, ledgerSpare, projection.recurringMonthlyExpenses, ledger.assumedInvestmentReturn, region, ledger.country, ledger.taxProfile],
  );
  const selectedYear = ledger.selectedMonth.split("-")[0];
  const menuExpense = categoryMenu ? currentMonth.expenses.find((expense) => expense.id === categoryMenu.expenseId) : undefined;
  const debtAccountNameById = useMemo(
    () => new Map(ledger.accounts.filter((account) => account.accountClass === "debt").map((account) => [account.id, account.name])),
    [ledger.accounts],
  );
  const accountNameById = useMemo(() => new Map(ledger.accounts.map((account) => [account.id, account.name])), [ledger.accounts]);
  const accountById = useMemo(() => new Map(ledger.accounts.map((account) => [account.id, account])), [ledger.accounts]);
  const merchantMemory = useMemo(() => buildMerchantMemory(ledger), [ledger]);
  const quickAddPreview = useMemo(() => {
    if (!quickAddInput.trim()) return null;
    return parseQuickAdd(quickAddInput, { state: ledger, memory: merchantMemory, monthKey: ledger.selectedMonth });
  }, [quickAddInput, ledger, merchantMemory]);
  const seededEntryCount = useMemo(
    () =>
      currentMonth.incomes.filter((income) => income.seededFrom).length +
      currentMonth.expenses.filter((expense) => expense.seededFrom).length,
    [currentMonth],
  );
  const showSeededBanner = seededEntryCount > 0 && !seededBannerDismissed.has(ledger.selectedMonth);
  // The same money entered twice in this month (a planned row beside its bank transaction, a
  // statement imported from two exports). Shown in the ledger to merge or keep.
  const duplicateGroups = useMemo(() => findLedgerDuplicates(ledger, ledger.selectedMonth), [ledger.months, ledger.selectedMonth]);
  // Subscriptions, bills and renewals detected from the ledger, with the user's decisions applied.
  const subscriptionReport = useMemo(() => detectSubscriptions(ledger), [ledger]);
  // Learned (non-transfer) rules with live match counts, for the hygiene panel.
  const learnedRules = useMemo(() => {
    const rules = ledger.categoryRules.filter((rule) => rule.kind !== "transfer");
    if (!rules.length) return [];
    const canonicals: string[] = [];
    for (const month of Object.values(ledger.months)) {
      for (const income of month.incomes) canonicals.push(canonicalizeMerchant(income.imported?.originalDescription || income.source));
      for (const expense of month.expenses) canonicals.push(canonicalizeMerchant(expense.imported?.originalDescription || expense.name));
    }
    return rules
      .map((rule) => ({
        rule,
        matches: isPlainRule(rule) ? canonicals.filter((canonical) => descriptionMatchesPattern(canonical, rule.pattern)).length : countRuleMatches(ledger, rule),
      }))
      .sort((a, b) => b.matches - a.matches || a.rule.pattern.localeCompare(b.rule.pattern));
  }, [ledger.categoryRules, ledger.months, ledger.accounts]);

  // Getting-started checklist: derived from real data, so items tick themselves
  // off as the user (or the setup wizard) fills things in.
  const setupProgress = useMemo(() => {
    const monthsList = Object.values(ledger.months);
    return {
      income: monthsList.some((month) => month.incomes.length > 0),
      expenses: monthsList.some((month) => month.expenses.length > 0),
      account: ledger.accounts.length > 0,
      pay: Number(ledger.taxProfile.grossAnnualSalary) > 0,
      goal: ledger.goals.length > 0,
      imported: ledger.importBatches.length > 0,
    };
  }, [ledger.months, ledger.accounts, ledger.goals, ledger.importBatches, ledger.taxProfile.grossAnnualSalary]);

  // Which specialist pages sit in the sidebar. See navTools.ts.
  const [navTools, setNavTools] = useState<NavToolsPrefs | null>(readNavTools);
  const [toolsTrayOpen, setToolsTrayOpen] = useState(false);
  // Phones and folded foldables: the sidebar becomes a sheet that slides up from the tab bar's
  // More button. Wider screens never open it (the sidebar is always on show there).
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // The phone top bar names the page only once the page's own heading has scrolled away under it
  // (the large-title pattern), so the name is never on screen twice.
  const [pageScrolled, setPageScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setPageScrolled(window.scrollY > 56);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setMobileNavOpen(false);
    };
    // Rotating or unfolding to a width that shows the sidebar must not leave the page locked.
    const wide = window.matchMedia("(min-width: 901px)");
    const onWide = () => {
      if (wide.matches) setMobileNavOpen(false);
    };
    window.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    document.documentElement.classList.add("navSheetOpen");
    return () => {
      window.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
      document.documentElement.classList.remove("navSheetOpen");
    };
  }, [mobileNavOpen]);
  useEffect(() => {
    if (!hydrated || navTools) return;
    const hasData = Object.values(setupProgress).some(Boolean);
    const initial = { pinned: initialPinned(hasData), seen: [] };
    setNavTools(initial);
    writeNavTools(initial);
  }, [hydrated, navTools, setupProgress]);
  // The choice saved in the ledger (so it follows the account) wins over this device's copy.
  const toolPrefs: NavToolsPrefs = { ...(navTools ?? { pinned: [...TOOL_VIEWS], seen: [] }), ...ledger.sidebar };
  // A choice made before it was saved in the ledger moves there, so other devices get it too.
  useEffect(() => {
    if (!hydrated || ledger.sidebar || !navTools?.hidden?.length) return;
    updateLedger((current) => ({ ...current, sidebar: { pinned: navTools.pinned, hidden: navTools.hidden ?? [] } }));
  }, [hydrated, ledger.sidebar, navTools]);
  // Opening the app with no page in the address starts on the Dashboard, or the Ledger once the
  // Dashboard is hidden. A link to /dashboard still opens it.
  const openedWithoutPage = useRef(viewFromPath(window.location.pathname) === null);
  useEffect(() => {
    if (!hydrated || !openedWithoutPage.current) return;
    openedWithoutPage.current = false;
    if (toolPrefs.hidden?.includes("dashboard")) setActiveViewState("ledger");
  }, [hydrated]);
  const suggestedTools = useMemo(
    () =>
      toolSuggestions({
        hasIncome: setupProgress.income,
        salaryEntered: setupProgress.pay,
        debtCount: ledger.accounts.filter((account) => isDebtClass(account) && account.balance > 0).length,
        monthlySurplus: projection.monthlySurplus,
        hasGoals: ledger.goals.length > 0,
        investmentCount: ledger.accounts.filter(isInvestable).length,
      }),
    [setupProgress.income, setupProgress.pay, ledger.accounts, projection.monthlySurplus, ledger.goals.length],
  );
  function updateNavTools(change: (prefs: NavToolsPrefs) => NavToolsPrefs) {
    const next = change(toolPrefs);
    setNavTools(next);
    writeNavTools(next);
  }
  // Puts a page in the sidebar or takes it out: a tool is pinned or unpinned, an everyday page
  // hidden or shown. Either way a page out of the sidebar waits under More tools.
  function setSidebarItem(view: AppView, shown: boolean) {
    const next = withSidebarItem(toolPrefs, view, shown);
    updateNavTools(() => next);
    updateLedger((current) => ({ ...current, sidebar: { pinned: next.pinned, hidden: next.hidden ?? [] } }));
    track("nav_tool", { tool: view, action: shown ? "add" : "remove" });
  }
  // Right-click (or long-press) on a sidebar page: a one-item menu to hide it.
  const [navMenu, setNavMenu] = useState<{ view: AppView; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!navMenu) return;
    const close = () => setNavMenu(null);
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [navMenu]);
  function toggleToolsTray() {
    if (!toolsTrayOpen) {
      // Opening the list shows every current suggestion, so the badge is cleared.
      const shown = TOOL_VIEWS.filter((tool) => suggestedTools[tool]);
      if (shown.some((tool) => !toolPrefs.seen.includes(tool))) {
        updateNavTools((prefs) => ({ ...prefs, seen: TOOL_VIEWS.filter((t) => shown.includes(t) || prefs.seen.includes(t)) }));
      }
    }
    setToolsTrayOpen((open) => !open);
  }

  // A device with no saved dashboard: a brand-new user starts on the starter widgets, while someone
  // who already has data (from before the starter set existed) keeps the full default.
  useEffect(() => {
    if (!hydrated || hasStoredLayout("dashboard", region)) return;
    const initial = Object.values(setupProgress).some(Boolean) ? defaultLayout("dashboard", region) : starterLayout("dashboard", region);
    saveLayout("dashboard", region, initial);
    setDashboardLayout(initial);
    // Deliberately once per hydration and region: adding data later must not swap the layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, region]);

  // Widgets the ledger's data now supports, offered on the dashboard until added or dismissed.
  const [dismissedRecs, setDismissedRecs] = useState<string[]>(readDismissedRecs);
  const [widgetRecsRetired, setWidgetRecsRetired] = useState(() => readFlag(WIDGET_RECS_SEEN_KEY));
  // What's new (features.ts): when this device started, which lines were seen, and the switch.
  const [firstSeen, setFirstSeen] = useState<string | null>(null);
  const [whatsNewSeen, setWhatsNewSeen] = useState<FeatureId[]>(readSeenFeatures);
  const [whatsNewOff, setWhatsNewOff] = useState(readWhatsNewOff);
  const [forecastOpened, setForecastOpened] = useState(readForecastOpened);
  useEffect(() => {
    if (!hydrated || firstSeen) return;
    // The dev sample is a demo, not news; it never marks this device.
    setFirstSeen(DEV_SAMPLE_COUNTRY ? isoToday() : readFirstSeen(setupProgress.income || setupProgress.expenses, isoToday()));
  }, [hydrated]);
  useEffect(() => {
    if (activeView !== "forecast" || forecastOpened) return;
    writeForecastOpened();
    setForecastOpened(true);
  }, [activeView]);
  const featureContext = { state: ledger, region };
  const whatsNew = firstSeen && !whatsNewOff ? whatsNewFeatures(featureContext, firstSeen, whatsNewSeen) : [];

  // "Show me": go to the feature's page and light it up for a moment.
  function spotlight(selector: string | undefined) {
    if (!selector) return;
    window.setTimeout(() => {
      const target = document.querySelector<HTMLElement>(selector);
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.classList.add("featureSpotlight");
      window.setTimeout(() => target.classList.remove("featureSpotlight"), 2600);
    }, 120);
  }

  function seeWhatsNew(ids: FeatureId[]) {
    markFeaturesSeen(ids);
    setWhatsNewSeen((current) => Array.from(new Set([...current, ...ids])));
  }

  // Checklist: open the budget for the month's biggest category, from its folder.
  function startBiggestBudget() {
    setActiveView("ledger");
    const category = biggestCategory(ledger, ledger.selectedMonth);
    window.setTimeout(() => {
      const header = category
        ? document.querySelector<HTMLInputElement>(`.expenseGroup input.categoryNameInput[value="${CSS.escape(category)}"]`)?.closest<HTMLElement>(".expenseGroupHeader")
        : null;
      const button = header?.querySelector<HTMLElement>(".categoryBudgetButton");
      if (category && button) {
        header!.scrollIntoView({ behavior: "smooth", block: "center" });
        openBudgetEditor(category, button);
      } else spotlight(".panel.expense");
    }, 150);
  }
  const widgetRecsCheckedRef = useRef(false);
  const widgetRecs = useMemo(() => {
    const onPage = new Set(dashboardLayout.widgets.map((widget) => widget.id));
    const available = new Set(availableWidgets("dashboard", region).map((widget) => widget.id));
    const retirementTypes = ["pension", "sipp", "lisa", "401k", "403b", "traditional-ira", "roth-ira"];
    return recommendWidgets({
      hasIncomeAndSpending: setupProgress.income && setupProgress.expenses,
      debtCount: ledger.accounts.filter((account) => isDebtClass(account) && account.balance > 0).length,
      goalCount: ledger.goals.length,
      recurringCount: subscriptionReport.totals.activeCount,
      accountCount: ledger.accounts.filter((account) => !isDebtClass(account)).length,
      monthsWithData: Object.values(ledger.months).filter((month) => month.incomes.length || month.expenses.length).length,
      salaryEntered: setupProgress.pay,
      hasRetirementAccount: ledger.accounts.some((account) => retirementTypes.includes(account.type)),
      signalCount: anomalySignals.filter((signal) => signal.id !== "no-urgent-signals").length,
      budgetCount: ledger.categoryBudgets?.length ?? 0,
      investmentCount: ledger.accounts.filter(isInvestable).length,
    })
      .filter((rec) => available.has(rec.id) && !onPage.has(rec.id) && !dismissedRecs.includes(rec.id))
      .slice(0, 3);
  }, [dashboardLayout, region, setupProgress, ledger.accounts, ledger.goals.length, ledger.months, subscriptionReport.totals.activeCount, anomalySignals, dismissedRecs, ledger.categoryBudgets]);
  function dismissWidgetRec(id: string) {
    const next = [...dismissedRecs, id];
    setDismissedRecs(next);
    writeDismissedRecs(next);
  }

  useEffect(() => {
    let alive = true;

    async function hydrate() {
      try {
        const stored = await loadLedgerState();
        if (!alive) return;
        if (DEV_SAMPLE_COUNTRY) {
          loadSampleData(DEV_SAMPLE_COUNTRY);
          return;
        }
        // Successful loads are silent — startup toasts were noise.
        if (stored) {
          storedLedgerRef.current = true;
          setLedger(normalizeState(stored));
        } else if (DEV_AUTO_SAMPLE) {
          loadSampleData(detectCountryFromBrowser());
        }
      } catch {
        setToast("Storage unavailable — changes won't survive a refresh");
        setSaveState("offline");
      } finally {
        if (alive) {
          setHydrated(true);
        }
      }
    }

    hydrate();

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;

    async function loadSession() {
      if (!supabase) {
        setAuthLoading(false);
        return;
      }

      try {
        const currentSession = await getCurrentSession();
        if (alive) {
          authUserIdRef.current = currentSession?.user?.id ?? null;
          identifyAnalytics(authUserIdRef.current);
          setSession(currentSession);
        }
      } catch {
        if (alive) setToast("Auth check failed");
      } finally {
        if (alive) setAuthLoading(false);
      }
    }

    void loadSession();
    const subscription = supabase?.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === "PASSWORD_RECOVERY") setPasswordRecovery(true);
      // Supabase re-emits SIGNED_IN/TOKEN_REFRESHED on tab refocus; only
      // re-open the vault when the signed-in user actually changes.
      const nextUserId = nextSession?.user?.id ?? null;
      if (authUserIdRef.current !== nextUserId) {
        authUserIdRef.current = nextUserId;
        setCloudHydrated(false);
        identifyAnalytics(nextUserId);
        if (nextUserId) track("signed_in");
      }
    }).data.subscription;

    return () => {
      alive = false;
      subscription?.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!hydrated || !user) return;
    // Narrowed copy: `user` from the closure is nullable again inside the async body.
    const activeUser = user;
    let alive = true;

    async function hydrateCloudLedger() {
      setSaveState("loading");
      void upsertUserProfile(activeUser).catch(() => undefined);
      const outcome = await syncEngine.start(activeUser.id);
      if (!alive) return;
      // A device with its own data that never synced with this account: the merge
      // dialog (raised through onChoiceNeeded) takes over from here.
      if (outcome.kind === "choose") return;
      if (outcome.kind === "offline") setToast("Cloud unavailable — working offline");
      if (outcome.kind === "update-required") setToast("Your data was saved by a newer version — reload to keep syncing");
      setCloudHydrated(true);
    }

    void hydrateCloudLedger();

    return () => {
      alive = false;
    };
  }, [hydrated, user?.id]);

  // Returning users are told once that PDF statements now import directly. Someone
  // opening the app for the first time after the feature shipped has nothing to be
  // told, so the flag is stamped straight away and the notice never appears for them.
  useEffect(() => {
    if (!hydrated || showLanding || readFlag(PDF_NOTICE_KEY)) return;
    const hasData = setupProgress.income || setupProgress.expenses || setupProgress.account || setupProgress.imported;
    const returning = storedLedgerRef.current && (hasData || visitCount > 1);
    if (returning) setShowPdfNotice(true);
    else writeFlag(PDF_NOTICE_KEY);
  }, [hydrated, showLanding]);

  // The widget suggestions banner is a first-visit thing. Someone who was already using the
  // app is stamped as having seen it and it goes straight away. A new user keeps it for the
  // rest of the visit in which they first open the dashboard; from the next visit it is gone.
  useEffect(() => {
    if (!hydrated || showLanding || widgetRecsRetired) return;
    if (user && !cloudHydrated) return;
    if (!widgetRecsCheckedRef.current) {
      widgetRecsCheckedRef.current = true;
      const hasData = setupProgress.income || setupProgress.expenses || setupProgress.account || setupProgress.imported;
      if (storedLedgerRef.current && (hasData || visitCount > 1)) {
        writeFlag(WIDGET_RECS_SEEN_KEY);
        setWidgetRecsRetired(true);
        return;
      }
    }
    if (activeView === "dashboard") writeFlag(WIDGET_RECS_SEEN_KEY);
    // Re-evaluated as views change; setupProgress is read once, at the first settled check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, showLanding, widgetRecsRetired, user?.id, cloudHydrated, activeView]);

  function dismissPdfNotice(action: "dismiss" | "import") {
    writeFlag(PDF_NOTICE_KEY);
    setShowPdfNotice(false);
    track("pdf_notice", { action });
    if (action === "import") {
      setActiveView("settings");
      csvInputRef.current?.click();
    }
  }

  // Nudge unsigned-in users to back up — but not in their first minutes.
  // Interrupting a brand-new user mid-setup cost more than the nudge earned.
  useEffect(() => {
    if (user || !hydrated) return;
    const timer = window.setTimeout(() => {
      if (!nudgeDismissedRef.current) setShowSyncNudge(true);
    }, 300_000);
    return () => clearTimeout(timer);
  }, [user, hydrated]);

  useEffect(() => {
    if (!hydrated || authLoading || (user && !cloudHydrated)) return;

    if (!user) setSaveState("saving");
    const timeout = window.setTimeout(() => {
      saveLedgerState(ledger)
        .then(() => {
          if (!user) setSaveState("saved");
        })
        .catch(() => {
          setSaveState("offline");
          setToast(user ? "Couldn't save in this browser — the cloud still has your changes" : "Saved in this browser only");
        })
        .finally(() => {
          // Signed in: the engine pushes (compare-and-swap) and reports its own status.
          if (user) syncEngine.requestPush();
        });
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [ledger, hydrated, authLoading, cloudHydrated, user?.id]);

  // Live updates: a realtime poke from the database whenever any device saves, plus a
  // fetch whenever the tab comes back or the network returns (to catch missed pokes).
  useEffect(() => {
    if (!user || !cloudHydrated) return;
    const engine = syncEngine;
    const unsubscribe = subscribeLedgerChanges(
      user.id,
      (payload) => engine.onPoke(payload),
      (joined) => {
        setRealtimeJoined(joined);
        if (joined) engine.requestPull();
      },
    );
    const onVisibility = () => {
      if (document.visibilityState === "visible") engine.requestPull();
      else engine.requestPush();
    };
    const onOnline = () => {
      engine.requestPull();
      engine.requestPush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    return () => {
      unsubscribe();
      setRealtimeJoined(false);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, cloudHydrated]);

  // Realtime down (blocked socket, flaky network): poll the revision while visible.
  useEffect(() => {
    if (!user || !cloudHydrated || realtimeJoined) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void syncEngine.checkRevision();
    }, 30_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, cloudHydrated, realtimeJoined]);

  useEffect(() => {
    try {
      localStorage.setItem(INCOME_SORT_KEY, incomeSort);
    } catch {
      // localStorage unavailable — the order simply won't persist.
    }
  }, [incomeSort]);

  // Apply the theme to <html> so every surface (landing, auth gate, modals) picks
  // it up, persist the choice, and keep the browser chrome colour in step.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // localStorage unavailable — the theme simply won't persist.
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#051424" : "#eef1f8");
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem("it_focus", focusMode ? "1" : "0");
    } catch {
      // Not remembered; it still works for this visit.
    }
  }, [focusMode]);

  // The frame follows the theme and the person's hue. Stored per device, like the theme.
  useEffect(() => {
    applyFrame(frameHue, theme, frameGrain);
    storeFrame(frameHue, frameGrain);
  }, [theme, frameHue, frameGrain]);

  // Static content pages (guides, tools, privacy) link "Contact us" to /#feedback and tag their
  // CTAs with /#ref=<page>. Fragments, not query strings: every /?ref=… was a separate URL to a
  // crawler, each carrying the homepage title, and Bing reported them as duplicate pages. The old
  // query forms are still read so links already out in the wild keep working. Act on them on
  // load, then strip them from the address bar so a refresh doesn't repeat it.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    let changed = false;
    if (params.has("feedback") || hashParams.has("feedback")) {
      setShowFeedbackModal(true);
      params.delete("feedback");
      hashParams.delete("feedback");
      changed = true;
    }
    if (params.has("sample")) {
      params.delete("sample");
      changed = true;
    }
    // Which guides, calculators and comparisons actually send people into the app.
    const ref = hashParams.get("ref") ?? params.get("ref");
    hashParams.delete("ref");
    if (hashParams.has("handoff")) {
      hashParams.delete("handoff");
      changed = true;
    }
    if (ref !== null) {
      const clean = ref.replace(/[^a-z0-9_-]/gi, "").slice(0, 60);
      if (clean) {
        track("landing_ref", { ref: clean });
        try {
          if (!localStorage.getItem("it_first_ref")) localStorage.setItem("it_first_ref", clean);
        } catch {
          // Storage unavailable; attribution is best-effort.
        }
      }
      params.delete("ref");
      changed = true;
    }
    if (changed) {
      const query = params.toString();
      const hadHashParams = /(^#|&)(ref|feedback|handoff)(=|&|$)/.test(window.location.hash);
      const hash = hadHashParams ? (hashParams.toString() ? `#${hashParams}` : "") : window.location.hash;
      const url = window.location.pathname + (query ? `?${query}` : "") + hash;
      window.history.replaceState(null, "", url);
    }
  }, []);

  // Auto-dismiss the "imported" toast after 5 seconds. The user can still undo from the
  // settings import history; they can also close it early with the X button.
  useEffect(() => {
    if (!lastImportAction) return;
    const timer = window.setTimeout(() => setLastImportAction(null), 5000);
    return () => window.clearTimeout(timer);
  }, [lastImportAction]);

  // First-run setup: once everything has hydrated (local and, when signed in,
  // cloud), open the wizard for anyone who has never completed it and has no
  // data yet. Tutorials no longer auto-pop on every page — the wizard plus the
  // dashboard checklist replace that; tutorials stay replayable from the sidebar.
  useEffect(() => {
    if (showLanding || !hydrated || authLoading) return;
    if (user && !cloudHydrated) return;
    // Someone who arrived with a statement file gets the import review, not the
    // setup wizard on top of it. If no file turned up, the wizard runs as usual.
    if (handoffPending || handoffImportedRef.current) return;
    if (readFlag(ONBOARDING_KEY)) return;
    if (hasLocalData(ledger)) {
      // Existing user from before the wizard existed — never interrupt them.
      writeFlag(ONBOARDING_KEY);
      return;
    }
    setOnboardingOpen(true);
    // Deliberately not keyed on `ledger`: the gate should only re-evaluate when
    // hydration/auth state settles, not on every keystroke afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showLanding, hydrated, authLoading, user?.id, cloudHydrated, handoffPending]);

  // Collect the statement file a bank guide handed over and open it for review.
  // Waits for the ledger to hydrate so duplicate matching and learned rules apply.
  useEffect(() => {
    if (!handoffPending || !hydrated || authLoading) return;
    if (user && !cloudHydrated) return;
    let cancelled = false;
    void takeHandoffFile().then((file) => {
      if (cancelled) return;
      if (file) {
        handoffImportedRef.current = true;
        try {
          // They are a user now: the bare domain should open their ledger, not the homepage.
          localStorage.setItem("hasSeenLanding", "1");
        } catch {
          // Storage unavailable; the import still opens.
        }
        setShowLanding(false);
        setActiveView("ledger");
        track("handoff_import", { format: importSourceOf(file.name), found: true });
        void importStatementFile(file);
      } else {
        track("handoff_import", { format: "none", found: false });
        setToast("That file did not come through. Import it from Settings.");
      }
      setHandoffPending(false);
    });
    return () => {
      cancelled = true;
    };
    // importStatementFile closes over the hydrated ledger of this render, which is the point.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handoffPending, hydrated, authLoading, user?.id, cloudHydrated]);

  function finishOnboarding(result: OnboardingResult, meta: { completed: boolean; skippedSteps: number }) {
    writeFlag(ONBOARDING_KEY);
    setOnboardingOpen(false);
    const added = result.incomes.length + result.expenses.length + result.accounts.length + (result.goal ? 1 : 0);

    if (added > 0) {
      const now = new Date().toISOString();
      updateLedger((current) => {
        const monthKey = current.selectedMonth;
        const month = current.months[monthKey] ?? { incomes: [], expenses: [], note: "" };
        const incomes = [
          ...month.incomes,
          ...result.incomes.map((row, index) => ({
            id: createId("income"),
            source: row.source,
            amount: row.amount,
            color: colors[(month.incomes.length + index) % colors.length],
            recurring: true,
            categorySource: "user" as const,
          })),
        ];
        const expenses = [
          ...month.expenses,
          ...result.expenses.map((row, index) => ({
            id: createId("expense"),
            name: row.name,
            category: row.category,
            amount: row.amount,
            color: colors[(month.expenses.length + index) % colors.length],
            recurring: true,
            categorySource: "user" as const,
          })),
        ];
        const accounts = [
          ...current.accounts,
          ...result.accounts.map((row, index) => ({
            id: createId("account"),
            name: row.name,
            accountClass: row.accountClass,
            type: row.type,
            ...(row.accountClass === "debt"
              ? {}
              : {
                  taxTreatment: defaultTaxTreatment(regionOf(result.country), row.accountClass, row.type),
                  contributionSource: defaultContributionSource(regionOf(result.country), row.accountClass, row.type),
                }),
            balance: row.balance,
            rate: row.accountClass === "investment" ? current.assumedInvestmentReturn : 0,
            promoRate: 0,
            promoMonths: 0,
            monthlyContribution: 0,
            creditLimit: 0,
            minimumPayment: 0,
            dueDay: 1,
            balanceAsOf: getMonthKey(),
            promoAsOf: getMonthKey(),
            balanceSetOn: isoToday(),
            ledgerOffset: 0,
            includeInNetWorth: true,
            // Placeholder; distinctAccountColors below gives each a different hue.
            color: "",
            note: "",
          })),
        ];
        const goals = result.goal
          ? [
              ...current.goals,
              {
                id: createId("goal"),
                name: result.goal.name,
                target: result.goal.target,
                saved: result.goal.saved,
                color: colors[current.goals.length % colors.length],
                priority: current.goals.length + 1,
                // "fill" needs no further configuration: the goal absorbs spare
                // monthly surplus, so the planner can forecast a finish date.
                fundingMode: "fill" as const,
                monthlyAmount: 0,
                deadlineMonths: 0,
                interestRate: 0,
                note: "",
                createdAt: now,
              },
            ]
          : current.goals;

        return {
          ...current,
          country: result.country,
          currency: result.currency,
          months: { ...current.months, [monthKey]: { ...month, incomes, expenses } },
          accounts: distinctAccountColors(accounts),
          goals,
        };
      });
      setToast("Setup saved — your dashboard is live");
    } else if (result.country !== ledger.country || result.currency !== ledger.currency) {
      // Nothing else entered, but the country/currency choice still counts.
      updateLedger((current) => ({ ...current, country: result.country, currency: result.currency }));
    }

    setActiveView("dashboard");
    track(meta.completed ? "onboarding_completed" : "onboarding_skipped", {
      added: bucketCount(added),
      skipped_steps: meta.skippedSteps,
    });
  }

  function closeTutorial() {
    setTutorialView((current) => {
      if (current) {
        const seen = readSeenTutorials();
        seen.add(current);
        try {
          localStorage.setItem(TUTORIAL_SEEN_KEY, JSON.stringify([...seen]));
        } catch {
          // localStorage unavailable — tutorial will simply show again next time.
        }
      }
      return null;
    });
  }

  // The status toast has always been *set* throughout the app but never shown.
  // Render it briefly on every change — it's how rule-saved / seeded / import
  // feedback reaches the user. The initial "Loading…" value is skipped.
  useEffect(() => {
    if (toastFirstRenderRef.current) {
      toastFirstRenderRef.current = false;
      return;
    }
    if (!toast) return;
    setToastVisible(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastVisible(false), 3200);
  }, [toast]);

  // Drop a statement anywhere on the app. Only file drags count: rows dragged between
  // categories carry text, not files, and keep their own handling. File drags are caught on
  // the way down (capture phase), so a statement dropped on a row or a category group imports
  // instead of being swallowed by that row's own drop handler.
  // The listener is set up once, so it calls the latest importStatementFile through a ref:
  // the review must check duplicates and rules against today's ledger, not the one at mount.
  const importFileRef = useRef(importStatementFile);
  importFileRef.current = importStatementFile;
  useEffect(() => {
    if (showLanding) return;
    let depth = 0;
    const hasFiles = (event: globalThis.DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes("Files");
    function onEnter(event: globalThis.DragEvent) {
      if (!hasFiles(event)) return;
      depth += 1;
      setFileDrag(true);
    }
    function onOver(event: globalThis.DragEvent) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    }
    function onLeave(event: globalThis.DragEvent) {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setFileDrag(false);
    }
    function onDrop(event: globalThis.DragEvent) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      depth = 0;
      setFileDrag(false);
      const file = event.dataTransfer?.files?.[0];
      if (file) {
        track("statement_dropped", {});
        void importFileRef.current(file);
      }
    }
    window.addEventListener("dragenter", onEnter, true);
    window.addEventListener("dragover", onOver, true);
    window.addEventListener("dragleave", onLeave, true);
    window.addEventListener("drop", onDrop, true);
    return () => {
      window.removeEventListener("dragenter", onEnter, true);
      window.removeEventListener("dragover", onOver, true);
      window.removeEventListener("dragleave", onLeave, true);
      window.removeEventListener("drop", onDrop, true);
    };
  }, [showLanding]);

  useEffect(() => {
    if (!arrivingBatch) return;
    const settle = () => setArrivingBatch(null);
    const timer = window.setTimeout(settle, 2600);
    const onKey = (event: globalThis.KeyboardEvent) => event.key === "Escape" && settle();
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", settle);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", settle);
    };
  }, [arrivingBatch]);

  // The first ledger change after offerUndo() is the action itself; any change after that
  // withdraws the offer. An offer with no change behind it lapses rather than catching a later edit.
  const toastNowRef = useRef(toast);
  toastNowRef.current = toast;
  useEffect(() => {
    setUndoOffer((offer) => {
      if (!offer) return offer;
      if (offer.after === null) return Date.now() - offer.stamp < 800 ? { ...offer, after: ledger, label: toastNowRef.current } : null;
      return offer.after === ledger ? offer : null;
    });
  }, [ledger]);

  useEffect(() => {
    if (!undoOffer?.after) return;
    const timer = window.setTimeout(() => setUndoOffer(null), 7000);
    return () => window.clearTimeout(timer);
  }, [undoOffer?.stamp, undoOffer?.after]);

  useEffect(() => {
    if (!accountToast) return;
    const timer = window.setTimeout(() => setAccountToast(null), 1400);
    return () => window.clearTimeout(timer);
  }, [accountToast]);

  useEffect(() => {
    if (!categoryMenu) return;

    const openedAt = performance.now();
    function closeMenu() {
      setCategoryMenu(null);
    }
    // Opening the menu can itself nudge the page (touch browsers settle the tap target into view
    // a frame later); only scrolling that happens after that counts as "scrolled away".
    function closeOnScroll() {
      if (performance.now() - openedAt > 400) closeMenu();
    }

    window.addEventListener("click", closeMenu);
    window.addEventListener("resize", closeMenu);
    window.addEventListener("scroll", closeOnScroll, true);

    return () => {
      window.removeEventListener("click", closeMenu);
      window.removeEventListener("resize", closeMenu);
      window.removeEventListener("scroll", closeOnScroll, true);
    };
  }, [categoryMenu]);

  function updateLedger(updater: (current: LedgerState) => LedgerState) {
    // Every change re-syncs scheduled debt payments, so an account edit, a new month, or an
    // import that brings in the real payment all leave exactly one payment row per debt.
    setLedger((current) => ({
      ...syncLedgerLinks(updater(current)),
      lastSavedAt: new Date().toISOString(),
    }));
  }

  // The Insights widgets' own data (looks, dismissed flags, notes, to-dos) lives in the ledger.
  function patchInsights(updater: (current: InsightsState) => InsightsState) {
    updateLedger((current) => ({ ...current, insights: updater(normalizeInsightsState(current.insights)) }));
  }

  function updateAllocation(patch: Partial<AllocationSettings>) {
    updateLedger((current) => ({ ...current, allocation: { ...current.allocation, ...patch } }));
    const field = Object.keys(patch)[0];
    if (field) track("allocation_changed", { field, ...(field === "priority" || field === "savingsPriority" ? { value: String(patch[field as keyof AllocationSettings]) } : {}) });
  }

  function updateCurrentMonth(updater: (month: MonthBudget) => MonthBudget) {
    updateLedger((current) => ({
      ...current,
      months: {
        ...current.months,
        [current.selectedMonth]: updater(current.months[current.selectedMonth] ?? seedMonthFromPrevious()),
      },
    }));
  }

  function changeMonth(offset: number) {
    if (offset > 0 && !ledger.months[shiftMonth(ledger.selectedMonth, offset)]) {
      const seedCount =
        currentMonth.incomes.filter((income) => income.recurring).length +
        currentMonth.expenses.filter((expense) => expense.recurring).length;
      if (seedCount > 0) track("month_seeded", { count: seedCount });
    }
    updateLedger((current) => {
      const nextKey = shiftMonth(current.selectedMonth, offset);
      const months = current.months[nextKey]
        ? current.months
        : {
            ...current.months,
            // Moving forward auto-seeds the new month with the recurring entries;
            // moving back to an untouched past month stays empty.
            [nextKey]: seedMonthFromPrevious(current.months[current.selectedMonth], {
              fromMonthKey: current.selectedMonth,
              toMonthKey: nextKey,
            }),
          };

      return {
        ...current,
        selectedMonth: nextKey,
        months,
      };
    });
    setToast("Month switched");
  }

  // A row typed into the current month happened today, so it moves its account's balance now.
  // Rows typed into another month keep no day (past months are already in typed balances; future
  // ones count from the 1st when that month arrives).
  function newEntryDate(): string | undefined {
    return ledger.selectedMonth === getMonthKey() ? isoToday() : undefined;
  }

  // A row typed into a future month, or dated after today, has not happened yet: it is a plan.
  function newEntryTiming(date?: string): { date?: string; planned?: true } {
    const resolved = date ?? newEntryDate();
    const future = resolved ? resolved > isoToday() : ledger.selectedMonth > getMonthKey();
    return { date: resolved, ...(future ? { planned: true as const } : {}) };
  }

  // Clicking a transaction's dot moves it to the next account; its money moves with it.
  function cycleEntryAccount(kind: "income" | "expense", id: string) {
    const entry =
      kind === "income" ? currentMonth.incomes.find((income) => income.id === id) : currentMonth.expenses.find((expense) => expense.id === id);
    const nextId = nextAccountId(ledger.accounts, entry?.accountId);
    const account = ledger.accounts.find((item) => item.id === nextId);
    if (!account) return;
    if (kind === "income") updateIncome(id, { accountId: account.id });
    else updateExpense(id, { accountId: account.id });
    // Say so when the move changes no balance, rather than leave the user wondering.
    const reason = entry ? uncountedReason(account, ledger.selectedMonth, entry, isoToday(), { autoConfirmPlans: ledger.autoConfirmPlans }) : null;
    showAccountToast(
      account,
      reason
        ? reason.kind === "planned"
          ? "Balances unchanged: it's planned, so it moves money once paid"
          : reason.kind === "future"
            ? `Balances unchanged until ${formatShortDate(reason.date)}`
            : `Balances unchanged: it's dated before ${account.name}'s balance was set`
        : undefined,
    );
  }

  function showAccountToast(account: Account, note?: string) {
    setToastVisible(false);
    setAccountToast({ name: account.name, color: account.color, stamp: Date.now(), note });
  }

  // Whether a row in the month on screen moves money now, and its plan clock if it is a plan.
  function entryTiming(entry: IncomeEntry | ExpenseEntry): { uncounted: UncountedReason | null; plan: PlanState } {
    const todayIso = isoToday();
    const options = { autoConfirmPlans: ledger.autoConfirmPlans };
    const date = entryDate(ledger.selectedMonth, entry);
    const due = date <= todayIso;
    return {
      uncounted: uncountedReason(accountById.get(entry.accountId ?? ""), ledger.selectedMonth, entry, todayIso, options),
      // With plans counting on their date, a due plan is as good as paid: no clock to click.
      plan: entry.planned && !(due && ledger.autoConfirmPlans) ? { due, date } : null,
    };
  }

  function markEntryPaid(kind: "income" | "expense", id: string) {
    const entry = kind === "income" ? currentMonth.incomes.find((income) => income.id === id) : currentMonth.expenses.find((expense) => expense.id === id);
    if (!entry) return;
    if (kind === "income") updateIncome(id, paidPatch(entry as IncomeEntry));
    else updateExpense(id, paidPatch(entry as ExpenseEntry));
    track("plan_marked_paid", { scope: "one" });
    setToast(entry.date && entry.date > isoToday() ? "Marked as paid today" : "Marked as paid");
  }

  function addIncome() {
    const amount = Number(incomeDraft.amount);
    if (!incomeDraft.source.trim()) {
      setToast("Add a source and amount");
      focusNextFrame(incomeSourceInputRef);
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setToast("Add a source and amount");
      focusNextFrame(incomeAmountInputRef);
      return;
    }

    updateCurrentMonth((month) => ({
      ...month,
      incomes: [
        ...month.incomes,
        {
          id: createId("income"),
          source: incomeDraft.source.trim(),
          amount,
          color: colors[month.incomes.length % colors.length],
          recurring: true,
          ...newEntryTiming(),
          accountId: guessAccountId(ledger, "income", incomeDraft.source),
        },
      ],
    }));
    setIncomeDraft(initialIncomeDraft);
    setToast("Income added");
    track("entry_added", { method: "manual", kind: "income" });
    focusNextFrame(incomeSourceInputRef);
  }

  function addExpense() {
    const amount = Number(expenseDraft.amount);
    if (!expenseDraft.name.trim()) {
      setToast("Add an expense name and amount");
      focusNextFrame(expenseNameInputRef);
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setToast("Add an expense name and amount");
      focusNextFrame(expenseAmountInputRef);
      return;
    }

    // Merchant memory auto-fills what the user already taught us: a repeat
    // merchant lands pre-categorised with its usual color and recurring flag.
    const remembered = merchantMemory.find("expense", expenseDraft.name);
    updateCurrentMonth((month) => ({
      ...month,
      expenses: [
        ...month.expenses,
        {
          id: createId("expense"),
          name: expenseDraft.name.trim(),
          amount,
          category: remembered?.category ?? "",
          color: remembered?.category ? remembered.color : colors[(month.expenses.length + 2) % colors.length],
          recurring: remembered?.recurring ?? true,
          categorySource: remembered?.category ? ("rule" as const) : undefined,
          ...newEntryTiming(),
          accountId: guessAccountId(ledger, "expense", expenseDraft.name),
        },
      ],
    }));
    setExpenseDraft(initialExpenseDraft);
    setToast(remembered?.category ? `Expense added to ${remembered.category}` : "Expense added");
    track("entry_added", { method: "manual", kind: "expense", category_prefilled: Boolean(remembered?.category) });
    focusNextFrame(expenseNameInputRef);
  }

  function addQuickEntry() {
    if (!quickAddPreview) return;
    if (!quickAddPreview.ok) {
      setToast(quickAddPreview.error);
      return;
    }

    const draft = quickAddPreview.draft;
    updateCurrentMonth((month) => {
      if (draft.kind === "income") {
        return {
          ...month,
          incomes: [
            ...month.incomes,
            {
              id: createId("income"),
              source: capitalizeFirst(draft.description),
              amount: draft.amount,
              color: draft.color ?? colors[month.incomes.length % colors.length],
              recurring: draft.recurring,
              ...newEntryTiming(draft.date),
              accountId: guessAccountId(ledger, "income", draft.description),
            },
          ],
        };
      }
      return {
        ...month,
        expenses: [
          ...month.expenses,
          {
            id: createId("expense"),
            name: capitalizeFirst(draft.description),
            amount: draft.amount,
            category: draft.category === "Unsorted" ? "" : draft.category,
            color: draft.color ?? colors[(month.expenses.length + 2) % colors.length],
            recurring: draft.recurring,
            ...newEntryTiming(draft.date),
            accountId: guessAccountId(ledger, "expense", draft.description),
            categorySource: draft.category && draft.category !== "Unsorted" ? draft.categorySource : undefined,
          },
        ],
      };
    });
    setQuickAddInput("");
    setToast(draft.kind === "income" ? "Income added" : draft.category && draft.category !== "Unsorted" ? `Added to ${draft.category}` : "Expense added");
    track("entry_added", { method: "quick_add", kind: draft.kind, category_prefilled: Boolean(draft.category && draft.category !== "Unsorted") });
  }

  function updateIncome(id: string, patch: Partial<IncomeEntry>) {
    updateCurrentMonth((month) => ({
      ...month,
      incomes: month.incomes.map((income) => (income.id === id ? { ...income, ...patch } : income)),
    }));
  }

  function updateExpense(id: string, patch: Partial<ExpenseEntry>) {
    updateCurrentMonth((month) => ({
      ...month,
      expenses: month.expenses.map((expense) => {
        if (expense.id !== id) return expense;
        // Typing a different amount into a planned debt payment confirms what was actually paid.
        const confirms = expense.scheduledPayment && "amount" in patch && patch.amount !== expense.amount;
        const next = { ...expense, ...patch, ...(confirms ? { scheduledPayment: false } : {}) };
        // A new amount no longer matches the split's parts, so the row goes back to one category.
        if ("amount" in patch && expense.splits && !validSplits(next)) delete next.splits;
        return next;
      }),
    }));
  }

  // Called when a name edit is committed (blur or Enter). If other transactions
  // carry the old name, or a rename rule produces it, offer to rename them all.
  function offerRenameAll(kind: NameKind, entryId: string, previousName: string) {
    const entry =
      kind === "income"
        ? currentMonth.incomes.find((income) => income.id === entryId)
        : currentMonth.expenses.find((expense) => expense.id === entryId);
    if (!entry) return;
    const from = previousName.trim();
    const to = ("source" in entry ? entry.source : entry.name).trim();
    if (!from || !to || from === to) return;

    const others = countSameName(ledger, kind, from, entryId);
    const hasRule = Boolean(findRuleTargeting(ledger.nameRules, kind, from));
    if (!others.count && !hasRule) return;
    setRenamePrompt({ kind, entryId, from, to, others: others.count, months: others.months });
  }

  function confirmRenameAll(prompt: RenamePrompt) {
    offerUndo();
    const preview = renameEverywhere(ledger, prompt.kind, prompt.from, prompt.to);
    updateLedger((current) => renameEverywhere(current, prompt.kind, prompt.from, prompt.to).state);
    setRenamePrompt(null);
    const others = Math.max(0, preview.renamed - 1);
    setToast(
      others
        ? `Renamed ${others} more to “${prompt.to.trim()}” — new imports will match`
        : `New “${prompt.from}” imports will be named “${prompt.to.trim()}”`,
    );
    track("rename_all", { renamed: bucketCount(preview.renamed) });
  }

  function offerUndo() {
    setUndoOffer({ before: ledger, after: null, label: "", stamp: Date.now() });
  }

  function performUndo() {
    if (!undoOffer?.after) return;
    const { before, label } = undoOffer;
    setUndoOffer(null);
    setLedger({ ...before, lastSavedAt: new Date().toISOString() });
    setToast(label ? `Undone: ${label.charAt(0).toLowerCase()}${label.slice(1)}` : "Undone");
    track("undo_used", {});
  }

  // Peeks grow out of the row that opened them and shrink back into it (view transitions;
  // a plain swap where unsupported or under reduced motion).
  function withTransition(origin: HTMLElement | null, update: () => void) {
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
    const calm = !animationsEnabled || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!doc.startViewTransition || calm) {
      flushSync(update);
      return;
    }
    if (origin) origin.style.viewTransitionName = "peek";
    const transition = doc.startViewTransition(() => {
      if (origin) origin.style.viewTransitionName = "";
      flushSync(update);
    });
    transition.finished.finally(() => {
      if (origin) origin.style.viewTransitionName = "";
    });
  }

  // `trigger` is what gets focus back on close; the row around it is where the peek grows from.
  const peekVisual = (trigger: HTMLElement | null) => trigger?.closest<HTMLElement>(".financeRow") ?? trigger;

  function openPeek(target: PeekTarget, trigger: HTMLElement | null) {
    peekOriginRef.current = trigger;
    withTransition(peekVisual(trigger), () => setPeek(target));
    track("peek_opened", { kind: target.kind });
  }

  function closePeek() {
    const trigger = peekOriginRef.current && document.contains(peekOriginRef.current) ? peekOriginRef.current : null;
    const origin = peekVisual(trigger);
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
    const calm = !animationsEnabled || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!doc.startViewTransition || calm || !origin) {
      setPeek(null);
      // Opened from the command bar there is no row to go back to: the command bar's button is
      // the nearest thing to where the person came from, else the ledger search.
      const visible = (el: HTMLElement | null) => (el && el.offsetParent !== null ? el : null);
      (trigger ?? visible(document.querySelector<HTMLElement>(".paletteButton")) ?? visible(document.querySelector<HTMLElement>(".searchShell input")))?.focus();
      return;
    }
    const transition = doc.startViewTransition(() => {
      flushSync(() => setPeek(null));
      origin.style.viewTransitionName = "peek";
    });
    transition.finished.finally(() => {
      origin.style.viewTransitionName = "";
      trigger?.focus();
    });
  }

  // "Show in ledger": the peek closes and the row it describes is brought into view.
  function promotePeek() {
    if (!peek) return;
    const target = peek;
    track("peek_promoted", { kind: target.kind });
    setPeek(null);
    setQuery("");
    updateLedger((current) => (current.months[target.monthKey] ? { ...current, selectedMonth: target.monthKey } : current));
    setActiveView("ledger");
    window.setTimeout(() => {
      const row = document.querySelector<HTMLElement>(target.kind === "income" ? `[data-income-id="${target.id}"]` : `[data-expense-id="${target.id}"]`);
      if (!row) return;
      row.scrollIntoView({ block: "center", behavior: animationsEnabled ? "smooth" : "auto" });
      row.classList.add("rowFlash");
      row.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
      window.setTimeout(() => row.classList.remove("rowFlash"), 1400);
    }, 60);
  }

  function removeNameRule(id: string) {
    offerUndo();
    updateLedger((current) => ({ ...current, nameRules: current.nameRules.filter((rule) => rule.id !== id) }));
    setToast("Rename rule removed — new imports keep their bank name");
  }

  function removeIncome(id: string) {
    offerUndo();
    const entry = currentMonth.incomes.find((income) => income.id === id);
    updateLedger((current) => stopSeededRepeat(current, entry?.seededFrom, "income"));
    updateCurrentMonth((month) => ({
      ...month,
      incomes: month.incomes.filter((income) => income.id !== id),
    }));
    setToast(entry?.seededFrom ? "Removed — won’t auto-add next month" : "Income removed");
  }

  function removeExpense(id: string) {
    offerUndo();
    const entry = currentMonth.expenses.find((expense) => expense.id === id);
    if (entry?.scheduledPayment && entry.debtAccountId) {
      // A planned debt payment comes from the account, not from last month's row. Removing it
      // means "not paying this one this month"; the account's monthly payment stays as it was.
      const accountId = entry.debtAccountId;
      const accountName = ledger.accounts.find((account) => account.id === accountId)?.name ?? "this account";
      updateLedger((current) => {
        const skipped = skipScheduledPayment(current, accountId, current.selectedMonth);
        const month = skipped.months[current.selectedMonth];
        if (!month) return skipped;
        return {
          ...skipped,
          months: { ...skipped.months, [current.selectedMonth]: { ...month, expenses: month.expenses.filter((expense) => expense.id !== id) } },
        };
      });
      setToast(`Skipped ${accountName} for ${formatMonth(ledger.selectedMonth)}. Set its monthly payment to 0 on Accounts to stop it.`);
      return;
    }
    updateLedger((current) => stopSeededRepeat(current, entry?.seededFrom, "expense"));
    updateCurrentMonth((month) => ({
      ...month,
      expenses: month.expenses.filter((expense) => expense.id !== id),
    }));
    setToast(entry?.seededFrom ? "Removed — won’t auto-add next month" : "Expense removed");
  }

  function cancelSubscription(subscription: Subscription, cancelledAt: string) {
    updateLedger((current) => markSubscriptionCancelled(current, subscription, cancelledAt));
    setToast(t(`${subscription.label} marked cancelled — it won't be copied into new months`));
    track("subscription_cancelled", { cadence: subscription.cadence, detected: subscription.status === "stopped" });
  }

  function addAccount() {
    const name = accountDraft.name.trim();
    if (!name) {
      setToast("Add an account name");
      return;
    }

    const cls = accountDraft.accountClass;
    const isDebt = cls === "debt";
    const type = accountDraft.type;
    // Investment accounts default their rate to the global assumed return when left blank.
    const fallbackRate = cls === "investment" ? ledger.assumedInvestmentReturn : 0;
    const rate = accountDraft.rate.trim() === "" ? fallbackRate : Math.max(-50, Number(accountDraft.rate) || 0);
    // Tax treatment and where contributions come from follow the type; both can be changed later.
    const planDefaults: Partial<Account> = isDebt
      ? type === "student-loan" && region === "US"
        ? { studentLoanType: "federal", repaymentPlan: "standard" }
        : {}
      : { taxTreatment: defaultTaxTreatment(region, cls, type), contributionSource: defaultContributionSource(region, cls, type) };

    updateLedger((current) => ({
      ...current,
      accounts: [
        ...current.accounts,
        {
          id: createId("account"),
          name,
          accountClass: cls,
          type: accountDraft.type,
          balance: Math.max(0, Number(accountDraft.balance) || 0),
          rate,
          promoRate: Math.max(0, Number(accountDraft.promoRate) || 0),
          promoMonths: clampWholeNumber(Number(accountDraft.promoMonths) || 0, 120),
          monthlyContribution: isDebt ? 0 : Math.max(0, Number(accountDraft.monthlyContribution) || 0),
          creditLimit: isDebt && !isLoanType(type) ? Math.max(0, Number(accountDraft.creditLimit) || 0) : 0,
          minimumPayment: isDebt ? Math.max(0, Number(accountDraft.minimumPayment) || 0) : 0,
          dueDay: isDebt ? clampDueDay(Number(accountDraft.dueDay) || 1) : 1,
          balanceAsOf: getMonthKey(),
          promoAsOf: getMonthKey(),
          balanceSetOn: isoToday(),
          ledgerOffset: 0,
          includeInNetWorth: true,
          color: pickAccountColor(current.accounts.map((account) => account.color)),
          note: "",
          ...planDefaults,
        },
      ],
    }));
    setAccountDraft({ ...initialAccountDraft, accountClass: cls, type: accountDraft.type });
    setToast(isDebt ? "Debt account added" : "Account added");
  }

  function updateAccount(id: string, patch: Partial<Account>) {
    // Editing the balance is the "true up against my statement" gesture: re-anchor the
    // snapshot to now so the debt roll-forward and the ledger's movements restart from the value
    // just typed. Promo months work the same way: the typed number is "months left as of now".
    const anchored: Partial<Account> = { ...patch };
    if ("balance" in patch) {
      anchored.balanceAsOf = getMonthKey();
      anchored.balanceSetOn = isoToday();
      anchored.ledgerOffset = 0;
    }
    if ("promoMonths" in patch) anchored.promoAsOf = getMonthKey();
    updateLedger((current) => {
      let accounts = current.accounts.map((account) => (account.id === id ? { ...account, ...anchored } : account));
      if ("balance" in patch) {
        // Today's ledger rows on this account are already in the figure the user typed.
        const counted = countedFlowFor(id, accounts, current.months);
        accounts = accounts.map((account) => (account.id === id ? { ...account, ledgerOffset: -counted } : account));
      }
      return { ...current, accounts };
    });
  }

  function removeAccount(id: string) {
    offerUndo();
    updateLedger((current) => ({
      ...current,
      accounts: current.accounts.filter((account) => account.id !== id),
    }));
    setToast("Account removed");
  }

  // Replaces the ledger with the sample for a country (development aid; see sampleData.ts).
  function loadSampleData(country: CountryCode) {
    writeFlag(ONBOARDING_KEY);
    try {
      localStorage.setItem("hasSeenLanding", "1");
    } catch {
      // Storage unavailable; the sample still loads.
    }
    setLedger(normalizeState(buildSampleLedger(country)));
    setShowLanding(false);
    setToast(country === "US" ? "US sample data loaded" : "UK sample data loaded");
  }

  function changeCurrency(currency: CurrencyCode) {
    updateLedger((current) => ({ ...current, currency }));
    setToast(`Currency set to ${currency}`);
  }

  // Picking a country also sets its currency ("Other" keeps whatever is set — pick one in Settings).
  function changeCountry(country: CountryCode) {
    const option = countryOption(country);
    updateLedger((current) => ({ ...current, country, currency: option.currency ?? current.currency }));
    setToast(option.region === "US" ? "Switched to the US experience" : country === "GB" ? "Switched to the UK experience" : `Country set to ${option.label}`);
    track("country_changed", { country });
  }

  function updateLayout(page: LayoutPage, updater: (layout: PageLayout) => PageLayout) {
    setDashboardLayout((current) => {
      const next = updater(current);
      if (next !== current) saveLayout(page, region, next);
      return next;
    });
  }

  function addGoal() {
    const newGoal: SavingsGoal = {
      id: createId("goal"),
      name: "",
      target: 0,
      saved: 0,
      color: colors[ledger.goals.length % colors.length],
      priority: ledger.goals.length + 1,
      fundingMode: "fixed",
      monthlyAmount: 0,
      deadlineMonths: 0,
      interestRate: 0,
      note: "",
      createdAt: new Date().toISOString(),
    };
    updateLedger((current) => ({ ...current, goals: [...current.goals, newGoal] }));
    return newGoal.id;
  }

  function updateGoal(id: string, patch: Partial<SavingsGoal>) {
    updateLedger((current) => ({
      ...current,
      goals: current.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    }));
  }

  function removeGoal(id: string) {
    offerUndo();
    updateLedger((current) => ({
      ...current,
      goals: current.goals.filter((g) => g.id !== id).map((g, i) => ({ ...g, priority: i + 1 })),
      ledgerGoalId: current.ledgerGoalId === id ? null : current.ledgerGoalId,
    }));
    setToast("Goal removed");
  }

  function reorderGoal(id: string, direction: "up" | "down") {
    updateLedger((current) => {
      const sorted = [...current.goals].sort((a, b) => a.priority - b.priority);
      const idx = sorted.findIndex((g) => g.id === id);
      if (idx < 0) return current;
      const swapIdx = direction === "up" ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= sorted.length) return current;
      const newOrder = [...sorted];
      [newOrder[idx], newOrder[swapIdx]] = [newOrder[swapIdx], newOrder[idx]];
      return {
        ...current,
        goals: newOrder.map((g, i) => ({ ...g, priority: i + 1 })),
      };
    });
  }

  function assignCategoryByDrop(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;

    updateCurrentMonth((month) => {
      const source = month.expenses.find((expense) => expense.id === sourceId);
      const target = month.expenses.find((expense) => expense.id === targetId);
      if (!source || !target) return month;

      const category = target.category || source.category || nextCategoryName(month.expenses);
      const color = target.category ? target.color : source.category ? source.color : randomCategoryColor(month.expenses);

      return {
        ...month,
        expenses: month.expenses.map((expense) => {
          if (expense.id === source.id || expense.id === target.id) {
            return { ...expense, category, color };
          }
          return expense;
        }),
      };
    });
    setToast("Category created");
    setGroupingSourceId(null);
  }

  function assignExpenseToCategory(sourceId: string, category: string) {
    const correctedExpense = currentMonth.expenses.find((expense) => expense.id === sourceId);

    updateCurrentMonth((month) => {
      const source = month.expenses.find((expense) => expense.id === sourceId);
      const remaining = month.expenses.filter((expense) => expense.id !== sourceId);
      const categoryAnchor = remaining.find((expense) => expense.category === category) ?? (source?.category === category ? source : undefined);
      if (!source || !categoryAnchor) return month;

      const movedExpense = { ...source, category, color: categoryAnchor.color, categorySource: "user" as const };
      const lastCategoryIndex = findLastExpenseIndex(remaining, (expense) => expense.category === category);
      const insertIndex = lastCategoryIndex >= 0 ? lastCategoryIndex + 1 : remaining.length;
      return {
        ...month,
        expenses: [...remaining.slice(0, insertIndex), movedExpense, ...remaining.slice(insertIndex)],
      };
    });

    // A correction on an imported row is consent to learn: save the rule silently
    // and sweep other not-yet-user-sorted matches into the same category, so the
    // same fix is never needed twice. Manual (typed) entries don't create rules —
    // their names are too free-form to generalize from.
    if (correctedExpense?.imported && category.trim() && category !== "Unsorted" && correctedExpense.category !== category) {
      const description = correctedExpense.imported.originalDescription || correctedExpense.name;
      // Preview against the current snapshot for the toast (state updaters run at
      // render time, not call time) — same pattern as addTransferRule.
      const preview = learnCategoryRule(ledger, description, category, "expense", sourceId);
      updateLedger((current) => learnCategoryRule(current, description, category, "expense", sourceId).state);
      track("rule_learned", { retro_applied: preview.retroactivelyApplied });
      setToast(
        preview.retroactivelyApplied > 0
          ? `Rule saved — also sorted ${preview.retroactivelyApplied} matching`
          : "Moved into category · rule saved",
      );
    } else {
      setToast("Moved into category");
    }
    setGroupingSourceId(null);
  }

  // Dragging while an automatic order is showing adopts what's on screen as the
  // custom order first, so the row lands where it was dropped and stays there.
  // Dropping next to a row also adopts that row's group, as expenses do: dragging a grouped
  // income beside an ungrouped one takes it out of its group.
  function reorderIncome(sourceId: string, targetId: string, edge: "before" | "after") {
    if (sourceId === targetId) return;
    let leftGroup = false;
    updateCurrentMonth((month) => {
      const ordered = orderIncomes(month.incomes, incomeSort);
      const target = ordered.find((income) => income.id === targetId);
      const targetCategory = (target?.category ?? "").trim();
      const adjusted = ordered.map((income) => {
        if (income.id !== sourceId || (income.category ?? "").trim() === targetCategory) return income;
        leftGroup = !targetCategory;
        return { ...income, category: targetCategory || undefined, color: targetCategory && target ? target.color : income.color };
      });
      return { ...month, incomes: moveEntry(adjusted, sourceId, targetId, edge) };
    });
    setToast(leftGroup ? "Removed from category" : incomeSort === "custom" ? "Income reordered" : "Income reordered · now using your order");
    setIncomeSort("custom");
  }

  function moveIncomeByKeyboard(id: string, direction: -1 | 1) {
    const index = visibleIncomes.findIndex((income) => income.id === id);
    const neighbour = visibleIncomes[index + direction];
    if (index === -1 || !neighbour) return;
    reorderIncome(id, neighbour.id, direction === -1 ? "before" : "after");
    // React moves the row's DOM node, which drops focus; put it back on the handle.
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-income-id="${id}"] .dragHandle`)?.focus());
  }

  // Income drops work like expense drops: onto a grouped row joins its group, onto the middle
  // of an ungrouped row makes a new group of the two, and near a row's top or bottom edge
  // reorders. Only income drags count (their own MIME type), so expenses never land here.
  function previewIncomeDrop(event: DragEvent<HTMLDivElement>, target: IncomeEntry) {
    if (!draggingIncomeId) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    if (draggingIncomeId === target.id) {
      setIncomeDropPreview(null);
      return;
    }
    const targetCategory = (target.category ?? "").trim();
    if (targetCategory) {
      setIncomeDropPreview((current) => (current?.type === "category" && current.category === targetCategory ? current : { type: "category", category: targetCategory }));
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const y = event.clientY - rect.top;
    const band = Math.max(16, rect.height * 0.28);
    const next: ExpenseDropPreview =
      y <= band ? { type: "reorder", targetId: target.id, edge: "before" } : y >= rect.height - band ? { type: "reorder", targetId: target.id, edge: "after" } : { type: "combine", targetId: target.id };
    setIncomeDropPreview((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
  }

  function previewIncomeCategoryDrop(event: DragEvent<HTMLDivElement>, category: string) {
    if (!draggingIncomeId) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    setIncomeDropPreview((current) => (current?.type === "category" && current.category === category ? current : { type: "category", category }));
  }

  function dropOnIncome(target: IncomeEntry) {
    const sourceId = draggingIncomeId;
    const preview = incomeDropPreview;
    if (sourceId && preview && sourceId !== target.id) {
      if (preview.type === "reorder" && preview.targetId === target.id) reorderIncome(sourceId, target.id, preview.edge);
      else if (preview.type === "combine" && preview.targetId === target.id) groupIncomes(sourceId, target.id);
      else if (preview.type === "category") moveIncomeToCategory(sourceId, preview.category);
    }
    clearIncomeDragState();
  }

  function dropOnIncomeCategory(category: string) {
    if (draggingIncomeId) moveIncomeToCategory(draggingIncomeId, category);
    clearIncomeDragState();
  }

  // Two ungrouped incomes dropped together become a new group (or join the one either is in).
  function groupIncomes(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;
    updateCurrentMonth((month) => {
      const source = month.incomes.find((income) => income.id === sourceId);
      const target = month.incomes.find((income) => income.id === targetId);
      if (!source || !target) return month;
      const targetCategory = (target.category ?? "").trim();
      const sourceCategory = (source.category ?? "").trim();
      const category = targetCategory || sourceCategory || nextCategoryName(month.incomes);
      const color = targetCategory ? target.color : sourceCategory ? source.color : randomCategoryColor(month.incomes);
      return {
        ...month,
        incomes: month.incomes.map((income) => (income.id === sourceId || income.id === targetId ? { ...income, category, color } : income)),
      };
    });
    setToast("Category created");
    track("income_grouped", { action: "create" });
  }

  function moveIncomeToCategory(sourceId: string, category: string) {
    updateCurrentMonth((month) => {
      const source = month.incomes.find((income) => income.id === sourceId);
      const anchor = month.incomes.find((income) => income.id !== sourceId && (income.category ?? "").trim() === category);
      if (!source || !anchor || (source.category ?? "").trim() === category) return month;
      const remaining = month.incomes.filter((income) => income.id !== sourceId);
      const lastIndex = remaining.map((income) => (income.category ?? "").trim()).lastIndexOf(category);
      const insertAt = lastIndex >= 0 ? lastIndex + 1 : remaining.length;
      const moved = { ...source, category, color: anchor.color };
      return { ...month, incomes: [...remaining.slice(0, insertAt), moved, ...remaining.slice(insertAt)] };
    });
    setToast("Moved into category");
    track("income_grouped", { action: "join" });
  }

  function renameIncomeCategory(from: string, to: string) {
    if (from === to) return;
    updateCurrentMonth((month) => ({
      ...month,
      incomes: month.incomes.map((income) => ((income.category ?? "").trim() === from ? { ...income, category: to } : income)),
    }));
    setCollapsedCategories((current) => {
      const key = `income:${from}`;
      if (!current.has(key)) return current;
      const next = new Set(current);
      next.delete(key);
      next.add(`income:${to}`);
      return next;
    });
  }

  function deleteIncomeCategory(category: string) {
    offerUndo();
    updateCurrentMonth((month) => ({
      ...month,
      incomes: month.incomes.map((income) => ((income.category ?? "").trim() === category ? { ...income, category: undefined } : income)),
    }));
    setIncomeDropPreview(null);
    setToast("Category removed");
  }

  function clearIncomeDragState() {
    setDraggingIncomeId(null);
    setIncomeDropPreview(null);
  }

  function reorderExpense(sourceId: string, targetId: string, edge: "before" | "after") {
    if (sourceId === targetId) return;

    let movedCategory: string | null = null;
    updateCurrentMonth((month) => {
      const source = month.expenses.find((expense) => expense.id === sourceId);
      const target = month.expenses.find((expense) => expense.id === targetId);
      if (!source || !target) return month;

      // Dropping next to a target also moves the item into that target's category. This is what
      // makes dragging out to the ungrouped zone work — the source adopts the empty category and
      // leaves its old group, instead of just shuffling array order while staying categorised.
      const moved =
        source.category === target.category
          ? source
          : { ...source, category: target.category, color: target.category ? target.color : source.color };
      movedCategory = moved.category;

      const remaining = month.expenses.filter((expense) => expense.id !== sourceId);
      const targetIndex = remaining.findIndex((expense) => expense.id === targetId);
      if (targetIndex === -1) return month;

      const insertIndex = edge === "before" ? targetIndex : targetIndex + 1;
      return {
        ...month,
        expenses: [...remaining.slice(0, insertIndex), moved, ...remaining.slice(insertIndex)],
      };
    });
    setToast(movedCategory === "" ? "Removed from category" : "Expense reordered");
    setGroupingSourceId(null);
  }

  function renameExpenseCategory(from: string, to: string) {
    if (from === to) return;
    if (findBudget(ledger.categoryBudgets, from)) {
      updateLedger((current) => ({ ...current, categoryBudgets: renameBudgetCategory(current.categoryBudgets, from, to) }));
    }
    updateCurrentMonth((month) => ({
      ...month,
      expenses: month.expenses.map((expense) => (expense.category === from ? { ...expense, category: to } : expense)),
    }));
    setCollapsedCategories((current) => {
      if (!current.has(from)) return current;
      const next = new Set(current);
      next.delete(from);
      next.add(to);
      return next;
    });
  }

  function openBudgetEditor(category: string, target: HTMLElement) {
    const box = target.getBoundingClientRect();
    setBudgetEditor({ category, x: box.right - 280, y: box.bottom + 6 });
  }

  function saveCategoryBudget(edit: BudgetEdit) {
    const existed = Boolean(findBudget(ledger.categoryBudgets, edit.category));
    offerUndo();
    updateLedger((current) => ({ ...current, categoryBudgets: setCategoryBudget(current.categoryBudgets, edit, current.selectedMonth) }));
    setBudgetEditor(null);
    setToast(existed ? `${edit.category} budget saved` : `Budget set for ${edit.category}`);
    track("budget_set", { created: !existed, rollover: edit.rollover, one_month: edit.onlyThisMonth });
  }

  function removeBudget(category: string) {
    offerUndo();
    updateLedger((current) => ({ ...current, categoryBudgets: removeCategoryBudget(current.categoryBudgets, category) }));
    setBudgetEditor(null);
    setToast(`${category} budget removed`);
    track("budget_removed");
  }

  function deleteExpenseCategory(category: string) {
    offerUndo();
    updateCurrentMonth((month) => ({
      ...month,
      expenses: month.expenses.map((expense) => (expense.category === category ? { ...expense, category: "" } : expense)),
    }));
    setDropPreview(null);
    setGroupingSourceId(null);
    setCollapsedCategories((current) => {
      if (!current.has(category)) return current;
      const next = new Set(current);
      next.delete(category);
      return next;
    });
    setToast("Category removed");
  }

  function toggleCategoryCollapse(category: string) {
    setCollapsedCategories((current) => {
      const next = new Set(current);
      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }
      return next;
    });
  }

  function ungroupExpense(id: string) {
    updateCurrentMonth((month) => ({
      ...month,
      expenses: month.expenses.map((expense) => (expense.id === id ? { ...expense, category: "" } : expense)),
    }));
    setCategoryMenu(null);
    setToast("Removed from category");
  }

  function linkExpenseToDebt(id: string, debtAccountId: string | undefined) {
    const accountName = debtAccountId ? ledger.accounts.find((account) => account.id === debtAccountId)?.name : undefined;
    // A row is either a debt payment or a transfer into savings, never both.
    updateExpense(id, { debtAccountId, ...(debtAccountId ? { toAccountId: undefined } : {}) });
    setCategoryMenu(null);
    setToast(accountName ? `Counted as payment towards ${accountName}` : "Payment unlinked from debt account");
  }

  function linkExpenseToSavings(id: string, toAccountId: string | undefined) {
    const accountName = toAccountId ? ledger.accounts.find((account) => account.id === toAccountId)?.name : undefined;
    updateExpense(id, { toAccountId, ...(toAccountId ? { debtAccountId: undefined } : {}) });
    setCategoryMenu(null);
    setToast(accountName ? `Counted as money into ${accountName}` : "Unlinked from savings account");
  }

  function clearDragState() {
    setDraggingExpenseId(null);
    setDropPreview(null);
  }

  function previewExpenseDrop(event: DragEvent<HTMLDivElement>, target: ExpenseEntry) {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";

    const sourceId = event.dataTransfer.getData("text/plain") || draggingExpenseId;
    if (!sourceId || sourceId === target.id) {
      setDropPreview(null);
      return;
    }

    if (target.category) {
      setDropPreview({ type: "category", category: target.category });
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const y = event.clientY - rect.top;
    const reorderBand = Math.max(16, rect.height * 0.28);

    if (y <= reorderBand) {
      setDropPreview({ type: "reorder", targetId: target.id, edge: "before" });
      return;
    }

    if (y >= rect.height - reorderBand) {
      setDropPreview({ type: "reorder", targetId: target.id, edge: "after" });
      return;
    }

    setDropPreview({ type: "combine", targetId: target.id });
  }

  function previewCategoryDrop(event: DragEvent<HTMLDivElement>, category: string) {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";

    const sourceId = event.dataTransfer.getData("text/plain") || draggingExpenseId;
    if (sourceId) setDropPreview({ type: "category", category });
  }

  function dropOnExpense(sourceId: string, target: ExpenseEntry) {
    if (!sourceId || sourceId === target.id) {
      clearDragState();
      return;
    }

    if (dropPreview?.type === "reorder" && dropPreview.targetId === target.id) {
      reorderExpense(sourceId, target.id, dropPreview.edge);
    } else if (dropPreview?.type === "category" && target.category === dropPreview.category) {
      assignExpenseToCategory(sourceId, dropPreview.category);
    } else if (dropPreview?.type === "combine" && dropPreview.targetId === target.id) {
      assignCategoryByDrop(sourceId, target.id);
    } else if (target.category) {
      assignExpenseToCategory(sourceId, target.category);
    } else {
      assignCategoryByDrop(sourceId, target.id);
    }

    clearDragState();
  }

  function dropOnCategory(sourceId: string, category: string) {
    if (sourceId) assignExpenseToCategory(sourceId, category);
    clearDragState();
  }

  function handleDropLeave(event: DragEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDropPreview(null);
    }
  }

  function openCategoryMenu(event: ReactMouseEvent<HTMLDivElement>, expenseId: string) {
    event.preventDefault();
    event.stopPropagation();
    setDropPreview(null);
    setCategoryMenu({
      expenseId,
      x: Math.max(12, Math.min(event.clientX, window.innerWidth - 248)),
      y: Math.max(12, Math.min(event.clientY, window.innerHeight - 286)),
    });
  }

  function moveExpenseFromMenu(expenseId: string, category: string) {
    assignExpenseToCategory(expenseId, category);
    setCategoryMenu(null);
  }

  function exportJson() {
    downloadFile(`ledgerlite-${ledger.selectedMonth}.json`, JSON.stringify(ledger, null, 2), "application/json");
    setToast("JSON exported");
  }

  function exportCsv() {
    downloadFile(`ledgerlite-${ledger.selectedMonth}.csv`, buildCsvExport(ledger), "text/csv");
    setToast("CSV exported");
  }

  async function importJson(file: File) {
    try {
      const text = await file.text();
      const parsed = normalizeState(JSON.parse(text) as LedgerState);
      setLedger(parsed);
      setToast("Budget imported");
    } catch {
      setToast("Import failed");
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  // One picker for every statement format. PDFs are sniffed from their bytes
  // (not just the extension) and read locally with pdf.js; everything else is text.
  async function importStatementFile(file: File) {
    try {
      const bytes = await file.arrayBuffer();
      if (looksLikePdf(bytes, file.name)) {
        setToast("Reading PDF…");
        const pages = await extractPdfPages(bytes);
        openImportReview({ kind: "pdf", pages }, file.name);
        return;
      }
      openImportReview({ kind: "text", text: new TextDecoder().decode(bytes) }, file.name);
    } catch (error) {
      if (error instanceof PdfImportError) {
        setImportReview({ fileName: file.name, rows: [], errors: [error.message], totalRows: 0, signInverted: false, canFlip: false, format: "pdf" });
        setToast("Couldn’t read this PDF");
        track("import_reviewed", { source: "pdf", rows: bucketCount(0), auto: 0, check: 0, needs: 0 });
      } else {
        setToast("Import failed");
      }
    } finally {
      if (csvInputRef.current) {
        csvInputRef.current.value = "";
      }
    }
  }

  // ── Stage E: bank feeds ──────────────────────────────────────────────────

  useEffect(() => {
    if (!isFeedsEnabled() || !user) return;
    let alive = true;

    async function bootstrapFeeds() {
      // Returning from the provider's hosted auth? Finish the connection first.
      const callbackCode = consumeFeedCallbackCode();
      if (callbackCode) {
        const connection = await completeBankConnection(callbackCode);
        if (connection && alive) {
          setToast(`${connection.display_name} connected`);
          track("feed_connected");
        }
      }

      const configured = await isFeedBackendConfigured();
      if (!alive || !configured) return;
      setFeedsReady(true);
      const [connections, staged] = await Promise.all([listBankConnections(), countStagedFeedRows()]);
      if (!alive) return;
      setBankConnections(connections);
      setStagedFeedCount(staged);
    }

    void bootstrapFeeds();
    return () => {
      alive = false;
    };
  }, [user]);

  async function connectBank() {
    setFeedsBusy(true);
    const url = await startBankConnection();
    if (url) {
      window.location.href = url;
      return;
    }
    setFeedsBusy(false);
    setToast("Couldn’t start the bank connection");
  }

  async function refreshFeedState() {
    const [connections, staged] = await Promise.all([listBankConnections(), countStagedFeedRows()]);
    setBankConnections(connections);
    setStagedFeedCount(staged);
  }

  async function syncBankFeeds() {
    setFeedsBusy(true);
    const summary = await syncFeedsNow();
    await refreshFeedState();
    setFeedsBusy(false);
    setToast(summary ? `Synced — ${summary.staged} new transaction${summary.staged === 1 ? "" : "s"}` : "Sync failed");
  }

  async function reviewBankFeed() {
    setFeedsBusy(true);
    const review = await fetchStagedFeedReview(ledger);
    setFeedsBusy(false);
    if (!review.rows.length) {
      setToast("No new bank transactions to review");
      setStagedFeedCount(0);
      return;
    }
    feedRowMapRef.current = review.feedIdByRowId;
    track("import_reviewed", {
      source: "feed",
      rows: bucketCount(review.rows.length),
      auto: review.rows.filter((row) => !row.duplicate && row.confidence >= 0.9).length,
      check: review.rows.filter((row) => !row.duplicate && row.confidence >= 0.6 && row.confidence < 0.9).length,
      needs: review.rows.filter((row) => row.duplicate || row.confidence < 0.6).length,
    });
    setImportReview({
      fileName: BANK_FEED_SOURCE_NAME,
      rows: linkReviewTransfers(matchLedgerEntries(matchDebtPaymentRows(review.rows, effectiveAccounts, moneyFormatter), ledger, moneyFormatter), suggestImportAccount(false)),
      errors: [],
      totalRows: review.total,
      signInverted: false,
      canFlip: false,
      accountId: suggestImportAccount(false),
      format: "feed",
    });
  }

  async function reconfirmBank(connectionId: string) {
    const connection = await reconfirmBankConnection(connectionId);
    if (connection) {
      setBankConnections((current) => current.map((item) => (item.id === connection.id ? connection : item)));
      setToast("Connection kept for another 90 days");
    }
  }

  async function disconnectBank(connectionId: string) {
    const ok = await disconnectBankConnection(connectionId);
    if (ok) {
      setBankConnections((current) => current.filter((item) => item.id !== connectionId));
      setToast("Bank disconnected — staged data deleted, your ledger is untouched");
      void countStagedFeedRows().then(setStagedFeedCount);
    }
  }

  async function importFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setToast("Clipboard is empty");
        return;
      }
      openImportReview({ kind: "text", text }, "Pasted transactions");
    } catch {
      setToast("Couldn’t read the clipboard — check browser permissions");
    }
  }

  // A card statement most likely belongs to a card; anything else to the default account.
  function suggestImportAccount(cardStatement: boolean): string | undefined {
    if (cardStatement) {
      const card = ledger.accounts.find((account) => account.accountClass === "debt" && account.type === "credit-card");
      if (card) return card.id;
    }
    return defaultAccountId(ledger);
  }

  // Transfers between the user's own accounts: linked to the other account where one is known,
  // and checked against the ledger for the same transfer from the other statement.
  function linkReviewTransfers(rows: CsvImportRow[], importAccountId: string | undefined): CsvImportRow[] {
    rows = reapplyAccountRules(rows, ledger.categoryRules, importAccountId);
    return linkTransferRows(rows, { accounts: ledger.accounts, importAccountId, rules: ledger.categoryRules, months: ledger.months });
  }

  // Shared inlet for every capture path (file upload, PDF statement, paste). Parses
  // whatever format arrives, opens the review, and — when the user opted in — asks
  // the AI backstop to upgrade the low-confidence rows in the background.
  // YNAB exports (F7): the Plan opens its own small dialog; the Register opens the usual review
  // with its accounts on top.
  function openYnabImport(text: string, sourceName: string, kind: "register" | "plan") {
    if (kind === "plan") {
      setYnabPlan(parseYnabPlan(text));
      return;
    }
    const result = parseYnabRegister({ text, state: ledger, fileName: sourceName, cardAccountNames: ynabCardNamesRef.current, createId });
    setImportReview({
      fileName: sourceName,
      rows: matchLedgerEntries(result.rows, ledger, moneyFormatter),
      errors: result.errors,
      totalRows: result.totalRows,
      signInverted: false,
      canFlip: false,
      format: "ynab",
      ynab: { accounts: result.accounts },
    });
    setToast(`YNAB: ${result.accounts.length} account${result.accounts.length === 1 ? "" : "s"} and ${result.rows.filter((row) => row.include).length} transactions ready for review`);
    track("import_reviewed", {
      source: "ynab",
      rows: bucketCount(result.rows.length),
      auto: result.rows.filter((row) => !row.duplicate && row.confidence >= 0.9).length,
      check: result.rows.filter((row) => !row.duplicate && row.confidence >= 0.6 && row.confidence < 0.9).length,
      needs: result.rows.filter((row) => row.duplicate || row.confidence < 0.6).length,
    });
  }

  function applyYnabPlan(setBudgets: boolean) {
    if (!ynabPlan) return;
    ynabCardNamesRef.current = ynabPlan.cardAccountNames;
    setYnabCategories(ynabPlan.categories);
    const plan = ynabPlan;
    setYnabPlan(null);
    if (!setBudgets || !plan.latestMonth) {
      setToast(`${plan.categories.length} YNAB categories ready for your import`);
      return;
    }
    offerUndo();
    updateLedger((current) => {
      let budgets = current.categoryBudgets;
      for (const [category, amount] of Object.entries(plan.assigned)) {
        if (findBudget(budgets, category)) continue;
        budgets = setCategoryBudget(budgets, { category, amount, rollover: false, onlyThisMonth: false }, plan.latestMonth!);
      }
      return { ...current, categoryBudgets: budgets };
    });
    setToast(`Budgets set for ${Object.keys(plan.assigned).length} YNAB categories`);
    track("budget_set", { created: true, rollover: false, one_month: false });
  }

  function openImportReview(source: ImportSource, sourceName: string, flipOverride?: boolean) {
    if (source.kind === "text") {
      const ynabKind = detectYnabFile(source.text);
      if (ynabKind) {
        openYnabImport(source.text, sourceName, ynabKind);
        return;
      }
    }
    lastImportSourceRef.current = { source, sourceName };
    const common = { fileName: sourceName, state: ledger, fallbackMonthKey: ledger.selectedMonth, flipSigns: flipOverride };
    let result: CsvImportResult;
    let bank: string | undefined;
    if (source.kind === "pdf") {
      const statement = parsePdfStatementWithDetection({ ...common, pages: source.pages });
      result = statement;
      bank = statement.bank;
      // Counts only, never transaction text: enough to see which page lost rows.
      console.info(
        `[import] ${sourceName}: ${statement.pageCount} page(s), ${statement.bank ?? "bank not recognised"}, ${statement.layout} layout — ` +
          statement.diagnostics.map((page) => `p${page.page}: ${page.lines} lines, header ${page.header ? "found" : "missing"}, ${page.rows} rows`).join("; "),
      );
    } else {
      result = parseBankText({ ...common, text: source.text });
    }
    const format: ImportFormat = source.kind === "pdf" ? "pdf" : importSourceOf(sourceName);
    setImportReview({
      fileName: sourceName,
      rows: linkReviewTransfers(
        matchLedgerEntries(matchDebtPaymentRows(result.rows, effectiveAccounts, moneyFormatter), ledger, moneyFormatter),
        suggestImportAccount(Boolean(result.signInverted)),
      ),
      errors: result.errors,
      totalRows: result.totalRows,
      signInverted: Boolean(result.signInverted),
      canFlip: true,
      accountId: suggestImportAccount(Boolean(result.signInverted)),
      format,
      bank,
    });
    const count = result.rows.length;
    setToast(
      !count
        ? source.kind === "pdf"
          ? "No transactions found in this PDF"
          : "Nothing recognisable to import"
        : result.signInverted
          ? "Credit-card statement detected — amounts flipped"
          : source.kind === "pdf"
            ? `${bank ? `${bank} statement` : "PDF statement"} read — ${count} transaction${count === 1 ? "" : "s"} ready for review`
            : "Transactions ready for review",
    );
    if (result.rows.length) {
      track("import_reviewed", {
        source: format,
        rows: bucketCount(result.rows.length),
        auto: result.rows.filter((row) => !row.duplicate && row.confidence >= 0.9).length,
        check: result.rows.filter((row) => !row.duplicate && row.confidence >= 0.6 && row.confidence < 0.9).length,
        needs: result.rows.filter((row) => row.duplicate || row.confidence < 0.6).length,
      });
    }

    if (result.rows.length && isAiCategorizationAvailable(Boolean(user))) {
      const categories = Array.from(
        new Set([
          ...(region === "US" ? ["Housing", "Food", "Utilities", "Transportation", "Subscriptions", "Medical", "Personal", "Work"] : ["Home", "Food", "Bills", "Travel", "Subscriptions", "Health", "Personal", "Work"]),
          ...categoryOptions.map((option) => option.name),
        ]),
      );
      void aiCategorizeRows(result.rows, categories)
        .then((suggestions) => {
          if (!suggestions.length) return;
          track("ai_suggestions_applied", { count: suggestions.length });
          setToast(`AI suggested categories for ${suggestions.length} transaction${suggestions.length === 1 ? "" : "s"}`);
          setImportReview((current) =>
            current && current.fileName === sourceName
              ? { ...current, rows: applyAiSuggestions(current.rows, suggestions) }
              : current,
          );
        })
        .catch(() => {
          // AI upgrades are best-effort; local suggestions already rendered.
        });
    }
  }

  // "This is a card statement" toggle in the review — re-parses the original
  // text with the opposite sign convention (user edits reset by design).
  function toggleImportSignFlip() {
    const last = lastImportSourceRef.current;
    if (!last || !importReview) return;
    openImportReview(last.source, last.sourceName, !importReview.signInverted);
  }

  function updateImportReviewRow(id: string, patch: Partial<CsvImportRow>) {
    if (patch.category || patch.kind) {
      track("import_row_corrected", { source: importReview ? importSourceOf(importReview.fileName) : "unknown" });
    }
    setImportReview((current) => {
      if (!current) return current;
      return {
        ...current,
        rows: current.rows.map((row, index) =>
          row.id === id
            ? {
                ...row,
                ...patch,
                color: patch.category ? categoryColor(patch.category, index) : row.color,
                // A manual category/type edit locks the row against later automation
                // (AI upgrades, retroactive rules never touch "user" rows).
                categorySource: patch.category || patch.kind ? ("user" as const) : patch.categorySource ?? row.categorySource,
              }
            : row,
        ),
      };
    });
    // Linking or unlinking a transfer (or turning a row into one) re-checks it against the ledger.
    if (patch.kind !== undefined || patch.transferAccountId !== undefined) {
      setImportReview((current) => {
        if (!current) return current;
        const row = current.rows.find((item) => item.id === id);
        if (!row) return current;
        let next = row;
        if (row.kind !== "transfer") {
          next = row.transferAccountId !== undefined ? { ...row, transferAccountId: undefined } : row;
        } else if (row.transferAccountId === "") {
          next = { ...row, include: false, duplicate: false, replaces: undefined, note: "Not tracked — skipped, saved as a transfer" };
        } else if (row.transferAccountId && current.accountId) {
          const other = ledger.accounts.find((account) => account.id === row.transferAccountId);
          next = checkTransferRow(row, current.accountId, ledger.months, other?.name ?? "your other account");
        } else {
          next = linkReviewTransfers([row], current.accountId)[0];
        }
        return next === row ? current : { ...current, rows: current.rows.map((item) => (item.id === id ? next : item)) };
      });
    }
  }

  // "Keep both": the bank row no longer replaces the entry it was paired with.
  function keepImportRowApart(id: string) {
    setImportReview((current) => (current ? { ...current, rows: current.rows.map((row) => (row.id === id ? keepRowApart(row) : row)) } : current));
  }

  function setAllImportRowsIncluded(include: boolean) {
    setImportReview((current) => {
      if (!current) return current;
      return {
        ...current,
        // An unlinked transfer has nowhere to go, so "select all" leaves it out.
        rows: current.rows.map((row) => ({ ...row, include: include && !(row.kind === "transfer" && !row.transferAccountId) })),
      };
    });
  }

  function skipDuplicateImportRows() {
    setImportReview((current) => {
      if (!current) return current;
      return {
        ...current,
        rows: current.rows.map((row) => (row.duplicate ? { ...row, include: false } : row)),
      };
    });
  }

  function applyImportCategoryToIncluded(category: string) {
    const trimmed = category.trim();
    if (!trimmed) return;
    setImportReview((current) => {
      if (!current) return current;
      return {
        ...current,
        rows: sortImportRows(
          current.rows.map((row, index) =>
            row.include
              ? {
                  ...row,
                  category: trimmed,
                  color: categoryColor(trimmed, index),
                }
              : row,
          ),
        ),
      };
    });
  }

  function addTransferRule() {
    const pattern = buildRulePattern(transferRuleInput);
    if (!pattern) {
      setToast("Enter a payee to match");
      return;
    }
    // Preview the sweep against the current snapshot so the toast can report removals.
    const previewRules = upsertTransferRule(ledger.categoryRules, pattern, new Date().toISOString());
    const removed = sweepTransferEntries(ledger.months, previewRules).removed;

    if (removed) offerUndo();
    updateLedger((current) => {
      const rules = upsertTransferRule(current.categoryRules, pattern, new Date().toISOString());
      const swept = sweepTransferEntries(current.months, rules);
      return { ...current, categoryRules: rules, months: swept.months };
    });

    setTransferRuleInput("");
    setToast(removed ? `Transfer rule added — removed ${removed} matching` : "Transfer rule added");
  }

  function removeTransferRule(id: string) {
    offerUndo();
    updateLedger((current) => ({
      ...current,
      categoryRules: current.categoryRules.filter((rule) => rule.id !== id),
    }));
    setToast("Transfer rule removed");
  }

  function openSplitEditor(expenseId: string, x: number, y: number) {
    setCategoryMenu(null);
    setSplitEditor({ expenseId, x: x - 160, y: y + 8 });
  }

  function saveSplit(expenseId: string, parts: SplitPart[]) {
    offerUndo();
    updateCurrentMonth((month) => ({
      ...month,
      expenses: month.expenses.map((expense) => {
        if (expense.id !== expenseId) return expense;
        // The row stays in its folder when that is one of the parts, else moves to the first part's.
        const home = parts.some((part) => part.category.toLowerCase() === expense.category.trim().toLowerCase()) ? expense.category : parts[0].category;
        return { ...expense, category: home, splits: parts, categorySource: "user" as const };
      }),
    }));
    setSplitEditor(null);
    setToast(`Split across ${parts.length} categories`);
    track("split_saved", { parts: parts.length });
  }

  function removeSplit(expenseId: string) {
    offerUndo();
    updateCurrentMonth((month) => ({
      ...month,
      expenses: month.expenses.map((expense) => {
        if (expense.id !== expenseId) return expense;
        const { splits: _splits, ...rest } = expense;
        return rest;
      }),
    }));
    setSplitEditor(null);
    setToast("Split undone");
  }

  function saveRuleFromEditor(draft: RuleDraft, applyToPast: boolean) {
    const editingId = ruleEditor?.ruleId;
    const timestamp = new Date().toISOString();
    const preview = saveConditionRule(ledger.categoryRules, draft, timestamp, editingId);
    const swept = applyToPast ? applyRuleToLedger({ ...ledger, categoryRules: preview.rules }, preview.rule) : { applied: 0 };
    offerUndo();
    updateLedger((current) => {
      const saved = saveConditionRule(current.categoryRules, draft, timestamp, editingId ?? preview.rule.id);
      const next = { ...current, categoryRules: saved.rules };
      return applyToPast ? applyRuleToLedger(next, saved.rule).state : next;
    });
    setRuleEditor(null);
    setToast(
      swept.applied
        ? `Rule saved · ${swept.applied} earlier transaction${swept.applied === 1 ? "" : "s"} sorted`
        : "Rule saved · it will sort future imports",
    );
    track("rule_saved", { created: !editingId, conditions: draft.conditions.length, applied: swept.applied });
  }

  function removeCategoryRule(id: string) {
    offerUndo();
    updateLedger((current) => ({
      ...current,
      categoryRules: current.categoryRules.filter((rule) => rule.id !== id),
    }));
    setToast("Rule removed — correct a matching transaction to re-learn it");
  }

  function confirmCsvImport() {
    if (!importReview) return;
    const importAccountId = importReview.accountId;
    // A YNAB row carries its own account; every other import puts all rows in the review's one.
    const rowAccount = (row: CsvImportRow) => row.accountId ?? importAccountId;
    const ynabDrafts = importReview.ynab?.accounts ?? [];
    // Rows on a YNAB account left out of the import go to no account rather than a missing one.
    const keptAccount = (id: string | undefined) => (id && ynabDrafts.some((draft) => draft.id === id && !draft.include && !draft.matchExistingId) ? undefined : id);
    // Transfers linked to another of the user's accounts import (and move both balances).
    const isLinkedTransfer = (row: CsvImportRow) =>
      row.kind === "transfer" && Boolean(keptAccount(row.transferAccountId)) && Boolean(keptAccount(rowAccount(row)));
    const rowsToImport = importReview.rows.filter((row) => row.include && (row.kind !== "transfer" || isLinkedTransfer(row)));
    // Rows flagged as transfers between the user's own accounts: never imported, but their
    // payee patterns are saved so future imports auto-skip them and existing matches are swept.
    // YNAB names transfers by account ("Transfer : Savings") and links them itself, so they teach
    // no payee rules.
    const transferRows = importReview.ynab ? [] : importReview.rows.filter((row) => row.kind === "transfer");
    const newYnabAccounts = ynabDrafts.filter((draft) => draft.include).length;
    if (!rowsToImport.length && !transferRows.length && !newYnabAccounts) {
      setToast("No transactions selected");
      return;
    }

    const batchId = createId("batch");
    const importedAt = new Date().toISOString();
    const transactionRefs: ImportedTransactionRef[] = [];
    const replacedCount = new Set(
      rowsToImport.filter((row) => (row.kind === "transfer" ? replacedTransferEntry(ledger.months, row) : replacedEntryFor(ledger.months, row))).map((row) => row.replaces!.entryId),
    ).size;

    updateLedger((current) => {
      let months = { ...current.months };
      // Entries the user already had for this money (a planned salary, a row typed by hand):
      // the bank row takes their place, so the month counts it once.
      const replaced = new Map<string, NonNullable<CsvImportRow["replaces"]>>();

      // YNAB accounts first, so rows and transfers can point at them.
      const accounts = ynabDrafts.length ? applyYnabAccounts(current.accounts, ynabDrafts, pickAccountColor) : current.accounts;
      const byId = new Map(accounts.map((account) => [account.id, account]));
      rowsToImport.forEach((row, index) => {
        const month = months[row.monthKey] ?? seedMonthFromPrevious();
        const planned = row.kind === "transfer" ? replacedTransferEntry(current.months, row) : replacedEntryFor(current.months, row);
        const imported: ImportedTransactionMeta = {
          batchId,
          fileName: importReview.fileName,
          rowNumber: row.rowNumber,
          hash: row.hash,
          originalDescription: row.description,
          importedAt,
        };
        // The first row to replace an entry carries it, so undoing the import puts it back.
        if (planned && row.replaces && !replaced.has(planned.id)) {
          imported.replaced = planned;
          replaced.set(planned.id, row.replaces);
        }
        // A replaced entry hands on its repeat flag: next month still expects this payment.
        const repeats = planned ? Boolean(planned.seededFrom) || planned.recurring !== false : false;
        const keptApart = row.keptApartFrom ? [row.keptApartFrom] : undefined;

        if (isLinkedTransfer(row)) {
          // Stored the same way whichever statement it came from (transferLinks.ts).
          const shape = transferShape(transferLeg(row, keptAccount(rowAccount(row))!, row.transferAccountId!), byId);
          const name = row.name.trim() || row.description;
          if (shape.kind === "income") {
            const entry: IncomeEntry = {
              id: createId("income"),
              source: name,
              amount: Math.abs(row.amount),
              color: row.color || colors[index % colors.length],
              recurring: repeats,
              date: row.date,
              imported,
              accountId: shape.accountId,
              fromAccountId: shape.fromAccountId,
              categorySource: row.categorySource,
            };
            months[row.monthKey] = { ...month, incomes: [...month.incomes, entry] };
            transactionRefs.push({ monthKey: row.monthKey, entryId: entry.id, kind: "income" });
          } else {
            const entry: ExpenseEntry = {
              id: createId("expense"),
              name,
              amount: Math.abs(row.amount),
              category: "Transfers",
              color: row.color || colors[(index + 2) % colors.length],
              recurring: repeats,
              date: row.date,
              imported,
              accountId: shape.accountId,
              toAccountId: shape.toAccountId,
              categorySource: row.categorySource,
            };
            months[row.monthKey] = { ...month, expenses: [...month.expenses, entry] };
            transactionRefs.push({ monthKey: row.monthKey, entryId: entry.id, kind: "expense" });
          }
          return;
        }

        if (row.kind === "income") {
          const entry: IncomeEntry = {
            id: createId("income"),
            source: row.name.trim() || row.description,
            amount: Math.abs(row.amount),
            color: row.color || colors[index % colors.length],
            // Imported bank rows are historical actuals — one-off by default, not run-rate.
            recurring: repeats,
            date: row.date,
            imported,
            accountId: keptAccount(rowAccount(row)),
            categorySource: row.categorySource,
            keptApart,
            ...(row.tags?.length ? { tags: row.tags } : {}),
          };
          months[row.monthKey] = {
            ...month,
            incomes: [...month.incomes, entry],
          };
          transactionRefs.push({ monthKey: row.monthKey, entryId: entry.id, kind: "income" });
          return;
        }

        const entry: ExpenseEntry = {
          id: createId("expense"),
          name: row.name.trim() || row.description,
          amount: Math.abs(row.amount),
          category: row.category.trim() || (row.kind === "debt-payment" ? "Debt payments" : "Unsorted"),
          color: row.color || colors[(index + 2) % colors.length],
          // Imported bank rows are historical actuals — one-off by default, not run-rate.
          recurring: repeats,
          date: row.date,
          imported,
          debtAccountId: row.kind === "debt-payment" ? keptAccount(row.debtAccountId) : undefined,
          toAccountId: planned && "toAccountId" in planned ? planned.toAccountId : undefined,
          accountId: keptAccount(rowAccount(row)),
          categorySource: row.categorySource,
          keptApart,
          ...(row.tags?.length ? { tags: row.tags } : {}),
          ...(row.splits && validSplits({ amount: Math.abs(row.amount), splits: row.splits }) ? { splits: row.splits } : {}),
        };
        months[row.monthKey] = {
          ...month,
          expenses: [...month.expenses, entry],
        };
        transactionRefs.push({ monthKey: row.monthKey, entryId: entry.id, kind: "expense" });
      });

      months = removeEntries(months, [...replaced.values()]);

      // Learn rules from both imported rows and transfer rows, then sweep any existing ledger
      // entries (from earlier imports) that match the now-known transfer payees.
      const nextRules = mergeCategoryRules(current.categoryRules, [...rowsToImport, ...transferRows], importedAt);
      const swept = sweepTransferEntries(months, nextRules);

      const importBatches =
        transactionRefs.length > 0
          ? [
              {
                id: batchId,
                fileName: importReview.fileName,
                importedAt,
                totalRows: importReview.totalRows,
                importedRows: transactionRefs.length,
                skippedRows: Math.max(0, importReview.totalRows - transactionRefs.length),
                transactionRefs,
              } satisfies ImportBatch,
              ...current.importBatches,
            ].slice(0, 25)
          : current.importBatches;

      return {
        ...current,
        accounts,
        months: swept.months,
        categoryRules: nextRules,
        importBatches,
      };
    });

    // Recompute against the current snapshot so the toast can report how many existing
    // entries the new transfer rules swept out.
    const learnedRules = mergeCategoryRules(ledger.categoryRules, [...rowsToImport, ...transferRows], importedAt);
    const removed = sweepTransferEntries(ledger.months, learnedRules).removed;

    // Bank-feed reviews resolve their staged rows: included → imported,
    // reviewed-but-excluded → dismissed. Cancelling leaves everything staged.
    if (importReview.fileName === BANK_FEED_SOURCE_NAME && feedRowMapRef.current) {
      const map = feedRowMapRef.current;
      const importedIds = importReview.rows.filter((row) => row.include).map((row) => map.get(row.id)).filter((id): id is string => Boolean(id));
      const dismissedIds = importReview.rows.filter((row) => !row.include).map((row) => map.get(row.id)).filter((id): id is string => Boolean(id));
      void resolveFeedRows(importedIds, "imported")
        .then(() => resolveFeedRows(dismissedIds, "dismissed"))
        .then(() => countStagedFeedRows())
        .then(setStagedFeedCount)
        .catch(() => {
          // Staged rows simply reappear next review — no data loss.
        });
      feedRowMapRef.current = null;
    }

    setImportReview(null);
    if (rowsToImport.length) {
      setLastImportAction({ batchId, fileName: importReview.fileName, importedRows: rowsToImport.length });
      if (animationsEnabled && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) setArrivingBatch(batchId);
    }
    setActiveView("ledger");

    track("import_committed", {
      source: importSourceOf(importReview.fileName),
      imported: rowsToImport.length,
      transfers: transferRows.length,
    });

    const parts: string[] = [];
    if (newYnabAccounts) parts.push(`${newYnabAccounts} account${newYnabAccounts === 1 ? "" : "s"} from YNAB`);
    if (rowsToImport.length) parts.push(`Imported ${rowsToImport.length} transaction${rowsToImport.length === 1 ? "" : "s"}`);
    if (replacedCount) parts.push(`replaced ${replacedCount} you already had`);
    if (transferRows.length) parts.push(`saved ${transferRows.length} transfer rule${transferRows.length === 1 ? "" : "s"}`);
    if (removed) parts.push(`removed ${removed} matching`);
    setToast(parts.join(" · ") || "Nothing to import");
  }

  function resolveDuplicateGroup(group: DuplicateGroup, action: "merge" | "keep") {
    offerUndo();
    updateLedger((current) => (action === "merge" ? mergeDuplicateGroup(current, group) : keepDuplicateGroupApart(current, group)));
    setToast(action === "merge" ? "Merged — counted once now" : "Kept both");
  }

  function undoImportBatch(batchId: string) {
    updateLedger((current) => removeImportBatchFromState(current, batchId));
    setLastImportAction((current) => (current?.batchId === batchId ? null : current));
    setToast("Import removed");
  }

  function resetMonth() {
    offerUndo();
    updateCurrentMonth(() => ({ incomes: [], expenses: [], note: "" }));
    setToast("Month cleared");
  }

  // Everything back to how a brand-new user finds it: an empty ledger (signed in, the sync engine
  // pushes it like any other edit, so other devices empty too), the short sidebar, the default
  // dashboard, the checklist and the setup wizard. Only the country, theme and sign-in survive.
  async function clearAllData() {
    const fresh = { ...createInitialState(ledger.country), lastSavedAt: new Date().toISOString() };
    try {
      for (const key of [ONBOARDING_KEY, GETTING_STARTED_KEY, TUTORIAL_SEEN_KEY, WIDGET_RECS_SEEN_KEY]) localStorage.removeItem(key);
    } catch {
      // localStorage unavailable — nothing was stored there either.
    }
    for (const key of ["GB", "US"] as const) clearLayout("dashboard", key);
    const tools = { pinned: initialPinned(false), hidden: [], seen: [] };
    writeNavTools(tools);
    setNavTools(tools);
    setToolsTrayOpen(false);
    setDashboardLayout(starterLayout("dashboard", region));
    clearDismissedRecs();
    setDismissedRecs([]);
    setWidgetRecsRetired(false);
    widgetRecsCheckedRef.current = true;
    setChecklistDismissed(false);
    setConfirmClearAll(false);
    setLedger(fresh);
    try {
      await saveLedgerState(fresh);
      setToast("All data cleared");
    } catch {
      setToast("Cleared here — the cloud copy will update when you're back online");
    }
    setActiveView("dashboard");
    setOnboardingOpen(true);
  }

  function openNewTransaction() {
    setActiveView("ledger");
    focusNextFrame(incomeSourceInputRef);
  }

  async function handleSignIn(provider: "google" | "apple" = "google") {
    const label = provider === "apple" ? "Apple" : "Google";
    setAuthWorking(true);
    setToast(`Redirecting to ${label}`);
    try {
      await (provider === "apple" ? signInWithApple() : signInWithGoogle());
    } catch {
      setAuthWorking(false);
      setToast(`${label} sign-in unavailable`);
    }
  }

  async function handleSignOut() {
    setAuthWorking(true);
    try {
      await signOut();
      await syncEngine.reset();
      const fresh = createInitialState(detectCountryFromBrowser());
      await saveLedgerState(fresh);
      setLedger(fresh);
      setSyncConflict(null);
      setToast("Signed out — local data cleared");
    } catch {
      setToast("Sign out failed");
    } finally {
      setAuthWorking(false);
    }
  }

  async function resolveFirstSync(choice: FirstSyncChoice) {
    if (!syncConflict) return;
    setSyncConflict(null);
    await syncEngine.resolveFirstSync(choice);
    setCloudHydrated(true);
    setToast(
      choice === "combine"
        ? "Combined this device with your account"
        : choice === "cloud"
          ? "Account data loaded"
          : "This device's data saved to your account",
    );
  }

  function focusSearch() {
    // The search field only lives on the Ledger view now — jump there first,
    // then focus once the input has mounted.
    setActiveView("ledger");
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    });
  }

  useEffect(() => {
    function handleGlobalShortcuts(event: globalThis.KeyboardEvent) {
      const isEditable = isEditableTarget(event.target);
      const id = matchShortcut(event, isEditable);

      if (id === "palette") {
        event.preventDefault();
        setPaletteOpen((open) => {
          if (!open) track("palette_opened", {});
          return !open;
        });
        return;
      }
      // While the command bar is open it owns the keyboard.
      if (paletteOpen) return;

      if (id === "undo" && undoOffer?.after) {
        event.preventDefault();
        performUndo();
        return;
      }
      if (id === "focusMode") {
        event.preventDefault();
        setFocusMode((on) => !on);
        return;
      }
      if (id === "search") {
        event.preventDefault();
        focusSearch();
        return;
      }
      if (id === "newTransaction") {
        event.preventDefault();
        openNewTransaction();
        return;
      }
      if (id === "prevMonth" || id === "nextMonth") {
        event.preventDefault();
        changeMonth(id === "prevMonth" ? -1 : 1);
        return;
      }

      if (event.key === "Escape" && (query || groupingSourceId || categoryMenu)) {
        event.preventDefault();
        setQuery("");
        setGroupingSourceId(null);
        setCategoryMenu(null);
        setToast("Cleared");
      }
    }

    window.addEventListener("keydown", handleGlobalShortcuts);
    return () => window.removeEventListener("keydown", handleGlobalShortcuts);
  }, [categoryMenu, groupingSourceId, query, paletteOpen, undoOffer]);

  function changeLayout(page: LayoutPage, action: "move" | "resize" | "remove" | "add" | "reset", updater: (layout: PageLayout) => PageLayout) {
    updateLayout(page, updater);
    track("layout_changed", { page, action });
  }

  // The Ledger's "see the year" link: the annual projection on the Dashboard, added back if it was
  // removed, and scrolled to.
  function openAnnualView() {
    updateLayout("dashboard", (layout) => addWidget(layout, "dashboard", region, "annual"));
    setActiveView("dashboard");
    window.requestAnimationFrame(() => document.querySelector('[data-widget-id="annual"]')?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  // The estimator lives on its own page; every "estimate your pay" link lands there.
  function openEstimator() {
    setActiveView("pay");
  }

  // "Use as monthly income" on the estimator: one recurring take-home row in the current month,
  // updated in place if it already exists.
  function applyTakeHomeIncome(monthlyNet: number) {
    const amount = Math.round(monthlyNet * 100) / 100;
    if (amount <= 0) return;
    const source = "Salary (take-home)";
    updateCurrentMonth((month) => {
      const existing = month.incomes.find((income) => income.source.trim().toLowerCase() === source.toLowerCase());
      if (existing) {
        return { ...month, incomes: month.incomes.map((income) => (income.id === existing.id ? { ...income, amount, recurring: true } : income)) };
      }
      return {
        ...month,
        incomes: [
          ...month.incomes,
          {
            id: createId("income"),
            source,
            amount,
            color: colors[month.incomes.length % colors.length],
            recurring: true,
            ...newEntryTiming(),
            accountId: guessAccountId(ledger, "income", source),
          },
        ],
      };
    });
    setToast(`${moneyFormatter.format(amount)} a month added as take-home income`);
  }

  const insightWidgetActions: WidgetActions = {
    patchInsights,
    markRecurring: (candidate) => {
      updateLedger((current) => applyRecurringFlag(current, candidate));
      setToast(`${candidate.label} marked recurring — it now feeds the forecast`);
      track("recurring_marked", { cadence: candidate.cadence });
    },
    navigate: (view) => setActiveView(view),
    setSavingsTarget: (value) => updateLedger((current) => ({ ...current, savingsTarget: value })),
    toast: setToast,
  };

  // Every widget on the Dashboard. The money-flow family draws through InsightWidgetCard; the
  // rest are rendered here.
  const renderDashboardWidget: WidgetRenderer = (id, size) => {
    const spec = INSIGHT_WIDGET_SPECS[id];
    if (spec && insightsModel) {
      return (
        <InsightWidgetCard
          id={id}
          title={t(widgetDefinition("dashboard", id)?.title[region] ?? id)}
          spec={spec}
          model={insightsModel}
          insights={insightsState}
          actions={insightWidgetActions}
          formatter={moneyFormatter}
          privacy={ledger.privacyMode}
          animations={animationsEnabled}
          editing={layoutEditing === "dashboard"}
          onVariant={(variant) => patchInsights((current) => setWidgetVariant(current, id, spec.type, variant))}
        />
      );
    }
    switch (id) {
      case "snapshot":
        return (
          <section className="summaryStrip" aria-label="Monthly snapshot">
            <MetricCard label="Income" value={projection.monthlyIncome} tone="green" privacy={ledger.privacyMode} formatter={moneyFormatter} />
            <MetricCard label="Spending" value={projection.monthlyExpenses} tone="red" privacy={ledger.privacyMode} formatter={moneyFormatter} />
            <MetricCard label="Surplus" value={projection.monthlySurplus} tone={projection.monthlySurplus >= 0 ? "green" : "red"} privacy={ledger.privacyMode} formatter={moneyFormatter} />
            <MetricCard label="Savings rate" value={projection.savingsRate} suffix="%" tone={projection.savingsRate >= ledger.savingsTarget ? "green" : "amber"} />
          </section>
        );
      case "net-worth":
        return (
          <article className="miniPanel flowPanel">
            <PanelTitle
              title="Net worth outlook"
              icon={<LineChart size={16} />}
              action={<NetWorthHorizonTabs horizon={netWorthHorizon} onChange={setNetWorthHorizon} compact />}
            />
            <p className="panelSubcopy">Projects your recurring monthly surplus, debt payments, and interest after any 0% period ends. One-off items are not extrapolated.</p>
            <NetWorthChart points={netWorthOutlook} formatter={moneyFormatter} privacy={ledger.privacyMode} compact />
          </article>
        );
      case "retirement":
        return (
          <RetirementWidget
            accounts={effectiveAccounts}
            region={region}
            taxProfile={ledger.taxProfile}
            formatter={moneyFormatter}
            privacy={ledger.privacyMode}
            onOpenAccounts={() => setActiveView("accounts")}
            onOpenEstimator={openEstimator}
          />
        );
      case "take-home":
        return <TakeHomeWidget region={region} taxProfile={ledger.taxProfile} accounts={ledger.accounts} formatter={moneyFormatter} privacy={ledger.privacyMode} onOpen={openEstimator} />;
      case "medical":
        return (
          <MedicalWidget
            months={ledger.months}
            healthPlan={ledger.healthPlan}
            accounts={effectiveAccounts}
            formatter={moneyFormatter}
            symbol={currencySymbol}
            privacy={ledger.privacyMode}
            onChange={(patch) => updateLedger((current) => ({ ...current, healthPlan: { ...current.healthPlan, ...patch } }))}
            onOpenAccounts={() => setActiveView("accounts")}
          />
        );
      case "loans":
        return <LoansWidget accounts={effectiveAccounts} region={region} taxProfile={ledger.taxProfile} formatter={moneyFormatter} privacy={ledger.privacyMode} onOpenAccounts={() => setActiveView("accounts")} />;
      case "housing":
        return <HousingWidget month={currentMonth} income={projection.monthlyIncome} region={region} formatter={moneyFormatter} privacy={ledger.privacyMode} onOpenLedger={() => setActiveView("ledger")} />;
      case "credit":
        return <CreditScoreWidget estimate={healthScore.estimatedCreditScore} noData={healthScore.noData} region={region} privacy={ledger.privacyMode} />;
      case "goals":
        return <GoalsWidget goals={ledger.goals} goalSequence={goalSequence} formatter={moneyFormatter} privacy={ledger.privacyMode} onOpenGoals={() => setActiveView("goals")} />;
      case "payoff":
        // Narrow it is the chosen plan at a glance; given the width it compares every strategy.
        return (
          <PayoffWidget
            comparison={allocationPlan}
            settings={ledger.allocation}
            formatter={moneyFormatter}
            privacy={ledger.privacyMode}
            t={t}
            compare={size === "l" || size === "xl"}
            onOpen={() => setActiveView("allocate")}
            onOpenAccounts={() => setActiveView("accounts")}
          />
        );
      case "subscriptions":
        return <SubscriptionsWidget report={subscriptionReport} formatter={moneyFormatter} preciseFormatter={preciseFormatter} privacy={ledger.privacyMode} t={t} onOpen={() => setActiveView("subscriptions")} />;
      case "health":
        return (
          <HealthPanel
            health={healthScore}
            region={region}
            t={t}
            formatter={moneyFormatter}
            privacy={ledger.privacyMode}
            known={ledger.knownCreditScore}
            onSaveKnown={(known) => {
              updateLedger((current) => {
                const { knownCreditScore: _previous, ...rest } = current;
                return known ? { ...rest, knownCreditScore: known } : rest;
              });
              track("credit_score_entered", { cleared: !known });
            }}
            onOpen={(destination) => {
              track("health_step_opened", { destination });
              setActiveView(destination);
            }}
          />
        );
      case "chart":
        return (
          <article className="miniPanel chartPanel">
            <PanelTitle
              title={insightChartTitle}
              icon={insightChartView === "cash-flow" ? <BarChart3 size={16} /> : <LineChart size={16} />}
              action={<InsightChartToggle value={insightChartView} onChange={setInsightChartView} />}
            />
            {insightChartView === "inflow-outflow" && <InflowOutflowChart points={monthlyFlowPoints} privacy={ledger.privacyMode} formatter={moneyFormatter} />}
            {insightChartView === "cash-flow" && <BarChart bars={monthlyBars} privacy={ledger.privacyMode} formatter={moneyFormatter} />}
            {insightChartView === "net-worth" && (
              <>
                <div className="chartUtilityRow">
                  <NetWorthHorizonTabs horizon={netWorthHorizon} onChange={setNetWorthHorizon} compact />
                </div>
                <NetWorthChart points={netWorthOutlook} formatter={moneyFormatter} privacy={ledger.privacyMode} compact />
              </>
            )}
          </article>
        );
      case "crossover": {
        const inputs = {
          accounts: effectiveAccounts,
          monthlyExpenses: projection.recurringMonthlyExpenses,
          assumedReturn: ledger.assumedInvestmentReturn,
          startMonth: getMonthKey(),
        };
        const leverAmount = Math.max(50, Math.round(projection.recurringMonthlyExpenses / 10 / 50) * 50);
        return (
          <CrossoverWidget
            result={projectCrossover(inputs)}
            monthlyExpenses={projection.recurringMonthlyExpenses}
            leverMonths={crossoverLever(inputs, leverAmount)}
            leverAmount={leverAmount}
            withdrawalPercent={DEFAULT_WITHDRAWAL_RATE * 100}
            formatter={moneyFormatter}
            privacy={ledger.privacyMode}
            t={t}
            onOpenAccounts={() => setActiveView("accounts")}
            onOpenForecast={() => setActiveView("forecast")}
          />
        );
      }
      case "age-of-money":
        return <AgeOfMoneyWidget result={ageOfMoney(ledger.months, isoToday())} t={t} />;
      case "budgets": {
        const statuses = monthBudgetStatuses(ledger, ledger.selectedMonth);
        const over = statuses.filter((status) => status.remaining < 0).length;
        return (
          <article className="miniPanel categoryPanel budgetsPanel">
            <PanelTitle
              title="Budgets"
              icon={<PiggyBank size={16} />}
              action={statuses.length ? <span className={over ? "budgetsSummary danger" : "budgetsSummary"}>{over ? `${over} over` : "On track"}</span> : undefined}
            />
            <div className="categoryList budgetList">
              {statuses.length ? (
                statuses.slice(0, 6).map((status) => {
                  const fill = status.available > 0 ? Math.min(100, ((status.spent + status.planned) / status.available) * 100) : 100;
                  return (
                    <button
                      type="button"
                      className="budgetRow"
                      key={status.budgetId}
                      onClick={() => setActiveView("ledger")}
                      aria-label={`${status.category}: ${ledger.privacyMode ? `${Math.round(status.ratio * 100)}% used` : status.remaining >= 0 ? `${moneyFormatter.format(status.remaining)} left of ${moneyFormatter.format(status.available)}` : `${moneyFormatter.format(-status.remaining)} over ${moneyFormatter.format(status.available)}`}. Open the ledger`}
                    >
                      <span className="budgetRowName">{status.category}</span>
                      <strong className={`${status.tone}${ledger.privacyMode ? " masked" : ""}`}>
                        {status.remaining >= 0 ? `${moneyFormatter.format(status.remaining)} left` : `${moneyFormatter.format(-status.remaining)} over`}
                      </strong>
                      <span className={`categoryBudgetBar ${status.tone}`} aria-hidden="true">
                        <i style={{ width: `${fill}%` }} />
                      </span>
                    </button>
                  );
                })
              ) : (
                <EmptyState
                  icon={<PiggyBank size={18} />}
                  title="No budgets yet"
                  text="In the Ledger, hover a category and choose the piggy bank to give it a monthly budget."
                  onAction={() => setActiveView("ledger")}
                />
              )}
            </div>
          </article>
        );
      }
      case "categories":
        return (
          <article className="miniPanel categoryPanel">
            <PanelTitle title="Top categories" icon={<Database size={16} />} />
            <div className="categoryList">
              {categoryRows.length ? (
                categoryRows.slice(0, 5).map((row) => (
                  <div className="categoryRow" key={row.name}>
                    <span className="swatch small" style={{ background: row.color }} />
                    <span>{row.name}</span>
                    <strong className={ledger.privacyMode ? "masked" : ""}>{moneyFormatter.format(row.annual / 12)}</strong>
                    <em>{formatDecimal(row.share)}%</em>
                  </div>
                ))
              ) : (
                <EmptyState icon={<FolderPlus size={18} />} title="No categories yet" text="Drag related expenses together in Ledger to build this view." />
              )}
            </div>
          </article>
        );
      case "anomalies": {
        const { shown, hiddenCount } = visibleSignals(anomalySignals, insightsState.hiddenWarnings);
        return (
          <article className="miniPanel anomalyPanel">
            <PanelTitle
              title="Detected anomalies"
              icon={
                <InfoHint
                  label="About detected anomalies"
                  text={t("Flags are generated only from local income, outflow, debt, card limit, APR, payment, and categorisation data. They are not financial advice, but they point to pressure worth checking.")}
                />
              }
            />
            <div className="anomalyList">
              {shown.map((signal) => (
                <FinancialSignalCard
                  key={signal.id}
                  signal={signal}
                  t={t}
                  onDismiss={
                    signal.id === "no-urgent-signals"
                      ? undefined
                      : () => patchInsights((current) => ({ ...current, hiddenWarnings: [...current.hiddenWarnings, signal.id] }))
                  }
                />
              ))}
              {!shown.length && <p className="panelHint">{t("Everything here has been dismissed.")}</p>}
            </div>
            {hiddenCount > 0 && (
              <button className="linkButton" type="button" onClick={() => patchInsights((current) => ({ ...current, hiddenWarnings: [] }))}>
                {t(`Show ${hiddenCount} dismissed ${hiddenCount === 1 ? "flag" : "flags"}`)}
              </button>
            )}
          </article>
        );
      }
      case "paycheck":
        return <PaycheckBreakdownWidget region={region} taxProfile={ledger.taxProfile} accounts={ledger.accounts} formatter={moneyFormatter} privacy={ledger.privacyMode} onOpenPay={openEstimator} />;
      case "annual":
        return (
          <section className="projectionPanel" aria-label="Annual calculation">
            <div className="sectionHeading">
              <div>
                <h2>Annual projection</h2>
                <p>Automatic from the selected monthly plan</p>
              </div>
              <div className="tabs" role="tablist" aria-label="Projection view">
                <button className={projectionView === "overview" ? "selected" : ""} type="button" onClick={() => setProjectionView("overview")}>
                  Overview
                </button>
                <button className={projectionView === "category" ? "selected" : ""} type="button" onClick={() => setProjectionView("category")}>
                  By category
                </button>
                <button className={projectionView === "month" ? "selected" : ""} type="button" onClick={() => setProjectionView("month")}>
                  By month
                </button>
              </div>
            </div>
            <div className="annualGrid">
              <AnnualSnapshot projection={projection} privacy={ledger.privacyMode} formatter={moneyFormatter} />
              <SavingsGauge projection={projection} target={ledger.savingsTarget} onTargetChange={(value) => updateLedger((current) => ({ ...current, savingsTarget: value }))} />
              <ProjectionDetail view={projectionView} projection={projection} categoryRows={categoryRows} monthlyBars={monthlyBars} privacy={ledger.privacyMode} formatter={moneyFormatter} />
            </div>
          </section>
        );
      default:
        return null;
    }
  };

  const payPageTitle = region === "US" ? "Paycheck & tax" : "Pay & tax";
  type NavEntry = { id: AppView; label: string; icon: ReactNode; blurb: string };
  const coreNavItems: NavEntry[] = [
    { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={20} />, blurb: "Your month at a glance, with widgets you choose" },
    { id: "ledger", label: "Ledger", icon: <ReceiptText size={20} />, blurb: "" },
    { id: "accounts", label: "Accounts", icon: <CreditCard size={20} />, blurb: "Balances, cards and loans that make up your net worth" },
    { id: "subscriptions", label: "Subscriptions", icon: <Repeat size={20} />, blurb: "Every recurring payment in one place, with price rises flagged" },
  ];
  const toolNavItems: Record<ToolView, NavEntry & { id: ToolView }> = {
    pay: {
      id: "pay",
      label: payPageTitle,
      icon: <Calculator size={20} />,
      blurb: region === "US" ? "Gross salary to take-home after federal, state and FICA" : "Gross salary to take-home after tax, NI and student loan",
    },
    allocate: { id: "allocate", label: "Allocate", icon: <Coins size={20} />, blurb: "Plan the fastest way to pay off debt and where spare money goes" },
    forecast: { id: "forecast", label: "Forecast", icon: <ChartSpline size={20} />, blurb: "See how many possible futures your pensions and investments last" },
    goals: { id: "goals", label: "Goals", icon: <Target size={20} />, blurb: "Save towards things you want and see when you'll get there" },
  };
  const hiddenViews = toolPrefs.hidden ?? [];
  const inSidebar = (view: AppView) => (isToolView(view) ? toolPrefs.pinned.includes(view) : !(isHideableView(view) && hiddenViews.includes(view)));
  const navEntry = (view: AppView): NavEntry => (isToolView(view) ? toolNavItems[view] : coreNavItems.find((item) => item.id === view)!);
  const isAppleDevice = isApple();

  // A row's account dot only earns its place when the money moved through somewhere other
  // than the usual account; otherwise it waits for hover (rows stay as calm as a list).
  const usualAccountId = defaultAccountId(ledger);
  const isUsualAccount = (accountId?: string) => !accountId || accountId === usualAccountId;

  // Order in which a fresh import's rows arrive on screen.
  const arrivalOrder = new Map<string, number>();
  if (arrivingBatch) {
    let order = 0;
    for (const entry of [...currentMonth.incomes, ...currentMonth.expenses]) {
      if (entry.imported?.batchId === arrivingBatch) arrivalOrder.set(entry.id, order++);
    }
  }

  function goToMonth(monthKey: string) {
    updateLedger((current) => (current.months[monthKey] ? { ...current, selectedMonth: monthKey } : current));
    setActiveView("ledger");
  }

  // Everything the command bar lists before you type. Transactions are searched
  // only once there is a query (paletteSearch below): there can be thousands.
  function paletteItems(): PaletteItem[] {
    const items: PaletteItem[] = [
      { id: "act-new", group: "Actions", label: "New transaction", icon: <Plus size={16} />, shortcut: "newTransaction", keywords: "add expense income spend", run: openNewTransaction },
      { id: "act-import", group: "Actions", label: "Import a bank statement", icon: <Upload size={16} />, keywords: "csv pdf ofx qif file upload", run: () => csvInputRef.current?.click() },
      { id: "act-search", group: "Actions", label: "Search this month\u2019s ledger", icon: <Search size={16} />, shortcut: "search", run: focusSearch },
      { id: "act-prev", group: "Actions", label: "Previous month", icon: <ChevronLeft size={16} />, shortcut: "prevMonth", run: () => { setActiveView("ledger"); changeMonth(-1); } },
      { id: "act-next", group: "Actions", label: "Next month", icon: <ChevronRight size={16} />, shortcut: "nextMonth", run: () => { setActiveView("ledger"); changeMonth(1); } },
      { id: "act-focus", group: "Actions", label: focusMode ? "Show sidebar" : "Hide sidebar (focus mode)", icon: focusMode ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />, shortcut: "focusMode", keywords: "focus distraction full width", run: () => setFocusMode((on) => !on) },
      { id: "act-theme", group: "Actions", label: theme === "dark" ? "Switch to light mode" : "Switch to dark mode", icon: theme === "dark" ? <Sun size={16} /> : <Moon size={16} />, keywords: "theme appearance", run: () => setTheme((t) => (t === "dark" ? "light" : "dark")) },
      { id: "act-colour", group: "Actions", label: "Change the app\u2019s colour", icon: <Palette size={16} />, keywords: "colour color hue theme appearance frame", run: () => setActiveView("settings") },
      { id: "act-privacy", group: "Actions", label: ledger.privacyMode ? "Show amounts" : "Hide amounts", icon: ledger.privacyMode ? <Eye size={16} /> : <EyeOff size={16} />, keywords: "privacy blur", run: () => updateLedger((c) => ({ ...c, privacyMode: !c.privacyMode })) },
      { id: "act-json", group: "Actions", label: "Export everything (JSON)", icon: <FileJson size={16} />, keywords: "backup download", run: exportJson },
      { id: "act-csv", group: "Actions", label: "Export transactions (CSV)", icon: <Download size={16} />, keywords: "download spreadsheet", run: exportCsv },
      { id: "act-setup", group: "Actions", label: "Run quick setup", icon: <Sparkles size={16} />, keywords: "onboarding wizard", run: () => setOnboardingOpen(true) },
      { id: "act-tour", group: "Actions", label: "Replay this page\u2019s tutorial", icon: <GraduationCap size={16} />, keywords: "help guide tour", run: () => setTutorialView(activeView) },
      { id: "act-feedback", group: "Actions", label: "Send feedback", icon: <CircleHelp size={16} />, keywords: "contact help bug", run: () => setShowFeedbackModal(true) },
    ];
    if (!user) items.push({ id: "act-signin", group: "Actions", label: "Sign in to sync", icon: <LogIn size={16} />, keywords: "account cloud backup", run: () => setShowSignInModal(true) });

    for (const view of APP_VIEWS) {
      const entry = view === "settings" ? { label: "Settings", icon: <SettingsIcon size={16} /> } : navEntry(view);
      items.push({ id: `view-${view}`, group: "Go to", label: entry.label, icon: entry.icon, hint: activeView === view ? "You are here" : undefined, run: () => setActiveView(view) });
    }

    const months = Object.keys(ledger.months).sort().reverse();
    for (const key of months) {
      items.push({ id: `month-${key}`, group: "Months", label: formatMonth(key), icon: <CalendarDays size={16} />, hint: key === ledger.selectedMonth ? "Open now" : undefined, run: () => goToMonth(key) });
    }

    const categories = new Set<string>();
    for (const key of months) for (const e of ledger.months[key].expenses) if (e.category) categories.add(e.category);
    for (const category of categories) {
      items.push({ id: `cat-${category}`, group: "Categories", label: category, icon: <Tag size={16} />, hint: "Show in this month", run: () => { setActiveView("ledger"); setQuery(category); } });
    }
    return items;
  }

  function paletteSearch(q: string): PaletteItem[] {
    const needle = q.toLowerCase();
    const found: PaletteItem[] = [];
    const months = Object.keys(ledger.months).sort().reverse();
    for (const key of months) {
      const month = ledger.months[key];
      const rows: { id: string; name: string; amount: number; kind: "income" | "expense"; raw?: string }[] = [
        ...month.incomes.map((i) => ({ id: i.id, name: i.source, amount: i.amount, kind: "income" as const, raw: i.imported?.originalDescription })),
        ...month.expenses.map((e) => ({ id: e.id, name: e.name, amount: e.amount, kind: "expense" as const, raw: e.imported?.originalDescription })),
      ];
      for (const row of rows) {
        if (!row.name.toLowerCase().includes(needle) && !(row.raw ?? "").toLowerCase().includes(needle)) continue;
        found.push({
          id: `tx-${key}-${row.id}`,
          group: "Transactions",
          label: row.name || "(no name)",
          keywords: row.raw,
          icon: <ReceiptText size={16} />,
          hint: `${formatMonth(key)} \u00b7 ${ledger.privacyMode ? "\u2022\u2022\u2022" : moneyFormatter.format(row.kind === "income" ? row.amount : -row.amount)}`,
          run: () => openPeek({ kind: row.kind, id: row.id, monthKey: key }, null),
        });
        if (found.length >= 40) return found;
      }
    }
    return found;
  }
  const navItems = [...coreNavItems.map((item) => item.id), ...TOOL_VIEWS].filter(inSidebar).map(navEntry);
  // Everything out of the sidebar, listed under More tools: hidden everyday pages first, then tools.
  // Viewing one (from there, a widget or a link) doesn't add it back; the page's banner offers that.
  const offSidebar: AppView[] = [...HIDEABLE_VIEWS.filter((view) => hiddenViews.includes(view)), ...TOOL_VIEWS.filter((tool) => !toolPrefs.pinned.includes(tool))];
  const toolBadge = unseenSuggestionCount(toolPrefs, suggestedTools);
  const offSidebarActive = canHide(activeView) && !inSidebar(activeView) ? activeView : null;
  const insightChartTitle =
    insightChartView === "cash-flow"
      ? "Cash flow volatility"
      : insightChartView === "net-worth"
        ? "Net worth outlook"
        : "Monthly cash flow";
  const userName =
    (typeof user?.user_metadata.name === "string" && user.user_metadata.name) ||
    user?.email?.split("@")[0] ||
    "Secure user";
  const userAvatar = typeof user?.user_metadata.avatar_url === "string" ? user.user_metadata.avatar_url : "";

  if (showLanding) {
    // The feedback modal lives in the main shell below, but the landing page
    // (and first-time visitors arriving via /#feedback) never reach it, so
    // "Contact us" would set state with nothing rendered. Render it here too.
    return (
      <>
        <LandingPage region={landingRegion} onEnter={() => setShowLanding(false)} onFeedback={() => setShowFeedbackModal(true)} />
        {showFeedbackModal && (
          <FeedbackModal
            userId={user?.id}
            onDismiss={() => setShowFeedbackModal(false)}
          />
        )}
      </>
    );
  }

  if (authLoading || !hydrated) {
    return <AuthGate mode="loading" onSignIn={handleSignIn} working={authWorking} configured={isSupabaseConfigured()} />;
  }

  return (
    <div className={`appShell ${ledger.privacyMode ? "privacy-on" : ""} ${animationsEnabled ? "motion-on" : "motion-off"}${focusMode ? " focusMode" : ""}${fileDrag ? " fileDrag" : ""}${arrivalOrder.size ? " arriving" : ""}`}
      style={arrivalOrder.size ? ({ "--arrive-n": Math.min(arrivalOrder.size, 24) } as CSSProperties) : undefined}
    >
      <input
        ref={fileInputRef}
        className="hiddenFile"
        type="file"
        accept="application/json,.json"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void importJson(file);
        }}
      />
      <input
        ref={csvInputRef}
        className="hiddenFile"
        type="file"
        accept="text/csv,.csv,.ofx,.qfx,.qif,.xml,text/xml,application/xml,.txt,application/pdf,.pdf"
        aria-label="Import a bank statement file"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void importStatementFile(file);
        }}
      />

      {fileDrag && (
        <div className="dropOverlay" aria-hidden="true">
          <div className="dropOverlayCard">
            <Upload size={26} />
            <strong>Drop your statement to import it</strong>
            <span>CSV, OFX, QIF, CAMT or PDF. It stays on this device.</span>
          </div>
        </div>
      )}

      {peek && (() => {
        const month = ledger.months[peek.monthKey];
        const entry = peek.kind === "income" ? month?.incomes.find((i) => i.id === peek.id) : month?.expenses.find((e) => e.id === peek.id);
        if (!entry) return null;
        return (
          <TransactionPeek
            kind={peek.kind}
            entry={entry}
            monthLabel={formatMonth(peek.monthKey)}
            account={ledger.accounts.find((a) => a.id === entry.accountId)}
            formatter={moneyFormatter}
            privacy={ledger.privacyMode}
            onClose={closePeek}
            onShowInLedger={promotePeek}
            onRemove={
              peek.monthKey === ledger.selectedMonth
                ? () => {
                    const target = peek;
                    setPeek(null);
                    if (target.kind === "income") removeIncome(target.id);
                    else removeExpense(target.id);
                  }
                : undefined
            }
          />
        );
      })()}

      {paletteOpen && (
        <CommandPalette
          onClose={() => setPaletteOpen(false)}
          items={paletteItems()}
          searchMore={paletteSearch}
          onRun={(item) => track("palette_action", { group: item.group })}
        />
      )}

      {mobileNavOpen && <div className="navSheetBackdrop" onClick={() => setMobileNavOpen(false)} aria-hidden="true" />}

      <aside
        className={mobileNavOpen ? "sideNav open" : "sideNav"}
        aria-label="Primary"
        onClick={(event) => {
          // Picking a page (or anything that opens over the app) puts the sheet away.
          if ((event.target as HTMLElement).closest(".navItem, .navToolOpen, .sideTutorialBtn, .sideSignInBtn, .viewHomepageBtn")) setMobileNavOpen(false);
        }}
      >
        <div className="navSheetHeader">
          <span className="navSheetGrip" aria-hidden="true" />
          <strong>Menu</strong>
          <button className="iconButton" type="button" onClick={() => setMobileNavOpen(false)} aria-label="Close menu">
            <X size={19} />
          </button>
        </div>
        <div className="brandCluster">
          <img src="/icon.svg" alt="" width="36" height="36" style={{borderRadius: '10px', flexShrink: 0}} aria-hidden="true" />
          <div>
            <h1>The Income Tracker</h1>
          </div>
        </div>



        <nav className="navStack">
          {navItems.map((item) => (
            <button
              key={item.id}
              className={activeView === item.id ? "navItem active" : "navItem"}
              type="button"
              onClick={() => setActiveView(item.id)}
              onContextMenu={(event) => {
                if (!canHide(item.id)) return;
                event.preventDefault();
                setNavMenu({ view: item.id, x: event.clientX, y: event.clientY });
              }}
              aria-pressed={activeView === item.id}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
          <button
            key="settings"
            className={activeView === "settings" ? "navItem active" : "navItem"}
            type="button"
            onClick={() => setActiveView("settings")}
            aria-pressed={activeView === "settings"}
          >
            <SettingsIcon size={20} />
            Settings
          </button>
        </nav>

        {navMenu && (
          <div
            className="navContextMenu"
            role="menu"
            aria-label={`${navEntry(navMenu.view).label} options`}
            style={{ left: Math.min(navMenu.x, window.innerWidth - 200), top: Math.min(navMenu.y, window.innerHeight - 60) }}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              role="menuitem"
              autoFocus
              onClick={() => {
                const label = navEntry(navMenu.view).label;
                setSidebarItem(navMenu.view, false);
                setNavMenu(null);
                setToast(`${label} hidden — add it back from More tools`);
              }}
            >
              <EyeOff size={15} />
              Hide from sidebar
            </button>
          </div>
        )}

        {offSidebar.length > 0 && (
          <div className="navTools">
            <button
              className={toolsTrayOpen ? "navToolsToggle open" : "navToolsToggle"}
              type="button"
              onClick={toggleToolsTray}
              aria-expanded={toolsTrayOpen}
              aria-controls="navToolsTray"
            >
              <Plus size={16} />
              More tools
              {toolBadge > 0 && (
                <span className="navToolsBadge" aria-label={`${toolBadge} suggested for you`}>
                  {toolBadge}
                </span>
              )}
              <ChevronDown size={15} className="navToolsChevron" aria-hidden="true" />
            </button>
            {toolsTrayOpen && (
              <ul className="navToolsTray" id="navToolsTray" aria-label="Pages you can add to the sidebar">
                {offSidebar.map((tool) => {
                  const item = navEntry(tool);
                  const reason = isToolView(tool) ? suggestedTools[tool] : undefined;
                  return (
                    <li key={tool} className={reason ? "navToolRow suggested" : "navToolRow"}>
                      <button
                        className="navToolOpen"
                        type="button"
                        onClick={() => {
                          setActiveView(tool);
                          setToolsTrayOpen(false);
                        }}
                      >
                        <span className="navToolIcon" aria-hidden="true">{item.icon}</span>
                        <span className="navToolText">
                          <strong>{item.label}</strong>
                          {reason && <em>{reason}</em>}
                          <small>{item.blurb}</small>
                        </span>
                      </button>
                      <button className="navToolAdd" type="button" onClick={() => setSidebarItem(tool, true)} aria-label={`Add ${item.label} to sidebar`} data-tip="Add to sidebar">
                        <Plus size={15} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        <div className={`saveStatusChip ${saveState}`} role="status" aria-live="off">
          <span className="saveDot" aria-hidden="true" />
          {saveState === "saved"
            ? user
              ? "Synced to cloud"
              : "Saved on this device"
            : saveState === "saving"
              ? "Saving…"
              : saveState === "loading"
                ? "Loading…"
                : saveState === "update"
                  ? "Reload to keep syncing"
                  : "Offline — saved here only"}
        </div>

        <button
          className="sideTutorialBtn"
          type="button"
          onClick={() => setTutorialView(activeView)}
          data-tip={`Replay the ${tutorialsFor(region)[activeView].badge} tutorial`}
        >
          <GraduationCap size={16} />
          Tutorial
        </button>

        {user ? (
          <UserProfilePopup
            userName={userName}
            userAvatar={userAvatar}
            userEmail={user.email ?? ""}
            onSignOut={handleSignOut}
            authWorking={authWorking}
          />
        ) : (
          <button className="sideSignInBtn" type="button" onClick={() => setShowSignInModal(true)}>
            <LogIn size={16} />
            <div>
              <span>Sign in to sync</span>
              <small>Save your data to the cloud</small>
            </div>
          </button>
        )}
        <button
          className="viewHomepageBtn"
          type="button"
          onClick={() => { localStorage.removeItem("hasSeenLanding"); setShowLanding(true); }}
        >
          View homepage
        </button>
      </aside>

      {/* Phones get the everyday pages as a tab bar (a rail on an unfolded foldable or small
          tablet); everything else in the sidebar is one tap away under More. */}
      <nav className="tabBar" aria-label="Quick navigation" aria-hidden={mobileNavOpen || undefined}>
        {navItems.slice(0, 6).map((item, index) => (
          <button
            key={item.id}
            className={`tabBarItem${activeView === item.id ? " active" : ""}${index >= 4 ? " wideOnly" : ""}`}
            type="button"
            onClick={() => {
              if (activeView === item.id) window.scrollTo({ top: 0, behavior: "smooth" });
              else setActiveView(item.id);
            }}
            aria-current={activeView === item.id ? "page" : undefined}
            tabIndex={mobileNavOpen ? -1 : undefined}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
        <button
          className={`tabBarItem tabBarMore${mobileNavOpen || !navItems.slice(0, 6).some((item) => item.id === activeView) ? " active" : ""}${
            navItems.slice(4, 6).some((item) => item.id === activeView) ? " activeNarrow" : ""
          }`}
          type="button"
          onClick={() => setMobileNavOpen((open) => !open)}
          aria-expanded={mobileNavOpen}
          aria-label="More"
          tabIndex={mobileNavOpen ? -1 : undefined}
        >
          <Menu size={20} />
          <span>More</span>
          {toolBadge > 0 && <i className="tabBarBadge" aria-hidden="true" />}
        </button>
      </nav>

      <div className="workspace">
        <header className={pageScrolled ? "appBar scrolled" : "appBar"}>
          {/* The page names itself in its own header below, so the bar only carries controls:
              the month switcher on the Ledger, and the country, theme and privacy toggles. */}
          <div className="appBarTitle">
            <button
              className="iconButton focusToggle"
              type="button"
              onClick={() => setFocusMode((on) => !on)}
              aria-pressed={focusMode}
              aria-label={focusMode ? "Show sidebar" : "Hide sidebar"}
              aria-keyshortcuts={SHORTCUTS.focusMode.aria}
              data-tip={focusMode ? "Show sidebar" : "Hide sidebar"}
            >
              {focusMode ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
            </button>
            <img className="appBarBrand" src="/icon.svg" alt="" width="28" height="28" aria-hidden="true" />
            {activeView !== "ledger" && (
              <span className="appBarPage" aria-hidden="true">
                {activeView === "settings" ? "Settings" : navEntry(activeView).label}
              </span>
            )}
            {activeView === "ledger" && (
              <div className="monthSwitch" aria-label="Selected month">
                <button className="iconButton" type="button" onClick={() => changeMonth(-1)} aria-label="Previous month" aria-keyshortcuts="Alt+ArrowLeft">
                  <ChevronLeft size={19} />
                </button>
                <div className="monthLabel">
                  <strong>{formatMonth(ledger.selectedMonth)}</strong>
                </div>
                <button className="iconButton" type="button" onClick={() => changeMonth(1)} aria-label="Next month" aria-keyshortcuts="Alt+ArrowRight">
                  <ChevronRight size={19} />
                </button>
              </div>
            )}
          </div>

          {activeView === "ledger" && (
            <label className="searchShell">
              <Search size={18} />
              <input
                ref={searchInputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search transactions or #tags..."
                aria-label="Search transactions"
                list="ledger-tag-suggestions"
                aria-keyshortcuts={SHORTCUTS.search.aria}
              />
              <datalist id="ledger-tag-suggestions">
                {query.startsWith("#") && allTags(ledger.months).slice(0, 12).map(({ tag }) => <option key={tag} value={`#${tag}`} />)}
              </datalist>
            </label>
          )}

          <div className="topActions">
            <button className="paletteButton" type="button" onClick={() => { setPaletteOpen(true); track("palette_opened", {}); }} aria-keyshortcuts={SHORTCUTS.palette.aria} aria-haspopup="dialog">
              <Search size={16} aria-hidden="true" />
              <span>Go to or do anything</span>
              <kbd>{isAppleDevice ? "⌘" : "Ctrl"} K</kbd>
            </button>
            <label className="currencyControl countryControl">
              <span>{currencySymbol}</span>
              <select value={ledger.country} onChange={(event) => changeCountry(event.target.value as CountryCode)} aria-label="Country">
                {countryOptions.map((option) => (
                  <option value={option.code} key={option.code}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="countryChevron" size={14} aria-hidden="true" />
            </label>
            <button
              className="iconButton"
              type="button"
              onClick={() => setTheme((current) => (current === "dark" ? "light" : "dark"))}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              data-tip={theme === "dark" ? "Light mode" : "Dark mode"}
            >
              {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <button
              className={ledger.privacyMode ? "iconButton active" : "iconButton"}
              type="button"
              onClick={() => updateLedger((current) => ({ ...current, privacyMode: !current.privacyMode }))}
              aria-label={ledger.privacyMode ? "Show amounts" : "Hide amounts"}
              data-tip={ledger.privacyMode ? "Show amounts" : "Hide amounts"}
            >
              {ledger.privacyMode ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
        </header>

        <main className="contentCanvas">
          {offSidebarActive && (
            <div className="toolPinBanner" role="note">
              <span>
                <strong>{navEntry(offSidebarActive).label}</strong> isn't in your sidebar.
              </span>
              <button className="linkButton" type="button" onClick={() => setSidebarItem(offSidebarActive, true)}>
                <Plus size={14} />
                Add to sidebar
              </button>
            </div>
          )}

          {activeView === "dashboard" && (
            <section className="viewStack" aria-label="Dashboard">
              <div className="pageHeader compactHeader">
                <div>
                  {/* Customise sits with the page title, apart from the month's figure on the right:
                      one changes the page, the other is what the page tells you. */}
                  <div className="pageTitleRow">
                    <h2>Dashboard</h2>
                    <LayoutEditButton page="dashboard" editing={layoutEditing === "dashboard"} onToggle={() => setLayoutEditing((current) => (current === "dashboard" ? null : "dashboard"))} t={t} />
                    {layoutEditing !== "dashboard" && <DashboardExportControls month={ledger.selectedMonth} label={formatMonth(ledger.selectedMonth)} notify={setToast} />}
                  </div>
                  <p>Your money at a glance — this month and where it&rsquo;s heading.</p>
                </div>
                <div className="pageHeaderSide">
                  <div className="netBlock">
                    <span>Left this month</span>
                    <strong className={projection.monthlySurplus >= 0 ? "positiveText sensitive" : "negativeText sensitive"}>
                      <AnimatedCurrency value={projection.monthlySurplus} formatter={moneyFormatter} />
                    </strong>
                  </div>
                </div>
              </div>

              {(() => {
                const today = new Date();
                const previousKey = shiftMonth(getMonthKey(today), -1);
                const previous = ledger.months[previousKey];
                const previousMonthHasImports = Boolean(
                  previous && (previous.expenses.some((entry) => entry.imported) || previous.incomes.some((entry) => entry.imported)),
                );
                const show = shouldShowNewMonthNudge({
                  today,
                  previousMonthHasImports,
                  hasImportedBefore: ledger.importBatches.length > 0,
                  hasBank: Boolean(bankSlug),
                  dismissedMonth: nudgeDismissedMonth,
                });
                if (!show) return null;
                const dismiss = () => {
                  const key = getMonthKey(today);
                  setNudgeDismissedMonth(key);
                  try {
                    localStorage.setItem(NUDGE_DISMISSED_KEY, key);
                  } catch {
                    // Storage unavailable; the nudge returns next load, which is acceptable.
                  }
                  track("new_month_nudge", { action: "dismiss" });
                };
                return (
                  <NewMonthNudge
                    bankSlug={bankSlug}
                    previousMonthLabel={formatMonth(previousKey).replace(/ \d{4}$/, "")}
                    onBankChange={setBankSlug}
                    onImport={() => {
                      track("new_month_nudge", { action: "import" });
                      csvInputRef.current?.click();
                    }}
                    onGuideOpened={() => track("new_month_nudge", { action: "guide" })}
                    onDismiss={dismiss}
                  />
                );
              })()}

              {!installDismissed && !isStandalone() && visitCount >= 2 && (installEvent || isIosSafari()) && (
                <InstallBanner
                  mode={installEvent ? "prompt" : "ios"}
                  onInstall={() => {
                    if (!installEvent) return;
                    track("install_prompt", { action: "shown" });
                    void installEvent.prompt().then(() =>
                      installEvent.userChoice.then((choice) => {
                        track("install_prompt", { action: choice.outcome });
                        if (choice.outcome === "dismissed") {
                          writeFlag(INSTALL_DISMISSED_KEY);
                          setInstallDismissed(true);
                        }
                        setInstallEvent(null);
                      }),
                    );
                  }}
                  onDismiss={() => {
                    track("install_prompt", { action: installEvent ? "dismissed" : "ios_hint" });
                    writeFlag(INSTALL_DISMISSED_KEY);
                    setInstallDismissed(true);
                  }}
                />
              )}

              {/* Out of the way while the layout is being customised; back once it is done. */}
              {!checklistDismissed && layoutEditing !== "dashboard" && (
                <GettingStartedCard
                  items={[
                    {
                      id: "income",
                      label: "Add your income",
                      hint: "Salary or anything else coming in",
                      done: setupProgress.income,
                      action: () => {
                        setActiveView("ledger");
                        focusNextFrame(incomeSourceInputRef);
                      },
                    },
                    {
                      id: "expenses",
                      label: "Add regular spending",
                      hint: "Rent, bills, groceries — rough is fine",
                      done: setupProgress.expenses,
                      action: () => {
                        setActiveView("ledger");
                        focusNextFrame(expenseNameInputRef);
                      },
                    },
                    {
                      id: "account",
                      label: "Add an account",
                      hint: "Savings, cards and loans build your net worth",
                      done: setupProgress.account,
                      action: () => setActiveView("accounts"),
                    },
                    {
                      id: "pay",
                      label: region === "US" ? "Estimate your paycheck" : "Estimate your take-home pay",
                      hint: region === "US" ? "Gross salary → net after federal, state and FICA" : "Gross salary → net after tax, NI and student loan",
                      done: setupProgress.pay,
                      action: () => setActiveView("pay"),
                    },
                    {
                      id: "goal",
                      label: "Set a savings goal",
                      hint: "See when you'll reach it",
                      done: setupProgress.goal,
                      action: () => setActiveView("goals"),
                    },
                    {
                      id: "import",
                      label: "Import a bank statement",
                      hint: "Fill a whole month from a CSV or PDF in seconds",
                      done: setupProgress.imported,
                      action: () => csvInputRef.current?.click(),
                    },
                    // Late items that appear once they make sense (features.ts).
                    ...featureChecklistItems(featureContext, forecastOpened).map((item) => ({
                      ...item,
                      action: item.id === "budget" ? startBiggestBudget : () => setActiveView("forecast"),
                    })),
                  ]}
                  onRestartSetup={() => setOnboardingOpen(true)}
                  onDismiss={() => {
                    writeFlag(GETTING_STARTED_KEY);
                    setChecklistDismissed(true);
                  }}
                />
              )}

              {/* One new prompt at a time: What's new waits while widget suggestions are showing. */}
              {whatsNew.length > 0 && layoutEditing !== "dashboard" && (widgetRecsRetired || widgetRecs.length === 0) && (
                <WhatsNewCard
                  features={whatsNew}
                  onShow={(feature) => {
                    seeWhatsNew([feature.id]);
                    track("whats_new", { action: "show", id: feature.id });
                    setActiveView(feature.whatsNew.view);
                    spotlight(feature.whatsNew.target);
                  }}
                  onDismiss={() => {
                    seeWhatsNew(whatsNew.map((feature) => feature.id));
                    track("whats_new", { action: "dismiss" });
                  }}
                />
              )}

              {!widgetRecsRetired && layoutEditing !== "dashboard" && widgetRecs.length > 0 && (
                <section className="widgetRecs" aria-label="Suggested widgets">
                  <div className="widgetRecsHead">
                    <Sparkles size={15} aria-hidden="true" />
                    <strong>Suggested for you</strong>
                    <span>Widgets your data can fill now</span>
                  </div>
                  <ul>
                    {widgetRecs.map((rec) => {
                      const title = widgetDefinition("dashboard", rec.id)?.title[region] ?? rec.id;
                      return (
                        <li key={rec.id}>
                          <div className="widgetRecText">
                            <strong>{title}</strong>
                            <small>{rec.reason}</small>
                          </div>
                          <button
                            className="commandButton widgetRecAdd"
                            type="button"
                            aria-label={`Add ${title} widget`}
                            onClick={() => {
                              changeLayout("dashboard", "add", (layout) => addWidget(layout, "dashboard", region, rec.id));
                              window.requestAnimationFrame(() => document.querySelector(`[data-widget-id="${rec.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
                            }}
                          >
                            <Plus size={14} />
                            Add
                          </button>
                          <button className="iconButton" type="button" aria-label={`Dismiss the ${title} suggestion`} data-tip="Not now" onClick={() => dismissWidgetRec(rec.id)}>
                            <X size={15} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              <WidgetGrid
                page="dashboard"
                region={region}
                layout={dashboardLayout}
                editing={layoutEditing === "dashboard"}
                hidden={hiddenWidgets(dashboardLayout, "dashboard", region)}
                render={renderDashboardWidget}
                onMove={(id, delta) => changeLayout("dashboard", "move", (layout) => moveWidget(layout, id, delta))}
                onDrop={(id, targetId, edge) => changeLayout("dashboard", "move", (layout) => moveWidgetBefore(layout, id, targetId, edge))}
                onResize={(id, direction) => changeLayout("dashboard", "resize", (layout) => cycleWidgetSize(layout, "dashboard", id, direction))}
                onSetSize={(id, size) => changeLayout("dashboard", "resize", (layout) => resizeWidget(layout, "dashboard", id, size))}
                onRemove={(id) => changeLayout("dashboard", "remove", (layout) => removeWidget(layout, id))}
                onAdd={(id) => changeLayout("dashboard", "add", (layout) => addWidget(layout, "dashboard", region, id))}
                onReset={() => changeLayout("dashboard", "reset", () => starterLayout("dashboard", region))}
              />
              {layoutEditing === "dashboard" && <FloatingLayoutDone onDone={() => setLayoutEditing(null)} />}
            </section>
          )}

          {activeView === "ledger" && (
            <section className="viewStack" aria-label="Ledger">
              {tagSummary && (
                <div className="tagSummary" role="status">
                  <Hash size={15} aria-hidden="true" />
                  <span>
                    <strong>#{tagSummary.tag}</strong>{" "}
                    {tagSummary.count ? (
                      <>
                        {tagSummary.count} transaction{tagSummary.count === 1 ? "" : "s"} across {tagSummary.months.length} month
                        {tagSummary.months.length === 1 ? "" : "s"}:{" "}
                        <b className={ledger.privacyMode ? "masked" : undefined}>{moneyFormatter.format(tagSummary.spent)}</b> spent
                        {tagSummary.received > 0 && (
                          <>
                            , <b className={ledger.privacyMode ? "masked" : undefined}>{moneyFormatter.format(tagSummary.received)}</b> in
                          </>
                        )}
                        . Showing {formatMonth(ledger.selectedMonth)}.
                      </>
                    ) : (
                      "isn't on any transaction yet. Add it to a name, like “Hotel #" + tagSummary.tag + "”."
                    )}
                  </span>
                  <button className="linkButton" type="button" onClick={() => setQuery("")}>
                    Clear
                  </button>
                </div>
              )}
              <div className="pageHeader">
                <div>
                  <h2>Ledger</h2>
                  <p>Money in and money out this month. Rough numbers are fine. Drop a bank statement anywhere to import it.</p>
                </div>
                {/* Import sits top right so the ledger itself answers "how do I bring my bank in?"
                    without a trip to Settings or the command palette. */}
                <div className="pageHeaderSide ledgerHeaderSide">
                  <button
                    className="commandButton layoutEditButton"
                    type="button"
                    onClick={() => {
                      track("ledger_import_click", {});
                      csvInputRef.current?.click();
                    }}
                    title="Import a CSV, OFX, QIF, CAMT (XML) or PDF bank statement. You can also drop the file anywhere on the page."
                  >
                    <Upload size={15} />
                    Import
                  </button>
                  <div className="netBlock">
                    <span>Left this month</span>
                    <strong className={projection.monthlySurplus >= 0 ? "positiveText sensitive" : "negativeText sensitive"}>
                      {projection.monthlySurplus >= 0 ? "+ " : "- "}
                      <AnimatedCurrency value={Math.abs(projection.monthlySurplus)} formatter={moneyFormatter} />
                    </strong>
                  </div>
                </div>
              </div>

              {stagedFeedCount > 0 && (
                <div className="seededBanner feedBanner" role="status">
                  <CreditCard size={15} />
                  <span>
                    {stagedFeedCount} new bank transaction{stagedFeedCount === 1 ? "" : "s"} arrived from your connected accounts.
                  </span>
                  <button className="commandButton" type="button" disabled={feedsBusy} onClick={() => void reviewBankFeed()}>
                    Review
                  </button>
                </div>
              )}

              {duplicateGroups.slice(0, 3).map((group) => (
                <div className="seededBanner duplicateBanner" role="status" key={group.id}>
                  <AlertCircle size={15} />
                  <span>{describeDuplicateGroup(group, moneyFormatter)}</span>
                  <button className="commandButton" type="button" onClick={() => resolveDuplicateGroup(group, "merge")}>
                    {group.reason === "planned" ? "Merge" : "Remove one"}
                  </button>
                  <button className="commandButton" type="button" onClick={() => resolveDuplicateGroup(group, "keep")}>
                    Keep both
                  </button>
                </div>
              ))}
              {duplicateGroups.length > 3 && (
                <p className="panelHint">
                  {duplicateGroups.length - 3} more possible duplicate{duplicateGroups.length - 3 === 1 ? "" : "s"} this month.
                </p>
              )}

              {showSeededBanner && (
                <div className="seededBanner" role="status">
                  <Repeat size={15} />
                  <span>
                    {seededEntryCount} recurring {seededEntryCount === 1 ? "item" : "items"} added automatically from last month — deleting one stops it repeating.
                  </span>
                  <button
                    className="iconButton"
                    type="button"
                    aria-label="Dismiss recurring items notice"
                    onClick={() => setSeededBannerDismissed((current) => new Set(current).add(ledger.selectedMonth))}
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <div className="quickAddBar">
                <Sparkles size={16} aria-hidden="true" />
                <input
                  value={quickAddInput}
                  placeholder={
                    region === "US"
                      ? "Quick add — try “starbucks 4.35”, “salary 3400 recurring”, or “target 42.61 yesterday”"
                      : "Quick add — try “costa 4.35”, “salary 2400 recurring”, or “tesco 42.61 yesterday”"
                  }
                  aria-label="Quick add transaction"
                  onChange={(event) => setQuickAddInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addQuickEntry();
                    }
                    if (event.key === "Escape") setQuickAddInput("");
                  }}
                />
                {quickAddPreview && (
                  quickAddPreview.ok ? (
                    <button className="quickAddPreview" type="button" onClick={addQuickEntry}>
                      <span className={quickAddPreview.draft.kind === "income" ? "positiveText" : "negativeText"}>
                        {quickAddPreview.draft.kind === "income" ? "+" : "−"}
                        {moneyFormatter.format(quickAddPreview.draft.amount)}
                      </span>
                      <strong>{capitalizeFirst(quickAddPreview.draft.description)}</strong>
                      {quickAddPreview.draft.kind === "expense" && quickAddPreview.draft.category && quickAddPreview.draft.category !== "Unsorted" && (
                        <em>{quickAddPreview.draft.category}</em>
                      )}
                      {quickAddPreview.draft.recurring && <Repeat size={12} aria-label="Recurring" />}
                      <Check size={14} />
                    </button>
                  ) : (
                    <span className="quickAddHint">{quickAddPreview.error}</span>
                  )
                )}
              </div>

              {(() => {
                const due = duePlans(ledger);
                if (!due.length || duePlansDismissed === isoToday()) return null;
                const otherMonths = [...new Set(due.map((plan) => plan.monthKey))].filter((key) => key !== ledger.selectedMonth).sort();
                const monthsLabel = otherMonths.length
                  ? [...new Set(due.map((plan) => plan.monthKey))].sort().map((key) => formatMonth(key).replace(/ \d{4}$/, "")).join(", ").replace(/, ([^,]*)$/, " and $1")
                  : undefined;
                return (
                  <DuePlansCard
                    plans={due}
                    monthsLabel={monthsLabel}
                    onMarkAll={() => {
                      updateLedger((current) => markPlansPaid(current, duePlans(current)));
                      track("plan_marked_paid", { scope: "all" });
                      setToast(due.length === 1 ? "Marked as paid" : `${due.length} marked as paid`);
                    }}
                    onAlways={() => setAutoConfirmPlans(true)}
                    onDismiss={() => {
                      const today = isoToday();
                      setDuePlansDismissed(today);
                      try {
                        localStorage.setItem(DUE_PLANS_DISMISSED_KEY, today);
                      } catch {
                        // Storage unavailable; the card returns next load.
                      }
                    }}
                  />
                );
              })()}

              {statementNotify === null &&
                ledger.importBatches.length > 0 &&
                notificationsSupported() &&
                Notification.permission !== "denied" && (
                  <NotifyOptInCard
                    onEnable={() => void changeStatementNotify(true)}
                    onDismiss={() => {
                      writeStatementNotifyPref("off");
                      setStatementNotify("off");
                      track("statement_notification", { action: "declined" });
                    }}
                  />
                )}

              <section className="monthlyGrid" aria-label="Monthly inputs and outputs">
                <Panel
                  title="Income"
                  total={projection.monthlyIncome}
                  tone="income"
                  count={currentMonth.incomes.length}
                  privacy={ledger.privacyMode}
                  formatter={moneyFormatter}
                  action={
                    currentMonth.incomes.length > 1 ? (
                      <label className="panelSort">
                        <ArrowUpDown size={13} aria-hidden="true" />
                        <select value={incomeSort} aria-label="Order income by" onChange={(event) => setIncomeSort(event.target.value as IncomeSortMode)}>
                          {INCOME_SORT_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : undefined
                  }
                >
                  <div className="tableHeader incomeHeader">
                    <span>Source</span>
                    <span>Amount</span>
                    <span />
                  </div>
                  <div className="rowStack incomeGroups">
                    {visibleIncomes.length ? (
                      buildIncomeGroups(visibleIncomes).map((group) => {
                        const renderIncome = (income: IncomeEntry) => (
                          <IncomeRow
                            key={income.id}
                            income={income}
                            account={accountById.get(income.accountId ?? "")}
                            {...entryTiming(income)}
                            onMarkPaid={() => markEntryPaid("income", income.id)}
                            onCycleAccount={() => cycleEntryAccount("income", income.id)}
                            privacy={ledger.privacyMode}
                            symbol={currencySymbol}
                            dragging={draggingIncomeId === income.id}
                            dropState={
                              incomeDropPreview?.type === "reorder" && incomeDropPreview.targetId === income.id
                                ? incomeDropPreview.edge
                                : incomeDropPreview?.type === "combine" && incomeDropPreview.targetId === income.id
                                  ? "combine"
                                  : undefined
                            }
                            onDragStart={() => setDraggingIncomeId(income.id)}
                            onDragOver={(event) => previewIncomeDrop(event, income)}
                            onDragEnd={clearIncomeDragState}
                            onDrop={() => dropOnIncome(income)}
                            onMove={(direction) => moveIncomeByKeyboard(income.id, direction)}
                            onChange={(patch) => updateIncome(income.id, patch)}
                            onRenamed={(previousName) => offerRenameAll("income", income.id, previousName)}
                            onRemove={() => removeIncome(income.id)}
                            onPeek={(origin) => openPeek({ kind: "income", id: income.id, monthKey: ledger.selectedMonth }, origin)}
                            arriveIndex={arrivalOrder.get(income.id)}
                            quietAccount={isUsualAccount(income.accountId)}
                          />
                        );
                        // Ungrouped income stays a plain row, exactly as before groups existed.
                        if (!group.category) return group.items.map(renderIncome);
                        const collapseKey = `income:${group.category}`;
                        const collapsed = collapsedCategories.has(collapseKey);
                        const dropActive = incomeDropPreview?.type === "category" && incomeDropPreview.category === group.category;
                        return (
                          <div
                            className={`expenseGroup incomeGroup${dropActive ? " categoryDropTarget" : ""}${collapsed ? " collapsed" : ""}`}
                            key={group.id}
                            style={{ "--category-color": group.color } as CSSProperties}
                            onDragOver={(event) => previewIncomeCategoryDrop(event, group.category)}
                            onDragLeave={(event) => {
                              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIncomeDropPreview(null);
                            }}
                            onDrop={(event) => {
                              if (!draggingIncomeId) return;
                              event.preventDefault();
                              event.stopPropagation();
                              dropOnIncomeCategory(group.category);
                            }}
                          >
                            <div className="expenseGroupHeader">
                              <span className="categoryEmoji" aria-hidden="true">
                                {categoryEmoji(group.category) || group.category.trim().charAt(0).toUpperCase()}
                              </span>
                              <input
                                className="categoryNameInput"
                                aria-label="Income category name"
                                defaultValue={group.category}
                                key={group.category}
                                onBlur={(event) => {
                                  const next = event.currentTarget.value.trim();
                                  if (next && next !== group.category) renameIncomeCategory(group.category, next);
                                  else event.currentTarget.value = group.category;
                                }}
                                onKeyDown={(event) => {
                                  if (event.key === "Enter") event.currentTarget.blur();
                                }}
                              />
                              <em>{group.items.length} {group.items.length === 1 ? "source" : "sources"}</em>
                              <b className={ledger.privacyMode ? "masked" : ""}>{moneyFormatter.format(group.total)}</b>
                              <span className="categoryActions">
                                <button
                                  className="categoryCollapseButton"
                                  type="button"
                                  onClick={() => toggleCategoryCollapse(collapseKey)}
                                  aria-label={`${collapsed ? "Expand" : "Collapse"} ${group.category} income category`}
                                  aria-expanded={!collapsed}
                                >
                                  {collapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                                </button>
                                <button
                                  className="categoryDeleteButton"
                                  type="button"
                                  onClick={() => deleteIncomeCategory(group.category)}
                                  aria-label={`Delete ${group.category} income category`}
                                  title="Delete category"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </span>
                            </div>
                            {!collapsed && group.items.map(renderIncome)}
                          </div>
                        );
                      })
                    ) : currentMonth.incomes.length ? (
                      <EmptyState icon={<Search size={18} />} title="No income matches" text="Clear search to see all income sources." />
                    ) : (
                      <EmptyState
                        icon={<Plus size={18} />}
                        title="Start with income"
                        text="Add salary, invoices, side work, or any money coming in this month."
                        onAction={() => focusNextFrame(incomeSourceInputRef)}
                      />
                    )}
                  </div>
                  <div className="addRow">
                    <button className="addIcon" type="button" onClick={addIncome} aria-label="Add income source">
                      <Plus size={19} />
                    </button>
                    <input
                      id="add-income-source"
                      ref={incomeSourceInputRef}
                      value={incomeDraft.source}
                      list="income-source-suggestions"
                      placeholder="Income source, e.g. Salary"
                      onChange={(event) => {
                        const source = capitalizeFirst(event.target.value);
                        // Picking a remembered merchant prefills its usual amount.
                        const remembered = merchantMemory.find("income", source);
                        setIncomeDraft((draft) => ({
                          source,
                          amount: draft.amount === "" && remembered?.stableAmount ? String(remembered.stableAmount) : draft.amount,
                        }));
                      }}
                      onKeyDown={(event) => handleDraftEnter(event, addIncome)}
                    />
                    <datalist id="income-source-suggestions">
                      {merchantMemory.suggest("income", incomeDraft.source).map((suggestion) => (
                        <option value={suggestion.label} key={suggestion.key} />
                      ))}
                    </datalist>
                    <MoneyInput
                      ariaLabel="Income amount"
                      inputRef={incomeAmountInputRef}
                      value={incomeDraft.amount}
                      symbol={currencySymbol}
                      onEnter={addIncome}
                      onChange={(value) => setIncomeDraft((draft) => ({ ...draft, amount: value }))}
                    />
                    <button className="checkButton" type="button" onClick={addIncome} aria-label="Confirm income">
                      <Check size={18} />
                    </button>
                  </div>
                </Panel>

                <Panel
                  title="Expenses"
                  total={projection.monthlyExpenses}
                  tone="expense"
                  count={currentMonth.expenses.length}
                  privacy={ledger.privacyMode}
                  formatter={moneyFormatter}
                >
                  <div className="tableHeader expenseHeader">
                    <span>Expense</span>
                    <span>Amount</span>
                    <span />
                  </div>
                  <div className="rowStack expenseGroups">
                    {visibleExpenseGroups.length ? (
                      visibleExpenseGroups.map((group) => {
                        const categoryDropActive = Boolean(
                          group.category && dropPreview?.type === "category" && dropPreview.category === group.category,
                        );
                        const categoryCollapsed = Boolean(group.category && collapsedCategories.has(group.category));
                        const categoryBudget = group.category ? findBudget(ledger.categoryBudgets, group.category) : undefined;
                        const budgetStatus = categoryBudget ? categoryBudgetStatus(categoryBudget, ledger.months, ledger.selectedMonth) : null;

                        return (
                          <div
                            className={`${group.category ? "expenseGroup" : "expenseGroup ungrouped"} ${categoryDropActive ? "categoryDropTarget" : ""} ${categoryCollapsed ? "collapsed" : ""}`}
                            key={group.id}
                            style={group.category ? ({ "--category-color": group.color } as CSSProperties) : undefined}
                            onDragOver={group.category ? (event) => previewCategoryDrop(event, group.category) : undefined}
                            onDragLeave={group.category ? handleDropLeave : undefined}
                            onDrop={
                              group.category
                                ? (event) => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    dropOnCategory(event.dataTransfer.getData("text/plain"), group.category);
                                  }
                                : undefined
                            }
                          >
                            {group.category && (
                              <div className="expenseGroupHeader">
                                {/* A folder-style header: icon tile, name, count, total, then its quiet actions.
                                    Categories without a known emoji show their initial, so every header lines up. */}
                                <span className="categoryEmoji" aria-hidden="true">
                                  {categoryEmoji(group.category) || group.category.trim().charAt(0).toUpperCase()}
                                </span>
                                <input
                                  className="categoryNameInput"
                                  aria-label="Category name"
                                  defaultValue={group.category}
                                  onBlur={(event) => renameExpenseCategory(group.category, event.target.value.trim() || group.category)}
                                  onKeyDown={(event) => {
                                    if (event.key === "Enter") event.currentTarget.blur();
                                  }}
                                />
                                <em>
                                  {group.items.length} {group.items.length === 1 ? "expense" : "expenses"}
                                  {budgetStatus && (
                                    <span className={`categoryBudgetLeft ${budgetStatus.tone}${ledger.privacyMode ? " masked" : ""}`}>
                                      {" · "}
                                      {budgetStatus.remaining >= 0
                                        ? `${moneyFormatter.format(budgetStatus.remaining)} of ${moneyFormatter.format(budgetStatus.available)} left`
                                        : `${moneyFormatter.format(-budgetStatus.remaining)} over ${moneyFormatter.format(budgetStatus.available)}`}
                                    </span>
                                  )}
                                </em>
                                <b className={ledger.privacyMode ? "masked" : ""}>{moneyFormatter.format(group.total)}</b>
                                <span className="categoryActions">
                                  <button
                                    className={categoryBudget ? "categoryBudgetButton active" : "categoryBudgetButton"}
                                    type="button"
                                    onClick={(event) => openBudgetEditor(group.category, event.currentTarget)}
                                    aria-label={categoryBudget ? `Edit ${group.category} budget` : `Set a budget for ${group.category}`}
                                    aria-haspopup="dialog"
                                    title={categoryBudget ? "Edit budget" : "Set a budget"}
                                  >
                                    <PiggyBank size={15} />
                                  </button>
                                  <button
                                    className="categoryCollapseButton"
                                    type="button"
                                    onClick={() => toggleCategoryCollapse(group.category)}
                                    aria-label={`${categoryCollapsed ? "Expand" : "Collapse"} ${group.category} category`}
                                    aria-expanded={!categoryCollapsed}
                                  >
                                    {categoryCollapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                                  </button>
                                  <button
                                    className="categoryDeleteButton"
                                    type="button"
                                    onClick={() => deleteExpenseCategory(group.category)}
                                    aria-label={`Delete ${group.category} category`}
                                    title="Delete category"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </span>
                                {budgetStatus && budgetStatus.available > 0 && (
                                  <span
                                    className={`categoryBudgetBar ${budgetStatus.tone}`}
                                    role="meter"
                                    aria-label={`${group.category} budget`}
                                    aria-valuemin={0}
                                    aria-valuemax={100}
                                    aria-valuenow={Math.round(Math.min(budgetStatus.ratio, 1) * 100)}
                                    aria-valuetext={ledger.privacyMode ? `${Math.round(budgetStatus.ratio * 100)}% used` : `${moneyFormatter.format(budgetStatus.spent + budgetStatus.planned)} of ${moneyFormatter.format(budgetStatus.available)} used`}
                                  >
                                    <i style={{ width: `${Math.min(100, (budgetStatus.spent / budgetStatus.available) * 100)}%` }} />
                                    <i
                                      className="planned"
                                      style={{ width: `${Math.max(0, Math.min(100, ((budgetStatus.spent + budgetStatus.planned) / budgetStatus.available) * 100) - Math.min(100, (budgetStatus.spent / budgetStatus.available) * 100))}%` }}
                                    />
                                  </span>
                                )}
                                {budgetStatus && (
                                  <span className={`categoryBudgetCaption ${budgetStatus.tone}${ledger.privacyMode ? " masked" : ""}`} aria-hidden="true">
                                    {budgetStatus.remaining >= 0
                                      ? `${moneyFormatter.format(budgetStatus.remaining)} of ${moneyFormatter.format(budgetStatus.available)} left`
                                      : `${moneyFormatter.format(-budgetStatus.remaining)} over ${moneyFormatter.format(budgetStatus.available)}`}
                                  </span>
                                )}
                              </div>
                            )}
                            {!categoryCollapsed && group.items.map((expense) => {
                              const dropState: ExpenseDropState | undefined =
                                dropPreview?.type === "reorder" && dropPreview.targetId === expense.id
                                  ? dropPreview.edge
                                  : dropPreview?.type === "combine" && dropPreview.targetId === expense.id
                                    ? "combine"
                                    : undefined;

                              return (
                                <ExpenseRow
                                  key={expense.id}
                                  expense={expense}
                                  account={accountById.get(expense.accountId ?? "")}
                                  {...entryTiming(expense)}
                                  onMarkPaid={() => markEntryPaid("expense", expense.id)}
                                  onCycleAccount={() => cycleEntryAccount("expense", expense.id)}
                                  privacy={ledger.privacyMode}
                                  formatter={moneyFormatter}
                                  symbol={currencySymbol}
                                  linkedAccountName={expense.debtAccountId ? debtAccountNameById.get(expense.debtAccountId) : undefined}
                                  savingsAccountName={expense.toAccountId ? accountNameById.get(expense.toAccountId) : undefined}
                                  dragging={draggingExpenseId === expense.id}
                                  grouping={groupingSourceId === expense.id}
                                  dropState={dropState}
                                  onDragStart={() => setDraggingExpenseId(expense.id)}
                                  onDragOverExpense={(event) => previewExpenseDrop(event, expense)}
                                  onDragEnd={clearDragState}
                                  onDropOnExpense={(sourceId) => dropOnExpense(sourceId, expense)}
                                  onOpenCategoryMenu={(event) => openCategoryMenu(event, expense.id)}
                                  onSelectForGroup={() => {
                                    if (groupingSourceId && groupingSourceId !== expense.id) {
                                      assignCategoryByDrop(groupingSourceId, expense.id);
                                    } else {
                                      setGroupingSourceId(expense.id);
                                      setToast("Choose another expense to group");
                                    }
                                  }}
                                  onChange={(patch) => updateExpense(expense.id, patch)}
                                  onRenamed={(previousName) => offerRenameAll("expense", expense.id, previousName)}
                                  onRemove={() => removeExpense(expense.id)}
                                  onPeek={(origin) => openPeek({ kind: "expense", id: expense.id, monthKey: ledger.selectedMonth }, origin)}
                                  arriveIndex={arrivalOrder.get(expense.id)}
                                  quietAccount={isUsualAccount(expense.accountId)}
                                  onOpenSplit={(x, y) => openSplitEditor(expense.id, x, y)}
                                />
                              );
                            })}
                            {/* Parts of split rows in other folders that count here (F8). */}
                            {!categoryCollapsed &&
                              group.incoming?.map(({ entry, amount, from }) => (
                                <button
                                  key={`${entry.id}-in`}
                                  type="button"
                                  className="splitIncoming"
                                  onClick={(event) => openSplitEditor(entry.id, event.clientX, event.clientY)}
                                  aria-label={`${entry.name}: part of a split in ${from}`}
                                >
                                  <Split size={13} aria-hidden="true" />
                                  <span>{entry.name}</span>
                                  <em>part of a split in {from}</em>
                                  <b className={ledger.privacyMode ? "masked" : undefined}>{moneyFormatter.format(amount)}</b>
                                </button>
                              ))}
                          </div>
                        );
                      })
                    ) : currentMonth.expenses.length ? (
                      <EmptyState icon={<Search size={18} />} title="No expenses match" text="Clear search to see every expense." />
                    ) : (
                      <EmptyState
                        icon={<FolderPlus size={18} />}
                        title="Add a few expenses"
                        text="Then drag one expense onto another to create a category you can name."
                        onAction={() => focusNextFrame(expenseNameInputRef)}
                      />
                    )}
                  </div>
                  <div className="addRow expenseAddRow">
                    <button className="addIcon expense" type="button" onClick={addExpense} aria-label="Add expense">
                      <Plus size={19} />
                    </button>
                    <input
                      ref={expenseNameInputRef}
                      value={expenseDraft.name}
                      list="expense-name-suggestions"
                      placeholder="What did you spend on?"
                      onChange={(event) => {
                        const name = capitalizeFirst(event.target.value);
                        // Picking a remembered merchant prefills its usual amount;
                        // addExpense fills category/color/recurring from memory too.
                        const remembered = merchantMemory.find("expense", name);
                        setExpenseDraft((draft) => ({
                          name,
                          amount: draft.amount === "" && remembered?.stableAmount ? String(remembered.stableAmount) : draft.amount,
                        }));
                      }}
                      onKeyDown={(event) => handleDraftEnter(event, addExpense)}
                    />
                    <datalist id="expense-name-suggestions">
                      {merchantMemory.suggest("expense", expenseDraft.name).map((suggestion) => (
                        <option value={suggestion.label} key={suggestion.key}>
                          {suggestion.category || undefined}
                        </option>
                      ))}
                    </datalist>
                    <MoneyInput
                      ariaLabel="Expense amount"
                      inputRef={expenseAmountInputRef}
                      value={expenseDraft.amount}
                      symbol={currencySymbol}
                      onEnter={addExpense}
                      onChange={(value) => setExpenseDraft((draft) => ({ ...draft, amount: value }))}
                    />
                    <button className="checkButton expense" type="button" onClick={addExpense} aria-label="Confirm expense">
                      <Check size={18} />
                    </button>
                  </div>
                </Panel>
              </section>

              <section className="notesBand">
                <LedgerAccountsPanel
                  accounts={effectiveAccounts}
                  defaultAccountId={defaultAccountId(ledger)}
                  month={currentMonth}
                  formatter={moneyFormatter}
                  privacy={ledger.privacyMode}
                  t={t}
                  onDefaultChange={(accountId) => updateLedger((current) => ({ ...current, defaultAccountId: accountId }))}
                  onGoToAccounts={() => setActiveView("accounts")}
                  onNoteChange={(note) => updateCurrentMonth((month) => ({ ...month, note }))}
                  onResetMonth={resetMonth}
                />
              </section>

              <div className="annualInsightsCta">
                <button className="commandButton" type="button" onClick={openAnnualView}>
                  <LineChart size={16} />
                  See the year on the Dashboard
                </button>
              </div>
            </section>
          )}

          {activeView === "accounts" && (
            <section className="viewStack" aria-label="Accounts">
              <div className="pageHeader compactHeader">
                <div>
                  <h2>Accounts</h2>
                  <p>{t("Savings, current accounts, and investments alongside debt — together they make your net worth.")}</p>
                </div>
                <div className="netBlock">
                  <span>Net Worth</span>
                  <strong className={`${netWorthSummary.netWorth >= 0 ? "positiveText" : "negativeText"} ${ledger.privacyMode ? "masked" : ""}`}>
                    <AnimatedCurrency value={netWorthSummary.netWorth} formatter={moneyFormatter} />
                  </strong>
                </div>
              </div>

              <section className="summaryStrip" aria-label="Net worth snapshot">
                <MetricCard label="Total assets" value={netWorthSummary.totalAssets} tone="green" privacy={ledger.privacyMode} formatter={moneyFormatter} />
                <MetricCard label="Total debt" value={debtSummary.totalDebt} tone="red" privacy={ledger.privacyMode} formatter={moneyFormatter} />
                <MetricCard label="Monthly into accounts" value={assetSummary.monthlyContributions} tone="amber" privacy={ledger.privacyMode} formatter={moneyFormatter} />
                <MetricCard label="Card utilization" value={debtSummary.utilization} suffix="%" tone={debtSummary.utilization < 30 ? "green" : "amber"} />
              </section>

              <section className="accountsGrid">
                <article className="miniPanel accountsPanel">
                  <PanelTitle title={region === "US" ? "Savings, cash, investments & retirement" : "Savings, cash & investments"} icon={<PiggyBank size={16} />} />
                  <div className="debtAccountList">
                    {effectiveAccounts.filter((a) => a.accountClass !== "debt").length ? (
                      effectiveAccounts
                        .filter((a) => a.accountClass !== "debt")
                        .map((account) => (
                          <AccountRow
                            key={account.id}
                            account={account}
                            otherColors={ledger.accounts.filter((other) => other.id !== account.id).map((other) => other.color)}
                            region={region}
                            taxProfile={ledger.taxProfile}
                            symbol={currencySymbol}
                            formatter={moneyFormatter}
                            privacy={ledger.privacyMode}
                            onChange={(patch) => updateAccount(account.id, patch)}
                            onRemove={() => removeAccount(account.id)}
                          />
                        ))
                    ) : (
                      <EmptyState
                        icon={<PiggyBank size={18} />}
                        title="No asset accounts"
                        text={
                          region === "US"
                            ? "Add a checking, savings, brokerage or retirement account (401(k), IRA, HSA) below to start tracking net worth."
                            : "Add a savings, current, or investment account below to start tracking net worth."
                        }
                      />
                    )}
                  </div>
                </article>

                <article className="miniPanel accountsPanel">
                  <PanelTitle title="Debt accounts" icon={<CreditCard size={16} />} />
                  <div className="debtAccountList">
                    {effectiveAccounts.filter((a) => a.accountClass === "debt").length ? (
                      effectiveAccounts
                        .filter((a) => a.accountClass === "debt")
                        .map((account) => (
                          <AccountRow
                            key={account.id}
                            account={account}
                            otherColors={ledger.accounts.filter((other) => other.id !== account.id).map((other) => other.color)}
                            region={region}
                            taxProfile={ledger.taxProfile}
                            symbol={currencySymbol}
                            formatter={moneyFormatter}
                            privacy={ledger.privacyMode}
                            autoNote={debtAutoTrackNote(account, ledger.accounts)}
                            onChange={(patch) => updateAccount(account.id, patch)}
                            onRemove={() => removeAccount(account.id)}
                          />
                        ))
                    ) : (
                      <EmptyState
                        icon={<CreditCard size={18} />}
                        title="No debt accounts"
                        text={region === "US" ? "Add a credit card, mortgage, auto loan, student loan or other balance to track it here." : "Add a credit card, loan, mortgage, student loan, overdraft, or other balance to track it here."}
                      />
                    )}
                  </div>
                </article>

                <DebtRemindersPanel
                  reminders={effectiveAccounts
                    .filter((account) => account.accountClass === "debt" && account.balance > 0)
                    .map((account) => ({
                      id: account.id,
                      name: account.name,
                      dueDay: clampDueDay(account.dueDay),
                      amountLabel: !ledger.privacyMode && account.minimumPayment > 0 ? moneyFormatter.format(account.minimumPayment) : null,
                    }))}
                  onDownloadIcs={(name, contents) => {
                    downloadFile(name, contents, "text/calendar");
                    setToast("Reminders saved. Open the file to add them to your calendar.");
                  }}
                  onReminderAdded={(method) => track("reminder_added", { method, kind: "debt" })}
                />

                <AccountEditor
                  draft={accountDraft}
                  setDraft={setAccountDraft}
                  region={region}
                  symbol={currencySymbol}
                  assumedReturn={ledger.assumedInvestmentReturn}
                  onAdd={addAccount}
                />

                <article className="miniPanel investmentSettingPanel">
                  <PanelTitle title="Investment assumption" icon={<TrendingUp size={16} />} />
                  <p className="panelSubcopy">
                    New investment accounts default to this assumed annual return. Returns are an estimate, not a guarantee — markets can fall as well as rise.
                  </p>
                  <label className="numberField hintField assumedReturnField">
                    <input
                      value={String(ledger.assumedInvestmentReturn)}
                      inputMode="decimal"
                      aria-label="Assumed annual investment return"
                      onChange={(event) =>
                        updateLedger((current) => ({ ...current, assumedInvestmentReturn: Math.max(-50, Math.min(50, Number(event.target.value) || 0)) }))
                      }
                    />
                    <span className="fieldSuffix">% / year</span>
                  </label>
                </article>
              </section>

            </section>
          )}

          {activeView === "pay" && (
            <section className="viewStack" aria-label={payPageTitle}>
              <div className="pageHeader compactHeader">
                <div>
                  <h2>{payPageTitle}</h2>
                  <p>
                    {region === "US"
                      ? "What your gross salary becomes after federal and state tax, Social Security, Medicare and paycheck deductions — and one click to use it as income."
                      : "What your gross salary becomes after income tax, National Insurance, student loan and pension — and one click to use it as income."}
                  </p>
                </div>
                <div className="netBlock">
                  <span>Take-home per month</span>
                  <strong className={`positiveText ${ledger.privacyMode ? "masked" : ""}`}>
                    <AnimatedCurrency value={takeHome.netMonthly} formatter={moneyFormatter} />
                  </strong>
                </div>
              </div>

              <TakeHomeEstimator
                region={region}
                taxProfile={ledger.taxProfile}
                accounts={ledger.accounts}
                formatter={moneyFormatter}
                symbol={currencySymbol}
                privacy={ledger.privacyMode}
                onChange={(patch) => updateLedger((current) => ({ ...current, taxProfile: { ...current.taxProfile, ...patch } }))}
                onUseAsIncome={applyTakeHomeIncome}
              />

              <section className="payGrid">
                <article className="miniPanel payrollPanel">
                  <PanelTitle title={region === "US" ? "Paycheck deductions from your accounts" : "Deductions from pay on your accounts"} icon={<Landmark size={16} />} />
                  {payrollAccounts.length ? (
                    <>
                      <p className="panelSubcopy">
                        {region === "US"
                          ? "Accounts set to contribute from your paycheck. Pre-tax money lowers the income tax above; Roth money comes out after tax."
                          : "Accounts set to contribute from your pay before tax. They lower the income tax above (net-pay arrangement)."}
                      </p>
                      <div className="retirementAccounts">
                        {payrollAccounts.map((account) => (
                          <div className="retirementAccount" key={account.id}>
                            <span className="swatch small" style={{ background: account.color }} />
                            <div className="subscriptionName">
                              <strong>{account.name}</strong>
                              <em>{accountTypeOption(region, account.accountClass, account.type).label}{account.taxTreatment === "roth" ? " · after tax" : " · before tax"}</em>
                            </div>
                            <strong className={ledger.privacyMode ? "masked" : ""}>{moneyFormatter.format(account.monthlyContribution)}/mo</strong>
                            <em className={ledger.privacyMode ? "masked" : ""}>{account.employerMonthlyContribution ? `+${moneyFormatter.format(account.employerMonthlyContribution)} employer` : ""}</em>
                          </div>
                        ))}
                      </div>
                      <button className="linkButton" type="button" onClick={() => setActiveView("accounts")}>
                        Change contributions on Accounts →
                      </button>
                    </>
                  ) : (
                    <EmptyState
                      icon={<Landmark size={18} />}
                      title={region === "US" ? "No paycheck deductions yet" : "No deductions from pay yet"}
                      text={
                        region === "US"
                          ? "Add a 401(k), 403(b), HSA or FSA on Accounts and set its contributions to come from your paycheck; they are taken off here automatically."
                          : "Add a workplace pension on Accounts and set its contributions to come from your pay; they are taken off here automatically."
                      }
                      onAction={() => setActiveView("accounts")}
                    />
                  )}
                </article>

                <article className="miniPanel payNotesPanel">
                  <PanelTitle title="What this covers" icon={<InfoHint label="About the estimate" text={region === "US" ? "Federal brackets and the standard deduction for your filing status, Social Security up to the wage base, Medicare including the additional 0.9%, and one flat state rate. Credits, itemized deductions, local taxes, bonuses and multiple jobs are not modeled." : "Income tax at the England, Wales and Northern Ireland rates with the standard personal allowance and its taper, employee Class 1 National Insurance, student-loan deductions by plan and net-pay pension contributions. Scottish rates, benefits in kind, other tax codes and the High Income Child Benefit Charge are not modelled."} />} />
                  <ul className="payNotes">
                    {region === "US" ? (
                      <>
                        <li>Federal income tax from the {takeHome.yearLabel} brackets and standard deduction.</li>
                        <li>Social Security (6.2%, up to the wage base) and Medicare (1.45%, plus 0.9% on high earners).</li>
                        <li>State income tax as a single rate — flat-tax states exactly, others roughly. Override it if you know yours.</li>
                        <li>401(k)/403(b), HSA and FSA contributions and pre-tax health premiums from your own figures.</li>
                        <li>Not included: credits, itemized deductions, local taxes, bonuses, a second job or a spouse's income.</li>
                      </>
                    ) : (
                      <>
                        <li>Income tax for {takeHome.yearLabel} at the England, Wales and Northern Ireland rates, with the personal allowance tapering above £100,000.</li>
                        <li>Employee National Insurance at 8% between the thresholds and 2% above the upper limit.</li>
                        <li>Student loan by plan — 9% of pay above the threshold, 6% for a postgraduate loan.</li>
                        <li>Pension contributions taken before tax from the accounts you set up.</li>
                        <li>Not included: Scottish rates, other tax codes, benefits in kind, bonuses or the High Income Child Benefit Charge.</li>
                      </>
                    )}
                  </ul>
                  <p className="panelSubcopy">An estimate for planning, not tax advice. Your payslip is the real figure.</p>
                </article>
              </section>
            </section>
          )}

          {activeView === "goals" && (
            <GoalsView
              goals={ledger.goals}
              goalSequence={goalSequence}
              goalPlannerSurplus={goalPlannerSurplus}
              routedElsewhere={goalPlan.routedElsewhere}
              dedicatedMonthly={goalPlan.dedicatedMonthly}
              savingsAccounts={effectiveAccounts.filter((account) => account.accountClass !== "debt")}
              surplexOverridden={ledger.goalPlannerSurplus !== null}
              goalsHorizonMonths={ledger.goalsHorizonMonths}
              currency={ledger.currency}
              symbol={currencySymbol}
              formatter={moneyFormatter}
              privacy={ledger.privacyMode}
              t={t}
              onAddGoal={addGoal}
              onUpdateGoal={updateGoal}
              onRemoveGoal={removeGoal}
              onReorderGoal={reorderGoal}
              onSurplusOverride={(v) => updateLedger((c) => ({ ...c, goalPlannerSurplus: v }))}
              onHorizonChange={(h) => updateLedger((c) => ({ ...c, goalsHorizonMonths: h }))}
            />
          )}

          {activeView === "forecast" && (
            <ForecastView
              accounts={effectiveAccounts}
              region={region}
              settings={ledger.forecast}
              monthlySpending={projection.recurringMonthlyExpenses}
              crossoverLabel={(() => {
                const crossing = projectCrossover({
                  accounts: effectiveAccounts,
                  monthlyExpenses: projection.recurringMonthlyExpenses,
                  assumedReturn: ledger.assumedInvestmentReturn,
                  startMonth: getMonthKey(),
                });
                return crossing.monthKey && crossing.monthIndex ? formatMonth(crossing.monthKey) : null;
              })()}
              formatter={moneyFormatter}
              symbol={currencySymbol}
              privacy={ledger.privacyMode}
              t={t}
              onChange={(patch) => updateLedger((current) => ({ ...current, forecast: { ...current.forecast, ...patch } }))}
              onOpenAccounts={() => setActiveView("accounts")}
            />
          )}

          {activeView === "allocate" && (
            <AllocateView
              comparison={allocationPlan}
              settings={ledger.allocation}
              ledgerSurplus={ledgerSpare}
              monthlyExpenses={projection.recurringMonthlyExpenses}
              assumedInvestmentReturn={ledger.assumedInvestmentReturn}
              region={region}
              country={ledger.country}
              taxProfile={ledger.taxProfile}
              symbol={currencySymbol}
              formatter={moneyFormatter}
              privacy={ledger.privacyMode}
              t={t}
              onChange={updateAllocation}
              onOpenAccounts={() => setActiveView("accounts")}
              onOpenGoals={() => setActiveView("goals")}
            />
          )}

          {activeView === "subscriptions" && (
            <SubscriptionsView
              report={subscriptionReport}
              formatter={moneyFormatter}
              preciseFormatter={preciseFormatter}
              privacy={ledger.privacyMode}
              t={t}
              onCancel={cancelSubscription}
              onReactivate={(subscription) => {
                updateLedger((current) => reactivateSubscription(current, subscription));
                setToast(t(`${subscription.label} is active again`));
              }}
              onDelete={(subscription) => {
                offerUndo();
                updateLedger((current) => deleteSubscription(current, subscription));
                setToast(t(`${subscription.label} removed from Subscriptions`));
                track("subscription_deleted", { status: subscription.status });
              }}
              onConfirm={(subscription) => {
                updateLedger((current) => confirmSubscription(current, subscription));
                setToast(t(`${subscription.label} is now tracked`));
              }}
              onRestoreDeleted={() => {
                updateLedger((current) => restoreDeletedSubscriptions(current));
                setToast("Removed subscriptions restored");
              }}
              onSetKind={(subscription, kind) => updateLedger((current) => setSubscriptionKind(current, subscription, kind))}
              onSetTolerance={(subscription, days) => updateLedger((current) => setSubscriptionTolerance(current, subscription, days))}
              onMarkRecurring={(subscription) => {
                updateLedger((current) => setSubscriptionRecurring(current, subscription, true));
                setToast(`${subscription.label} marked recurring — it now feeds the forecast`);
                track("recurring_marked", { cadence: subscription.cadence });
              }}
              onOpenLedger={(monthKey) => {
                updateLedger((current) => (current.months[monthKey] ? { ...current, selectedMonth: monthKey } : current));
                setActiveView("ledger");
              }}
              onImport={() => csvInputRef.current?.click()}
            />
          )}

          {activeView === "settings" && (
            <section className="viewStack" aria-label="Settings">
              <div className="pageHeader settingsHeader">
                <div>
                  <h2>Settings</h2>
                </div>
                <div className="settingsHeaderActions">
                  <button className="privacyBadge" type="button" onClick={() => setOnboardingOpen(true)}>
                    <Sparkles size={15} />
                    Run quick setup
                  </button>
                  <button className="privacyBadge" type="button" onClick={() => setShowFeedbackModal(true)}>
                    <CircleHelp size={15} />
                    Submit feedback
                  </button>
                </div>
              </div>

              {/* Appearance first: it is what people most often open Settings to change. */}
                <article className="settingsPanel appearancePanel">
                  <PanelTitle title="Appearance" icon={<Palette size={17} />} />
                  <p className="settingsHint">The colour your app sits on. Saved on this device, like light and dark mode.</p>
                  <FramePicker hue={frameHue} grain={frameGrain} theme={theme} onHue={setFrameHue} onGrain={setFrameGrain} />
                </article>

              {/* Then by how often people need each part: bringing data in and out, keeping imports
                  tidy, then one-off preferences, reference, and the irreversible last. */}
                <article className="settingsPanel dataPanel">
                  <PanelTitle title="Import & export" icon={<Database size={17} />} />
                  <p className="settingsHint dataHome">
                    <Cloud size={14} aria-hidden="true" />
                    {user
                      ? "Saved in this browser and backed up privately to your account."
                      : "Saved in this browser only. Sign in to back it up and pick up on another device."}
                  </p>
                  <div className="dataActionGrid">
                    <div className="dataAction">
                      <Upload size={20} />
                      <h3>Import data</h3>
                      <p>Review bank transactions from a CSV, OFX, QIF, CAMT or PDF statement, or restore a previous JSON backup.</p>
                      <div className="buttonRow">
                        <button className="commandButton" type="button" onClick={() => csvInputRef.current?.click()}>
                          <FileSpreadsheet size={16} />
                          Import CSV / OFX / QIF / PDF
                        </button>
                        <button className="commandButton" type="button" onClick={() => void importFromClipboard()}>
                          <ClipboardPaste size={16} />
                          Paste
                        </button>
                        <button className="commandButton" type="button" onClick={() => fileInputRef.current?.click()}>
                          <Upload size={16} />
                          Import JSON
                        </button>
                      </div>
                    </div>
                    <div className="dataAction">
                      <Download size={20} />
                      <h3>Export vault</h3>
                      <p>Download a complete snapshot of your ledger and settings.</p>
                      <div className="buttonRow">
                        <button className="commandButton" type="button" onClick={exportJson}>
                          <FileJson size={16} />
                          Export JSON
                        </button>
                        <button className="commandButton" type="button" onClick={exportCsv}>
                          <Download size={16} />
                          Export CSV
                        </button>
                      </div>
                    </div>
                  </div>
                  {ledger.importBatches.length > 0 && (
                    <div className="importHistory">
                      <div className="historyHead compact">
                        <span>Recent imports</span>
                        <span>Rows</span>
                        <span>Date</span>
                        <span />
                      </div>
                      {ledger.importBatches.slice(0, 5).map((batch) => (
                        <div className="importHistoryRow" key={batch.id}>
                          <strong>{batch.fileName}</strong>
                          <span>{batch.importedRows}</span>
                          <span>{new Intl.DateTimeFormat("en", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(batch.importedAt))}</span>
                          <button className="commandButton" type="button" onClick={() => undoImportBatch(batch.id)}>
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </article>

              <div className="settingsRow">
                <div className="settingsStack">
                  <PlanSettingsPanel autoConfirm={Boolean(ledger.autoConfirmPlans)} onChange={setAutoConfirmPlans} />
                  <WhatsNewSetting
                    on={!whatsNewOff}
                    onChange={(on) => {
                      writeWhatsNewOff(!on);
                      setWhatsNewOff(!on);
                    }}
                  />
                  <MonthlyReminderPanel
                    bankSlug={bankSlug}
                    onBankChange={setBankSlug}
                    onDownloadIcs={(name, contents) => {
                      downloadFile(name, contents, "text/calendar");
                      setToast("Reminder saved. Open the file to add it to your calendar.");
                    }}
                    onReminderAdded={(method) => track("reminder_added", { method })}
                    notify={
                      notificationsSupported()
                        ? {
                            on: statementNotify === "on" && Notification.permission === "granted",
                            blocked: Notification.permission === "denied",
                            onChange: (on) => void changeStatementNotify(on),
                          }
                        : undefined
                    }
                  />
                </div>
              <article className="settingsPanel transferRulesPanel">
                <PanelTitle title="Transfer rules" icon={<Repeat size={17} />} />
                <p className="panelSubcopy">
                  Money moving between your own accounts. Mark a payee as a transfer during import and pick the other account: both
                  balances move, and the next statement links it for you. A payee with no account picked is skipped on future imports.
                </p>
                <div className="transferRuleAdd">
                  <input
                    value={transferRuleInput}
                    placeholder="Payee to treat as a transfer, e.g. Transfer to Savings"
                    aria-label="Add a transfer payee"
                    onChange={(event) => setTransferRuleInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") addTransferRule();
                    }}
                  />
                  <button className="commandButton" type="button" onClick={addTransferRule}>
                    <Plus size={16} />
                    Add
                  </button>
                </div>
                {transferRules.length ? (
                  <ShowMoreList
                    items={[...transferRules].sort((a, b) => b.createdAt.localeCompare(a.createdAt))}
                    renderItem={(rule) => (
                      <li key={rule.id}>
                        <span>
                          {rule.pattern}
                          {rule.transferAccountId && accountNameById.get(rule.transferAccountId) ? ` ↔ ${accountNameById.get(rule.transferAccountId)}` : ""}
                        </span>
                        <button
                          className="iconButton"
                          type="button"
                          aria-label={`Remove transfer rule ${rule.pattern}`}
                          onClick={() => removeTransferRule(rule.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </li>
                    )}
                  />
                ) : (
                  <p className="transferRuleEmpty">
                    No transfer rules yet. Set a transaction’s type to “Transfer” during import, or add a payee above.
                  </p>
                )}
              </article>
              </div>

              <div className="settingsRow">
              <article className="settingsPanel learnedRulesPanel">
                <PanelTitle
                  title="Category rules"
                  icon={<GraduationCap size={17} />}
                  action={
                    <button className="linkButton ruleNewButton" type="button" onClick={() => setRuleEditor({})}>
                      <Plus size={14} /> New rule
                    </button>
                  }
                />
                <p className="panelSubcopy">
                  Learned when you correct an imported transaction, or made here with conditions like “amount is over £50”. Rules
                  with conditions are checked first. Delete any rule that misfires; the next correction re-learns it.
                </p>
                {learnedRules.length ? (
                  <ShowMoreList
                    items={learnedRules}
                    renderItem={({ rule, matches }) => (
                      <li key={rule.id} className={isPlainRule(rule) ? undefined : "conditionRule"}>
                        {isPlainRule(rule) ? (
                          <code>{rule.pattern}</code>
                        ) : (
                          <span className="ruleSummary">
                            {describeRuleConditions(rule, {
                              formatAmount: (value) => moneyFormatter.format(value),
                              accountName: (id) => accountNameById.get(id) ?? "a removed account",
                            })}
                          </span>
                        )}
                        <span className="learnedRuleTarget">
                          → {rule.category}
                          {rule.kind === "debt-payment" ? " (debt payment)" : rule.kind === "income" ? " (income)" : ""}
                          {rule.rename ? `, named “${rule.rename}”` : ""}
                        </span>
                        <em className="learnedRuleMatches">
                          {matches} match{matches === 1 ? "" : "es"}
                        </em>
                        {rule.kind !== "debt-payment" && (
                          <button
                            className="iconButton"
                            type="button"
                            aria-label={`Edit rule ${rule.pattern || rule.category}`}
                            onClick={() => setRuleEditor({ ruleId: rule.id })}
                          >
                            <PenLine size={15} />
                          </button>
                        )}
                        <button
                          className="iconButton"
                          type="button"
                          aria-label={`Remove rule ${rule.pattern}`}
                          onClick={() => removeCategoryRule(rule.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </li>
                    )}
                  />
                ) : (
                  <p className="transferRuleEmpty">
                    No rules yet. Correct a category on an imported transaction, or make one with New rule.
                  </p>
                )}
              </article>
              <article className="settingsPanel learnedRulesPanel">
                <PanelTitle title="Rename rules" icon={<PenLine size={17} />} />
                <p className="panelSubcopy">
                  Created when you rename a transaction and choose “Rename all”. Future imports with the old name arrive with your
                  name instead. Renaming again updates the rule.
                </p>
                {ledger.nameRules.length ? (
                  <ShowMoreList
                    items={ledger.nameRules}
                    renderItem={(rule) => (
                      <li key={rule.id}>
                        <code>{rule.from}</code>
                        <span className="learnedRuleTarget">
                          → {rule.to}
                          {rule.kind === "income" ? " (income)" : ""}
                        </span>
                        <button
                          className="iconButton"
                          type="button"
                          aria-label={`Remove rename rule ${rule.from}`}
                          onClick={() => removeNameRule(rule.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </li>
                    )}
                  />
                ) : (
                  <p className="transferRuleEmpty">No rename rules yet — rename a transaction that shares its name with others to create one.</p>
                )}
              </article>
              </div>

              {isFeedsEnabled() && feedsReady && (
                <article className="settingsPanel bankFeedsPanel">
                  <PanelTitle title="Bank connections" icon={<CreditCard size={17} />} />
                  <p className="panelSubcopy">
                    Connect a bank through our regulated open-banking partner and new transactions arrive here automatically —
                    no credentials ever touch this app. UK rules ask you to reconfirm consent every 90 days, right here, one tap.
                  </p>
                  {bankConnections.length > 0 && (
                    <div className="bankConnectionList">
                      {bankConnections.map((connection) => {
                        const daysLeft = daysUntilConsentExpiry(connection);
                        const needsReconfirm = connection.status === "expired" || (daysLeft !== null && daysLeft <= 10);
                        return (
                          <div className="bankConnectionRow" key={connection.id}>
                            <div className="subscriptionName">
                              <strong>{connection.display_name}</strong>
                              <em>
                                {connection.status === "active"
                                  ? connection.last_synced_at
                                    ? `Synced ${new Intl.DateTimeFormat("en", { day: "2-digit", month: "short" }).format(new Date(connection.last_synced_at))}`
                                    : "Waiting for first sync"
                                  : connection.status}
                                {daysLeft !== null && daysLeft > 0 ? ` · consent ${daysLeft}d left` : ""}
                              </em>
                            </div>
                            {needsReconfirm && (
                              <button className="commandButton" type="button" onClick={() => void reconfirmBank(connection.id)}>
                                Keep connected
                              </button>
                            )}
                            <button className="commandButton" type="button" onClick={() => void disconnectBank(connection.id)}>
                              Disconnect
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="buttonRow">
                    <button className="commandButton" type="button" disabled={feedsBusy || !user} onClick={() => void connectBank()}>
                      <Plus size={15} />
                      Connect a bank
                    </button>
                    {bankConnections.length > 0 && (
                      <>
                        <button className="commandButton" type="button" disabled={feedsBusy} onClick={() => void syncBankFeeds()}>
                          <RotateCcw size={15} />
                          Sync now
                        </button>
                        {stagedFeedCount > 0 && (
                          <button className="commandButton" type="button" disabled={feedsBusy} onClick={() => void reviewBankFeed()}>
                            Review {stagedFeedCount} new
                          </button>
                        )}
                      </>
                    )}
                    {!user && <span className="quickAddHint">Sign in to connect a bank.</span>}
                  </div>
                </article>
              )}


              <div className="settingsRow">
                  <article className="settingsPanel compactSetting">
                    <PanelTitle title="Country & currency" icon={<WalletCards size={17} />} />
                    <p>
                      {region === "US"
                        ? "US accounts, tax tools and spelling are on. Currency only changes the symbol."
                        : "Country picks the account types, tools and spelling; the United States has its own experience. Currency only changes the symbol."}
                    </p>
                    <label className="selectField">
                      <select value={ledger.country} onChange={(event) => changeCountry(event.target.value as CountryCode)} aria-label="Settings country">
                        {countryOptions.map((option) => (
                          <option value={option.code} key={option.code}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="selectField">
                      <select value={ledger.currency} onChange={(event) => changeCurrency(event.target.value as CurrencyCode)} aria-label="Settings currency">
                        {currencyOptions.map((option) => (
                          <option value={option.code} key={option.code}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </article>
                  <article className="settingsPanel compactSetting">
                    <PanelTitle title="Sidebar" icon={<SlidersHorizontal size={17} />} />
                    <p>Choose the pages you use. Hidden ones wait under More tools. Ledger and Settings always stay.</p>
                    <ul className="sidebarToolsList">
                      {[...coreNavItems.map((item) => item.id).filter(canHide), ...TOOL_VIEWS].map((view) => {
                        const shown = inSidebar(view);
                        const { label } = navEntry(view);
                        return (
                          <li key={view}>
                            <span>{label}</span>
                            <button
                              className={shown ? "switch on" : "switch"}
                              type="button"
                              role="switch"
                              aria-checked={shown}
                              aria-label={`Show ${label} in sidebar`}
                              onClick={() => setSidebarItem(view, !shown)}
                            >
                              <span />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </article>
              </div>

              <FinancialGlossary />

              <div className="settingsRow">
              <article className="dangerPanel">
                <div>
                  <h3>Danger Zone</h3>
                  <p>Clear the currently selected month. Your other saved months and settings remain intact.</p>
                </div>
                <button className="dangerButton" type="button" onClick={resetMonth}>
                  Clear selected month
                </button>
              </article>
              <article className="dangerPanel">
                <div>
                  <h3>Clear all data</h3>
                  <p>
                    {confirmClearAll
                      ? `This permanently deletes every month, account, goal, rule and import${user ? ", here and in the cloud" : ""}. It can't be undone — export a backup first if you might want it.`
                      : "Delete everything and start again as a new user. Your sign-in, country and theme stay."}
                  </p>
                </div>
                {confirmClearAll ? (
                  <div className="dangerConfirm">
                    <button className="commandButton" type="button" onClick={() => setConfirmClearAll(false)}>
                      Cancel
                    </button>
                    <button className="dangerButton" type="button" onClick={() => void clearAllData()}>
                      Yes, delete everything
                    </button>
                  </div>
                ) : (
                  <button className="dangerButton" type="button" onClick={() => setConfirmClearAll(true)}>
                    Clear all data
                  </button>
                )}
              </article>
              </div>
            </section>
          )}
        </main>

        <footer className="bottomRail" aria-label="Annual summary">
          <span>{selectedYear} projection</span>
          <span>
            Yearly income <b className={ledger.privacyMode ? "masked" : ""}>{moneyFormatter.format(projection.annualIncome)}</b>
          </span>
          <span>
            Yearly spending <b className={ledger.privacyMode ? "masked" : ""}>{moneyFormatter.format(projection.annualExpenses)}</b>
          </span>
          <span>
            Left over <b className={projection.annualSurplus >= 0 ? "positiveText sensitive" : "negativeText sensitive"}>{moneyFormatter.format(projection.annualSurplus)}</b>
          </span>
        </footer>

        {lastImportAction && (
          <div className="undoImportToast" role="status">
            <span>
              <b>{lastImportAction.importedRows}</b> imported from {lastImportAction.fileName}
            </span>
            <button className="commandButton" type="button" onClick={() => undoImportBatch(lastImportAction.batchId)}>
              Undo import
            </button>
            <button
              className="iconButton undoImportClose"
              type="button"
              onClick={() => setLastImportAction(null)}
              aria-label="Dismiss"
              data-tip="Dismiss"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {onboardingOpen && <Onboarding initialCountry={ledger.country} initialCurrency={ledger.currency} onFinish={finishOnboarding} />}

        {tutorialView && <TutorialOverlay key={tutorialView} view={tutorialView} tutorial={tutorialsFor(region)[tutorialView]} t={t} onClose={closeTutorial} />}

        {undoOffer?.after ? (
          <div className="statusToast undoToast" role="status" aria-live="polite" key={undoOffer.stamp}>
            <span>{undoOffer.label || "Done"}</span>
            <button className="undoToastBtn" type="button" onClick={performUndo} aria-keyshortcuts={SHORTCUTS.undo.aria}>
              Undo <kbd>{isAppleDevice ? "⌘" : "Ctrl"} Z</kbd>
            </button>
          </div>
        ) : (
          toastVisible && (
            <div className="statusToast" role="status" aria-live="polite">
              {toast}
            </div>
          )
        )}

        {accountToast && (
          <div className={accountToast.note ? "statusToast accountToast hasNote" : "statusToast accountToast"} role="status" aria-live="polite" key={accountToast.stamp}>
            <span className="accountToastDot" style={{ background: accountToast.color }} />
            {accountToast.name}
            {accountToast.note && <small>{accountToast.note}</small>}
          </div>
        )}

        {importReview && (
          <ImportReviewModal
            review={importReview}
            categoryOptions={importCategoryOptions}
            debtAccounts={ledger.accounts.filter((account) => account.accountClass === "debt")}
            accounts={ledger.accounts}
            formatter={moneyFormatter}
            onAccountChange={(accountId) =>
              setImportReview((current) =>
                current
                  ? {
                      ...current,
                      accountId,
                      // A transfer to the account now being imported is not a transfer to itself.
                      rows: linkReviewTransfers(
                        reapplyAccountRules(
                          current.rows.map((row) => (row.kind === "transfer" && row.transferAccountId === accountId ? { ...row, transferAccountId: undefined, include: false } : row)),
                          ledger.categoryRules,
                          accountId,
                        ),
                        accountId,
                      ),
                    }
                  : current,
              )
            }
            transferAccounts={transferAccountChoices(ledger.accounts, importReview.accountId)}
            onYnabAccountChange={(id, patch) =>
              setImportReview((current) =>
                current?.ynab
                  ? { ...current, ynab: { accounts: current.ynab.accounts.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)) } }
                  : current,
              )
            }
            privacy={ledger.privacyMode}
            onClose={() => {
              feedRowMapRef.current = null; // cancelled feed reviews stay staged
              setImportReview(null);
            }}
            onToggleFlip={toggleImportSignFlip}
            onRowChange={updateImportReviewRow}
            onToggleAll={setAllImportRowsIncluded}
            onSkipDuplicates={skipDuplicateImportRows}
            onKeepApart={keepImportRowApart}
            onBulkCategory={applyImportCategoryToIncluded}
            onConfirm={confirmCsvImport}
          />
        )}

        {ynabPlan && (
          <YnabPlanDialog
            plan={ynabPlan}
            formatter={moneyFormatter}
            budgeted={(ledger.categoryBudgets ?? []).map((budget) => budget.category)}
            onApply={applyYnabPlan}
            onClose={() => setYnabPlan(null)}
          />
        )}

        {splitEditor && currentMonth.expenses.some((expense) => expense.id === splitEditor.expenseId) && (
          <SplitEditor
            expense={currentMonth.expenses.find((expense) => expense.id === splitEditor.expenseId)!}
            categories={categoryOptions.map((option) => option.name)}
            symbol={currencySymbol}
            formatter={moneyFormatter}
            privacy={ledger.privacyMode}
            x={splitEditor.x}
            y={splitEditor.y}
            onSave={(parts) => saveSplit(splitEditor.expenseId, parts)}
            onRemove={
              isSplit(currentMonth.expenses.find((expense) => expense.id === splitEditor.expenseId)!)
                ? () => removeSplit(splitEditor.expenseId)
                : undefined
            }
            onClose={() => setSplitEditor(null)}
          />
        )}

        {ruleEditor && (
          <RuleEditor
            rule={ruleEditor.ruleId ? ledger.categoryRules.find((rule) => rule.id === ruleEditor.ruleId) : undefined}
            initialName={ruleEditor.initialName}
            initialCategory={ruleEditor.initialCategory}
            expenseCategories={importCategoryOptions.filter((name) => !["Income", "Transfers", "Unsorted"].includes(name))}
            incomeCategories={Array.from(new Set(["Income", "Salary", ...Object.values(ledger.months).flatMap((month) => month.incomes.map((income) => income.category ?? "").filter(Boolean))]))}
            accounts={ledger.accounts}
            symbol={currencySymbol}
            countMatches={(draft) => countRuleMatches(ledger, saveConditionRule([], draft, "", "preview").rule)}
            onSave={saveRuleFromEditor}
            onDelete={
              ruleEditor.ruleId
                ? () => {
                    removeCategoryRule(ruleEditor.ruleId!);
                    setRuleEditor(null);
                  }
                : undefined
            }
            onClose={() => setRuleEditor(null)}
          />
        )}

        {budgetEditor && (
          <CategoryBudgetPopover
            key={budgetEditor.category}
            category={budgetEditor.category}
            budget={findBudget(ledger.categoryBudgets, budgetEditor.category)}
            status={(() => {
              const budget = findBudget(ledger.categoryBudgets, budgetEditor.category);
              return budget ? categoryBudgetStatus(budget, ledger.months, ledger.selectedMonth) : null;
            })()}
            suggested={currentMonth.expenses.filter((expense) => expense.category.trim().toLowerCase() === budgetEditor.category.trim().toLowerCase()).reduce((sum, expense) => sum + expense.amount, 0)}
            monthLabel={formatMonth(ledger.selectedMonth).replace(/ \d{4}$/, "")}
            symbol={currencySymbol}
            formatter={moneyFormatter}
            privacy={ledger.privacyMode}
            carryLabel={t("Carry what's left over into next month")}
            x={budgetEditor.x}
            y={budgetEditor.y}
            onSave={saveCategoryBudget}
            onRemove={() => removeBudget(budgetEditor.category)}
            onClose={() => setBudgetEditor(null)}
          />
        )}

        {categoryMenu && menuExpense && (
          <CategoryContextMenu
            expense={menuExpense}
            options={categoryOptions}
            debtAccounts={effectiveAccounts.filter((account) => account.accountClass === "debt")}
            savingsAccounts={effectiveAccounts.filter((account) => account.accountClass !== "debt")}
            formatter={moneyFormatter}
            privacy={ledger.privacyMode}
            x={categoryMenu.x}
            y={categoryMenu.y}
            onMove={(category) => moveExpenseFromMenu(menuExpense.id, category)}
            onUngroup={() => ungroupExpense(menuExpense.id)}
            onLinkDebt={(debtAccountId) => linkExpenseToDebt(menuExpense.id, debtAccountId)}
            onLinkSavings={(toAccountId) => linkExpenseToSavings(menuExpense.id, toAccountId)}
            onSplit={() => openSplitEditor(menuExpense.id, categoryMenu.x + 160, categoryMenu.y)}
          />
        )}
      </div>

      {user && !cloudHydrated && !syncConflict && <VaultOverlay />}

      {showSyncNudge && !user && (
        <SyncNudge
          onSignIn={() => { setShowSyncNudge(false); setShowSignInModal(true); }}
          onDismiss={() => { nudgeDismissedRef.current = true; setShowSyncNudge(false); }}
        />
      )}

      {(showSignInModal || authWorking) && !user && (
        <SignInModal
          onSignIn={(provider) => { void handleSignIn(provider); }}
          onDismiss={() => setShowSignInModal(false)}
          working={authWorking}
          configured={isSupabaseConfigured()}
        />
      )}

      {passwordRecovery && user && (
        <SetPasswordModal
          onDone={() => {
            setPasswordRecovery(false);
            setToast("Password updated");
          }}
          onDismiss={() => setPasswordRecovery(false)}
        />
      )}

      {syncConflict && (
        <MergeConflictModal
          conflict={syncConflict}
          onChoose={(choice) => { void resolveFirstSync(choice); }}
        />
      )}

      {renamePrompt && (
        <RenameAllModal
          prompt={renamePrompt}
          onRenameAll={() => confirmRenameAll(renamePrompt)}
          onJustThisOne={() => setRenamePrompt(null)}
        />
      )}

      {showFeedbackModal && (
        <FeedbackModal
          userId={user?.id}
          onDismiss={() => setShowFeedbackModal(false)}
        />
      )}

      {showPdfNotice && !onboardingOpen && !importReview && (
        <PdfImportNotice onImport={() => dismissPdfNotice("import")} onDismiss={() => dismissPdfNotice("dismiss")} />
      )}
      <Analytics />
    </div>
  );
}

function AuthGate({
  mode,
  onSignIn,
  working,
  configured,
}: {
  mode: "loading" | "signin" | "opening";
  onSignIn: () => void;
  working: boolean;
  configured: boolean;
}) {
  void onSignIn; void working; void configured;
  const detail = mode === "opening"
    ? "Checking your account and restoring the latest ledger snapshot."
    : "Loading your data…";

  return (
    <main className="authShell" aria-label="Loading">
      <section className="authPanel">
        <div className="authBrand">
          <img src="/icon.svg" alt="" width="36" height="36" style={{borderRadius: '10px', flexShrink: 0}} aria-hidden="true" />
          <div>
            <h1>The Income Tracker</h1>
          </div>
        </div>
        <div className="authCopy">
          <p>{detail}</p>
        </div>
        <div className="authLoadingRow">
          <div className="vaultSpinner" aria-hidden="true" />
          <span>Please wait…</span>
        </div>
      </section>
    </main>
  );
}

function SignInModal({
  onSignIn,
  onDismiss,
  working,
  configured,
}: {
  onSignIn: (provider: "google" | "apple") => void;
  onDismiss: () => void;
  working: boolean;
  configured: boolean;
}) {
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string } | null>(null);

  async function handleEmail(event: FormEvent) {
    event.preventDefault();
    const address = email.trim();
    if (!address) return;
    setBusy(true);
    setMessage(null);
    try {
      if (mode === "reset") {
        await sendPasswordReset(address);
        setMessage({ tone: "info", text: "Check your inbox for a link to choose a new password." });
      } else if (mode === "signup") {
        const result = await signUpWithEmail(address, password);
        if (result === "confirm") setMessage({ tone: "info", text: "Check your inbox to confirm your email, then sign in." });
      } else {
        await signInWithEmail(address, password);
      }
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error && error.message ? error.message : "Something went wrong. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  const submitLabel = mode === "reset" ? "Send reset link" : mode === "signup" ? "Create account" : "Sign in";

  return (
    <div
      className="modalBackdrop signInBackdrop"
      role="presentation"
      onClick={(e) => { if (e.target === e.currentTarget) onDismiss(); }}
    >
      <div className="signInModal" role="dialog" aria-modal="true" aria-labelledby="signin-title">
        <button className="iconButton signInClose" type="button" onClick={onDismiss} aria-label="Close">
          <X size={18} />
        </button>
        <div className="signInModalBrand">
          <img src="/icon.svg" alt="" width="40" height="40" style={{ borderRadius: 10, flexShrink: 0 }} aria-hidden="true" />
          <div>
            <h2 id="signin-title">Sync your data</h2>
            <p>Back it up and use it on the web, iPhone and Android</p>
          </div>
        </div>
        <ul className="signInBenefits">
          <li><ShieldCheck size={14} /> Data isolated with row-level security</li>
          <li><Cloud size={14} /> Changes appear on your other devices in seconds</li>
          <li><RotateCcw size={14} /> Restore instantly on any device</li>
        </ul>
        {configured ? (
          <>
            <div className="signInProviders">
              <button className="googleButton" type="button" onClick={() => onSignIn("google")} disabled={working || busy}>
                <span aria-hidden="true">G</span>
                {working ? "Redirecting…" : "Continue with Google"}
              </button>
              <button className="googleButton appleButton" type="button" onClick={() => onSignIn("apple")} disabled={working || busy}>
                <span aria-hidden="true">
                  <svg width="13" height="15" viewBox="0 0 814 1000" fill="currentColor">
                    <path d="M788 341c-6 4-108 61-108 189 0 148 130 200 134 202-1 3-21 72-69 142-43 62-88 123-156 123s-86-40-164-40c-77 0-104 41-167 41s-106-57-156-128C44 787 0 663 0 546c0-189 123-289 244-289 64 0 118 42 158 42 39 0 99-45 172-45 28 0 128 3 194 87zM554 159c30-36 52-86 52-136 0-7-1-14-2-20-49 2-108 33-143 74-28 32-54 82-54 133 0 8 1 15 2 18 3 1 9 1 14 1 45 0 101-30 131-70z" />
                  </svg>
                </span>
                Continue with Apple
              </button>
            </div>
            <div className="signInDivider" role="separator"><span>or with email</span></div>
            <form className="signInEmailForm" onSubmit={(e) => { void handleEmail(e); }}>
              <label className="feedbackLabel">
                Email
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </label>
              {mode !== "reset" && (
                <label className="feedbackLabel">
                  Password
                  <input
                    type="password"
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={mode === "signup" ? 8 : undefined}
                    required
                  />
                </label>
              )}
              {message && (
                <p className={message.tone === "error" ? "feedbackError" : "signInInfo"} role={message.tone === "error" ? "alert" : "status"}>
                  {message.tone === "error" && <AlertCircle size={14} />} {message.text}
                </p>
              )}
              <button className="commandButton signInEmailSubmit" type="submit" disabled={busy || working}>
                {busy ? "Please wait…" : submitLabel}
              </button>
              <div className="signInModeLinks">
                {mode === "signin" ? (
                  <>
                    <button type="button" className="signInSkip" onClick={() => { setMode("signup"); setMessage(null); }}>Create an account</button>
                    <button type="button" className="signInSkip" onClick={() => { setMode("reset"); setMessage(null); }}>Forgot password?</button>
                  </>
                ) : (
                  <button type="button" className="signInSkip" onClick={() => { setMode("signin"); setMessage(null); }}>Back to sign in</button>
                )}
              </div>
            </form>
          </>
        ) : (
          <div className="authWarning" role="alert">
            <AlertCircle size={18} />
            Add `VITE_SUPABASE_PUBLISHABLE_KEY` to enable sign-in.
          </div>
        )}
        <button className="signInSkip" type="button" onClick={onDismiss}>
          Continue without signing in
        </button>
      </div>
    </div>
  );
}

function SetPasswordModal({ onDone, onDismiss }: { onDone: () => void; onDismiss: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await updatePassword(password);
      onDone();
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : "Couldn't update your password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modalBackdrop signInBackdrop" role="presentation">
      <form className="signInModal" role="dialog" aria-modal="true" aria-labelledby="set-password-title" onSubmit={(e) => { void handleSubmit(e); }}>
        <h2 id="set-password-title">Choose a new password</h2>
        <label className="feedbackLabel">
          New password
          <input type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />
        </label>
        {error && <p className="feedbackError" role="alert"><AlertCircle size={14} /> {error}</p>}
        <button className="commandButton signInEmailSubmit" type="submit" disabled={busy}>{busy ? "Saving…" : "Save password"}</button>
        <button className="signInSkip" type="button" onClick={onDismiss}>Not now</button>
      </form>
    </div>
  );
}

function MergeConflictModal({
  conflict,
  onChoose,
}: {
  conflict: SyncConflict;
  onChoose: (choice: FirstSyncChoice) => void;
}) {
  const local = ledgerSummary(conflict.local);
  const cloud = ledgerSummary(conflict.cloud);
  const count = (n: number, word: string) => `${n} ${word}${n !== 1 ? "s" : ""}`;
  return (
    <div className="modalBackdrop mergeBackdrop">
      <div className="mergeModal" role="dialog" aria-modal="true" aria-labelledby="merge-title">
        <div className="mergeModalIcon">
          <Cloud size={24} />
        </div>
        <h2 id="merge-title">Your account already has data</h2>
        <p>This device and your account each have their own transactions. Choose how to bring them together.</p>
        <div className="mergeOptions">
          <button className="mergeOption recommended" type="button" onClick={() => onChoose("combine")}>
            <strong>Combine both (recommended)</strong>
            <span>
              {count(local.transactions, "transaction")} here + {count(cloud.transactions, "transaction")} in your account
            </span>
            <small>Nothing is lost. Statements imported on both are kept once.</small>
          </button>
          <button className="mergeOption" type="button" onClick={() => onChoose("cloud")}>
            <strong>Use my account's data</strong>
            <span>{count(cloud.transactions, "transaction")} · {count(cloud.months, "month")}</span>
            <small>This device's data will be cleared.</small>
          </button>
          <button className="mergeOption" type="button" onClick={() => onChoose("local")}>
            <strong>Use this device's data</strong>
            <span>{count(local.transactions, "transaction")} · {count(local.months, "month")}</span>
            <small>Your account's data will be replaced on every device.</small>
          </button>
        </div>
      </div>
    </div>
  );
}

function FeedbackModal({
  userId,
  onDismiss,
}: {
  userId?: string;
  onDismiss: () => void;
}) {
  const [feedbackType, setFeedbackType] = useState<FeedbackType>("general");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) return;
    setStatus("sending");
    try {
      await submitFeedback({
        type: feedbackType,
        subject: subject.trim(),
        description: description.trim(),
        email: email.trim() || undefined,
        userId,
      });
      setStatus("sent");
      setTimeout(onDismiss, 2000);
    } catch {
      setStatus("error");
    }
  }

  const placeholder =
    feedbackType === "bug"
      ? "What went wrong?"
      : feedbackType === "feature"
        ? "What would you like to see?"
        : "Your message";

  return (
    <div
      className="modalBackdrop feedbackBackdrop"
      role="presentation"
      onClick={(e) => { if (e.target === e.currentTarget) onDismiss(); }}
    >
      <div className="feedbackModal" role="dialog" aria-modal="true" aria-labelledby="feedback-title">
        <button className="iconButton feedbackClose" type="button" onClick={onDismiss} aria-label="Close">
          <X size={18} />
        </button>
        {status === "sent" ? (
          <div className="feedbackSuccess">
            <Check size={32} />
            <h2 id="feedback-title">Thanks for your feedback!</h2>
            <p>We'll review it shortly.</p>
          </div>
        ) : (
          <form onSubmit={(e) => { void handleSubmit(e); }}>
            <h2 id="feedback-title">Send feedback</h2>
            <p>Help us improve the Income Tracker.</p>
            <div className="feedbackTypeRow">
              {(["bug", "feature", "general"] as FeedbackType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={feedbackType === t ? "feedbackTypeBtn active" : "feedbackTypeBtn"}
                  onClick={() => setFeedbackType(t)}
                >
                  {t === "bug" ? "Bug report" : t === "feature" ? "Feature request" : "General"}
                </button>
              ))}
            </div>
            <label className="feedbackLabel">
              Subject
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={placeholder}
                required
                maxLength={200}
              />
            </label>
            <label className="feedbackLabel">
              Description
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add more detail…"
                required
                rows={4}
                maxLength={2000}
              />
            </label>
            <label className="feedbackLabel">
              <span>Email <span className="feedbackOptional">(optional, for follow-up)</span></span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>
            {status === "error" && (
              <p className="feedbackError" role="alert">
                <AlertCircle size={14} /> Couldn't send feedback. Please try again.
              </p>
            )}
            <div className="feedbackFooter">
              <button type="button" className="commandButton" onClick={onDismiss}>Cancel</button>
              <button
                type="submit"
                className="commandButton feedbackSubmit"
                disabled={status === "sending" || !subject.trim() || !description.trim()}
              >
                {status === "sending" ? "Sending…" : "Send feedback"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

// "What's new" card for people who used the app before PDF import existed. The
// X, the backdrop and Escape all dismiss it; it is shown once per device.
function PdfImportNotice({ onImport, onDismiss }: { onImport: () => void; onDismiss: () => void }) {
  // Layout effect: the Escape handler is live the moment the card is on screen.
  useLayoutEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  return (
    <div
      className="modalBackdrop noticeBackdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
    >
      <div className="noticeModal" role="dialog" aria-modal="true" aria-labelledby="pdf-notice-title">
        <button className="iconButton noticeClose" type="button" onClick={onDismiss} aria-label="Close" autoFocus>
          <X size={18} />
        </button>
        <div className="noticeIcon" aria-hidden="true">
          <FileText size={24} />
        </div>
        <div>
          <span className="eyebrow">New</span>
          <h2 id="pdf-notice-title">PDF statements now import directly</h2>
        </div>
        <p>
          Upload the PDF statement your bank gives you and review the transactions exactly as you would a CSV: categories suggested, duplicates
          flagged, transfers skipped. No more copying rows out by hand.
        </p>
        <ul className="noticeBanks" aria-label="Supported banks">
          {PDF_SUPPORTED_BANKS.slice(0, 12).map((bank) => (
            <li key={bank}>{bank}</li>
          ))}
          <li>and more</li>
        </ul>
        <p className="noticeFootnote">
          <ShieldCheck size={14} aria-hidden="true" />
          The PDF is read on this device and never uploaded.
        </p>
        <div className="buttonRow noticeActions">
          <button className="navCta inlineCta" type="button" onClick={onImport}>
            <FileText size={16} />
            Import a PDF
          </button>
          <button className="commandButton" type="button" onClick={onDismiss}>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

function SyncNudge({
  onSignIn,
  onDismiss,
}: {
  onSignIn: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="syncNudge" role="status">
      <div className="syncNudgeInner">
        <Cloud size={18} />
        <div className="syncNudgeText">
          <strong>Back up your data</strong>
          <span>Sign in to sync across devices</span>
        </div>
        <button className="googleButton syncNudgeSignIn" type="button" onClick={onSignIn}>
          <span aria-hidden="true">G</span>
          Sign in
        </button>
        <button className="iconButton" type="button" onClick={onDismiss} aria-label="Dismiss nudge">
          <X size={15} />
        </button>
      </div>
    </div>
  );
}

function VaultOverlay() {
  return (
    <div className="vaultOverlay" aria-live="polite" aria-label="Opening vault">
      <div className="vaultCard">
        <div className="vaultSpinner" aria-hidden="true" />
        <span>Opening your vault…</span>
      </div>
    </div>
  );
}

function UserProfilePopup({
  userName,
  userAvatar,
  userEmail,
  onSignOut,
  authWorking,
}: {
  userName: string;
  userAvatar: string;
  userEmail: string;
  onSignOut: () => void;
  authWorking: boolean;
}) {
  const [open, setOpen] = useState(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function scheduleClose() {
    hideTimerRef.current = setTimeout(() => setOpen(false), 500);
  }

  function cancelClose() {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
  }

  return (
    <div
      className="profilePopupRoot"
      onMouseEnter={() => { cancelClose(); setOpen(true); }}
      onMouseLeave={scheduleClose}
      onFocus={() => { cancelClose(); setOpen(true); }}
      onBlur={scheduleClose}
    >
      <button className="localIdentity profileTrigger" type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true">
        {userAvatar ? (
          <img className="identityAvatar" src={userAvatar} alt="" referrerPolicy="no-referrer" />
        ) : (
          <div className="identityMark">
            <ShieldCheck size={17} />
          </div>
        )}
        <div>
          <strong>{userName}</strong>
          <span>{userEmail}</span>
        </div>
      </button>
      {open && (
        <div className="profilePopup" role="menu">
          <div className="profilePopupUser">
            <span className="profilePopupName">{userName}</span>
            <span className="profilePopupEmail">{userEmail}</span>
          </div>
          <button
            className="profileSignOutBtn"
            type="button"
            onClick={onSignOut}
            disabled={authWorking}
            role="menuitem"
          >
            <LogOut size={15} />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function ImportReviewModal({
  review,
  categoryOptions,
  debtAccounts,
  accounts,
  formatter,
  onClose,
  onAccountChange,
  onToggleFlip,
  onRowChange,
  onToggleAll,
  onSkipDuplicates,
  onKeepApart,
  onBulkCategory,
  onConfirm,
  transferAccounts,
  onYnabAccountChange,
  privacy,
}: {
  onYnabAccountChange: (id: string, patch: Partial<YnabAccountDraft>) => void;
  privacy: boolean;
  review: ImportReviewState;
  categoryOptions: string[];
  debtAccounts: Account[];
  // The user's other money accounts a transfer row can be linked to.
  transferAccounts: Account[];
  accounts: Account[];
  formatter: Intl.NumberFormat;
  onClose: () => void;
  onAccountChange: (accountId: string) => void;
  onToggleFlip: () => void;
  onRowChange: (id: string, patch: Partial<CsvImportRow>) => void;
  onToggleAll: (include: boolean) => void;
  onSkipDuplicates: () => void;
  onKeepApart: (id: string) => void;
  onBulkCategory: (category: string) => void;
  onConfirm: () => void;
}) {
  const [bulkCategory, setBulkCategory] = useState("");
  const [showAutoRows, setShowAutoRows] = useState(false);
  const selectedCount = review.rows.filter((row) => row.include).length;
  const duplicateCount = review.rows.filter((row) => row.duplicate).length;
  const replacingCount = new Set(review.rows.filter((row) => row.include && row.replaces).map((row) => row.replaces!.entryId)).size;
  const totalAmount = review.rows.filter((row) => row.include).reduce((sum, row) => sum + row.amount, 0);
  const ynabAccountCount = review.ynab?.accounts.filter((draft) => draft.include).length ?? 0;
  const hasErrors = review.errors.length > 0 && review.rows.length === 0 && !ynabAccountCount;

  // Confidence triage: rows the pipeline is sure about stay out of the way; the
  // user's attention goes only where the system is unsure.
  const autoRows = review.rows.filter((row) => !row.duplicate && row.confidence >= 0.9);
  const checkRows = review.rows.filter((row) => !row.duplicate && row.confidence >= 0.6 && row.confidence < 0.9);
  const needsYouRows = review.rows.filter((row) => row.duplicate || row.confidence < 0.6);
  const reviewCount = checkRows.length + needsYouRows.length;

  function applyBulkCategory() {
    onBulkCategory(bulkCategory);
    setBulkCategory("");
  }

  return (
    <div className="modalBackdrop">
      <section className="importModal" role="dialog" aria-modal="true" aria-labelledby="import-review-title">
        <header className="importModalHeader">
          <div>
            <span className="eyebrow">
              {review.format === "pdf" ? `PDF statement review${review.bank ? ` · ${review.bank}` : ""}` : review.format === "ynab" ? "YNAB register review" : "CSV Review"}
            </span>
            <h2 id="import-review-title">{review.fileName}</h2>
          </div>
          <button className="iconButton" type="button" onClick={onClose} aria-label="Close CSV review">
            <X size={18} />
          </button>
        </header>

        <div className="importStats" aria-label="Import summary">
          <span>
            Rows <b>{review.totalRows}</b>
          </span>
          <span>
            Selected <b>{selectedCount}</b>
          </span>
          <span>
            Duplicates <b>{duplicateCount}</b>
          </span>
          {replacingCount > 0 && (
            <span title="Bank rows that take the place of entries already in your ledger, so the money counts once">
              Replacing <b>{replacingCount}</b>
            </span>
          )}
          <span>
            Net <b className={totalAmount >= 0 ? "positiveText" : "negativeText"}>{formatter.format(totalAmount)}</b>
          </span>
        </div>

        {review.ynab && <YnabAccountsSection drafts={review.ynab.accounts} formatter={formatter} privacy={privacy} onChange={onYnabAccountChange} />}

        {review.canFlip && review.signInverted && (
          <div className="signFlipBanner" role="status">
            <CreditCard size={15} />
            <span>
              Credit-card statement detected — amounts were flipped so purchases count as spending and refunds as money in.
            </span>
            <button className="commandButton" type="button" onClick={onToggleFlip}>
              Undo flip
            </button>
          </div>
        )}

        {hasErrors ? (
          <div className="importErrorList" role="alert">
            {review.errors.map((error) => (
              <p key={error}>{error}</p>
            ))}
          </div>
        ) : (
          <>
            <div className="importToolbar">
              <div className="buttonRow">
                <button className="commandButton" type="button" onClick={() => onToggleAll(true)}>
                  Select all
                </button>
                <button className="commandButton" type="button" onClick={() => onToggleAll(false)}>
                  Clear all
                </button>
                <button className="commandButton" type="button" onClick={onSkipDuplicates}>
                  Skip duplicates
                </button>
                {review.canFlip && !review.signInverted && (
                  <button
                    className="commandButton"
                    type="button"
                    title="Credit-card statements list purchases as positive amounts — flip so they count as spending"
                    onClick={onToggleFlip}
                  >
                    <CreditCard size={15} />
                    Card statement? Flip in/out
                  </button>
                )}
              </div>
              {accounts.length > 0 && !review.ynab && (
                <label className="bulkCategoryField importAccountField">
                  <span className="accountToastDot" style={{ background: accounts.find((account) => account.id === review.accountId)?.color }} />
                  <span>All rows go into</span>
                  <select
                    value={review.accountId ?? ""}
                    onChange={(event) => onAccountChange(event.target.value)}
                    aria-label="Account these transactions belong to"
                  >
                    {accounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="bulkCategoryField">
                <span>Bulk category</span>
                <input
                  value={bulkCategory}
                  list="import-category-options"
                  placeholder="Category"
                  onChange={(event) => setBulkCategory(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") applyBulkCategory();
                  }}
                />
                <button className="commandButton" type="button" onClick={applyBulkCategory}>
                  Apply
                </button>
              </label>
            </div>

            <datalist id="import-category-options">
              {categoryOptions.map((option) => (
                <option value={option} key={option} />
              ))}
            </datalist>

            <div className="importTableShell">
              {autoRows.length > 0 && (
                <div className="importBucket auto">
                  <button className="importBucketHeader" type="button" onClick={() => setShowAutoRows((show) => !show)} aria-expanded={showAutoRows}>
                    <Check size={15} />
                    <span>
                      <b>{autoRows.length}</b> matched your rules — imported as-is
                    </span>
                    {showAutoRows ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  </button>
                  {showAutoRows && (
                    <ImportBucketTable rows={autoRows} formatter={formatter} categoryOptions={categoryOptions} debtAccounts={debtAccounts} transferAccounts={transferAccounts} onRowChange={onRowChange} onKeepApart={onKeepApart} />
                  )}
                </div>
              )}

              {checkRows.length > 0 && (
                <div className="importBucket check">
                  <div className="importBucketHeader static">
                    <Info size={15} />
                    <span>
                      <b>{checkRows.length}</b> probably right — worth a glance
                    </span>
                  </div>
                  <ImportBucketTable rows={checkRows} formatter={formatter} categoryOptions={categoryOptions} debtAccounts={debtAccounts} transferAccounts={transferAccounts} onRowChange={onRowChange} onKeepApart={onKeepApart} />
                </div>
              )}

              {needsYouRows.length > 0 && (
                <div className="importBucket needs">
                  <div className="importBucketHeader static">
                    <AlertCircle size={15} />
                    <span>
                      <b>{needsYouRows.length}</b> need you — duplicates and unknowns
                    </span>
                  </div>
                  <ImportBucketTable rows={needsYouRows} formatter={formatter} categoryOptions={categoryOptions} debtAccounts={debtAccounts} transferAccounts={transferAccounts} onRowChange={onRowChange} onKeepApart={onKeepApart} />
                </div>
              )}
            </div>
          </>
        )}

        <footer className="importModalFooter">
          <button className="commandButton" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="navCta inlineCta" type="button" disabled={(selectedCount === 0 && !ynabAccountCount) || hasErrors} onClick={onConfirm}>
            {selectedCount === 0 && ynabAccountCount
              ? `Bring in ${ynabAccountCount} account${ynabAccountCount === 1 ? "" : "s"}`
              : reviewCount > 0
                ? `Import ${selectedCount} (review ${reviewCount})`
                : `Import ${selectedCount}`}
          </button>
        </footer>
      </section>
    </div>
  );
}

function ImportBucketTable({
  rows,
  formatter,
  categoryOptions,
  debtAccounts,
  transferAccounts,
  onRowChange,
  onKeepApart,
}: {
  rows: CsvImportRow[];
  formatter: Intl.NumberFormat;
  categoryOptions: string[];
  debtAccounts: Account[];
  transferAccounts: Account[];
  onRowChange: (id: string, patch: Partial<CsvImportRow>) => void;
  onKeepApart: (id: string) => void;
}) {
  return (
    <table className="importTable">
      <thead>
        <tr>
          <th>Import</th>
          <th>Date</th>
          <th>Transaction</th>
          <th>Amount</th>
          <th>Type</th>
          <th>Category</th>
          <th>Signal</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <ImportReviewTableRow
            key={row.id}
            row={row}
            formatter={formatter}
            categoryOptions={categoryOptions}
            debtAccounts={debtAccounts}
            transferAccounts={transferAccounts}
            onChange={(patch) => onRowChange(row.id, patch)}
            onKeepApart={() => onKeepApart(row.id)}
          />
        ))}
      </tbody>
    </table>
  );
}

function ImportReviewTableRow({
  row,
  formatter,
  categoryOptions,
  debtAccounts,
  transferAccounts,
  onChange,
  onKeepApart,
}: {
  row: CsvImportRow;
  formatter: Intl.NumberFormat;
  categoryOptions: string[];
  debtAccounts: Account[];
  transferAccounts: Account[];
  onChange: (patch: Partial<CsvImportRow>) => void;
  onKeepApart: () => void;
}) {
  return (
    <tr className={`${row.include ? "selected" : ""} ${row.duplicate ? "duplicate" : ""}`}>
      <td>
        <label className="checkCell">
          <input
            type="checkbox"
            checked={row.include}
            disabled={row.kind === "transfer" && !row.transferAccountId}
            onChange={(event) => onChange({ include: event.target.checked })}
            aria-label={`Import ${row.description}`}
          />
        </label>
      </td>
      <td>{formatShortDate(row.date)}</td>
      <td>
        <input
          className="importNameInput"
          value={row.name}
          aria-label={`Name for ${row.description}`}
          onChange={(event) => onChange({ name: event.target.value })}
        />
        <span title={row.description}>{row.name === row.description ? `Row ${row.rowNumber}` : row.description}</span>
      </td>
      <td className={row.amount >= 0 ? "positiveText" : "negativeText"}>{formatter.format(row.amount)}</td>
      <td>
        <select
          value={row.kind}
          aria-label={`Type for ${row.description}`}
          onChange={(event) => onChange(importKindPatch(event.target.value as TransactionKind, row))}
        >
          <option value="expense">Expense</option>
          <option value="income">Income</option>
          <option value="debt-payment">Debt payment</option>
          <option value="transfer">Transfer (between accounts)</option>
        </select>
      </td>
      <td>
        <input
          value={row.category}
          list="import-category-options"
          aria-label={`Category for ${row.description}`}
          onChange={(event) => onChange({ category: event.target.value, note: row.suggestedCategory === event.target.value ? row.note : "Edited" })}
        />
        {row.kind === "debt-payment" && debtAccounts.length > 0 && (
          <select
            className="importDebtAccountSelect"
            value={row.debtAccountId ?? ""}
            aria-label={`Debt account for ${row.description}`}
            onChange={(event) => onChange({ debtAccountId: event.target.value || undefined })}
          >
            <option value="">Not linked to an account</option>
            {debtAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                Pays {account.name}
              </option>
            ))}
          </select>
        )}
        {row.kind === "transfer" && transferAccounts.length > 0 && (
          <select
            className="importDebtAccountSelect"
            value={row.transferAccountId ?? ""}
            aria-label={`Other account for ${row.description}`}
            onChange={(event) => onChange({ transferAccountId: event.target.value })}
          >
            <option value="">Not tracked (skip)</option>
            {transferAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                {row.amount < 0 ? "To" : "From"} {account.name}
              </option>
            ))}
          </select>
        )}
      </td>
      <td>
        <span className={row.duplicate ? "importSignal duplicate" : row.confidence < 0.5 ? "importSignal low" : "importSignal"}>
          {row.duplicate ? "Duplicate" : row.replaces ? "Replaces" : `${Math.round(row.confidence * 100)}%`}
        </span>
        <em>{row.note}</em>
        {row.replaces && (
          <button className="importKeepBoth" type="button" onClick={onKeepApart} aria-label={`Keep ${row.description} and ${row.replaces.label} as two entries`}>
            Keep both
          </button>
        )}
      </td>
    </tr>
  );
}

function importKindPatch(kind: TransactionKind, row: CsvImportRow): Partial<CsvImportRow> {
  if (kind === "income") {
    return {
      kind,
      amount: Math.abs(row.amount),
      category: row.category === "Unsorted" || row.category === "Transfers" || row.category === "Debt payments" ? "Income" : row.category,
      include: true,
      note: row.suggestedKind === kind ? row.note : "Edited",
      debtAccountId: undefined,
    };
  }

  if (kind === "transfer") {
    return {
      kind,
      category: "Transfers",
      include: false,
      note: "Won’t import — saved as transfer",
      debtAccountId: undefined,
    };
  }

  if (kind === "debt-payment") {
    return {
      kind,
      amount: -Math.abs(row.amount),
      category: "Debt payments",
      include: true,
      note: row.suggestedKind === kind ? row.note : "Edited",
    };
  }

  return {
    kind,
    amount: -Math.abs(row.amount),
    category: row.category === "Income" || row.category === "Transfers" ? "Unsorted" : row.category,
    include: true,
    note: row.suggestedKind === kind ? row.note : "Edited",
    debtAccountId: undefined,
  };
}

type GettingStartedItem = {
  id: string;
  label: string;
  hint: string;
  done: boolean;
  action: () => void;
};

function GettingStartedCard({
  items,
  onRestartSetup,
  onDismiss,
}: {
  items: GettingStartedItem[];
  onRestartSetup: () => void;
  onDismiss: () => void;
}) {
  const doneCount = items.filter((item) => item.done).length;
  const allDone = doneCount === items.length;

  return (
    <article className="gettingStarted" aria-label="Getting started checklist">
      <div className="gettingStartedHead">
        <div className="gettingStartedTitle">
          <h3>{allDone ? "You're fully set up" : "Getting started"}</h3>
          <span>
            {doneCount} of {items.length} done
          </span>
        </div>
        <div className="gettingStartedMeter" aria-hidden="true">
          <span style={{ width: `${Math.round((doneCount / items.length) * 100)}%` }} />
        </div>
        {!allDone && (
          <button className="quietButton gettingStartedRestart" type="button" onClick={onRestartSetup}>
            <Sparkles size={13} />
            Quick setup
          </button>
        )}
        <button className="iconButton" type="button" onClick={onDismiss} aria-label="Hide getting started checklist" data-tip="Hide checklist">
          <X size={15} />
        </button>
      </div>
      <div className="gettingStartedItems">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.done ? "gsItem done" : "gsItem"}
            onClick={item.action}
            disabled={item.done}
          >
            <span className="gsCheck" aria-hidden="true">
              {item.done ? <Check size={13} /> : null}
            </span>
            <span className="gsLabel">
              <strong>{item.label}</strong>
              <em>{item.hint}</em>
            </span>
            {!item.done && <ChevronRight size={15} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </article>
  );
}

function CategoryContextMenu({
  expense,
  options,
  debtAccounts,
  savingsAccounts,
  formatter,
  privacy,
  x,
  y,
  onMove,
  onUngroup,
  onLinkDebt,
  onLinkSavings,
  onSplit,
}: {
  expense: ExpenseEntry;
  options: CategoryOption[];
  debtAccounts: Account[];
  savingsAccounts: Account[];
  formatter: Intl.NumberFormat;
  privacy: boolean;
  x: number;
  y: number;
  onMove: (category: string) => void;
  onUngroup: () => void;
  onLinkDebt: (debtAccountId: string | undefined) => void;
  onLinkSavings: (toAccountId: string | undefined) => void;
  onSplit: () => void;
}) {
  return (
    <div
      className="categoryContextMenu"
      role="menu"
      aria-label={`Move ${expense.name} to category`}
      style={{ left: x, top: y } as CSSProperties}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
    >
      <button className="contextMenuItem contextMenuSplit" type="button" role="menuitem" onClick={onSplit}>
        <Split size={14} />
        <span>{isSplit(expense) ? "Edit split" : "Split across categories"}</span>
      </button>
      <span className="contextMenuDivider" />
      <div className="contextMenuTitle">
        <span>Move to category</span>
        <strong>{expense.name}</strong>
      </div>
      <div className="contextMenuList">
        {options.length ? (
          options.map((option) => {
            const active = option.name === expense.category;
            return (
              <button
                className={active ? "contextMenuItem active" : "contextMenuItem"}
                type="button"
                role="menuitem"
                key={option.name}
                disabled={active}
                aria-label={active ? `${option.name} current category` : `Move to ${option.name}`}
                onClick={() => onMove(option.name)}
              >
                <span className="swatch small" style={{ background: option.color }} />
                <span>{option.name}</span>
                <em className={privacy ? "masked contextMenuMeta" : "contextMenuMeta"}>
                  {option.count} · {formatter.format(option.total)}
                </em>
                {active && <Check size={14} />}
              </button>
            );
          })
        ) : (
          <div className="contextMenuEmpty">No categories yet</div>
        )}
      </div>
      {expense.category && (
        <>
          <span className="contextMenuDivider" />
          <button className="contextMenuItem contextMenuUngroup" type="button" role="menuitem" onClick={onUngroup}>
            <span />
            <span>Remove from category</span>
          </button>
        </>
      )}
      {debtAccounts.length > 0 && (
        <>
          <span className="contextMenuDivider" />
          <div className="contextMenuTitle">
            <span>Count as payment towards</span>
          </div>
          <div className="contextMenuList">
            {debtAccounts.map((account) => {
              const active = account.id === expense.debtAccountId;
              return (
                <button
                  className={active ? "contextMenuItem active" : "contextMenuItem"}
                  type="button"
                  role="menuitem"
                  key={account.id}
                  aria-label={active ? `Unlink from ${account.name}` : `Count as payment towards ${account.name}`}
                  onClick={() => onLinkDebt(active ? undefined : account.id)}
                >
                  <span className="swatch small" style={{ background: account.color }} />
                  <span>{account.name}</span>
                  <em className={privacy ? "masked contextMenuMeta" : "contextMenuMeta"}>{formatter.format(account.balance)}</em>
                  {active && <Check size={14} />}
                </button>
              );
            })}
          </div>
        </>
      )}
      {savingsAccounts.length > 0 && (
        <>
          <span className="contextMenuDivider" />
          <div className="contextMenuTitle">
            <span>Money moved into</span>
          </div>
          <div className="contextMenuList">
            {savingsAccounts.map((account) => {
              const active = account.id === expense.toAccountId;
              return (
                <button
                  className={active ? "contextMenuItem active" : "contextMenuItem"}
                  type="button"
                  role="menuitem"
                  key={account.id}
                  aria-label={active ? `Unlink from ${account.name}` : `Count as money into ${account.name}`}
                  onClick={() => onLinkSavings(active ? undefined : account.id)}
                >
                  <span className="swatch small" style={{ background: account.color }} />
                  <span>{account.name}</span>
                  <em className={privacy ? "masked contextMenuMeta" : "contextMenuMeta"}>{formatter.format(account.balance)}</em>
                  {active && <Check size={14} />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function Panel({
  title,
  total,
  tone,
  count,
  privacy,
  formatter,
  action,
  children,
}: {
  title: string;
  total: number;
  tone: "income" | "expense";
  count: number;
  privacy: boolean;
  formatter: Intl.NumberFormat;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className={`panel ${tone}`}>
      <div className="panelHeader">
        <div>
          <h2>
            <span className="panelGlyph" aria-hidden="true">
              {tone === "income" ? <ArrowDown size={18} /> : <ArrowUp size={18} />}
            </span>
            {title}
          </h2>
          <span className="panelMeta">
            {count} {count === 1 ? "item" : "items"}
            {action}
          </span>
        </div>
        <strong className={privacy ? "masked" : ""}>
          <AnimatedCurrency value={total} formatter={formatter} />
        </strong>
      </div>
      {children}
    </article>
  );
}

// The account a transaction belongs to, as a dot in that account's colour. Clicking moves the
// transaction to the next account, and its money with it. A row that moves no money right now (a
// plan, a future date, or dated before the account's balance was typed) shows a hollow ring, and
// the hint says why. Hidden until the user has an account.
function AccountDot({ account, label, onCycle, uncounted }: { account?: Account; label: string; onCycle: () => void; uncounted?: UncountedReason | null }) {
  if (!account) return <span className="accountDot empty" aria-hidden="true" />;
  const why = uncounted ? uncountedText(uncounted) : null;
  return (
    <button
      className={why ? "accountDot uncounted" : "accountDot"}
      type="button"
      style={{ background: why ? "transparent" : account.color, "--dot-color": account.color } as CSSProperties}
      onClick={onCycle}
      aria-label={`${label} is in ${account.name}${why ? `, ${why}` : ""}. Move to the next account`}
      data-tip={why ? `${account.name} · ${why}` : `${account.name} · click to change account`}
    />
  );
}

function uncountedText(reason: UncountedReason): string {
  if (reason.kind === "planned") return "planned, moves the balance once paid";
  if (reason.kind === "future") return `moves the balance on ${formatShortDate(reason.date)}`;
  return "dated before this balance was set, so already in it";
}

// A plan's clock, on the row: click it once the money has gone (or arrived).
type PlanState = { due: boolean; date: string } | null;

function PlanButton({ plan, label, debtName, onMarkPaid }: { plan: NonNullable<PlanState>; label: string; debtName?: string; onMarkPaid: () => void }) {
  const when = formatShortDate(plan.date);
  const tip = plan.due
    ? `Due ${when}. Click once it's paid${debtName ? `, or import your statement` : ""}`
    : `Planned for ${when}${debtName ? ` from ${debtName}` : ""}. Click to mark it paid`;
  return (
    <button
      className={plan.due ? "iconButton rowAction planButton due" : "iconButton rowAction planButton"}
      type="button"
      onClick={onMarkPaid}
      aria-label={`${label} is ${plan.due ? `due since ${when}` : `planned for ${when}`}. Mark as paid`}
      data-tip={tip}
    >
      <Clock3 size={15} />
    </button>
  );
}

function IncomeRow({
  income,
  account,
  onCycleAccount,
  privacy,
  symbol,
  dragging,
  dropState,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDrop,
  onMove,
  onChange,
  onRenamed,
  onRemove,
  onPeek,
  arriveIndex,
  quietAccount,
  uncounted,
  plan,
  onMarkPaid,
}: {
  income: IncomeEntry;
  account?: Account;
  uncounted?: UncountedReason | null;
  plan?: PlanState;
  onMarkPaid?: () => void;
  onCycleAccount: () => void;
  privacy: boolean;
  symbol: string;
  dragging: boolean;
  dropState?: ExpenseDropState;
  onDragStart: () => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
  onDrop: () => void;
  onMove: (direction: -1 | 1) => void;
  onChange: (patch: Partial<IncomeEntry>) => void;
  onRenamed: (previousName: string) => void;
  onRemove: () => void;
  onPeek: (origin: HTMLElement) => void;
  arriveIndex?: number;
  quietAccount?: boolean;
}) {
  const renameTracking = useRenameTracking(onRenamed);
  // A custom MIME type keeps income drags out of the expense column's drop targets.
  function handleDragStart(event: DragEvent<HTMLElement>) {
    event.stopPropagation();
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/x-income-id", income.id);
    onDragStart();
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    onDrop();
  }

  const dropClass = dropState === "before" ? "dropBefore" : dropState === "after" ? "dropAfter" : dropState === "combine" ? "dropCombine" : "";

  return (
    <div
      className={`financeRow incomeRow ${plan ? "isPlanned" : ""} ${dragging ? "dragging" : ""} ${dropClass}${arriveIndex !== undefined ? " rowArrive" : ""}${quietAccount ? " quietAccount" : ""}`}
      style={arriveIndex !== undefined ? ({ "--arrive-i": arriveIndex } as CSSProperties) : undefined}
      data-income-id={income.id}
      draggable
      onDragStart={handleDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDrop={handleDrop}
    >
      <button
        className="dragHandle"
        type="button"
        draggable
        onDragStart={handleDragStart}
        onDragEnd={onDragEnd}
        onKeyDown={(event) => {
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            onMove(event.key === "ArrowUp" ? -1 : 1);
          }
        }}
        aria-label={`Move ${income.source || "income"}`}
        data-tip="Drag to reorder, or focus and use the arrow keys"
      >
        ::
      </button>
      <AccountDot account={account} label={income.source || "income"} onCycle={onCycleAccount} uncounted={uncounted} />
      <input
        value={income.source}
        onChange={(event) => onChange({ source: capitalizeFirst(event.target.value) })}
        onKeyDown={blurOnEnter}
        {...renameTracking}
        aria-label="Income source"
      />
      <MoneyInput
        ariaLabel="Income amount"
        value={String(income.amount)}
        symbol={symbol}
        privacy={privacy}
        onEnter={({ currentTarget }) => currentTarget.blur()}
        onChange={(value) => onChange({ amount: Number(value) })}
      />
      <div className="rowActions">
        {plan && onMarkPaid && <PlanButton plan={plan} label={income.source || "This income"} onMarkPaid={onMarkPaid} />}
        <RecurringToggle
          recurring={income.recurring}
          kind="income"
          onToggle={() => onChange({ recurring: !income.recurring })}
        />
        <button
          className="iconButton rowAction rowPeek"
          type="button"
          onClick={(event) => onPeek(event.currentTarget)}
          aria-label={`Details for ${income.source || "this income"}`}
          data-tip="Details"
        >
          <PanelRight size={16} />
        </button>
        <button className="iconButton rowAction" type="button" onClick={onRemove} aria-label="Remove income">
          <Trash2 size={17} />
        </button>
      </div>
    </div>
  );
}

// Remembers a name field's value on focus and reports the old value when the
// edit is committed with a different name, so the ledger can offer "rename all".
function useRenameTracking(onRenamed: (previousName: string) => void) {
  const nameAtFocusRef = useRef<string | null>(null);
  return {
    onFocus: (event: { currentTarget: HTMLInputElement }) => {
      nameAtFocusRef.current = event.currentTarget.value;
    },
    onBlur: (event: { currentTarget: HTMLInputElement }) => {
      const previousName = nameAtFocusRef.current;
      nameAtFocusRef.current = null;
      if (previousName !== null && previousName.trim() !== event.currentTarget.value.trim()) onRenamed(previousName);
    },
  };
}

function RenameAllModal({
  prompt,
  onRenameAll,
  onJustThisOne,
}: {
  prompt: RenamePrompt;
  onRenameAll: () => void;
  onJustThisOne: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const dismissRef = useRef(onJustThisOne);
  dismissRef.current = onJustThisOne;
  useEffect(() => {
    // Focus the dialog itself, not a button. The prompt opens on the keydown of the Enter that
    // committed the rename; Chromium delivers that keystroke's keypress to whatever is focused by
    // then and treats Enter on a button as a click — so focusing "Rename all" here would confirm
    // the prompt before anyone saw it. Tab reaches the buttons; Escape dismisses.
    dialogRef.current?.focus();
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") dismissRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const { from, to, others, months } = prompt;
  const noun = prompt.kind === "income" ? "income" : "expense";
  return (
    <div
      className="modalBackdrop mergeBackdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onJustThisOne();
      }}
    >
      <div className="mergeModal" role="dialog" aria-modal="true" aria-labelledby="rename-all-title" ref={dialogRef} tabIndex={-1}>
        <div className="mergeModalIcon">
          <PenLine size={24} />
        </div>
        <h2 id="rename-all-title">Rename every “{from}”?</h2>
        <p>
          {others
            ? `${others} other ${noun}${others === 1 ? "" : "s"} across ${months} month${months === 1 ? "" : "s"} ${others === 1 ? "is" : "are"} also called “${from}”.`
            : `New imports are named “${from}” because of an earlier rename.`}
        </p>
        <div className="mergeOptions">
          <button className="mergeOption" type="button" onClick={onRenameAll}>
            <strong>{others ? `Rename all to “${to}”` : `Use “${to}” from now on`}</strong>
            <span>{others ? `${others + 1} transactions` : "Future imports"}</span>
            <small>Future imports with this name will be called “{to}” too.</small>
          </button>
          <button className="mergeOption" type="button" onClick={onJustThisOne}>
            <strong>Just this one</strong>
            <span>1 transaction</span>
            <small>{others ? `The others stay “${from}”.` : "Future imports keep the old name."}</small>
          </button>
        </div>
      </div>
    </div>
  );
}

function RecurringToggle({
  recurring,
  kind,
  onToggle,
}: {
  recurring: boolean;
  kind: "income" | "expense";
  onToggle: () => void;
}) {
  const label = recurring
    ? `Recurring ${kind} — counts every month in the projection`
    : `One-off ${kind} — counted once, not projected forward`;
  return (
    <button
      className={recurring ? "recurToggle active" : "recurToggle"}
      type="button"
      onClick={onToggle}
      aria-pressed={recurring}
      aria-label={label}
      data-tip={label}
    >
      <Repeat size={15} />
    </button>
  );
}

function ExpenseRow({
  expense,
  account,
  onCycleAccount,
  privacy,
  formatter,
  symbol,
  linkedAccountName,
  savingsAccountName,
  dragging,
  grouping,
  dropState,
  onDragStart,
  onDragOverExpense,
  onDragEnd,
  onDropOnExpense,
  onOpenCategoryMenu,
  onSelectForGroup,
  onChange,
  onRenamed,
  onRemove,
  onPeek,
  arriveIndex,
  quietAccount,
  uncounted,
  plan,
  onMarkPaid,
  onOpenSplit,
}: {
  expense: ExpenseEntry;
  account?: Account;
  onOpenSplit?: (x: number, y: number) => void;
  uncounted?: UncountedReason | null;
  plan?: PlanState;
  onMarkPaid?: () => void;
  onCycleAccount: () => void;
  privacy: boolean;
  formatter: Intl.NumberFormat;
  symbol: string;
  linkedAccountName?: string;
  savingsAccountName?: string;
  dragging: boolean;
  grouping: boolean;
  dropState?: ExpenseDropState;
  onDragStart: () => void;
  onDragOverExpense: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
  onDropOnExpense: (sourceId: string) => void;
  onOpenCategoryMenu: (event: ReactMouseEvent<HTMLDivElement>) => void;
  onSelectForGroup: () => void;
  onChange: (patch: Partial<ExpenseEntry>) => void;
  onRenamed: (previousName: string) => void;
  onRemove: () => void;
  onPeek: (origin: HTMLElement) => void;
  arriveIndex?: number;
  quietAccount?: boolean;
}) {
  const renameTracking = useRenameTracking(onRenamed);
  function handleDragStart(event: DragEvent<HTMLElement>) {
    event.stopPropagation();
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", expense.id);
    onDragStart();
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    const sourceId = event.dataTransfer.getData("text/plain");
    if (sourceId) onDropOnExpense(sourceId);
    onDragEnd();
  }

  const dropClass =
    dropState === "before" ? "dropBefore" : dropState === "after" ? "dropAfter" : dropState === "combine" ? "dropCombine" : "";

  return (
    <div
      className={`financeRow expenseRow ${expense.scheduledPayment || plan ? "isPlanned" : ""} ${dragging ? "dragging" : ""} ${grouping ? "groupingSource" : ""} ${dropClass}${arriveIndex !== undefined ? " rowArrive" : ""}${quietAccount ? " quietAccount" : ""}`}
      style={arriveIndex !== undefined ? ({ "--arrive-i": arriveIndex } as CSSProperties) : undefined}
      data-expense-name={expense.name}
      data-expense-id={expense.id}
      draggable
      onDragStart={handleDragStart}
      onDragOver={onDragOverExpense}
      onDragEnd={onDragEnd}
      onDrop={handleDrop}
      onContextMenu={onOpenCategoryMenu}
    >
      <button
        className="dragHandle"
        type="button"
        draggable
        onDragStart={handleDragStart}
        onDragEnd={onDragEnd}
        onClick={onSelectForGroup}
        aria-label={`Select ${expense.name} for grouping`}
        data-tip="Drag onto another expense, or tap two handles to group"
      >
        ::
      </button>
      <AccountDot account={account} label={expense.name || "expense"} onCycle={onCycleAccount} uncounted={uncounted} />
      <input
        value={expense.name}
        onChange={(event) => onChange({ name: capitalizeFirst(event.target.value) })}
        onKeyDown={blurOnEnter}
        {...renameTracking}
        aria-label="Expense name"
      />
      <MoneyInput
        ariaLabel="Expense amount"
        value={String(expense.amount)}
        symbol={symbol}
        privacy={privacy}
        onEnter={({ currentTarget }) => currentTarget.blur()}
        onChange={(value) => onChange({ amount: Number(value) })}
      />
      <span className={privacy ? "rowTotal masked" : "rowTotal"}>{formatter.format(expense.amount)}</span>
      <div className="rowActions">
        {plan && onMarkPaid && <PlanButton plan={plan} label={expense.name || "This expense"} debtName={expense.debtAccountId ? linkedAccountName : undefined} onMarkPaid={onMarkPaid} />}
        {expense.scheduledPayment && !plan && (
          <span
            className="plannedBadge"
            aria-label={`Planned from ${linkedAccountName ?? "your debt account"}. Your real payment replaces it when you import your statement, or type the amount you paid.`}
            data-tip={`Planned from ${linkedAccountName ?? "your debt account"}. Your real payment replaces it when you import your statement, or type the amount you paid.`}
          >
            <Clock3 size={15} />
          </span>
        )}
        {/* A planned row always repeats (it comes from the account), and its clock already names
            the account, so it shows neither the link badge nor the repeat toggle. */}
        {isSplit(expense) && (
          <button
            className="debtLinkBadge splitBadge"
            type="button"
            aria-label={`Split: ${expenseParts(expense).map((part) => `${part.category} ${privacy ? "" : formatter.format(part.amount)}`.trim()).join(", ")}. Edit split`}
            data-tip={`Split: ${expenseParts(expense).map((part) => `${part.category} ${privacy ? "•••" : formatter.format(part.amount)}`).join(" · ")}`}
            onClick={(event) => onOpenSplit?.(event.clientX, event.clientY)}
          >
            <Split size={15} />
          </button>
        )}
        {(expense.tags ?? []).filter((tag) => !parseTags(expense.name).includes(tag)).slice(0, 2).map((tag) => (
          <span key={tag} className="tagChip">
            #{tag}
          </span>
        ))}
        {savingsAccountName && (
          <span
            className="debtLinkBadge"
            aria-label={`Counts as money into ${savingsAccountName}`}
            data-tip={`Counts as money into ${savingsAccountName}`}
          >
            <PiggyBank size={15} />
          </span>
        )}
        {linkedAccountName && !expense.scheduledPayment && (
          <span
            className="debtLinkBadge"
            aria-label={`Counts as a payment towards ${linkedAccountName}`}
            data-tip={`Counts as a payment towards ${linkedAccountName}`}
          >
            <CreditCard size={15} />
          </span>
        )}
        {!expense.scheduledPayment && (
          <RecurringToggle
            recurring={expense.recurring}
            kind="expense"
            onToggle={() => onChange({ recurring: !expense.recurring })}
          />
        )}
        <button
          className="iconButton rowAction rowPeek rowPeekIcon"
          type="button"
          onClick={(event) => onPeek(event.currentTarget)}
          aria-label={`Details for ${expense.name || "this expense"}`}
          data-tip="Details"
        >
          <PanelRight size={16} />
        </button>
        <button className="iconButton rowAction" type="button" onClick={onRemove} aria-label="Remove expense">
          <Trash2 size={17} />
        </button>
      </div>
    </div>
  );
}

function AccountRow({
  account,
  otherColors,
  region,
  taxProfile,
  symbol,
  formatter,
  privacy,
  autoNote,
  onChange,
  onRemove,
}: {
  account: Account;
  // Colours the other accounts use, so the swatch only offers ones that keep dots distinct.
  otherColors: string[];
  region: RegionKey;
  taxProfile: LedgerState["taxProfile"];
  symbol: string;
  formatter: Intl.NumberFormat;
  privacy: boolean;
  autoNote?: string;
  onChange: (patch: Partial<Account>) => void;
  onRemove: () => void;
}) {
  const isDebt = account.accountClass === "debt";
  const hasLimit = isDebt && !isLoanType(account.type);
  const utilization = hasLimit && account.creditLimit > 0 ? clampPercent((account.balance / account.creditLimit) * 100) : 0;
  const typeOptions = accountTypeOptionsFor(region, account.accountClass, account.type);
  const typeInfo = accountTypeOption(region, account.accountClass, account.type);
  const payoff = isDebt ? estimateDebtPayoff(account) : null;
  const hasDetails = isDebt ? isLoanType(account.type) : supportsPlanDetails(account.accountClass, account.type);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const payroll = !isDebt && account.contributionSource === "payroll";

  // A new type brings its own tax treatment and contribution source; the user can still change them.
  function changeType(type: AccountType) {
    onChange({
      type,
      ...(isDebt
        ? {}
        : {
            taxTreatment: defaultTaxTreatment(region, account.accountClass, type),
            contributionSource: defaultContributionSource(region, account.accountClass, type),
          }),
    });
  }

  return (
    <div className={`debtAccountRow ${isDebt ? "isDebt" : "isAsset"} ${detailsOpen ? "detailsOpen" : ""}`} style={{ "--account-color": account.color } as CSSProperties}>
      <button
        className="swatchButton"
        type="button"
        style={{ background: account.color }}
        onClick={() => onChange({ color: nextAccountColor(account.color, otherColors) })}
        aria-label="Cycle account color"
      />
      <div className="debtAccountMain">
        <input value={account.name} onChange={(event) => onChange({ name: capitalizeFirst(event.target.value) })} aria-label="Account name" />
        <div className="typeSelectWrap">
          <select value={account.type} onChange={(event) => changeType(event.target.value as AccountType)} aria-label={`Type for ${account.name}`}>
            {typeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {typeInfo.info && <InfoHint label={`What is a ${typeInfo.label}?`} text={typeInfo.info} />}
        </div>
      </div>
      <div className="debtField balanceField">
        <span>Balance</span>
        <MoneyInput
          ariaLabel={`Balance for ${account.name}`}
          value={String(account.balance)}
          symbol={symbol}
          privacy={privacy}
          placeholder="Current balance"
          onChange={(value) => onChange({ balance: Math.max(0, Number(value) || 0) })}
        />
      </div>

      {isDebt && !hasLimit ? (
        <div className="debtField limitField payoffField">
          <span>Paid off</span>
          <strong>{payoffLabel(payoff)}</strong>
        </div>
      ) : isDebt ? (
        <div className="debtField limitField">
          <span>Limit</span>
          <MoneyInput
            ariaLabel={`Credit limit for ${account.name}`}
            value={String(account.creditLimit)}
            symbol={symbol}
            privacy={privacy}
            placeholder="Credit limit"
            onChange={(value) => onChange({ creditLimit: Math.max(0, Number(value) || 0) })}
          />
        </div>
      ) : (
        <div className="debtField limitField">
          <span>{payroll ? "Monthly in (you)" : "Monthly in"}</span>
          <MoneyInput
            ariaLabel={`Monthly contribution for ${account.name}`}
            value={String(account.monthlyContribution)}
            symbol={symbol}
            privacy={privacy}
            placeholder="Monthly contribution"
            readOnly={Number(account.contributionPercent) > 0 && Number(taxProfile.grossAnnualSalary) > 0}
            onChange={(value) => onChange({ monthlyContribution: Math.max(0, Number(value) || 0) })}
          />
        </div>
      )}

      <label className="numberField compact hintField aprField">
        <span className="fieldLabel">{rateLabel(account.accountClass, region)}</span>
        <NumberInput
          value={account.rate}
          min={-50}
          max={1000}
          placeholder={rateLabel(account.accountClass, region)}
          onCommit={(value) => onChange({ rate: value })}
          ariaLabel={`${rateLabel(account.accountClass, region)} for ${account.name}`}
        />
        <InfoHint label={`Rate help for ${account.name}`} text={rateHelp(account.accountClass, region)} />
      </label>
      <label className="numberField compact hintField interestFreeField">
        <span className="fieldLabel">{isDebt ? "Promo months" : "Intro months"}</span>
        <NumberInput
          value={account.promoMonths}
          min={0}
          max={120}
          integer
          placeholder={isDebt ? "Promo months left" : "Intro months left"}
          onCommit={(value) => onChange({ promoMonths: clampWholeNumber(value, 120) })}
          ariaLabel={`Promo months for ${account.name}`}
        />
        <InfoHint
          label={`Promo period help for ${account.name}`}
          text={
            isDebt
              ? "Months left on a 0% or balance-transfer rate before the APR applies. It counts down by itself each month, and the forecast uses the promo rate until then."
              : "Months left on an intro rate before the standard rate takes over. It counts down by itself each month. Leave blank if none."
          }
        />
      </label>

      {isDebt ? (
        <>
          <div className="debtField minimumField">
            <span>Monthly</span>
            <MoneyInput
              ariaLabel={`Monthly payment for ${account.name}`}
              value={String(account.minimumPayment)}
              symbol={symbol}
              privacy={privacy}
              placeholder="Monthly payment"
              onChange={(value) => onChange({ minimumPayment: Math.max(0, Number(value) || 0) })}
            />
          </div>
          <label className="numberField compact hintField debtPromoRateField">
            <span className="fieldLabel">Promo rate %</span>
            <NumberInput value={account.promoRate} min={0} max={1000} placeholder="Promo rate %" onCommit={(value) => onChange({ promoRate: value })} ariaLabel={`Promo rate for ${account.name}`} />
            <InfoHint
              label={`Promo rate help for ${account.name}`}
              text="The rate during the promo months: 0 for an interest-free card, or the deal rate for a balance transfer (e.g. 2.9)."
            />
          </label>
          <label className="numberField compact hintField dueField">
            <span className="fieldLabel">Due day</span>
            <NumberInput value={account.dueDay} min={1} max={31} integer placeholder="Due day (1-31)" onCommit={(value) => onChange({ dueDay: clampDueDay(value) })} ariaLabel={`Due day for ${account.name}`} />
            <InfoHint label={`Payment date help for ${account.name}`} text="Day of the month this account payment is due." />
          </label>
        </>
      ) : (
        <label className="numberField compact hintField introRateField">
          <span className="fieldLabel">Intro rate %</span>
          <NumberInput value={account.promoRate} min={0} max={1000} placeholder="Intro rate %" onCommit={(value) => onChange({ promoRate: value })} ariaLabel={`Intro rate for ${account.name}`} />
          <InfoHint label={`Intro rate help for ${account.name}`} text="The rate that applies during the intro months above, before the standard rate takes over." />
        </label>
      )}

      <div className="debtAccountMeta">
        <span>{typeInfo.label}</span>
        <strong className={privacy ? "masked" : ""}>{formatter.format(account.balance)}</strong>
        <em>{[accountMetaCaption(account, utilization, payoff, hasLimit, formatter, privacy, region), autoNote].filter(Boolean).join(" · ")}</em>
        {hasDetails && (
          <button
            className={`detailsToggle ${detailsOpen ? "open" : ""}`}
            type="button"
            onClick={() => setDetailsOpen((open) => !open)}
            aria-expanded={detailsOpen}
            aria-label={`${detailsOpen ? "Hide" : "Show"} ${isDebt ? "loan" : "plan"} details for ${account.name}`}
          >
            {detailsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            {isDebt ? "Loan details" : "Plan details"}
            {!detailsOpen && !isDebt && (account.employerMonthlyContribution || account.contributionPercent) ? " · set" : ""}
          </button>
        )}
      </div>
      <button className="iconButton rowAction" type="button" onClick={onRemove} aria-label={`Remove ${account.name}`}>
        <Trash2 size={17} />
      </button>

      {hasDetails && detailsOpen && (
        <div className="accountDetails">
          {isDebt ? (
            <LoanDetails account={account} region={region} taxProfile={taxProfile} formatter={formatter} privacy={privacy} onChange={onChange} />
          ) : (
            <AccountPlanDetails account={account} region={region} taxProfile={taxProfile} formatter={formatter} symbol={symbol} privacy={privacy} onChange={onChange} />
          )}
        </div>
      )}
    </div>
  );
}

function AccountEditor({
  draft,
  setDraft,
  region,
  symbol,
  assumedReturn,
  onAdd,
}: {
  draft: AccountDraft;
  setDraft: Dispatch<SetStateAction<AccountDraft>>;
  region: RegionKey;
  symbol: string;
  assumedReturn: number;
  onAdd: () => void;
}) {
  const isDebt = draft.accountClass === "debt";
  const isLoan = isDebt && isLoanType(draft.type);
  const typeInfo = accountTypeOption(region, draft.accountClass, draft.type);
  const payroll = !isDebt && typeInfo.payroll;

  function changeClass(accountClass: AccountClass) {
    setDraft((current) => ({ ...current, accountClass, type: defaultTypeForClass(accountClass) }));
  }

  // Every field sits in the same two-column cell (control + hint slot), so the controls line up
  // whether or not they carry an "i" icon.
  return (
    <article className="miniPanel accountEditorPanel">
      <PanelTitle title="Add account" icon={<Landmark size={16} />} />
      <div className="debtDraftGrid">
        <div className="draftField">
          <select className="accountClassSelect" value={draft.accountClass} onChange={(event) => changeClass(event.target.value as AccountClass)} aria-label="Account kind">
            {accountClassOptions(region).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <span className="hintSlot" />
        </div>
        <div className="draftField">
          <select value={draft.type} onChange={(event) => setDraft((current) => ({ ...current, type: event.target.value as AccountType }))} aria-label="Account type">
            {accountTypeOptions(region, draft.accountClass).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {typeInfo.info ? <InfoHint label={`What is a ${typeInfo.label}?`} text={typeInfo.info} /> : <span className="hintSlot" />}
        </div>
        <div className="draftField">
          <input
            value={draft.name}
            placeholder="Account name"
            onChange={(event) => setDraft((current) => ({ ...current, name: capitalizeFirst(event.target.value) }))}
            onKeyDown={(event) => handleDraftEnter(event, onAdd)}
            aria-label="Account name"
          />
          <span className="hintSlot" />
        </div>
        <div className="draftField">
          <MoneyInput
            ariaLabel="Current balance"
            value={draft.balance}
            symbol={symbol}
            placeholder={isDebt ? "Current balance owed" : "Current balance"}
            onChange={(value) => setDraft((current) => ({ ...current, balance: value }))}
          />
          <span className="hintSlot" />
        </div>

        {!isDebt && (
          <div className="draftField">
            <MoneyInput
              ariaLabel="Monthly contribution"
              value={draft.monthlyContribution}
              symbol={symbol}
              placeholder={payroll ? (region === "US" ? "Your monthly contribution from your paycheck" : "Your monthly contribution from your pay") : "Monthly contribution"}
              onChange={(value) => setDraft((current) => ({ ...current, monthlyContribution: value }))}
            />
            {payroll ? (
              <InfoHint
                label="Contribution help"
                text="Taken from pay before take-home, so it is not subtracted from your surplus. Employer matches, % of pay and limits can be set in the account's plan details once added."
              />
            ) : (
              <span className="hintSlot" />
            )}
          </div>
        )}

        <div className="draftField">
          <input
            value={draft.rate}
            inputMode="decimal"
            placeholder={draft.accountClass === "investment" ? `Expected return % (default ${assumedReturn})` : rateLabel(draft.accountClass, region)}
            onChange={(event) => setDraft((current) => ({ ...current, rate: event.target.value }))}
            aria-label={rateLabel(draft.accountClass, region)}
          />
          <InfoHint label="Rate help" text={rateHelp(draft.accountClass, region)} />
        </div>

        <div className="draftField">
          <input
            value={draft.promoMonths}
            inputMode="numeric"
            placeholder={isDebt ? "Promo months left (0% or balance transfer)" : "Intro rate months (optional)"}
            onChange={(event) => setDraft((current) => ({ ...current, promoMonths: event.target.value }))}
            aria-label="Promo months"
          />
          <InfoHint
            label="Promo period help"
            text={
              isDebt
                ? "Months left before APR starts applying, as of today. It counts down by itself each month, and the forecast delays interest until this period ends."
                : "If this account has an intro rate, how many months it lasts before the standard rate takes over."
            }
          />
        </div>

        {isDebt ? (
          <>
            <div className="draftField">
              <input
                value={draft.promoRate}
                inputMode="decimal"
                placeholder="Promo rate % (0 if interest-free)"
                onChange={(event) => setDraft((current) => ({ ...current, promoRate: event.target.value }))}
                aria-label="Promo rate"
              />
              <InfoHint label="Promo rate help" text="The rate during the promo months: 0 for an interest-free card, or the deal rate for a balance transfer (e.g. 2.9)." />
            </div>
            {!isLoan && (
              <div className="draftField">
                <MoneyInput
                  ariaLabel="Credit limit"
                  value={draft.creditLimit}
                  symbol={symbol}
                  placeholder={draft.type === "overdraft" ? (region === "US" ? "Credit line limit" : "Overdraft limit") : "Credit limit"}
                  onChange={(value) => setDraft((current) => ({ ...current, creditLimit: value }))}
                />
                <span className="hintSlot" />
              </div>
            )}
            <div className="draftField">
              <MoneyInput
                ariaLabel="Monthly payment"
                value={draft.minimumPayment}
                symbol={symbol}
                placeholder="Monthly payment"
                onChange={(value) => setDraft((current) => ({ ...current, minimumPayment: value }))}
              />
              {isLoan ? <InfoHint label="Loan payment help" text="The regular monthly payment. Term, repayment plan and a suggested payment can be set in the loan details once added." /> : <span className="hintSlot" />}
            </div>
            <div className="draftField">
              <input
                value={draft.dueDay}
                inputMode="numeric"
                placeholder="Payment due day (1-31)"
                onChange={(event) => setDraft((current) => ({ ...current, dueDay: event.target.value }))}
                onKeyDown={(event) => handleDraftEnter(event, onAdd)}
                aria-label="Payment due day"
              />
              <InfoHint label="Payment date help" text="Day of the month the payment is due." />
            </div>
          </>
        ) : (
          <div className="draftField">
            <input
              value={draft.promoRate}
              inputMode="decimal"
              placeholder="Intro rate % (optional)"
              onChange={(event) => setDraft((current) => ({ ...current, promoRate: event.target.value }))}
              onKeyDown={(event) => handleDraftEnter(event, onAdd)}
              aria-label="Intro rate"
            />
            <InfoHint label="Intro rate help" text="If the account has a promotional intro rate, enter it here. It applies for the intro months above." />
          </div>
        )}

        <button className="navCta inlineCta" type="button" onClick={onAdd}>
          <Plus size={16} />
          Add account
        </button>
      </div>
    </article>
  );
}

function savingsRateName(region: RegionKey): string {
  return region === "US" ? "APY" : "AER";
}

function rateLabel(accountClass: AccountClass, region: RegionKey): string {
  if (accountClass === "debt") return "Interest rate (APR) %";
  if (accountClass === "investment") return "Expected return %";
  return `Interest rate (${savingsRateName(region)}) %`;
}

function rateHelp(accountClass: AccountClass, region: RegionKey): string {
  if (accountClass === "debt") return "Annual percentage rate charged after any interest-free period ends. Use 0 if the account has no interest.";
  if (accountClass === "investment")
    return "Assumed average annual return — an estimate, not a guarantee. A conservative long-run figure is around 6%. Markets can fall as well as rise.";
  return `The annual interest rate (${savingsRateName(region)}) the account earns after any intro period ends.`;
}

// Caption for a debt account whose displayed balance was rolled forward past its snapshot —
// tells the user the number is auto-tracked, and that editing the balance re-anchors it.
function debtAutoTrackNote(derived: Account, storedAccounts: Account[]): string | undefined {
  const stored = storedAccounts.find((account) => account.id === derived.id);
  if (!stored || stored.balance === derived.balance || !isValidMonthKey(stored.balanceAsOf)) return undefined;
  return `auto-tracked since ${formatMonth(stored.balanceAsOf)}`;
}

function payoffLabel(payoff: ReturnType<typeof estimateDebtPayoff> | null): string {
  if (!payoff) return "—";
  if (payoff.monthsToPayoff === 0) return "Cleared";
  if (payoff.monthsToPayoff === null) return "Set a payment";
  return formatMonth(shiftMonth(getMonthKey(), payoff.monthsToPayoff));
}

function accountMetaCaption(
  account: Account,
  utilization: number,
  payoff: ReturnType<typeof estimateDebtPayoff> | null,
  hasLimit: boolean,
  formatter: Intl.NumberFormat,
  privacy: boolean,
  region: RegionKey,
): string {
  if (account.accountClass === "debt") {
    const parts: string[] = [];
    if (hasLimit && account.creditLimit > 0) parts.push(`${formatDecimal(utilization)}% used`);
    if (account.promoMonths > 0) {
      // A date is easier to plan around than a bare count, and it visibly moves as months pass.
      const promoEnds = formatMonth(shiftMonth(getMonthKey(), account.promoMonths));
      parts.push(`${formatDecimal(account.promoRate)}% until ${promoEnds}`);
      const shortfall = payoff && account.balance > 0 && account.minimumPayment < payoff.paymentToClearInPromo - 0.005;
      if (shortfall && payoff) {
        const needed = privacy ? "•••" : formatter.format(Math.ceil(payoff.paymentToClearInPromo));
        parts.push(`pay ${needed}/mo to clear it before then`);
      }
    } else {
      parts.push(account.rate > 0 ? `${formatDecimal(account.rate)}% APR` : "No interest");
    }
    if (hasLimit && payoff && payoff.monthsToPayoff !== null && payoff.monthsToPayoff > 0) {
      parts.push(`paid off ${payoffLabel(payoff)}`);
    }
    return parts.join(" · ");
  }
  const rateNote = `${formatDecimal(account.rate)}% ${account.accountClass === "investment" ? "est." : savingsRateName(region)}`;
  const employer = Math.max(0, Number(account.employerMonthlyContribution) || 0);
  const contributionNote =
    account.monthlyContribution > 0 || employer > 0
      ? ` · +${Math.round(account.monthlyContribution)}${employer > 0 ? ` +${Math.round(employer)} employer` : ""}/mo${account.contributionSource === "payroll" ? " from pay" : ""}`
      : "";
  return `${rateNote}${contributionNote}`;
}

function AnnualSnapshot({ projection, privacy, formatter }: { projection: Projection; privacy: boolean; formatter: Intl.NumberFormat }) {
  return (
    <article className="miniPanel">
      <PanelTitle title="Annual snapshot" />
      <div className="factList">
        <Fact label="Projected income" value={projection.annualIncome} privacy={privacy} tone="good" formatter={formatter} />
        <Fact label="Projected outputs" value={projection.annualExpenses} privacy={privacy} tone="bad" formatter={formatter} />
        <hr />
        <Fact label={projection.annualSurplus >= 0 ? "Projected surplus" : "Projected shortfall"} value={projection.annualSurplus} privacy={privacy} tone={projection.annualSurplus >= 0 ? "good" : "bad"} formatter={formatter} />
        <Fact label="Savings rate" value={projection.savingsRate} suffix="%" tone={projection.savingsRate >= 0 ? "good" : "bad"} />
      </div>
      <small>
        Recurring items × 12, plus this month&rsquo;s one-offs once
        {projection.oneOffCount > 0
          ? ` · ${projection.oneOffCount} one-off ${projection.oneOffCount === 1 ? "item" : "items"} not projected forward`
          : ""}
      </small>
    </article>
  );
}

function SavingsGauge({
  projection,
  target,
  onTargetChange,
}: {
  projection: Projection;
  target: number;
  onTargetChange: (value: number) => void;
}) {
  const gauge = clampPercent(projection.savingsRate);

  return (
    <article className="miniPanel gaugePanel">
      <PanelTitle title="Savings rate" />
      <div className="gauge" style={{ "--value": `${gauge * 3.6}deg` } as CSSProperties}>
        <div>
          <strong>{formatDecimal(projection.savingsRate)}%</strong>
          <span>of income</span>
        </div>
      </div>
      <label className="targetInput">
        Target {target}%
        <input type="range" min="0" max="80" value={target} onChange={(event) => onTargetChange(Number(event.target.value))} />
      </label>
    </article>
  );
}

function ProjectionDetail({
  view,
  projection,
  categoryRows,
  monthlyBars,
  privacy,
  formatter,
}: {
  view: ProjectionView;
  projection: Projection;
  categoryRows: ReturnType<typeof buildCategoryRows>;
  monthlyBars: ReturnType<typeof buildMonthlyBars>;
  privacy: boolean;
  formatter: Intl.NumberFormat;
}) {
  return (
    <article className="miniPanel detailPanel">
      {view === "overview" && (
        <>
          <PanelTitle title="Monthly cash flow" />
          <div className="surplusHero">
            <strong className={privacy ? "masked" : ""}>
              <AnimatedCurrency value={projection.monthlySurplus} formatter={formatter} />
            </strong>
            <span>Income minus planned outputs</span>
          </div>
          <BarChart bars={monthlyBars} privacy={privacy} formatter={formatter} />
          <div className="inlineFacts">
            <span>
              Categorized <b className={privacy ? "masked" : ""}>{formatter.format(projection.paidTotal)}</b>
            </span>
            <span>
              Ungrouped <b className={privacy ? "masked" : ""}>{formatter.format(projection.unpaidTotal)}</b>
            </span>
          </div>
        </>
      )}

      {view === "category" && (
        <>
          <PanelTitle title="Category breakdown" />
          <div className="categoryList">
            {categoryRows.map((row) => (
              <div className="categoryRow" key={row.name}>
                <span className="swatch small" style={{ background: row.color }} />
                <span>{row.name}</span>
                <strong className={privacy ? "masked" : ""}>{formatter.format(row.annual)}</strong>
                <em>{formatDecimal(row.share)}%</em>
              </div>
            ))}
          </div>
        </>
      )}

      {view === "month" && (
        <>
          <PanelTitle title="Annual rhythm" />
          <div className="monthRail">
            {monthlyBars.map((bar) => (
              <div className="monthRailItem" key={bar.label}>
                <div className="railTrack">
                  <span
                    className={bar.value >= 0 ? "positive" : "negative"}
                    style={{ height: `${Math.max(8, Math.abs(bar.height))}%` }}
                  />
                </div>
                <small>{bar.label}</small>
              </div>
            ))}
          </div>
        </>
      )}
    </article>
  );
}

// Under the ledger: every account with its live balance, in the colour its transactions' dots
// use. Balances are read-only here (they change on Accounts, or by moving transactions); clicking
// one offers to open Accounts. Also where new transactions' default account is chosen.
function LedgerAccountsPanel({
  accounts,
  defaultAccountId,
  month,
  formatter,
  privacy,
  t,
  onDefaultChange,
  onGoToAccounts,
  onNoteChange,
  onResetMonth,
}: {
  accounts: Account[];
  defaultAccountId: string | undefined;
  month: MonthBudget;
  formatter: Intl.NumberFormat;
  privacy: boolean;
  t: (text: string) => string;
  onDefaultChange: (accountId: string) => void;
  onGoToAccounts: () => void;
  onNoteChange: (note: string) => void;
  onResetMonth: () => void;
}) {
  const [confirmFor, setConfirmFor] = useState<string | null>(null);

  return (
    <article className="miniPanel goalPanel ledgerAccountsPanel">
      <div className="ledgerAccountsColumn">
        <PanelTitle
          title="Accounts"
          icon={
            <InfoHint
              label={t("What do the coloured dots mean?")}
              text="Each transaction's dot shows the account its money moved through. Click a dot to move it to another account; that account's balance moves with it. Change balances themselves on the Accounts page."
            />
          }
        />
        {accounts.length ? (
          <>
            <ul className="ledgerAccountList">
              {accounts.map((account) => (
                <li key={account.id}>
                  <button
                    className="ledgerAccountItem"
                    type="button"
                    onClick={() => setConfirmFor((current) => (current === account.id ? null : account.id))}
                    aria-expanded={confirmFor === account.id}
                    aria-label={`${account.name}, ${privacy ? "balance hidden" : formatter.format(account.balance)}`}
                  >
                    <span className="accountDot static" style={{ background: account.color }} />
                    <span className="ledgerAccountName">{account.name}</span>
                    <strong className={`${account.accountClass === "debt" ? "negativeText" : ""} ${privacy ? "masked" : ""}`}>
                      {account.accountClass === "debt" && account.balance > 0 ? "−" : ""}
                      {formatter.format(account.balance)}
                    </strong>
                  </button>
                  {confirmFor === account.id && (
                    <div className="ledgerAccountConfirm" role="dialog" aria-label="Go to accounts page?">
                      <span>Go to the Accounts page?</span>
                      <button className="commandButton" type="button" onClick={onGoToAccounts}>
                        Go
                      </button>
                      <button className="quietButton" type="button" onClick={() => setConfirmFor(null)}>
                        Cancel
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <label className="selectField ledgerDefaultAccount">
              <span>New transactions go into</span>
              <select value={defaultAccountId ?? ""} onChange={(event) => onDefaultChange(event.target.value)} aria-label="Default account for new transactions">
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <div className="goalEmptyNudge">
            <button className="commandButton" type="button" onClick={onGoToAccounts}>
              <PiggyBank size={15} />
              Add an account
            </button>
            <p>{t("Add your current account, savings and cards to see transactions move their balances.")}</p>
          </div>
        )}
      </div>

      <div className="ledgerNotesColumn">
        <textarea
          value={month.note}
          placeholder="Add notes for this month..."
          onChange={(event) => onNoteChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.currentTarget.blur();
            }
          }}
          aria-label="Month notes"
        />
        <button className="quietButton" type="button" onClick={onResetMonth}>
          <RotateCcw size={16} />
          Reset selected month
        </button>
      </div>
    </article>
  );
}

type ChartTip = { x: number; y: number; title: string; lines: string[] } | null;

function InsightChartToggle({ value, onChange }: { value: InsightChartView; onChange: (value: InsightChartView) => void }) {
  const options: Array<{ value: InsightChartView; label: string; icon: ReactNode }> = [
    { value: "inflow-outflow", label: "Monthly cash flow", icon: <LineChart size={15} /> },
    { value: "cash-flow", label: "Cash flow volatility", icon: <BarChart3 size={15} /> },
    { value: "net-worth", label: "Net worth outlook", icon: <Gauge size={15} /> },
  ];

  return (
    <div className="iconToggle" role="group" aria-label="Insight chart">
      {options.map((option) => (
        <button
          key={option.value}
          className={value === option.value ? "selected" : ""}
          type="button"
          onClick={() => onChange(option.value)}
          aria-label={option.label}
          aria-pressed={value === option.value}
          title={option.label}
        >
          {option.icon}
        </button>
      ))}
    </div>
  );
}

function FinancialSignalCard({ signal, t, onDismiss }: { signal: FinancialSignal; t: (text: string) => string; onDismiss?: () => void }) {
  const title = t(signal.title);
  return (
    <div className={`signalCard ${signal.tone}`}>
      <div className="signalTitle">
        <strong>{title}</strong>
        {onDismiss ? (
          <span className="signalActions">
            <InfoHint label={`${title} context`} text={t(signal.detail)} />
            <button className="iconButton small signalDismiss" type="button" aria-label={`Dismiss ${title}`} onClick={onDismiss}>
              <X size={14} />
            </button>
          </span>
        ) : (
          <InfoHint label={`${title} context`} text={t(signal.detail)} />
        )}
      </div>
      <span>{t(signal.summary)}</span>
    </div>
  );
}

// While customising, the Done button in the page header scrolls away with the page. Once it is
// out of sight this one floats in the corner, so finishing never means scrolling back up.
// (Every change is saved as it is made; Done only leaves customise mode.)
function FloatingLayoutDone({ onDone }: { onDone: () => void }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const header = document.querySelector<HTMLElement>("[data-layout-edit]");
    if (!header || typeof IntersectionObserver === "undefined") {
      setShow(true);
      return;
    }
    // The top bar covers the first ~72px, so a button tucked under it counts as out of sight.
    const observer = new IntersectionObserver(([entry]) => setShow(!entry.isIntersecting), { rootMargin: "-72px 0px 0px 0px" });
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  // Leave room at the foot of the page so the last widget never sits under the button.
  useEffect(() => {
    document.body.classList.add("hasFloatingDone");
    return () => document.body.classList.remove("hasFloatingDone");
  }, []);
  if (!show) return null;
  // Rendered on <body>: the page sections animate with transforms, which would pin a fixed
  // element to the section instead of the screen.
  return createPortal(
    // Named by its own text ("Done"): the header button keeps the longer label, so the two
    // never read as one control duplicated.
    <button className="floatingLayoutDone" type="button" onClick={onDone}>
      <Check size={17} aria-hidden="true" />
      Done
    </button>,
    document.body,
  );
}

function LayoutEditButton({ page, editing, onToggle, t }: { page: LayoutPage; editing: boolean; onToggle: () => void; t: (text: string) => string }) {
  return (
    <button
      className={editing ? "commandButton layoutEditButton active" : "commandButton layoutEditButton"}
      type="button"
      data-layout-edit
      onClick={onToggle}
      aria-pressed={editing}
      aria-label={editing ? t(`Finish customising the ${page}`) : t(`Customise the ${page} layout`)}
    >
      {editing ? <Check size={15} /> : <SlidersHorizontal size={15} />}
      {editing ? "Done" : t("Customise")}
    </button>
  );
}

function Fact({
  label,
  value,
  suffix,
  tone,
  privacy,
  formatter,
}: {
  label: string;
  value: number;
  suffix?: string;
  tone: "good" | "bad";
  privacy?: boolean;
  formatter?: Intl.NumberFormat;
}) {
  return (
    <div className={`fact ${tone}`}>
      <span>{label}</span>
      <strong className={privacy && !suffix ? "masked" : ""}>{suffix ? `${formatDecimal(value)}${suffix}` : (formatter ?? getCurrencyFormatter("GBP")).format(value)}</strong>
    </div>
  );
}

function BarChart({ bars, privacy, formatter }: { bars: ReturnType<typeof buildMonthlyBars>; privacy: boolean; formatter: Intl.NumberFormat }) {
  return (
    <div className="barChart" aria-label="Monthly surplus bar chart">
      {bars.map((bar) => (
        <div className="barItem" key={bar.label}>
          <span className={bar.value >= 0 ? "bar positive" : "bar negative"} style={{ height: `${Math.max(6, Math.abs(bar.height))}%` }} />
          <small>{bar.label}</small>
          <em className={privacy ? "masked tinyMask" : ""}>{bar.value >= 0 ? "+" : ""}{formatter.format(bar.value)}</em>
        </div>
      ))}
    </div>
  );
}

// Monarch-style monthly cash flow: income rises from the zero line, spending
// mirrors below it, and a net marker per month ties the two together.
function InflowOutflowChart({
  points,
  privacy,
  formatter,
}: {
  points: MonthlyFlowPoint[];
  privacy: boolean;
  formatter: Intl.NumberFormat;
}) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const [tip, setTip] = useState<ChartTip>(null);
  const activePoints = points.filter((point) => point.hasData);

  if (!activePoints.length) {
    return <EmptyState icon={<LineChart size={18} />} title="No monthly flow yet" text="Add income and outflows or import a CSV to build this chart." />;
  }

  const width = 720;
  const height = 280;
  const padTop = 18;
  const padBottom = 30;
  const padX = 26;
  const plotHeight = height - padTop - padBottom;
  const maxUp = Math.max(...points.map((point) => point.income), 1);
  const maxDown = Math.max(...points.map((point) => point.expenses), 1);
  const scale = plotHeight / (maxUp + maxDown);
  const zeroY = padTop + maxUp * scale;
  const slot = (width - padX * 2) / Math.max(points.length, 1);
  const barWidth = Math.max(12, Math.min(30, slot * 0.5));
  const money = (value: number) => (privacy ? "•••" : formatter.format(value));

  let netStarted = false;
  const netPath = points
    .map((point, index) => {
      if (!point.hasData) return "";
      const x = padX + index * slot + slot / 2;
      const y = zeroY - point.surplus * scale;
      const command = netStarted ? "L" : "M";
      netStarted = true;
      return `${command} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .filter(Boolean)
    .join(" ");

  const showTip = (event: ReactMouseEvent, point: MonthlyFlowPoint) => {
    const rect = shellRef.current?.getBoundingClientRect();
    if (!rect) return;
    setTip({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      title: point.label,
      lines: [`Income ${money(point.income)}`, `Spending ${money(point.expenses)}`, `Net ${point.surplus >= 0 ? "+" : ""}${money(point.surplus)}`],
    });
  };

  return (
    <div className="flowComparisonChart sankeyShell" ref={shellRef} onMouseLeave={() => setTip(null)} aria-label="Monthly cash flow chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Monthly income above the line, spending below, and net cash flow">
        <line className="flowGrid" x1={padX} x2={width - padX} y1={padTop} y2={padTop} />
        <line className="flowGrid" x1={padX} x2={width - padX} y1={height - padBottom} y2={height - padBottom} />
        <line className="netWorthAxis" x1={padX} x2={width - padX} y1={zeroY} y2={zeroY} />
        {points.map((point, index) => {
          const x = padX + index * slot + slot / 2;
          const incomeHeight = point.income * scale;
          const expenseHeight = point.expenses * scale;

          return (
            <g
              key={point.monthKey}
              className={point.hasData ? "flowMonth active" : "flowMonth"}
              onMouseMove={point.hasData ? (event) => showTip(event, point) : undefined}
            >
              <rect className="flowHit" x={x - slot / 2} y={padTop} width={slot} height={plotHeight} />
              <rect
                className="flowBar income"
                x={x - barWidth / 2}
                y={zeroY - Math.max(point.income > 0 ? 3 : 0, incomeHeight)}
                width={barWidth}
                height={Math.max(point.income > 0 ? 3 : 0, incomeHeight)}
                rx="4"
              />
              <rect
                className="flowBar expense"
                x={x - barWidth / 2}
                y={zeroY + 2}
                width={barWidth}
                height={Math.max(point.expenses > 0 ? 3 : 0, expenseHeight)}
                rx="4"
              />
              <text x={x} y={height - 8} textAnchor="middle">
                {point.label}
              </text>
            </g>
          );
        })}
        <path className="flowNetLine" d={netPath} />
        {points.map((point, index) => {
          if (!point.hasData) return null;
          const x = padX + index * slot + slot / 2;
          return <circle className="flowNetDot" key={point.monthKey} cx={x} cy={zeroY - point.surplus * scale} r={3.5} />;
        })}
      </svg>
      <div className="flowLegend">
        <span>
          <i className="income" /> Income
        </span>
        <span>
          <i className="expense" /> Spending
        </span>
        <span>
          <i className="net" /> Net
        </span>
        <strong className={privacy ? "masked" : ""}>
          Latest net {formatter.format(activePoints[activePoints.length - 1]?.surplus ?? 0)}
        </strong>
      </div>
      {tip && (
        <div className="chartTip" style={{ left: tip.x + 14, top: tip.y + 14 }}>
          <strong>{tip.title}</strong>
          {tip.lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </div>
      )}
    </div>
  );
}

function LineGraph({ projection }: { projection: Projection }) {
  const income = Math.max(projection.monthlyIncome, 1);
  const expenseRatio = clampPercent((projection.monthlyExpenses / income) * 100);
  const surplusRatio = clampPercent(((projection.monthlySurplus + income) / (income * 2)) * 100);

  return (
    <div className="lineGraph" aria-hidden="true">
      <svg viewBox="0 0 680 240" role="img">
        <defs>
          <linearGradient id="graphFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="rgba(0, 223, 193, 0.22)" />
            <stop offset="100%" stopColor="rgba(0, 223, 193, 0)" />
          </linearGradient>
        </defs>
        <path d="M28 194 C132 142 194 156 286 106 C396 46 492 148 652 66 L652 222 L28 222 Z" fill="url(#graphFill)" />
        <path className="drawLine" d="M28 194 C132 142 194 156 286 106 C396 46 492 148 652 66" fill="none" stroke="currentColor" strokeWidth="4" />
        <path className="drawLine mutedLine" d="M28 142 C158 128 236 176 336 160 C454 142 528 188 652 150" fill="none" stroke="currentColor" strokeWidth="3" />
      </svg>
      <div className="graphLegend">
        <span>Outflow {formatDecimal(expenseRatio)}%</span>
        <span>Surplus signal {formatDecimal(surplusRatio)}%</span>
      </div>
    </div>
  );
}

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  const tagName = target.tagName.toLowerCase();
  return target.isContentEditable || tagName === "input" || tagName === "textarea" || tagName === "select";
}

// Analytics label for an import inlet, derived from the review's source name.
function importSourceOf(fileName: string): ImportFormat {
  if (fileName === BANK_FEED_SOURCE_NAME) return "feed";
  if (fileName === "Pasted transactions") return "paste";
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".ofx") || lower.endsWith(".qfx")) return "ofx";
  if (lower.endsWith(".qif")) return "qif";
  if (lower.endsWith(".xml")) return "camt";
  if (lower.endsWith(".pdf")) return "pdf";
  return "csv";
}

// Deleting an auto-seeded entry is the user saying "this doesn't repeat" — flip
// the recurring flag off on the origin entry so future months stop seeding it.
function stopSeededRepeat(state: LedgerState, seededFrom: { monthKey: string; entryId: string } | undefined, kind: "income" | "expense"): LedgerState {
  if (!seededFrom) return state;
  const sourceMonth = state.months[seededFrom.monthKey];
  if (!sourceMonth) return state;

  const patched: MonthBudget =
    kind === "income"
      ? {
          ...sourceMonth,
          incomes: sourceMonth.incomes.map((income) => (income.id === seededFrom.entryId ? { ...income, recurring: false } : income)),
        }
      : {
          ...sourceMonth,
          expenses: sourceMonth.expenses.map((expense) => (expense.id === seededFrom.entryId ? { ...expense, recurring: false } : expense)),
        };

  return {
    ...state,
    months: { ...state.months, [seededFrom.monthKey]: patched },
  };
}

// A category correction on an imported entry becomes a saved rule, and the rule is
// swept backwards over entries that no human has sorted yet (Unsorted, or an
// automated guess) — never over a category the user set by hand.
function learnCategoryRule(
  state: LedgerState,
  description: string,
  category: string,
  kind: TransactionKind,
  excludeEntryId?: string,
): { state: LedgerState; retroactivelyApplied: number } {
  const pattern = buildRulePattern(description);
  if (!pattern) return { state, retroactivelyApplied: 0 };

  const timestamp = new Date().toISOString();
  // Rules with conditions are the person's own work: learning never replaces them.
  const conditionRules = state.categoryRules.filter((rule) => !isPlainRule(rule));
  const rules = new Map(state.categoryRules.filter(isPlainRule).map((rule) => [rule.pattern, rule]));
  const existing = rules.get(pattern);
  rules.set(pattern, {
    id: existing?.id ?? createId("rule"),
    pattern,
    category,
    kind,
    debtAccountId: existing?.debtAccountId,
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  });

  let retroactivelyApplied = 0;
  const anchorColor =
    Object.values(state.months)
      .flatMap((month) => month.expenses)
      .find((expense) => expense.category === category)?.color ?? colors[category.length % colors.length];

  const months = Object.fromEntries(
    Object.entries(state.months).map(([monthKey, month]) => [
      monthKey,
      {
        ...month,
        expenses: month.expenses.map((expense) => {
          if (expense.id === excludeEntryId) return expense;
          if (expense.categorySource === "user" || expense.category === category) return expense;
          const humanSorted = !expense.imported && expense.category && expense.category !== "Unsorted" && !expense.categorySource;
          if (humanSorted) return expense;
          const matchText = expense.imported?.originalDescription || expense.name;
          if (!descriptionMatchesPattern(canonicalizeMerchant(matchText), pattern)) return expense;
          retroactivelyApplied += 1;
          return { ...expense, category, color: anchorColor, categorySource: "rule" as const };
        }),
      },
    ]),
  );

  return {
    state: { ...state, categoryRules: [...conditionRules, ...Array.from(rules.values()).slice(-120)], months },
    retroactivelyApplied,
  };
}

// Add or refresh a "transfer between my accounts" rule keyed by its merchant pattern.
function upsertTransferRule(rules: CategoryRule[], pattern: string, timestamp: string): CategoryRule[] {
  const conditionRules = rules.filter((rule) => !isPlainRule(rule));
  const map = new Map(rules.filter(isPlainRule).map((rule) => [rule.pattern, rule]));
  const existing = map.get(pattern);
  map.set(pattern, {
    id: existing?.id ?? createId("rule"),
    pattern,
    category: "Transfers",
    kind: "transfer",
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  });
  return [...conditionRules, ...Array.from(map.values())];
}

// Remove every ledger entry whose description matches a saved transfer rule. Returns the
// pruned months plus how many entries were swept, so callers can report it.
function describeDuplicateGroup(group: DuplicateGroup, formatter: Intl.NumberFormat): string {
  const extra = `“${group.remove.label}” (${formatter.format(group.remove.amount)})`;
  if (group.reason === "repeat") {
    return group.remove.imported
      ? `${extra} looks imported twice${group.remove.date ? ` on ${formatShortDate(group.remove.date)}` : ""}.`
      : `${extra} is in this month twice.`;
  }
  const [first] = group.keep;
  const bank =
    group.keep.length === 1
      ? `“${first.label}” (${formatter.format(first.amount)}${first.date ? `, ${formatShortDate(first.date)}` : ""})`
      : `${group.keep.length} bank transactions (${formatter.format(group.keep.reduce((sum, ref) => sum + ref.amount, 0))})`;
  return `${extra} looks like the same money as ${bank} from your bank — it may be counted twice.`;
}

function sweepTransferEntries(
  months: Record<string, MonthBudget>,
  rules: CategoryRule[],
): { months: Record<string, MonthBudget>; removed: number } {
  const transferRules = rules.filter((rule) => rule.kind === "transfer");
  if (!transferRules.length) return { months, removed: 0 };

  let removed = 0;
  const next: Record<string, MonthBudget> = {};
  for (const [monthKey, month] of Object.entries(months)) {
    // Only bank rows that are not linked to one of the user's accounts: a typed row, or a transfer
    // that already moves money between two accounts, is never swept.
    const sweeps = (entry: IncomeEntry | ExpenseEntry, label: string) =>
      Boolean(entry.imported) &&
      !("toAccountId" in entry && entry.toAccountId) &&
      !("debtAccountId" in entry && entry.debtAccountId) &&
      !("fromAccountId" in entry && entry.fromAccountId) &&
      (isTransferDescription(entry.imported!.originalDescription || label, transferRules) || isTransferDescription(label, transferRules));
    const incomes = month.incomes.filter((income) => {
      const hit = sweeps(income, income.source);
      if (hit) removed += 1;
      return !hit;
    });
    const expenses = month.expenses.filter((expense) => {
      const hit = sweeps(expense, expense.name);
      if (hit) removed += 1;
      return !hit;
    });
    next[monthKey] =
      incomes.length === month.incomes.length && expenses.length === month.expenses.length
        ? month
        : { ...month, incomes, expenses };
  }
  return { months: next, removed };
}

function mergeCategoryRules(existingRules: CategoryRule[], importedRows: CsvImportRow[], timestamp: string): CategoryRule[] {
  const conditionRules = existingRules.filter((rule) => !isPlainRule(rule));
  const rules = new Map(existingRules.filter(isPlainRule).map((rule) => [rule.pattern, rule]));

  importedRows.forEach((row) => {
    // A row a rule with conditions decided teaches nothing: "Amazon over £500 is Household" must
    // not become "Amazon is Household". Changing its category makes it the person's (source user).
    if (row.ruleId && row.categorySource !== "user") return;
    const pattern = buildRulePattern(row.description);
    const category = row.category.trim();
    if (!pattern || !category || category === "Unsorted") return;

    const existing = rules.get(pattern);
    rules.set(pattern, {
      id: existing?.id ?? createId("rule"),
      pattern,
      category,
      kind: row.kind,
      // Remember which debt account this payee pays so future imports auto-link.
      debtAccountId: row.kind === "debt-payment" ? row.debtAccountId ?? existing?.debtAccountId : undefined,
      // And which of the user's accounts a transfer payee moves money to or from.
      transferAccountId: row.kind === "transfer" ? (row.transferAccountId === "" ? undefined : row.transferAccountId ?? existing?.transferAccountId) : undefined,
      createdAt: existing?.createdAt ?? timestamp,
      updatedAt: timestamp,
    });
  });

  return [...conditionRules, ...Array.from(rules.values()).slice(-120)];
}

function removeImportBatchFromState(state: LedgerState, batchId: string): LedgerState {
  const batch = state.importBatches.find((item) => item.id === batchId);
  if (!batch) return state;

  const refKeys = new Set(batch.transactionRefs.map((ref) => `${ref.monthKey}:${ref.entryId}:${ref.kind}`));
  // Entries the import replaced (a planned salary, a hand-typed row) come back with it gone.
  const restore = <T extends IncomeEntry | ExpenseEntry>(removed: T[], kept: T[]): T[] => {
    const present = new Set(kept.map((entry) => entry.id));
    const back = removed.flatMap((entry) => (entry.imported?.replaced && !present.has(entry.imported.replaced.id) ? [entry.imported.replaced as T] : []));
    return back.length ? [...kept, ...back] : kept;
  };
  const months = Object.fromEntries(
    Object.entries(state.months).map(([monthKey, month]) => {
      const goesIncome = (income: IncomeEntry) => income.imported?.batchId === batchId || refKeys.has(`${monthKey}:${income.id}:income`);
      const goesExpense = (expense: ExpenseEntry) => expense.imported?.batchId === batchId || refKeys.has(`${monthKey}:${expense.id}:expense`);
      return [
        monthKey,
        {
          ...month,
          incomes: restore(month.incomes.filter(goesIncome), month.incomes.filter((income) => !goesIncome(income))),
          expenses: restore(month.expenses.filter(goesExpense), month.expenses.filter((expense) => !goesExpense(expense))),
        },
      ];
    }),
  );

  return {
    ...state,
    months,
    importBatches: state.importBatches.filter((item) => item.id !== batchId),
  };
}

function downloadFile(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function nextCategoryName(entries: { category?: string }[]) {
  const names = new Set(entries.map((entry) => (entry.category ?? "").trim()).filter(Boolean));
  let index = 1;
  let name = "New category";
  while (names.has(name)) {
    index += 1;
    name = `New category ${index}`;
  }
  return name;
}

function randomCategoryColor(entries: { category?: string; color: string }[]) {
  const usedColors = new Set(entries.filter((entry) => (entry.category ?? "").trim()).map((entry) => entry.color));
  const availableColors = colors.filter((color) => !usedColors.has(color));
  const palette = availableColors.length ? availableColors : colors;
  return palette[Math.floor(Math.random() * palette.length)];
}

function findLastExpenseIndex(expenses: ExpenseEntry[], predicate: (expense: ExpenseEntry) => boolean) {
  for (let index = expenses.length - 1; index >= 0; index -= 1) {
    if (predicate(expenses[index])) return index;
  }
  return -1;
}

export default App;
