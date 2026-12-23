import { ROLES, type BoardSummary, type Panel, type RoleId } from '@shared/ai';
import { CRITERIA, criterion, scoreOption, type DecisionAnalysis } from '@/engine/decision';
import type { Decision, Evidence } from '@/db/types';
import { evidenceIds, flipText, reviewedShare } from './decision';
import { money, num, pct } from './utils';

/** What each perspective weighs. The rules engine re-scores every option with only these criteria. */
export const LENS: Record<RoleId, Record<string, number>> = {
  ceo: { strategicFit: 10, differentiation: 8, revenue: 7, sustainability: 6, opportunityCost: 5 },
  cfo: { revenue: 10, opexBurden: 9, effort: 7, deliveryRisk: 5, reversibility: 5 },
  cto: { complexity: 10, dependencies: 8, deliveryRisk: 8, scalability: 7, effort: 5 },
  cpo: { customerValue: 10, strategicFit: 8, retention: 8, evidenceQuality: 6 },
  growth: { acquisition: 10, activation: 9, retention: 7, timeToMarket: 5 },
  ux: { customerValue: 9, activation: 9, evidenceQuality: 8 },
  data: { evidenceQuality: 10, reversibility: 7, deliveryRisk: 5 },
  marketing: { acquisition: 9, differentiation: 9, timeToMarket: 6, customerValue: 5 },
  success: { retention: 10, activation: 8, opexBurden: 6, customerValue: 6 },
  devil: { evidenceQuality: 10, opportunityCost: 8, deliveryRisk: 8, reversibility: 8 },
};
export interface LensRank { role: RoleId; ranked: { id: string; name: string; score: number; feasible: boolean }[]; margin: number }
export function lensRank(d: Decision, role: RoleId): LensRank {
  const ranked = d.options.map((o) => { const r = scoreOption(o, LENS[role], d.constraints, 'high'); return { id: o.id, name: o.name, score: r.total, feasible: r.feasible }; }).sort((a, b) => Number(b.feasible) - Number(a.feasible) || b.score - a.score);
  return { role, ranked, margin: ranked.length > 1 ? ranked[0]!.score - ranked[1]!.score : 0 };
}
const lc = (k: string) => criterion(k).label.toLowerCase();

export function rulesPanel(d: Decision, a: DecisionAnalysis, ev: Evidence[], role: RoleId): Panel {
  const lens = lensRank(d, role);
  const pick = lens.ranked[0]!;
  const lead = a.winner!;
  const po = d.options.find((o) => o.id === pick.id)!;
  const lo = d.options.find((o) => o.id === lead.id)!;
  const agrees = pick.id === lead.id;
  const leadScore = lens.ranked.find((r) => r.id === lead.id)!.score;
  const keys = Object.keys(LENS[role]);
  const util = (o: typeof po, k: string) => (criterion(k).direction === 'benefit' ? o.scores[k]! : 11 - o.scores[k]!);
  const strong = [...keys].sort((x, y) => util(po, y) - util(po, x)).slice(0, 2);
  const weak = [...keys].sort((x, y) => util(lo, x) - util(lo, y)).filter((k) => util(lo, k) <= 6).slice(0, 2);
  const f = lead.fin;
  const ids = evidenceIds(ev);
  const linked = ids.filter((x) => x.e.optionId === pick.id || !x.e.optionId).map((x) => x.id);
  const against = ids.filter((x) => x.e.stance === 'contradicts');
  const quotes = ev.filter((e) => e.kind === 'quote').length;
  const unreviewed = CRITERIA.filter((c) => keys.includes(c.key) && !lo.provenance[c.key]?.accepted);

  const obs: string[] = [`On this perspective's criteria, "${pick.name}" scores ${num(pick.score, 0)} of 100${lens.ranked[1] ? `, ahead of "${lens.ranked[1].name}" at ${num(lens.ranked[1].score, 0)}` : ''}.`, `Its strongest points here are ${strong.map((k) => `${lc(k)} (${num(po.scores[k])} of 10)`).join(' and ')}.`];
  const con = weak.map((k) => `"${lead.name}" is weak on ${lc(k)}: ${num(lo.scores[k])} of 10${criterion(k).direction === 'cost' ? ', where lower is better' : ''}.`);
  const q: string[] = [], risk: string[] = [], change: string[] = [];
  switch (role) {
    case 'cfo':
      obs.push(f.hasEstimate ? `The leading option returns ${money(f.npv)} net present value on ${money(f.investment)} of investment, with payback ${f.payback === null ? 'not reached in the period' : `after ${num(f.payback)} months`}.` : `The leading option costs ${money(f.investment)}, with no value estimate to set against it.`);
      q.push(f.hasEstimate ? 'Who owns the monthly value estimate, and what is it based on?' : 'What monthly profit would make this worthwhile?');
      { const s = a.scenarios.find((x) => x.id === lead.id)!; if (f.hasEstimate && s.worst < 0) risk.push(`In the worst case it loses ${money(Math.abs(s.worst))}.`); }
      change.push(f.hasEstimate ? 'A tested value estimate below the break-even level.' : 'A value estimate with a named source.');
      break;
    case 'cto':
      obs.push(`It uses ${pct(lead.capacityUse, 0)} of the team's available capacity.`);
      if ((lead.capacityUse ?? 0) > 0.85) risk.push('There is almost no slack, so any surprise becomes a delay.');
      q.push('Which part has the team never built before?'); change.push('A one-week technical spike that resolves the biggest unknown.');
      break;
    case 'data':
      obs.push(`${ev.length} pieces of evidence are attached, ${against.length} of them contradicting. ${pct(reviewedShare(d), 0)} of scores have been reviewed.`);
      if (!d.expected.length) risk.push('No target metric is set, so success could be claimed after the fact.');
      q.push('What result would prove this wrong?'); change.push('A controlled test with enough users to detect the expected effect.');
      break;
    case 'devil':
      if (against[0]) con.unshift(`Contradicting evidence exists [${against[0].id}]: "${against[0].e.text}"`);
      else risk.push('Nobody has recorded evidence against this. That usually means nobody has looked.');
      if (a.flips[0]) obs.push(flipText(a.flips[0]));
      { const as = d.assumptions.find((x) => x.status === 'proposed'); if (as) risk.push(`An unconfirmed assumption carries weight: ${as.text}`); }
      q.push('If this fails in six months, what will the reason have been?'); change.push('Evidence gathered specifically to disprove the leading option.');
      break;
    case 'ux':
      obs.push(quotes ? `${quotes} customer quotes are attached.` : 'No customer quotes are attached.');
      q.push('Where exactly do people get stuck today?'); change.push('Watching five target customers attempt the task.');
      break;
    case 'growth': q.push('Which step of the funnel loses the most people right now?'); change.push('Funnel data showing the constraint is somewhere else.'); break;
    case 'marketing': q.push(d.customers ? `Can the benefit to ${d.customers} be said in one sentence?` : 'Which segment is this for? None is recorded.'); change.push('Message tests showing that target customers do not care.'); break;
    case 'success': q.push('Does this lower or raise the number of support contacts?'); change.push('Churn interviews that point to another cause.'); break;
    case 'ceo': q.push('Would we still choose this if a competitor shipped it first?'); change.push('A shift in company objective, which would change the weights.'); break;
    case 'cpo': q.push('Which customer problem does this remove completely?'); change.push('Stronger evidence for a problem that affects more customers.'); break;
  }
  if (unreviewed.length) risk.push(`${unreviewed.length} scores this perspective depends on are unreviewed starting values.`);
  if (!lead.feasible) risk.push(lead.issues.join('. '));
  const n = linked.length;
  return {
    role, stance: agrees ? (con.length || risk.length > 1 ? 'caution' : 'support') : leadScore < pick.score - 8 ? 'oppose' : 'caution', option: pick.name, observations: obs.slice(0, 4), concerns: con, questions: q, risks: risk,
    recommendation: agrees ? `Go ahead with "${lead.name}"${con.length ? ', and address the weak points first' : ''}.` : `Prefer "${pick.name}" over "${lead.name}" (${num(pick.score, 0)} against ${num(leadScore, 0)} on these criteria).`,
    evidenceQuality: n >= 4 && !unreviewed.length ? 'strong' : n >= 2 ? 'mixed' : 'weak', wouldChange: change, evidence: linked.slice(0, 5),
  };
}
export function rulesSummary(a: DecisionAnalysis, panels: Panel[]): BoardSummary {
  const lead = a.winner!.name;
  const groups = new Map<string, Panel[]>();
  panels.forEach((p) => groups.set(p.option, [...(groups.get(p.option) ?? []), p]));
  const names = (ps: Panel[]) => ps.map((p) => ROLES[p.role].name).join(', ');
  const top = [...groups].sort((x, y) => y[1].length - x[1].length);
  const dis = top.length > 1 ? top.map(([o, ps]) => `${names(ps)} ${ps.length > 1 ? 'prefer' : 'prefers'} "${o}".`) : [];
  return {
    consensus: top.length === 1 ? `All ${panels.length} perspectives rank "${lead}" first on their own criteria. They share the same scores, so this is not independent confirmation.` : `${top[0]![1].length} of ${panels.length} perspectives rank "${top[0]![0]}" first. The rest weigh different criteria and reach a different answer.`,
    disagreements: dis, unresolved: [...new Set(panels.flatMap((p) => p.questions))].slice(0, 5),
    critique: [...new Set(panels.flatMap((p) => p.risks))].slice(0, 4),
  };
}

/** Answers follow-up questions from the scores themselves. */
export function rulesFollowup(d: Decision, a: DecisionAnalysis, panels: Panel[], question: string): string {
  const t = question.toLowerCase();
  const hit = (Object.keys(ROLES) as RoleId[]).filter((r) => t.includes(ROLES[r].name.toLowerCase()) || new RegExp(`\\b${r}\\b`).test(t) || (r === 'devil' && /devil|strongest argument/.test(t)));
  const by = (r: RoleId) => panels.find((p) => p.role === r) ?? rulesPanel(d, a, [], r);
  if (hit.length >= 2 && /(disagree|differ|versus|vs|agree|why)/.test(t)) {
    const [x, y] = [lensRank(d, hit[0]!), lensRank(d, hit[1]!)];
    const [px, py] = [x.ranked[0]!, y.ranked[0]!];
    const [nx, ny] = [ROLES[hit[0]!].name, ROLES[hit[1]!].name];
    if (px.id === py.id) return `They agree. Both the ${nx} and the ${ny} rank "${px.name}" first (${num(px.score, 0)} and ${num(py.score, 0)} of 100 on their own criteria).`;
    const ox = d.options.find((o) => o.id === px.id)!, oy = d.options.find((o) => o.id === py.id)!;
    const gap = (role: RoleId, me: typeof ox, other: typeof ox) => Object.keys(LENS[role]).map((k) => ({ k, g: (criterion(k).direction === 'benefit' ? 1 : -1) * (me.scores[k]! - other.scores[k]!) * LENS[role][k]! })).sort((m, n) => n.g - m.g)[0]!;
    const gx = gap(hit[0]!, ox, oy), gy = gap(hit[1]!, oy, ox);
    return `The ${nx} prefers "${px.name}" mainly because of ${lc(gx.k)} (${num(ox.scores[gx.k])} against ${num(oy.scores[gx.k])}). The ${ny} prefers "${py.name}" mainly because of ${lc(gy.k)} (${num(oy.scores[gy.k])} against ${num(ox.scores[gy.k])}). They read the same scores but weigh different things.`;
  }
  if (/change|evidence|convince/.test(t) && hit[0]) { const p = by(hit[0]); return `For the ${ROLES[hit[0]].name}: ${p.wouldChange.join(' ')} ${a.flips[0] ? flipText(a.flips[0]) : ''}`; }
  if (/(reduce|lower|cut).*(cost|effort)|cheaper/.test(t)) {
    const w = a.winner!; const o = d.options.find((x) => x.id === w.id)!;
    const cheaper = a.results.filter((r) => r.fin.investment < w.fin.investment && !r.isBaseline).sort((x, y) => y.total - x.total)[0];
    return `"${w.name}" costs ${money(w.fin.investment)}, of which ${money(o.financials.engineerWeeks * d.constraints.weeklyCost)} is engineering time. Cutting scope by a quarter saves ${money(o.financials.engineerWeeks * d.constraints.weeklyCost * 0.25)}. ${cheaper ? `The best cheaper option is "${cheaper.name}" at ${money(cheaper.fin.investment)}, ${num(w.total - cheaper.total)} points behind.` : 'No cheaper alternative is listed.'}`;
  }
  if (/risk|ignor|blind/.test(t)) return `The risks raised most: ${[...new Set(panels.flatMap((p) => p.risks))].slice(0, 4).join(' ') || 'none were recorded.'}`;
  if (/against|argument|wrong|fail/.test(t)) { const p = by('devil'); return [...p.concerns, ...p.risks].slice(0, 3).join(' ') || 'No strong counter-argument appears in the recorded inputs. Try adding contradicting evidence.'; }
  if (hit[0]) { const p = by(hit[0]); return `${ROLES[hit[0]].name}: ${p.recommendation} ${p.concerns[0] ?? ''}`; }
  return 'The rules-based mode can compare two perspectives, explain what would change one, list risks, argue against the leader, or suggest ways to cut cost. Free-form questions need cloud or local AI.';
}
