/** Closed-form finance formulas. Rates are decimals (0.05 = 5%). Money is in the workspace currency. */
export const npv = (monthlyRate: number, flows: number[]) =>
  flows.reduce((sum, cf, t) => sum + cf / Math.pow(1 + monthlyRate, t), 0);

/** Annual rate to its equivalent monthly compounding rate. */
export const monthlyRate = (annual: number) => Math.pow(1 + annual, 1 / 12) - 1;

export const roi = (gain: number, cost: number) => (cost > 0 ? (gain - cost) / cost : null);

/** First month where cumulative flow is >= 0, interpolated. flows[0] is month 0. Null if never paid back. */
export function paybackMonths(flows: number[]): number | null {
  let cum = 0;
  if (flows.length && flows[0]! >= 0) return 0;
  for (let t = 0; t < flows.length; t++) {
    const prev = cum;
    cum += flows[t]!;
    if (cum >= 0 && t > 0) return t - 1 + -prev / flows[t]!;
  }
  return null;
}

/** LTV = ARPU x gross margin / monthly churn. Undefined at zero churn. */
export const ltv = (arpu: number, grossMargin: number, churn: number) => (churn > 0 ? (arpu * grossMargin) / churn : null);
export const ltvCac = (l: number | null, cac: number) => (l !== null && cac > 0 ? l / cac : null);
export const cacPayback = (cac: number, arpu: number, grossMargin: number) =>
  arpu * grossMargin > 0 ? cac / (arpu * grossMargin) : null;

export interface UnitEconomicsInput {
  customers: number;
  arpu: number;
  grossMargin: number;
  monthlyChurn: number;
  expansion: number;
  cac: number;
  newCustomers: number;
}
export function unitEconomics(i: UnitEconomicsInput) {
  const mrr = i.customers * i.arpu;
  const l = ltv(i.arpu, i.grossMargin, i.monthlyChurn);
  const lost = i.customers * i.monthlyChurn;
  return {
    mrr,
    arr: mrr * 12,
    ltv: l,
    ltvCac: ltvCac(l, i.cac),
    cacPayback: cacPayback(i.cac, i.arpu, i.grossMargin),
    contributionPerCustomer: i.arpu * i.grossMargin,
    netRevenueRetention: Math.pow(Math.max(0, 1 - i.monthlyChurn + i.expansion), 12),
    quickRatio:
      lost * i.arpu > 0 ? (i.newCustomers * i.arpu + i.customers * i.expansion * i.arpu) / (lost * i.arpu) : null,
    netNewCustomers: i.newCustomers - lost,
    lifetimeMonths: i.monthlyChurn > 0 ? 1 / i.monthlyChurn : null,
  };
}

export interface BuildBuyInput {
  engineers: number;
  weeks: number;
  weeklyCost: number;
  maintenancePct: number;
  buildInfraMonthly: number;
  buyMonthly: number;
  buySetup: number;
  integrationWeeks: number;
  years: number;
  discount: number;
}
export function buildVsBuy(i: BuildBuyInput) {
  const buildUpfront = i.engineers * i.weeks * i.weeklyCost;
  const buildMonthly = (buildUpfront * i.maintenancePct) / 12 + i.buildInfraMonthly;
  const buyUpfront = i.buySetup + i.integrationWeeks * i.weeklyCost;
  const months = Math.round(i.years * 12);
  const r = monthlyRate(i.discount);
  const series = (up: number, m: number) => [up, ...Array.from({ length: months }, () => m)];
  const cumulative = (up: number, m: number) => Array.from({ length: months + 1 }, (_, t) => up + m * t);
  const delta = i.buyMonthly - buildMonthly;
  const crossover = delta > 0 ? (buildUpfront - buyUpfront) / delta : null;
  return {
    buildTco: npv(r, series(buildUpfront, buildMonthly)),
    buyTco: npv(r, series(buyUpfront, i.buyMonthly)),
    buildCumulative: cumulative(buildUpfront, buildMonthly),
    buyCumulative: cumulative(buyUpfront, i.buyMonthly),
    buildUpfront,
    buildMonthly,
    buyUpfront,
    /** Month at which building becomes cheaper in undiscounted cash terms. Null when it never does. */
    crossover: crossover !== null && crossover >= 0 && crossover <= months ? crossover : null,
  };
}
