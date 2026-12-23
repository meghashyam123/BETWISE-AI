import { closestCorners, DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { CalendarRange, Download, GripVertical, Plus, Split, Upload } from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { DeleteButton } from '@/components/common';
import { Badge, Button, Card, DataTable, Empty, Field, Input, Menu, Meter, Modal, Notice, NumberInput, PageHead, Panel, Range, Segmented, Select } from '@/components/ui';
import { hasCycle } from '@/engine/prioritization';
import { create, remove, update, useRows, useWsId } from '@/db';
import type { RoadItem, RoadType } from '@/db/types';
import { parseCsv } from '@/lib/files';
import { cn, date, download, fromDay, isoDay, num, pct, plural, toCsv } from '@/lib/utils';

const LANES = { now: 'Now', next: 'Next', later: 'Later' } as const;
const STATUS = { todo: 'To do', doing: 'In progress', review: 'In review', done: 'Done' } as const;
const TYPES: RoadType[] = ['initiative', 'epic', 'story', 'task', 'milestone'];
const RT = { low: 'ok', medium: 'warn', high: 'bad' } as const;
const DAY = 864e5;
type View = 'lanes' | 'kanban' | 'timeline' | 'calendar' | 'quarter' | 'table';
export default function Roadmap() {
  const rows = useRows('roadmap').slice().sort((a, b) => a.order - b.order);
  const wsId = useWsId();
  const [view, setView] = useState<View>('lanes');
  const [edit, setEdit] = useState<string | null>(null);
  const [team, setTeam] = useState(3);
  const file = useRef<HTMLInputElement>(null);
  const cur = rows.find((r) => r.id === edit);
  const top = rows.filter((r) => !r.parentId);
  const add = async (p: Partial<RoadItem> = {}) => { const id = await create('roadmap', wsId, { title: 'New initiative', type: 'initiative', lane: 'next', status: 'todo', start: Date.now(), end: Date.now() + 28 * DAY, owner: '', effort: 4, progress: 0, objective: '', keyResult: '', dependsOn: [], risk: 'medium', priority: 3, order: Date.now(), ...p }); setEdit(id); };
  const issues = useMemo(() => {
    const out: string[] = [];
    const by = new Map(rows.map((r) => [r.id, r]));
    rows.forEach((r) => r.dependsOn.forEach((d) => { const x = by.get(d); if (x && x.end > r.start && r.status !== 'done') out.push(`“${r.title}” starts before “${x.title}” finishes.`); }));
    if (hasCycle(rows)) out.push('Some dependencies form a loop.');
    return out;
  }, [rows]);
  const imp = async (f?: File) => {
    if (!f) return;
    try {
      const raw = f.name.endsWith('.json') ? (JSON.parse(await f.text()) as Record<string, string>[]) : await parseCsv(await f.text());
      if (!Array.isArray(raw)) throw new Error('Expected a list of items.');
      let n = 0;
      for (const r of raw.slice(0, 1000)) {
        const g = (k: string) => String(Object.entries(r).find(([x]) => x.toLowerCase() === k)?.[1] ?? '').trim();
        const title = g('title') || g('summary') || g('name');
        if (!title) continue;
        const s = Date.parse(g('start')), e = Date.parse(g('end'));
        const pick = <X extends string>(v: string, o: readonly X[], d: X) => (o.includes(v.toLowerCase() as X) ? (v.toLowerCase() as X) : d);
        await create('roadmap', wsId, { title, type: pick(g('type'), TYPES, 'initiative'), lane: pick(g('lane'), ['now', 'next', 'later'], 'next'), status: pick(g('status'), ['todo', 'doing', 'review', 'done'], 'todo'), start: s || Date.now(), end: Math.max(e || 0, (s || Date.now()) + DAY), owner: g('owner'), effort: Math.max(0, Number(g('effort')) || 0), progress: Math.min(1, Math.max(0, Number(g('progress')) || 0)), objective: g('objective'), keyResult: g('key result'), dependsOn: [], risk: pick(g('risk'), ['low', 'medium', 'high'], 'medium'), priority: Number(g('priority')) || 3, order: Date.now() + n });
        n++;
      }
      toast[n ? 'success' : 'error'](n ? `${plural(n, 'item')} imported` : 'No items had a title column.');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'That file could not be read.'); }
  };
  const csv = () => download('roadmap.csv', toCsv(['Title', 'Type', 'Lane', 'Status', 'Start', 'End', 'Owner', 'Effort', 'Progress', 'Objective', 'Key result', 'Risk', 'Priority'], rows.map((r) => [r.title, r.type, r.lane, r.status, isoDay(r.start), isoDay(r.end), r.owner, r.effort, r.progress, r.objective, r.keyResult, r.risk, r.priority])), 'text/csv');
  const share = (list: RoadItem[]) => list.reduce((a, r) => a + r.effort, 0);
  const now = top.filter((r) => r.lane === 'now' && r.status !== 'done');
  const span = now.length ? Math.max(1, (Math.max(...now.map((r) => r.end)) - Date.now()) / (7 * DAY)) : 0;
  const cap = team * span * 0.8;
  return (
    <>
      <PageHead title="Product Roadmap" sub="What is happening now, what comes next, and what it depends on." actions={<><Menu trigger={<Button><Download />Import or export</Button>} items={[{ label: 'Export CSV', onSelect: csv }, { label: 'Export JSON', onSelect: () => download('roadmap.json', JSON.stringify(rows, null, 2), 'application/json') }, { label: 'Import CSV or JSON', icon: Upload, onSelect: () => file.current?.click() }]} /><input ref={file} type="file" className="hidden" accept=".csv,.json" onChange={(e) => { void imp(e.target.files?.[0]); e.target.value = ''; }} /><Button variant="primary" onClick={() => void add()}><Plus />Add initiative</Button></>} />
      {!rows.length ? <Empty icon={CalendarRange} title="Nothing planned yet" body="Approve a decision and send it here, or add an initiative yourself." action={<Button variant="primary" onClick={() => void add()}>Add initiative</Button>} /> : <>
        <div className="mb-4 flex flex-wrap items-center gap-3"><Segmented<View> label="View" value={view} onChange={setView} options={[{ id: 'lanes', label: 'Now, Next, Later' }, { id: 'kanban', label: 'Kanban' }, { id: 'timeline', label: 'Timeline' }, { id: 'calendar', label: 'Calendar' }, { id: 'quarter', label: 'Quarters' }, { id: 'table', label: 'Table' }]} /></div>
        {!!issues.length && <div className="mb-4"><Notice tone="warn" title={plural(issues.length, 'schedule conflict')}>{issues.slice(0, 3).join(' ')}</Notice></div>}
        {view === 'lanes' && <Board cols={LANES} rows={top} by="lane" open={setEdit} all={rows} />}
        {view === 'kanban' && <Board cols={STATUS} rows={top} by="status" open={setEdit} all={rows} />}
        {view === 'timeline' && <Timeline rows={rows} open={setEdit} />}
        {view === 'calendar' && <Calendar rows={rows} open={setEdit} />}
        {view === 'quarter' && <Quarters rows={top} open={setEdit} />}
        {view === 'table' && <Card className="p-5"><DataTable<RoadItem> rows={rows} caption="Roadmap items" search={(r) => r.title} onRow={(r) => setEdit(r.id)} cols={[{ key: 'title', label: 'Item', sort: (r) => r.title, className: 'min-w-52 font-medium' }, { key: 'type', label: 'Type', sort: (r) => r.type }, { key: 'status', label: 'Status', sort: (r) => r.status, render: (r) => STATUS[r.status] }, { key: 'owner', label: 'Owner', sort: (r) => r.owner }, { key: 'start', label: 'Start', sort: (r) => r.start, render: (r) => date(r.start) }, { key: 'end', label: 'End', sort: (r) => r.end, render: (r) => date(r.end) }, { key: 'effort', label: 'Engineer-weeks', align: 'right', sort: (r) => r.effort }, { key: 'progress', label: 'Progress', align: 'right', sort: (r) => r.progress, render: (r) => pct(r.progress, 0) }, { key: 'risk', label: 'Risk', render: (r) => <Badge tone={RT[r.risk]}>{r.risk}</Badge> }]} /></Card>}
        <Panel title="Capacity for “Now”" className="mt-5"><div className="grid gap-4 sm:grid-cols-[220px_1fr]"><Field label="Engineers"><NumberInput label="Engineers" min={0} value={team} onChange={setTeam} /></Field><div><p className="text-sm">{num(share(now))} engineer-weeks planned against {num(cap)} available until the last item ends, at 80% focus.</p><div className="mt-2"><Meter label="Capacity used" value={cap ? share(now) / cap : 0} tone={share(now) > cap ? 'bad' : share(now) > cap * 0.85 ? 'warn' : 'ok'} /></div>{share(now) > cap && now.length > 0 && <p className="mt-2 text-[13px] text-bad">Overcommitted by {num(share(now) - cap)} engineer-weeks.</p>}</div></div></Panel>
      </>}
      {cur && <Edit r={cur} rows={rows} onClose={() => setEdit(null)} addChild={(type) => void add({ parentId: cur.id, type, title: `New ${type}`, lane: cur.lane, start: cur.start, end: cur.end, effort: 1, objective: cur.objective, decisionId: cur.decisionId })} open={setEdit} />}
    </>
  );
}
function Board<K extends 'lane' | 'status'>({ cols, rows, by, open, all }: { cols: Record<string, string>; rows: RoadItem[]; by: K; open: (id: string) => void; all: RoadItem[] }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  return <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={({ active, over }) => { if (over) void update('roadmap', String(active.id), { [by]: over.id, ...(by === 'status' && over.id === 'done' ? { progress: 1 } : {}) } as Partial<RoadItem>); }}><div className="grid gap-4" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(240px, 1fr))` }}>{Object.entries(cols).map(([k, l]) => <Drop key={k} id={k} label={l} n={rows.filter((r) => r[by] === k).length}>{rows.filter((r) => r[by] === k).map((r) => <DragCard key={r.id} r={r} open={open} kids={all.filter((x) => x.parentId === r.id).length} />)}</Drop>)}</div></DndContext>;
}
function Drop({ id, label, n, children }: { id: string; label: string; n: number; children: ReactNode }) {
  const d = useDroppable({ id });
  return <section ref={d.setNodeRef} aria-label={label} className={cn('min-h-40 rounded-xl bg-muted/60 p-3', d.isOver && 'outline-2 outline-dashed outline-accent')}><h2 className="mb-2 flex justify-between text-sm font-semibold">{label}<span className="font-normal text-ink-2">{n}</span></h2><div className="space-y-2">{children}</div></section>;
}
function DragCard({ r, open, kids }: { r: RoadItem; open: (id: string) => void; kids: number }) {
  const d = useDraggable({ id: r.id });
  return <div ref={d.setNodeRef} style={d.transform ? { transform: `translate(${d.transform.x}px,${d.transform.y}px)`, zIndex: 20, position: 'relative' } : undefined} className={cn('rounded-lg border border-line bg-surface p-3 shadow-card', d.isDragging && 'shadow-pop')}><div className="flex items-start gap-1.5"><button type="button" aria-label={`Move ${r.title}`} className="mt-0.5 cursor-grab rounded text-ink-2" {...d.attributes} {...d.listeners}><GripVertical className="size-4" /></button><button type="button" onClick={() => open(r.id)} className="flex-1 text-left text-sm font-medium hover:underline">{r.title}</button></div>{r.objective && <p className="mt-1 text-[13px] text-ink-2">{r.objective}</p>}<div className="mt-2 flex flex-wrap gap-1.5">{r.owner && <Badge>{r.owner}</Badge>}<Badge>{num(r.effort)} wk</Badge><Badge tone={RT[r.risk]}>{r.risk} risk</Badge>{kids > 0 && <Badge>{kids} inside</Badge>}</div>{r.progress > 0 && <div className="mt-2.5"><Meter label={`${r.title} progress`} value={r.progress} tone={r.progress === 1 ? 'ok' : 'accent'} /></div>}</div>;
}
function Timeline({ rows, open }: { rows: RoadItem[]; open: (id: string) => void }) {
  const lo = Math.min(...rows.map((r) => r.start)) - 7 * DAY, hi = Math.max(...rows.map((r) => r.end)) + 14 * DAY;
  const p = (t: number) => ((t - lo) / (hi - lo)) * 100;
  const months: number[] = [];
  for (const d = new Date(lo); d.getTime() < hi; d.setMonth(d.getMonth() + 1, 1)) if (d.getDate() === 1) months.push(d.getTime());
  const C = { todo: 'var(--line-strong)', doing: 'var(--s1)', review: 'var(--s3)', done: '#16a34a' };
  const name = new Map(rows.map((r) => [r.id, r.title]));
  return <Panel title="Timeline" sub="Bar color shows status. Dependencies are named under each item."><div className="overflow-x-auto"><div className="relative min-w-[760px] pt-6">{months.map((m) => <div key={m} className="absolute bottom-0 top-0 border-l border-line pl-1 text-xs text-ink-2" style={{ left: `calc(200px + (100% - 200px) * ${p(m) / 100})` }}>{date(m, { month: 'short', year: '2-digit' })}</div>)}<div className="absolute bottom-0 top-5 w-0.5 bg-[#dc2626]" style={{ left: `calc(200px + (100% - 200px) * ${p(Date.now()) / 100})` }}><span className="absolute -top-0.5 left-1 text-xs text-bad">Today</span></div><ul className="relative space-y-1.5 pt-3">{[...rows].sort((a, b) => a.start - b.start).map((r) => <li key={r.id} className="grid grid-cols-[200px_1fr] items-center"><button type="button" onClick={() => open(r.id)} className="z-10 truncate bg-surface pr-3 text-left text-[13px] font-medium hover:underline">{r.title}{!!r.dependsOn.length && <span className="block truncate text-xs font-normal text-ink-2">after {r.dependsOn.map((d) => name.get(d)).filter(Boolean).join(', ')}</span>}</button><div className="relative h-8"><button type="button" aria-label={`${r.title}, ${date(r.start)} to ${date(r.end)}`} onClick={() => open(r.id)} className="absolute top-1 h-6 overflow-hidden rounded-md" style={{ left: `${p(r.start)}%`, width: `${Math.max(1, p(r.end) - p(r.start))}%`, background: `color-mix(in srgb, ${C[r.status]} 30%, var(--surface))` }}><span className="block h-full" style={{ width: `${r.progress * 100}%`, background: C[r.status] }} /></button></div></li>)}</ul></div></div><p className="mt-3 flex flex-wrap gap-3 text-xs text-ink-2">{Object.entries(STATUS).map(([k, v]) => <span key={k} className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm" style={{ background: C[k as keyof typeof C] }} />{v}</span>)}</p></Panel>;
}
function Calendar({ rows, open }: { rows: RoadItem[]; open: (id: string) => void }) {
  const [m, setM] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const first = (m.getDay() + 6) % 7, n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const same = (t: number, d: number) => { const x = new Date(t); return x.getFullYear() === m.getFullYear() && x.getMonth() === m.getMonth() && x.getDate() === d; };
  return <Panel title={date(m.getTime(), { month: 'long', year: 'numeric' })} actions={<><Button size="sm" onClick={() => setM(new Date(m.getFullYear(), m.getMonth() - 1, 1))}>Previous</Button><Button size="sm" onClick={() => setM(new Date(m.getFullYear(), m.getMonth() + 1, 1))}>Next</Button></>}><div className="overflow-x-auto"><div className="grid min-w-[700px] grid-cols-7 gap-px rounded-lg border border-line bg-line">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="bg-surface px-2 py-1 text-xs text-ink-2">{d}</div>)}{Array.from({ length: first }, (_, i) => <div key={`e${i}`} className="bg-muted/60" />)}{Array.from({ length: n }, (_, i) => i + 1).map((d) => <div key={d} className="min-h-20 bg-surface p-1.5 text-xs"><span className="text-ink-2">{d}</span>{rows.flatMap((r) => [same(r.start, d) && <button key={`${r.id}s`} type="button" onClick={() => open(r.id)} className="mt-1 block w-full truncate rounded bg-accent-soft px-1 text-left text-accent-ink">Start: {r.title}</button>, same(r.end, d) && <button key={`${r.id}e`} type="button" onClick={() => open(r.id)} className="mt-1 block w-full truncate rounded bg-teal-soft px-1 text-left text-teal-ink">Due: {r.title}</button>])}</div>)}</div></div></Panel>;
}
function Quarters({ rows, open }: { rows: RoadItem[]; open: (id: string) => void }) {
  const q = (t: number) => { const d = new Date(t); return `${d.getFullYear()} Q${Math.floor(d.getMonth() / 3) + 1}`; };
  const all = [...new Set(rows.flatMap((r) => { const out: string[] = []; for (const d = new Date(r.start); d.getTime() <= r.end; d.setMonth(d.getMonth() + 1, 1)) out.push(q(d.getTime())); out.push(q(r.end)); return out; }))].sort();
  const obj = [...new Set(rows.map((r) => r.objective || 'No objective'))];
  return <Panel title="Quarterly roadmap" sub="Initiatives by objective and the quarters they span."><div className="overflow-x-auto"><table className="w-full min-w-[640px] text-[13px]"><thead><tr className="border-b border-line text-left text-ink-2"><th scope="col" className="py-2 font-medium">Objective</th>{all.map((x) => <th key={x} scope="col" className="px-2 font-medium">{x}</th>)}</tr></thead><tbody>{obj.map((o) => <tr key={o} className="border-b border-line align-top"><th scope="row" className="py-3 pr-3 text-left font-medium">{o}</th>{all.map((x) => <td key={x} className="space-y-1 px-2 py-2">{rows.filter((r) => (r.objective || 'No objective') === o && q(r.start) <= x && q(r.end) >= x).map((r) => <button key={r.id} type="button" onClick={() => open(r.id)} className="block w-full rounded-md bg-muted px-2 py-1 text-left hover:bg-accent-soft">{r.title}</button>)}</td>)}</tr>)}</tbody></table></div></Panel>;
}
function Edit({ r, rows, onClose, addChild, open }: { r: RoadItem; rows: RoadItem[]; onClose: () => void; addChild: (t: RoadType) => void; open: (id: string) => void }) {
  const set = (p: Partial<RoadItem>) => void update('roadmap', r.id, p);
  const kids = rows.filter((x) => x.parentId === r.id);
  const next: Partial<Record<RoadType, RoadType>> = { initiative: 'epic', epic: 'story', story: 'task' };
  const wsId = useWsId();
  const breakdown = async () => {
    const parts = [['Discovery and design', 0.2], ['Core build', 0.5], ['Quality and rollout', 0.3]] as const;
    let t = r.start;
    for (const [i, [n, s]] of parts.entries()) { const e = t + (r.end - r.start) * s; await create('roadmap', wsId, { title: `${r.title}: ${n.toLowerCase()}`, type: 'epic', parentId: r.id, lane: r.lane, status: 'todo', start: t, end: e, owner: r.owner, effort: +(r.effort * s).toFixed(1), progress: 0, objective: r.objective, keyResult: r.keyResult, dependsOn: [], risk: r.risk, priority: r.priority, decisionId: r.decisionId, order: Date.now() + i }); t = e; }
    await create('roadmap', wsId, { title: `${r.title}: release`, type: 'milestone', parentId: r.id, lane: r.lane, status: 'todo', start: r.end - DAY, end: r.end, owner: r.owner, effort: 0, progress: 0, objective: r.objective, keyResult: r.keyResult, dependsOn: [], risk: r.risk, priority: r.priority, decisionId: r.decisionId, order: Date.now() + 9 });
    toast.success('Split into three epics and a release milestone. The split of effort is a starting point.');
  };
  return <Modal wide open onOpenChange={(o) => !o && onClose()} title={r.title} description={r.decisionId ? <Link className="text-accent-ink underline" to={`/app/lab/${r.decisionId}`}>Open the decision behind this</Link> : undefined} footer={<><DeleteButton icon={false} what="this item" body={kids.length ? `${plural(kids.length, 'item')} inside it will be deleted too.` : undefined} onConfirm={() => { kids.forEach((k) => void remove('roadmap', k.id)); void remove('roadmap', r.id); onClose(); }} /><Button variant="primary" onClick={onClose}>Done</Button></>}>
    <div className="grid gap-4 sm:grid-cols-3">
      <Field label="Title" className="sm:col-span-2"><Input defaultValue={r.title} key={r.id} onBlur={(e) => set({ title: e.target.value || r.title })} /></Field><Field label="Type"><Select value={r.type} onChange={(e) => set({ type: e.target.value as RoadType })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</Select></Field>
      <Field label="Status"><Select value={r.status} onChange={(e) => set({ status: e.target.value as never, ...(e.target.value === 'done' ? { progress: 1 } : {}) })}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field><Field label="Horizon"><Select value={r.lane} onChange={(e) => set({ lane: e.target.value as never })}>{Object.entries(LANES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field><Field label="Owner"><Input defaultValue={r.owner} key={`o${r.id}`} onBlur={(e) => set({ owner: e.target.value })} /></Field>
      <Field label="Start"><Input type="date" value={isoDay(r.start)} onChange={(e) => e.target.value && set({ start: fromDay(e.target.value), end: Math.max(r.end, fromDay(e.target.value) + DAY) })} /></Field><Field label="End"><Input type="date" min={isoDay(r.start)} value={isoDay(r.end)} onChange={(e) => e.target.value && fromDay(e.target.value) >= r.start - DAY && set({ end: fromDay(e.target.value) })} /></Field><Field label="Engineer-weeks"><NumberInput label="Effort" min={0} value={r.effort} onChange={(n) => set({ effort: n })} /></Field>
      <Range label="Progress" min={0} max={1} step={0.05} value={r.progress} format={(n) => pct(n, 0)} onChange={(n) => set({ progress: n })} /><Field label="Risk"><Select value={r.risk} onChange={(e) => set({ risk: e.target.value as never })}><option>low</option><option>medium</option><option>high</option></Select></Field><Field label="Priority"><NumberInput label="Priority" min={1} max={10} value={r.priority} onChange={(n) => set({ priority: Math.round(n) })} /></Field>
      <Field label="Objective"><Input defaultValue={r.objective} key={`b${r.id}`} onBlur={(e) => set({ objective: e.target.value })} /></Field><Field label="Key result"><Input defaultValue={r.keyResult} key={`k${r.id}`} onBlur={(e) => set({ keyResult: e.target.value })} /></Field><Field label="Release"><Input defaultValue={r.release ?? ''} key={`l${r.id}`} onBlur={(e) => set({ release: e.target.value })} /></Field>
      <Field label="Depends on" className="sm:col-span-3"><Select value="" onChange={(e) => e.target.value && set({ dependsOn: [...r.dependsOn, e.target.value] })}><option value="">Add a dependency…</option>{rows.filter((x) => x.id !== r.id && !r.dependsOn.includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</Select><span className="mt-2 flex flex-wrap gap-1.5">{r.dependsOn.map((d) => <Button key={d} size="sm" onClick={() => set({ dependsOn: r.dependsOn.filter((x) => x !== d) })}>{rows.find((x) => x.id === d)?.title ?? 'Deleted item'} ×</Button>)}</span></Field>
    </div>
    {next[r.type] && <div className="mt-6"><h3 className="mb-2 text-sm font-semibold">Inside this {r.type}</h3><ul className="space-y-1">{kids.map((k) => <li key={k.id}><button type="button" className="flex w-full justify-between rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted" onClick={() => open(k.id)}><span>{k.title}</span><span className="text-ink-2">{k.type}, {STATUS[k.status].toLowerCase()}</span></button></li>)}</ul><div className="mt-2 flex flex-wrap gap-2"><Button size="sm" onClick={() => addChild(next[r.type]!)}><Plus />Add {next[r.type]}</Button>{r.type === 'initiative' && !kids.length && <Button size="sm" onClick={() => void breakdown()}><Split />Split into epics and a milestone</Button>}</div></div>}
  </Modal>;
}
