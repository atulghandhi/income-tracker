import { Hourglass } from "lucide-react";
import type { AgeOfMoneyResult } from "./ageOfMoney";
import { EmptyState, InfoHint, PanelTitle } from "./ui";

// Age of money on the dashboard (docs/ACTUAL_FEATURES_PLAN.md, F4): the number of days, what it
// means, and a sparkline of the last six months.

type AgeOfMoneyWidgetProps = { result: AgeOfMoneyResult; t: (text: string) => string };

export function AgeOfMoneyWidget({ result, t }: AgeOfMoneyWidgetProps) {
  const hint = (
    <InfoHint
      label="About age of money"
      text={t(
        "How many days, on average, the money you spent had been with you: each payment uses the oldest money first, averaged over your last ten payments. Over 30 days means you are spending last month's income, not this month's. Plans and moves between your own accounts don't count.",
      )}
    />
  );
  if (result.days === null) {
    return (
      <article className="miniPanel futurePanel">
        <PanelTitle title="Age of money" icon={hint} />
        <EmptyState
          icon={<Hourglass size={18} />}
          title="Not enough history yet"
          text="A month or so of dated income and spending is enough to work it out."
        />
      </article>
    );
  }
  const values = result.history.map((point) => point.days);
  const previous = values.length >= 2 ? values[values.length - 2] : null;
  const change = previous === null ? null : result.days - previous;
  const meaning =
    result.days >= 30
      ? "You're spending money that arrived over a month ago: a month ahead."
      : result.days >= 14
        ? "A couple of weeks of breathing room between pay and spending."
        : "Money is going out soon after it arrives.";
  return (
    <article className="miniPanel futurePanel agePanel">
      <PanelTitle title="Age of money" icon={hint} />
      <div className="futureHeadline">
        <strong>
          {result.days} {result.days === 1 ? "day" : "days"}
          {change !== null && change !== 0 && (
            <em className={change > 0 ? "up" : "down"}>{change > 0 ? `+${change}` : change}</em>
          )}
        </strong>
        <span>{meaning}</span>
      </div>
      {values.length >= 2 && sparkline(values)}
    </article>
  );
}

function sparkline(values: number[]) {
  const width = 160;
  const height = 36;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const path = values
    .map(
      (value, index) =>
        `${index ? "L" : "M"}${((index / (values.length - 1)) * (width - 4) + 2).toFixed(1)},${(height - 3 - ((value - min) / span) * (height - 6)).toFixed(1)}`,
    )
    .join(" ");
  return (
    <svg
      className="ageSparkline"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d={path} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
