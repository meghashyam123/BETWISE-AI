import { CRITERIA, DEFAULT_CONSTRAINTS, type OptionFinancials } from './decision';

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30 };
const NUM = `(\\d[\\d,.]*|${Object.keys(WORDS).join('|')}|a|an)`;
const toNum = (s: string) => (s === 'a' || s === 'an' ? 1 : (WORDS[s] ?? parseFloat(s.replace(/,/g, ''))));

export interface ParsedDecision {
  title: string;
  engineers?: number;
  weeks?: number;
  budget?: number;
  options: string[];
}
const VERBS = 'improve|build|introduce|launch|add|create|develop|redesign|rebuild|fix|expand|enter|raise|lower|increase|reduce|cut|hire|buy|adopt|migrate|focus|invest|offer|integrate|ship|start|switch|automate|simplify|invent|open|partner|acquire|replace|optimi[sz]e|remove|keep|maintain|do|use|outsource|prioriti[sz]e|move|personali[sz]e|refactor|modernize|consolidate|localize|support';

export function parseDecision(raw: string): ParsedDecision {
  const text = raw.replace(/\s+/g, ' ').trim();
  const t = text.toLowerCase();
  const eng = t.match(new RegExp(`\\b${NUM}[- ](?:available |full[- ]time |senior |junior )?(?:engineers?|developers?|devs?)\\b`));
  const dur = t.match(new RegExp(`\\b${NUM}[- ](weeks?|months?|quarters?|sprints?)\\b`));
  const money = t.match(/[$€£]\s?(\d[\d,.]*)\s?(k|m|thousand|million)?\b|\b(\d[\d,.]*)\s?(k|thousand|million)?\s?(?:dollars|usd|eur|budget)\b/);
  let budget: number | undefined;
  if (money) {
    const u = money[2] ?? money[4];
    budget = toNum(money[1] ?? money[3]!) * (u ? (/^m/.test(u) ? 1e6 : 1e3) : 1);
  }
  const mult: Record<string, number> = { week: 1, month: 4.33, quarter: 13, sprint: 2 };
  const weeks = dur ? Math.max(1, Math.round(toNum(dur[1]!) * mult[dur[2]!.replace(/s$/, '')]!)) : undefined;
  return { title: makeTitle(text), engineers: eng ? toNum(eng[1]!) : undefined, weeks, budget, options: extractOptions(text) };
}
function makeTitle(text: string) {
  const q = text.match(/[^.?!]*\?/)?.[0]?.trim() ?? text.split(/[.!]/)[0]!.trim();
  return q.length > 90 ? `${q.slice(0, 87).replace(/\s\S*$/, '')}…` : q;
}
export function extractOptions(text: string): string[] {
  const m =
    text.match(/\b(?:should|could|do|can)\s+(?:we|i|our team|they)\s+(?:first |next |now )?(.+?)(?:\?|$)/i) ??
    text.match(/\b(?:choose|decide|deciding|choosing|torn|pick)\s+between\s+(.+?)(?:[.?]|$)/i) ??
    text.match(/\b(?:options are|options:|either)\s*:?\s*(.+?)(?:[.?]|$)/i);
  if (!m) return [];
  const parts = m[1]!
    .split(/\s*[;,]\s*(?:or\s+|and\s+)?|\s+or\s+|\s+versus\s+|\s+vs\.?\s+/i)
    .flatMap((p) => p.split(new RegExp(`\\s+and\\s+(?=(?:${VERBS})\\b)`, 'i')))
    .map((p) => p.replace(/^(or|and|to|should we|either)\s+/i, '').replace(/\s+(first|next|now)$/i, '').trim())
    .filter((p) => p.length > 2 && !/^(what|why|how|when|not|no)$/i.test(p));
  if (text.match(/between/i) && parts.length === 1) parts.splice(0, 1, ...parts[0]!.split(/\s+and\s+/i));
  const seen = new Set<string>();
  return parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).filter((p) => !seen.has(p.toLowerCase()) && seen.add(p.toLowerCase())).slice(0, 9);
}

/* ---------- Starter profiles: rules of thumb, always labelled and always editable ---------- */
interface Archetype { id: string; name: string; test: RegExp; scores: string; engineerWeeks: number; note: string }
// Order of the digits: customerValue retention activation acquisition strategicFit revenue differentiation scalability sustainability
//                      opexBurden opportunityCost effort complexity timeToMarket dependencies deliveryRisk evidenceQuality reversibility (0 means 10)
const A: Archetype[] = [
  { id: 'baseline', name: 'Maintain current approach', test: /\b(maintain|keep|current|status quo|do nothing|stay)\b/i, scores: '3 3 3 3 4 3 2 5 4 2 6 1 1 1 1 1 5 10', engineerWeeks: 0, note: 'Costs nothing now, changes nothing now.' },
  { id: 'onboarding', name: 'Onboarding', test: /\b(onboard|activation|setup|first[- ]run|tutorial|sign[- ]?up flow)/i, scores: '8 7 9 4 7 6 4 7 7 2 4 4 3 4 3 3 5 8', engineerWeeks: 16, note: 'Usually contained work that helps new users most.' },
  { id: 'ai', name: 'AI feature', test: /\b(ai|assistant|copilot|chat ?bot|llm|machine learning|gpt|agent)\b/i, scores: '6 5 5 6 6 6 7 5 5 8 7 8 8 7 7 7 4 5', engineerWeeks: 28, note: 'Differentiating, but costly to run and uncertain to deliver.' },
  { id: 'referral', name: 'Referral or growth loop', test: /\b(referral|invite|viral|affiliate|growth loop)/i, scores: '4 3 3 8 5 6 3 7 5 4 4 4 3 4 3 4 4 8', engineerWeeks: 12, note: 'Adds demand, and depends on users already being happy.' },
  { id: 'pricing', name: 'Pricing or packaging', test: /\b(pric|plan|tier|subscription|freemium|discount|packag|monetiz)/i, scores: '5 5 4 7 5 6 3 6 5 4 5 3 3 3 4 5 4 3', engineerWeeks: 8, note: 'Little engineering, hard to undo with existing customers.' },
  { id: 'performance', name: 'Performance or reliability', test: /\b(performance|speed|reliab|latency|stability|bug|quality|tech(nical)? debt|refactor)/i, scores: '7 7 4 2 5 4 3 8 8 2 5 6 6 5 4 4 6 7', engineerWeeks: 20, note: 'Protects retention, rarely wins new customers.' },
  { id: 'mobile', name: 'Mobile app', test: /\b(mobile|ios|android|app store)/i, scores: '7 6 6 6 6 5 4 6 5 6 7 9 7 8 5 6 5 4', engineerWeeks: 40, note: 'Large surface to build and then maintain.' },
  { id: 'integration', name: 'Integrations', test: /\b(integrat|api|connector|slack|salesforce|zapier|sso)/i, scores: '7 7 5 5 6 6 4 5 5 5 5 5 5 5 8 5 6 6', engineerWeeks: 14, note: 'Sticky for customers, dependent on third parties.' },
  { id: 'checkout', name: 'Checkout or conversion', test: /\b(checkout|cart|conversion|payment|guest)/i, scores: '8 4 6 6 7 9 3 7 6 3 4 4 5 4 6 4 6 7', engineerWeeks: 12, note: 'Close to revenue and easy to measure.' },
  { id: 'market', name: 'New market', test: /\b(market|expand|international|locali[sz]|segment|enterprise|vertical)/i, scores: '5 3 3 9 6 8 5 6 6 8 8 7 6 9 7 8 3 3', engineerWeeks: 36, note: 'Large upside, slow and hard to reverse.' },
  { id: 'retention', name: 'Retention programme', test: /\b(retention|churn|engagement|re-?engage|notification|habit|win[- ]?back)/i, scores: '7 9 4 2 7 7 4 7 6 4 4 5 4 4 3 4 5 7', engineerWeeks: 15, note: 'Compounds over time if the cause of churn is known.' },
  { id: 'cost', name: 'Cost reduction', test: /\b(cost|infrastructure|cloud|inference|margin|cach|optimi[sz]e|distil|smaller model)/i, scores: '3 3 2 2 6 6 3 8 8 1 4 5 6 5 4 5 7 7', engineerWeeks: 14, note: 'Predictable financial return, little customer-visible change.' },
];
const KEYS = CRITERIA.map((c) => c.key);
const ORDER = ['customerValue', 'retention', 'activation', 'acquisition', 'strategicFit', 'revenue', 'differentiation', 'scalability', 'sustainability', 'opexBurden', 'opportunityCost', 'effort', 'complexity', 'timeToMarket', 'dependencies', 'deliveryRisk', 'evidenceQuality', 'reversibility'];
export interface StarterProfile { archetype: string | null; note: string; scores: Record<string, number>; financials: OptionFinancials }
export function starterProfile(name: string): StarterProfile {
  const a = A.find((x) => x.test.test(name));
  const vals = a ? a.scores.split(' ').map(Number) : null;
  const scores = Object.fromEntries(KEYS.map((k) => [k, vals ? vals[ORDER.indexOf(k)]! : 5]));
  return {
    archetype: a?.name ?? null,
    note: a?.note ?? 'No matching rule of thumb, so every criterion starts at a neutral 5.',
    scores,
    // Revenue effect is never guessed: it stays 0 until a person estimates it.
    financials: { engineerWeeks: a ? a.engineerWeeks : 16, upfrontCost: 0, monthlyOpex: 0, monthlyValue: 0, rampMonths: 3 },
  };
}

export interface Clarification { id: string; question: string; why: string; field: string }
/** The few unanswered questions most likely to change the ranking. */
export function clarifications(d: { engineers?: number; weeks?: number; budget?: number; objective?: string; customers?: string; evidence: number; options: number; hasValues: boolean }): Clarification[] {
  const q: Clarification[] = [];
  if (d.options < 2) q.push({ id: 'options', field: 'options', question: 'Which alternatives are you choosing between?', why: 'A decision needs at least two options to compare.' });
  if (!d.evidence) q.push({ id: 'evidence', field: 'evidence', question: 'What have customers actually said or done that supports this?', why: 'Without evidence the result stays inconclusive.' });
  if (!d.objective) q.push({ id: 'objective', field: 'objective', question: 'Which outcome matters most right now: growth, activation, retention, revenue or cost?', why: 'It sets the weights, which often decides the winner.' });
  if (!d.hasValues) q.push({ id: 'value', field: 'value', question: 'What monthly profit would each option add if it worked?', why: 'The financial view stays blank until you estimate it.' });
  if (!d.engineers || !d.weeks) q.push({ id: 'capacity', field: 'capacity', question: 'How many engineers are available, and for how many weeks?', why: 'Some options may not fit.' });
  if (!d.budget) q.push({ id: 'budget', field: 'budget', question: 'Is there a budget ceiling?', why: 'It rules options in or out.' });
  if (!d.customers) q.push({ id: 'customers', field: 'customers', question: 'Which customer segment is this for?', why: 'Value differs widely between segments.' });
  return q.slice(0, 4);
}
export const OBJECTIVES: Record<string, { label: string; boost: Record<string, number> }> = {
  balanced: { label: 'Balanced', boost: {} },
  growth: { label: 'Grow new customers', boost: { acquisition: 14, revenue: 10, differentiation: 8 } },
  activation: { label: 'Improve activation', boost: { activation: 16, customerValue: 12, timeToMarket: 7 } },
  retention: { label: 'Improve retention', boost: { retention: 16, customerValue: 13 } },
  revenue: { label: 'Increase revenue', boost: { revenue: 16, retention: 10, opexBurden: 6 } },
  efficiency: { label: 'Reduce cost', boost: { opexBurden: 14, effort: 10, scalability: 8, revenue: 5 } },
  speed: { label: 'Move fast', boost: { timeToMarket: 14, effort: 12, reversibility: 8, dependencies: 7 } },
};
export function weightsFor(objective: string): Record<string, number> {
  const w = Object.fromEntries(CRITERIA.map((c) => [c.key, c.weight]));
  return { ...w, ...(OBJECTIVES[objective]?.boost ?? {}) };
}
export const defaultConstraintsFrom = (p: ParsedDecision) => ({
  ...DEFAULT_CONSTRAINTS,
  ...(p.engineers !== undefined ? { engineers: p.engineers } : {}),
  ...(p.weeks !== undefined ? { weeks: p.weeks } : {}),
  ...(p.budget !== undefined ? { budget: p.budget } : {}),
});
