import { describe, expect, it } from 'vitest';
import { breakEven, DEFAULT_SIM, monteCarlo, project, SIM_TEMPLATES, simulate, tornado } from './simulation';
import { percentile, rng, sample } from './random';

const S = DEFAULT_SIM;
describe('simulation', () => {
  it('follows the churn recurrence by hand', () => {
    const p = project({ ...S, customers: 100, churn: 0.1, newCustomers: 5, arpu: 10, cac: 0, grossMargin: 1 }, false);
    expect(p[1]!.customers).toBeCloseTo(95);
    expect(p[2]!.customers).toBeCloseTo(90.5);
    expect(p[1]!.net).toBeCloseTo(950);
  });
  it('an initiative with no effect loses exactly its cost', () => {
    const r = simulate({ ...S, investment: 1000, monthlyCost: 0, annualDiscount: 0 });
    expect(r.npv).toBeCloseTo(-1000);
    expect(r.roi).toBeCloseTo(-1);
    expect(r.payback).toBeNull();
  });
  it('has no effect before launch', () => {
    const r = simulate({ ...S, churnDelta: -0.02, delayMonths: 6 });
    expect(r.incremental.slice(1, 7).every((x) => Math.abs(x) < 1e-9)).toBe(true);
    expect(r.incremental[7]).toBeGreaterThan(0);
  });
  it('break-even input gives zero NPV', () => {
    const i = { ...S, churnDelta: -0.01, investment: 70000 };
    const v = breakEven(i, 'churnDelta')!;
    expect(simulate({ ...i, churnDelta: v }).npv).toBeCloseTo(0, 2);
  });
  it('is reproducible by seed and brackets the base case', () => {
    const i = { ...S, churnDelta: -0.01 };
    const u = { churnDelta: { dist: 'triangular' as const, low: -0.02, high: 0 } };
    const a = monteCarlo(i, u, 4000, 7);
    expect(monteCarlo(i, u, 4000, 7)).toEqual(a);
    expect(a.p5).toBeLessThan(a.p50);
    expect(a.p95).toBeGreaterThan(simulate(i).npv);
    expect(a.histogram.reduce((x, b) => x + b.count, 0)).toBe(4000);
    expect(a.drivers[0]!.correlation).toBeLessThan(-0.95);
  });
  it('collapses to the deterministic value without uncertainty', () => {
    const r = monteCarlo(S, {}, 100, 1);
    expect(r.p5).toBeCloseTo(simulate(S).npv);
    expect(r.p95).toBeCloseTo(simulate(S).npv);
  });
  it('samples distributions with the right moments', () => {
    const r = rng(1);
    const tri = Array.from({ length: 40000 }, () => sample({ dist: 'triangular', low: 0, high: 10 }, 2, r));
    expect(tri.reduce((a, b) => a + b, 0) / tri.length).toBeCloseTo(4, 1);
    const nor = Array.from({ length: 40000 }, () => sample({ dist: 'normal', low: 0, high: 10 }, 5, r)).sort((a, b) => a - b);
    expect(percentile(nor, 0.05)).toBeCloseTo(0, 0);
    expect(percentile(nor, 0.95)).toBeCloseTo(10, 0);
  });
  it('orders tornado bars by swing, and every template runs', () => {
    const t = tornado({ ...S, churnDelta: -0.01 }, {});
    expect(t[0]!.swing).toBeGreaterThanOrEqual(t[1]!.swing);
    for (const x of SIM_TEMPLATES) expect(Number.isFinite(simulate({ ...S, ...x.patch }).npv)).toBe(true);
    expect(SIM_TEMPLATES).toHaveLength(15);
  });
});
