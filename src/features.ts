import { isInvestable } from "./crossover";
import type { RegionKey } from "./region";
import type { AppView } from "./routes";
import type { LedgerState } from "./types";

// The registry of features added from Actual Budget (docs/ACTUAL_FEATURES_PLAN.md §4). The
// Dashboard's "What's new" card and the getting-started checklist both read it, so adding a feature
// is one entry here. A line only shows when the person's own data gives the feature something to do.

export type FeatureContext = {
  state: Pick<
    LedgerState,
    | "accounts"
    | "months"
    | "categoryRules"
    | "importBatches"
    | "country"
    | "currency"
    | "categoryBudgets"
  >;
  region: RegionKey;
};

export type FeatureId = "budgets" | "forecast" | "rules" | "camt" | "splits";

export type Feature = {
  id: FeatureId;
  // Release date (YYYY-MM-DD). People who started using the app on this device after it never see
  // it as news: they meet it through the checklist and suggestions instead.
  since: string;
  appliesTo: (context: FeatureContext) => boolean;
  whatsNew: {
    title: string;
    text: string;
    // Where "Show me" goes, and what it lights up there.
    view: AppView;
    target?: string;
  };
};

export const FEATURES_RELEASE = "2026-11-29";

function monthsWithSpending(context: FeatureContext): number {
  return Object.values(context.state.months).filter((month) => month.expenses.length > 0).length;
}

export const FEATURES: Feature[] = [
  {
    id: "budgets",
    since: FEATURES_RELEASE,
    appliesTo: (context) => monthsWithSpending(context) > 0,
    whatsNew: {
      title: "Budgets",
      text: "Give any spending category a monthly limit: hover it in the Ledger and choose the piggy bank.",
      view: "ledger",
      target: ".panel.expense",
    },
  },
  {
    id: "forecast",
    since: FEATURES_RELEASE,
    appliesTo: (context) => context.state.accounts.some(isInvestable),
    whatsNew: {
      title: "Forecast",
      text: "See in how many of a thousand futures your pensions and investments last.",
      view: "forecast",
      target: ".forecastHero",
    },
  },
  {
    id: "rules",
    since: FEATURES_RELEASE,
    appliesTo: (context) =>
      context.state.importBatches.length > 0 || context.state.categoryRules.length > 0,
    whatsNew: {
      title: "Rules with conditions",
      text: "Sort imports by amount, account or day too, like “Amazon over £50 is Household”.",
      view: "settings",
      target: ".learnedRulesPanel",
    },
  },
  {
    id: "splits",
    since: FEATURES_RELEASE,
    appliesTo: (context) => monthsWithSpending(context) > 0,
    whatsNew: {
      title: "Splits and tags",
      text: "Right-click a transaction to split it across categories. Add #holiday to a name and search for it.",
      view: "ledger",
      target: ".panel.expense",
    },
  },
  {
    id: "camt",
    since: FEATURES_RELEASE,
    appliesTo: (context) => context.state.country === "IE" || context.state.currency === "EUR",
    whatsNew: {
      title: "CAMT statements",
      text: "XML statements from Irish and European banks now import like any other file.",
      view: "settings",
      target: ".dataActionGrid",
    },
  },
];

const FIRST_SEEN_KEY = "it_first_seen";
const SEEN_KEY = "it_whats_new_seen";
const OFF_KEY = "it_whats_new_off";

// When this device first opened the app. A device that already had data before the marker existed
// is an existing user, so every feature is news to them.
export function readFirstSeen(hasData: boolean, today: string): string {
  try {
    const stored = localStorage.getItem(FIRST_SEEN_KEY);
    if (stored) return stored;
    const value = hasData ? "2000-01-01" : today;
    localStorage.setItem(FIRST_SEEN_KEY, value);
    return value;
  } catch {
    return today;
  }
}

export function readSeenFeatures(): FeatureId[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((id): id is FeatureId => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

export function markFeaturesSeen(ids: FeatureId[]) {
  try {
    localStorage.setItem(
      SEEN_KEY,
      JSON.stringify(Array.from(new Set([...readSeenFeatures(), ...ids]))),
    );
  } catch {
    // Storage unavailable: the card shows again next visit, which is harmless.
  }
}

export function readWhatsNewOff(): boolean {
  try {
    return localStorage.getItem(OFF_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeWhatsNewOff(off: boolean) {
  try {
    if (off) localStorage.setItem(OFF_KEY, "1");
    else localStorage.removeItem(OFF_KEY);
  } catch {
    // Ignored, as above.
  }
}

// The lines for the card: features newer than this device's first visit, that apply, not yet seen.
// At most three, in registry order.
export function whatsNewFeatures(
  context: FeatureContext,
  firstSeen: string,
  seen: FeatureId[],
): Feature[] {
  return FEATURES.filter(
    (feature) =>
      feature.since > firstSeen && !seen.includes(feature.id) && feature.appliesTo(context),
  ).slice(0, 3);
}

// Checklist items that appear late, once they make sense (§4). Each ticks itself from data.
export type FeatureChecklistItem = {
  id: "budget" | "forecast";
  label: string;
  hint: string;
  done: boolean;
};

export function featureChecklistItems(
  context: FeatureContext,
  forecastOpened: boolean,
): FeatureChecklistItem[] {
  const items: FeatureChecklistItem[] = [];
  if (monthsWithSpending(context) > 0)
    items.push({
      id: "budget",
      label: "Set a budget for your biggest category",
      hint: "A monthly limit with a bar that fills as you spend",
      done: (context.state.categoryBudgets?.length ?? 0) > 0,
    });
  if (context.state.accounts.some(isInvestable))
    items.push({
      id: "forecast",
      label:
        context.region === "US"
          ? "See the range for your retirement"
          : "See the range of your retirement",
      hint: "How many of a thousand futures your money lasts",
      done: forecastOpened,
    });
  return items;
}

// The biggest spending category in a month, for "Set a budget for your biggest category".
export function biggestCategory(
  state: Pick<LedgerState, "months">,
  monthKey: string,
): string | null {
  const totals = new Map<string, number>();
  for (const expense of state.months[monthKey]?.expenses ?? []) {
    if (
      !expense.category ||
      expense.category === "Unsorted" ||
      expense.category === "Debt payments"
    )
      continue;
    totals.set(expense.category, (totals.get(expense.category) ?? 0) + expense.amount);
  }
  return [...totals.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

const FORECAST_OPENED_KEY = "it_forecast_opened";

export function readForecastOpened(): boolean {
  try {
    return localStorage.getItem(FORECAST_OPENED_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeForecastOpened() {
  try {
    localStorage.setItem(FORECAST_OPENED_KEY, "1");
  } catch {
    // Ignored.
  }
}
