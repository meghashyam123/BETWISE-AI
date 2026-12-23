import { describe, expect, it } from 'vitest';
import { analyzeConversion, durationDays, normInv, sampleRatioMismatch, sampleSizePerArm, wilson } from './stats';

describe('stats', () => {
  it('matches known normal quantiles', () => {
    expect(normInv(0.975)).toBeCloseTo(1.95996, 4);
  });
  it('matches the published two-proportion sample size for 10% to 12%', () => {
    // Standard reference value (Fleiss without continuity correction): 3,841 per arm.
    expect(sampleSizePerArm({ baseline: 0.1, mdeRelative: 0.2, alpha: 0.05, power: 0.8 })).toBe(3841);
  });
  it('needs more users for more comparisons and rejects impossible targets', () => {
    const one = sampleSizePerArm({ baseline: 0.1, mdeRelative: 0.2, alpha: 0.05, power: 0.8 })!;
    const three = sampleSizePerArm({ baseline: 0.1, mdeRelative: 0.2, alpha: 0.05, power: 0.8, comparisons: 3 })!;
    expect(three).toBeGreaterThan(one);
    expect(sampleSizePerArm({ baseline: 0.6, mdeRelative: 0.8, alpha: 0.05, power: 0.8 })).toBeNull();
    expect(sampleSizePerArm({ baseline: 0, mdeRelative: 0.1, alpha: 0.05, power: 0.8 })).toBeNull();
  });
  it('analyses a conversion test', () => {
    const r = analyzeConversion({ users: 1000, conversions: 100 }, { users: 1000, conversions: 130 })!;
    expect(r.z).toBeCloseTo(2.1027, 3);
    expect(r.pValue).toBeCloseTo(0.0355, 3);
    expect(r.significant).toBe(true);
    expect(r.relativeLift).toBeCloseTo(0.3);
    expect(r.ci[0]).toBeGreaterThan(0);
  });
  it('flags small samples and invalid input', () => {
    expect(analyzeConversion({ users: 20, conversions: 1 }, { users: 20, conversions: 3 })!.approximationValid).toBe(false);
    expect(analyzeConversion({ users: 10, conversions: 11 }, { users: 10, conversions: 1 })).toBeNull();
  });
  it('detects sample ratio mismatch', () => {
    expect(sampleRatioMismatch([5000, 5030], [1, 1])!.mismatch).toBe(false);
    expect(sampleRatioMismatch([5000, 5600], [1, 1])!.mismatch).toBe(true);
  });
  it('computes Wilson intervals and duration', () => {
    const [lo, hi] = wilson(50, 100)!;
    expect(lo).toBeCloseTo(0.4038, 3);
    expect(hi).toBeCloseTo(0.5962, 3);
    expect(durationDays(3841, 2, 500)).toBe(16);
    expect(durationDays(3841, 2, 0)).toBeNull();
  });
});
