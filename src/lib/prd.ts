import { marked } from 'marked';
import DOMPurify from 'dompurify';
import type { DecisionAnalysis } from '@/engine/decision';
import type { Decision, Evidence, FeedbackItem, Opportunity, Prd } from '@/db/types';
import { evidenceIds, rulesNarrative } from './decision';
import { num } from './utils';

export const mdToHtml = (md: string) => DOMPurify.sanitize(marked.parse(md, { async: false }), { FORBID_TAGS: ['img', 'style', 'iframe', 'form'], FORBID_ATTR: ['style'] });
type Src = { decision?: Decision; analysis?: DecisionAnalysis; evidence?: Evidence[]; opportunity?: Opportunity; quotes?: FeedbackItem[]; text?: string };
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Structured template. Uses only recorded facts and marks every gap "To confirm". */
export function buildPrdMarkdown(s: Src): { title: string; md: string; trace: Prd['trace'] } {
  const d = s.decision, a = s.analysis, o = s.opportunity;
  const opt = d ? d.options.find((x) => x.id === (d.chosenOptionId ?? a?.winner?.id)) : undefined;
  const name = opt?.name ?? o?.solutions[0]?.text ?? o?.title ?? s.text?.split(/[.\n]/)[0]?.slice(0, 80) ?? 'New feature';
  const n = d && a ? rulesNarrative(d, a, s.evidence ?? []) : null;
  const ev = evidenceIds(s.evidence ?? []);
  const problem = o?.problem ?? d?.problem ?? s.text ?? '';
  const who = o?.segment || d?.customers || 'To confirm: target customer segment';
  const trace: Prd['trace'] = [];
  if (d) trace.push({ claim: 'Scope and priority', ref: `Decision: ${d.title}`, href: `/app/lab/${d.id}` });
  if (o) trace.push({ claim: 'Problem statement', ref: `Opportunity: ${o.title}`, href: '/app/opportunities' });
  ev.forEach(({ id, e }) => trace.push({ claim: `${id}: ${e.text.slice(0, 90)}`, ref: e.source, href: e.kind === 'quote' && e.sourceId ? `/app/feedback?item=${e.sourceId}` : d ? `/app/lab/${d.id}?tab=evidence` : '' }));
  const quotes = ev.length ? ev.map(({ id, e }) => `- [${id}] ${e.kind === 'quote' ? `“${e.text}”` : e.text} (${e.source}${e.stance === 'contradicts' ? ', contradicts' : ''})`) : (s.quotes ?? []).slice(0, 5).map((q) => `- “${q.text}” (${q.source}, ${q.segment})`);
  const tbc = (x: string) => `To confirm: ${x}`;
  const L = (x: string[], f: string) => (x.length ? x.map((i) => `- ${i}`).join('\n') : `- ${tbc(f)}`);
  const act = lower(name);
  const md = `# PRD: ${name}

## Product overview
${opt?.description || tbc('one paragraph on what is being built')}

## Executive summary
${n ? `${n.headline} ${n.rationale}` : tbc('why this, why now')}

## Problem statement
${problem || tbc('the customer problem')}

## Customer evidence
${quotes.length ? quotes.join('\n') : `- ${tbc('at least three pieces of evidence')}`}

## Target audience
${who}

## User persona
- Role: ${who}
- Today they: ${o?.alternatives || tbc('how they solve this now')}

## Jobs to be done
- When the problem above occurs, I want a dependable way through it, so I can finish my actual work.

## Goals
${L((d?.expected ?? []).filter((e) => e.metric).map((e) => `Move ${e.metric} from ${num(e.baseline, 3)} to ${num(e.target, 3)}.`), 'a measurable goal with a baseline')}

## Non-goals
${L((d?.options ?? []).filter((x) => x.id !== opt?.id && !x.isBaseline).map((x) => `${x.name} (considered and not chosen)`), 'what is out of scope')}

## Hypothesis
If we ${act}, then ${d?.expected[0]?.metric || 'the target metric'} improves for ${who}, because the evidence above points to this problem.

## Functional requirements
1. A person in the target segment can complete the core task from start to finish without help.
2. Progress is saved, so an interrupted session can be resumed.
3. Errors say what happened and what to do next.
4. The capability can be switched on for a chosen share of users.

## Non-functional requirements
- Responds within one second for typical use.
- Works on current desktop and mobile browsers.
- ${tbc('availability and data volume targets')}

## User stories
- As a ${who.split(',')[0]}, I want to ${act.replace(/^(improve|build|launch|introduce|add)\s+/, 'use ')}, so that I get past the problem described above.
- As an administrator, I want to turn this on or off, so that I control the rollout.

## Acceptance criteria
- Given a new user in the target segment, when they start the core task, then they reach a successful result without contacting support.
- Given an interrupted session, when the user returns, then their earlier progress is still there.
- Given invalid input, when the user submits it, then they see which field to fix and keep what they entered.

## Edge cases
- No data yet, or very large data.
- Lost connection during a save.
- Two people editing at once.

## Dependencies
${opt && opt.scores.dependencies! >= 6 ? '- Rated high in the decision. List each team and vendor before starting.' : `- ${tbc('teams, vendors and systems involved')}`}

## Technical considerations
${n ? `- ${n.engineering}` : `- ${tbc('architecture impact')}`}

## API requirements
- ${tbc('new or changed endpoints, and their consumers')}

## Analytics instrumentation
- Started, completed and abandoned events for the core task, without personal data.
- Exposure event for the rollout group.

## Success metrics
${L((d?.expected ?? []).filter((e) => e.metric).map((e) => `${e.metric}: ${num(e.target, 3)}`), 'primary metric and target')}

## Guardrail metrics
- Support contacts per active user.
- Error rate and page speed.

## Accessibility
- Works by keyboard alone, with visible focus.
- Text contrast of at least 4.5 to 1, and labels on every field.

## Privacy
- Collect only what the task needs. ${tbc('retention period and any personal data involved')}

## MVP scope
${L(n?.mvp ?? ['The smallest version one segment can use end to end.'], '')}

## Future enhancements
- ${tbc('ideas to revisit after the first result')}

## Rollout
1. Internal use.
2. A small share of the target segment, with a control group.
3. Everyone, once the success metric holds and guardrails are steady.

## Risks and mitigation
${L([...(n?.whyWrong ?? []), ...(n?.tradeoffs.slice(0, 2) ?? [])], 'main risks')}

## Assumptions
${L((d?.assumptions ?? []).filter((x) => x.status !== 'rejected').map((x) => `${x.text} (${x.status})`), 'assumptions behind the plan')}

## Open questions
${L(n?.missing ?? [], 'open questions')}
`;
  return { title: `PRD: ${name}`, md, trace };
}
export function buildPrd(s: Src): Omit<Prd, 'id' | 'wsId' | 'createdAt' | 'updatedAt'> {
  const { title, md, trace } = buildPrdMarkdown(s);
  return { title, html: mdToHtml(md), decisionId: s.decision?.id, opportunityId: s.opportunity?.id, trace, version: 1, origin: 'template' };
}
