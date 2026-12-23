import { describe, expect, it } from 'vitest';
import { analyzeDecision, CRITERIA, DEFAULT_CONSTRAINTS, defaultWeights, normalize, optionFinancials, scoreOption, type OptionInput } from './decision';

const opt = (id: string, scores: Record<string, number>, fin = {}): OptionInput => ({
  id,
  name: id,
  scores,
  financials: { engineerWeeks: 10, upfrontCost: 0, monthlyOpex: 0, monthlyValue: 10000, rampMonths: 0, ...fin },
});
const flat = (v: number) => Object.fromEntries(CRITERIA.map((c) => [c.key, v]));
const base = { weights: defaultWeights(), constraints: DEFAULT_CONSTRAINTS, risk: 'medium' as const, reviewedShare: 1, evidenceCount: 5 };

describe('decision engine', () => {
  it('normalizes and inverts cost criteria', () => {
    expect(normalize(10, 'benefit')).toBe(1);
    expect(normalize(10, 'cost')).toBe(0);
    expect(normalize(5.5, 'cost')).toBeCloseTo(0.5);
    expect(normalize(99, 'benefit')).toBe(1);
  });
  it('contributions add up to the weighted score regardless of weight scale', () => {
    const o = opt('a', { ...flat(5), customerValue: 9, effort: 2 });
    const r = scoreOption(o, defaultWeights(), DEFAULT_CONSTRAINTS, 'high');
    expect(r.contributions.reduce((a, c) => a + c.points, 0)).toBeCloseTo(r.weighted);
    expect(r.total).toBeCloseTo(r.weighted);
    const scaled = Object.fromEntries(Object.entries(defaultWeights()).map(([k, v]) => [k, v * 7]));
    expect(scoreOption(o, scaled, DEFAULT_CONSTRAINTS, 'high').weighted).toBeCloseTo(r.weighted);
  });
  it('risk aversion penalizes risky options', () => {
    const risky = opt('r', { ...flat(6), deliveryRisk: 10, evidenceQuality: 1, complexity: 10 });
    const hi = scoreOption(risky, defaultWeights(), DEFAULT_CONSTRAINTS, 'high').total;
    const lo = scoreOption(risky, defaultWeights(), DEFAULT_CONSTRAINTS, 'low').total;
    expect(lo).toBeCloseTo(hi * 0.65);
  });
  it('weight flip points really produce a tie, and crossing them changes the winner', () => {
    const a = opt('a', { ...flat(5), customerValue: 9, effort: 8 });
    const b = opt('b', { ...flat(5), customerValue: 5, effort: 2, revenue: 6 });
    const input = { ...base, options: [a, b] };
    const res = analyzeDecision(input);
    const flip = res.flips.find((f) => f.kind === 'weight' && f.key === 'effort')!;
    expect(flip).toBeTruthy();
    const at = (w: number) => {
      const weights = { ...base.weights, effort: w };
      const ra = scoreOption(a, weights, base.constraints, base.risk).total;
      const rb = scoreOption(b, weights, base.constraints, base.risk).total;
      return ra - rb;
    };
    expect(at(flip.flipAt)).toBeCloseTo(0, 6);
    expect(Math.sign(at(flip.flipAt - 1))).not.toBe(Math.sign(at(flip.flipAt + 1)));
  });
  it('score flip points tie as well', () => {
    const a = opt('a', { ...flat(5), customerValue: 9 });
    const b = opt('b', { ...flat(5), revenue: 7 });
    const res = analyzeDecision({ ...base, options: [a, b] });
    const flip = res.flips.find((f) => f.kind === 'score' && f.key === 'customerValue')!;
    const moved = { ...a, scores: { ...a.scores, customerValue: flip.flipAt } };
    expect(scoreOption(moved, base.weights, base.constraints, base.risk).total).toBeCloseTo(
      scoreOption(b, base.weights, base.constraints, base.risk).total,
      6,
    );
  });
  it('refuses to recommend without evidence, review or feasibility', () => {
    const options = [opt('a', flat(9)), opt('b', flat(5))];
    expect(analyzeDecision({ ...base, options, evidenceCount: 0 }).verdict).toBe('insufficient');
    expect(analyzeDecision({ ...base, options, reviewedShare: 0.1 }).verdict).toBe('insufficient');
    expect(analyzeDecision({ ...base, options, constraints: { ...DEFAULT_CONSTRAINTS, engineers: 0 } }).verdict).toBe('insufficient');
    expect(analyzeDecision({ ...base, options: [options[0]!] }).verdict).toBe('insufficient');
  });
  it('calls near ties too close and clear leads recommended', () => {
    const a = { ...flat(5), customerValue: 10, revenue: 10, retention: 10 };
    expect(analyzeDecision({ ...base, options: [opt('a', a), opt('b', flat(5))] }).verdict).toBe('recommended');
    expect(analyzeDecision({ ...base, options: [opt('a', flat(5)), opt('b', flat(5))] }).verdict).toBe('too-close');
  });
  it('ranks infeasible options below feasible ones', () => {
    const big = opt('big', { ...flat(5), customerValue: 10 }, { engineerWeeks: 500 });
    const r = analyzeDecision({ ...base, options: [big, opt('small', flat(4))] });
    expect(r.winner!.id).toBe('small');
    expect(r.ranked[1]!.issues.length).toBeGreaterThan(0);
  });
  it('models delivery delay and ramp in cash flows', () => {
    const c = { ...DEFAULT_CONSTRAINTS, annualDiscount: 0, focus: 1, engineers: 1, horizonMonths: 12 };
    const f = optionFinancials(opt('a', flat(5), { engineerWeeks: 13, monthlyValue: 1000 }), c);
    expect(f.investment).toBe(39000);
    expect(f.flows[3]).toBeCloseTo(0);
    expect(f.flows[4]).toBeCloseTo(1000);
    expect(f.netValue).toBeCloseTo(-39000 + 9000);
  });
});
