import { ltv, ltvCac, monthlyRate, npv, paybackMonths } from './finance';
import { percentile, rng, sample, type Uncertainty } from './random';

/** Monthly SaaS cohort model. All rates are decimals per month unless named otherwise. */
export interface SimInputs {
  customers: number;
  arpu: number;
  churn: number;
  expansion: number;
  newCustomers: number;
  cac: number;
  grossMargin: number;
  /** Changes caused by the initiative at full effect. Relative, except churnDelta (percentage points as decimal). */
  acquisitionLift: number;
  churnDelta: number;
  priceChange: number;
  /** % change in new customers per 1% price change. -1 means a 10% increase loses 10% of new customers. */
  priceElasticity: number;
  expansionDelta: number;
  marginDelta: number;
  investment: number;
  monthlyCost: number;
  aiRequestsPerCustomer: number;
  aiCostPerRequest: number;
  delayMonths: number;
  rampMonths: number;
  horizon: number;
  annualDiscount: number;
}
export type SimKey = keyof SimInputs;
export const SIM_FIELDS: { key: SimKey; label: string; unit: 'money' | 'pct' | 'num' | 'months'; group: string; min: number; max: number; step: number; help: string }[] = [
  { key: 'customers', label: 'Paying customers today', unit: 'num', group: 'Current business', min: 0, max: 100000, step: 10, help: 'Accounts paying at month 0' },
  { key: 'arpu', label: 'Monthly revenue per customer', unit: 'money', group: 'Current business', min: 0, max: 5000, step: 1, help: 'ARPU, monthly' },
  { key: 'churn', label: 'Monthly customer churn', unit: 'pct', group: 'Current business', min: 0, max: 0.3, step: 0.001, help: 'Share of customers lost each month' },
  { key: 'expansion', label: 'Monthly expansion', unit: 'pct', group: 'Current business', min: 0, max: 0.1, step: 0.001, help: 'Revenue growth from existing customers' },
  { key: 'newCustomers', label: 'New customers per month', unit: 'num', group: 'Current business', min: 0, max: 10000, step: 1, help: 'At the current price' },
  { key: 'cac', label: 'Acquisition cost', unit: 'money', group: 'Current business', min: 0, max: 20000, step: 10, help: 'CAC per new customer' },
  { key: 'grossMargin', label: 'Gross margin', unit: 'pct', group: 'Current business', min: 0, max: 1, step: 0.01, help: 'Before AI inference cost' },
  { key: 'acquisitionLift', label: 'Change in new customers', unit: 'pct', group: 'Effect of the initiative', min: -0.5, max: 1, step: 0.01, help: 'Relative change at full effect' },
  { key: 'churnDelta', label: 'Change in churn (points)', unit: 'pct', group: 'Effect of the initiative', min: -0.1, max: 0.1, step: 0.001, help: '-1% moves 6% churn to 5%' },
  { key: 'priceChange', label: 'Price change', unit: 'pct', group: 'Effect of the initiative', min: -0.6, max: 1, step: 0.01, help: 'Applied to all customers as it ramps' },
  { key: 'priceElasticity', label: 'Price elasticity of demand', unit: 'num', group: 'Effect of the initiative', min: -4, max: 0, step: 0.1, help: '% change in new customers per 1% price change' },
  { key: 'expansionDelta', label: 'Change in expansion (points)', unit: 'pct', group: 'Effect of the initiative', min: -0.05, max: 0.05, step: 0.001, help: 'Added to monthly expansion' },
  { key: 'marginDelta', label: 'Change in gross margin (points)', unit: 'pct', group: 'Effect of the initiative', min: -0.5, max: 0.5, step: 0.01, help: 'Infrastructure or mix effects' },
  { key: 'investment', label: 'One-time investment', unit: 'money', group: 'Cost and timing', min: 0, max: 2000000, step: 1000, help: 'Spent at month 0' },
  { key: 'monthlyCost', label: 'Added monthly cost', unit: 'money', group: 'Cost and timing', min: 0, max: 200000, step: 100, help: 'Ongoing cost of the initiative' },
  { key: 'aiRequestsPerCustomer', label: 'AI requests per customer / month', unit: 'num', group: 'Cost and timing', min: 0, max: 5000, step: 1, help: 'Zero if there is no AI feature' },
  { key: 'aiCostPerRequest', label: 'Cost per AI request', unit: 'money', group: 'Cost and timing', min: 0, max: 1, step: 0.0001, help: 'Blended inference cost' },
  { key: 'delayMonths', label: 'Months until launch', unit: 'months', group: 'Cost and timing', min: 0, max: 24, step: 1, help: 'No effect before launch' },
  { key: 'rampMonths', label: 'Months to full effect', unit: 'months', group: 'Cost and timing', min: 0, max: 24, step: 1, help: 'Linear ramp after launch' },
  { key: 'horizon', label: 'Forecast horizon', unit: 'months', group: 'Cost and timing', min: 6, max: 60, step: 6, help: 'Months modelled' },
  { key: 'annualDiscount', label: 'Annual discount rate', unit: 'pct', group: 'Cost and timing', min: 0, max: 0.4, step: 0.01, help: 'Used for net present value' },
];

export interface SimMonth {
  month: number;
  customers: number;
  mrr: number;
  gross: number;
  net: number;
}
export function project(i: SimInputs, withInitiative: boolean): SimMonth[] {
  let customers = i.customers;
  let price = i.arpu;
  let expansionIndex = 1;
  const out: SimMonth[] = [{ month: 0, customers, mrr: customers * price, gross: 0, net: withInitiative ? -i.investment : 0 }];
  for (let m = 1; m <= i.horizon; m++) {
    const since = m - i.delayMonths;
    const effect = !withInitiative || since <= 0 ? 0 : i.rampMonths > 0 ? Math.min(1, since / i.rampMonths) : 1;
    const churn = Math.min(1, Math.max(0, i.churn + i.churnDelta * effect));
    const demand = Math.max(0, (1 + i.acquisitionLift * effect) * (1 + i.priceElasticity * i.priceChange * effect));
    const added = i.newCustomers * demand;
    customers = customers * (1 - churn) + added;
    expansionIndex *= 1 + i.expansion + i.expansionDelta * effect;
    price = i.arpu * (1 + i.priceChange * effect) * expansionIndex;
    const mrr = customers * price;
    const margin = Math.min(1, Math.max(-1, i.grossMargin + i.marginDelta * effect));
    const ai = effect > 0 ? customers * i.aiRequestsPerCustomer * i.aiCostPerRequest * effect : 0;
    const gross = mrr * margin - ai;
    const running = withInitiative && since > 0 ? i.monthlyCost : 0;
    out.push({ month: m, customers, mrr, gross, net: gross - added * i.cac - running });
  }
  return out;
}

export interface SimResult {
  base: SimMonth[];
  scenario: SimMonth[];
  incremental: number[];
  cumulative: number[];
  npv: number;
  roi: number | null;
  payback: number | null;
  mrrEnd: number;
  arrEnd: number;
  mrrDelta: number;
  metrics: {
    arpuEnd: number;
    churnEnd: number;
    ltv: number | null;
    ltvCac: number | null;
    baseLtvCac: number | null;
    nrr: number;
    grossMargin: number;
    contributionPerCustomer: number;
    aiCostPerCustomer: number;
    aiCostTotalMonthly: number;
  };
}
export function simulate(i: SimInputs): SimResult {
  const base = project(i, false);
  const scenario = project(i, true);
  const incremental = scenario.map((s, t) => s.net - base[t]!.net);
  let c = 0;
  const cumulative = incremental.map((x) => (c += x));
  const last = scenario.at(-1)!;
  const churnEnd = Math.max(0, i.churn + i.churnDelta);
  const aiPer = i.aiRequestsPerCustomer * i.aiCostPerRequest;
  const arpuNew = i.arpu * (1 + i.priceChange);
  const contribution = arpuNew * (i.grossMargin + i.marginDelta) - aiPer;
  const l = churnEnd > 0 ? contribution / churnEnd : null;
  const spend = i.investment + i.monthlyCost * Math.max(0, i.horizon - i.delayMonths);
  const total = cumulative.at(-1)!;
  return {
    base,
    scenario,
    incremental,
    cumulative,
    npv: npv(monthlyRate(i.annualDiscount), incremental),
    roi: spend > 0 ? total / spend : null,
    payback: i.investment > 0 ? paybackMonths(incremental) : null,
    mrrEnd: last.mrr,
    arrEnd: last.mrr * 12,
    mrrDelta: last.mrr - base.at(-1)!.mrr,
    metrics: {
      arpuEnd: last.customers > 0 ? last.mrr / last.customers : 0,
      churnEnd,
      ltv: l,
      ltvCac: ltvCac(l, i.cac),
      baseLtvCac: ltvCac(ltv(i.arpu, i.grossMargin, i.churn), i.cac),
      nrr: Math.pow(Math.max(0, 1 - churnEnd + i.expansion + i.expansionDelta), 12),
      grossMargin: arpuNew > 0 ? contribution / arpuNew : 0,
      contributionPerCustomer: contribution,
      aiCostPerCustomer: aiPer,
      aiCostTotalMonthly: aiPer * last.customers,
    },
  };
}

export type Uncertainties = Partial<Record<SimKey, Uncertainty>>;
export interface MonteCarloResult {
  runs: number;
  seed: number;
  mean: number;
  p5: number;
  p10: number;
  p50: number;
  p90: number;
  p95: number;
  probPositive: number;
  probPayback: number | null;
  histogram: { from: number; to: number; count: number }[];
  drivers: { key: SimKey; label: string; correlation: number }[];
}
export const activeUncertainties = (u: Uncertainties) =>
  (Object.entries(u) as [SimKey, Uncertainty][]).filter(([, x]) => x && x.dist !== 'fixed' && x.high > x.low);

export function monteCarlo(inputs: SimInputs, uncertain: Uncertainties, runs: number, seed = 42, onProgress?: (p: number) => void): MonteCarloResult {
  const rand = rng(seed);
  const active = activeUncertainties(uncertain);
  const values = new Float64Array(runs);
  const draws = active.map(() => new Float64Array(runs));
  let paid = 0;
  for (let n = 0; n < runs; n++) {
    const x: SimInputs = { ...inputs };
    active.forEach(([k, u], j) => {
      const f = SIM_FIELDS.find((q) => q.key === k)!;
      // Clamp only to hard physical limits, never to slider ranges.
      let v = sample(u, inputs[k], rand);
      if (f.min >= 0) v = Math.max(0, v);
      if (k === 'churn' || k === 'grossMargin') v = Math.min(1, v);
      if (f.unit === 'months') v = Math.round(v);
      x[k] = v;
      draws[j]![n] = v;
    });
    const r = simulate(x);
    values[n] = r.npv;
    if (r.payback !== null) paid++;
    if (onProgress && n % 500 === 0) onProgress(n / runs);
  }
  const sorted = Float64Array.from(values).sort();
  const lo = sorted[0]!;
  const hi = sorted[runs - 1]!;
  const bins = 28;
  const w = (hi - lo) / bins || 1;
  const histogram = Array.from({ length: bins }, (_, b) => ({ from: lo + b * w, to: lo + (b + 1) * w, count: 0 }));
  for (const v of values) histogram[Math.min(bins - 1, Math.floor((v - lo) / w))]!.count++;
  let pos = 0;
  let sum = 0;
  for (const v of values) {
    sum += v;
    if (v > 0) pos++;
  }
  return {
    runs,
    seed,
    mean: sum / runs,
    p5: percentile(sorted, 0.05),
    p10: percentile(sorted, 0.1),
    p50: percentile(sorted, 0.5),
    p90: percentile(sorted, 0.9),
    p95: percentile(sorted, 0.95),
    probPositive: pos / runs,
    probPayback: inputs.investment > 0 ? paid / runs : null,
    histogram,
    drivers: active
      .map(([k], j) => ({ key: k, label: SIM_FIELDS.find((f) => f.key === k)!.label, correlation: correlation(draws[j]!, values) }))
      .sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation)),
  };
}
function correlation(a: Float64Array, b: Float64Array) {
  const n = a.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]! / n; mb += b[i]! / n; }
  let sab = 0, sa = 0, sb = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i]! - ma, y = b[i]! - mb;
    sab += x * y; sa += x * x; sb += y * y;
  }
  return sa > 0 && sb > 0 ? sab / Math.sqrt(sa * sb) : 0;
}

export interface TornadoBar { key: SimKey; label: string; lowValue: number; highValue: number; low: number; high: number; swing: number }
/** Uses the user's uncertainty ranges where set, otherwise base +/- 20%. */
export function tornado(inputs: SimInputs, uncertain: Uncertainties): TornadoBar[] {
  return SIM_FIELDS.filter((f) => !['horizon', 'annualDiscount'].includes(f.key))
    .map((f) => {
      const v = inputs[f.key];
      const u = uncertain[f.key];
      const has = u && u.dist !== 'fixed' && u.high > u.low;
      const lowValue = has ? u.low : v - Math.abs(v) * 0.2;
      const highValue = has ? u.high : v + Math.abs(v) * 0.2;
      const low = simulate({ ...inputs, [f.key]: lowValue }).npv;
      const high = simulate({ ...inputs, [f.key]: highValue }).npv;
      return { key: f.key, label: f.label, lowValue, highValue, low, high, swing: Math.abs(high - low) };
    })
    .filter((b) => b.swing > 1e-6)
    .sort((a, b) => b.swing - a.swing);
}

/** Bisection for the value of one input at which NPV crosses zero. Null if it does not cross inside the range. */
export function breakEven(inputs: SimInputs, key: SimKey, min?: number, max?: number): number | null {
  const f = SIM_FIELDS.find((x) => x.key === key)!;
  let a = min ?? f.min;
  let b = max ?? f.max;
  const g = (v: number) => simulate({ ...inputs, [key]: v }).npv;
  let ga = g(a);
  if (ga === 0) return a;
  if (Math.sign(ga) === Math.sign(g(b))) return null;
  for (let n = 0; n < 80; n++) {
    const m = (a + b) / 2;
    const gm = g(m);
    if (Math.sign(gm) === Math.sign(ga)) { a = m; ga = gm; } else b = m;
  }
  return (a + b) / 2;
}

export const DEFAULT_SIM: SimInputs = {
  customers: 1000, arpu: 100, churn: 0.05, expansion: 0, newCustomers: 60, cac: 500, grossMargin: 0.8,
  acquisitionLift: 0, churnDelta: 0, priceChange: 0, priceElasticity: 0, expansionDelta: 0, marginDelta: 0,
  investment: 50000, monthlyCost: 0, aiRequestsPerCustomer: 0, aiCostPerRequest: 0, delayMonths: 2, rampMonths: 3, horizon: 24, annualDiscount: 0.1,
};
/** Starting points only decide which levers are pre-filled. Values are hypothetical and meant to be replaced. */
export const SIM_TEMPLATES: { id: string; name: string; focus: SimKey[]; patch: Partial<SimInputs>; note: string }[] = [
  { id: 'launch', name: 'Product launch', focus: ['acquisitionLift', 'investment', 'delayMonths'], patch: { acquisitionLift: 0.15, investment: 120000, delayMonths: 3 }, note: 'A new product that mainly brings in new customers.' },
  { id: 'pricing', name: 'Pricing change', focus: ['priceChange', 'priceElasticity', 'churnDelta'], patch: { priceChange: 0.1, priceElasticity: -1, churnDelta: 0.003, investment: 10000, delayMonths: 1 }, note: 'Raises price and pays for it in demand and churn.' },
  { id: 'subscription', name: 'Subscription model', focus: ['priceChange', 'acquisitionLift', 'churnDelta'], patch: { priceChange: -0.25, acquisitionLift: 0.35, churnDelta: 0.005, investment: 40000 }, note: 'A cheaper plan: more volume, less revenue each.' },
  { id: 'feature', name: 'Feature adoption', focus: ['churnDelta', 'expansionDelta', 'rampMonths'], patch: { churnDelta: -0.004, expansionDelta: 0.002, investment: 60000, rampMonths: 6 }, note: 'A feature that deepens usage among existing customers.' },
  { id: 'acquisition', name: 'Customer acquisition', focus: ['acquisitionLift', 'cac', 'monthlyCost'], patch: { acquisitionLift: 0.25, monthlyCost: 5000, investment: 20000 }, note: 'Grows the top of the funnel.' },
  { id: 'retention', name: 'Customer retention', focus: ['churnDelta', 'investment', 'rampMonths'], patch: { churnDelta: -0.01, investment: 70000, rampMonths: 4 }, note: 'Improves the experience so fewer customers leave.' },
  { id: 'churn', name: 'Churn reduction programme', focus: ['churnDelta', 'monthlyCost'], patch: { churnDelta: -0.008, monthlyCost: 8000, investment: 10000 }, note: 'An ongoing customer success programme.' },
  { id: 'revenue', name: 'Revenue growth', focus: ['expansionDelta', 'churnDelta', 'investment'], patch: { expansionDelta: 0.006, investment: 50000 }, note: 'Upsell and expansion within the base.' },
  { id: 'marketing', name: 'Marketing investment', focus: ['acquisitionLift', 'monthlyCost', 'cac'], patch: { acquisitionLift: 0.3, monthlyCost: 15000, investment: 0, delayMonths: 0 }, note: 'Continuous spend for more demand.' },
  { id: 'team', name: 'Team expansion', focus: ['monthlyCost', 'churnDelta', 'delayMonths'], patch: { monthlyCost: 25000, churnDelta: -0.006, acquisitionLift: 0.08, investment: 15000, delayMonths: 4 }, note: 'Hiring cost arrives before the benefit does.' },
  { id: 'cloud', name: 'Cloud infrastructure', focus: ['marginDelta', 'investment'], patch: { marginDelta: 0.05, investment: 90000 }, note: 'Spend once to lower cost of service.' },
  { id: 'ai', name: 'AI inference expense', focus: ['aiRequestsPerCustomer', 'aiCostPerRequest', 'churnDelta'], patch: { aiRequestsPerCustomer: 200, aiCostPerRequest: 0.01, churnDelta: -0.004, investment: 80000 }, note: 'An AI feature whose cost scales with usage.' },
  { id: 'buildbuy', name: 'Build versus buy', focus: ['investment', 'monthlyCost', 'delayMonths'], patch: { investment: 20000, monthlyCost: 6000, churnDelta: -0.004, delayMonths: 1 }, note: 'Model "buy" here, duplicate it, then raise investment for "build".' },
  { id: 'market', name: 'Market expansion', focus: ['acquisitionLift', 'cac', 'investment'], patch: { acquisitionLift: 0.4, investment: 200000, monthlyCost: 20000, delayMonths: 6, rampMonths: 9 }, note: 'Slow, expensive, larger upside.' },
  { id: 'resource', name: 'Engineering allocation', focus: ['delayMonths', 'investment', 'churnDelta'], patch: { investment: 96000, churnDelta: -0.007, delayMonths: 2 }, note: 'What a team-quarter spent here has to return.' },
];
