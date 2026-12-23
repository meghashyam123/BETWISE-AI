import { Copy, Download, Plus, RotateCcw, Save, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { AiFallback, RunMeta, useAi, useAiStatus } from '@/components/ai';
import { RankBars } from '@/components/charts';
import { copy, Markdown } from '@/components/common';
import { Badge, Button, Field, IconButton, Input, Menu, Notice, NumberInput, Select, Stat, Textarea } from '@/components/ui';
import { create, createWorkspace, getActiveWsId, setActiveWsId } from '@/db';
import { mdToHtml } from '@/lib/prd';
import { exportReport, FORMATS, fromMarkdown, toMarkdown, type Block, type ReportDoc } from '@/lib/report';
import { track } from '@/lib/track';
import { date, money, num, pct } from '@/lib/utils';
import { Wrap } from '@/site/layout';
import { emptyRow, emptyValues, tool } from './defs';
import type { R, ToolDef, V } from './types';
import NotFound from '@/site/not-found';

const Blocks = ({ b }: { b: Block[] }) => <div className="space-y-3">{b.map((x, i) => x.t === 'h' ? <h3 key={i} className="pt-3 text-[15px] font-semibold first:pt-0">{x.x}</h3> : x.t === 'p' ? <p key={i} className="text-sm">{x.x}</p> : x.t === 'ul' ? <ul key={i} className="list-disc space-y-1 pl-5 text-sm marker:text-ink-2">{x.x.map((q, j) => <li key={j}>{q}</li>)}</ul> : <div key={i} className="overflow-x-auto" tabIndex={0} role="region" aria-label="Table">{/* eslint-disable-line jsx-a11y/no-noninteractive-tabindex */}<table className="w-full text-left text-[13px]"><thead><tr className="border-b border-line text-ink-2">{x.head.map((q) => <th key={q} scope="col" className="py-2 pr-4 font-medium">{q}</th>)}</tr></thead><tbody>{x.rows.map((r, j) => <tr key={j} className="border-b border-line align-top last:border-0">{r.map((c, k) => <td key={k} className="py-2 pr-4">{c}</td>)}</tr>)}</tbody></table></div>)}</div>;
export default function ToolPage() { const { slug } = useParams(); const t = tool(slug ?? ''); return t ? <View key={t.slug} t={t} /> : <NotFound />; }
function View({ t }: { t: ToolDef }) {
  const [v, setV] = useState<V>(() => ({ ...emptyValues(t), ...t.example })), [rows, setRows] = useState<R>(() => t.exampleRows ?? []), [ex, setEx] = useState(true);
  const r = useMemo(() => t.run(v, rows), [t, v, rows]);
  const ai = useAi(), st = useAiStatus(), nav = useNavigate();
  const [text, setText] = useState(''), [meta, setMeta] = useState<{ mode: 'cloud' | 'local'; model: string } | null>(null);
  useEffect(() => { document.title = `${t.name}, free | Betwise AI`; }, [t]);
  const set = (k: string, x: string | number) => { setV((o) => ({ ...o, [k]: x })); setEx(false); };
  const cell = (i: number, k: string, x: string | number) => { setRows((o) => o.map((q, j) => (j === i ? { ...q, [k]: x } : q))); setEx(false); };
  const f = t.fields.find((x) => x.t === 'text' || x.t === 'long');
  const doc = (): ReportDoc => (text ? fromMarkdown(t.name, text, `AI draft, ${date(Date.now())}`) : { title: t.name, subtitle: `${r!.headline} ${date(Date.now())}`, blocks: r!.blocks });
  const save = async () => {
    let ws = getActiveWsId();
    if (!ws) { ws = await createWorkspace({ name: 'My product' }); setActiveWsId(ws); track('workspace_created'); }
    const label = f && v[f.k] ? String(v[f.k]).slice(0, 60) : date(Date.now());
    const id = await create('prds', ws, { title: `${t.name.replace(/^AI | Generator$| Calculator$/g, '')}: ${label}`, html: mdToHtml(text || toMarkdown(doc())), trace: [{ claim: 'Created with a free tool', ref: t.name, href: '' }], version: 1, origin: text ? 'ai' : 'template' });
    toast.success('Saved to your workspace'); void nav(`/app/prd/${id}`);
  };
  const enhance = async () => { setText(''); setMeta(null); const x = await ai.run('document', { ask: `${t.name.replace(/^AI /, '')} output. Improve the draft in <data>: make it specific to the inputs, keep every number, keep the same sections, and mark anything unknown as "To confirm".`, data: `INPUTS:\n${t.fields.map((q) => `${q.l} ${v[q.k]}`).join('\n')}\n${rows.map((q) => JSON.stringify(q)).join('\n')}\n\nDRAFT:\n${toMarkdown({ title: t.name, subtitle: '', blocks: r!.blocks })}`, onToken: setText }); if (x) { setText(x.data); setMeta(x); } else setText(''); };
  const inp = (q: ToolDef['fields'][number]) => q.t === 'long' ? <Textarea rows={3} value={String(v[q.k] ?? '')} placeholder={q.ph} maxLength={2000} onChange={(e) => set(q.k, e.target.value)} /> : q.t === 'text' ? <Input value={String(v[q.k] ?? '')} placeholder={q.ph} maxLength={300} onChange={(e) => set(q.k, e.target.value)} /> : q.t === 'select' ? <Select value={String(v[q.k])} onChange={(e) => set(q.k, e.target.value)}>{q.o!.map((o) => <option key={o}>{o}</option>)}</Select> : <NumberInput label={q.l} pct={q.t === 'pct'} min={q.min} max={q.max} value={Number(v[q.k])} onChange={(x) => set(q.k, x)} />;
  const cf = { money, num: (n: number) => num(n), pct: (n: number) => pct(n) }[t && r?.chartFormat ? r.chartFormat : 'num'];
  return (
    <Wrap className="pb-20 pt-10"><nav aria-label="Breadcrumb" className="text-[13px] text-ink-2"><Link to="/tools" className="hover:underline">Free tools</Link> / {t.group}</nav><h1 className="mt-3 text-[32px] font-semibold leading-tight tracking-tight sm:text-[40px]">{t.name}</h1><p className="mt-2 max-w-[66ch] text-[17px] text-ink-2">{t.intro}</p>
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <section aria-label="Inputs" className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"><div className="mb-4 flex items-center justify-between gap-2"><h2 className="font-semibold">Your inputs</h2><span className="flex items-center gap-2">{ex && <Badge tone="warn">example values</Badge>}<Button size="sm" variant="ghost" onClick={() => { if (ex) { setV(emptyValues(t)); setRows(t.table ? [emptyRow(t)] : []); setEx(false); } else { setV({ ...emptyValues(t), ...t.example }); setRows(t.exampleRows ?? []); setEx(true); } setText(''); }}><RotateCcw />{ex ? 'Clear' : 'Use the example'}</Button></span></div>
          <div className="grid gap-4 sm:grid-cols-2">{t.fields.map((q) => <Field key={q.k} label={<>{q.l}{q.optional && <span className="font-normal text-ink-2"> (optional)</span>}</>} hint={q.hint} className={q.t === 'long' || (q.t === 'text' && t.fields.length < 4) ? 'sm:col-span-2' : ''}>{inp(q)}</Field>)}</div>
          {t.table && <fieldset className={t.fields.length ? 'mt-6' : ''}><legend className="mb-2 text-sm font-medium">{t.table.l}</legend><ul className="space-y-3">{rows.map((row, i) => <li key={i} className="rounded-xl border border-line p-3"><div className="flex items-end gap-2"><div className="flex-1"><Field label={t.table!.cols[0]!.l}><Input value={String(row[t.table!.cols[0]!.k] ?? '')} onChange={(e) => cell(i, t.table!.cols[0]!.k, e.target.value)} /></Field></div><IconButton label={`Remove row ${i + 1}`} disabled={rows.length === 1} onClick={() => { setRows(rows.filter((_, j) => j !== i)); setEx(false); }}><Trash2 /></IconButton></div><div className="mt-3 grid grid-cols-2 items-end gap-3 sm:grid-cols-4">{t.table!.cols.slice(1).map((c) => { const l = t.slug === 'competitor-comparison-tool' ? String(v[c.k] || c.l) : c.l; return <Field key={c.k} label={l}>{c.t === 'select' ? <Select value={String(row[c.k])} onChange={(e) => cell(i, c.k, e.target.value)}>{c.o!.map((o) => <option key={o}>{o}</option>)}</Select> : <NumberInput label={l} pct={c.t === 'pct'} min={0} max={c.t === 'pct' ? 5 : undefined} value={Number(row[c.k])} onChange={(x) => cell(i, c.k, x)} />}</Field>; })}</div></li>)}</ul><Button size="sm" className="mt-3" disabled={rows.length >= t.table.max} onClick={() => { setRows([...rows, emptyRow(t)]); setEx(false); }}><Plus />{t.table.add}</Button></fieldset>}
        </section>
        <section aria-label="Result" className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-100px)] lg:overflow-y-auto">
          {!r ? <p className="text-ink-2">Fill in the inputs to see a result.</p> : <><div aria-live="polite"><p className="text-xl font-semibold leading-snug">{r.headline}</p>{!!r.stats?.length && <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">{r.stats.map((x) => <Stat key={x.l} label={x.l} value={x.v} sub={x.s} />)}</div>}</div>
            {!!r.warnings?.length && <div className="mt-5 space-y-2">{r.warnings.map((w) => <Notice key={w} tone="warn">{w}</Notice>)}</div>}
            {r.chart && r.chart.length > 1 && <div className="mt-6"><RankBars data={r.chart.map((c, i) => ({ id: String(i), ...c }))} f={(n) => cf(Number(n))} summary={`${t.name} chart`} /></div>}
            <div className="mt-6 flex flex-wrap gap-2 border-y border-line py-3"><Button size="sm" onClick={() => void copy(toMarkdown(doc()))}><Copy />Copy</Button><Menu align="start" trigger={<Button size="sm"><Download />Download</Button>} items={FORMATS.map((q) => ({ label: q.label, onSelect: () => void exportReport(doc(), q.id, { inputs: v, rows, result: r }).then(() => toast.success('Downloaded'), () => toast.error('The download failed. Try another format.')) }))} /><Button size="sm" onClick={() => void save()}><Save />Save to workspace</Button>{t.ai && (st.active === 'calc' ? <Button size="sm" variant="soft" disabled title={st.status?.reason ?? 'AI is off'}><Sparkles />AI not available</Button> : <Button size="sm" variant="soft" loading={ai.busy} onClick={() => void enhance()}><Sparkles />Rewrite with AI</Button>)}</div>
            {t.ai && st.active === 'calc' && <p className="mt-2 text-[13px] text-ink-2">This draft comes from built-in rules. {st.status?.reason}</p>}<div className="mt-3"><AiFallback error={ai.error} rules="The rules-based result is still below." /></div>
            <div className="mt-4">{text ? <><div className="mb-3 flex items-center gap-2">{meta ? <RunMeta r={meta} /> : <span role="status" className="text-sm text-ink-2">Writing</span>}<Button size="sm" variant="ghost" onClick={() => { setText(''); setMeta(null); }}>Back to the calculated version</Button></div><Markdown text={text} className="text-sm" /></> : <Blocks b={r.blocks} />}</div></>}
        </section>
      </div>
      <div className="mt-16 grid gap-10 border-t border-line pt-10 lg:grid-cols-[1.6fr_1fr]"><div className="max-w-[68ch] space-y-7">{t.learn.map((l) => <section key={l.h}><h2 className="text-xl font-semibold">{l.h}</h2><p className="mt-2 text-ink-2">{l.p}</p></section>)}<section><h2 className="text-xl font-semibold">Privacy</h2><p className="mt-2 text-ink-2">Results are worked out in your browser. What you type is only sent anywhere if you press “Rewrite with AI” and allow it.</p></section></div><aside><h2 className="mb-2 font-semibold">Related tools</h2><ul>{t.related.map((s) => { const x = tool(s)!; return <li key={s} className="border-t border-line"><Link to={`/tools/${s}`} className="block py-3 hover:text-accent-ink"><span className="font-medium">{x.name}</span><span className="block text-sm text-ink-2">{x.blurb}</span></Link></li>; })}</ul></aside></div>
    </Wrap>
  );
}
