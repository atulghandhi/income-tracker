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

export type FeatureId = "budgets" | "rules" | "camt" | "tags";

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
    id: "tags",
    since: FEATURES_RELEASE,
    appliesTo: (context) => monthsWithSpending(context) > 0,
    whatsNew: {
      title: "Tags",
      text: "Add #holiday to any transaction's name, then search for #holiday to see what it all came to.",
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
