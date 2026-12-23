import { bm25, chunkText } from '@/engine/text';
import { create, db, uid } from '@/db';
import type { ChatMessage, Citation, Decision, FeedbackItem } from '@/db/types';
import * as local from '@/ai/local';
import { analyze, flipText, rulesNarrative, VERDICT } from './decision';
import { monthStarts, themeStats } from './feedback';
import { achieved, patterns, recommendNext } from './outcomes';
import { money, num, pct, plural } from './utils';

export type Answer = Pick<ChatMessage, 'text' | 'citations' | 'table' | 'chart' | 'action'>;
interface Source { id: string; text: string; label: string; href: string }

/** Everything in the workspace that can be quoted, as short passages with a link back. */
export async function sources(wsId: string): Promise<Source[]> {
  const q = <K extends 'decisions' | 'evidence' | 'feedback' | 'opportunities' | 'chunks' | 'documents' | 'experiments' | 'outcomes' | 'prds' | 'insights' | 'competitors' | 'personas'>(n: K) => db.t(n).where('wsId').equals(wsId).toArray();
  const [ds, ev, fb, op, ch, doc, ex, ou, pr, ins, co, pe] = await Promise.all([q('decisions'), q('evidence'), q('feedback'), q('opportunities'), q('chunks'), q('documents'), q('experiments'), q('outcomes'), q('prds'), q('insights'), q('competitors'), q('personas')]);
  const name = new Map(doc.map((d) => [d.id, d.name])), dn = new Map(ds.map((d) => [d.id, d.title])), cn = new Map(co.map((c) => [c.id, c.name]));
  return [
    ...ds.map((d) => ({ id: d.id, text: `Decision: ${d.title}. ${d.problem} Status ${d.status}. Alternatives: ${d.options.map((o) => o.name).join(', ')}. ${d.rationale}`, label: d.title, href: `/app/lab/${d.id}` })),
    ...ev.map((e) => ({ id: e.id, text: e.text, label: `Evidence, ${e.source}`, href: e.decisionId ? `/app/lab/${e.decisionId}?tab=evidence` : '/app/opportunities' })),
    ...fb.map((f) => ({ id: f.id, text: f.text, label: `${f.source}, ${f.segment}`, href: `/app/feedback?item=${f.id}` })),
    ...op.map((o) => ({ id: o.id, text: `Opportunity: ${o.title}. ${o.problem} Segment ${o.segment}. Desired outcome ${o.outcome}`, label: o.title, href: `/app/opportunities?id=${o.id}` })),
    ...ch.map((c) => ({ id: c.id, text: c.text, label: name.get(c.documentId) ?? 'File', href: '/app/settings?tab=files' })),
    ...ex.map((e) => ({ id: e.id, text: `Experiment: ${e.title}. ${e.hypothesis} Status ${e.status}. ${e.findings}`, label: e.title, href: `/app/experiments/${e.id}` })),
    ...ou.map((o) => ({ id: o.id, text: `Outcome of ${dn.get(o.decisionId)}: ${o.metrics.map((m) => `${m.metric} from ${m.baseline} to ${m.actual}, target ${m.target}`).join('; ')}. Lesson: ${o.lessons}`, label: `Outcome: ${dn.get(o.decisionId)}`, href: `/app/impact?decision=${o.decisionId}` })),
    ...pr.map((p) => ({ id: p.id, text: `${p.title} ${p.html.replace(/<[^>]+>/g, ' ')}`.slice(0, 1500), label: p.title, href: `/app/prd/${p.id}` })),
    ...ins.map((i) => ({ id: i.id, text: `${cn.get(i.competitorId)}: ${i.claim} (${i.kind})`, label: `Competitor: ${cn.get(i.competitorId)}`, href: '/app/competitors' })),
    ...pe.map((p) => ({ id: p.id, text: `Persona ${p.name}, ${p.segment}. Goals: ${p.goals} Pains: ${p.pains}`, label: p.name, href: '/app/personas' })),
  ];
}
export async function retrieve(wsId: string, query: string, limit = 7): Promise<Source[]> {
  const all = await sources(wsId);
  const hits = bm25(all, query, local.embeddingsReady() ? 40 : limit).map((h) => h.doc);
  if (!local.embeddingsReady() || !hits.length) return hits;
  const [q, ...v] = await local.embed([query, ...hits.map((h) => h.text)]);
  return hits.map((h, i) => ({ h, s: local.cosine(q!, v[i]!) })).sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.h);
}
const cite = (l: Source[]): Citation[] => l.map((s, i) => ({ n: i + 1, label: s.label, text: s.text.slice(0, 400), href: s.href }));
export const asContext = (l: Source[]) => l.map((s, i) => `[E${i + 1}] (${s.label}) ${s.text.slice(0, 700)}`).join('\n');
export const citations = cite;

export type Intent = 'prd' | 'experiment' | 'opportunity' | 'roadmap' | 'report' | 'stories' | 'problems' | 'next' | 'decisions' | 'week' | 'impact' | 'experiments' | 'segments' | 'search';
export function intent(q: string): Intent {
  const t = q.toLowerCase();
  const make = /\b(create|write|draft|prepare|generate|make|build me|turn|add|plan)\b/.test(t);
  if (make && /\b(prd|requirements?|spec)\b/.test(t)) return 'prd';
  if (make && /\b(user stor|stories)\b/.test(t)) return 'stories';
  if (make && /\b(experiment|a\/b|test)\b/.test(t)) return 'experiment';
  if (make && /\bopportunit/.test(t)) return 'opportunity';
  if (make && /\broadmap|initiative\b/.test(t)) return 'roadmap';
  if (make && /\breport|brief\b/.test(t)) return 'report';
  if (/\b(summar\w+|what happened|catch me up).*(week|lately|recent)|this week\b/.test(t)) return 'week';
  if (/\b(segment|which customers|who (complain|ask))/.test(t)) return 'segments';
  if (/\b(problem|complain|pain|theme|frustrat|top issues|what are customers)/.test(t)) return 'problems';
  if (/\bexperiment|a\/b test/.test(t)) return 'experiments';
  if (/\b(forecast|accura|impact|outcome|did it work|learn|lesson)/.test(t)) return 'impact';
  if (/\b(build next|prioriti|work on|should we|focus on|what next)/.test(t)) return 'next';
  if (/\b(my|open|active|list|all|which|pending) .*decision|status of/.test(t)) return 'decisions';
  return 'search';
}
const worst = (l: FeedbackItem[], n: number) => l.slice().sort((a, b) => a.score - b.score || b.urgency - a.urgency).slice(0, n);
const fsrc = (f: FeedbackItem): Source => ({ id: f.id, text: f.text, label: `${f.source}, ${f.segment}`, href: `/app/feedback?item=${f.id}` });

/** Answers from calculations over the workspace. Used on its own without AI, and to add tables and actions when AI writes the text. */
export async function answer(wsId: string, question: string, previous = ''): Promise<Answer> {
  // Short follow-ups such as "and for enterprise?" only make sense with the question before them.
  const q = question.split(/\s+/).length < 5 && previous ? `${previous} ${question}` : question;
  const kind = intent(question) === 'search' && previous ? (question.split(/\s+/).length < 5 ? intent(previous) : 'search') : intent(question);
  const [ds, fb, th, op, ex, ou] = await Promise.all([db.t('decisions').where('wsId').equals(wsId).toArray(), db.t('feedback').where('wsId').equals(wsId).toArray(), db.t('themes').where('wsId').equals(wsId).toArray(), db.t('opportunities').where('wsId').equals(wsId).toArray(), db.t('experiments').where('wsId').equals(wsId).toArray(), db.t('outcomes').where('wsId').equals(wsId).toArray()]);
  const seg = [...new Set(fb.map((f) => f.segment))].find((s) => q.toLowerCase().includes(s.toLowerCase()));
  const items = seg ? fb.filter((f) => f.segment === seg) : fb;
  const stats = themeStats(th, items, monthStarts(3));
  const match = <R extends { title: string }>(l: R[]) => { const h = bm25(l.map((x, i) => ({ id: String(i), text: x.title })), q, 1)[0]; return h ? l[Number(h.doc.id)] : undefined; };
  const recent = ds.slice().sort((a, b) => b.updatedAt - a.updatedAt);
  const ev = (d: Decision) => db.t('evidence').where('decisionId').equals(d.id).sortBy('createdAt');
  switch (kind) {
    case 'problems': {
      if (!stats.length) return { text: 'There is no customer feedback in this workspace yet. Import a CSV or paste comments in Customer Discovery, and I can group them.' };
      const top = stats.slice(0, 5), c = top.slice(0, 3).flatMap((s) => worst(s.items, 1).map(fsrc));
      return { text: `${seg ? `For ${seg}, the` : 'The'} most common theme is **${top[0]!.theme.label}**, with ${plural(top[0]!.items.length, 'comment')}, ${pct(top[0]!.negative / top[0]!.items.length, 0)} of them negative [1]. ${top[1] ? `Next is **${top[1].theme.label}** with ${top[1].items.length} [2].` : ''}\n\nVolume shows who speaks up, not how many customers are affected.`, citations: cite(c), table: { head: ['Theme', 'Comments', 'Negative', 'Severity of 10'], rows: top.map((s) => [s.theme.label, num(s.items.length, 0), pct(s.negative / s.items.length, 0), num(s.severity)]) }, chart: top.map((s) => ({ name: s.theme.label, value: s.items.length })) };
    }
    case 'segments': {
      if (!fb.length) return { text: 'There is no feedback yet, so there are no segments to compare.' };
      const segs = [...new Set(items.map((f) => f.segment))].map((s) => { const l = items.filter((f) => f.segment === s); return { s, n: l.length, neg: l.filter((f) => f.sentiment === 'negative').length / l.length, top: themeStats(th, l, monthStarts(3))[0]?.theme.label ?? '–' }; }).sort((a, b) => b.n - a.n);
      return { text: `${segs[0]!.s} speaks up most, with ${plural(segs[0]!.n, 'comment')}. The most negative segment is ${segs.slice().sort((a, b) => b.neg - a.neg)[0]!.s}.`, table: { head: ['Segment', 'Comments', 'Negative', 'Top theme'], rows: segs.slice(0, 10).map((x) => [x.s, num(x.n, 0), pct(x.neg, 0), x.top]) }, chart: segs.slice(0, 8).map((x) => ({ name: x.s, value: x.n })) };
    }
    case 'next': {
      const d = match(recent) ?? recent.find((x) => x.status === 'draft' || x.status === 'review');
      if (!d) return { text: op.length ? `No decision is open. Your strongest opportunity by frequency and severity is **${op.slice().sort((a, b) => b.frequency * b.severity - a.frequency * a.severity)[0]!.title}**. Start a decision from it to compare ways to solve it.` : 'I need something to compare first. Describe a decision, or import feedback so I can find problems worth solving.', action: { kind: 'decision', label: 'Start a decision', payload: { q: question } } };
      const e = await ev(d), a = analyze(d, e), n = rulesNarrative(d, a, e);
      if (!n) return { text: `“${d.title}” has no alternatives to compare yet.`, citations: cite([{ id: d.id, text: d.problem, label: d.title, href: `/app/lab/${d.id}` }]) };
      return { text: `For “${d.title}”: ${n.headline} [1]\n\n${n.rationale}\n\n**It could be wrong because:** ${n.whyWrong.slice(0, 2).join(' ')}\n\n**Check first:** ${n.validation[0]}`, citations: cite([{ id: d.id, text: d.problem, label: d.title, href: `/app/lab/${d.id}` }]), table: { head: ['Alternative', 'Score of 100', 'Feasible', 'Investment'], rows: a.ranked.map((r) => [r.name, num(r.total), r.feasible ? 'yes' : 'no', money(r.fin.investment)]) }, chart: a.ranked.map((r) => ({ name: r.name, value: +r.total.toFixed(1) })) };
    }
    case 'decisions': {
      if (!ds.length) return { text: 'There are no decisions yet.', action: { kind: 'decision', label: 'Start a decision', payload: { q: '' } } };
      const open = recent.filter((d) => d.status === 'draft' || d.status === 'review');
      return { text: `You have ${plural(open.length, 'open decision')} and ${ds.length - open.length} settled.`, table: { head: ['Decision', 'Status', 'Verdict'], rows: recent.slice(0, 12).map((d) => [d.title, d.status, VERDICT[analyze(d, []).verdict].label]) } };
    }
    case 'experiments': return ex.length ? { text: `${plural(ex.filter((e) => e.status === 'running').length, 'experiment')} running, ${ex.filter((e) => e.status === 'completed').length} completed.`, table: { head: ['Experiment', 'Status', 'Finding'], rows: ex.slice(0, 10).map((e) => [e.title, e.status, e.findings || '–']) } } : { text: 'No experiments yet. Pick the riskiest assumption in a decision and test that first.' };
    case 'impact': {
      const done = ou.filter((o) => o.measuredAt);
      if (!done.length) return { text: 'No outcome has been recorded yet, so I cannot say how accurate your forecasts are.' };
      const p = patterns(ds, done), nm = new Map(ds.map((d) => [d.id, d.title]));
      return { text: `${plural(done.length, 'decision')} measured. ${p.length ? p.slice(0, 3).map((x) => `**${x.title}.** ${x.detail}`).join('\n\n') : 'There are not enough cases yet to call anything a pattern.'}\n\nThese compare before with after. They do not prove the decision caused the change.`, table: { head: ['Decision', 'Reached of plan', 'Suggested next'], rows: done.map((o) => [nm.get(o.decisionId) ?? '', o.metrics[0] ? pct(achieved(o.metrics[0]), 0) : '–', recommendNext(o).next]) } };
    }
    case 'week': {
      const w = Date.now() - 7 * 864e5, n = fb.filter((f) => f.date > w);
      return { text: [`- ${plural(ds.filter((d) => d.createdAt > w).length, 'decision')} started, ${ds.filter((d) => (d.decidedAt ?? 0) > w).length} settled.`, `- ${plural(n.length, 'comment')} received, ${n.filter((f) => f.sentiment === 'negative').length} negative.`, `- ${plural(ex.filter((e) => e.status === 'running').length, 'experiment')} running.`, `- ${plural(ds.filter((d) => d.status === 'approved' && !ou.some((o) => o.decisionId === d.id && o.measuredAt)).length, 'approved decision')} without a recorded result.`].join('\n') };
    }
    case 'prd': case 'stories': case 'report': case 'roadmap': case 'experiment': {
      const d = match(recent) ?? recent[0];
      const o = match(op);
      if (kind === 'prd' && !ds.length && !o) return { text: 'I can start from your sentence. The draft will mark what is missing.', action: { kind: 'prd', label: 'Create the PRD draft', payload: { text: question } } };
      if (!d) return { text: 'I need a decision to start from. Create one first.', action: { kind: 'decision', label: 'Start a decision', payload: { q: '' } } };
      const what = { prd: 'a PRD draft', stories: 'a PRD draft with user stories', report: 'a decision report', roadmap: 'a roadmap initiative', experiment: 'an experiment plan' }[kind];
      const lead = analyze(d, []).winner?.name;
      return { text: `I can create ${what} from “${d.title}”${lead && !d.chosenOptionId ? `. No option is approved yet, so it would use the current leader, “${lead}”` : ''}. Nothing is created until you confirm.`, citations: cite([{ id: d.id, text: d.problem, label: d.title, href: `/app/lab/${d.id}` }]), action: { kind: kind === 'stories' ? 'prd' : kind, label: { prd: 'Create PRD', stories: 'Create PRD with stories', report: 'Download report', roadmap: 'Add to roadmap', experiment: 'Create experiment' }[kind], payload: { decisionId: d.id } } };
    }
    case 'opportunity': {
      const s = stats.find((x) => q.toLowerCase().includes(x.theme.label.toLowerCase())) ?? stats.find((x) => !op.some((o) => o.themeId === x.theme.id)) ?? stats[0];
      if (!s) return { text: 'There is no feedback to build an opportunity from. I can save your sentence as one instead.', action: { kind: 'opportunity', label: 'Save as opportunity', payload: { text: question } } };
      return { text: `The strongest theme without an opportunity is **${s.theme.label}** (${plural(s.items.length, 'comment')}, severity ${num(s.severity)} of 10) [1]. I can create an opportunity linked to those comments.`, citations: cite(worst(s.items, 2).map(fsrc)), action: { kind: 'opportunity', label: 'Create opportunity', payload: { themeId: s.theme.id } } };
    }
    default: {
      const h = await retrieve(wsId, q, 5);
      if (!h.length) return { text: 'Nothing in this workspace matches that. Try other words, or add the information first. I only answer from what is saved here.' };
      return { text: `Here is what the workspace holds on that:\n\n${h.map((s, i) => `- ${s.text.slice(0, 220)}${s.text.length > 220 ? '…' : ''} [${i + 1}]`).join('\n')}`, citations: cite(h) };
    }
  }
}
/** Compact facts that give a model the calculated picture along with retrieved passages. */
export async function workspaceFacts(a: Answer, wsId: string) {
  const ds = await db.t('decisions').where('wsId').equals(wsId).toArray();
  const d = ds.filter((x) => x.status === 'draft' || x.status === 'review').sort((x, y) => y.updatedAt - x.updatedAt)[0];
  const f = d ? analyze(d, []).flips[0] : undefined;
  return [a.table && `CALCULATED TABLE (${a.table.head.join(' | ')}):\n${a.table.rows.map((r) => r.join(' | ')).join('\n')}`, `CALCULATED ANSWER: ${a.text.replace(/\[\d+\]/g, '')}`, f && `NEAREST FLIP FOR "${d!.title}": ${flipText(f)}`].filter(Boolean).join('\n');
}
export async function attachDoc(wsId: string, f: { name: string; type: string; size: number; text: string }) {
  const id = await create('documents', wsId, f);
  const now = Date.now();
  await db.t('chunks').bulkAdd(chunkText(f.text).slice(0, 400).map((text, n) => ({ id: uid(), wsId, createdAt: now, updatedAt: now, documentId: id, n, text })));
  return id;
}
