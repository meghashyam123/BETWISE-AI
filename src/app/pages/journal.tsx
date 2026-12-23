import { BookOpen, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ExportMenu } from '@/components/common';
import { Badge, Card, Empty, Input, PageHead, Panel, Select } from '@/components/ui';
import { useRows, useWorkspace } from '@/db';
import { patterns, recommendNext, tagLesson } from '@/lib/outcomes';
import { date, plural, showVal } from '@/lib/utils';
import { STATUS_TONE } from './lab-list';

export default function Journal() {
  const ds = useRows('decisions'), os = useRows('outcomes'), ass = useRows('approvals');
  const ws = useWorkspace();
  const [q, setQ] = useState(''), [tag, setTag] = useState('');
  const settled = ds.filter((d) => ['approved', 'rejected', 'measured'].includes(d.status)).sort((a, b) => (b.decidedAt ?? b.updatedAt) - (a.decidedAt ?? a.updatedAt));
  const o = new Map(os.map((x) => [x.decisionId, x]));
  const pat = patterns(ds, os);
  const list = settled.filter((d) => { const l = o.get(d.id)?.lessons ?? ''; return (!q || `${d.title} ${d.problem} ${d.rationale} ${l}`.toLowerCase().includes(q.toLowerCase())) && (!tag || tagLesson(l).includes(tag)); });
  const tags = [...new Set(settled.flatMap((d) => tagLesson(o.get(d.id)?.lessons ?? '')))];
  const title = new Map(ds.map((d) => [d.id, d.title]));
  return (
    <>
      <PageHead title="Decision Journal" sub="Every settled decision, why it was made, and what it taught you." actions={<ExportMenu doc={() => ({ title: 'Decision journal', subtitle: date(Date.now()), synthetic: ws?.kind === 'demo', blocks: [...(pat.length ? [{ t: 'h' as const, l: 1 as const, x: 'Patterns' }, { t: 'ul' as const, x: pat.map((p) => `${p.title}. ${p.detail}`) }] : []), ...list.flatMap((d) => [{ t: 'h' as const, l: 1 as const, x: d.title }, { t: 'p' as const, x: `${d.status}. ${d.options.find((x) => x.id === d.chosenOptionId)?.name ?? ''}` }, { t: 'p' as const, x: `Why: ${d.rationale || 'not recorded'}` }, { t: 'p' as const, x: `Lesson: ${o.get(d.id)?.lessons || 'none yet'}` }])] })} />} />
      {!settled.length ? <Empty icon={BookOpen} title="Nothing settled yet" body="Approve or reject a decision and it appears here with its reasoning." /> : <div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]"><div><div className="mb-4 flex flex-wrap gap-2"><div className="relative flex-1 basis-56"><Search aria-hidden className="absolute left-3 top-2.5 size-4 text-ink-2" /><Input aria-label="Search the journal" className="pl-9" placeholder="Search decisions and lessons" value={q} onChange={(e) => setQ(e.target.value)} /></div><Select aria-label="Topic" className="w-44" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">All topics</option>{tags.map((t) => <option key={t}>{t}</option>)}</Select></div>
        <ol className="space-y-3">{list.map((d) => { const x = o.get(d.id), m = x?.metrics[0]; return <li key={d.id}><Card className="p-5"><div className="flex flex-wrap items-center gap-2"><Link to={`/app/lab/${d.id}`} className="flex-1 basis-60 font-semibold hover:underline">{d.title}</Link><Badge tone={STATUS_TONE[d.status]}>{d.status}</Badge><span className="text-[13px] text-ink-2">{date(d.decidedAt ?? d.updatedAt)}</span></div><p className="mt-2 text-sm"><strong className="font-medium">{d.options.find((q2) => q2.id === d.chosenOptionId)?.name ?? 'No option chosen'}.</strong> {d.rationale || 'The reason was not written down.'}</p>{m && <p className="mt-2 text-[13px] text-ink-2">{m.metric}: expected {showVal(m.target)}, got {showVal(m.actual)}. Suggested: {recommendNext(x!).next}.</p>}{x?.lessons ? <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm">{x.lessons}</p> : d.status !== 'rejected' && <p className="mt-3 text-[13px]"><Link className="text-accent-ink underline" to={`/app/impact?decision=${d.id}`}>Record what happened</Link></p>}{!!ass.filter((a) => a.decisionId === d.id).length && <p className="mt-2 text-xs text-ink-2">{plural(ass.filter((a) => a.decisionId === d.id).length, 'recorded vote')}</p>}</Card></li>; })}</ol>{!list.length && <p className="text-sm text-ink-2">Nothing matches.</p>}</div>
        <Panel title="Recurring patterns" sub="Each needs at least two decisions behind it.">{pat.length ? <ul className="space-y-4">{pat.map((p) => <li key={p.id}><p className="text-sm font-semibold">{p.title}</p><p className="text-[13px] text-ink-2">{p.detail}</p><ul className="mt-1 text-[13px]">{p.decisions.slice(0, 4).map((id) => <li key={id}><Link className="inline-block py-1 text-accent-ink hover:underline" to={`/app/lab/${id}`}>{title.get(id)}</Link></li>)}</ul></li>)}</ul> : <p className="text-sm text-ink-2">Not enough measured decisions yet. Record at least two outcomes.</p>}</Panel></div>}
    </>
  );
}
