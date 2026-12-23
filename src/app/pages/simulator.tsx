import { Activity, Copy } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Columns, Lines, RankBars, SERIES, Tornado } from '@/components/charts';
import { DeleteButton, ExportMenu } from '@/components/common';
import { Button, Card, DataTable, Empty, Field, Meter, Notice, NumberInput, OriginTag, PageHead, PageSkeleton, Panel, Select, Stat, Tabs } from '@/components/ui';
import { activeUncertainties, breakEven, DEFAULT_SIM, SIM_FIELDS, SIM_TEMPLATES, simulate, tornado, type MonteCarloResult, type SimInputs, type SimKey } from '@/engine/simulation';
import type { Dist } from '@/engine/random';
import { create, remove, useRows, useWorkspace, useWsId } from '@/db';
import type { Simulation } from '@/db/types';
import type { ReportDoc } from '@/lib/report';
import { track } from '@/lib/track';
import { useDraft } from '@/lib/useDraft';
import { ago, date, money, num, pct } from '@/lib/utils';

export const fmtField = (k: SimKey, v: number) => { const f = SIM_FIELDS.find((x) => x.key === k)!; return f.unit === 'money' ? money(v) : f.unit === 'pct' ? pct(v, 2) : f.unit === 'months' ? `${num(v)} mo` : num(v, 2); };
const newSim = (t: (typeof SIM_TEMPLATES)[number]): Omit<Simulation, 'id' | 'wsId' | 'createdAt' | 'updatedAt'> => ({ name: t.name, template: t.id, inputs: { ...DEFAULT_SIM, ...t.patch }, uncertain: {}, runs: 10000 });

export default function Simulator() {
  const { id } = useParams();
  return id ? <Detail key={id} id={id} /> : <List />;
}
function List() {
  const rows = useRows('simulations');
  const nav = useNavigate();
  const wsId = useWsId();
  const [sp] = useSearchParams();
  const decision = useRows('decisions').find((d) => d.id === sp.get('decision'));
  const [cmp, setCmp] = useState<string[]>([]);
  const start = async (t: (typeof SIM_TEMPLATES)[number]) => {
    const opt = decision?.options.find((o) => o.id === decision.chosenOptionId) ?? decision?.options[0];
    const s = newSim(t);
    if (decision && opt) { s.name = `${opt.name}: ${t.name.toLowerCase()}`; s.inputs.investment = opt.financials.engineerWeeks * decision.constraints.weeklyCost + opt.financials.upfrontCost; s.inputs.monthlyCost = opt.financials.monthlyOpex; }
    nav(`/app/simulator/${await create('simulations', wsId, { ...s, decisionId: decision?.id })}`);
  };
  const chosen = rows.filter((r) => cmp.includes(r.id));
  return (
    <>
      <PageHead title="Strategy Simulator" sub="Model what an initiative does to customers, revenue and cash. Then see which guess matters most, and how likely it is to pay off." />
      {decision && <div className="mb-5"><Notice title={`For: ${decision.title}`}>Pick the scenario that fits. Investment and running cost are copied from the decision.</Notice></div>}
      {rows.length > 0 && <Panel title="Your scenarios" sub="Tick up to four to compare them side by side." className="mb-6">
        <DataTable<Simulation> rows={rows} caption="Scenarios" onRow={(r) => nav(`/app/simulator/${r.id}`)} cols={[
          { key: 'c', label: 'Compare', render: (r) => <input type="checkbox" aria-label={`Compare ${r.name}`} checked={cmp.includes(r.id)} disabled={!cmp.includes(r.id) && cmp.length >= 4} onChange={(e) => setCmp(e.target.checked ? [...cmp, r.id] : cmp.filter((x) => x !== r.id))} /> },
          { key: 'name', label: 'Scenario', sort: (r) => r.name, className: 'min-w-48', render: (r) => <button type="button" className="text-left font-medium hover:underline" onClick={() => nav(`/app/simulator/${r.id}`)}>{r.name}</button> },
          { key: 'npv', label: 'NPV', align: 'right', sort: (r) => simulate(r.inputs).npv, render: (r) => money(simulate(r.inputs).npv) },
          { key: 'p', label: 'Chance of gain', align: 'right', render: (r) => (r.result ? pct(r.result.probPositive, 0) : '–') },
          { key: 'u', label: 'Updated', render: (r) => <span className="whitespace-nowrap text-ink-2">{ago(r.updatedAt)}</span> },
          { key: 'x', label: '', render: (r) => <DeleteButton what="this scenario" onConfirm={() => void remove('simulations', r.id)} /> },
        ]} />
        {chosen.length > 1 && <CompareSims rows={chosen} />}
      </Panel>}
      <h2 className="mb-3 text-[15px] font-semibold">Start a scenario</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{SIM_TEMPLATES.map((t) => <li key={t.id}><Card className="h-full"><button type="button" onClick={() => void start(t)} className="h-full w-full rounded-xl p-4 text-left hover:bg-muted/60"><span className="font-semibold">{t.name}</span><span className="mt-1 block text-[13px] text-ink-2">{t.note}</span></button></Card></li>)}</ul>
    </>
  );
}
function CompareSims({ rows }: { rows: Simulation[] }) {
  const res = rows.map((r) => ({ r, s: simulate(r.inputs) }));
  const months = Math.max(...res.map((x) => x.s.cumulative.length));
  return (
    <div className="mt-6 space-y-5 border-t border-line pt-5">
      <Lines summary="Cumulative incremental cash by scenario" x="m" height={280} f={(n) => money(n)} refY={{ v: 0, label: 'Break-even' }} data={Array.from({ length: months }, (_, m) => ({ m: `M${m}`, ...Object.fromEntries(res.map((x) => [x.r.id, x.s.cumulative[m] === undefined ? null : Math.round(x.s.cumulative[m]!)])) }))} ys={res.map((x, i) => ({ key: x.r.id, label: x.r.name, color: SERIES[i] }))} />
      <div className="overflow-x-auto"><table className="w-full text-[13px]"><caption className="sr-only">Scenario comparison</caption><thead><tr className="border-b border-line text-left text-ink-2"><th scope="col" className="py-2 pr-4 font-medium">Metric</th>{res.map((x) => <th key={x.r.id} scope="col" className="py-2 pr-4 font-medium">{x.r.name}</th>)}</tr></thead><tbody>{([['Net present value', (s) => money(s.npv)], ['ROI', (s) => pct(s.roi, 0)], ['Payback', (s) => (s.payback === null ? 'Not reached' : `${num(s.payback)} mo`)], ['MRR at the end', (s) => money(s.mrrEnd)], ['LTV to CAC', (s) => num(s.metrics.ltvCac)], ['Net revenue retention', (s) => pct(s.metrics.nrr, 0)]] as [string, (s: ReturnType<typeof simulate>) => string][]).map(([l, f]) => <tr key={l} className="border-b border-line"><th scope="row" className="py-2 pr-4 text-left font-normal">{l}</th>{res.map((x) => <td key={x.r.id} className="pr-4 tabular-nums">{f(x.s)}</td>)}</tr>)}</tbody></table></div>
    </div>
  );
}

function Detail({ id }: { id: string }) {
  const { row: s, patch, state, flush } = useDraft('simulations', id);
  const nav = useNavigate();
  const wsId = useWsId();
  const ws = useWorkspace();
  const [tab, setTab] = useState('forecast');
  const [beKey, setBe] = useState<SimKey>('churnDelta');
  const [progress, setProgress] = useState<number | null>(null);
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  const r = useMemo(() => (s ? simulate(s.inputs) : null), [s]);
  const bars = useMemo(() => (s ? tornado(s.inputs, s.uncertain) : []), [s]);
  if (s === undefined) return <PageSkeleton />;
  if (!s || !r) return <Empty icon={Activity} title="Scenario not found" body="It may have been deleted." action={<Button onClick={() => nav('/app/simulator')}>All scenarios</Button>} />;
  const t = SIM_TEMPLATES.find((x) => x.id === s.template);
  const focus = new Set(t?.focus ?? []);
  const set = (k: SimKey, v: number) => patch((x) => ({ inputs: { ...x.inputs, [k]: v }, result: undefined }));
  const active = activeUncertainties(s.uncertain);
  const run = () => {
    worker.current?.terminate();
    const w = new Worker(new URL('../../engine/sim.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    setProgress(0);
    w.onmessage = (e: MessageEvent<{ progress?: number; result?: MonteCarloResult; error?: string }>) => {
      if (e.data.progress !== undefined) setProgress(e.data.progress);
      if (e.data.result) { patch({ result: e.data.result }); setProgress(null); w.terminate(); track('simulation_completed'); }
      if (e.data.error) { toast.error(e.data.error); setProgress(null); }
    };
    w.onerror = () => { toast.error('The simulation stopped unexpectedly.'); setProgress(null); };
    w.postMessage({ inputs: s.inputs, uncertain: s.uncertain, runs: s.runs, seed: 42 });
  };
  const be = breakEven(s.inputs, beKey);
  const field = (k: SimKey) => {
    const f = SIM_FIELDS.find((x) => x.key === k)!;
    const v = s.inputs[k];
    return (
      <div key={k}>
        <div className="grid grid-cols-[1fr_104px] items-center gap-2"><span className="text-[13px] font-medium leading-tight">{f.label}<span className="block text-xs font-normal text-ink-2">{f.help}</span></span><NumberInput label={f.label} value={v} pct={f.unit === 'pct'} min={f.min >= 0 ? 0 : undefined} max={['churn', 'grossMargin'].includes(k) ? 1 : k === 'horizon' ? 60 : undefined} onChange={(n) => set(k, k === 'horizon' ? Math.max(1, Math.round(n)) : n)} /></div>
        <input type="range" style={{ '--fill': `${((v - f.min) / (Math.max(f.max, v) - f.min || 1)) * 100}%` } as CSSProperties} aria-label={`${f.label} slider`} min={f.min} max={Math.max(f.max, v)} step={f.step} value={v} aria-valuetext={fmtField(k, v)} onChange={(e) => set(k, Number(e.target.value))} />
      </div>
    );
  };
  const m = r.metrics;
  const chart = r.scenario.map((x, i) => ({ m: `M${i}`, base: Math.round(r.base[i]!.mrr), scenario: Math.round(x.mrr), cum: Math.round(r.cumulative[i]!) }));
  const doc = (): ReportDoc => ({ title: `Simulation: ${s.name}`, subtitle: `${s.inputs.horizon}-month forecast, ${date(Date.now())}`, synthetic: ws?.kind === 'demo', blocks: [
    { t: 'h', l: 1, x: 'Result' }, { t: 'table', head: ['Metric', 'Value'], rows: [['Net present value', money(r.npv)], ['ROI over the period', pct(r.roi, 0)], ['Payback', r.payback === null ? 'Not reached' : `${num(r.payback)} months`], ['MRR at the end', money(r.mrrEnd)], ['Change in MRR', money(r.mrrDelta)], ['LTV to CAC', num(m.ltvCac)], ['Net revenue retention, 12 months', pct(m.nrr, 0)]] },
    ...(s.result ? [{ t: 'h' as const, l: 1 as const, x: 'Range of outcomes' }, { t: 'p' as const, x: `${num(s.result.runs, 0)} runs with seed ${s.result.seed}. ${pct(s.result.probPositive, 0)} ended with a positive net present value.` }, { t: 'table' as const, head: ['5th percentile', 'Median', '95th percentile'], rows: [[money(s.result.p5), money(s.result.p50), money(s.result.p95)]] }] : []),
    { t: 'h', l: 1, x: 'Largest drivers' }, { t: 'table', head: ['Input', 'Low', 'High', 'NPV range'], rows: bars.slice(0, 8).map((b) => [b.label, fmtField(b.key, b.lowValue), fmtField(b.key, b.highValue), `${money(Math.min(b.low, b.high))} to ${money(Math.max(b.low, b.high))}`]) },
    { t: 'h', l: 1, x: 'Inputs' }, { t: 'table', head: ['Input', 'Value', 'Uncertainty'], rows: SIM_FIELDS.map((f) => { const u = s.uncertain[f.key]; return [f.label, fmtField(f.key, s.inputs[f.key]), u && u.dist !== 'fixed' ? `${u.dist}, ${fmtField(f.key, u.low)} to ${fmtField(f.key, u.high)}` : 'Fixed']; }) },
    { t: 'h', l: 1, x: 'Limits' }, { t: 'ul', x: LIMITS },
  ] });
  return (
    <>
      <PageHead title={<input aria-label="Scenario name" value={s.name} onChange={(e) => patch({ name: e.target.value })} className="-ml-1.5 w-full max-w-2xl rounded-md border border-transparent bg-transparent px-1.5 hover:border-line" />} sub={<>{t?.note} <span aria-live="polite">{state === 'saving' ? 'Saving' : 'Saved'}</span></>}
        actions={<><Button onClick={() => void flush().then(() => create('simulations', wsId, { name: `${s.name} (copy)`, template: s.template, inputs: s.inputs, uncertain: s.uncertain, runs: s.runs, decisionId: s.decisionId })).then((n) => { nav(`/app/simulator/${n}`); toast.success('Copy created'); })}><Copy />Duplicate</Button><ExportMenu doc={doc} raw={() => ({ scenario: s, result: r })} /></>} />
      <Card className="mb-5 grid grid-cols-2 gap-x-6 gap-y-4 p-5 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Net present value" value={<span className={r.npv < 0 ? 'text-bad' : ''}>{money(r.npv)}</span>} sub={`over ${s.inputs.horizon} months`} hint="Extra monthly cash compared with doing nothing, discounted to today, minus the investment." />
        <Stat label="ROI" value={pct(r.roi, 0)} sub="on everything spent" hint="Total extra cash ÷ (investment + added monthly cost × months live)." />
        <Stat label="Payback" value={r.payback === null ? 'None' : `${num(r.payback)} mo`} sub={r.payback === null ? 'inside this horizon' : 'until money is back'} />
        <Stat label="ARR at the end" value={money(r.arrEnd)} sub={`${r.mrrDelta >= 0 ? '+' : ''}${money(r.mrrDelta * 12)} vs doing nothing`} />
        <Stat label="LTV to CAC" value={num(m.ltvCac)} sub={`${num(m.baseLtvCac)} today`} hint="Contribution per customer ÷ churn ÷ acquisition cost." />
        <Stat label="Net revenue retention" value={pct(m.nrr, 0)} sub="12 months" hint="(1 − churn + expansion) compounded over 12 months." />
      </Card>
      <div className="grid items-start gap-5 lg:grid-cols-[340px_1fr]">
        <div className="space-y-5">
          <Panel title="Main levers" sub="Hypothetical starting values. Replace them with yours." actions={<OriginTag kind="hypothetical" />}><div className="space-y-4">{[...focus].map(field)}</div></Panel>
          {['Current business', 'Effect of the initiative', 'Cost and timing'].map((g) => { const ks = SIM_FIELDS.filter((f) => f.group === g && !focus.has(f.key)); return <details key={g} open={g === 'Current business'} className="rounded-xl border border-line bg-surface shadow-card"><summary className="cursor-pointer px-5 py-3.5 text-[15px] font-semibold">{g}</summary><div className="space-y-4 px-5 pb-5">{ks.map((f) => field(f.key))}</div></details>; })}
        </div>
        <div className="min-w-0"><Tabs value={tab} onChange={setTab} tabs={[{ id: 'forecast', label: 'Forecast' }, { id: 'drivers', label: 'What matters most' }, { id: 'range', label: 'Range of outcomes' }, { id: 'breakeven', label: 'Break-even' }, { id: 'method', label: 'Method' }]}>
          {tab === 'forecast' && <div className="space-y-5">
            <Panel title="Monthly recurring revenue" actions={<OriginTag kind="calculated" />}><Lines summary="MRR with and without the initiative" x="m" data={chart} f={(n) => money(n)} ys={[{ key: 'scenario', label: 'With the initiative' }, { key: 'base', label: 'Doing nothing', color: 'var(--line-strong)', dash: true }]} height={260} /></Panel>
            <Panel title="Cumulative extra cash" sub="Compared with doing nothing. Crossing zero is payback."><Lines area summary="Cumulative incremental cash" x="m" data={chart} f={(n) => money(n)} ys={[{ key: 'cum', label: 'Cumulative extra cash', color: 'var(--s2)' }]} refY={{ v: 0, label: 'Break-even' }} height={220} /></Panel>
            <Panel title="Unit economics at full effect"><div className="grid grid-cols-2 gap-4 sm:grid-cols-3"><Stat label="Lifetime value" value={money(m.ltv)} /><Stat label="Contribution per customer" value={money(m.contributionPerCustomer)} sub="per month" /><Stat label="Margin after AI cost" value={pct(m.grossMargin)} /><Stat label="Monthly churn" value={pct(m.churnEnd)} />{m.aiCostPerCustomer > 0 && <><Stat label="AI cost per customer" value={money(m.aiCostPerCustomer)} sub="per month" /><Stat label="AI cost in total" value={money(m.aiCostTotalMonthly)} sub="per month at the end" /></>}</div></Panel>
          </div>}
          {tab === 'drivers' && <Panel title="Which input moves the result most" sub="Each bar changes one input and holds the rest. Uses your uncertainty range where you set one, otherwise 20% either way." actions={<OriginTag kind="calculated" />}><Tornado base={r.npv} f={(n) => money(n)} bars={bars.slice(0, 9).map((b) => ({ ...b, lowText: fmtField(b.key, b.lowValue), highText: fmtField(b.key, b.highValue) }))} /></Panel>}
          {tab === 'range' && <div className="space-y-5">
            <Panel title="How unsure are you?" sub="Set a range for each input you are guessing. Betwise does not assign probabilities for you.">
              <Uncertain s={s} patch={patch} />
              <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-line pt-4"><Field label="Number of runs" className="w-36"><Select value={s.runs} onChange={(e) => patch({ runs: Number(e.target.value) })}>{[1000, 5000, 10000, 25000].map((n) => <option key={n} value={n}>{n.toLocaleString()}</option>)}</Select></Field><Button variant="primary" disabled={!active.length} loading={progress !== null} onClick={run}>Run simulation</Button>{!active.length && <p className="self-center text-[13px] text-ink-2">Add at least one uncertain input.</p>}</div>
              {progress !== null && <div className="mt-3"><Meter value={progress} label="Simulation progress" /></div>}
            </Panel>
            {s.result && <><Panel title="Net present value across all runs" sub={`${num(s.result.runs, 0)} runs, repeatable with seed ${s.result.seed}.`} actions={<OriginTag kind="calculated" />}>
              <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-4"><Stat label="Chance of a gain" value={pct(s.result.probPositive, 0)} hint="Share of runs with a positive net present value, given the ranges you entered." /><Stat label="Bad case (5th pct.)" value={money(s.result.p5)} /><Stat label="Median" value={money(s.result.p50)} /><Stat label="Good case (95th pct.)" value={money(s.result.p95)} /></div>
              <Columns summary="Distribution of simulated net present value" x="x" data={s.result.histogram.map((b) => ({ x: money((b.from + b.to) / 2), count: b.count, mid: (b.from + b.to) / 2 }))} ys={[{ key: 'count', label: 'Runs' }]} colorBy={(d) => (Number(d.mid) < 0 ? 'var(--s3)' : 'var(--s1)')} f={(n) => num(n, 0)} height={240} /><p className="mt-1 text-xs text-ink-2">Amber bars are runs that lose money.</p>
            </Panel><Panel title="What drove the spread" sub="Correlation between each uncertain input and the result."><RankBars summary="Drivers of variation" f={(n) => n.toFixed(2)} data={s.result.drivers.map((d) => ({ id: d.key, name: d.label, value: d.correlation, color: d.correlation < 0 ? 'var(--s3)' : 'var(--s1)' }))} /></Panel></>}
          </div>}
          {tab === 'breakeven' && <Panel title="What has to be true to break even" sub="Finds the value of one input at which net present value is exactly zero." actions={<OriginTag kind="calculated" />}>
            <Field label="Input" className="max-w-xs"><Select value={beKey} onChange={(e) => setBe(e.target.value as SimKey)}>{SIM_FIELDS.filter((f) => !['horizon', 'annualDiscount'].includes(f.key)).map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</Select></Field>
            <p className="mt-4 text-lg font-semibold">{be === null ? 'No value in its range breaks even.' : `${SIM_FIELDS.find((f) => f.key === beKey)!.label} needs to be ${fmtField(beKey, be)}.`}</p><p className="mb-4 text-sm text-ink-2">Your current value is {fmtField(beKey, s.inputs[beKey])}.</p>
            <BreakChart s={s.inputs} k={beKey} />
          </Panel>}
          {tab === 'method' && <Panel title="How the forecast works"><div className="prose-b"><p>The model runs month by month, once with the initiative and once without. The difference between the two is the result.</p><ul><li>Customers next month = customers × (1 − churn) + new customers.</li><li>New customers respond to the lift you set and to price: 1 + elasticity × price change.</li><li>Effects start after launch and rise in a straight line until the ramp ends.</li><li>Monthly cash = revenue × margin − AI cost − acquisition spend − added monthly cost.</li><li>LTV = monthly contribution per customer ÷ monthly churn.</li><li>NPV discounts each month at (1 + annual rate)^(1/12) − 1.</li></ul><h3>Uncertainty</h3><p>Triangular uses your value as the most likely point. Uniform treats every value in the range as equally likely. Normal reads your low and high as the 5th and 95th percentiles. Inputs are drawn independently.</p><h3>Limits</h3><ul>{LIMITS.map((l) => <li key={l}>{l}</li>)}</ul></div></Panel>}
        </Tabs></div>
      </div>
    </>
  );
}
const LIMITS = ['The output is only as good as the inputs. It is a way to test a plan, not a prediction.', 'Churn is the same for new and old customers, which usually understates early churn.', 'Uncertain inputs are treated as independent. Real ones often move together.', 'Taxes, working capital and competitor reactions are not modelled.'];
function Uncertain({ s, patch }: { s: Simulation; patch: (p: Partial<Simulation> | ((d: Simulation) => Partial<Simulation>)) => void }) {
  const set = (k: SimKey, u: Partial<{ dist: Dist; low: number; high: number }> | null) => patch((x) => { const n = { ...x.uncertain }; if (u === null) delete n[k]; else n[k] = { dist: 'triangular', low: 0, high: 0, ...n[k], ...u }; return { uncertain: n, result: undefined }; });
  const keys = Object.keys(s.uncertain) as SimKey[];
  const rest = SIM_FIELDS.filter((f) => !keys.includes(f.key) && f.key !== 'horizon');
  return (
    <div className="space-y-3">
      {keys.map((k) => { const f = SIM_FIELDS.find((x) => x.key === k)!; const u = s.uncertain[k]!; const v = s.inputs[k]; const bad = u.high <= u.low ? 'High must be above low.' : u.dist === 'triangular' && (v < u.low || v > u.high) ? 'Your current value is outside this range.' : ''; return (
        <div key={k} className="grid grid-cols-2 items-end gap-2 rounded-lg border border-line p-3 sm:grid-cols-[1.4fr_1fr_1fr_1fr_auto]"><p className="col-span-2 text-[13px] font-medium sm:col-span-1">{f.label}<span className="block text-xs font-normal text-ink-2">Now {fmtField(k, v)}</span></p>
          <Field label="Shape"><Select value={u.dist} onChange={(e) => set(k, { dist: e.target.value as Dist })}><option value="triangular">Triangular</option><option value="uniform">Uniform</option><option value="normal">Normal</option></Select></Field>
          <Field label={u.dist === 'normal' ? '5th pct.' : 'Low'}><NumberInput label={`${f.label} low`} pct={f.unit === 'pct'} value={u.low} onChange={(n) => set(k, { low: n })} /></Field><Field label={u.dist === 'normal' ? '95th pct.' : 'High'}><NumberInput label={`${f.label} high`} pct={f.unit === 'pct'} value={u.high} onChange={(n) => set(k, { high: n })} /></Field>
          <Button size="sm" variant="ghost" onClick={() => set(k, null)}>Remove</Button>{bad && <p role="alert" className="col-span-full text-xs text-bad">{bad}</p>}</div>
      ); })}
      <Select aria-label="Add an uncertain input" className="max-w-xs" value="" onChange={(e) => { const k = e.target.value as SimKey; const v = s.inputs[k]; const w = Math.abs(v) * 0.3 || (SIM_FIELDS.find((f) => f.key === k)!.max - SIM_FIELDS.find((f) => f.key === k)!.min) * 0.05; set(k, { dist: 'triangular', low: +(v - w).toFixed(4), high: +(v + w).toFixed(4) }); }}><option value="">Add an uncertain input…</option>{rest.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</Select>
    </div>
  );
}
function BreakChart({ s, k }: { s: SimInputs; k: SimKey }) {
  const f = SIM_FIELDS.find((x) => x.key === k)!;
  const v = s[k];
  const span = Math.max(Math.abs(v) * 1.5, (f.max - f.min) * 0.05);
  const lo = f.min >= 0 ? Math.max(0, v - span) : v - span;
  const data = Array.from({ length: 25 }, (_, i) => { const x = lo + ((v + span - lo) * i) / 24; return { x: fmtField(k, x), npv: Math.round(simulate({ ...s, [k]: k === 'delayMonths' || k === 'rampMonths' ? Math.round(x) : x }).npv) }; });
  return <Lines summary={`Net present value as ${f.label} changes`} x="x" data={data} ys={[{ key: 'npv', label: 'Net present value' }]} f={(n) => money(n)} refY={{ v: 0, label: 'Break-even' }} height={240} />;
}
