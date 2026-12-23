import * as jstatNs from 'jstat';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const jStat: any = (jstatNs as any).jStat ?? (jstatNs as any).default?.jStat ?? (jstatNs as any).default;

export const normCdf = (z: number): number => jStat.normal.cdf(z, 0, 1);
export const normInv = (p: number): number => jStat.normal.inv(p, 0, 1);

export interface SampleSizeInput {
  baseline: number;
  /** Relative minimum detectable effect, 0.1 = +10% relative. */
  mdeRelative: number;
  alpha: number;
  power: number;
  twoSided?: boolean;
  /** Treatment arms compared against control. Alpha is Bonferroni-adjusted across them. */
  comparisons?: number;
}
/** Per-arm sample size for a two-proportion z-test (unpooled variance under H1, pooled under H0). */
export function sampleSizePerArm({ baseline: p1, mdeRelative, alpha, power, twoSided = true, comparisons = 1 }: SampleSizeInput) {
  const p2 = p1 * (1 + mdeRelative);
  if (!(p1 > 0 && p1 < 1) || !(p2 > 0 && p2 < 1) || p1 === p2) return null;
  const a = alpha / Math.max(1, comparisons);
  const za = normInv(1 - a / (twoSided ? 2 : 1));
  const zb = normInv(power);
  const pbar = (p1 + p2) / 2;
  const n =
    Math.pow(za * Math.sqrt(2 * pbar * (1 - pbar)) + zb * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2)), 2) /
    Math.pow(p2 - p1, 2);
  return Math.ceil(n);
}

export interface ArmResult {
  users: number;
  conversions: number;
}
export function analyzeConversion(control: ArmResult, treatment: ArmResult, alpha = 0.05, comparisons = 1) {
  if (
    control.users <= 0 ||
    treatment.users <= 0 ||
    control.conversions > control.users ||
    treatment.conversions > treatment.users ||
    control.conversions < 0 ||
    treatment.conversions < 0
  )
    return null;
  const a = alpha / Math.max(1, comparisons);
  const p1 = control.conversions / control.users;
  const p2 = treatment.conversions / treatment.users;
  const diff = p2 - p1;
  const pooled = (control.conversions + treatment.conversions) / (control.users + treatment.users);
  const sePooled = Math.sqrt(pooled * (1 - pooled) * (1 / control.users + 1 / treatment.users));
  const se = Math.sqrt((p1 * (1 - p1)) / control.users + (p2 * (1 - p2)) / treatment.users);
  const z = sePooled > 0 ? diff / sePooled : 0;
  const pValue = 2 * (1 - normCdf(Math.abs(z)));
  const zc = normInv(1 - a / 2);
  return {
    controlRate: p1,
    treatmentRate: p2,
    absoluteLift: diff,
    relativeLift: p1 > 0 ? diff / p1 : null,
    z,
    pValue,
    ci: [diff - zc * se, diff + zc * se] as [number, number],
    significant: pValue < a,
    alphaUsed: a,
    /** Normal approximation needs at least ~10 successes and failures in every arm. */
    approximationValid: [control, treatment].every((x) => x.conversions >= 10 && x.users - x.conversions >= 10),
  };
}

/** Sample ratio mismatch: chi-square goodness of fit against the planned split. */
export function sampleRatioMismatch(users: number[], split: number[]) {
  const total = users.reduce((x, y) => x + y, 0);
  const s = split.reduce((x, y) => x + y, 0);
  if (total <= 0 || s <= 0) return null;
  const chi2 = users.reduce((acc, u, i) => {
    const e = (total * split[i]!) / s;
    return acc + (u - e) ** 2 / e;
  }, 0);
  const pValue = 1 - jStat.chisquare.cdf(chi2, users.length - 1);
  return { chi2, pValue, mismatch: pValue < 0.001 };
}

/** Wilson score interval for one proportion. */
export function wilson(successes: number, n: number, alpha = 0.05): [number, number] | null {
  if (n <= 0) return null;
  const z = normInv(1 - alpha / 2);
  const p = successes / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - h) / d), Math.min(1, (c + h) / d)];
}

export const durationDays = (perArm: number, arms: number, dailyEligible: number, allocation = 1) =>
  dailyEligible * allocation > 0 ? Math.ceil((perArm * arms) / (dailyEligible * allocation)) : null;
