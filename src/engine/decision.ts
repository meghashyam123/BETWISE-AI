import { monthlyRate, npv, paybackMonths } from './finance';

export type Direction = 'benefit' | 'cost';
export interface Criterion {
  key: string;
  label: string;
  group: 'Customer' | 'Business' | 'Delivery' | 'Confidence';
  direction: Direction;
  hint: string;
  weight: number;
}

/** Scores are 1-10 on every criterion. "cost" criteria are inverted when normalized, so higher raw = worse. */
export const CRITERIA: Criterion[] = [
  { key: 'customerValue', label: 'Customer value', group: 'Customer', direction: 'benefit', weight: 10, hint: 'How strongly it solves a real customer problem' },
  { key: 'retention', label: 'Retention impact', group: 'Customer', direction: 'benefit', weight: 8, hint: 'Expected effect on keeping customers' },
  { key: 'activation', label: 'Activation impact', group: 'Customer', direction: 'benefit', weight: 6, hint: 'Expected effect on new users reaching first value' },
  { key: 'acquisition', label: 'Acquisition potential', group: 'Customer', direction: 'benefit', weight: 5, hint: 'Ability to bring in new customers' },
  { key: 'strategicFit', label: 'Strategic alignment', group: 'Business', direction: 'benefit', weight: 8, hint: 'Fit with stated objectives' },
  { key: 'revenue', label: 'Revenue potential', group: 'Business', direction: 'benefit', weight: 8, hint: 'Direct or indirect revenue effect' },
  { key: 'differentiation', label: 'Competitive differentiation', group: 'Business', direction: 'benefit', weight: 5, hint: 'Hard for competitors to copy' },
  { key: 'scalability', label: 'Scalability', group: 'Business', direction: 'benefit', weight: 3, hint: 'Value holds as usage grows' },
  { key: 'sustainability', label: 'Long-term sustainability', group: 'Business', direction: 'benefit', weight: 3, hint: 'Remains valuable and maintainable' },
  { key: 'opexBurden', label: 'Operational costs', group: 'Business', direction: 'cost', weight: 4, hint: 'Ongoing cost to run and support' },
  { key: 'opportunityCost', label: 'Opportunity cost', group: 'Business', direction: 'cost', weight: 4, hint: 'Value given up by choosing it' },
  { key: 'effort', label: 'Development effort', group: 'Delivery', direction: 'cost', weight: 7, hint: 'Total work required' },
  { key: 'complexity', label: 'Engineering complexity', group: 'Delivery', direction: 'cost', weight: 5, hint: 'Technical difficulty and unknowns' },
  { key: 'timeToMarket', label: 'Time to market', group: 'Delivery', direction: 'cost', weight: 5, hint: 'Elapsed time until customers get it' },
  { key: 'dependencies', label: 'Technical dependencies', group: 'Delivery', direction: 'cost', weight: 3, hint: 'Reliance on other teams or vendors' },
  { key: 'deliveryRisk', label: 'Delivery risk', group: 'Delivery', direction: 'cost', weight: 6, hint: 'Chance of slipping or failing' },
  { key: 'evidenceQuality', label: 'Evidence quality', group: 'Confidence', direction: 'benefit', weight: 6, hint: 'Strength of proof behind it' },
  { key: 'reversibility', label: 'Reversibility', group: 'Confidence', direction: 'benefit', weight: 4, hint: 'How cheaply it can be undone' },
];
export const criterion = (key: string) => CRITERIA.find((c) => c.key === key)!;
export const defaultWeights = (): Record<string, number> => Object.fromEntries(CRITERIA.map((c) => [c.key, c.weight]));

export type ScoreSource = 'template' | 'user' | 'ai';
export type Risk = 'low' | 'medium' | 'high';
/** Low tolerance discounts uncertain options more heavily. */
export const RISK_LAMBDA: Record<Risk, number> = { low: 0.35, medium: 0.18, high: 0 };

export interface OptionFinancials {
  engineerWeeks: number;
  upfrontCost: number;
  monthlyOpex: number;
  /** Incremental monthly gross profit at full adoption. 0 = the user has not estimated it. */
  monthlyValue: number;
  /** Months until full value, linear ramp after delivery. */
  rampMonths: number;
}
export interface OptionInput {
  id: string;
  name: string;
  isBaseline?: boolean;
  scores: Record<string, number>;
  financials: OptionFinancials;
}
export interface Constraints {
  budget: number;
  engineers: number;
  weeks: number;
  /** Fully loaded cost per engineer-week. */
  weeklyCost: number;
  /** Share of nominal time actually available for project work. */
  focus: number;
  horizonMonths: number;
  annualDiscount: number;
  adoption: number;
  valueMultiplier: number;
}
export const DEFAULT_CONSTRAINTS: Constraints = {
  budget: 100000,
  engineers: 4,
  weeks: 8,
  weeklyCost: 3000,
  focus: 0.8,
  horizonMonths: 12,
  annualDiscount: 0.1,
  adoption: 1,
  valueMultiplier: 1,
};

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
/** Maps a raw 1-10 score to a 0-1 utility. */
export const normalize = (raw: number, dir: Direction) => {
  const v = (clamp(raw, 1, 10) - 1) / 9;
  return dir === 'benefit' ? v : 1 - v;
};

export interface Contribution {
  key: string;
  label: string;
  raw: number;
  utility: number;
  weightShare: number;
  points: number;
}
export interface OptionResult {
  id: string;
  name: string;
  isBaseline: boolean;
  weighted: number;
  riskIndex: number;
  riskFactor: number;
  total: number;
  contributions: Contribution[];
  feasible: boolean;
  issues: string[];
  capacityUse: number | null;
  budgetUse: number | null;
  fin: FinancialResult;
}
export interface FinancialResult {
  hasEstimate: boolean;
  investment: number;
  flows: number[];
  npv: number;
  roi: number | null;
  payback: number | null;
  netValue: number;
  deliveryWeeks: number;
}

/** Month 0 = investment. Value starts after delivery and ramps linearly. */
export function optionFinancials(o: OptionInput, c: Constraints, multiplier = 1): FinancialResult {
  const f = o.financials;
  const investment = f.engineerWeeks * c.weeklyCost + f.upfrontCost;
  const capacityPerWeek = c.engineers * c.focus;
  const deliveryWeeks = f.engineerWeeks > 0 && capacityPerWeek > 0 ? f.engineerWeeks / capacityPerWeek : 0;
  const deliveryMonths = deliveryWeeks / (52 / 12);
  const flows = [-investment];
  for (let m = 1; m <= c.horizonMonths; m++) {
    const live = clamp(m - deliveryMonths, 0, 1);
    const age = Math.max(0, m - deliveryMonths);
    const ramp = f.rampMonths > 0 ? clamp(age / f.rampMonths, 0, 1) : live;
    flows.push(f.monthlyValue * c.adoption * c.valueMultiplier * multiplier * ramp - f.monthlyOpex * live);
  }
  const netValue = flows.reduce((a, b) => a + b, 0);
  return {
    hasEstimate: f.monthlyValue > 0,
    investment,
    flows,
    npv: npv(monthlyRate(c.annualDiscount), flows),
    roi: investment > 0 ? netValue / investment : null,
    payback: investment > 0 ? paybackMonths(flows) : null,
    netValue,
    deliveryWeeks,
  };
}

const riskIndexOf = (s: Record<string, number>) =>
  (1 -
    normalize(s.deliveryRisk ?? 5, 'cost') +
    (1 - normalize(s.evidenceQuality ?? 5, 'benefit')) +
    (1 - normalize(s.complexity ?? 5, 'cost'))) /
  3;

export function scoreOption(o: OptionInput, weights: Record<string, number>, c: Constraints, risk: Risk): OptionResult {
  const active = CRITERIA.filter((k) => (weights[k.key] ?? 0) > 0);
  const sum = active.reduce((a, k) => a + weights[k.key]!, 0);
  const contributions = active.map((k) => {
    const raw = o.scores[k.key] ?? 5;
    const utility = normalize(raw, k.direction);
    const weightShare = sum > 0 ? weights[k.key]! / sum : 0;
    return { key: k.key, label: k.label, raw, utility, weightShare, points: utility * weightShare * 100 };
  });
  const weighted = contributions.reduce((a, x) => a + x.points, 0);
  const riskIndex = riskIndexOf(o.scores);
  const riskFactor = 1 - RISK_LAMBDA[risk] * riskIndex;
  const fin = optionFinancials(o, c);
  const capacity = c.engineers * c.weeks * c.focus;
  const issues: string[] = [];
  const capacityUse = capacity > 0 ? o.financials.engineerWeeks / capacity : o.financials.engineerWeeks > 0 ? Infinity : 0;
  const budgetUse = c.budget > 0 ? fin.investment / c.budget : fin.investment > 0 ? Infinity : 0;
  if (capacityUse > 1.0001)
    issues.push(`Needs ${fmt(o.financials.engineerWeeks)} engineer-weeks, but only ${fmt(capacity)} are available`);
  if (budgetUse > 1.0001) issues.push(`Needs ${fmt(fin.investment)} of investment against a budget of ${fmt(c.budget)}`);
  return {
    id: o.id,
    name: o.name,
    isBaseline: !!o.isBaseline,
    weighted,
    riskIndex,
    riskFactor,
    total: weighted * riskFactor,
    contributions,
    feasible: issues.length === 0,
    issues,
    capacityUse,
    budgetUse,
    fin,
  };
}
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

export type Verdict = 'recommended' | 'leaning' | 'too-close' | 'insufficient';
export interface FlipPoint {
  kind: 'weight' | 'score';
  key: string;
  label: string;
  current: number;
  flipAt: number;
  /** Absolute distance as a share of the plausible range, 0-1. Smaller = more fragile. */
  distance: number;
  toOption: string;
  toOptionId: string;
}
export interface Sensitivity {
  key: string;
  label: string;
  low: number;
  high: number;
  swing: number;
}
export interface DecisionAnalysis {
  results: OptionResult[];
  ranked: OptionResult[];
  winner: OptionResult | null;
  runnerUp: OptionResult | null;
  margin: number;
  verdict: Verdict;
  verdictReason: string;
  flips: FlipPoint[];
  sensitivity: Sensitivity[];
  scenarios: { id: string; name: string; worst: number; base: number; best: number }[];
}

export interface AnalysisInput {
  options: OptionInput[];
  weights: Record<string, number>;
  constraints: Constraints;
  risk: Risk;
  /** Accepted or user-entered share of all scores, 0-1. */
  reviewedShare: number;
  evidenceCount: number;
  worstMultiplier?: number;
  bestMultiplier?: number;
}

export function analyzeDecision(input: AnalysisInput): DecisionAnalysis {
  const { options, weights, constraints, risk } = input;
  const results = options.map((o) => scoreOption(o, weights, constraints, risk));
  const ranked = [...results].sort((a, b) => Number(b.feasible) - Number(a.feasible) || b.total - a.total);
  const winner = ranked[0] ?? null;
  const runnerUp = ranked[1] ?? null;
  const comparable = !!winner && !!runnerUp && winner.feasible === runnerUp.feasible;
  const margin = winner && runnerUp ? winner.total - runnerUp.total : 0;
  const { verdict, verdictReason } = decideVerdict(input, winner, runnerUp, margin, comparable);
  const flips = winner ? flipPoints(options, winner, results, weights) : [];
  const sensitivity = winner && runnerUp ? weightSensitivity(options, winner.id, runnerUp.id, weights, constraints, risk) : [];
  const worst = input.worstMultiplier ?? 0.5;
  const best = input.bestMultiplier ?? 1.5;
  const scenarios = options.map((o) => ({
    id: o.id,
    name: o.name,
    worst: optionFinancials(o, constraints, worst).npv,
    base: optionFinancials(o, constraints, 1).npv,
    best: optionFinancials(o, constraints, best).npv,
  }));
  return { results, ranked, winner, runnerUp, margin, verdict, verdictReason, flips, sensitivity, scenarios };
}

function decideVerdict(
  input: AnalysisInput,
  w: OptionResult | null,
  r: OptionResult | null,
  margin: number,
  comparable: boolean,
): { verdict: Verdict; verdictReason: string } {
  if (!w || !r) return { verdict: 'insufficient', verdictReason: 'Add at least two alternatives to compare.' };
  if (!w.feasible)
    return { verdict: 'insufficient', verdictReason: 'No alternative fits the current budget and capacity. Adjust the constraints or reduce scope.' };
  if (input.reviewedShare < 0.25)
    return {
      verdict: 'insufficient',
      verdictReason: `Only ${Math.round(input.reviewedShare * 100)}% of the scores have been reviewed by a person. The ranking below is a starting point, not a recommendation.`,
    };
  if (input.evidenceCount === 0)
    return { verdict: 'insufficient', verdictReason: 'No customer evidence is attached, so the ranking rests on opinion alone.' };
  if (comparable && margin < 2)
    return { verdict: 'too-close', verdictReason: `The top two are ${margin.toFixed(1)} points apart, which is inside the noise of 1-10 scoring.` };
  if ((comparable && margin < 5) || input.evidenceCount < 3 || input.reviewedShare < 0.6)
    return {
      verdict: 'leaning',
      verdictReason:
        comparable && margin < 5
          ? `It leads by ${margin.toFixed(1)} points, which small changes in scoring could reverse.`
          : 'It leads clearly, but the evidence or score review is still thin.',
    };
  return {
    verdict: 'recommended',
    verdictReason: comparable
      ? `It leads the next alternative by ${margin.toFixed(1)} points with reviewed scores and ${input.evidenceCount} pieces of evidence.`
      : `It is the strongest alternative that fits the budget and capacity.`,
  };
}

/**
 * Exact flip points. Totals are k_o * sum(w_i * u_oi) / sum(w), so the sign of (winner - challenger) only depends on
 * sum(w_i * d_i) with d_i = k_w*u_wi - k_c*u_ci. Solving for one weight gives w_j* = -sum_{i!=j}(w_i d_i) / d_j.
 */
export function flipPoints(options: OptionInput[], winner: OptionResult, results: OptionResult[], weights: Record<string, number>): FlipPoint[] {
  const flips: FlipPoint[] = [];
  const active = CRITERIA.filter((k) => (weights[k.key] ?? 0) > 0);
  const wOpt = options.find((o) => o.id === winner.id)!;
  const sumW = active.reduce((a, k) => a + weights[k.key]!, 0);
  for (const ch of results) {
    if (ch.id === winner.id || ch.feasible !== winner.feasible) continue;
    const cOpt = options.find((o) => o.id === ch.id)!;
    const d = Object.fromEntries(
      CRITERIA.map((k) => [
        k.key,
        winner.riskFactor * normalize(wOpt.scores[k.key] ?? 5, k.direction) -
          ch.riskFactor * normalize(cOpt.scores[k.key] ?? 5, k.direction),
      ]),
    );
    const total = active.reduce((a, k) => a + weights[k.key]! * d[k.key]!, 0);
    for (const k of CRITERIA) {
      const dj = d[k.key]!;
      const wj = weights[k.key] ?? 0;
      if (Math.abs(dj) > 1e-9) {
        const at = -(total - wj * dj) / dj;
        if (at >= 0 && at <= 40 && Math.abs(at - wj) > 1e-9)
          flips.push({ kind: 'weight', key: k.key, label: k.label, current: wj, flipAt: at, distance: Math.abs(at - wj) / 40, toOption: ch.name, toOptionId: ch.id });
      }
      // Score flip for the winner, holding its risk factor fixed. Risk-bearing criteria move that factor, so skip them.
      if (wj > 0 && !['deliveryRisk', 'evidenceQuality', 'complexity'].includes(k.key)) {
        const raw = wOpt.scores[k.key] ?? 5;
        const du = (-total / wj / winner.riskFactor) * 9 * (k.direction === 'benefit' ? 1 : -1);
        const at = raw + du;
        if (at >= 1 && at <= 10 && sumW > 0)
          flips.push({ kind: 'score', key: k.key, label: k.label, current: raw, flipAt: at, distance: Math.abs(at - raw) / 9, toOption: ch.name, toOptionId: ch.id });
      }
    }
  }
  return flips.sort((a, b) => a.distance - b.distance);
}

/** One-at-a-time: margin between winner and runner-up when each weight is halved and doubled. */
export function weightSensitivity(
  options: OptionInput[],
  winnerId: string,
  runnerId: string,
  weights: Record<string, number>,
  c: Constraints,
  risk: Risk,
): Sensitivity[] {
  const a = options.find((o) => o.id === winnerId)!;
  const b = options.find((o) => o.id === runnerId)!;
  const margin = (w: Record<string, number>) => scoreOption(a, w, c, risk).total - scoreOption(b, w, c, risk).total;
  return CRITERIA.filter((k) => (weights[k.key] ?? 0) > 0)
    .map((k) => {
      const low = margin({ ...weights, [k.key]: weights[k.key]! * 0.5 });
      const high = margin({ ...weights, [k.key]: weights[k.key]! * 2 });
      return { key: k.key, label: k.label, low, high, swing: Math.abs(high - low) };
    })
    .sort((x, y) => y.swing - x.swing);
}
