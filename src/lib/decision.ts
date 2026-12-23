import { analyzeDecision, CRITERIA, type DecisionAnalysis, type OptionInput } from '@/engine/decision';
import { defaultConstraintsFrom, parseDecision, starterProfile, weightsFor } from '@/engine/parse';
import { create, uid, update } from '@/db';
import type { Assumption, Decision, DecisionOption, Evidence, ExpectedOutcome } from '@/db/types';
import { money, num, pct } from './utils';

export function makeOption(name: string, patch: Partial<DecisionOption> = {}): DecisionOption {
  const p = starterProfile(name);
  return { id: uid(), name, description: '', isBaseline: false, scores: p.scores, provenance: Object.fromEntries(CRITERIA.map((c) => [c.key, { source: 'template' as const, accepted: false }])), financials: p.financials, ...patch };
}
export const baselineOption = () => makeOption('Maintain current approach', { isBaseline: true });
export type DecisionDraft = Omit<Decision, 'id' | 'wsId' | 'createdAt' | 'updatedAt'>;

export function draftFromText(text: string, objective = 'balanced'): DecisionDraft {
  const p = parseDecision(text);
  const named = p.options.map((o) => makeOption(o));
  const options = named.some((o) => /\b(maintain|keep|do nothing|status quo)\b/i.test(o.name)) ? named.map((o) => (/\b(maintain|keep|do nothing|status quo)\b/i.test(o.name) ? { ...o, isBaseline: true } : o)) : [...named, baselineOption()];
  const assumptions: Assumption[] = [];
  const add = (t: string, source: Assumption['source'] = 'template') => assumptions.push({ id: uid(), text: t, source, status: 'proposed' });
  add('The starting scores are rules of thumb for this kind of work, not facts about your product.');
  if (p.engineers !== undefined && p.weeks !== undefined) add(`All ${p.engineers} engineers are available for the full ${p.weeks} weeks, at 80% focus.`);
  else add('Capacity was not stated, so the plan assumes 4 engineers for 8 weeks.');
  if (p.budget === undefined) add('Budget was not stated, so the plan assumes 100,000.');
  add('An engineer-week costs 3,000 fully loaded.');
  return {
    title: p.title || 'Untitled decision', problem: text.trim(), context: '', product: '', customers: '', objective, constraintsText: '', metricsText: '', priorities: '', options, weights: weightsFor(objective), constraints: defaultConstraintsFrom(p),
    risk: 'medium', worst: 0.5, best: 1.5, assumptions, status: 'draft', version: 1, rationale: '', expected: [],
  };
}
export const reviewedShare = (d: Pick<Decision, 'options'>) => {
  const all = d.options.filter((o) => !o.isBaseline).flatMap((o) => CRITERIA.map((c) => o.provenance[c.key]));
  return all.length ? all.filter((p) => p?.accepted).length / all.length : 0;
};
export function analyze(d: DecisionDraft | Decision, evidence: Pick<Evidence, 'stance'>[]): DecisionAnalysis {
  return analyzeDecision({ options: d.options, weights: d.weights, constraints: d.constraints, risk: d.risk, reviewedShare: reviewedShare(d), evidenceCount: evidence.filter((e) => e.stance !== 'context').length, worstMultiplier: d.worst, bestMultiplier: d.best });
}
export const evidenceIds = (ev: Evidence[]) => ev.map((e, i) => ({ id: `E${i + 1}`, e }));

/** Compact, id-tagged text given to a model. Contains only what is in the workspace. */
export function decisionContext(d: Decision, a: DecisionAnalysis, ev: Evidence[]): string {
  const L: string[] = [];
  L.push(`DECISION: ${d.title}`, `PROBLEM: ${d.problem}`);
  for (const [k, v] of [['CONTEXT', d.context], ['PRODUCT', d.product], ['CUSTOMERS', d.customers], ['CURRENT METRICS', d.metricsText], ['CONSTRAINTS', d.constraintsText], ['PRIORITIES', d.priorities]] as const) if (v) L.push(`${k}: ${v}`);
  L.push(`OBJECTIVE: ${d.objective}. RISK TOLERANCE: ${d.risk}. CAPACITY: ${d.constraints.engineers} engineers x ${d.constraints.weeks} weeks. BUDGET: ${d.constraints.budget}.`);
  L.push(`CALCULATED VERDICT: ${a.verdict}. ${a.verdictReason}`, 'CALCULATED RANKING:');
  for (const r of a.ranked) {
    const top = [...r.contributions].sort((x, y) => y.points - x.points).slice(0, 3).map((c) => c.label).join(', ');
    L.push(`- ${r.name}: ${r.total.toFixed(1)}/100; strongest on ${top}; ${r.fin.hasEstimate ? `12-month-style NPV ${Math.round(r.fin.npv)}, investment ${Math.round(r.fin.investment)} (user estimates)` : `investment ${Math.round(r.fin.investment)}, no revenue estimate`}${r.feasible ? '' : `; NOT FEASIBLE: ${r.issues.join('; ')}`}`);
  }
  if (a.flips[0]) L.push(`NEAREST FLIP: ${a.flips.slice(0, 2).map(flipText).join(' ')}`);
  L.push('ASSUMPTIONS:', ...d.assumptions.filter((x) => x.status !== 'rejected').map((x) => `- (${x.status}) ${x.text}`));
  L.push('EVIDENCE:', ...(ev.length ? evidenceIds(ev).map(({ id, e }) => `[${id}] (${e.stance}, ${e.kind}, strength ${e.strength}/3, ${e.source}) ${e.text}`) : ['none']));
  return L.join('\n').slice(0, 11500);
}
export const flipText = (f: DecisionAnalysis['flips'][number]) =>
  f.kind === 'weight'
    ? `If the weight of ${f.label.toLowerCase()} moved from ${num(f.current)} to ${num(f.flipAt)}, "${f.toOption}" would lead.`
    : `If the leader's ${f.label.toLowerCase()} score moved from ${num(f.current)} to ${num(f.flipAt)}, "${f.toOption}" would lead.`;

export const VERDICT: Record<DecisionAnalysis['verdict'], { label: string; tone: 'ok' | 'warn' | 'bad' | 'neutral' }> = {
  recommended: { label: 'Recommended', tone: 'ok' }, leaning: { label: 'Leaning', tone: 'warn' }, 'too-close': { label: 'Too close to call', tone: 'warn' }, insufficient: { label: 'Not enough evidence', tone: 'neutral' },
};

/** Rules-based report content for when no AI has been run. Everything is derived from the user's inputs. */
export function rulesNarrative(d: DecisionDraft | Decision, a: DecisionAnalysis, ev: Evidence[]) {
  const w = a.winner;
  const r = a.runnerUp;
  if (!w) return null;
  const opt = d.options.find((o) => o.id === w.id)!;
  const best = [...w.contributions].sort((x, y) => y.points - x.points).slice(0, 3);
  const lost = [...w.contributions].map((c) => ({ ...c, gap: c.weightShare * 100 - c.points })).sort((x, y) => y.gap - x.gap).slice(0, 3);
  const vs = r ? w.contributions.map((c) => ({ label: c.label, diff: c.points - (r.contributions.find((x) => x.key === c.key)?.points ?? 0) })).sort((x, y) => y.diff - x.diff) : [];
  const low = CRITERIA.filter((c) => !opt.provenance[c.key]?.accepted).length;
  const against = ev.filter((e) => e.stance === 'contradicts');
  const why: string[] = [];
  if (against.length) why.push(`${against.length} piece${against.length > 1 ? 's' : ''} of evidence point${against.length > 1 ? '' : 's'} the other way, including: "${against[0]!.text}"`);
  if (a.flips[0]) why.push(flipText(a.flips[0]));
  if (low) why.push(`${low} of ${CRITERIA.length} scores for this option are unreviewed starting values.`);
  if (w.riskIndex > 0.55) why.push('It scores poorly on delivery risk, complexity or evidence, so the plan may slip.');
  if (!w.fin.hasEstimate) why.push('No financial value was estimated, so the ranking ignores money.');
  d.assumptions.filter((x) => x.status === 'proposed').slice(0, 2).forEach((x) => why.push(`It relies on an unconfirmed assumption: ${x.text}`));
  const missing: string[] = [];
  if (!ev.length) missing.push('Customer evidence for or against each alternative');
  if (!d.options.some((o) => o.financials.monthlyValue > 0)) missing.push('An estimate of monthly value for each alternative');
  if (!d.metricsText) missing.push('Current product metrics to use as a baseline');
  if (!d.customers) missing.push('The target customer segment');
  if (ev.length && !against.length) missing.push('Evidence against the leading option. Look for it on purpose.');
  if (!d.expected.length) missing.push('A measurable target, so the outcome can be checked later');
  const arche = starterProfile(w.name);
  const test = w.isBaseline
    ? ['Track the current metric for four more weeks to confirm that waiting is safe.', 'Interview five customers who left in the last quarter.']
    : [`Show a prototype of "${w.name}" to five target customers and watch where they hesitate.`, 'Release to a small share of users first and compare against a control group.', 'Ask customers who raised the problem what they do about it today.'];
  return {
    headline: a.verdict === 'insufficient' ? `There is not enough here to recommend an option yet. "${w.name}" leads the starting ranking.` : a.verdict === 'too-close' ? `"${w.name}" and "${r?.name}" are effectively tied.` : `"${w.name}" is the ${a.verdict === 'recommended' ? 'strongest' : 'leading'} option on your criteria.`,
    rationale: `${a.verdictReason} It earns most of its score from ${best.map((c) => c.label.toLowerCase()).join(', ')}.${vs[0] && r ? ` Compared with "${r.name}", the largest advantage is ${vs[0].label.toLowerCase()}.` : ''}`,
    tradeoffs: [...lost.map((c) => `Gives up ${num(c.gap)} points on ${c.label.toLowerCase()} (scored ${num(c.raw)} of 10).`), ...(vs.at(-1) && vs.at(-1)!.diff < 0 && r ? [`"${r.name}" is stronger on ${vs.at(-1)!.label.toLowerCase()}.`] : [])],
    whyWrong: why, missing, validation: test,
    mvp: w.isBaseline ? ['No build required. Set a review date.'] : ['The smallest version that one target segment can use end to end.', 'Instrumentation for the target metric before release.', 'A switch to turn it off.'],
    archetypeNote: arche.note,
    customerImpact: `Customer value ${num(opt.scores.customerValue)}, retention ${num(opt.scores.retention)}, activation ${num(opt.scores.activation)} out of 10${d.customers ? `, for ${d.customers}` : ''}.`,
    engineering: `${num(opt.financials.engineerWeeks)} engineer-weeks, about ${num(w.fin.deliveryWeeks)} weeks for this team, using ${pct(w.capacityUse, 0)} of capacity. Complexity ${num(opt.scores.complexity)} and delivery risk ${num(opt.scores.deliveryRisk)} out of 10.`,
    strategic: `Strategic alignment ${num(opt.scores.strategicFit)} of 10 against the objective "${d.objective}".`,
    opportunity: r ? `Choosing it means not doing "${r.name}"${r.fin.hasEstimate ? `, which was estimated at ${money(r.fin.npv)} net present value` : ''}.` : '',
    finance: w.fin.hasEstimate ? `Investment ${money(w.fin.investment)}, net present value ${money(w.fin.npv)} over ${d.constraints.horizonMonths} months, payback ${w.fin.payback === null ? 'not reached' : `${num(w.fin.payback)} months`}.` : `Investment ${money(w.fin.investment)}. No value estimate entered, so there is no return figure.`,
    changeIf: a.flips.slice(0, 3).map(flipText),
    plan: [
      ['Days 1 to 30', w.isBaseline ? 'Set the review date and the threshold that would reopen this decision.' : 'Confirm the riskiest assumption, agree the metric and baseline, build the first usable slice.'],
      ['Days 31 to 60', w.isBaseline ? 'Collect evidence on the alternatives.' : 'Release to a small group, compare with a control, fix what blocks them.'],
      ['Days 61 to 90', w.isBaseline ? 'Decide again with the new evidence.' : 'Expand or stop based on the target metric, then record the outcome.'],
    ] as [string, string][],
  };
}
export const defaultExpected = (): ExpectedOutcome => ({ metric: '', baseline: null, target: null, higherIsBetter: true });

export async function saveVersion(d: Decision, label: string) {
  await create('decisionVersions', d.wsId, { decisionId: d.id, version: d.version, label, snapshot: structuredClone(d) });
  await update('decisions', d.id, { version: d.version + 1 });
}
export async function duplicateDecision(d: Decision): Promise<string> {
  const { id: _i, wsId, createdAt: _c, updatedAt: _u, ...rest } = structuredClone(d);
  const id = await create('decisions', wsId, { ...rest, title: `${d.title} (copy)`, status: 'draft', version: 1, chosenOptionId: undefined, decidedAt: undefined, synthesis: undefined });
  const { db } = await import('@/db');
  for (const e of await db.t('evidence').where('decisionId').equals(d.id).toArray()) { const { id: _x, ...r } = e; await create('evidence', wsId, { ...r, decisionId: id }); }
  return id;
}
export const optionFor = (d: Decision, id?: string): OptionInput | undefined => d.options.find((o) => o.id === id);
