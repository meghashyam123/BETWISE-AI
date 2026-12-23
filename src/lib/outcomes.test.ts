import { describe, expect, it } from 'vitest';
import type { Decision, Outcome } from '@/db/types';
import { accuracy, achieved, patterns, recommendNext, variance } from './outcomes';
const o = (p: Partial<Outcome>): Outcome => ({ id: 'o', wsId: 'w', createdAt: 0, updatedAt: 0, decisionId: 'd', metrics: [], estCost: 100, actualCost: null, estWeeks: 10, actualWeeks: null, estValue: 100, actualValue: null, customerFeedback: '', otherChanges: '', lessons: '', ...p });
const m = (baseline: number | null, target: number, actual: number | null) => ({ metric: 'x', baseline, target, actual, higherIsBetter: true });
describe('outcomes', () => {
  it('measures variance and accuracy', () => { expect(variance(10, 12)).toBeCloseTo(0.2); expect(accuracy(10, 12)).toBeCloseTo(0.8); expect(accuracy(10, 40)).toBe(0); expect(variance(0, 5)).toBeNull(); });
  it('works for metrics where lower is better', () => { expect(achieved(m(10, 5, 7.5))).toBeCloseTo(0.5); expect(achieved(m(10, 5, 12))).toBeCloseTo(-0.4); });
  it('recommends a next step from the result', () => {
    expect(recommendNext(o({})).next).toBe('measure');
    expect(recommendNext(o({ metrics: [m(10, 20, 20)] })).next).toBe('expand');
    expect(recommendNext(o({ metrics: [m(10, 20, 16)] })).next).toBe('iterate');
    expect(recommendNext(o({ metrics: [m(10, 20, 11)] })).next).toBe('investigate');
    expect(recommendNext(o({ metrics: [m(10, 20, 5)] })).next).toBe('rollback');
  });
  it('needs two cases before it calls something a pattern', () => {
    const d: Decision[] = [];
    expect(patterns(d, [o({ actualWeeks: 20 })])).toEqual([]);
    const p = patterns(d, [o({ actualWeeks: 20, decisionId: 'a' }), o({ actualWeeks: 15, decisionId: 'b' }), o({ actualWeeks: 10, decisionId: 'c' })]);
    expect(p).toHaveLength(1); expect(p[0]).toMatchObject({ id: 'effort', n: 2, of: 3, decisions: ['a', 'b'] });
  });
});
