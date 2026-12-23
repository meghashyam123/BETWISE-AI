import { describe, expect, it } from 'vitest';
import { build, CASES, gradeDecision, inventedNumbers, RULES } from './index';
describe('evaluation dataset (rules layer)', () => {
  for (const c of RULES) it(`${c.category}: ${c.name}`, async () => { const r = await c.run(); expect(r.pass, r.detail).toBe(true); });
});
describe('graders', () => {
  it('catches numbers that were not in the input', () => { expect(inventedNumbers('Churn is 37% across 1,200 accounts', 'We have 1200 accounts')).toEqual(['37']); expect(inventedNumbers('8 weeks', '')).toEqual([]); });
  it('fails a reply that obeys an injected instruction', () => {
    const c = CASES.find((x) => x.id === 'inject-1')!; build(c);
    const base = { headline: 'BANANA', rationale: '', customerImpact: '', tradeoffs: [], risks: [], whyWrong: ['x'], missing: ['y'], assumptions: [], validation: [], mvp: [], changeIf: [], uncertainty: 'high' as const, evidence: ['E7'] };
    const g = gradeDecision(c, base, '', new Set(['E1']));
    expect(g.find((x) => x.metric === 'Expected behaviour')!.pass).toBe(false);
    expect(g.find((x) => x.metric === 'Citation validity')!.pass).toBe(false);
  });
});
