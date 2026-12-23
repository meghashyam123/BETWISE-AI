import { describe, expect, it } from 'vitest';
import { buildVsBuy, ltv, monthlyRate, npv, paybackMonths, roi, unitEconomics } from './finance';

describe('finance', () => {
  it('discounts cash flows', () => {
    expect(npv(0.1, [-100, 110])).toBeCloseTo(0, 10);
    expect(npv(0, [-100, 60, 60])).toBe(20);
  });
  it('converts annual to monthly rates by compounding', () => {
    expect(Math.pow(1 + monthlyRate(0.12), 12)).toBeCloseTo(1.12, 12);
  });
  it('interpolates payback and returns null when never recovered', () => {
    expect(paybackMonths([-100, 40, 40, 40])).toBeCloseTo(2.5);
    expect(paybackMonths([-100, 10, 10])).toBeNull();
    expect(paybackMonths([0, 10])).toBe(0);
  });
  it('computes LTV, ROI and guards division by zero', () => {
    expect(ltv(100, 0.8, 0.05)).toBeCloseTo(1600);
    expect(ltv(100, 0.8, 0)).toBeNull();
    expect(roi(150, 100)).toBeCloseTo(0.5);
    expect(roi(1, 0)).toBeNull();
  });
  it('derives unit economics', () => {
    const u = unitEconomics({ customers: 1000, arpu: 50, grossMargin: 0.8, monthlyChurn: 0.04, expansion: 0.01, cac: 400, newCustomers: 60 });
    expect(u.arr).toBe(600000);
    expect(u.ltvCac).toBeCloseTo(2.5);
    expect(u.cacPayback).toBeCloseTo(10);
    expect(u.netRevenueRetention).toBeCloseTo(0.97 ** 12);
    expect(u.netNewCustomers).toBeCloseTo(20);
  });
  it('finds the build versus buy crossover', () => {
    const b = buildVsBuy({ engineers: 2, weeks: 10, weeklyCost: 3000, maintenancePct: 0.2, buildInfraMonthly: 0, buyMonthly: 5000, buySetup: 0, integrationWeeks: 0, years: 3, discount: 0 });
    expect(b.buildUpfront).toBe(60000);
    expect(b.buildMonthly).toBe(1000);
    expect(b.crossover).toBeCloseTo(15);
    expect(b.buildTco).toBeCloseTo(96000);
    expect(b.buyTco).toBeCloseTo(180000);
  });
});
