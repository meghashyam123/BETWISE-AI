import { TOOLS } from '@/tools/defs';
import { POSTS } from './posts';
export interface Meta { path: string; title: string; description: string; noindex?: boolean }
const B = 'Betwise AI';
const PAGES: [string, string, string][] = [
  ['/', `${B} | Make better product decisions before you build`, 'Compare what to build next with a transparent score, simulated stakeholder review, customer feedback analysis and financial scenarios. Free, no account needed.'],
  ['/product', `Product | ${B}`, 'One workspace from customer signal to measured result: discover problems, compare options, plan the work and check what happened.'],
  ['/features', `Features | ${B}`, 'Decision scoring, a simulated boardroom, Monte Carlo scenarios, feedback analysis, PRDs, roadmaps, experiments and impact tracking.'],
  ['/how-it-works', `How it works | ${B}`, 'How Betwise turns a messy question into a ranked comparison, and exactly how each number is calculated.'],
  ['/playground', `Interactive playground | ${B}`, 'Try the decision scoring, stakeholder review, feedback grouping and simulator in your browser. No account.'],
  ['/use-cases', `Use cases | ${B}`, 'How product managers, founders, growth teams, designers, engineers and analysts use Betwise.'],
  ['/tools', `20 free product management tools | ${B}`, 'RICE, A/B test sample size, SaaS ROI, unit economics, PRDs, user stories, OKRs and more. Free, with no account.'],
  ['/templates', `Templates | ${B}`, 'Starting points for build or buy, pricing, retiring a feature, PRDs, experiments and launches.'],
  ['/free-access', `Free access | ${B}`, 'Professional product intelligence. Free to get started. What is free, what the limits are, and what happens when they run out.'],
  ['/integrations', `Integrations | ${B}`, 'What works with files today, what connects with your own token, and what needs setup.'],
  ['/resources', `Resources | ${B}`, 'Guides on scoring, experiments, forecasting and reading customer feedback.'],
  ['/blog', `Blog | ${B}`, 'Practical writing on making and checking product decisions.'],
  ['/about', `About | ${B}`, 'Why Betwise exists, how it treats AI, and what it will not do.'],
  ['/contact', `Contact | ${B}`, 'Questions, bug reports and feedback.'],
  ['/help', `Help center | ${B}`, 'Answers about saving work, importing feedback, AI modes, backups and exports.'],
  ['/security', `Security | ${B}`, 'Where your data lives, what leaves your browser, and the protections in place.'],
  ['/privacy', `Privacy policy | ${B}`, 'What Betwise stores, what it sends, and how to delete it.'],
  ['/terms', `Terms of service | ${B}`, 'The terms for using Betwise.'],
  ['/sign-in', `Sign in | ${B}`, 'Optional sign-in for online backups and share links.'],
  ['/sign-up', `Get started | ${B}`, 'Start in your browser without an account.'],
];
export const ROUTES: Meta[] = [...PAGES.map(([path, title, description]) => ({ path, title, description, noindex: path === '/sign-in' || path === '/sign-up' })), ...TOOLS.map((t) => ({ path: `/tools/${t.slug}`, title: `${t.name}, free | ${B}`, description: t.intro })), ...POSTS.map((p) => ({ path: `/blog/${p.slug}`, title: `${p.title} | ${B}`, description: p.sub }))];
export const metaFor = (path: string): Meta => ROUTES.find((r) => r.path === (path.replace(/\/$/, '') || '/')) ?? { path, title: `Page not found | ${B}`, description: '', noindex: true };
