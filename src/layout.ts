import type { RegionKey } from "./region";

// The customisable Dashboard layout: a list of widgets in display order, each with a width; anything
// not in the list is hidden and can be added back from the widget tray. Layouts are a per-device view
// preference (like the theme), stored in localStorage per region so a US dashboard and a UK one keep
// separate arrangements.

// One customisable page since the Insights widgets moved onto the Dashboard (2026-10-19). The
// page argument the helpers take is kept so a second customisable page can return.
export type LayoutPage = "dashboard";
export type WidgetSize = "s" | "m" | "l" | "xl";
export type WidgetPlacement = { id: string; size: WidgetSize };
export type PageLayout = { version: typeof LAYOUT_VERSION; widgets: WidgetPlacement[] };

export type WidgetDefinition = {
  id: string;
  // Titles vary by region: the same widget is "Pensions & ISAs" in the UK and "Retirement accounts" in the US.
  title: Record<RegionKey, string>;
  description: Record<RegionKey, string>;
  defaultSize: WidgetSize;
  sizes: WidgetSize[];
  // Only offered in these regions. Absent = everywhere.
  regions?: RegionKey[];
};

// 2: the Dashboard and Insights layouts merged into one (see mergeLegacyLayouts).
export const LAYOUT_VERSION = 2 as const;
export const WIDGET_SIZES: WidgetSize[] = ["s", "m", "l", "xl"];
export const SIZE_LABELS: Record<WidgetSize, string> = { s: "⅓ width", m: "½ width", l: "⅔ width", xl: "Full width" };

// Six-column grid: s = a third, m = a half, l = two thirds, xl = the full row.
export function spanFor(size: WidgetSize): number {
  return size === "s" ? 2 : size === "m" ? 3 : size === "l" ? 4 : 6;
}

const WIDGETS: WidgetDefinition[] = [
  {
    id: "snapshot",
    title: { GB: "Monthly snapshot", US: "Monthly snapshot" },
    description: { GB: "Income, spending, surplus and savings rate this month.", US: "Income, spending, surplus and savings rate this month." },
    defaultSize: "xl",
    sizes: ["l", "xl"],
  },
  {
    id: "cash-flow",
    title: { GB: "Money flow", US: "Money flow" },
    description: {
      GB: "Where this month's money came from and went, with what is left collected as savings. A waterfall or a particle stream.",
      US: "Where this month's money came from and went, with what is left collected as savings. A waterfall or a particle stream.",
    },
    defaultSize: "xl",
    sizes: ["l", "xl"],
  },
  {
    id: "health",
    title: { GB: "Health score", US: "Health score" },
    description: { GB: "Cash flow, debt, payments, card headroom and savings, scored.", US: "Cash flow, debt, payments, card headroom and savings, scored." },
    defaultSize: "s",
    sizes: ["s", "m"],
  },
  {
    id: "spending-pace",
    title: { GB: "Spending pace", US: "Spending pace" },
    description: { GB: "How fast the month is being spent and what is safe to spend per day.", US: "How fast the month is being spent and what is safe to spend per day." },
    defaultSize: "s",
    sizes: ["s", "m"],
  },
  {
    id: "savings-rate",
    title: { GB: "Savings rate", US: "Savings rate" },
    description: { GB: "Annualised savings rate against your target.", US: "Annualized savings rate against your target." },
    defaultSize: "s",
    sizes: ["s", "m"],
  },
  {
    id: "net-worth",
    title: { GB: "Net worth outlook", US: "Net worth outlook" },
    description: { GB: "Where your net worth is heading over 1, 2 or 5 years.", US: "Where your net worth is heading over 1, 2 or 5 years." },
    defaultSize: "xl",
    sizes: ["m", "l", "xl"],
  },
  {
    id: "chart",
    title: { GB: "Trends", US: "Trends" },
    description: { GB: "Monthly cash flow, volatility or the net-worth outlook.", US: "Monthly cash flow, volatility or the net-worth outlook." },
    defaultSize: "l",
    sizes: ["m", "l", "xl"],
  },
  {
    id: "categories",
    title: { GB: "Top categories", US: "Top categories" },
    description: { GB: "Your biggest spending categories this month.", US: "Your biggest spending categories this month." },
    defaultSize: "s",
    sizes: ["s", "m"],
  },
  {
    id: "anomalies",
    title: { GB: "Detected anomalies", US: "Detected anomalies" },
    description: { GB: "Pressure points worth a second look.", US: "Pressure points worth a second look." },
    defaultSize: "l",
    sizes: ["m", "l", "xl"],
  },
  {
    id: "retirement",
    title: { GB: "Pensions & ISAs", US: "Retirement & tax-advantaged accounts" },
    description: {
      GB: "Pension and ISA contributions against this year's allowances, with employer contributions.",
      US: "401(k), IRA and HSA contributions against this year's limits, employer match and tax treatment.",
    },
    defaultSize: "l",
    sizes: ["m", "l", "xl"],
  },
  {
    id: "take-home",
    title: { GB: "Take-home estimate", US: "Take-home estimate" },
    description: { GB: "Gross salary to net pay after tax, National Insurance and student loan.", US: "Gross salary to net pay after federal, state and FICA taxes." },
    defaultSize: "s",
    sizes: ["s", "m", "l"],
  },
  {
    id: "paycheck",
    title: { GB: "Where your pay goes", US: "Where your paycheck goes" },
    description: {
      GB: "Gross pay split into income tax, National Insurance, student loan, pension and take-home — from the Pay & tax estimate.",
      US: "Gross pay split into federal and state tax, Social Security, Medicare, deductions and take-home — from the Paycheck & tax estimate.",
    },
    defaultSize: "m",
    sizes: ["s", "m", "l"],
  },
  {
    id: "medical",
    title: { GB: "Medical spending", US: "Medical spending" },
    description: { GB: "", US: "Spending against your deductible and out-of-pocket maximum, with HSA and FSA balances." },
    defaultSize: "m",
    sizes: ["s", "m", "l"],
    regions: ["US"],
  },
  {
    id: "loans",
    title: { GB: "Loans", US: "Loans & student loans" },
    description: { GB: "Mortgages, car finance and student loans: payments, plans and payoff dates.", US: "Mortgages, auto loans and student loans: payments, repayment plans and payoff dates." },
    defaultSize: "m",
    sizes: ["s", "m", "l", "xl"],
  },
  {
    id: "housing",
    title: { GB: "Housing costs", US: "Housing costs" },
    description: { GB: "Rent or mortgage plus council tax and other home costs this month.", US: "Mortgage or rent plus property tax, HOA dues and insurance this month." },
    defaultSize: "m",
    sizes: ["s", "m", "l"],
  },
  {
    id: "credit",
    title: { GB: "Credit score estimate", US: "Credit score estimate" },
    description: { GB: "Rough estimate on Experian's scale, with what the band means.", US: "Rough estimate with FICO and VantageScore bands." },
    defaultSize: "m",
    sizes: ["s", "m", "l"],
  },
  {
    id: "goals",
    title: { GB: "Goals", US: "Goals" },
    description: { GB: "Progress on your savings goals.", US: "Progress on your savings goals." },
    defaultSize: "m",
    sizes: ["s", "m", "l"],
  },
  {
    id: "payoff",
    title: { GB: "Debt payoff plan", US: "Debt payoff plan" },
    description: {
      GB: "Your chosen payoff strategy: debt-free date, interest saved against minimums and this month's move; wider, it compares every strategy.",
      US: "Your chosen payoff strategy: debt-free date, interest saved against minimums and this month's move; wider, it compares every strategy.",
    },
    defaultSize: "m",
    sizes: ["s", "m", "l", "xl"],
  },
  {
    id: "subscriptions",
    title: { GB: "Subscriptions & regular payments", US: "Subscriptions & regular payments" },
    description: {
      GB: "What you pay for repeatedly, per year and per month, with price rises and renewals. Opens the Subscriptions page.",
      US: "What you pay for repeatedly, per year and per month, with price increases and renewals. Opens the Subscriptions page.",
    },
    defaultSize: "l",
    sizes: ["m", "l", "xl"],
  },
  {
    id: "debt-overview",
    title: { GB: "Credit & debt", US: "Credit & debt" },
    description: { GB: "Card utilisation per card, total debt and payment pressure.", US: "Card utilization per card, total debt and payment pressure." },
    defaultSize: "xl",
    sizes: ["l", "xl"],
  },
  {
    id: "month-compare",
    title: { GB: "Versus last month", US: "Versus last month" },
    description: { GB: "Which categories moved most compared with the previous month.", US: "Which categories moved most compared with the previous month." },
    defaultSize: "m",
    sizes: ["m", "l"],
  },
  {
    id: "upcoming",
    title: { GB: "Upcoming payments", US: "Upcoming payments" },
    description: { GB: "Bills and card payments expected in the next two weeks.", US: "Bills and card payments expected in the next two weeks." },
    defaultSize: "s",
    sizes: ["s", "m"],
  },
  {
    id: "calendar",
    title: { GB: "Spending calendar", US: "Spending calendar" },
    description: { GB: "A heat map of daily spending across the month.", US: "A heat map of daily spending across the month." },
    defaultSize: "m",
    sizes: ["m", "l"],
  },
  {
    id: "todo",
    title: { GB: "To-do list", US: "To-do list" },
    description: { GB: "Money jobs to get done: cancel that subscription, move the savings.", US: "Money jobs to get done: cancel that subscription, move the savings." },
    defaultSize: "s",
    sizes: ["s", "m"],
  },
  {
    id: "notes",
    title: { GB: "Notes", US: "Notes" },
    description: { GB: "A scratchpad that stays on your dashboard.", US: "A scratchpad that stays on your dashboard." },
    defaultSize: "s",
    sizes: ["s", "m"],
  },
  {
    id: "budgets",
    title: { GB: "Budgets", US: "Budgets" },
    description: {
      GB: "Each category's budget this month, closest to its limit first.",
      US: "Each category's budget this month, closest to its limit first.",
    },
    defaultSize: "m",
    sizes: ["s", "m", "l"],
  },
  {
    id: "crossover",
    title: { GB: "Crossover", US: "Crossover" },
    description: {
      GB: "When your investments and pensions could pay your regular spending.",
      US: "When your investments and retirement accounts could pay your regular spending.",
    },
    defaultSize: "m",
    sizes: ["s", "m", "l"],
  },
  {
    id: "age-of-money",
    title: { GB: "Age of money", US: "Age of money" },
    description: { GB: "How many days old the money you spend is.", US: "How many days old the money you spend is." },
    defaultSize: "s",
    sizes: ["s", "m"],
  },
  {
    id: "annual",
    title: { GB: "Annual projection", US: "Annual projection" },
    description: { GB: "The year ahead from this month's plan.", US: "The year ahead from this month's plan." },
    defaultSize: "xl",
    sizes: ["xl"],
  },
];

const DEFAULT_IDS: Record<RegionKey, string[]> = {
  GB: ["snapshot", "cash-flow", "health", "spending-pace", "savings-rate", "net-worth", "chart", "categories", "anomalies", "debt-overview", "payoff", "subscriptions", "annual"],
  US: [
    "snapshot",
    "cash-flow",
    "health",
    "spending-pace",
    "savings-rate",
    "net-worth",
    "chart",
    "categories",
    "anomalies",
    "debt-overview",
    "retirement",
    "paycheck",
    "credit",
    "payoff",
    "medical",
    "loans",
    "subscriptions",
    "annual",
  ],
};

// A new user's dashboard: the few widgets that make sense with a little data. Everything else waits
// in the widget tray, and the dashboard suggests widgets as the ledger fills (see widgetRecs.ts).
// Someone who already had data before this keeps the full default above.
const STARTER_IDS = ["snapshot", "cash-flow", "spending-pace", "categories"];
// The two small starter cards share a row half and half, so the row is never a third empty.
const STARTER_SIZES: Record<string, WidgetSize> = { "spending-pace": "m", categories: "m" };
// The starter layout as it was saved before 2026-11-20 (two third-width cards and an empty third).
// A stored layout still exactly like this was never customised, so it moves to the current starter.
const OLD_STARTER = "snapshot:xl,cash-flow:xl,spending-pace:s,categories:s";

// Until 2026-10-19 the Dashboard and Insights were two pages with a layout each, and a few
// widgets existed on both under different ids. Stored layouts from then still use those ids.
const LEGACY_IDS: Record<string, string> = { summary: "snapshot", recurring: "subscriptions", limits: "retirement" };

// What each page showed by default before they merged, for a user who customised only one of them.
const LEGACY_DEFAULTS: Record<"dashboard" | "insights", Record<RegionKey, string[]>> = {
  // "Accounts and imports" sat last on both; Credit & debt takes its place.
  dashboard: {
    GB: ["snapshot", "net-worth", "debt-overview"],
    US: ["snapshot", "net-worth", "retirement", "take-home", "medical", "loans", "debt-overview"],
  },
  insights: {
    GB: ["cash-flow", "health", "spending-pace", "savings-rate", "chart", "categories", "anomalies", "payoff", "subscriptions", "annual"],
    US: ["cash-flow", "health", "spending-pace", "savings-rate", "chart", "categories", "anomalies", "paycheck", "credit", "retirement", "payoff", "medical", "loans", "subscriptions", "annual"],
  },
};

export function widgetDefinitions(_page: LayoutPage): WidgetDefinition[] {
  return WIDGETS;
}

export function availableWidgets(page: LayoutPage, region: RegionKey): WidgetDefinition[] {
  return widgetDefinitions(page).filter((widget) => !widget.regions || widget.regions.includes(region));
}

export function widgetDefinition(page: LayoutPage, id: string): WidgetDefinition | undefined {
  return widgetDefinitions(page).find((widget) => widget.id === id);
}

export function defaultLayout(page: LayoutPage, region: RegionKey): PageLayout {
  return layoutOf(page, region, DEFAULT_IDS[region]);
}

export function starterLayout(page: LayoutPage, region: RegionKey): PageLayout {
  const layout = layoutOf(page, region, STARTER_IDS);
  return { ...layout, widgets: layout.widgets.map((widget) => ({ ...widget, size: STARTER_SIZES[widget.id] ?? widget.size })) };
}

const signature = (layout: PageLayout) => layout.widgets.map((widget) => `${widget.id}:${widget.size}`).join(",");

function layoutOf(page: LayoutPage, region: RegionKey, ids: string[]): PageLayout {
  const available = availableWidgets(page, region);
  return {
    version: LAYOUT_VERSION,
    widgets: ids
      .map((id) => available.find((widget) => widget.id === id))
      .filter((widget): widget is WidgetDefinition => Boolean(widget))
      .map((widget) => ({ id: widget.id, size: widget.defaultSize })),
  };
}

function isSize(value: unknown): value is WidgetSize {
  return typeof value === "string" && (WIDGET_SIZES as string[]).includes(value);
}

// Anything stored is treated with suspicion: unknown widgets, widgets from another region, repeats
// and bad sizes are dropped; an empty result falls back to the default.
export function normalizeLayout(raw: unknown, page: LayoutPage, region: RegionKey): PageLayout {
  const available = availableWidgets(page, region);
  const candidate = raw as { widgets?: unknown } | null;
  if (!candidate || !Array.isArray(candidate.widgets)) return defaultLayout(page, region);
  const seen = new Set<string>();
  const widgets: WidgetPlacement[] = [];
  for (const item of candidate.widgets as Array<{ id?: unknown; size?: unknown }>) {
    const id = typeof item?.id === "string" ? (LEGACY_IDS[item.id] ?? item.id) : item?.id;
    const definition = available.find((widget) => widget.id === id);
    if (!definition || seen.has(definition.id)) continue;
    seen.add(definition.id);
    const size = isSize(item.size) && definition.sizes.includes(item.size) ? item.size : definition.defaultSize;
    widgets.push({ id: definition.id, size });
  }
  return widgets.length ? { version: LAYOUT_VERSION, widgets } : defaultLayout(page, region);
}

export function hiddenWidgets(layout: PageLayout, page: LayoutPage, region: RegionKey): WidgetDefinition[] {
  const present = new Set(layout.widgets.map((widget) => widget.id));
  return availableWidgets(page, region).filter((widget) => !present.has(widget.id));
}

export function moveWidget(layout: PageLayout, id: string, delta: number): PageLayout {
  const index = layout.widgets.findIndex((widget) => widget.id === id);
  if (index < 0) return layout;
  const target = Math.max(0, Math.min(layout.widgets.length - 1, index + delta));
  if (target === index) return layout;
  const widgets = [...layout.widgets];
  const [moved] = widgets.splice(index, 1);
  widgets.splice(target, 0, moved);
  return { ...layout, widgets };
}

// Drop `id` before (or after) `targetId`.
export function moveWidgetBefore(layout: PageLayout, id: string, targetId: string, edge: "before" | "after" = "before"): PageLayout {
  if (id === targetId) return layout;
  const source = layout.widgets.find((widget) => widget.id === id);
  if (!source) return layout;
  const remaining = layout.widgets.filter((widget) => widget.id !== id);
  const targetIndex = remaining.findIndex((widget) => widget.id === targetId);
  if (targetIndex < 0) return layout;
  const insertAt = edge === "before" ? targetIndex : targetIndex + 1;
  return { ...layout, widgets: [...remaining.slice(0, insertAt), source, ...remaining.slice(insertAt)] };
}

export function resizeWidget(layout: PageLayout, page: LayoutPage, id: string, size: WidgetSize): PageLayout {
  const definition = widgetDefinition(page, id);
  const placement = layout.widgets.find((widget) => widget.id === id);
  if (!definition || !placement || placement.size === size || !definition.sizes.includes(size)) return layout;
  return { ...layout, widgets: layout.widgets.map((widget) => (widget.id === id ? { ...widget, size } : widget)) };
}

// Next allowed size up or down for the widget; stays put at either end.
export function cycleWidgetSize(layout: PageLayout, page: LayoutPage, id: string, direction: 1 | -1): PageLayout {
  const definition = widgetDefinition(page, id);
  const placement = layout.widgets.find((widget) => widget.id === id);
  if (!definition || !placement) return layout;
  const index = definition.sizes.indexOf(placement.size);
  const next = definition.sizes[Math.max(0, Math.min(definition.sizes.length - 1, index + direction))];
  return resizeWidget(layout, page, id, next);
}

export function removeWidget(layout: PageLayout, id: string): PageLayout {
  if (!layout.widgets.some((widget) => widget.id === id)) return layout;
  return { ...layout, widgets: layout.widgets.filter((widget) => widget.id !== id) };
}

export function addWidget(layout: PageLayout, page: LayoutPage, region: RegionKey, id: string): PageLayout {
  if (layout.widgets.some((widget) => widget.id === id)) return layout;
  const definition = availableWidgets(page, region).find((widget) => widget.id === id);
  if (!definition) return layout;
  return { ...layout, widgets: [...layout.widgets, { id, size: definition.defaultSize }] };
}

export function layoutStorageKey(page: LayoutPage, region: RegionKey): string {
  return `it_layout_${page}_${region.toLowerCase()}`;
}

// The two layouts saved before the pages merged become one: the dashboard's widgets first, then
// the Insights ones, with the ids
// that existed on both pages folded together. A page the user never customised contributes its old
// defaults. Neither stored means nothing to keep: the new default applies.
export function mergeLegacyLayouts(dashboardRaw: unknown, insightsRaw: unknown, region: RegionKey): PageLayout {
  const listOf = (raw: unknown) => {
    const candidate = raw as { widgets?: unknown } | null;
    return candidate && Array.isArray(candidate.widgets) ? (candidate.widgets as Array<{ id?: unknown; size?: unknown }>) : null;
  };
  const dashboard = listOf(dashboardRaw);
  const insights = listOf(insightsRaw);
  if (!dashboard && !insights) return defaultLayout("dashboard", region);
  const fallback = (page: "dashboard" | "insights") => LEGACY_DEFAULTS[page][region].map((id) => ({ id }));
  // "Accounts and imports" gives way to "Credit & debt", which shows the same debt figures per card.
  const combined = [...(dashboard ?? fallback("dashboard")), ...(insights ?? fallback("insights"))].map((item) =>
    item?.id === "accounts-imports" ? { id: "debt-overview" } : item,
  );
  return normalizeLayout({ widgets: combined }, "dashboard", region);
}

function readStored(key: string): unknown {
  const raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) : null;
}

export function loadLayout(page: LayoutPage, region: RegionKey): PageLayout {
  try {
    const stored = readStored(layoutStorageKey(page, region)) as { version?: unknown } | null;
    if (stored && stored.version === LAYOUT_VERSION) {
      const layout = normalizeLayout(stored, page, region);
      if (signature(layout) !== OLD_STARTER) return layout;
      const upgraded = starterLayout(page, region);
      saveLayout(page, region, upgraded);
      return upgraded;
    }
    const legacyInsightsKey = `it_layout_insights_${region.toLowerCase()}`;
    const merged = mergeLegacyLayouts(stored, readStored(legacyInsightsKey), region);
    if (stored || localStorage.getItem(legacyInsightsKey)) {
      saveLayout(page, region, merged);
      localStorage.removeItem(legacyInsightsKey);
    }
    return merged;
  } catch {
    return defaultLayout(page, region);
  }
}

// Whether this device has a saved arrangement (or one from before the pages merged) for the region.
export function hasStoredLayout(page: LayoutPage, region: RegionKey): boolean {
  try {
    return Boolean(localStorage.getItem(layoutStorageKey(page, region)) || localStorage.getItem(`it_layout_insights_${region.toLowerCase()}`));
  } catch {
    return false;
  }
}

export function saveLayout(page: LayoutPage, region: RegionKey, layout: PageLayout): void {
  try {
    localStorage.setItem(layoutStorageKey(page, region), JSON.stringify(layout));
  } catch {
    // localStorage unavailable — the arrangement simply won't persist.
  }
}

export function clearLayout(page: LayoutPage, region: RegionKey): void {
  try {
    localStorage.removeItem(layoutStorageKey(page, region));
  } catch {
    // Nothing to clear.
  }
}

export function layoutsEqual(a: PageLayout, b: PageLayout): boolean {
  return a.widgets.length === b.widgets.length && a.widgets.every((widget, index) => widget.id === b.widgets[index].id && widget.size === b.widgets[index].size);
}
