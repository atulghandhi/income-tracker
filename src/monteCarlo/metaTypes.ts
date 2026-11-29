// Types for the Monte Carlo engine, copied from Actual Budget
// (packages/loot-core/src/types/models/dashboard.ts at 87616c52b, MIT, Copyright James Long).
// Only the widget wrapper changed: Actual stores this config on a dashboard widget, so
// MonteCarloWidget here is just the `meta` shape the engine's config reader takes.

export type MonteCarloAllocationPreset =
  | 'equity-100'
  | 'equity-80'
  | 'equity-60'
  | 'equity-40'
  | 'cash'
  | 'custom-mix'
  | 'custom';

export type MonteCarloWithdrawalStrategy =
  | 'proportional'
  | 'sequential'
  | 'best-performer'
  | 'target-mix';

export type MonteCarloReturnModel =
  | 'normal'
  | 'historical-bootstrap'
  | 'historical-block-bootstrap'
  | 'historical-sequence';

export type MonteCarloWithdrawalRuleType =
  | 'none'
  | 'guardrails'
  | 'ratcheting'
  | 'floor-ceiling'
  | 'boundaries';

// Parameters for all rule types are kept side by side so switching between
// rules in the UI preserves each rule's settings
export type MonteCarloWithdrawalRuleMeta = {
  type: MonteCarloWithdrawalRuleType;
  // Guardrails (Guyton-Klinger)
  prosperityTriggerPct?: number; // rate fell this fraction below initial
  prosperityIncreasePct?: number;
  preservationTriggerPct?: number; // rate rose this fraction above initial
  preservationCutPct?: number;
  // Ratcheting (Kitces)
  balanceThresholdMultiple?: number; // e.g. 1.5x initial balance
  consecutiveYears?: number;
  ratchetIncreasePct?: number;
  // Floor & ceiling (Bengen)
  floorPct?: number; // fraction below the inflation-adjusted initial
  ceilingPct?: number; // fraction above the inflation-adjusted initial
  // Boundaries
  upperRateThreshold?: number; // absolute withdrawal rate, e.g. 0.06
  upperCutPct?: number;
  lowerRateThreshold?: number;
  lowerIncreasePct?: number;
};

export type MonteCarloSpendingPhaseMeta = {
  id: string;
  name?: string;
  /**
   * Age the phase begins (inclusive). Null/absent = starts immediately;
   * only meaningful on the first phase.
   */
  fromAge?: number | null;
  /** Yearly spending in minor units, in today's money */
  annualWithdrawal?: number;
};

/** How a later investment phase takes over from the previous one */
export type MonteCarloInvestmentTransition = 'at-once' | 'gradual';

/**
 * A change to what a pot is invested in from a given age: its allocation
 * (or hand-typed return and volatility) and its fees. The pot's own
 * fields are its settings until the first phase begins
 */
export type MonteCarloInvestmentPhaseMeta = {
  id: string;
  /** Age the phase takes effect (inclusive) */
  fromAge?: number;
  /**
   * 'gradual' glides from the previous phase's settings, starting at that
   * phase's own start age and arriving at fromAge; 'at-once' switches on
   * the birthday
   */
  transition?: MonteCarloInvestmentTransition;
  allocationPreset?: MonteCarloAllocationPreset;
  allocationStocks?: number;
  allocationBonds?: number;
  allocationCash?: number;
  expectedReturnMean?: number;
  returnStdDev?: number;
  annualFeeFixed?: number;
  feeAdjustsWithInflation?: boolean;
  annualFeeRate?: number;
};

export type MonteCarloPotMeta = {
  id: string;
  name?: string;
  startingBalance?: number; // integer minor units (cents)
  allocationPreset?: MonteCarloAllocationPreset;
  /**
   * Asset shares for the 'custom-mix' allocation, as decimal fractions
   * (0.85 = 85%). Relative shares - they are normalized to sum to 1
   */
  allocationStocks?: number;
  allocationBonds?: number;
  allocationCash?: number;
  expectedReturnMean?: number; // decimal fraction (0.06 = 6%)
  returnStdDev?: number; // decimal fraction
  /** Age from which the pot can fund withdrawals; null = immediately */
  accessAge?: number | null;
  /**
   * Account whose live balance supplies the starting balance;
   * null/undefined = manually entered balance
   */
  accountId?: string | null;
  /**
   * Flat tax model: effective tax rate on withdrawals from this pot as a
   * decimal fraction (0.15 = 15%)
   */
  withdrawalTaxRate?: number;
  /**
   * Bands tax model: share of a withdrawal that counts as taxable income
   * (pension ~0.75, tax-free account 0), as a decimal fraction
   */
  taxableFraction?: number;
  /** Fixed yearly fee in minor units, today's money */
  annualFeeFixed?: number;
  /** Whether the fixed fee rises with inflation */
  feeAdjustsWithInflation?: boolean;
  /** Yearly fee as a fraction of the end-of-year balance (0.0022 = 0.22%) */
  annualFeeRate?: number;
  /**
   * The plan's surplus pot: unspent money is saved into it each year and
   * it is drawn on before any other pot. At most one pot is flagged.
   */
  isSurplus?: boolean;
  /** Later changes to the pot's investment, by age */
  investmentPhases?: MonteCarloInvestmentPhaseMeta[];
};

/** One recurring yearly contribution into a pot over an age window */
export type MonteCarloContributionMeta = {
  id: string;
  name?: string;
  /** The pot the contribution is paid into */
  potId?: string;
  /** Age the contribution starts (inclusive); null/absent = starts now */
  fromAge?: number | null;
  /** Age the contribution stops (inclusive); null/absent = end of plan */
  toAge?: number | null;
  /** Yearly amount in minor units, in today's money */
  annualAmount?: number;
  /** Whether the amount rises with inflation */
  adjustsWithInflation?: boolean;
  /**
   * Income stream the contribution is paid out of; null/absent = money
   * from outside the plan
   */
  sourceIncomeStreamId?: string | null;
  /**
   * Whether an income-sourced contribution comes out of the stream's
   * gross before its tax is worked out (salary sacrifice)
   */
  beforeTax?: boolean;
};

/**
 * One recurring yearly income received without drawing on the pots
 * (state pension, annuity, rental, part-time work) over an age window
 */
export type MonteCarloIncomeStreamMeta = {
  id: string;
  name?: string;
  /** Age the income starts (inclusive); null/absent = starts now */
  fromAge?: number | null;
  /** Age the income stops (inclusive); null/absent = end of plan */
  toAge?: number | null;
  /** Yearly gross amount in minor units, in today's money */
  annualAmount?: number;
  /** Whether the amount rises with inflation */
  adjustsWithInflation?: boolean;
  /** Flat tax model: effective tax rate on the income (0.2 = 20%) */
  taxRate?: number;
  /** Bands tax model: share of the income that counts as taxable */
  taxableFraction?: number;
};

/**
 * One single withdrawal taken at an age on top of the year's spending
 * (a house deposit, a pension's tax-free lump sum), with its own tax
 * treatment and an optional pot to draw first
 */
export type MonteCarloLumpSumMeta = {
  id: string;
  name?: string;
  /** Age the money is taken; the year is age - currentAge + 1 */
  age?: number;
  /** Net amount received in minor units, in today's money */
  amount?: number;
  /** Whether the amount rises with inflation */
  adjustsWithInflation?: boolean;
  /** Pot drawn first; null/absent = follow the withdrawal order */
  sourcePotId?: string | null;
  /** Flat tax model: effective tax rate on the lump sum (0.2 = 20%) */
  taxRate?: number;
  /** Bands tax model: share of the lump sum that counts as taxable */
  taxableFraction?: number;
};

export type MonteCarloTaxModel = 'flat' | 'bands';

/** One tax band: income from `from` upward taxed at `rate` */
export type MonteCarloTaxBandMeta = {
  id: string;
  /** Annual taxable income threshold in minor units, today's money */
  from?: number;
  /** Decimal fraction (0.2 = 20%) */
  rate?: number;
};

export type MonteCarloWidget = {
  meta: {
    name?: string;
    pots?: MonteCarloPotMeta[];
    withdrawalStrategy?: MonteCarloWithdrawalStrategy;
    returnModel?: MonteCarloReturnModel;
    withdrawalRule?: MonteCarloWithdrawalRuleMeta;
    /** Minimum annual withdrawal in minor units; 0 or absent = no floor */
    minimumSpending?: number;
    spendingPhases?: MonteCarloSpendingPhaseMeta[];
    /** Recurring yearly contributions into pots */
    contributions?: MonteCarloContributionMeta[];
    /** Recurring yearly income that pays for spending before the pots */
    incomeStreams?: MonteCarloIncomeStreamMeta[];
    /** Single withdrawals taken at an age on top of the spending */
    lumpSums?: MonteCarloLumpSumMeta[];
    /** Mean yearly inflation as a decimal fraction; null = flat withdrawals */
    inflationMean?: number | null;
    /** Yearly inflation volatility as a decimal fraction; 0 = fixed rate */
    inflationStdDev?: number;
    /** How withdrawals are taxed; absent = 'flat' */
    taxModel?: MonteCarloTaxModel;
    /** Bands model: progressive tax bands over annual taxable income */
    taxBands?: MonteCarloTaxBandMeta[];
    currentAge?: number;
    /** Age the pot must last to; the horizon is targetAge - currentAge */
    targetAge?: number;
    simulationCount?: number;
    /** Block bootstrap model: average run of consecutive years */
    historicalBlockLength?: number;
  } | null;
};
