import { TrendingUp } from "lucide-react";
import type { CrossoverResult } from "./crossover";
import { formatMonth } from "./finance";
import { EmptyState, InfoHint, PanelTitle } from "./ui";

// The crossover date on the dashboard (docs/ACTUAL_FEATURES_PLAN.md, F3): the month investments and
// pensions could pay the regular spending, with a small inline chart and the main lever.

type CrossoverWidgetProps = {
  result: CrossoverResult;
  monthlyExpenses: number;
  // Months sooner with the lever amount invested every month; null when it does not apply.
  leverMonths: number | null;
  leverAmount: number;
  withdrawalPercent: number;
  formatter: Intl.NumberFormat;
  privacy: boolean;
  t: (text: string) => string;
  onOpenAccounts: () => void;
  // Opens the Forecast tool, which shows the range of futures rather than one line.
  onOpenForecast?: () => void;
};

export function CrossoverWidget({
  result,
  monthlyExpenses,
  leverMonths,
  leverAmount,
  withdrawalPercent,
  formatter,
  privacy,
  t,
  onOpenAccounts,
  onOpenForecast,
}: CrossoverWidgetProps) {
  const hint = (
    <InfoHint
      label="About the crossover date"
      text={t(
        `The month your investments and pensions could pay your regular spending, taking ${withdrawalPercent}% of the pot a year (a common rule of thumb, not a guarantee). In today's money: returns have inflation taken off and spending stays as it is now. Pensions can usually only be drawn from a set age.`,
      )}
    />
  );
  if (result.potNow <= 0 && result.monthlyContributions <= 0) {
    return (
      <article className="miniPanel futurePanel">
        <PanelTitle title="Crossover" icon={hint} />
        <EmptyState
          icon={<TrendingUp size={18} />}
          title="No investments yet"
          text={t(
            "Add an investment, ISA or pension on Accounts to see when it could cover your spending.",
          )}
          onAction={onOpenAccounts}
        />
      </article>
    );
  }

  const years = result.monthIndex === null ? null : result.monthIndex / 12;
  const headline =
    result.monthIndex === 0
      ? "Already there"
      : result.monthKey
        ? formatMonth(result.monthKey)
        : "Not within 60 years";
  const sub =
    result.monthIndex === 0
      ? "Your investments could already pay for your regular spending."
      : years !== null
        ? `In about ${years < 1 ? "a year" : `${Math.round(years)} ${Math.round(years) === 1 ? "year" : "years"}`}, at today's contributions.`
        : "At today's contributions and spending, the pot doesn't get there.";

  return (
    <article className="miniPanel futurePanel crossoverPanel">
      <PanelTitle title="Crossover" icon={hint} />
      <div className="futureHeadline">
        <strong>{headline}</strong>
        <span>{sub}</span>
      </div>
      {crossoverChart(result, monthlyExpenses)}
      <p className={privacy ? "futureNote masked" : "futureNote"}>
        Today they could pay <b>{formatter.format(result.capacityNow)}</b> a month against{" "}
        <b>{formatter.format(monthlyExpenses)}</b> of spending.
        {leverMonths !== null && leverMonths >= 6 && (
          <>
            {" "}
            {formatter.format(leverAmount)} more invested a month brings it forward{" "}
            {leverMonths >= 24 ? `${Math.round(leverMonths / 12)} years` : `${leverMonths} months`}.
          </>
        )}
      </p>
      {onOpenForecast && (
        <button className="linkButton futureLink" type="button" onClick={onOpenForecast}>
          See the range of futures
        </button>
      )}
    </article>
  );
}

function crossoverChart(result: CrossoverResult, monthlyExpenses: number) {
  const points = result.points;
  if (points.length < 2) return null;
  const width = 320;
  const height = 96;
  const pad = 4;
  const lastIndex = points[points.length - 1].monthIndex || 1;
  const top = Math.max(monthlyExpenses * 1.15, ...points.map((point) => point.capacity), 1);
  const x = (monthIndex: number) => pad + (monthIndex / lastIndex) * (width - pad * 2);
  const y = (value: number) => height - pad - (value / top) * (height - pad * 2);
  const line = points
    .map(
      (point, index) =>
        `${index ? "L" : "M"}${x(point.monthIndex).toFixed(1)},${y(point.capacity).toFixed(1)}`,
    )
    .join(" ");
  const area = `${line} L${x(lastIndex).toFixed(1)},${height - pad} L${x(0).toFixed(1)},${height - pad} Z`;
  const crossed = result.monthIndex !== null && result.monthIndex > 0;
  return (
    <svg
      className="crossoverChart"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label="What your investments could pay each month, rising towards your monthly spending"
    >
      <path d={area} className="crossoverArea" />
      <path d={line} className="crossoverLine" vectorEffect="non-scaling-stroke" />
      <line
        x1={pad}
        x2={width - pad}
        y1={y(monthlyExpenses)}
        y2={y(monthlyExpenses)}
        className="crossoverSpend"
        vectorEffect="non-scaling-stroke"
      />
      {crossed && (
        <circle
          cx={x(result.monthIndex as number)}
          cy={y(monthlyExpenses)}
          r={3.5}
          className="crossoverDot"
        />
      )}
    </svg>
  );
}
