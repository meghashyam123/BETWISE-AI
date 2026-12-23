import type { Decision, Outcome } from '@/db/types';
import { optionFinancials } from '@/engine/decision';
import { optionFor } from './decision';
import { pct, plural } from './utils';

/** How far actual landed from expected, as a share of the expected value. */
export const variance = (est: number | null, act: number | null) => (est !== null && act !== null && est !== 0 ? (act - est) / Math.abs(est) : null);
/** 1 means the forecast was exact, 0 means it was off by 100% or more. */
export const accuracy = (est: number | null, act: number | null) => { const v = variance(est, act); return v === null ? null : Math.max(0, 1 - Math.abs(v)); };
/** Share of the planned improvement that happened. Handles metrics where lower is better. */
export function achieved(m: Outcome['metrics'][number]): number | null {
  if (m.actual === null || m.target === null) return null;
  if (m.baseline === null || m.baseline === m.target) return m.target ? m.actual / m.target : null;
  return (m.actual - m.baseline) / (m.target - m.baseline);
}
export function newOutcome(d: Decision): Omit<Outcome, 'id' | 'wsId' | 'createdAt' | 'updatedAt'> {
  const o = optionFor(d, d.chosenOptionId);
  const f = o ? optionFinancials(o, d.constraints) : null;
  return { decisionId: d.id, metrics: d.expected.filter((e) => e.metric).map((e) => ({ ...e, actual: null })), estCost: Math.round(f?.investment ?? 0), actualCost: null, estWeeks: o?.financials.engineerWeeks ?? 0, actualWeeks: null, estValue: o?.financials.monthlyValue ?? 0, actualValue: null, customerFeedback: '', otherChanges: '', lessons: '' };
}
export type Next = 'expand' | 'iterate' | 'investigate' | 'rollback' | 'measure';
export function recommendNext(o: Outcome): { next: Next; why: string } {
  const a = o.metrics.map(achieved).filter((x): x is number => x !== null);
  if (!a.length) return { next: 'measure', why: 'No result has been recorded yet, so there is nothing to judge.' };
  const worst = Math.min(...a), avg = a.reduce((x, y) => x + y, 0) / a.length;
  if (worst < -0.1) return { next: 'rollback', why: 'At least one target metric got worse than where it started. Consider rolling back while you find out why.' };
  if (avg >= 0.9) return { next: 'expand', why: `On average ${pct(avg, 0)} of the planned improvement was reached.` };
  if (avg >= 0.4) return { next: 'iterate', why: `${pct(avg, 0)} of the planned improvement was reached. There is something here, but not all of it.` };
  return { next: 'investigate', why: `Only ${pct(avg, 0)} of the planned improvement was reached. Find out whether the problem, the solution or the measurement was wrong before building more.` };
}
export interface Pattern { id: string; title: string; detail: string; decisions: string[]; n: number; of: number }
/** Patterns need at least two decisions behind them. One case is an anecdote. */
export function patterns(decisions: Decision[], outcomes: Outcome[]): Pattern[] {
  const out: Pattern[] = [];
  const add = (id: string, title: string, detail: string, list: string[], of: number) => { if (list.length >= 2) out.push({ id, title, detail, decisions: list, n: list.length, of }); };
  const w = outcomes.filter((o) => o.actualWeeks !== null && o.estWeeks > 0);
  const late = w.filter((o) => o.actualWeeks! > o.estWeeks * 1.15);
  const avgLate = late.length ? late.reduce((a, o) => a + variance(o.estWeeks, o.actualWeeks)!, 0) / late.length : 0;
  add('effort', 'Effort is underestimated', `${plural(late.length, 'decision')} of ${w.length} took at least 15% longer than planned, by ${pct(avgLate, 0)} on average.`, late.map((o) => o.decisionId), w.length);
  const m = outcomes.map((o) => ({ o, a: o.metrics.map(achieved).filter((x): x is number => x !== null) })).filter((x) => x.a.length);
  const under = m.filter((x) => x.a.reduce((p, q) => p + q, 0) / x.a.length < 0.85);
  add('adoption', 'Results are overestimated', `${under.length} of ${m.length} measured decisions reached less than 85% of the planned improvement.`, under.map((x) => x.o.decisionId), m.length);
  const c = outcomes.filter((o) => o.actualCost !== null && o.estCost > 0);
  const over = c.filter((o) => o.actualCost! > o.estCost * 1.1);
  add('cost', 'Costs run over', `${over.length} of ${c.length} went more than 10% over the estimate.`, over.map((o) => o.decisionId), c.length);
  const v = outcomes.filter((o) => o.actualValue !== null && o.estValue > 0);
  const lowV = v.filter((o) => o.actualValue! < o.estValue * 0.85);
  add('value', 'Financial value falls short', `${lowV.length} of ${v.length} delivered less than 85% of the estimated value.`, lowV.map((o) => o.decisionId), v.length);
  const done = decisions.filter((d) => ['approved', 'rejected', 'measured'].includes(d.status));
  const unconf = done.filter((d) => d.assumptions.some((a) => a.status === 'proposed'));
  add('assumptions', 'Decisions are made on unconfirmed assumptions', `${unconf.length} of ${done.length} were settled while assumptions were still open.`, unconf.map((d) => d.id), done.length);
  const risky = outcomes.filter((o) => /capacity|scope|depend|delay|late|staff|hiring/i.test(o.lessons));
  add('delivery', 'Delivery risk keeps coming back', 'The written lessons mention capacity, scope, dependencies or delay.', risky.map((o) => o.decisionId), outcomes.length);
  return out;
}
export const LESSON_TAGS: [string, RegExp][] = [['Adoption', /adopt|usage|used|engag/i], ['Effort and delivery', /week|longer|delay|effort|capacity|scope/i], ['Onboarding', /onboard|setup|activation|first/i], ['Pricing', /pric|revenue|paid|discount/i], ['Research', /interview|research|assum|evidence/i], ['Quality', /bug|quality|reliab|support/i]];
export const tagLesson = (t: string) => LESSON_TAGS.filter(([, r]) => r.test(t)).map(([n]) => n);
