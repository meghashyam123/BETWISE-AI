import { FileText, FlaskConical, Lightbulb, ListOrdered, Map as MapIcon, Plus, Scale, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Quadrant } from '@/components/charts';
import { Comments, DeleteButton } from '@/components/common';
import { AutoText, Badge, Button, Card, DataTable, Empty, Field, IconButton, Input, Menu, Modal, NumberInput, OriginTag, PageHead, Panel, Range, Segmented, Select } from '@/components/ui';
import { newInitiative } from '@/engine/prioritization';
import { STAGES } from '@/engine/text';
import { create, remove, uid, update, useRows, useWsId } from '@/db';
import type { FeedbackItem, Opportunity, OppStatus } from '@/db/types';
import { buildPrd } from '@/lib/prd';
import { track } from '@/lib/track';
import { date, money, num, plural } from '@/lib/utils';

const ST: OppStatus[] = ['new', 'validating', 'validated', 'planned', 'dropped'];
const TONE = { new: 'neutral', validating: 'warn', validated: 'ok', planned: 'accent', dropped: 'bad' } as const;
/** Frequency on a log scale (0-50) plus severity (0-50). */
export const oppScore = (o: Opportunity, maxFreq: number) => (50 * Math.log1p(o.frequency)) / Math.log1p(Math.max(1, maxFreq)) + o.severity * 5;
const quality = (o: Opportunity) => (o.feedbackIds.length >= 10 ? 'Strong' : o.feedbackIds.length >= 3 ? 'Moderate' : 'Weak');

export default function Opportunities() {
  const rows = useRows('opportunities');
  const feedback = useRows('feedback');
  const [sp, setSp] = useSearchParams();
  const [view, setView] = useState<'cards' | 'table' | 'tree' | 'journey'>('cards');
  const [status, setStatus] = useState('');
  const [seg, setSeg] = useState('');
  const wsId = useWsId();
  const cur = rows.find((r) => r.id === sp.get('id'));
  const max = Math.max(1, ...rows.map((r) => r.frequency));
  const list = rows.filter((r) => (!status || r.status === status) && (!seg || r.segment === seg)).sort((a, b) => oppScore(b, max) - oppScore(a, max));
  const add = async () => { const id = await create('opportunities', wsId, { title: 'New opportunity', problem: '', segment: '', outcome: '', feedbackIds: [], frequency: 0, severity: 5, reach: null, value: '', revenueAffected: null, alternatives: '', solutions: [], validation: '', owner: '', status: 'new' }); track('opportunity_created'); setSp({ id }); };
  const open = (id: string) => setSp({ id });
  return (
    <>
      <PageHead title="Opportunity Hub" sub="Customer problems worth solving, each tied to the comments behind it." actions={<Button variant="primary" onClick={() => void add()}><Plus />New opportunity</Button>} />
      {!rows.length ? <Empty icon={Lightbulb} title="No opportunities yet" body="Turn a theme from Customer Discovery into an opportunity, or write one yourself." action={<><Link to="/app/feedback" className="text-sm font-medium text-accent-ink underline">Go to Customer Discovery</Link></>} /> : <>
        <div className="mb-4 flex flex-wrap items-center gap-2"><Segmented label="View" value={view} onChange={setView} options={[{ id: 'cards', label: 'Cards' }, { id: 'table', label: 'Table' }, { id: 'tree', label: 'Solution tree' }, { id: 'journey', label: 'Journey map' }]} /><Select aria-label="Status" className="w-36" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any status</option>{ST.map((s) => <option key={s}>{s}</option>)}</Select><Select aria-label="Segment" className="w-40" value={seg} onChange={(e) => setSeg(e.target.value)}><option value="">Any segment</option>{[...new Set(rows.map((r) => r.segment).filter(Boolean))].map((s) => <option key={s}>{s}</option>)}</Select></div>
        {view === 'cards' && <><ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{list.map((o) => <li key={o.id}><Card className="h-full"><button type="button" onClick={() => open(o.id)} className="flex h-full w-full flex-col rounded-xl p-4 text-left hover:bg-muted/60"><span className="flex w-full items-start justify-between gap-3"><span className="font-semibold">{o.title}</span><span className="text-lg font-semibold tabular-nums">{oppScore(o, max).toFixed(0)}</span></span><span className="mt-1 line-clamp-3 text-[13px] text-ink-2">{o.problem || 'No problem statement yet'}</span><span className="mt-auto flex flex-wrap gap-1.5 pt-3"><Badge tone={TONE[o.status]}>{o.status}</Badge>{o.segment && <Badge>{o.segment}</Badge>}<Badge>{plural(o.frequency, 'comment')}</Badge><Badge>{quality(o)} evidence</Badge></span></button></Card></li>)}</ul>
          <Panel className="mt-5" title="Frequency against severity" sub="Score = up to 50 for how often it is raised (log scale) + 5 × severity." actions={<OriginTag kind="calculated" />}><Quadrant summary="Opportunities by frequency and severity" x="Comments" y="Severity" points={list.map((o) => ({ id: o.id, name: o.title, x: o.frequency, y: o.severity }))} quads={['Rare but painful', 'Act first', 'Watch', 'Common, mild']} fx={(n) => num(n, 0)} fy={(n) => num(n)} /></Panel></>}
        {view === 'table' && <Card className="p-5"><DataTable<Opportunity> rows={list} caption="Opportunities" onRow={(r) => open(r.id)} search={(r) => `${r.title} ${r.problem}`} cols={[{ key: 'title', label: 'Opportunity', sort: (r) => r.title, className: 'min-w-52 font-medium' }, { key: 's', label: 'Score', align: 'right', sort: (r) => oppScore(r, max), render: (r) => oppScore(r, max).toFixed(0) }, { key: 'frequency', label: 'Comments', align: 'right', sort: (r) => r.frequency }, { key: 'severity', label: 'Severity', align: 'right', sort: (r) => r.severity }, { key: 'segment', label: 'Segment', sort: (r) => r.segment }, { key: 'rev', label: 'Revenue affected', align: 'right', render: (r) => (r.revenueAffected === null ? 'Not entered' : money(r.revenueAffected)) }, { key: 'owner', label: 'Owner', sort: (r) => r.owner }, { key: 'status', label: 'Status', sort: (r) => r.status, render: (r) => <Badge tone={TONE[r.status]}>{r.status}</Badge> }]} /></Card>}
        {view === 'tree' && <Tree rows={list} open={open} />}
        {view === 'journey' && <Journey rows={list} feedback={feedback} open={open} />}
      </>}
      {cur && <Detail o={cur} feedback={feedback} onClose={() => setSp({}, { replace: true })} />}
    </>
  );
}
function Tree({ rows, open }: { rows: Opportunity[]; open: (id: string) => void }) {
  const outs = [...new Set(rows.map((r) => r.outcome || 'No outcome set'))];
  const node = 'w-full rounded-lg border border-line bg-surface px-3 py-2 text-left text-[13px] shadow-card';
  const add = (o: Opportunity) => { const text = `Idea ${o.solutions.length + 1}`; void update('opportunities', o.id, { solutions: [...o.solutions, { id: uid(), text }] }); };
  return <Panel title="Opportunity solution tree" sub="Outcome, then opportunities, then solutions, then the test for each. Edit solutions in place."><div className="space-y-8 overflow-x-auto pb-2">{outs.map((out) => <div key={out} className="grid min-w-[760px] grid-cols-[180px_1fr] gap-x-8"><div className={`${node} h-fit border-accent-strong`}><span className="text-xs text-ink-2">Outcome</span><p className="font-semibold">{out}</p></div><ul className="space-y-5 border-l border-line-strong/60 pl-6">{rows.filter((r) => (r.outcome || 'No outcome set') === out).map((o) => <li key={o.id} className="relative grid grid-cols-[210px_1fr] gap-x-8 before:absolute before:-left-6 before:top-5 before:w-6 before:border-t before:border-line-strong/60"><button type="button" onClick={() => open(o.id)} className={`${node} h-fit hover:bg-muted`}><span className="text-xs text-ink-2">Opportunity</span><p className="font-medium">{o.title}</p></button><ul className="space-y-2 border-l border-line-strong/60 pl-6">{o.solutions.map((s) => <li key={s.id} className="relative flex gap-2 before:absolute before:-left-6 before:top-4 before:w-6 before:border-t before:border-line-strong/60"><AutoText aria-label="Solution" value={s.text} className="h-8 font-medium" onSave={(v) => void update('opportunities', o.id, { solutions: o.solutions.map((x) => (x.id === s.id ? { ...x, text: v } : x)) })} /><AutoText aria-label="Test for this solution" placeholder="How to test it" value={s.experiment ?? ''} className="h-8" onSave={(v) => void update('opportunities', o.id, { solutions: o.solutions.map((x) => (x.id === s.id ? { ...x, experiment: v } : x)) })} /></li>)}<li><Button size="sm" onClick={() => add(o)}><Plus />Solution</Button></li></ul></li>)}</ul></div>)}</div></Panel>;
}
function Journey({ rows, feedback, open }: { rows: Opportunity[]; feedback: FeedbackItem[]; open: (id: string) => void }) {
  const by = useMemo(() => new Map(feedback.map((f) => [f.id, f])), [feedback]);
  const stageOf = (o: Opportunity) => { const c = new Map<string, number>(); o.feedbackIds.forEach((id) => { const s = by.get(id)?.stage; if (s) c.set(s, (c.get(s) ?? 0) + 1); }); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Use'; };
  return <Panel title="Where problems sit in the journey" sub="Placed by the stage most of its comments mention."><div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">{STAGES.map((s) => { const n = feedback.filter((f) => f.stage === s); const neg = n.filter((f) => f.sentiment === 'negative').length; return <div key={s} className="rounded-lg bg-muted/60 p-3"><p className="text-sm font-semibold">{s}</p><p className="text-xs text-ink-2">{n.length ? `${Math.round((neg / n.length) * 100)}% negative of ${n.length}` : 'No comments'}</p><ul className="mt-2 space-y-1.5">{rows.filter((o) => stageOf(o) === s).map((o) => <li key={o.id}><button type="button" onClick={() => open(o.id)} className="w-full rounded-md border border-line bg-surface px-2 py-1.5 text-left text-[13px] hover:bg-muted">{o.title}</button></li>)}</ul></div>; })}</div></Panel>;
}
function Detail({ o, feedback, onClose }: { o: Opportunity; feedback: FeedbackItem[]; onClose: () => void }) {
  const nav = useNavigate();
  const wsId = useWsId();
  const models = useRows('priorityModels');
  const quotes = feedback.filter((f) => o.feedbackIds.includes(f.id)).sort((a, b) => a.score - b.score);
  const set = (p: Partial<Opportunity>) => void update('opportunities', o.id, p);
  const idea = o.solutions[0]?.text || o.title;
  const toPriority = async () => {
    const item = { ...newInitiative(uid(), idea), reach: o.reach ?? o.frequency, confidence: quality(o) === 'Strong' ? 0.8 : quality(o) === 'Moderate' ? 0.5 : 0.3 };
    if (models[0]) await update('priorityModels', models[0].id, { items: [...models[0].items, item] }); else await create('priorityModels', wsId, { name: 'Candidates', items: [item], criteria: [{ key: 'customer', label: 'Customer value', weight: 5 }, { key: 'strategy', label: 'Strategic fit', weight: 3 }, { key: 'ease', label: 'Ease', weight: 2 }], capacity: 6, manualOrder: [], overrides: [] });
    toast.success('Added to prioritization. Reach and confidence come from its evidence.'); nav('/app/prioritization');
  };
  const toRoad = async () => { await create('roadmap', wsId, { title: idea, type: 'initiative', lane: 'next', status: 'todo', start: Date.now() + 28 * 864e5, end: Date.now() + 70 * 864e5, owner: o.owner, effort: 4, progress: 0, objective: o.outcome, keyResult: '', dependsOn: [], risk: 'medium', priority: 5, order: Date.now() }); set({ status: 'planned' }); nav('/app/roadmap'); };
  const toPrd = async () => { const id = await create('prds', wsId, buildPrd({ opportunity: o, quotes })); track('prd_generated'); nav(`/app/prd/${id}`); };
  const toExp = async () => { const id = await create('experiments', wsId, { title: `Test: ${idea}`, type: 'interview', hypothesis: `If we offer “${idea}”, ${o.segment || 'affected customers'} will stop reporting this problem.`, audience: o.segment, primaryMetric: '', secondaryMetrics: '', guardrails: '', baseline: 0.2, mde: 0.1, alpha: 0.05, power: 0.8, dailyUsers: 200, minPractical: 0.01, stopConditions: '', successCriteria: '', status: 'draft', arms: [{ name: 'Control', users: 0, conversions: 0 }, { name: 'Treatment', users: 0, conversions: 0 }], peeks: 0, findings: '', opportunityId: o.id, notes: o.validation }); track('experiment_created'); nav(`/app/experiments/${id}`); };
  return (
    <Modal wide open onOpenChange={(v) => !v && onClose()} title={o.title} description={`${plural(o.feedbackIds.length, 'linked comment')}, ${quality(o).toLowerCase()} evidence`}
      footer={<><DeleteButton icon={false} what="this opportunity" onConfirm={() => { void remove('opportunities', o.id); onClose(); }} /><span className="flex-1" /><Menu trigger={<Button>Send to…</Button>} items={[{ label: 'Prioritization', icon: ListOrdered, onSelect: () => void toPriority() }, { label: 'Product Roadmap', icon: MapIcon, onSelect: () => void toRoad() }, { label: 'PRD Studio', icon: FileText, onSelect: () => void toPrd() }, { label: 'Experiment', icon: FlaskConical, onSelect: () => void toExp() }]} /><Button variant="primary" onClick={() => nav(`/app/lab/new?opportunity=${o.id}`)}><Scale />Compare solutions</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title"><AutoText value={o.title} onSave={(v) => set({ title: v })} /></Field><Field label="Outcome it serves"><AutoText value={o.outcome} placeholder="Reduce monthly churn" onSave={(v) => set({ outcome: v })} /></Field>
        <Field label="Problem" className="sm:col-span-2"><AutoText multiline rows={2} value={o.problem} onSave={(v) => set({ problem: v })} /></Field>
        <Field label="Affected segment"><AutoText value={o.segment} onSave={(v) => set({ segment: v })} /></Field><Field label="Status"><Select value={o.status} onChange={(e) => set({ status: e.target.value as OppStatus })}>{ST.map((s) => <option key={s}>{s}</option>)}</Select></Field>
        <Range label="Severity" min={1} max={10} step={1} value={o.severity} format={(n) => `${n} of 10`} onChange={(n) => set({ severity: n })} /><Field label="Owner"><AutoText value={o.owner} onSave={(v) => set({ owner: v })} /></Field>
        <Field label="Customers affected (your estimate)"><NumberInput label="Reach" min={0} value={o.reach} onChange={(n) => set({ reach: n })} /></Field><Field label="Annual revenue affected"><NumberInput label="Revenue affected" min={0} value={o.revenueAffected} onChange={(n) => set({ revenueAffected: n })} /></Field>
        <Field label="What they do today"><AutoText value={o.alternatives} onSave={(v) => set({ alternatives: v })} /></Field><Field label="How to validate"><AutoText value={o.validation} onSave={(v) => set({ validation: v })} /></Field>
        <div className="sm:col-span-2"><p className="mb-1 text-[13px] font-medium">Possible solutions</p><ul className="space-y-2">{o.solutions.map((s) => <li key={s.id} className="flex gap-2"><AutoText aria-label="Solution" value={s.text} onSave={(v) => set({ solutions: o.solutions.map((x) => (x.id === s.id ? { ...x, text: v } : x)) })} /><IconButton label="Remove" onClick={() => set({ solutions: o.solutions.filter((x) => x.id !== s.id) })}><X /></IconButton></li>)}</ul><AddLine onAdd={(t) => set({ solutions: [...o.solutions, { id: uid(), text: t }] })} /></div>
      </div>
      <h3 className="mb-1 mt-6 text-sm font-semibold">Customer quotes</h3>
      {quotes.length ? <ul className="divide-y divide-line">{quotes.slice(0, 8).map((q) => <li key={q.id} className="py-2 text-sm">“{q.text}”<span className="block text-xs text-ink-2">{q.source}, {q.segment}, {date(q.date)}</span></li>)}</ul> : <p className="text-sm text-ink-2">No comments linked. Create opportunities from a theme to link them automatically.</p>}
      <h3 className="mb-2 mt-6 text-sm font-semibold">Comments</h3><Comments entityId={o.id} />
    </Modal>
  );
}
export function AddLine({ onAdd, placeholder = 'Add a solution' }: { onAdd: (t: string) => void; placeholder?: string }) {
  const [t, set] = useState('');
  return <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (t.trim()) { onAdd(t.trim()); set(''); } }}><Input aria-label={placeholder} placeholder={placeholder} value={t} onChange={(e) => set(e.target.value)} /><Button type="submit" disabled={!t.trim()}>Add</Button></form>;
}
