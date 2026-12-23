/** SYNTHETIC DATA. Every company, person, quote and number below is fictional and generated from a fixed seed. */
import { DEFAULT_CONSTRAINTS } from '@/engine/decision';
import { starterProfile, weightsFor } from '@/engine/parse';
import { newInitiative } from '@/engine/prioritization';
import { rng } from '@/engine/random';
import { DEFAULT_SIM } from '@/engine/simulation';
import { analyzeItem } from './feedback';
import { create, createWorkspace, db, deleteWorkspace, uid } from './index';
import type { Decision, DecisionOption, FeedbackItem, Theme } from './types';

const DAY = 864e5;
export interface ThemeSpec { label: string; weight: number; segs: string[]; trend: number; core: string[] }
export interface OptionSpec { name: string; desc: string; scores?: Record<string, number>; weeks: number; opex: number; value: number; upfront?: number; ramp?: number; baseline?: boolean }
export interface Scenario {
  id: string; company: string; blurb: string; product: string; customers: string; title: string; problem: string; objective: string; segments: { name: string; share: number; persona: string; goals: string; pains: string }[];
  engineers: number; weeks: number; budget: number; count: number; themes: ThemeSpec[]; options: OptionSpec[]; assumptions: string[]; metricsText: string;
  metrics: { name: string; unit: 'pct' | 'money' | 'num'; def: string; up: boolean; from: number; to: number; noise: number }[]; sim: object; simTemplate: string; uncertain: object;
}

const ORBIT: Scenario = {
  id: 'orbitflow', company: 'OrbitFlow', blurb: 'B2B workflow software. Activation is stuck and customers leave early.',
  product: 'OrbitFlow is workflow and project software for operations teams, sold per account with a monthly subscription.',
  customers: 'Small and mid-size operations teams, plus a few enterprise accounts',
  title: 'What should OrbitFlow build in the next eight weeks?',
  problem: 'Six percent of paying customers leave every month and only 42% of new signups reach their first automated workflow. The team can fund one initiative this cycle.',
  objective: 'retention',
  segments: [
    { name: 'Startup', share: 0.27, persona: 'Ops generalist', goals: 'Get a first workflow running the same day', pains: 'No time to learn a new tool' },
    { name: 'Small business', share: 0.38, persona: 'Operations manager', goals: 'Replace spreadsheets for the whole team', pains: 'Setup needs help the team does not have' },
    { name: 'Mid-market', share: 0.25, persona: 'Programme lead', goals: 'Standardise work across departments', pains: 'Reports and integrations fall short' },
    { name: 'Enterprise', share: 0.1, persona: 'IT administrator', goals: 'Roll out safely with SSO and audit logs', pains: 'Governance gaps slow procurement' },
  ],
  engineers: 4, weeks: 8, budget: 100000, count: 1200,
  themes: [
    { label: 'Onboarding and first setup', weight: 27, segs: ['Startup', 'Small business'], trend: 1.6, core: ['the setup wizard asks for things I do not understand yet', 'it took our team three days to get the first workflow running', 'onboarding was confusing and nobody finished the checklist', 'I was stuck on importing our spreadsheet during setup', 'the empty workspace after sign up gave us no idea where to start', 'inviting teammates during onboarding failed twice', 'the getting started tutorial is outdated and skips the hard part', 'new people on my team struggle with the first workflow every time'] },
    { label: 'Integrations', weight: 14, segs: ['Mid-market', 'Enterprise'], trend: 1, core: ['the Slack integration stops syncing without an error', 'we need a way to connect Salesforce without a developer', 'it would be great to have a two-way calendar sync', 'the API is missing webhooks for completed workflows', 'our integration with the accounting system broke after the update', 'please add support for single sign-on with our provider'] },
    { label: 'Performance', weight: 12, segs: ['Mid-market', 'Enterprise', 'Small business'], trend: 1.1, core: ['large boards are slow to load', 'the dashboard takes ten seconds to open in the morning', 'search is laggy once we have more than a thousand tasks', 'the app crashes when I open the timeline view', 'notifications arrive hours after the event'] },
    { label: 'Pricing and plans', weight: 11, segs: ['Startup', 'Small business'], trend: 1.2, core: ['the price is expensive for a team of four', 'we only use two features and cannot justify the plan', 'I wish there was a cheaper plan for small teams', 'the invoice changed and nobody explained why', 'per-account billing makes no sense for seasonal staff'] },
    { label: 'Reporting', weight: 11, segs: ['Mid-market', 'Enterprise'], trend: 0.9, core: ['reports cannot be exported with the filters applied', 'I need a way to schedule a weekly report to leadership', 'the charts are limited and I end up in a spreadsheet', 'custom fields are missing from the report builder', 'exporting to PDF breaks the layout'] },
    { label: 'Mobile', weight: 7, segs: ['Small business', 'Startup'], trend: 1, core: ['the mobile app is missing approvals', 'typing comments on the phone is clunky', 'offline mode would be nice to have for site visits', 'the mobile app logs me out every day'] },
    { label: 'AI requests', weight: 5, segs: ['Startup', 'Mid-market'], trend: 1.3, core: ['would love an assistant that drafts workflows from a description', 'an AI summary of what changed this week would be helpful', 'it would be nice if it suggested the next step for me'] },
    { label: 'Praise', weight: 13, segs: ['Startup', 'Small business', 'Mid-market', 'Enterprise'], trend: 1, core: ['once it was running the automation saved us hours every week', 'the support team was fast and helpful', 'I love how clean the workflow editor is', 'it is reliable and my team enjoys using it', 'approvals are smooth and easy now'] },
  ],
  options: [
    { name: 'Improve customer onboarding', desc: 'Guided setup, spreadsheet import that works, and starter workflows by role.', weeks: 20, opex: 500, value: 21000, scores: { customerValue: 9, retention: 8, activation: 9, evidenceQuality: 8, strategicFit: 9 } },
    { name: 'Build an AI assistant', desc: 'Drafts workflows from a plain-language description.', weeks: 25, opex: 6500, value: 19000, upfront: 10000, scores: { evidenceQuality: 4, activation: 6, customerValue: 6 } },
    { name: 'Launch a referral program', desc: 'Account credit for successful referrals.', weeks: 12, opex: 3000, value: 9000, scores: { evidenceQuality: 3, strategicFit: 5 } },
    { name: 'Introduce a cheaper plan', desc: 'A lower-priced plan for teams under five people.', weeks: 10, opex: 1500, value: 7000, scores: { evidenceQuality: 5, retention: 5 } },
    { name: 'Maintain the current product', desc: 'Keep fixing bugs, start nothing new.', weeks: 0, opex: 0, value: 0, baseline: true },
  ],
  assumptions: ['Customers who reach a first workflow in week one churn less than those who do not.', 'The four engineers can be fully assigned for eight weeks.', 'Spreadsheet import failures are a cause of drop-off, not a symptom of low intent.', 'Inference cost for an assistant stays under $0.02 per request.'],
  metricsText: '50,000 monthly active users across 3,472 paying accounts ($120 average monthly revenue, $5.0M ARR). 6% of paying accounts cancel each month. 42% of new signups run a workflow within 7 days (activation). 28% of new users are active on day 30.',
  metrics: [
    { name: 'Monthly recurring revenue', unit: 'money', def: 'Sum of active subscriptions at month end. Cohort: all paying accounts.', up: true, from: 388000, to: 416640, noise: 0.004 },
    { name: 'Paying accounts', unit: 'num', def: 'Accounts with an active paid subscription at month end.', up: true, from: 3230, to: 3472, noise: 0.004 },
    { name: 'Monthly active users', unit: 'num', def: 'Distinct users with at least one workflow action in the calendar month, across all accounts.', up: true, from: 45800, to: 50000, noise: 0.01 },
    { name: 'Monthly customer churn', unit: 'pct', def: 'Paying accounts that cancelled in the month divided by paying accounts at the start of it.', up: false, from: 0.052, to: 0.06, noise: 0.03 },
    { name: 'Activation rate', unit: 'pct', def: 'New signups that run a first workflow within 7 days. Cohort: signups in the month.', up: true, from: 0.45, to: 0.42, noise: 0.02 },
    { name: 'D30 retention', unit: 'pct', def: 'New users active on day 30 after signup. Cohort: users who joined in the month.', up: true, from: 0.31, to: 0.28, noise: 0.025 },
  ],
  sim: { customers: 3472, arpu: 120, churn: 0.06, expansion: 0.003, newCustomers: 225, cac: 640, grossMargin: 0.8, acquisitionLift: 0.05, churnDelta: -0.006, investment: 60000, monthlyCost: 500, delayMonths: 2, rampMonths: 4, horizon: 24, annualDiscount: 0.1 },
  simTemplate: 'retention', uncertain: { churnDelta: { dist: 'triangular', low: -0.012, high: 0 }, acquisitionLift: { dist: 'triangular', low: 0, high: 0.12 }, investment: { dist: 'triangular', low: 50000, high: 95000 } },
};
const LUMEN: Scenario = {
  id: 'lumen', company: 'Lumen Habits', blurb: 'Consumer subscription app. Users subscribe, then fade after week two.',
  product: 'A habit and sleep app sold as a $9 monthly subscription.', customers: 'Working adults building daily routines', title: 'How should Lumen Habits stop subscribers from drifting away?',
  problem: 'Most subscribers stop opening the app in the third week, and cancellations follow a month later.', objective: 'retention',
  segments: [{ name: 'New subscriber', share: 0.5, persona: 'Motivated starter', goals: 'Feel progress in the first week', pains: 'Loses the streak and gives up' }, { name: 'Long-term subscriber', share: 0.3, persona: 'Routine keeper', goals: 'Keep a stable routine', pains: 'Content feels repetitive' }, { name: 'Lapsed', share: 0.2, persona: 'Returner', goals: 'Start again without guilt', pains: 'Too many notifications' }],
  engineers: 3, weeks: 10, budget: 90000, count: 220,
  themes: [
    { label: 'Streaks and motivation', weight: 32, segs: ['New subscriber', 'Lapsed'], trend: 1.3, core: ['losing my streak after one missed day made me give up', 'I wish I could pause a streak when I travel', 'the app feels like a punishment when I miss a day', 'after two weeks there is no reason to come back'] },
    { label: 'Notifications', weight: 22, segs: ['Lapsed', 'New subscriber'], trend: 1.2, core: ['too many reminders and they are annoying', 'notifications arrive at the wrong time of day', 'I turned off reminders and then forgot the app'] },
    { label: 'Content variety', weight: 20, segs: ['Long-term subscriber'], trend: 1, core: ['the sleep stories are repetitive', 'please add new programmes every month', 'I finished everything and feel stuck'] },
    { label: 'Billing', weight: 12, segs: ['Lapsed'], trend: 1, core: ['cancelling was difficult and I asked for a refund', 'the price is expensive for how little I use it'] },
    { label: 'Praise', weight: 14, segs: ['Long-term subscriber'], trend: 1, core: ['I love the calm design', 'it helped me sleep better and I recommend it'] },
  ],
  options: [
    { name: 'Flexible streaks and pauses', desc: 'Miss a day without losing progress.', weeks: 12, opex: 300, value: 14000, scores: { customerValue: 8, retention: 9, evidenceQuality: 7 } },
    { name: 'Smarter reminder timing', desc: 'Learn when each person responds.', weeks: 9, opex: 600, value: 8000, scores: { retention: 7, evidenceQuality: 6 } },
    { name: 'Monthly new content', desc: 'Commission programmes every month.', weeks: 4, opex: 9000, value: 10000, upfront: 15000, scores: { retention: 6 } },
    { name: 'Maintain the current app', desc: 'No new work.', weeks: 0, opex: 0, value: 0, baseline: true },
  ],
  assumptions: ['Losing a streak causes disengagement rather than marking people who were leaving anyway.', 'Pauses will not reduce use among committed subscribers.'],
  metricsText: '38,000 subscribers at $9 a month. 9% monthly churn. 34% still active in week four.',
  metrics: [{ name: 'Subscribers', unit: 'num', def: 'Active paid subscriptions at month end.', up: true, from: 39800, to: 38000, noise: 0.005 }, { name: 'Monthly subscriber churn', unit: 'pct', def: 'Subscriptions cancelled in the month divided by subscriptions at its start.', up: false, from: 0.077, to: 0.09, noise: 0.02 }, { name: 'Week-four retention', unit: 'pct', def: 'New subscribers active in days 22 to 28.', up: true, from: 0.39, to: 0.34, noise: 0.02 }],
  sim: { customers: 38000, arpu: 9, churn: 0.09, expansion: 0, newCustomers: 3300, cac: 22, grossMargin: 0.75, churnDelta: -0.008, investment: 36000, monthlyCost: 300, delayMonths: 2, rampMonths: 3, horizon: 18, annualDiscount: 0.12 },
  simTemplate: 'retention', uncertain: { churnDelta: { dist: 'triangular', low: -0.016, high: 0 }, cac: { dist: 'uniform', low: 18, high: 30 } },
};
const NORTH: Scenario = {
  id: 'northcart', company: 'Northcart', blurb: 'E-commerce platform. Seven in ten carts are abandoned at checkout.',
  product: 'An online homeware store with its own checkout.', customers: 'Household shoppers, mostly on phones', title: 'What will reduce checkout abandonment at Northcart?',
  problem: 'About 70% of started checkouts are not completed. Shoppers mention forced accounts and shipping costs that appear late.', objective: 'revenue',
  segments: [{ name: 'First-time shopper', share: 0.55, persona: 'Browser on a phone', goals: 'Buy one item quickly', pains: 'Has to create an account' }, { name: 'Repeat shopper', share: 0.35, persona: 'Loyal buyer', goals: 'Reorder in seconds', pains: 'Re-enters card and address' }, { name: 'Trade buyer', share: 0.1, persona: 'Interior designer', goals: 'Order in bulk', pains: 'No invoice at checkout' }],
  engineers: 3, weeks: 6, budget: 70000, count: 220,
  themes: [
    { label: 'Shipping cost surprise', weight: 30, segs: ['First-time shopper'], trend: 1.3, core: ['shipping cost only appears at the last step', 'I abandoned the cart when delivery doubled the price', 'please show delivery cost on the product page'] },
    { label: 'Forced account', weight: 27, segs: ['First-time shopper'], trend: 1.1, core: ['I had to create an account just to buy a lamp', 'guest checkout is missing', 'the password rules are annoying on a phone'] },
    { label: 'Payment', weight: 20, segs: ['Repeat shopper', 'Trade buyer'], trend: 1.2, core: ['my card was declined with no error message', 'I wish checkout had a wallet button', 'payment failed twice and I gave up'] },
    { label: 'Delivery', weight: 10, segs: ['Repeat shopper'], trend: 1, core: ['delivery was slow and tracking was missing'] },
    { label: 'Praise', weight: 13, segs: ['Repeat shopper'], trend: 1, core: ['great products and fast delivery', 'I love the quality and easy returns'] },
  ],
  options: [
    { name: 'Guest checkout', desc: 'Buy without an account.', weeks: 7, opex: 200, value: 26000, scores: { customerValue: 9, evidenceQuality: 8, revenue: 9 } },
    { name: 'Show shipping cost early', desc: 'Estimate on product and cart pages.', weeks: 4, opex: 100, value: 18000, scores: { customerValue: 8, evidenceQuality: 8, effort: 2, complexity: 2, timeToMarket: 2 } },
    { name: 'One-tap wallet payments', desc: 'Add wallet buttons on phones.', weeks: 9, opex: 900, value: 20000, scores: { evidenceQuality: 6, dependencies: 7 } },
    { name: 'Keep the current checkout', desc: 'No change.', weeks: 0, opex: 0, value: 0, baseline: true },
  ],
  assumptions: ['Shoppers who leave at the shipping step would buy if the cost were visible earlier.', 'Fraud does not rise with guest checkout.'],
  metricsText: '92,000 checkouts started a month, 30% completed, $64 average order, 38% margin.',
  metrics: [{ name: 'Checkout completion', unit: 'pct', def: 'Orders placed divided by checkouts started.', up: true, from: 0.33, to: 0.3, noise: 0.02 }, { name: 'Checkouts started', unit: 'num', def: 'Sessions that open the checkout page.', up: true, from: 84000, to: 92000, noise: 0.02 }, { name: 'Average order value', unit: 'money', def: 'Revenue divided by orders.', up: true, from: 61, to: 64, noise: 0.01 }],
  sim: { customers: 27600, arpu: 64, churn: 0.6, expansion: 0, newCustomers: 16560, cac: 9, grossMargin: 0.38, acquisitionLift: 0.06, investment: 21000, monthlyCost: 200, delayMonths: 1, rampMonths: 2, horizon: 12, annualDiscount: 0.1 },
  simTemplate: 'acquisition', uncertain: { acquisitionLift: { dist: 'triangular', low: 0, high: 0.12 }, grossMargin: { dist: 'uniform', low: 0.34, high: 0.41 } },
};
const VERIDIAN: Scenario = {
  id: 'veridian', company: 'Veridian AI', blurb: 'Enterprise AI company. Usage is growing faster than margin.',
  product: 'A document analysis platform priced per seat, with unmetered AI requests.', customers: 'Legal and compliance teams in large companies', title: 'How should Veridian AI bring inference cost under control?',
  problem: 'Requests per account doubled in a year while price per seat stayed flat, so gross margin is falling each month.', objective: 'efficiency',
  segments: [{ name: 'Legal', share: 0.45, persona: 'Contracts counsel', goals: 'Review contracts faster', pains: 'Answers without sources' }, { name: 'Compliance', share: 0.35, persona: 'Compliance analyst', goals: 'Prove how an answer was reached', pains: 'Slow on large files' }, { name: 'Procurement', share: 0.2, persona: 'Vendor manager', goals: 'Predictable cost', pains: 'Worried about usage limits' }],
  engineers: 5, weeks: 10, budget: 180000, count: 220,
  themes: [
    { label: 'Latency on large files', weight: 28, segs: ['Compliance', 'Legal'], trend: 1.4, core: ['large contracts are slow to analyse', 'the analysis fails on files over 200 pages', 'answers are delayed in the afternoon'] },
    { label: 'Trust and sources', weight: 26, segs: ['Legal'], trend: 1, core: ['answers without a source are useless for legal work', 'one summary was wrong about a termination clause', 'please add page references to every answer'] },
    { label: 'Predictable pricing', weight: 24, segs: ['Procurement'], trend: 1.2, core: ['we need predictable cost and worry about usage limits', 'a surprise invoice would be a blocker for renewal', 'procurement will not approve metered pricing without a cap'] },
    { label: 'Praise', weight: 22, segs: ['Legal', 'Compliance'], trend: 1, core: ['review time is much faster and the team is happy', 'excellent accuracy on standard contracts'] },
  ],
  options: [
    { name: 'Route simple requests to a smaller model', desc: 'A classifier picks the cheapest model that meets quality.', weeks: 22, opex: 1500, value: 34000, scores: { evidenceQuality: 7, opexBurden: 2, customerValue: 5, strategicFit: 9, revenue: 8, scalability: 9 } },
    { name: 'Cache repeated analysis', desc: 'Reuse results for unchanged documents.', weeks: 12, opex: 800, value: 15000, scores: { evidenceQuality: 8, complexity: 4, customerValue: 6 } },
    { name: 'Introduce usage-based pricing', desc: 'Included allowance plus metered overage.', weeks: 9, opex: 2000, value: 28000, scores: { evidenceQuality: 5, retention: 3, customerValue: 2, reversibility: 2 } },
    { name: 'Maintain current approach', desc: 'Absorb the rising cost.', weeks: 0, opex: 0, value: 0, baseline: true, scores: { opexBurden: 9, opportunityCost: 9, sustainability: 2, strategicFit: 2, scalability: 2 } },
  ],
  assumptions: ['60% of requests can be served by a smaller model without a quality loss customers notice.', 'Customers accept a usage allowance if it covers normal months.'],
  metricsText: '140 accounts at $6,500 a month. 9,000 requests per account a month at $0.21 blended cost. Gross margin fell from 74% to 58%.',
  metrics: [{ name: 'Gross margin', unit: 'pct', def: 'Revenue minus hosting and inference, divided by revenue.', up: true, from: 0.74, to: 0.58, noise: 0.01 }, { name: 'Requests per account', unit: 'num', def: 'AI requests in the month divided by active accounts.', up: true, from: 4400, to: 9000, noise: 0.02 }, { name: 'Cost per request', unit: 'money', def: 'Inference spend divided by requests.', up: false, from: 0.22, to: 0.21, noise: 0.01 }],
  sim: { customers: 140, arpu: 6500, churn: 0.012, expansion: 0.004, newCustomers: 4, cac: 21000, grossMargin: 0.58, marginDelta: 0.06, investment: 66000, monthlyCost: 1500, delayMonths: 2, rampMonths: 3, horizon: 24, annualDiscount: 0.12 },
  simTemplate: 'ai', uncertain: { marginDelta: { dist: 'triangular', low: 0, high: 0.12 }, churnDelta: { dist: 'uniform', low: -0.002, high: 0.004 } },
};
export const SCENARIOS = [ORBIT, LUMEN, NORTH, VERIDIAN];

const OPEN = ['', '', '', 'Honestly, ', 'From our side, ', 'Second time I am writing about this: ', 'Quick note, ', 'After a month of use, ', 'Sharing feedback from the team: ', 'In last week’s review we agreed that '];
const TAIL = ['', '', '', '.', ' and it slows down the whole team', ', which is why two people went back to email', '. We would use it daily otherwise', '. This came up in our last three meetings', ', please look into it', '. Happy to join a call about it', '. It affects about a dozen people here', '. Not urgent but it adds up'];
const GOOD_TAIL = ['', '', '.', ' and it shows', '. Thank you', '. Keep going', ', and new hires say the same', '. We renewed because of it'];
const SOURCES = ['Support ticket', 'Survey', 'Interview', 'Review', 'Sales call'];

export function generateFeedback(s: Scenario, now = Date.now()): (Omit<FeedbackItem, 'id' | 'wsId' | 'createdAt' | 'updatedAt'> & { theme: string })[] {
  const rand = rng(s.id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const pick = <X,>(a: X[]) => a[Math.floor(rand() * a.length)]!;
  const total = s.themes.reduce((a, t) => a + t.weight, 0);
  return Array.from({ length: s.count }, () => {
    let r = rand() * total;
    const th = s.themes.find((t) => (r -= t.weight) <= 0) ?? s.themes[0]!;
    // trend > 1 skews dates towards the present
    const age = 360 * Math.pow(rand(), th.trend);
    const core = pick(th.core);
    const open = pick(OPEN);
    const text = `${open}${open ? core : core.charAt(0).toUpperCase() + core.slice(1)}${pick(th.label === 'Praise' ? GOOD_TAIL : TAIL)}`;
    const segment = rand() < 0.75 ? pick(th.segs) : pick(s.segments).name;
    return { text, theme: th.label, source: pick(SOURCES), segment, date: Math.round(now - age * DAY), ...analyzeItem(text) };
  });
}

const prov = (accepted: boolean) => Object.fromEntries(Object.keys(starterProfile('x').scores).map((k) => [k, { source: 'user' as const, accepted }]));
export function scenarioOptions(s: Scenario): DecisionOption[] {
  return s.options.map((o) => {
    const p = starterProfile(o.name);
    return { id: uid(), name: o.name, description: o.desc, isBaseline: o.baseline, scores: { ...p.scores, ...o.scores }, provenance: prov(true), financials: { engineerWeeks: o.weeks, upfrontCost: o.upfront ?? 0, monthlyOpex: o.opex, monthlyValue: o.value, rampMonths: o.ramp ?? 3 } };
  });
}
export const demoWorkspaces = () => db.workspaces.where('kind').equals('demo').toArray();

export async function loadScenario(id: string): Promise<string> {
  const s = SCENARIOS.find((x) => x.id === id) ?? ORBIT;
  const existing = (await demoWorkspaces()).find((w) => w.scenario === s.id);
  return existing ? existing.id : seedScenario(s);
}
export async function resetScenario(wsId: string): Promise<string> {
  const ws = await db.workspaces.get(wsId);
  if (ws?.kind !== 'demo') throw new Error('Only demo workspaces can be reset.');
  await deleteWorkspace(wsId);
  return seedScenario(SCENARIOS.find((x) => x.id === ws.scenario) ?? ORBIT);
}

async function seedScenario(s: Scenario): Promise<string> {
  const now = Date.now();
  const rand = rng(99);
  const ws = await createWorkspace({ name: `${s.company} (synthetic demo)`, kind: 'demo', scenario: s.id, profile: { role: 'Product Manager', industry: 'B2B SaaS', objective: s.objective } });
  const stamp = (ago = 0) => ({ id: uid(), wsId: ws, createdAt: now - ago * DAY, updatedAt: now - ago * DAY });

  const themes: Theme[] = s.themes.map((t) => ({ ...stamp(5), label: t.label, keywords: t.core[0]!.split(' ').filter((w) => w.length > 4).slice(0, 4), renamed: true }));
  const byLabel = new Map(themes.map((t) => [t.label, t.id]));
  const fb: FeedbackItem[] = generateFeedback(s, now).map(({ theme, ...f }) => ({ ...f, ...stamp(1), themeId: byLabel.get(theme) }));
  await db.t('themes').bulkAdd(themes);
  await db.t('feedback').bulkAdd(fb);
  await db.t('personas').bulkAdd(s.segments.map((g) => {
    const q = fb.find((f) => f.segment === g.name && f.sentiment === 'negative');
    return { ...stamp(20), name: g.persona, segment: g.name, role: g.persona, goals: g.goals, pains: g.pains, behaviours: `About ${Math.round(g.share * 100)}% of customers.`, quote: q?.text ?? '', quoteSourceId: q?.id, origin: 'user' as const };
  }));
  for (const m of s.metrics) {
    const id = await create('metrics', ws, { name: m.name, unit: m.unit, definition: m.def, higherIsBetter: m.up });
    await db.t('observations').bulkAdd(Array.from({ length: 12 }, (_, i) => {
      const base = m.from + ((m.to - m.from) * i) / 11;
      const v = i === 11 ? m.to : base * (1 + (rand() - 0.5) * 2 * m.noise);
      const d = new Date(now); d.setDate(1); d.setMonth(d.getMonth() - (11 - i));
      return { ...stamp(0), metricId: id, date: d.getTime(), value: m.unit === 'num' ? Math.round(v) : v, segment: 'All' };
    }));
  }
  const project = await create('projects', ws, { name: `${s.company} core`, description: s.product, status: 'active' });

  const options = scenarioOptions(s);
  const decision: Omit<Decision, keyof ReturnType<typeof stamp>> = {
    title: s.title, problem: s.problem, context: `${s.company} is a fictional company. ${s.blurb}`, product: s.product, customers: s.customers, objective: s.objective, constraintsText: 'One initiative this cycle. No new hires.', metricsText: s.metricsText, priorities: 'Protect existing revenue first.',
    projectId: project, options, weights: weightsFor(s.objective), constraints: { ...DEFAULT_CONSTRAINTS, engineers: s.engineers, weeks: s.weeks, budget: s.budget }, risk: 'medium', worst: 0.5, best: 1.5,
    assumptions: s.assumptions.map((text, i) => ({ id: uid(), text, source: 'user' as const, status: i === 0 ? ('accepted' as const) : ('proposed' as const) })), status: 'draft', version: 1, rationale: '',
    expected: [{ metric: s.metrics.at(-2)!.name, baseline: s.metrics.at(-2)!.to, target: +(s.metrics.at(-2)!.to * (s.metrics.at(-2)!.up ? 1.15 : 0.85)).toFixed(3), higherIsBetter: s.metrics.at(-2)!.up }],
  };
  const did = await create('decisions', ws, decision);
  const top = themes.filter((t) => t.label !== 'Praise').slice(0, 3);
  for (const [i, t] of top.entries()) {
    const items = fb.filter((f) => f.themeId === t.id);
    const neg = items.filter((f) => f.sentiment === 'negative');
    const oid = await create('opportunities', ws, {
      title: t.label, problem: `Customers report: "${(neg[0] ?? items[0]!).text}"`, segment: s.themes.find((x) => x.label === t.label)!.segs[0]!, outcome: s.objective === 'retention' ? 'Reduce monthly churn' : s.objective === 'revenue' ? 'Increase completed orders' : 'Protect gross margin',
      themeId: t.id, feedbackIds: items.slice(0, 25).map((x) => x.id), frequency: items.length, severity: Math.round((neg.length / items.length) * 9) + 1, reach: null, value: '', revenueAffected: null, alternatives: 'Spreadsheets, manual workarounds',
      solutions: [{ id: uid(), text: s.options[i]?.name ?? 'To explore', experiment: 'Prototype test with 6 customers' }], validation: 'Interview five affected customers, then test a prototype.', owner: ['Priya', 'Tomas', 'Lena'][i]!, status: (['validated', 'validating', 'new'] as const)[i]!,
    });
    if (i < 3) await create('evidence', ws, { decisionId: did, opportunityId: oid, optionId: options[Math.min(i, options.length - 2)]!.id, text: (neg[0] ?? items[0]!).text, kind: 'quote', stance: 'supports', strength: 2, source: `${(neg[0] ?? items[0]!).source}, ${(neg[0] ?? items[0]!).segment}`, sourceId: (neg[0] ?? items[0]!).id });
  }
  await create('evidence', ws, { decisionId: did, optionId: options[0]!.id, text: s.metricsText, kind: 'metric', stance: 'context', strength: 3, source: 'Product metrics (synthetic)' });
  await create('evidence', ws, { decisionId: did, optionId: options[0]!.id, text: 'Two of six interviewed customers said they would have left regardless of this change.', kind: 'research', stance: 'contradicts', strength: 1, source: 'Interview notes (synthetic)' });
  await create('simulations', ws, { name: `${s.options[0]!.name}: base case`, template: s.simTemplate, inputs: { ...DEFAULT_SIM, ...s.sim }, uncertain: s.uncertain, runs: 10000, decisionId: did });
  await create('priorityModels', ws, {
    name: 'Next cycle candidates', capacity: 8, manualOrder: [], overrides: [], criteria: [{ key: 'customer', label: 'Customer value', weight: 5 }, { key: 'strategy', label: 'Strategic fit', weight: 3 }, { key: 'ease', label: 'Ease', weight: 2 }],
    items: s.options.filter((o) => !o.baseline).map((o, i) => ({ ...newInitiative(uid(), o.name), reach: Math.round(s.count * (2.4 - i * 0.5)), impact: [2, 1, 1, 0.5][i]!, confidence: (o.scores?.evidenceQuality ?? 5) / 10, effort: +(o.weeks / 4.33).toFixed(1) || 1, value: [9, 6, 5, 5][i]!, strategic: [9, 6, 5, 4][i]!, iceImpact: [8, 7, 5, 5][i]!, iceConfidence: o.scores?.evidenceQuality ?? 5, iceEase: [6, 3, 7, 8][i]!, businessValue: [13, 8, 5, 5][i]!, timeCriticality: [8, 3, 2, 3][i]!, riskReduction: [5, 2, 1, 1][i]!, jobSize: [8, 13, 5, 3][i]!, weeklyValue: Math.round(o.value / 4.33), weeks: o.weeks / s.engineers || 1, moscow: (['must', 'could', 'could', 'should'] as const)[i], custom: { customer: [9, 6, 4, 5][i]!, strategy: [9, 6, 5, 4][i]!, ease: [6, 3, 7, 8][i]! } })),
  });
  if (s.id !== 'orbitflow') return ws;

  /* Extra history for the main scenario */
  const past = [
    { title: 'Rebuild search or add saved views?', opts: ['Rebuild search', 'Add saved views'], ago: 190, m: { metric: 'Weekly search users', baseline: 9000, target: 12500, actual: 10100 }, est: [16, 23, 48000, 71000, 9000, 4200], lesson: 'Adoption was lower than forecast. The estimate came from requests, not from usage data.' },
    { title: 'Which integration should ship first?', opts: ['Slack integration', 'Calendar sync'], ago: 130, m: { metric: 'Accounts with an integration', baseline: 610, target: 900, actual: 940 }, est: [12, 15, 36000, 45000, 6000, 6600], lesson: 'Demand was real. The vendor API added three unplanned weeks.' },
    { title: 'Automate trial emails or call new signups?', opts: ['Automated trial emails', 'Personal calls'], ago: 80, m: { metric: 'Trial to paid conversion', baseline: 0.11, target: 0.14, actual: 0.118 }, est: [6, 7, 18000, 21000, 5000, 1300], lesson: 'Emails were opened but did not fix the setup problem people had.' },
  ];
  for (const p of past) {
    const o = p.opts.map((name, i) => ({ id: uid(), name, description: '', scores: { ...starterProfile(name).scores, customerValue: 8 - i * 2 }, provenance: prov(true), financials: { engineerWeeks: p.est[0]! - i * 4, upfrontCost: 0, monthlyOpex: 200, monthlyValue: p.est[4]!, rampMonths: 2 } }));
    const at = now - p.ago * DAY;
    const id = await create('decisions', ws, { ...decision, title: p.title, problem: 'Earlier decision kept for the journal.', options: o, status: 'measured', chosenOptionId: o[0]!.id, decidedAt: at, createdAt: at - 10 * DAY, assumptions: [{ id: uid(), text: 'Requests from customers predict usage.', source: 'user', status: 'accepted' }], rationale: 'Highest weighted score at the time.', expected: [{ metric: p.m.metric, baseline: p.m.baseline, target: p.m.target, higherIsBetter: true }], analyzedAt: at });
    await create('outcomes', ws, { decisionId: id, metrics: [{ ...p.m, higherIsBetter: true }], estWeeks: p.est[0]!, actualWeeks: p.est[1]!, estCost: p.est[2]!, actualCost: p.est[3]!, estValue: p.est[4]!, actualValue: p.est[5]!, customerFeedback: '', otherChanges: '', lessons: p.lesson, measuredAt: at + 60 * DAY });
  }
  const road = [['Fix spreadsheet import', 'now', 'doing', -10, 18, 6, 0.4], ['Starter workflows by role', 'now', 'todo', 5, 40, 8, 0], ['Slack sync reliability', 'next', 'todo', 42, 70, 5, 0], ['Scheduled reports', 'next', 'todo', 60, 95, 7, 0], ['Mobile approvals', 'later', 'todo', 100, 150, 9, 0], ['Saved views', 'now', 'done', -90, -45, 6, 1]] as const;
  const ids = road.map(() => uid());
  for (const [i, r] of road.entries()) await create('roadmap', ws, { id: ids[i], title: r[0], type: 'initiative', lane: r[1], status: r[2], start: now + r[3] * DAY, end: now + r[4] * DAY, owner: ['Priya', 'Tomas', 'Lena'][i % 3]!, effort: r[5], progress: r[6], objective: i < 2 ? 'Raise activation' : 'Keep customers', keyResult: i < 2 ? 'Activation from 42% to 48%' : 'Churn from 6% to 5%', dependsOn: i === 1 ? [ids[0]!] : [], risk: (['medium', 'low', 'high', 'low', 'medium', 'low'] as const)[i]!, priority: i + 1, decisionId: i < 2 ? did : undefined, order: i });
  const exp = [
    { title: 'Shorter setup wizard', hyp: 'If setup asks for three fields instead of nine, more signups will run a first workflow.', arms: [2140, 899, 2163, 995], find: 'Activation rose. The gain cleared the practical threshold.' },
    { title: 'Annual discount banner', hyp: 'If the banner shows yearly savings, more trials will choose the annual plan.', arms: [1830, 128, 1811, 131], find: 'No detectable difference. The banner was rarely seen.' },
  ];
  for (const [i, e] of exp.entries()) await create('experiments', ws, { title: e.title, type: 'ab', hypothesis: e.hyp, audience: 'New signups', primaryMetric: i ? 'Annual plan share' : 'Activation within 7 days', secondaryMetrics: 'Time to first workflow', guardrails: 'Support tickets per signup', baseline: i ? 0.07 : 0.42, mde: i ? 0.3 : 0.1, alpha: 0.05, power: 0.8, dailyUsers: 150, minPractical: i ? 0.02 : 0.02, stopConditions: 'Stop if guardrail rises by more than 20%.', successCriteria: 'Significant and above the practical threshold.', status: 'completed', startedAt: now - (100 - i * 40) * DAY, endedAt: now - (72 - i * 40) * DAY, arms: [{ name: 'Control', users: e.arms[0]!, conversions: e.arms[1]! }, { name: 'Treatment', users: e.arms[2]!, conversions: e.arms[3]! }], peeks: 0, findings: e.find, notes: '' });
  const comp = [
    { name: 'TaskHarbor', positioning: 'Simple boards for small teams', price: 60, x: 25, y: 35, f: ['yes', 'yes', 'partial', 'no', 'no'] },
    { name: 'Gridline', positioning: 'Enterprise process control', price: 310, x: 85, y: 70, f: ['partial', 'yes', 'yes', 'yes', 'partial'] },
    { name: 'Loopwise', positioning: 'Automation for technical teams', price: 140, x: 60, y: 85, f: ['no', 'yes', 'yes', 'partial', 'yes'] },
  ] as const;
  const FE = ['Guided onboarding', 'Integrations', 'Workflow automation', 'SSO and audit log', 'AI assistant'];
  await create('competitors', ws, { name: 'OrbitFlow (us)', website: '', positioning: 'Automation for operations teams', price: 120, priceNote: 'per account a month', strengths: 'Clean editor', weaknesses: 'Setup is hard', x: 50, y: 60, features: Object.fromEntries(FE.map((f, i) => [f, (['no', 'partial', 'yes', 'partial', 'no'] as const)[i]!])) });
  for (const c of comp) {
    const id = await create('competitors', ws, { name: c.name, website: '', positioning: c.positioning, price: c.price, priceNote: 'per account a month, fictional', strengths: 'Fictional competitor', weaknesses: '', x: c.x, y: c.y, features: Object.fromEntries(FE.map((f, i) => [f, c.f[i]!])) });
    await create('insights', ws, { competitorId: id, claim: `${c.name} leads its messaging with "${c.positioning.toLowerCase()}".`, kind: 'interpretation', url: '', retrievedAt: now - 12 * DAY });
  }
  await create('prds', ws, { title: 'PRD: Spreadsheet import (sample)', origin: 'user', version: 1, trace: [], html: '<h1>Spreadsheet import</h1><p><strong>Synthetic sample document.</strong></p><h2>Problem</h2><p>New accounts get stuck importing their existing spreadsheet, so they never see a working workflow.</p><h2>Goals</h2><ul><li>Import succeeds on the first attempt for common spreadsheet layouts.</li></ul><h2>Non-goals</h2><ul><li>Two-way sync with spreadsheets.</li></ul><h2>Acceptance criteria</h2><ul><li>Given a CSV with a header row, when I upload it, then I see a preview with suggested column matches.</li></ul>' });
  await create('launches', ws, { title: 'Guided setup beta', date: now + 45 * DAY, decisionId: did, fields: { icp: 'Operations managers in teams of 5 to 50', positioning: 'The workflow tool your team finishes setting up' }, checklist: ['Pick 20 beta accounts', 'Write the in-app guide', 'Brief support', 'Agree rollback steps'].map((text, i) => ({ id: uid(), text, phase: i < 2 ? 'Beta' : 'Launch', done: i === 0, owner: '' })) });
  return ws;
}
