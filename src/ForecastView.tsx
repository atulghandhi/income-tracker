import { ChartSpline, Landmark } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { buildForecastConfig, forecastPots, type ForecastSummary } from "./monteCarlo/fromLedger";
import {
  resolveForecastSettings,
  type ForecastRisk,
  type ForecastSettings,
  type ResolvedForecastSettings,
} from "./monteCarlo/settings";
import { useForecast } from "./monteCarlo/useForecast";
import type { RegionKey } from "./region";
import type { Account } from "./types";
import { EmptyState, InfoHint, PanelTitle } from "./ui";

// The Forecast tool (docs/ACTUAL_FEATURES_PLAN.md, F6): a thousand futures for the person's
// pensions and investments, played out with Actual Budget's Monte Carlo engine. One sentence on
// top, a fan chart, then three cards: when you stop work, what you hold, and the assumptions.

type ForecastViewProps = {
  accounts: Account[];
  region: RegionKey;
  settings: ForecastSettings | undefined;
  // Today's regular monthly spending, the default for spending once retired.
  monthlySpending: number;
  // The crossover month from the Crossover widget's projection, when there is one.
  crossoverLabel: string | null;
  formatter: Intl.NumberFormat;
  symbol: string;
  privacy: boolean;
  t: (text: string) => string;
  onChange: (patch: ForecastSettings) => void;
  onOpenAccounts: () => void;
};

const RISKS: Array<{ id: ForecastRisk; label: string; detail: string }> = [
  { id: "cautious", label: "Cautious", detail: "40% shares · about 5% a year" },
  { id: "balanced", label: "Balanced", detail: "60% shares · about 6% a year" },
  { id: "adventurous", label: "Adventurous", detail: "80% shares · about 6.5% a year" },
];

type NumberKey = Exclude<keyof ForecastSettings, "risk" | "returnModel">;

export function ForecastView({
  accounts,
  region,
  settings,
  monthlySpending,
  crossoverLabel,
  formatter,
  symbol,
  privacy,
  t,
  onChange,
  onOpenAccounts,
}: ForecastViewProps) {
  const resolved = resolveForecastSettings(settings, region, monthlySpending);
  const pots = forecastPots(accounts);
  const config = pots.length ? buildForecastConfig(accounts, resolved) : null;
  const { summary, running, error } = useForecast(config);
  const [drafts, setDrafts] = useState<Partial<Record<NumberKey, string>>>({});
  const [hoverAge, setHoverAge] = useState<number | null>(null);
  const publicPension = region === "GB" ? "State Pension" : "Social Security";
  const masked = privacy ? "masked" : undefined;

  const commit = (key: NumberKey) => {
    const text = drafts[key];
    if (text === undefined) return;
    const value = Number(text.replace(/[^0-9.]/g, ""));
    setDrafts((current) => ({ ...current, [key]: undefined }));
    if (text.trim() !== "" && Number.isFinite(value)) onChange({ [key]: value });
  };

  const field = (
    key: NumberKey,
    label: string,
    options: { prefix?: string; suffix?: string; hint?: string } = {},
  ) => (
    <label className="forecastField">
      <span>{label}</span>
      <span className="forecastInput">
        {options.prefix && <i>{options.prefix}</i>}
        <input
          inputMode="decimal"
          className={options.prefix ? masked : undefined}
          value={drafts[key] ?? String(resolved[key])}
          onChange={(event) => setDrafts((current) => ({ ...current, [key]: event.target.value }))}
          onBlur={() => commit(key)}
          onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
            if (event.key === "Enter") commit(key);
          }}
        />
        {options.suffix && <em>{options.suffix}</em>}
      </span>
      {options.hint && <small>{options.hint}</small>}
    </label>
  );

  const header = (
    <div className="pageHeader compactHeader">
      <div>
        <h2>Forecast</h2>
        <p className="withHint">
          {t(
            "A thousand possible futures for your pensions and investments, and how many of them last.",
          )}
          <InfoHint
            label="About the forecast"
            text={t(
              "Each future draws its own yearly returns and inflation, so the answer is a range, not one line. Amounts are in today's money. Returns are assumptions, not a promise, and this is not financial advice. The engine is Actual Budget's Monte Carlo simulation.",
            )}
          />
        </p>
      </div>
    </div>
  );

  if (!pots.length) {
    return (
      <section className="viewStack forecastView" aria-label="Forecast">
        {header}
        <article className="miniPanel">
          <EmptyState
            icon={<ChartSpline size={18} />}
            title="Nothing to forecast yet"
            text={t(
              "Add a pension, ISA or investment on Accounts and the forecast plays out its futures here.",
            )}
            onAction={onOpenAccounts}
          />
        </article>
      </section>
    );
  }

  const tone = !summary
    ? ""
    : summary.inTen >= 8
      ? "good"
      : summary.inTen >= 5
        ? "warning"
        : "danger";
  const headline = !summary
    ? "Working out your futures…"
    : summary.inTen === 0
      ? `In most futures your money runs out around ${summary.medianRunOutAge ?? resolved.retireAge}`
      : `In ${summary.inTen} of 10 futures your money lasts to ${resolved.targetAge}`;
  const readoutAge = hoverAge ?? resolved.retireAge;
  const readout = summary?.bands.find((band) => band.age === readoutAge);

  return (
    <section className="viewStack forecastView" aria-label="Forecast">
      {header}

      <article className={`miniPanel forecastHero ${tone}`} aria-busy={running}>
        <div className="forecastHeadline" aria-live="polite">
          <strong>{headline}</strong>
          {summary && (
            <span>
              {Math.round(summary.successRate * 100)}% of {resolved.runs.toLocaleString()} futures
              {summary.medianRunOutAge !== null && summary.inTen > 0
                ? `. Where it runs out, that's typically around ${summary.medianRunOutAge}.`
                : "."}
              {running ? " Updating…" : ""}
            </span>
          )}
          {error && <span className="forecastError">{error}</span>}
        </div>
        {summary && fanChart(summary, resolved, formatter, privacy, setHoverAge)}
        {readout && (
          <p className="forecastReadout">
            At {readout.age}: <b className={masked}>{formatter.format(readout.p50)}</b> in a typical
            future, between <b className={masked}>{formatter.format(readout.p10)}</b> and{" "}
            <b className={masked}>{formatter.format(readout.p90)}</b> in eight out of ten.
          </p>
        )}
        {crossoverLabel && (
          <p className="forecastNote">
            Crossover: from <b>{crossoverLabel}</b>, your investments could pay your regular
            spending (4% a year, at today's contributions).
          </p>
        )}
      </article>

      <div className="forecastCards">
        <article className="miniPanel forecastCard">
          <PanelTitle
            title="When you stop work"
            icon={
              <InfoHint
                label="About these ages"
                text={t(
                  "Contributions stop the year before you stop work, and spending starts coming from your pots that year.",
                )}
              />
            }
          />
          <div className="forecastFields">
            {field("currentAge", "Your age now", { suffix: "years" })}
            {field("retireAge", "Stop work at", { suffix: "years" })}
            {field("targetAge", "Money should last to", { suffix: "years" })}
            {field("retiredMonthlySpending", "Spending a month, retired", {
              prefix: symbol,
              hint: `Today's regular spending is ${privacy ? "hidden" : formatter.format(monthlySpending)}.`,
            })}
            {field("publicPensionAnnual", `${publicPension} a year`, {
              prefix: symbol,
              hint:
                region === "GB"
                  ? "The full new State Pension is about £12,500 with 35 qualifying years. Check yours at gov.uk/check-state-pension."
                  : "Use the estimate on your statement at ssa.gov/myaccount.",
            })}
            {field("publicPensionAge", `${publicPension} from`, { suffix: "years" })}
          </div>
        </article>

        <article className="miniPanel forecastCard">
          <PanelTitle title="What you hold" icon={<Landmark size={16} />} />
          <ul className="forecastPots">
            {pots.map((pot) => (
              <li key={pot.id}>
                <span>{pot.name}</span>
                <b className={masked}>{formatter.format(pot.balance)}</b>
                <small>
                  {pot.monthly > 0 ? (
                    <span className={masked}>+{formatter.format(pot.monthly)} a month</span>
                  ) : (
                    "No contributions"
                  )}
                  {pot.accessAge !== null && pot.accessAge > resolved.currentAge
                    ? ` · opens at ${pot.accessAge}`
                    : ""}
                </small>
              </li>
            ))}
          </ul>
          <button className="linkButton" type="button" onClick={onOpenAccounts}>
            Change on Accounts
          </button>
        </article>

        <article className="miniPanel forecastCard">
          <PanelTitle
            title="Assumptions"
            icon={
              <InfoHint
                label="About the assumptions"
                text={t(
                  "Returns are before inflation and fees. The forecast takes inflation off at the end, so every amount is in today's money.",
                )}
              />
            }
          />
          <div className="forecastRisk" role="radiogroup" aria-label="How your money is invested">
            {RISKS.map((risk) => (
              <button
                key={risk.id}
                type="button"
                role="radio"
                aria-checked={resolved.risk === risk.id}
                className={resolved.risk === risk.id ? "selected" : ""}
                onClick={() => onChange({ risk: risk.id })}
              >
                <strong>{risk.label}</strong>
                <span>{risk.detail}</span>
              </button>
            ))}
          </div>
          <div className="forecastFields">
            {field("inflation", "Inflation", { suffix: "% a year" })}
            <label className="forecastField">
              <span>Futures to play out</span>
              <select
                className="forecastSelect"
                value={resolved.runs}
                onChange={(event) => onChange({ runs: Number(event.target.value) })}
              >
                <option value={1000}>1,000</option>
                <option value={5000}>5,000 (slower)</option>
              </select>
            </label>
          </div>
          <details className="forecastMore">
            <summary>More assumptions</summary>
            <label className="budgetToggle">
              <input
                type="radio"
                name="forecast-returns"
                checked={resolved.returnModel === "normal"}
                onChange={() => onChange({ returnModel: "normal" })}
              />
              Random returns around the average above
            </label>
            <label className="budgetToggle">
              <input
                type="radio"
                name="forecast-returns"
                checked={resolved.returnModel === "historical-block-bootstrap"}
                onChange={() => onChange({ returnModel: "historical-block-bootstrap" })}
              />
              Replay runs of real market years (US, 1928–2025)
            </label>
            <p className="budgetPopoverNote">
              Real history includes crashes and long flat spells in the order they happened. It is
              US data, so it may flatter a portfolio held elsewhere.
            </p>
          </details>
        </article>
      </div>
    </section>
  );
}

function fanChart(
  summary: ForecastSummary,
  settings: ResolvedForecastSettings,
  formatter: Intl.NumberFormat,
  privacy: boolean,
  onHover: (age: number | null) => void,
) {
  const bands = summary.bands;
  if (bands.length < 2) return null;
  const width = 640;
  const height = 220;
  const pad = { left: 8, right: 8, top: 12, bottom: 22 };
  const firstAge = bands[0].age;
  const lastAge = bands[bands.length - 1].age;
  const typicalTop = Math.max(...bands.map((band) => band.p50), 1);
  const top = Math.max(1, Math.min(Math.max(...bands.map((band) => band.p90)), typicalTop * 2.5));
  const x = (age: number) =>
    pad.left +
    ((age - firstAge) / Math.max(1, lastAge - firstAge)) * (width - pad.left - pad.right);
  const y = (value: number) =>
    height - pad.bottom - (Math.min(value, top) / top) * (height - pad.top - pad.bottom);
  const line = (pick: (band: (typeof bands)[number]) => number) =>
    bands
      .map(
        (band, index) =>
          `${index ? "L" : "M"}${x(band.age).toFixed(1)},${y(pick(band)).toFixed(1)}`,
      )
      .join(" ");
  const area = `${line((band) => band.p90)} ${[...bands]
    .reverse()
    .map((band) => `L${x(band.age).toFixed(1)},${y(band.p10).toFixed(1)}`)
    .join(" ")} Z`;
  const ticks = bands.filter((band) => band.age % 10 === 0).map((band) => band.age);
  const compact = new Intl.NumberFormat(formatter.resolvedOptions().locale, {
    style: "currency",
    currency: formatter.resolvedOptions().currency,
    notation: "compact",
    maximumFractionDigits: 1,
  });
  return (
    <svg
      className="forecastChart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Your pots' balance by age, from ${firstAge} to ${lastAge}: a typical future and the range eight in ten fall within`}
      onMouseMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const ratio = (event.clientX - rect.left) / rect.width;
        const age = Math.round(firstAge + ratio * (lastAge - firstAge));
        onHover(Math.min(lastAge, Math.max(firstAge, age)));
      }}
      onMouseLeave={() => onHover(null)}
    >
      <line className="chartGrid" x1={pad.left} x2={width - pad.right} y1={y(0)} y2={y(0)} />
      <path d={area} className="forecastBand" />
      <path d={line((band) => band.p50)} className="forecastMedian" />
      {settings.retireAge > firstAge && settings.retireAge < lastAge && (
        <g className="forecastRetire">
          <line
            x1={x(settings.retireAge)}
            x2={x(settings.retireAge)}
            y1={pad.top}
            y2={height - pad.bottom}
          />
          <text x={x(settings.retireAge) + 4} y={pad.top + 10}>
            Stop work
          </text>
        </g>
      )}
      <text
        className={`chartAxisLabel ${privacy ? "masked" : ""}`}
        x={pad.left + 2}
        y={pad.top + 10}
      >
        {compact.format(top)}
      </text>
      {ticks.map((age) => (
        <text key={age} className="chartAxisLabel" x={x(age)} y={height - 6} textAnchor="middle">
          {age}
        </text>
      ))}
    </svg>
  );
}
