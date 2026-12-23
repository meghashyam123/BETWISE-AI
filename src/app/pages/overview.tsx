import { ArrowRight, Compass, FileDown, FlaskConical, Lightbulb, Scale } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Columns, Lines, Quadrant, RankBars } from '@/components/charts';
import { ExportMenu } from '@/components/common';
import { Badge, Button, Card, LinkButton, Meter, PageHead, PageSkeleton, Panel, Select, Stat } from '@/components/ui';
import { analyzeConversion } from '@/engine/stats';
import { useRows, useRowsState, useWorkspace } from '@/db';
import { monthStarts, themeStats } from '@/lib/feedback';
import { accuracy, recommendNext } from '@/lib/outcomes';
import type { Block, ReportDoc } from '@/lib/report';
import { ago, date, money, num, pct, plural } from '@/lib/utils';
import { STATUS_TONE } from './lab-list';

const DAY = 864e5;
export default function Overview() {
  const ws = useWorkspace();
  const all = useRowsState('decisions');
  const fb = useRows('feedback'), themes = useRows('themes'), opps = useRows('opportunities'), exps = useRows('experiments'), launches = useRows('launches'), outs = useRows('outcomes'), road = useRows('roadmap'), prds = useRows('prds'), projects = useRows('projects'), audit = useRows('audit'), metrics = useRows('metrics');
  const [range, setRange] = useState('180'), [seg, setSeg] = useState(''), [proj, setProj] = useState('');
  const nav = useNavigate();
  const now = useMemo(() => Date.now(), []);
  const from = now - Number(range) * DAY;
  const segs = useMemo(() => [...new Set(fb.map((f) => f.segment))].sort(), [fb]);
  const items = useMemo(() => fb.filter((f) => f.date >= from && (!seg || f.segment === seg)), [fb, from, seg]);
  const months = useMemo(() => monthStarts(Math.max(2, Math.min(12, Math.round(Number(range) / 30))), now), [range, now]);
  const stats = useMemo(() => themeStats(themes, items, months), [themes, items, months]);
  if (!ws || !all) return <PageSkeleton />;
  const ds = all.filter((d) => !proj || d.projectId === proj);
  const ids = new Set(ds.map((d) => d.id));
  const open = ds.filter((d) => d.status === 'draft' || d.status === 'review'), settled = ds.filter((d) => !open.includes(d));
  const os = outs.filter((o) => ids.has(o.decisionId)), done = os.filter((o) => o.measuredAt);
  const pendingReview = ds.filter((d) => d.status === 'approved' && !done.some((o) => o.decisionId === d.id));
  const est = os.reduce((a, o) => a + o.estValue, 0), real = done.reduce((a, o) => a + (o.actualValue ?? 0), 0);
  const running = exps.filter((e) => e.status === 'running');
  const soon = launches.filter((l) => l.date > now - DAY).sort((a, b) => a.date - b.date);
  const oppsF = opps.filter((o) => o.status !== 'dropped' && (!seg || o.segment === seg));
  const next: { t: string; why: string; to: string }[] = [];
  if (!ds.length) next.push({ t: 'Describe your first decision', why: 'You get a ranked comparison in under a minute.', to: '/app/lab/new' });
  open.slice(0, 2).forEach((d) => { const un = d.options.filter((o) => !o.isBaseline).some((o) => Object.values(o.provenance).some((p) => !p.accepted)); next.push({ t: `${un ? 'Check the scores for' : 'Decide on'} “${d.title}”`, why: un ? 'Some scores are still starting values.' : 'It is ready for a final call.', to: `/app/lab/${d.id}${un ? '?tab=scores' : '?tab=decide'}` }); });
  pendingReview.slice(0, 2).forEach((d) => next.push({ t: `Record what happened with “${d.title}”`, why: 'Approved, with no result yet.', to: `/app/impact?decision=${d.id}` }));
  if (!fb.length) next.push({ t: 'Import customer feedback', why: 'A CSV, spreadsheet or pasted text. It stays in this browser.', to: '/app/feedback?import=1' });
  const loose = stats.filter((s) => s.items.length >= 5 && s.negative / s.items.length >= 0.2 && !opps.some((o) => o.themeId === s.theme.id))[0];
  if (loose) next.push({ t: `Turn “${loose.theme.label}” into an opportunity`, why: `${plural(loose.items.length, 'comment')} and not tracked yet.`, to: `/app/feedback?tab=themes&theme=${loose.theme.id}` });
  running.slice(0, 1).forEach((e) => next.push({ t: `Check “${e.title}”`, why: 'The experiment is running.', to: `/app/experiments/${e.id}` }));
  const sent = months.map((m, i) => { const l = items.filter((x) => x.date >= m && x.date < (months[i + 1] ?? Infinity)); return { m: date(m, { month: 'short' }), n: l.length, neg: l.length ? l.filter((x) => x.sentiment === 'negative').length / l.length : null, pos: l.length ? l.filter((x) => x.sentiment === 'positive').length / l.length : null }; });
  const status = Object.keys(STATUS_TONE).map((s) => ({ id: s, name: s[0]!.toUpperCase() + s.slice(1), value: ds.filter((d) => d.status === s).length })).filter((s) => s.value);
  const hour = new Date().getHours();
  const week = now - 7 * DAY;
  const top = stats[0];
  const brief: string[] = [
    `${plural(ds.filter((d) => d.createdAt > week).length, 'decision')} started and ${ds.filter((d) => (d.decidedAt ?? 0) > week).length} settled in the last 7 days.`,
    ...(fb.length ? [`${plural(fb.filter((f) => f.date > week).length, 'comment')} arrived this week. ${top ? `The largest theme in this period is “${top.theme.label}” with ${top.items.length}, ${pct(top.negative / top.items.length, 0)} of them negative.` : ''}`] : []),
    ...(running.length ? [`${plural(running.length, 'experiment')} running.`] : []),
    ...(pendingReview.length ? [`${plural(pendingReview.length, 'approved decision')} still ${pendingReview.length === 1 ? 'needs' : 'need'} a result.`] : []),
    ...(soon[0] ? [`Next launch: ${soon[0].title} on ${date(soon[0].date)}.`] : []),
  ];
  const doc = (): ReportDoc => ({ title: 'Product decision brief', subtitle: `${ws.name}, ${date(now)}`, synthetic: ws.kind === 'demo', blocks: [{ t: 'h', l: 1, x: 'This week' }, { t: 'ul', x: brief }, { t: 'h', l: 1, x: 'Next actions' }, { t: 'ul', x: next.map((n) => `${n.t}. ${n.why}`) }, { t: 'h', l: 1, x: 'Open decisions' }, open.length ? { t: 'table', head: ['Decision', 'Status', 'Updated'], rows: open.map((d) => [d.title, d.status, date(d.updatedAt)]) } : { t: 'p', x: 'None.' }, ...(stats.length ? [{ t: 'h', l: 1, x: 'Customer problems' }, { t: 'table', head: ['Theme', 'Comments', 'Negative', 'Severity'], rows: stats.slice(0, 8).map((s) => [s.theme.label, num(s.items.length, 0), pct(s.negative / s.items.length, 0), num(s.severity)]) }] as Block[] : []), ...(done.length ? [{ t: 'h', l: 1, x: 'Impact' }, { t: 'p', x: `Monthly value forecast ${money(est)}, realized ${money(real)}.` }] as Block[] : [])] });
  const empty = !ds.length && !fb.length;
  return (
    <>
      <PageHead title={`Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}${ws.profile.name ? `, ${ws.profile.name}` : ''}`} sub={open.length ? `${plural(open.length, 'decision')} waiting on you.` : 'Nothing is waiting on you.'} actions={<><ExportMenu label="Weekly brief" doc={doc} /><LinkButton variant="primary" to="/app/lab/new"><Scale />New decision</LinkButton></>} />
      {empty ? <Card className="p-6"><h2 className="text-lg font-semibold">Start with one real decision</h2><p className="mt-1 max-w-[60ch] text-sm text-ink-2">This page fills up from your own work. Nothing here is sample data.</p><ol className="mt-5 divide-y divide-line">{[[Scale, 'Describe a decision', 'Compare alternatives and see what would change the answer.', '/app/lab/new'], [Compass, 'Import customer feedback', 'Group comments into themes with the original quotes attached.', '/app/feedback?import=1'], [Lightbulb, 'Write down an opportunity', 'Capture a customer problem and possible solutions.', '/app/opportunities'], [FlaskConical, 'See a finished example', 'A fictional company with everything filled in.', '/app/start?demo=1']].map(([I, t, d, to]) => { const Ic = I as typeof Scale; return <li key={t as string}><Link to={to as string} className="flex items-center gap-4 py-3.5 hover:text-accent-ink"><Ic aria-hidden className="size-5 text-ink-2" /><span className="flex-1"><span className="block font-medium">{t as string}</span><span className="text-[13px] text-ink-2">{d as string}</span></span><ArrowRight aria-hidden className="size-4" /></Link></li>; })}</ol></Card> : <>
        <div className="mb-5 flex flex-wrap items-center gap-2"><Select aria-label="Period" className="w-36" value={range} onChange={(e) => setRange(e.target.value)}><option value="90">Last 90 days</option><option value="180">Last 6 months</option><option value="365">Last 12 months</option></Select>{!!segs.length && <Select aria-label="Customer segment" className="w-44" value={seg} onChange={(e) => setSeg(e.target.value)}><option value="">All segments</option>{segs.map((s) => <option key={s}>{s}</option>)}</Select>}{!!projects.length && <Select aria-label="Project" className="w-44" value={proj} onChange={(e) => setProj(e.target.value)}><option value="">All projects</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>}</div>
        <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
          <Panel title="Do next">{next.length ? <ul className="divide-y divide-line">{next.slice(0, 5).map((n) => <li key={n.t}><Link to={n.to} className="group flex items-center gap-3 py-3"><span className="flex-1"><span className="block text-sm font-medium group-hover:underline">{n.t}</span><span className="text-[13px] text-ink-2">{n.why}</span></span><ArrowRight aria-hidden className="size-4 text-ink-2" /></Link></li>)}</ul> : <p className="text-sm text-ink-2">You are up to date.</p>}</Panel>
          <Panel title="This week" actions={<Button size="sm" variant="ghost" onClick={() => nav('/app/ask?q=Summarize this week')}>Ask about it</Button>}><ul className="space-y-2.5 text-sm">{brief.map((b) => <li key={b}>{b}</li>)}</ul></Panel>
        </div>
        <Card className="mt-5 grid grid-cols-2 gap-5 p-5 sm:grid-cols-3 lg:grid-cols-6"><Stat label="Active decisions" value={open.length} /><Stat label="Completed" value={settled.length} /><Stat label="Waiting for a result" value={pendingReview.length} /><Stat label="Experiments running" value={running.length} /><Stat label="Forecast value" value={est ? money(est) : '–'} sub="a month, approved" /><Stat label="Realized value" value={done.length ? money(real) : '–'} sub={done.length ? 'a month, recorded' : 'no results yet'} /></Card>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          {items.length > 0 && <Panel title="Sentiment trend" sub="Share of comments each month"><Lines data={sent} x="m" ys={[{ key: 'neg', label: 'Negative', color: '#dc2626' }, { key: 'pos', label: 'Positive', color: '#16a34a' }]} f={(n) => pct(Number(n), 0)} zero summary="Share of negative and positive comments by month" height={220} /></Panel>}
          {items.length > 0 && <Panel title="Feedback volume"><Columns data={sent} x="m" ys={[{ key: 'n', label: 'Comments' }]} summary="Comments by month" height={220} onPick={() => nav('/app/feedback')} /></Panel>}
          {!!stats.length && <Panel title="Top customer problems" sub="Select one to read the comments"><RankBars data={stats.slice(0, 6).map((s) => ({ id: s.theme.id, name: s.theme.label, value: s.items.length, note: `${pct(s.negative / s.items.length, 0)} negative` }))} summary="Comments by theme" onPick={(id) => nav(`/app/feedback?tab=themes&theme=${id}`)} /></Panel>}
          {!!oppsF.length && <Panel title="Opportunities" sub="How often against how badly. Bigger means more customers affected."><Quadrant points={oppsF.slice(0, 14).map((o) => ({ id: o.id, name: o.title, x: o.frequency, y: o.severity, z: o.reach ?? 1 }))} x="Frequency" y="Severity" summary="Opportunities by frequency and severity" height={260} /></Panel>}
          {!!status.length && <Panel title="Decision status"><RankBars data={status} summary="Decisions by status" onPick={() => nav('/app/decisions')} /></Panel>}
          {!!exps.length && <Panel title="Experiments"><ul className="divide-y divide-line">{exps.slice(0, 5).map((e) => { const r = e.arms.length > 1 && e.status === 'completed' ? analyzeConversion(e.arms[0]!, e.arms[1]!, e.alpha) : null; return <li key={e.id}><Link to={`/app/experiments/${e.id}`} className="flex items-center gap-3 py-2.5 text-sm hover:underline"><span className="flex-1">{e.title}</span>{r ? <span className="tabular-nums">{r.absoluteLift > 0 ? '+' : ''}{pct(r.relativeLift)} {r.significant ? '' : '(inconclusive)'}</span> : <Badge>{e.status}</Badge>}</Link></li>; })}</ul></Panel>}
          {!!done.length && <Panel title="Forecast and actual" sub="Monthly value"><Columns data={done.slice(0, 6).map((o) => ({ name: (ds.find((d) => d.id === o.decisionId)?.title ?? '').slice(0, 22), est: o.estValue, act: o.actualValue }))} x="name" ys={[{ key: 'est', label: 'Forecast', color: 'var(--line-strong)' }, { key: 'act', label: 'Actual' }]} f={(n) => money(Number(n))} summary="Forecast and actual monthly value" height={220} /><p className="mt-2 text-[13px] text-ink-2">Average accuracy {pct(done.map((o) => accuracy(o.estValue, o.actualValue) ?? 0).reduce((a, b) => a + b, 0) / done.length, 0)}. Latest suggestion: {recommendNext(done[0]!).next}.</p></Panel>}
          {!!road.length && <Panel title="Roadmap progress"><ul className="space-y-3">{road.filter((r) => !r.parentId && r.lane === 'now').slice(0, 5).map((r) => <li key={r.id}><div className="mb-1 flex justify-between text-sm"><Link to="/app/roadmap" className="hover:underline">{r.title}</Link><span className="text-ink-2">{pct(r.progress, 0)}</span></div><Meter label={r.title} value={r.progress} tone={r.progress === 1 ? 'ok' : 'accent'} /></li>)}</ul></Panel>}
          {!!soon.length && <Panel title="Upcoming launches"><ul className="space-y-2 text-sm">{soon.slice(0, 4).map((l) => <li key={l.id} className="flex justify-between gap-3"><Link to={`/app/launch?id=${l.id}`} className="hover:underline">{l.title}</Link><span className="text-ink-2">{date(l.date)}, {l.checklist.filter((c) => c.done).length} of {l.checklist.length} done</span></li>)}</ul></Panel>}
          {!!prds.length && <Panel title="Recent documents"><ul className="space-y-2 text-sm">{prds.slice(0, 5).map((p) => <li key={p.id} className="flex justify-between gap-3"><Link to={`/app/prd/${p.id}`} className="hover:underline">{p.title}</Link><span className="text-ink-2">{ago(p.updatedAt)}</span></li>)}</ul></Panel>}
          {!!audit.length && <Panel title="Recent activity" actions={<LinkButton size="sm" variant="ghost" to="/app/team"><FileDown className="hidden" />Full history</LinkButton>}><ul className="space-y-2 text-[13px]">{audit.slice(0, 7).map((a) => <li key={a.id} className="flex gap-3"><span className="flex-1 truncate"><span className="capitalize">{a.action}</span> {ENT[a.entity] ?? a.entity}{a.detail && `: ${a.detail}`}</span><span className="shrink-0 text-ink-2">{ago(a.createdAt)}</span></li>)}</ul></Panel>}
        </div>
        {!metrics.length && <p className="mt-5 text-[13px] text-ink-2">Track a product metric in <Link className="underline" to="/app/metrics">Product Analytics</Link> to give decisions a baseline.</p>}
      </>}
    </>
  );
}
export const ENT: Record<string, string> = { decisions: 'decision', opportunities: 'opportunity', prds: 'document', roadmap: 'roadmap item', experiments: 'experiment', evidence: 'evidence', assessments: 'Boardroom review', simulations: 'simulation', personas: 'persona', competitors: 'competitor', insights: 'competitor note', outcomes: 'outcome', approvals: 'vote', comments: 'comment', projects: 'project', themes: 'theme', documents: 'file', businessCases: 'business case', launches: 'launch', priorityModels: 'priority list', metrics: 'metric', report: 'report', decisionVersions: 'version', prdVersions: 'document version', sharedReports: 'share link' };
