/** Seeded PRNG (mulberry32) so every simulation can be reproduced from its seed. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Dist = 'fixed' | 'triangular' | 'uniform' | 'normal';
export interface Uncertainty {
  dist: Dist;
  low: number;
  high: number;
}
/** mode = the base value. For "normal", low/high are read as the 5th and 95th percentiles. */
export function sample(u: Uncertainty | undefined, mode: number, rand: () => number): number {
  if (!u || u.dist === 'fixed' || u.high <= u.low) return mode;
  const { low, high } = u;
  if (u.dist === 'uniform') return low + (high - low) * rand();
  if (u.dist === 'triangular') {
    const m = Math.min(high, Math.max(low, mode));
    const r = rand();
    const f = (m - low) / (high - low);
    return r < f ? low + Math.sqrt(r * (high - low) * (m - low)) : high - Math.sqrt((1 - r) * (high - low) * (high - m));
  }
  const z = Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  return (low + high) / 2 + (z * (high - low)) / (2 * 1.6448536);
}
export function percentile(sorted: number[] | Float64Array, p: number) {
  if (!sorted.length) return NaN;
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (i - lo);
}
