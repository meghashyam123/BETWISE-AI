import { Combine, Compass, Lightbulb, Scissors, Sparkles, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { AiFallback, useAi } from '@/components/ai';
import { Columns, Heatmap, Quadrant, RankBars, STATUS } from '@/components/charts';
import { DeleteButton } from '@/components/common';
import { AutoText, Badge, Button, Card, DataTable, Empty, Field, Input, Meter, Menu, Modal, Notice, OriginTag, PageHead, Panel, Select, Stat, Tabs, Textarea, Toggle } from '@/components/ui';
import { emerging, STAGES, type Intent, type Sentiment } from '@/engine/text';
import { create, notify, remove, update, useRow, useRows, useRowsState, useWsId } from '@/db';
import type { FeedbackItem, Theme } from '@/db/types';
import { extractFile, splitText, type Extracted } from '@/lib/files';
import { importFeedback, mergeThemes, monthStarts, regroup, splitTheme, themeStats, type RawRow, type ThemeStat } from '@/lib/feedback';
import { track, trackOnce } from '@/lib/track';
import { cn, date, num, pct, plural } from '@/lib/utils';

const S_TONE = { positive: 'ok', neutral: 'neutral', negative: 'bad' } as const;
export default function Feedback() {
  const all = useRowsState('feedback');
  const themes = useRows('themes');
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') ?? 'themes';
  const [open, setOpen] = useState(sp.get('import') === '1');
  const [seg, setSeg] = useState('');
  const [days, setDays] = useState(0);
  const [sel, setSel] = useState<string | null>(sp.get('theme'));
  const [busy, setBusy] = useState(false);
  const wsId = useWsId();
  const items = useMemo(() => (all ?? []).filter((f) => (!seg || f.segment === seg) && (!days || f.date > Date.now() - days * 864e5)), [all, seg, days]);
  const segs = useMemo(() => [...new Set((all ?? []).map((f) => f.segment))].sort(), [all]);
  const months = useMemo(() => monthStarts(12), []);
  const stats = useMemo(() => themeStats(themes, items, months), [themes, items, months]);
  const pain = stats.filter((s) => s.negative / s.items.length > 0.25 || s.severity > 3);
  if (!all) return null;
  const group = async () => { setBusy(true); try { const n = await regroup(wsId); toast.success(`Grouped into ${n} themes`); track('insight_generated'); } catch { toast.error('Grouping failed. Your feedback is unchanged.'); } finally { setBusy(false); } };
  const chosen = stats.find((s) => s.theme.id === sel);
  const go = (t: string) => setSp({ tab: t }, { replace: true });
  return (
    <>
      <PageHead title="Customer Discovery" sub="Bring in what customers said. It is grouped, scored and searchable, and every insight opens the original words." actions={<><Button loading={busy} disabled={all.length < 4} onClick={() => void group()}>Regroup themes</Button><Button variant="primary" onClick={() => setOpen(true)}><Upload />Add feedback</Button></>} />
      {!all.length ? <Empty icon={Compass} title="No feedback yet" body="Upload a CSV, Excel, PDF, JSON or text file, or paste an interview transcript. Files are read in this browser and never uploaded." action={<Button variant="primary" onClick={() => setOpen(true)}><Upload />Add feedback</Button>} /> : <>
        <Card className="mb-5 grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
          <Stat label="Comments" value={num(items.length, 0)} sub={`${segs.length} segments`} />
          <Stat label="Negative" value={pct(items.filter((i) => i.sentiment === 'negative').length / (items.length || 1), 0)} hint="From a word list with negation handling. Correct any item to improve it." />
          <Stat label="Feature requests" value={num(items.filter((i) => i.intent === 'feature-request').length, 0)} />
          <Stat label="Churn signals" value={num(items.filter((i) => i.intent === 'churn-risk').length, 0)} sub="mention cancelling or switching" />
        </Card>
        <div className="mb-4 flex flex-wrap gap-2"><Select aria-label="Segment" className="w-44" value={seg} onChange={(e) => setSeg(e.target.value)}><option value="">All segments</option>{segs.map((s) => <option key={s}>{s}</option>)}</Select><Select aria-label="Period" className="w-40" value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={0}>All time</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={365}>Last year</option></Select></div>
        <Tabs value={tab} onChange={go} tabs={[{ id: 'themes', label: 'Themes', badge: stats.length }, { id: 'trends', label: 'Trends' }, { id: 'segments', label: 'Segments and journey' }, { id: 'items', label: 'All comments' }]}>
          {tab === 'themes' && (stats.length ? <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.35fr]">
            <Panel title="Themes by volume" sub="Select one to see the original comments."><RankBars summary="Themes by number of comments" onPick={setSel} f={(n) => num(n, 0)} data={stats.map((s) => ({ id: s.theme.id, name: s.theme.label, value: s.items.length, note: emerging(s.months).isEmerging ? <Badge tone="warn">rising</Badge> : undefined, color: chosen?.theme.id === s.theme.id ? 'var(--s1)' : 'color-mix(in srgb, var(--s1) 50%, var(--surface))' }))} /></Panel>
            <div className="space-y-5">{chosen ? <ThemeDetail key={chosen.theme.id} s={chosen} all={themes} onGone={() => setSel(null)} /> : <Panel title="How often against how bad" sub="Top right is where to look first."><Quadrant summary="Themes by frequency and severity" x="Comments" y="Severity (1 to 10)" points={stats.map((s) => ({ id: s.theme.id, name: s.theme.label, x: s.items.length, y: +s.severity.toFixed(1) }))} fx={(n) => num(n, 0)} fy={(n) => num(n)} quads={['Rare but painful', 'Fix first', 'Watch', 'Common, mild']} /></Panel>}</div>
          </div> : <Empty icon={Compass} title="Not grouped yet" body="Group the comments to find recurring themes." action={<Button variant="primary" loading={busy} onClick={() => void group()}>Find themes</Button>} />)}
          {tab === 'trends' && <Trends items={items} stats={stats} months={months} />}
          {tab === 'segments' && <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Themes by segment" className="lg:col-span-2"><Heatmap summary="Comments by theme and segment" rows={stats.slice(0, 10).map((s) => s.theme.label)} cols={segs.slice(0, 8)} get={(r, c) => stats.find((s) => s.theme.label === r)?.items.filter((i) => i.segment === c).length ?? 0} onPick={(r) => { setSel(stats.find((s) => s.theme.label === r)!.theme.id); go('themes'); }} /></Panel>
            <Panel title="Where in the journey" sub="Assigned from words in each comment."><Columns summary="Negative and other comments by journey stage" stacked x="stage" data={STAGES.map((s) => { const l = items.filter((i) => i.stage === s); const neg = l.filter((i) => i.sentiment === 'negative').length; return { stage: s, neg, other: l.length - neg }; })} ys={[{ key: 'neg', label: 'Negative', color: STATUS.bad }, { key: 'other', label: 'Neutral or positive', color: STATUS.mid }]} /></Panel>
            <Panel title="Most requested"><RankBars summary="Feature requests by theme" f={(n) => num(n, 0)} color="var(--s2)" data={stats.map((s) => ({ id: s.theme.id, name: s.theme.label, value: s.items.filter((i) => i.intent === 'feature-request').length })).filter((x) => x.value).sort((a, b) => b.value - a.value).slice(0, 8)} onPick={(id) => { setSel(id); go('themes'); }} /></Panel>
          </div>}
          {tab === 'items' && <Items items={items} themes={themes} focus={sp.get('item')} />}
        </Tabs>
        {tab === 'themes' && !pain.length && stats.length > 0 && <p className="mt-4 text-[13px] text-ink-2">No theme stands out as a complaint. Most of this feedback is neutral or positive.</p>}
      </>}
      <ImportDialog open={open} onOpenChange={setOpen} />
      {sp.get('item') && <ItemDialog id={sp.get('item')!} onClose={() => setSp({}, { replace: true })} />}
    </>
  );
}
function Trends({ items, stats, months }: { items: FeedbackItem[]; stats: ThemeStat[]; months: number[] }) {
  const lab = (m: number) => date(m, { month: 'short' });
  const rows = months.map((m, i) => { const l = items.filter((x) => x.date >= m && x.date < (months[i + 1] ?? Infinity)); return { m: lab(m), pos: l.filter((x) => x.sentiment === 'positive').length, neu: l.filter((x) => x.sentiment === 'neutral').length, neg: l.filter((x) => x.sentiment === 'negative').length }; });
  const up = stats.map((s) => ({ s, e: emerging(s.months) })).filter((x) => x.e.isEmerging).sort((a, b) => b.e.growth - a.e.growth);
  return <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]"><Panel title="Volume and sentiment by month" sub="The current month is still filling up."><Columns stacked summary="Comments per month by sentiment" x="m" data={rows} ys={[{ key: 'neg', label: 'Negative', color: STATUS.bad }, { key: 'neu', label: 'Neutral', color: STATUS.mid }, { key: 'pos', label: 'Positive', color: STATUS.ok }]} height={280} /></Panel>
    <Panel title="Rising themes" sub="Last two months against the earlier average. Only rises larger than normal month-to-month noise are listed.">{up.length ? <ul className="space-y-3">{up.map((x) => <li key={x.s.theme.id} className="flex justify-between gap-3 text-sm"><span className="font-medium">{x.s.theme.label}</span><span className="tabular-nums text-warn">+{pct(x.e.growth, 0)}</span></li>)}</ul> : <p className="text-sm text-ink-2">Nothing is rising clearly.</p>}</Panel></div>;
}
function ThemeDetail({ s, all, onGone }: { s: ThemeStat; all: Theme[]; onGone: () => void }) {
  const wsId = useWsId();
  const nav = useNavigate();
  const ai = useAi();
  const [sum, setSum] = useState('');
  const [n, setN] = useState(6);
  const top = [...s.items].sort((a, b) => a.score - b.score);
  const summarize = async () => {
    const quotes = top.slice(0, 24).map((i, k) => `[E${k + 1}] (${i.segment}, ${i.source}) ${i.text}`).join('\n');
    const r = await ai.run('ask', { ask: `Summarize what these customers are struggling with under the theme "${s.theme.label}", in at most 5 bullet points, citing ids.`, data: quotes, onToken: setSum });
    if (r) { const { stripUnknownCitations } = await import('@shared/ai'); setSum(stripUnknownCitations(r.data, new Set(top.slice(0, 24).map((_, k) => `E${k + 1}`))).text); }
  };
  const toOpp = async () => {
    const neg = top.filter((i) => i.sentiment === 'negative');
    const q = neg[0] ?? top[0]!;
    const id = await create('opportunities', wsId, { title: s.theme.label, problem: `Customers report: “${q.text}”`, segment: s.segments[0] ?? '', outcome: '', themeId: s.theme.id, feedbackIds: top.slice(0, 60).map((i) => i.id), frequency: s.items.length, severity: Math.max(1, Math.round(s.severity)), reach: null, value: '', revenueAffected: null, alternatives: '', solutions: [], validation: 'Interview five customers who raised this.', owner: '', status: 'new' });
    track('opportunity_created'); toast.success('Opportunity created'); nav(`/app/opportunities?id=${id}`);
  };
  return (
    <Panel title={<AutoText aria-label="Theme name" value={s.theme.label} onSave={(v) => v.trim() && void update('themes', s.theme.id, { label: v.trim(), renamed: true })} className="h-8 min-w-60 font-semibold" />} sub={`Keywords: ${s.theme.keywords.join(', ') || 'none'}`}
      actions={<><Button size="sm" variant="primary" onClick={() => void toOpp()}><Lightbulb />Create opportunity</Button><Menu trigger={<Button size="sm">Edit theme</Button>} items={[{ label: 'Split in two', icon: Scissors, disabled: s.items.length < 4 ? 'Needs at least 4 comments' : undefined, onSelect: () => void splitTheme(wsId, s.theme).then((ok) => toast[ok ? 'success' : 'info'](ok ? 'Theme split' : 'These comments are too alike to split')) }, ...all.filter((t) => t.id !== s.theme.id).map((t) => ({ label: `Merge into ${t.label}`, icon: Combine, onSelect: () => void mergeThemes(s.theme, t).then(() => { toast.success('Themes merged'); onGone(); }) }))]} /></>}>
      <div className="mb-4 grid grid-cols-3 gap-3"><Stat label="Comments" value={num(s.items.length, 0)} /><Stat label="Negative" value={pct(s.negative / s.items.length, 0)} /><Stat label="Severity" value={`${s.severity.toFixed(1)} / 10`} hint="1 + 7 × average negativity + up to 4 for urgency, capped at 10." /></div>
      <div className="mb-4"><Button size="sm" variant="soft" loading={ai.busy} onClick={() => void summarize()}><Sparkles />Summarize with AI</Button>{sum && <div className="mt-3 rounded-lg border-l-2 border-accent bg-muted/50 p-3"><OriginTag kind="ai" /><p className="mt-1 whitespace-pre-wrap text-sm">{sum}</p><p className="mt-1 text-xs text-ink-2">Ids match the order of the comments below.</p></div>}<div className="mt-2"><AiFallback error={ai.error} /></div></div>
      <ol className="divide-y divide-line">{top.slice(0, n).map((i, k) => <li key={i.id} className="flex gap-3 py-2.5"><span className="mt-0.5 text-xs tabular-nums text-ink-2">E{k + 1}</span><div><p className="text-sm">{i.text}</p><p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-2"><Badge tone={S_TONE[i.sentiment]}>{i.sentiment}</Badge>{i.source}, {i.segment}, {date(i.date)}</p></div></li>)}</ol>
      {top.length > n && <Button size="sm" className="mt-3" onClick={() => setN(n + 20)}>Show more</Button>}
    </Panel>
  );
}
const INTENTS: Intent[] = ['bug', 'feature-request', 'question', 'praise', 'complaint', 'churn-risk', 'other'];
function Items({ items, themes, focus }: { items: FeedbackItem[]; themes: Theme[]; focus: string | null }) {
  const [sent, setSent] = useState('');
  const [intent, setIntent] = useState('');
  const list = items.filter((i) => (!sent || i.sentiment === sent) && (!intent || i.intent === intent));
  const fix = (i: FeedbackItem, p: Partial<FeedbackItem>) => void update('feedback', i.id, { ...p, corrected: true });
  return (
    <Panel title="All comments" sub="Change a label to correct it. Corrections are kept when themes are regrouped.">
      <div className="mb-3 flex flex-wrap gap-2"><Select aria-label="Sentiment" className="w-40" value={sent} onChange={(e) => setSent(e.target.value)}><option value="">Any sentiment</option>{Object.keys(S_TONE).map((x) => <option key={x}>{x}</option>)}</Select><Select aria-label="Intent" className="w-44" value={intent} onChange={(e) => setIntent(e.target.value)}><option value="">Any intent</option>{INTENTS.map((x) => <option key={x}>{x}</option>)}</Select></div>
      <DataTable<FeedbackItem> key={focus} rows={list} caption="Customer comments" search={(r) => r.text} cols={[
        { key: 'text', label: 'Comment', className: 'min-w-72', render: (r) => <span>{r.text}{r.flagged && <Badge tone="warn" className="ml-2">contains instructions, treated as plain text</Badge>}</span> },
        { key: 'sentiment', label: 'Sentiment', sort: (r) => r.score, render: (r) => <Select aria-label="Sentiment of this comment" className="w-28" value={r.sentiment} onChange={(e) => fix(r, { sentiment: e.target.value as Sentiment, score: { positive: 0.6, neutral: 0, negative: -0.6 }[e.target.value as Sentiment] })}>{Object.keys(S_TONE).map((x) => <option key={x}>{x}</option>)}</Select> },
        { key: 'intent', label: 'Intent', sort: (r) => r.intent, render: (r) => <Select aria-label="Intent of this comment" className="w-36" value={r.intent} onChange={(e) => fix(r, { intent: e.target.value as Intent })}>{INTENTS.map((x) => <option key={x}>{x}</option>)}</Select> },
        { key: 'theme', label: 'Theme', render: (r) => <Select aria-label="Theme of this comment" className="w-44" value={r.themeId ?? ''} onChange={(e) => fix(r, { themeId: e.target.value })}><option value="">None</option>{themes.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select> },
        { key: 'segment', label: 'Segment', sort: (r) => r.segment }, { key: 'date', label: 'Date', sort: (r) => r.date, render: (r) => <span className="whitespace-nowrap">{date(r.date)}</span> },
        { key: 'x', label: '', render: (r) => <DeleteButton what="this comment" onConfirm={() => void remove('feedback', r.id)} /> },
      ]} />
    </Panel>
  );
}
function ItemDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const r = useRow('feedback', id);
  const theme = useRow('themes', r?.themeId);
  return <Modal open onOpenChange={(o) => !o && onClose()} title="Original comment">{r ? <><p className="text-[15px]">“{r.text}”</p><dl className="mt-4 grid grid-cols-2 gap-3 text-sm">{[['Source', r.source], ['Segment', r.segment], ['Date', date(r.date)], ['Theme', theme?.label ?? 'None'], ['Sentiment', r.sentiment], ['Intent', r.intent]].map(([k, v]) => <div key={k}><dt className="text-xs text-ink-2">{k}</dt><dd>{v}</dd></div>)}</dl></> : <p className="text-sm text-ink-2">This comment is no longer in the workspace.</p>}</Modal>;
}

function ImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const wsId = useWsId();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; x: Extracted } | null>(null);
  const [text, setText] = useState('');
  const [map, setMap] = useState({ text: '', source: '', segment: '', date: '' });
  const [o, setO] = useState({ redact: true, dedupe: true, source: 'Interview', segment: '' });
  const [prog, setProg] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const [drag, setDrag] = useState(false);
  const read = async (f?: File) => {
    if (!f) return;
    setErr(''); setProg(0.1);
    try {
      const x = await extractFile(f);
      const g = (re: RegExp) => x.columns?.find((c) => re.test(c)) ?? '';
      const longest = x.columns?.slice().sort((a, b) => len(x, b) - len(x, a))[0] ?? '';
      setMap({ text: g(/^(text|feedback|comment|comments|review|message|body|verbatim|response|description)$/i) || longest, source: g(/source|channel|type/i), segment: g(/segment|plan|tier|customer.?type|industry/i), date: g(/date|created|time/i) });
      setFile({ name: f.name, x });
    } catch (e) { setErr(e instanceof Error ? e.message : 'The file could not be read.'); } finally { setProg(null); }
  };
  const raw: RawRow[] = file?.x.kind === 'table' ? file.x.rows!.map((r) => ({ text: r[map.text] ?? '', source: map.source ? r[map.source] : o.source, segment: map.segment ? r[map.segment] : o.segment, date: map.date ? r[map.date] : '' })) : splitText(file ? file.x.text : text).map((t) => ({ text: t, source: o.source, segment: o.segment }));
  const reset = () => { setFile(null); setText(''); setErr(''); setProg(null); };
  const go = async () => {
    setProg(0);
    try {
      const rep = await importFeedback(wsId, raw, { ...o, source: file && file.x.kind === 'table' ? 'Import' : o.source, onProgress: setProg });
      if (rep.added) { setProg(0.95); await regroup(wsId); }
      track('feedback_uploaded'); trackOnce('first_session_activated');
      await notify(wsId, 'Feedback imported', `${rep.added} added.`, '/app/feedback');
      if (file) await create('documents', wsId, { name: file.name, type: file.x.kind, size: file.x.text.length, text: file.x.kind === 'text' ? file.x.text.slice(0, 200000) : '' });
      const notes = [rep.duplicates && `${plural(rep.duplicates, 'duplicate')} skipped`, rep.empty && `${rep.empty} empty rows skipped`, rep.redacted && `private details removed from ${rep.redacted}`, rep.badDates && `${rep.badDates} unreadable dates set to today`, rep.flagged && `${rep.flagged} contain instructions and are treated as plain text`].filter(Boolean).join(', ');
      if (rep.added) toast.success(`${plural(rep.added, 'comment')} added`, { description: notes || undefined }); else toast.info('Nothing new was added', { description: notes });
      reset(); onOpenChange(false);
    } catch (e) { console.error(e); setErr('The import failed. Nothing was changed.'); setProg(null); }
  };
  const ready = raw.filter((r) => r.text.trim()).length;
  return (
    <Modal wide open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) reset(); }} title="Add customer feedback" description="Files are read inside this browser. Nothing is uploaded. Up to 15 MB and 20,000 rows."
      footer={<>{file && <Button onClick={reset}>Choose another file</Button>}<Button variant="primary" disabled={!ready || prog !== null} onClick={() => void go()}>Add {ready ? num(ready, 0) : ''} {ready === 1 ? 'comment' : 'comments'}</Button></>}>
      <div className="space-y-4">
        {err && <Notice tone="bad" title="That did not work">{err}</Notice>}
        {!file && <>
          <button type="button" onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); void read(e.dataTransfer.files[0]); }} className={cn('flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-line-strong/60 px-6 py-8 text-sm hover:bg-muted', drag && 'border-accent-strong bg-accent-soft')}><Upload className="size-5 text-ink-2" /><strong>Drop a file here, or choose one</strong><span className="text-ink-2">CSV, XLSX, PDF, JSON, TXT, MD, VTT</span></button>
          <input ref={input} type="file" data-testid="feedback-file" className="hidden" accept=".csv,.tsv,.xlsx,.xls,.pdf,.json,.txt,.md,.vtt,.srt" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ''; }} />
          <Field label="Or paste text" hint="Separate comments with a blank line, or put one on each line."><Textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        </>}
        {file?.x.kind === 'table' && <><p className="text-sm"><strong>{file.name}</strong>, {plural(file.x.rows!.length, 'row')}{file.x.truncated && ' (only the first 20,000 are used)'}. Check which column holds what.</p><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{(['text', 'source', 'segment', 'date'] as const).map((k) => <Field key={k} label={{ text: 'Comment', source: 'Source', segment: 'Segment', date: 'Date' }[k]}><Select value={map[k]} onChange={(e) => setMap({ ...map, [k]: e.target.value })}>{k !== 'text' && <option value="">None</option>}{file.x.columns!.map((c) => <option key={c}>{c}</option>)}</Select></Field>)}</div></>}
        {file?.x.kind === 'text' && <p className="text-sm"><strong>{file.name}</strong> was split into {plural(raw.length, 'comment')} by paragraph.</p>}
        {ready > 0 && <div><p className="mb-1 text-[13px] font-medium">Preview</p><ul className="max-h-40 overflow-y-auto rounded-lg border border-line text-[13px]">{raw.slice(0, 5).map((r, i) => <li key={i} className="border-b border-line px-3 py-2 last:border-0">{r.text.slice(0, 180) || <em className="text-ink-2">empty</em>}</li>)}</ul></div>}
        {file?.x.kind !== 'table' && <div className="grid grid-cols-2 gap-3"><Field label="Source"><Select value={o.source} onChange={(e) => setO({ ...o, source: e.target.value })}>{['Interview', 'Survey', 'Support ticket', 'Review', 'Sales call', 'Other'].map((x) => <option key={x}>{x}</option>)}</Select></Field><Field label="Segment"><Input value={o.segment} onChange={(e) => setO({ ...o, segment: e.target.value })} placeholder="Small business" /></Field></div>}
        <Toggle label="Remove private details" hint="Replaces emails, phone numbers, card numbers and IP addresses before saving. Names are not detected." checked={o.redact} onChange={(v) => setO({ ...o, redact: v })} />
        <Toggle label="Skip duplicates" checked={o.dedupe} onChange={(v) => setO({ ...o, dedupe: v })} />
        {prog !== null && <div><Meter value={prog} label="Import progress" /><p className="mt-1 text-xs text-ink-2">Reading and grouping</p></div>}
      </div>
    </Modal>
  );
}
const len = (x: Extracted, c: string) => x.rows!.slice(0, 30).reduce((a, r) => a + (r[c]?.length ?? 0), 0);
