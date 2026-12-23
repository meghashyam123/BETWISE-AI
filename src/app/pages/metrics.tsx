import { LineChart, Plus, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { mean, standardDeviation } from 'simple-statistics';
import { Lines } from '@/components/charts';
import { DeleteButton } from '@/components/common';
import { Badge, Button, Empty, Field, Input, Modal, Notice, NumberInput, PageHead, Panel, Select, Stat, Textarea, Toggle } from '@/components/ui';
import { create, db, remove, uid, useRows, useWsId } from '@/db';
import type { Metric } from '@/db/types';
import { extractFile } from '@/lib/files';
import { parseDate } from '@/lib/feedback';
import { date, download, fromDay, isoDay, money, num, pct, plural, toCsv } from '@/lib/utils';

const F = { pct: (n: number | null) => pct(n, 1), money: (n: number | null) => money(n), num: (n: number | null) => num(n) };
const SUGGEST: [string, Metric['unit'], string, boolean][] = [['Activation rate', 'pct', 'New accounts that complete the first key action within 7 days.', true], ['Monthly churn', 'pct', 'Customers who cancel in a month divided by customers at its start.', false], ['Monthly recurring revenue', 'money', 'Normalized monthly value of all active subscriptions.', true], ['Weekly active accounts', 'num', 'Accounts with at least one key action in the week.', true]];
export default function Metrics() {
  const ms = useRows('metrics').slice().sort((a, b) => a.createdAt - b.createdAt), obs = useRows('observations');
  const wsId = useWsId();
  const [id, setId] = useState('');
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: '', unit: 'pct' as Metric['unit'], definition: '', higherIsBetter: true });
  const [day, setDay] = useState(isoDay(Date.now())), [val, setVal] = useState<number | null>(null), [seg, setSeg] = useState('');
  const m = ms.find((x) => x.id === id) ?? ms[0];
  const mine = useMemo(() => obs.filter((o) => o.metricId === m?.id && (!seg || o.segment === seg)).sort((a, b) => a.date - b.date), [obs, m, seg]);
  const segs = [...new Set(obs.filter((o) => o.metricId === m?.id).map((o) => o.segment).filter(Boolean))];
  const last = mine.at(-1), prev = mine.at(-2), first = mine[0];
  const odd = mine.length >= 8 && last ? (() => { const v = mine.slice(0, -1).map((o) => o.value), s = standardDeviation(v); return s > 0 && Math.abs(last.value - mean(v)) > 2.5 * s; })() : false;
  const save = async (x = f) => { const n = await create('metrics', wsId, x); setId(n); setOpen(false); setF({ name: '', unit: 'pct', definition: '', higherIsBetter: true }); };
  const imp = async (file?: File) => {
    if (!file) return;
    try {
      const x = await extractFile(file);
      if (x.kind !== 'table') throw new Error('Use a CSV or Excel file with a date column and one column per metric.');
      const dc = x.columns!.find((c) => /date|day|week|month/i.test(c)); if (!dc) throw new Error('No date column was found.');
      let n = 0;
      for (const c of x.columns!.filter((q) => q !== dc)) {
        const pts = x.rows!.map((r) => ({ d: parseDate(r[dc]), raw: (r[c] ?? '').trim() })).map((p) => ({ d: p.d, v: p.raw ? Number(p.raw.replace(/[%$€£,\s]/g, '')) / (p.raw.endsWith('%') ? 100 : 1) : NaN })).filter((p) => p.d !== null && Number.isFinite(p.v));
        if (pts.length < 1) continue;
        const isPct = x.rows!.some((r) => (r[c] ?? '').trim().endsWith('%'));
        const mid = ms.find((q) => q.name.toLowerCase() === c.toLowerCase())?.id ?? (await create('metrics', wsId, { name: c, unit: isPct ? 'pct' : /revenue|mrr|arr|cost|price/i.test(c) ? 'money' : 'num', definition: '', higherIsBetter: !/churn|cost|error|bounce/i.test(c) }));
        const now = Date.now();
        await db.t('observations').bulkAdd(pts.map((p) => ({ id: uid(), wsId, createdAt: now, updatedAt: now, metricId: mid, date: p.d!, value: p.v, segment: '' }))); n += pts.length;
      }
      if (!n) throw new Error('No numeric columns were found.');
      toast.success(`${plural(n, 'value')} imported`);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'That file could not be read.'); }
  };
  const good = (a: number, b: number) => (a === b ? 'neutral' : (b > a) === m!.higherIsBetter ? 'ok' : 'bad');
  return (
    <>
      <PageHead title="Product Analytics" sub="Track the few numbers your decisions depend on." actions={<><label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm font-medium focus-within:outline-2 focus-within:outline-accent hover:bg-muted"><Upload className="size-4" />Import<input type="file" accept=".csv,.xlsx" className="sr-only" onChange={(e) => { void imp(e.target.files?.[0]); e.target.value = ''; }} /></label><Button variant="primary" onClick={() => setOpen(true)}><Plus />Add metric</Button></>} />
      {!m ? <Empty icon={LineChart} title="No metrics yet" body="Add one by hand, or import a spreadsheet with a date column and one column per metric." action={SUGGEST.map((s) => <Button key={s[0]} size="sm" onClick={() => void save({ name: s[0], unit: s[1], definition: s[2], higherIsBetter: s[3] })}>{s[0]}</Button>)} /> : <>
        <div className="mb-5 grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(210px,1fr))' }}>{ms.map((x) => { const l = obs.filter((o) => o.metricId === x.id).sort((a, b) => a.date - b.date), z = l.at(-1), y = l.at(-2); return <button key={x.id} type="button" aria-pressed={x.id === m.id} onClick={() => { setId(x.id); setSeg(''); }} className={`rounded-xl border bg-surface p-4 text-left shadow-card ${x.id === m.id ? 'border-accent-strong' : 'border-line hover:border-line-strong'}`}><span className="text-[13px] text-ink-2">{x.name}</span><span className="block text-xl font-semibold">{F[x.unit](z?.value ?? null)}</span>{z && y && <span className="text-xs text-ink-2">{z.value >= y.value ? '+' : ''}{y.value ? pct((z.value - y.value) / Math.abs(y.value)) : '–'} since last</span>}</button>; })}</div>
        <Panel title={m.name} sub={m.definition || 'No definition written yet.'} actions={<>{!!segs.length && <Select aria-label="Segment" value={seg} onChange={(e) => setSeg(e.target.value)} className="w-36"><option value="">All segments</option>{segs.map((s) => <option key={s}>{s}</option>)}</Select>}<Button size="sm" onClick={() => download('metric.csv', toCsv(['Date', m.name, 'Segment'], mine.map((o) => [isoDay(o.date), o.value, o.segment])), 'text/csv')}>CSV</Button><DeleteButton what={m.name} body="Its values are deleted too." onConfirm={() => void remove('metrics', m.id)} /></>}>
          {mine.length ? <><Lines data={mine.map((o) => ({ d: date(o.date, { month: 'short', year: '2-digit', day: 'numeric' }), v: o.value }))} x="d" ys={[{ key: 'v', label: m.name }]} f={(n) => F[m.unit](Number(n))} summary={`${m.name} from ${F[m.unit](first!.value)} to ${F[m.unit](last!.value)}`} /><div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4"><Stat label="Latest" value={F[m.unit](last!.value)} sub={date(last!.date)} />{prev && <Stat label="Since last" value={<Badge tone={good(prev.value, last!.value)}>{F[m.unit](last!.value - prev.value)}</Badge>} />}<Stat label="Since start" value={<Badge tone={good(first!.value, last!.value)}>{first!.value ? pct((last!.value - first!.value) / Math.abs(first!.value)) : '–'}</Badge>} /><Stat label="Data points" value={mine.length} /></div>{odd && <div className="mt-4"><Notice tone="warn" title="The latest value is unusual">It sits more than 2.5 standard deviations from the earlier average. Check the data before acting on it.</Notice></div>}</> : <p className="text-sm text-ink-2">No values yet. Add the first one below.</p>}
          <form className="mt-5 flex flex-wrap items-end gap-3 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); if (val === null) return; void create('observations', wsId, { metricId: m.id, date: fromDay(day), value: val, segment: seg }).then(() => { setVal(null); toast.success('Value added'); }); }}><Field label="Date"><Input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} /></Field><Field label="Value"><NumberInput key={`${m.id}${mine.length}`} pct={m.unit === 'pct'} label="Value" value={val} onChange={setVal} /></Field><Button type="submit" disabled={val === null}>Add value</Button></form>
        </Panel></>}
      <Modal open={open} onOpenChange={setOpen} title="Add metric" footer={<Button variant="primary" disabled={!f.name.trim()} onClick={() => void save()}>Add metric</Button>}><div className="space-y-4"><Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Unit"><Select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value as Metric['unit'] })}><option value="pct">Percentage</option><option value="money">Money</option><option value="num">Number</option></Select></Field><Field label="Definition" hint="Write exactly what is counted, so the number means the same thing next quarter."><Textarea value={f.definition} onChange={(e) => setF({ ...f, definition: e.target.value })} /></Field><Toggle label="Higher is better" checked={f.higherIsBetter} onChange={(v) => setF({ ...f, higherIsBetter: v })} /></div></Modal>
    </>
  );
}
