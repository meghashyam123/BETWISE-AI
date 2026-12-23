import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, ListOrdered, Plus, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Quadrant } from '@/components/charts';
import { AddLine } from './opportunities';
import { DeleteButton, ExportMenu } from '@/components/common';
import { AutoText, Badge, Button, Empty, Field, IconButton, Input, Modal, Notice, NumberInput, OriginTag, PageHead, PageSkeleton, Panel, Select, Tabs } from '@/components/ui';
import { agreement, capacityPlan, dependencyWarnings, FRAMEWORKS, KANO_NAMES, kanoResult, newInitiative, rank, riceSensitivity, score, type Framework, type Initiative, type KanoClass } from '@/engine/prioritization';
import { create, remove, uid, useRows, useRowsState, useWsId } from '@/db';
import type { PriorityModel } from '@/db/types';
import type { ReportDoc } from '@/lib/report';
import { useDraft } from '@/lib/useDraft';
import { cn, date, download, num, pct, slug, toCsv } from '@/lib/utils';

type NK = 'reach' | 'impact' | 'confidence' | 'effort' | 'iceImpact' | 'iceConfidence' | 'iceEase' | 'businessValue' | 'timeCriticality' | 'riskReduction' | 'jobSize' | 'weeklyValue' | 'weeks' | 'value';
const COLS: Partial<Record<Framework, { k: NK; l: string; min?: number; max?: number; pct?: boolean }[]>> = {
  rice: [{ k: 'reach', l: 'Reach / quarter', min: 0 }, { k: 'impact', l: 'Impact (0.25–3)', min: 0, max: 3 }, { k: 'confidence', l: 'Confidence', min: 0, max: 1, pct: true }, { k: 'effort', l: 'Effort (person-months)', min: 0.1 }],
  ice: [{ k: 'iceImpact', l: 'Impact', min: 1, max: 10 }, { k: 'iceConfidence', l: 'Confidence', min: 1, max: 10 }, { k: 'iceEase', l: 'Ease', min: 1, max: 10 }],
  valueEffort: [{ k: 'value', l: 'Value (1–10)', min: 1, max: 10 }, { k: 'effort', l: 'Effort (person-months)', min: 0.1 }],
  cod: [{ k: 'weeklyValue', l: 'Value lost per week', min: 0 }, { k: 'weeks', l: 'Weeks of work', min: 0.1 }],
  wsjf: [{ k: 'businessValue', l: 'Business value', min: 1, max: 20 }, { k: 'timeCriticality', l: 'Time criticality', min: 1, max: 20 }, { k: 'riskReduction', l: 'Risk reduction', min: 1, max: 20 }, { k: 'jobSize', l: 'Job size', min: 1, max: 20 }],
};
const MOS = { must: 'Must have', should: 'Should have', could: 'Could have', wont: 'Won’t have now' } as const;
export default function Prioritization() {
  const models = useRowsState('priorityModels');
  const [id, setId] = useState<string | null>(null);
  const wsId = useWsId();
  const make = async (name = 'New list') => setId(await create('priorityModels', wsId, { name, items: [], criteria: [{ key: uid(), label: 'Customer value', weight: 5 }, { key: uid(), label: 'Strategic fit', weight: 3 }, { key: uid(), label: 'Ease', weight: 2 }], capacity: 6, manualOrder: [], overrides: [] }));
  if (!models) return <PageSkeleton />;
  const cur = models.find((m) => m.id === id) ?? models[0];
  return (
    <>
      <PageHead title="Prioritization" sub="Eight frameworks over one list, so you can see where they agree and which estimates decide the order." actions={<>{models.length > 1 && <Select aria-label="List" className="w-52" value={cur?.id} onChange={(e) => setId(e.target.value)}>{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>}<Button onClick={() => void make()}><Plus />New list</Button></>} />
      {cur ? <Model key={cur.id} id={cur.id} /> : <Empty icon={ListOrdered} title="No list yet" body="List what you could build next, estimate each once, and compare frameworks." action={<Button variant="primary" onClick={() => void make('Next quarter')}>Create a list</Button>} />}
    </>
  );
}
function Model({ id }: { id: string }) {
  const { row: m, patch } = useDraft('priorityModels', id);
  const themes = useRows('opportunities');
  const [fw, setFw] = useState<Framework>('rice');
  const [tab, setTab] = useState('score');
  const [why, setWhy] = useState<{ id: string; order: string[] } | null>(null);
  const [note, setNote] = useState('');
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  if (!m) return null;
  const F = FRAMEWORKS.find((f) => f.id === fw)!;
  const weights = Object.fromEntries(m.criteria.map((c) => [c.key, c.weight]));
  const ranked = rank(m.items, fw, weights);
  const auto = ranked.map((r) => r.item);
  const order = m.manualOrder.length ? [...m.manualOrder.map((x) => m.items.find((i) => i.id === x)).filter((x): x is Initiative => !!x), ...auto.filter((i) => !m.manualOrder.includes(i.id))] : auto;
  const warn = dependencyWarnings(order);
  const cap = capacityPlan(order, m.capacity);
  const set = (iid: string, p: Partial<Initiative>) => patch((x) => ({ items: x.items.map((i) => (i.id === iid ? { ...i, ...p } : i)) }));
  const add = (name: string) => patch((x) => ({ items: [...x.items, newInitiative(uid(), name)] }));
  const fmt = (s: number | null, i: Initiative) => (s === null ? '–' : fw === 'moscow' ? MOS[i.moscow!] : fw === 'kano' ? KANO_NAMES[kanoResult(i.kano)!.cls] : num(s, s < 10 ? 2 : 0));
  const doc = (): ReportDoc => ({ title: `Priorities: ${m.name}`, subtitle: `${F.name}, ${date(Date.now())}`, blocks: [{ t: 'h', l: 1, x: 'Ranking' }, { t: 'table', head: ['Rank', 'Initiative', F.name, 'Effort (person-months)', 'Fits capacity'], rows: order.map((i, n) => [String(n + 1), i.name, fmt(score(i, fw, weights), i), num(i.effort), cap[n]!.fits ? 'Yes' : 'No']) }, { t: 'h', l: 1, x: 'Method' }, { t: 'p', x: `${F.formula}. ${F.explain}` }, ...(m.overrides.length ? [{ t: 'h' as const, l: 1 as const, x: 'Manual changes' }, { t: 'ul' as const, x: m.overrides.map((o) => `${m.items.find((i) => i.id === o.itemId)?.name ?? 'Removed item'}: ${o.note} (${date(o.at)})`) }] : []), ...(warn.length ? [{ t: 'h' as const, l: 1 as const, x: 'Dependency warnings' }, { t: 'ul' as const, x: warn }] : [])] });
  const fresh = themes.filter((o) => !m.items.some((i) => i.name === (o.solutions[0]?.text || o.title)));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2"><AutoText aria-label="List name" value={m.name} onSave={(v) => patch({ name: v })} className="max-w-64 font-medium" /><ExportMenu size="md" doc={doc} raw={() => m} extra={[{ label: 'CSV', onSelect: () => download(`${slug(m.name)}.csv`, toCsv(['Rank', 'Initiative', ...FRAMEWORKS.map((f) => f.name)], order.map((i, n) => [n + 1, i.name, ...FRAMEWORKS.map((f) => score(i, f.id, weights) ?? '')])), 'text/csv') }]} />{!!fresh.length && <Button onClick={() => { patch((x) => ({ items: [...x.items, ...fresh.map((o) => ({ ...newInitiative(uid(), o.solutions[0]?.text || o.title), reach: o.reach ?? o.frequency, confidence: o.feedbackIds.length >= 10 ? 0.8 : o.feedbackIds.length >= 3 ? 0.5 : 0.3 }))] })); toast.success(`${fresh.length} added from opportunities`); }}><Upload />Import {fresh.length} from opportunities</Button>}<DeleteButton what="this list" icon={false} onConfirm={() => void remove('priorityModels', id)} /></div>
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'score', label: 'Score' }, { id: 'order', label: 'Order and capacity' }, { id: 'compare', label: 'Compare frameworks' }, { id: 'chart', label: 'Charts' }]}>
        {tab === 'score' && <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-[260px_1fr]"><Field label="Framework"><Select value={fw} onChange={(e) => setFw(e.target.value as Framework)}>{FRAMEWORKS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field><div className="text-[13px]"><p className="font-medium">{F.formula}</p><p className="text-ink-2">{F.explain} Needs: {F.needs}</p></div></div>
          <Panel title="Estimates" sub="Shared fields, such as effort, update every framework at once." actions={<OriginTag kind="user" />}>
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
            {m.items.length ? <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Estimates"><table className="w-full text-[13px]"><thead><tr className="border-b border-line text-left text-ink-2"><th scope="col" className="w-10 py-2 font-medium">#</th><th scope="col" className="min-w-52 pr-3 font-medium">Initiative</th>{COLS[fw]?.map((c) => <th key={c.k} scope="col" className="min-w-24 pr-3 font-medium">{c.l}</th>)}{fw === 'weighted' && m.criteria.map((c) => <th key={c.key} scope="col" className="min-w-28 pr-3 font-medium">{c.label} ({pct(c.weight / (m.criteria.reduce((a, x) => a + x.weight, 0) || 1), 0)})</th>)}{fw === 'moscow' && <th scope="col" className="font-medium">Category</th>}{fw === 'kano' && (Object.keys(KANO_NAMES) as KanoClass[]).map((k) => <th key={k} scope="col" className="pr-2 font-medium">{KANO_NAMES[k]}</th>)}<th scope="col" className="text-right font-medium">Result</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{ranked.map(({ item: i, score: s, rank: r }) => <tr key={i.id} className="border-b border-line last:border-0"><td className="py-2 tabular-nums text-ink-2">{r ?? '–'}</td><td className="pr-3"><AutoText aria-label="Initiative name" value={i.name} onSave={(v) => set(i.id, { name: v })} /></td>
                {COLS[fw]?.map((c) => <td key={c.k} className="pr-3"><NumberInput label={`${i.name}: ${c.l}`} value={i[c.k]} min={c.min} max={c.max} pct={c.pct} onChange={(n) => set(i.id, { [c.k]: n })} /></td>)}
                {fw === 'weighted' && m.criteria.map((c) => <td key={c.key} className="pr-3"><NumberInput label={`${i.name}: ${c.label}`} min={1} max={10} value={i.custom?.[c.key] ?? null} onChange={(n) => set(i.id, { custom: { ...i.custom, [c.key]: n } })} /></td>)}
                {fw === 'moscow' && <td><Select aria-label={`${i.name}: category`} className="w-40" value={i.moscow ?? ''} onChange={(e) => set(i.id, { moscow: (e.target.value || undefined) as Initiative['moscow'] })}><option value="">Not set</option>{Object.entries(MOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></td>}
                {fw === 'kano' && (Object.keys(KANO_NAMES) as KanoClass[]).map((k) => <td key={k} className="pr-2"><NumberInput label={`${i.name}: ${KANO_NAMES[k]} answers`} className="w-16" min={0} value={i.kano?.[k] ?? 0} onChange={(n) => set(i.id, { kano: { ...{ A: 0, O: 0, M: 0, I: 0, R: 0, Q: 0 }, ...i.kano, [k]: Math.round(n) } })} /></td>)}
                <td className="whitespace-nowrap pl-2 text-right font-semibold tabular-nums">{fmt(s, i)}</td><td className="text-right"><IconButton label={`Remove ${i.name}`} onClick={() => patch((x) => ({ items: x.items.filter((q) => q.id !== i.id), manualOrder: x.manualOrder.filter((q) => q !== i.id) }))}><Trash2 /></IconButton></td></tr>)}</tbody></table></div> : <p className="text-sm text-ink-2">Add the first initiative below.</p>}
            <AddLine placeholder="Add an initiative" onAdd={add} />
            {fw === 'kano' && <p className="mt-3 text-[13px] text-ink-2">Enter how many survey respondents fell in each class. A class appears after 10 answers. Without a survey, Kano has nothing to say.</p>}
          </Panel>
          {fw === 'weighted' && <Panel title="Your criteria"><ul className="space-y-2">{m.criteria.map((c) => <li key={c.key} className="grid grid-cols-[1fr_90px_auto] gap-2"><AutoText aria-label="Criterion" value={c.label} onSave={(v) => patch((x) => ({ criteria: x.criteria.map((q) => (q.key === c.key ? { ...q, label: v } : q)) }))} /><NumberInput label={`${c.label} weight`} min={0} max={100} value={c.weight} onChange={(n) => patch((x) => ({ criteria: x.criteria.map((q) => (q.key === c.key ? { ...q, weight: n } : q)) }))} /><IconButton label={`Remove ${c.label}`} disabled={m.criteria.length < 2} onClick={() => patch((x) => ({ criteria: x.criteria.filter((q) => q.key !== c.key) }))}><Trash2 /></IconButton></li>)}</ul><AddLine placeholder="Add a criterion" onAdd={(t) => patch((x) => ({ criteria: [...x.criteria, { key: uid(), label: t, weight: 3 }] }))} /></Panel>}
          {fw === 'rice' && m.items.length > 1 && <Panel title="How firm is this order?" sub="Rank range if effort and confidence for that item are 25% better or worse than you think." actions={<OriginTag kind="calculated" />}><ul className="space-y-2 text-sm">{riceSensitivity(m.items).sort((a, b) => a.now - b.now).map((s) => <li key={s.id} className="flex justify-between gap-3"><span>{s.now}. {m.items.find((i) => i.id === s.id)!.name}</span>{s.best === s.worst ? <Badge tone="ok">stays at {s.now}</Badge> : <Badge tone="warn">could be {s.best} to {s.worst}</Badge>}</li>)}</ul></Panel>}
        </div>}
        {tab === 'order' && <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
          <Panel title="Final order" sub={`Starts from ${F.name}. Drag, or focus a handle and use Space and the arrow keys. You will be asked why.`} actions={m.manualOrder.length ? <Button size="sm" onClick={() => patch({ manualOrder: [] })}>Return to calculated order</Button> : undefined}>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => { if (!over || active.id === over.id) return; const ids = order.map((i) => i.id); setWhy({ id: String(active.id), order: arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))) }); }}>
              <SortableContext items={order.map((i) => i.id)} strategy={verticalListSortingStrategy}><ol className="space-y-1.5">{order.map((i, n) => <Row key={i.id} i={i} n={n} fits={cap[n]!.fits} calc={ranked.findIndex((r) => r.item.id === i.id) + 1} />)}</ol></SortableContext>
            </DndContext>
          </Panel>
          <div className="space-y-5"><Panel title="Capacity"><Field label="Person-months available"><NumberInput label="Capacity" min={0} value={m.capacity} onChange={(n) => patch({ capacity: n })} /></Field><p className="mt-2 text-sm">{cap.filter((c) => c.fits).length} of {order.length} fit, using {num(cap.at(-1)?.usedAfter ?? 0)} of {num(m.capacity)}.</p></Panel>
            <Panel title="Dependencies">{warn.length > 0 && <div className="mb-3 space-y-2">{warn.map((w) => <Notice key={w} tone="warn">{w}</Notice>)}</div>}<ul className="space-y-2">{order.map((i) => <li key={i.id}><Field label={i.name}><Select value={i.dependsOn?.[0] ?? ''} onChange={(e) => set(i.id, { dependsOn: e.target.value ? [e.target.value] : [] })}><option value="">Depends on nothing</option>{order.filter((x) => x.id !== i.id).map((x) => <option key={x.id} value={x.id}>Needs: {x.name}</option>)}</Select></Field></li>)}</ul></Panel>
            {m.overrides.length > 0 && <Panel title="Manual changes"><ul className="space-y-2 text-sm">{m.overrides.map((o, i) => <li key={i}><strong>{m.items.find((x) => x.id === o.itemId)?.name}</strong>: {o.note} <span className="text-ink-2">{date(o.at)}</span></li>)}</ul></Panel>}</div>
        </div>}
        {tab === 'compare' && <Compare m={m} weights={weights} fw={fw} />}
        {tab === 'chart' && <div className="grid gap-5 lg:grid-cols-2"><Panel title="Value against effort"><Quadrant summary="Initiatives by effort and value" x="Effort (person-months)" y="Value" points={m.items.map((i) => ({ id: i.id, name: i.name, x: i.effort, y: i.value }))} quads={['Quick wins', 'Big bets', 'Fill-ins', 'Reconsider']} fx={(n) => num(n)} fy={(n) => num(n)} /></Panel><Panel title="Reach, impact and confidence" sub="Bubble size is confidence in percent."><Quadrant summary="Initiatives by reach and impact, sized by confidence" x="Reach" y="Impact" size="Confidence" points={m.items.map((i) => ({ id: i.id, name: i.name, x: i.reach, y: i.impact, z: Math.round(i.confidence * 100) }))} fx={(n) => num(n, 0)} fy={(n) => num(n)} /></Panel></div>}
      </Tabs>
      <Modal open={!!why} onOpenChange={(o) => !o && setWhy(null)} title="Why this change?" description="The reason is kept with the list and appears in exports." footer={<><Button onClick={() => setWhy(null)}>Cancel</Button><Button variant="primary" disabled={!note.trim()} onClick={() => { patch((x) => ({ manualOrder: why!.order, overrides: [...x.overrides, { itemId: why!.id, note: note.trim(), at: Date.now() }] })); setWhy(null); setNote(''); }}>Keep new order</Button></>}><Input autoFocus aria-label="Reason" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contract commitment to a customer" /></Modal>
    </div>
  );
}
function Row({ i, n, fits, calc }: { i: Initiative; n: number; fits: boolean; calc: number }) {
  const s = useSortable({ id: i.id });
  return <li ref={s.setNodeRef} style={{ transform: CSS.Transform.toString(s.transform), transition: s.transition }} className={cn('flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-2', s.isDragging && 'z-10 shadow-pop', !fits && 'opacity-75')}><button type="button" aria-label={`Move ${i.name}`} className="grid size-7 cursor-grab place-items-center rounded text-ink-2 hover:bg-muted" {...s.attributes} {...s.listeners}><GripVertical className="size-4" /></button><span className="w-5 text-sm tabular-nums text-ink-2">{n + 1}</span><span className="flex-1 text-sm font-medium">{i.name}</span>{calc !== n + 1 && <Badge tone="accent">calculated {calc}</Badge>}<Badge tone={fits ? 'ok' : 'neutral'}>{fits ? 'fits' : 'over capacity'}</Badge></li>;
}
function Compare({ m, weights, fw }: { m: PriorityModel; weights: Record<string, number>; fw: Framework }) {
  const pos = (f: Framework, id: string) => rank(m.items, f, weights).find((r) => r.item.id === id)?.rank;
  const spread = m.items.map((i) => { const p = FRAMEWORKS.map((f) => pos(f.id, i.id)).filter((x): x is number => !!x); return { i, lo: Math.min(...p), hi: Math.max(...p) }; }).filter((x) => x.hi - x.lo >= 2);
  return <div className="space-y-5"><Panel title="Rank under each framework" sub="A dash means the framework has no inputs for that item yet." actions={<OriginTag kind="calculated" />}><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-[13px]"><thead><tr className="border-b border-line text-left text-ink-2"><th scope="col" className="py-2 font-medium">Initiative</th>{FRAMEWORKS.map((f) => <th key={f.id} scope="col" className="px-2 text-center font-medium">{f.name}</th>)}</tr></thead><tbody>{m.items.map((i) => <tr key={i.id} className="border-b border-line last:border-0"><th scope="row" className="py-2 pr-3 text-left font-medium">{i.name}</th>{FRAMEWORKS.map((f) => { const p = pos(f.id, i.id); return <td key={f.id} className="px-2 text-center tabular-nums"><span className={cn('inline-block min-w-7 rounded px-1.5 py-0.5', p === 1 && 'bg-accent-soft font-semibold text-accent-ink')}>{p ?? '–'}</span></td>; })}</tr>)}</tbody></table></div></Panel>
    <div className="grid gap-5 md:grid-cols-2"><Panel title={`Agreement with ${FRAMEWORKS.find((f) => f.id === fw)!.name}`} sub="Spearman rank correlation. 1 is the same order, −1 is reversed."><ul className="space-y-1.5 text-sm">{FRAMEWORKS.filter((f) => f.id !== fw).map((f) => { const a = agreement(m.items, fw, f.id, weights); return <li key={f.id} className="flex justify-between"><span>{f.name}</span><span className="tabular-nums text-ink-2">{a === null ? 'needs 3 scored items' : num(a, 2)}</span></li>; })}</ul></Panel>
    <Panel title="Worth a conversation" sub="Items whose rank depends on which framework you believe."><ul className="space-y-2 text-sm">{spread.length ? spread.map((s) => <li key={s.i.id}><strong>{s.i.name}</strong> ranks from {s.lo} to {s.hi}. {s.i.confidence < 0.5 ? 'Confidence is low, so better evidence would settle it.' : 'Check the effort and value estimates.'}</li>) : <li className="text-ink-2">The frameworks broadly agree.</li>}</ul></Panel></div></div>;
}
