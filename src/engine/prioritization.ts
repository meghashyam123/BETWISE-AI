export interface Initiative {
  id: string;
  name: string;
  /** RICE */
  reach: number;
  impact: number;
  confidence: number;
  effort: number;
  /** ICE, 1-10 each */
  iceImpact: number;
  iceConfidence: number;
  iceEase: number;
  /** WSJF, relative 1-20 */
  businessValue: number;
  timeCriticality: number;
  riskReduction: number;
  jobSize: number;
  /** Cost of delay, money per week, and weeks of work */
  weeklyValue: number;
  weeks: number;
  value: number;
  strategic: number;
  moscow?: 'must' | 'should' | 'could' | 'wont';
  kano?: KanoCounts;
  dependsOn?: string[];
  custom?: Record<string, number>;
}
export type Framework = 'rice' | 'ice' | 'weighted' | 'valueEffort' | 'cod' | 'wsjf' | 'moscow' | 'kano';
export const FRAMEWORKS: { id: Framework; name: string; formula: string; explain: string; needs: string }[] = [
  { id: 'rice', name: 'RICE', formula: 'Reach × Impact × Confidence ÷ Effort', explain: 'Favours ideas that touch many customers for little work, discounted by how sure you are.', needs: 'Reach per quarter, impact 0.25 to 3, confidence 0 to 1, effort in person-months.' },
  { id: 'ice', name: 'ICE', formula: 'Impact × Confidence × Ease', explain: 'A fast gut-check for growth ideas. Subjective, so use it to triage, not to decide.', needs: 'Three 1 to 10 ratings.' },
  { id: 'weighted', name: 'Weighted scoring', formula: 'Σ (rating × weight) ÷ Σ weight', explain: 'Your own criteria and your own weights.', needs: 'A 1 to 10 rating per criterion.' },
  { id: 'valueEffort', name: 'Value vs effort', formula: 'Value ÷ Effort', explain: 'Splits ideas into quick wins, big bets, fill-ins and money pits.', needs: 'Value 1 to 10, effort in person-months.' },
  { id: 'cod', name: 'Cost of delay (CD3)', formula: 'Weekly value ÷ Weeks of work', explain: 'Orders work so the least value is lost while waiting.', needs: 'Money lost per week of delay and duration.' },
  { id: 'wsjf', name: 'WSJF', formula: '(Business value + Time criticality + Risk reduction) ÷ Job size', explain: 'SAFe variant of cost of delay with relative estimates.', needs: 'Relative sizes, usually Fibonacci 1 to 20.' },
  { id: 'moscow', name: 'MoSCoW', formula: 'Must → Should → Could → Won’t', explain: 'Agrees scope for a fixed deadline. It orders, it does not score.', needs: 'A category per initiative.' },
  { id: 'kano', name: 'Kano', formula: 'Most frequent answer pair in the Kano table', explain: 'Classifies features by how presence and absence feel to customers.', needs: 'Survey answers. Without them no class is shown.' },
];

export const rice = (reach: number, impact: number, confidence: number, effort: number): number | null =>
  effort > 0 && confidence >= 0 && confidence <= 1 && reach >= 0 && impact >= 0 ? (reach * impact * confidence) / effort : null;
export const ice = (i: number, c: number, e: number) => i * c * e;
export const wsjf = (bv: number, tc: number, rr: number, size: number) => (size > 0 ? (bv + tc + rr) / size : null);
export const cd3 = (weekly: number, weeks: number) => (weeks > 0 ? weekly / weeks : null);
export const weightedScore = (scores: Record<string, number>, weights: Record<string, number>) => {
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  return total > 0 ? Object.entries(weights).reduce((a, [k, w]) => a + (scores[k] ?? 0) * w, 0) / total : null;
};

export type KanoAnswer = 'like' | 'expect' | 'neutral' | 'tolerate' | 'dislike';
export type KanoClass = 'A' | 'O' | 'M' | 'I' | 'R' | 'Q';
export type KanoCounts = Record<KanoClass, number>;
export const KANO_NAMES: Record<KanoClass, string> = { A: 'Attractive', O: 'Performance', M: 'Must-be', I: 'Indifferent', R: 'Reverse', Q: 'Questionable' };
const KANO_TABLE: Record<KanoAnswer, KanoClass[]> = {
  //          dysfunctional: like expect neutral tolerate dislike
  like: ['Q', 'A', 'A', 'A', 'O'],
  expect: ['R', 'I', 'I', 'I', 'M'],
  neutral: ['R', 'I', 'I', 'I', 'M'],
  tolerate: ['R', 'I', 'I', 'I', 'M'],
  dislike: ['R', 'R', 'R', 'R', 'Q'],
};
const ANSWERS: KanoAnswer[] = ['like', 'expect', 'neutral', 'tolerate', 'dislike'];
export const kanoClassify = (functional: KanoAnswer, dysfunctional: KanoAnswer): KanoClass =>
  KANO_TABLE[functional][ANSWERS.indexOf(dysfunctional)]!;
/** Returns null below the minimum number of responses: Kano needs evidence. */
export function kanoResult(counts: KanoCounts | undefined, min = 10) {
  if (!counts) return null;
  const n = Object.values(counts).reduce((a, b) => a + b, 0);
  if (n < min) return null;
  const cls = (['M', 'O', 'A', 'I', 'R', 'Q'] as KanoClass[]).reduce((best, k) => (counts[k] > counts[best] ? k : best), 'M' as KanoClass);
  const d = counts.A + counts.O + counts.M + counts.I;
  return { cls, n, better: d ? (counts.A + counts.O) / d : 0, worse: d ? -(counts.O + counts.M) / d : 0 };
}

const MOSCOW_RANK = { must: 4, should: 3, could: 2, wont: 1 } as const;
const KANO_RANK: Record<KanoClass, number> = { M: 6, O: 5, A: 4, I: 3, R: 2, Q: 1 };
export function score(i: Initiative, f: Framework, weights: Record<string, number> = {}): number | null {
  switch (f) {
    case 'rice': return rice(i.reach, i.impact, i.confidence, i.effort);
    case 'ice': return ice(i.iceImpact, i.iceConfidence, i.iceEase);
    case 'wsjf': return wsjf(i.businessValue, i.timeCriticality, i.riskReduction, i.jobSize);
    case 'cod': return cd3(i.weeklyValue, i.weeks);
    case 'valueEffort': return i.effort > 0 ? i.value / i.effort : null;
    case 'weighted': return weightedScore(i.custom ?? {}, weights);
    case 'moscow': return i.moscow ? MOSCOW_RANK[i.moscow] : null;
    case 'kano': { const k = kanoResult(i.kano); return k ? KANO_RANK[k.cls] : null; }
  }
}
export function rank(items: Initiative[], f: Framework, weights?: Record<string, number>) {
  const scored = items.map((i) => ({ item: i, score: score(i, f, weights) }));
  scored.sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity));
  return scored.map((s, n) => ({ ...s, rank: s.score === null ? null : n + 1 }));
}
/** How far each item can move if effort and confidence estimates are off by +/- pct. RICE only. */
export function riceSensitivity(items: Initiative[], pct = 0.25) {
  const pos = (list: Initiative[], id: string) => rank(list, 'rice').findIndex((r) => r.item.id === id) + 1;
  return items.map((i) => {
    const change = (e: number, c: number) =>
      items.map((x) => (x.id === i.id ? { ...x, effort: x.effort * e, confidence: Math.min(1, x.confidence * c) } : x));
    return { id: i.id, now: pos(items, i.id), best: pos(change(1 - pct, 1 + pct), i.id), worst: pos(change(1 + pct, 1 - pct), i.id) };
  });
}
/** Items ranked above something they depend on, plus cycles. */
export function dependencyWarnings(order: Initiative[]): string[] {
  const idx = new Map(order.map((o, n) => [o.id, n]));
  const out: string[] = [];
  for (const i of order)
    for (const d of i.dependsOn ?? []) {
      const j = idx.get(d);
      if (j !== undefined && j > idx.get(i.id)!) out.push(`"${i.name}" is ranked above "${order[j]!.name}", which it depends on.`);
    }
  if (hasCycle(order)) out.push('Some dependencies form a loop, so no order can satisfy them all.');
  return out;
}
export function hasCycle(items: { id: string; dependsOn?: string[] }[]) {
  const state = new Map<string, 1 | 2>();
  const by = new Map(items.map((i) => [i.id, i]));
  const visit = (id: string): boolean => {
    if (state.get(id) === 1) return true;
    if (state.get(id) === 2) return false;
    state.set(id, 1);
    const loop = (by.get(id)?.dependsOn ?? []).some((d) => by.has(d) && visit(d));
    state.set(id, 2);
    return loop;
  };
  return items.some((i) => visit(i.id));
}
/** Greedy cut line in rank order. */
export function capacityPlan(order: Initiative[], capacityMonths: number) {
  let used = 0;
  return order.map((i) => {
    const fits = used + i.effort <= capacityMonths + 1e-9;
    if (fits) used += i.effort;
    return { id: i.id, fits, usedAfter: used };
  });
}
/** Spearman rank correlation between two frameworks over items both can score. */
export function agreement(items: Initiative[], a: Framework, b: Framework, w?: Record<string, number>): number | null {
  const both = items.filter((i) => score(i, a, w) !== null && score(i, b, w) !== null);
  if (both.length < 3) return null;
  const ranks = (f: Framework) => {
    const v = both.map((i) => score(i, f, w)!);
    return v.map((x) => v.filter((y) => y > x).length + (v.filter((y) => y === x).length + 1) / 2);
  };
  const ra = ranks(a), rb = ranks(b), m = (both.length + 1) / 2;
  let sab = 0, sa = 0, sb = 0;
  ra.forEach((x, i) => { sab += (x - m) * (rb[i]! - m); sa += (x - m) ** 2; sb += (rb[i]! - m) ** 2; });
  return sa && sb ? sab / Math.sqrt(sa * sb) : null;
}
export const newInitiative = (id: string, name: string): Initiative => ({
  id, name, reach: 1000, impact: 1, confidence: 0.5, effort: 1, iceImpact: 5, iceConfidence: 5, iceEase: 5, businessValue: 5, timeCriticality: 3,
  riskReduction: 2, jobSize: 5, weeklyValue: 1000, weeks: 4, value: 5, strategic: 5, custom: {}, dependsOn: [],
});
