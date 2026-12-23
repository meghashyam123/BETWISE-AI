import { Check, Copy, FileText, FlaskConical, Map as MapIcon, MoreHorizontal, Plus, Share2, Sparkles, UsersRound, X, CheckCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { AiFallback, Rate, RunMeta, useAi } from '@/components/ai';
import { Columns, Lines, RankBars, SERIES, STATUS } from '@/components/charts';
import { Bullets, Comments, DeleteButton, ExportMenu } from '@/components/common';
import { AutoText, Badge, Button, Confirm, Empty, Field, IconButton, Input, Menu, Modal, Notice, NumberInput, OriginTag, PageHead, PageSkeleton, Panel, Range, Segmented, Select, Tabs, Textarea, Tip } from '@/components/ui';
import { CRITERIA, scoreOption, type DecisionAnalysis, type Risk } from '@/engine/decision';
import { OBJECTIVES, weightsFor } from '@/engine/parse';
import { create, notify, remove, uid, update, useRows, useWorkspace, useWsId } from '@/db';
import type { Decision, Evidence } from '@/db/types';
import { keepKnownIds, type DecisionOutput } from '@shared/ai';
import { analyze, decisionContext, defaultExpected, duplicateDecision, evidenceIds, flipText, makeOption, reviewedShare, rulesNarrative, saveVersion, VERDICT } from '@/lib/decision';
import { decisionReport } from '@/lib/report';
import { ShareDialog } from '@/components/share';
import { buildPrd } from '@/lib/prd';
import { track } from '@/lib/track';
import { useDraft } from '@/lib/useDraft';
import { ago, cn, date, money, num, pct } from '@/lib/utils';
import { STATUS_TONE } from './lab-list';

type P = (p: Partial<Decision> | ((d: Decision) => Partial<Decision>)) => void;
export default function DecisionDetail() {
  const { id } = useParams();
  const { row: d, patch, state, flush } = useDraft('decisions', id);
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') ?? 'compare';
  const evidence = useRows('evidence', { key: 'decisionId', value: id }).slice().reverse();
  const boards = useRows('assessments', { key: 'decisionId', value: id });
  const ws = useWorkspace();
  const nav = useNavigate();
  const [share, setShare] = useState(false);
  const a = useMemo(() => (d ? analyze(d, evidence) : null), [d, evidence]);
  if (d === undefined || !ws) return <PageSkeleton />;
  if (!d || !a) return <Empty icon={X} title="Decision not found" body="It may have been deleted, or it belongs to another workspace." action={<Button onClick={() => nav('/app/lab')}>Back to Decision Lab</Button>} />;
  const report = () => decisionReport(d, a, evidence, boards[0], ws.kind === 'demo');
  const go = (t: string) => setSp({ tab: t }, { replace: true });
  const open = d.assumptions.filter((x) => x.status === 'proposed').length;
  return (
    <>
      <PageHead title={<AutoTitle d={d} patch={patch} />} sub={<span className="flex flex-wrap items-center gap-2"><Badge tone={STATUS_TONE[d.status]}>{d.status}</Badge><span>Version {d.version}</span><span aria-live="polite">{state === 'saving' ? 'Saving' : `Saved ${ago(d.updatedAt)}`}</span></span>}
        actions={<>
          <Button onClick={() => { void flush().then(() => nav(`/app/boardroom/${d.id}`)); }}><UsersRound />Boardroom</Button>
          <ExportMenu doc={report} raw={() => ({ decision: d, evidence, analysis: a })} extra={[{ label: 'Print summary', onSelect: () => { go('report'); setTimeout(() => window.print(), 400); } }]} />
          <Button onClick={() => setShare(true)}><Share2 />Share</Button>
          <Menu trigger={<Button size="icon" aria-label="More actions"><MoreHorizontal /></Button>} items={[
            { label: 'Duplicate', icon: Copy, onSelect: () => void flush().then(() => duplicateDecision(d)).then((n) => { nav(`/app/lab/${n}`); toast.success('Copy created'); }) },
            { label: 'Save a version', icon: Check, onSelect: () => void flush().then(() => saveVersion(d, 'Saved by hand')).then(() => toast.success('Version saved')) },
            { label: 'Generate PRD', icon: FileText, onSelect: () => void makePrd(d, a, evidence, nav) },
            { label: 'Create roadmap initiative', icon: MapIcon, onSelect: () => void toRoadmap(d, a).then((n) => { toast.success('Added to the roadmap', { action: { label: 'Open', onClick: () => nav('/app/roadmap') } }); return n; }) },
            { label: 'Create experiment', icon: FlaskConical, onSelect: () => void toExperiment(d, a).then((n) => nav(`/app/experiments/${n}`)) },
          ]} />
        </>} />
      <Verdict d={d} a={a} />
      <div className="mt-6"><Tabs value={tab} onChange={go} tabs={[{ id: 'compare', label: 'Compare' }, { id: 'scores', label: 'Scores' }, { id: 'money', label: 'Money' }, { id: 'evidence', label: 'Evidence', badge: evidence.length }, { id: 'assumptions', label: 'Assumptions', badge: open }, { id: 'report', label: 'Report' }, { id: 'decide', label: 'Decide' }, { id: 'history', label: 'History' }]}>
        {tab === 'compare' && <Compare d={d} a={a} patch={patch} />}
        {tab === 'scores' && <Scores d={d} a={a} patch={patch} />}
        {tab === 'money' && <Money d={d} a={a} patch={patch} />}
        {tab === 'evidence' && <EvidenceTab d={d} rows={evidence} />}
        {tab === 'assumptions' && <Assumptions d={d} a={a} patch={patch} />}
        {tab === 'report' && <Report d={d} a={a} ev={evidence} patch={patch} />}
        {tab === 'decide' && <Decide d={d} a={a} ev={evidence} patch={patch} flush={flush} />}
        {tab === 'history' && <History d={d} />}
      </Tabs></div>
      <ShareDialog open={share} onOpenChange={setShare} doc={report} decisionId={d.id} synthetic={ws.kind === 'demo'} />
    </>
  );
}
function AutoTitle({ d, patch }: { d: Decision; patch: P }) {
  return <input aria-label="Decision title" value={d.title} onChange={(e) => patch({ title: e.target.value })} className="-ml-1.5 w-full max-w-3xl rounded-md border border-transparent bg-transparent px-1.5 hover:border-line focus:border-line-strong" />;
}

function Verdict({ d, a }: { d: Decision; a: DecisionAnalysis }) {
  const v = VERDICT[a.verdict];
  const w = a.winner;
  if (!w) return <Notice title="Add alternatives">{a.verdictReason}</Notice>;
  const n = rulesNarrative(d, a, [])!;
  return (
    <section aria-label="Current result" className="grid gap-x-8 gap-y-5 rounded-2xl bg-navy p-5 text-white sm:p-6 lg:grid-cols-[1.5fr_1fr] dark:border dark:border-line dark:bg-surface">
      <div>
        <div className="flex flex-wrap items-center gap-2"><Badge tone={v.tone}>{v.label}</Badge><OriginTag kind="calculated" /></div>
        <h2 className="mt-3 text-[22px] font-semibold leading-snug">{n.headline}</h2>
        <p className="mt-2 max-w-[62ch] text-sm text-slate-300">{a.verdictReason}</p>
      </div>
      <dl className="grid grid-cols-2 content-start gap-x-6 gap-y-3 text-sm lg:border-l lg:border-white/15 lg:pl-8">
        {[['Lead over next', a.runnerUp ? `${a.margin.toFixed(1)} points` : '–'], ['Scores reviewed', pct(reviewedShare(d), 0)], ['Capacity used', pct(w.capacityUse, 0)], ['Net present value', w.fin.hasEstimate ? money(w.fin.npv) : 'Not estimated']].map(([k, x]) => <div key={k}><dt className="text-slate-400 dark:text-ink-2">{k}</dt><dd className="font-semibold tabular-nums">{x}</dd></div>)}
        {a.flips[0] && <div className="col-span-2"><dt className="text-slate-400 dark:text-ink-2">Nearest flip point</dt><dd>{flipText(a.flips[0])}</dd></div>}
      </dl>
    </section>
  );
}

function Compare({ d, a, patch }: { d: Decision; a: DecisionAnalysis; patch: P }) {
  const [sel, setSel] = useState<string | null>(null);
  const cur = a.results.find((r) => r.id === sel) ?? a.winner!;
  const c = d.constraints;
  const setC = (p: Partial<typeof c>) => patch((x) => ({ constraints: { ...x.constraints, ...p } }));
  const top = [...cur.contributions].sort((x, y) => y.points - x.points);
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
      <div className="space-y-5">
        <Panel title="Ranking" sub="Weighted score out of 100 after the risk discount. Select one to see where its points come from.">
          <RankBars summary="Alternatives ranked by score" onPick={setSel} f={(n) => n.toFixed(1)} data={a.ranked.map((r) => ({ id: r.id, name: r.name, value: r.total, color: r.feasible ? (r.id === cur.id ? 'var(--s1)' : 'color-mix(in srgb, var(--s1) 45%, var(--surface))') : 'var(--line-strong)', note: r.feasible ? undefined : 'does not fit' }))} />
          {a.ranked.filter((r) => !r.feasible).map((r) => <p key={r.id} className="mt-3 text-[13px] text-warn"><strong>{r.name}:</strong> {r.issues.join('. ')}.</p>)}
        </Panel>
        <Panel title={`Where “${cur.name}” earns its score`} sub={`${cur.weighted.toFixed(1)} weighted points × ${cur.riskFactor.toFixed(2)} risk factor = ${cur.total.toFixed(1)}`} actions={<OriginTag kind="calculated" />}>
          <RankBars color="var(--s2)" summary="Contribution by criterion" f={(n) => n.toFixed(1)} data={top.slice(0, 8).map((x) => ({ id: x.key, name: x.label, value: x.points, note: `rated ${num(x.raw)} × ${pct(x.weightShare, 0)}` }))} />
          <details className="mt-4 text-[13px]"><summary className="cursor-pointer font-medium">How this is calculated</summary><div className="mt-2 space-y-1.5 text-ink-2"><p>Rating to utility: (rating − 1) ÷ 9. For cost criteria such as effort, 1 − that value, so lower ratings score better.</p><p>Contribution: utility × (weight ÷ sum of weights) × 100.</p><p>Risk factor: 1 − {{ low: '0.35', medium: '0.18', high: '0' }[d.risk]} × risk index ({cur.riskIndex.toFixed(2)}). The index averages delivery risk, complexity and weak evidence.</p></div></details>
        </Panel>
        <Panel title="What would change the answer" sub="Exact values at which another alternative takes the lead, closest first.">
          {a.flips.length ? <ul className="divide-y divide-line">{a.flips.slice(0, 5).map((f, i) => <li key={i} className="flex items-start justify-between gap-4 py-2.5 text-sm first:pt-0"><span>{flipText(f)}</span><Badge tone={f.distance < 0.1 ? 'bad' : f.distance < 0.25 ? 'warn' : 'ok'}>{f.distance < 0.1 ? 'Fragile' : f.distance < 0.25 ? 'Sensitive' : 'Stable'}</Badge></li>)}</ul> : <p className="text-sm text-ink-2">No single weight or score change inside its range would reverse this ranking.</p>}
        </Panel>
        {a.runnerUp && <Panel title="Which weights matter most" sub={`Lead over “${a.runnerUp.name}” when each weight is halved or doubled.`}>
          <RankBars summary="Weight sensitivity" f={(n) => `${n.toFixed(1)} pt swing`} data={a.sensitivity.slice(0, 6).map((s) => ({ id: s.key, name: s.label, value: s.swing, note: `${s.low.toFixed(1)} to ${s.high.toFixed(1)}`, color: Math.min(s.low, s.high) < 0 ? 'var(--s3)' : 'var(--s1)' }))} />
          {a.sensitivity.some((s) => Math.min(s.low, s.high) < 0) && <p className="mt-3 text-[13px] text-ink-2">Amber bars are weights that reverse the ranking inside that range.</p>}
        </Panel>}
      </div>
      <Panel title="Adjust the situation" sub="Everything on this page recalculates as you move these." className="lg:sticky lg:top-20" actions={<OriginTag kind="user" />}>
        <div className="space-y-4">
          <Range label="Engineers" min={0} max={20} step={1} value={c.engineers} format={(n) => num(n)} onChange={(n) => setC({ engineers: n })} />
          <Range label="Timeline" min={1} max={52} step={1} value={c.weeks} format={(n) => `${n} weeks`} onChange={(n) => setC({ weeks: n })} />
          <Range label="Budget" min={0} max={Math.max(500000, c.budget)} step={5000} value={c.budget} format={(n) => money(n)} onChange={(n) => setC({ budget: n })} />
          <Range label="Adoption against plan" min={0.1} max={2} step={0.05} value={c.adoption} format={(n) => pct(n, 0)} onChange={(n) => setC({ adoption: n })} />
          <Range label="Revenue against plan" min={0.1} max={2} step={0.05} value={c.valueMultiplier} format={(n) => pct(n, 0)} onChange={(n) => setC({ valueMultiplier: n })} />
          <div><p className="mb-1.5 text-[13px] font-medium">Risk tolerance</p><Segmented<Risk> label="Risk tolerance" value={d.risk} onChange={(risk) => patch({ risk })} options={[{ id: 'low', label: 'Cautious' }, { id: 'medium', label: 'Balanced' }, { id: 'high', label: 'Bold' }]} /></div>
          <Field label="Objective" hint="Resets the weights to a preset for that goal."><Select value={d.objective} onChange={(e) => patch({ objective: e.target.value, weights: weightsFor(e.target.value) })}>{Object.entries(OBJECTIVES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select></Field>
        </div>
      </Panel>
    </div>
  );
}

function Scores({ d, a, patch }: { d: Decision; a: DecisionAnalysis; patch: P }) {
  const setScore = (oid: string, k: string, v: number) => patch((x) => ({ options: x.options.map((o) => (o.id === oid ? { ...o, scores: { ...o.scores, [k]: v }, provenance: { ...o.provenance, [k]: { source: 'user', accepted: true } } } : o)) }));
  const accept = (oid?: string) => patch((x) => ({ options: x.options.map((o) => (!oid || o.id === oid ? { ...o, provenance: Object.fromEntries(CRITERIA.map((c) => [c.key, { source: o.provenance[c.key]?.source ?? 'user', accepted: true }])) } : o)) }));
  const [name, setName] = useState('');
  const unreviewed = reviewedShare(d) < 1;
  return (
    <div className="space-y-5">
      {unreviewed && <Notice tone="warn" title="Starting scores still need your judgement" action={<Confirm danger={false} action="Accept all" title="Accept every remaining score?" body="You confirm that the starting values fit your situation. The result will count them as reviewed." onConfirm={() => accept()} trigger={<Button size="sm"><CheckCheck />Accept all</Button>} />}>Shaded cells are rules of thumb. Edit them, or accept them one alternative at a time.</Notice>}
      <Panel title="Score matrix" sub="Rate 1 to 10. For criteria marked “lower is better”, 10 means a heavy cost.">
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Score matrix">
          <table className="w-full min-w-[640px] text-[13px]"><caption className="sr-only">Scores by criterion and alternative</caption>
            <thead><tr className="align-bottom"><th scope="col" className="sticky left-0 z-10 bg-surface py-2 pr-3 text-left font-medium text-ink-2">Criterion</th><th scope="col" className="w-20 px-1 text-left font-medium text-ink-2">Weight</th>{d.options.map((o) => <th key={o.id} scope="col" className="min-w-28 px-1.5 py-2 text-left font-medium"><AutoText aria-label="Alternative name" value={o.name} onSave={(v) => v.trim() && patch((x) => ({ options: x.options.map((q) => (q.id === o.id ? { ...q, name: v } : q)) }))} className="h-8 px-1.5 font-medium" /><span className="mt-1 flex gap-1">{CRITERIA.some((c) => !o.provenance[c.key]?.accepted) && <Button size="sm" className="h-6 px-1.5 text-xs" onClick={() => accept(o.id)}>Accept</Button>}{!o.isBaseline && d.options.length > 2 && <DeleteButton what="this alternative" onConfirm={() => patch((x) => ({ options: x.options.filter((q) => q.id !== o.id), chosenOptionId: x.chosenOptionId === o.id ? undefined : x.chosenOptionId }))} />}</span></th>)}</tr></thead>
            <tbody>{(['Customer', 'Business', 'Delivery', 'Confidence'] as const).flatMap((g) => [
              <tr key={g}><th scope="colgroup" colSpan={2 + d.options.length} className="border-b border-line pb-1 pt-4 text-left text-xs font-semibold text-ink-2">{g}</th></tr>,
              ...CRITERIA.filter((c) => c.group === g).map((c) => <tr key={c.key} className="border-b border-line">
                <th scope="row" className="sticky left-0 z-10 bg-surface py-1.5 pr-3 text-left font-normal"><Tip text={c.hint}><span tabIndex={0} className="cursor-help underline decoration-line-strong decoration-dotted underline-offset-4">{c.label}</span></Tip>{c.direction === 'cost' && <span className="block text-xs text-ink-2">lower is better</span>}</th>
                <td className="px-1"><NumberInput label={`${c.label} weight`} value={d.weights[c.key] ?? 0} min={0} max={40} onChange={(n) => patch((x) => ({ weights: { ...x.weights, [c.key]: n } }))} className="w-16" /></td>
                {d.options.map((o) => { const ok = o.provenance[c.key]?.accepted; return <td key={o.id} className="px-1.5 py-1"><NumberInput label={`${o.name}: ${c.label}`} value={o.scores[c.key] ?? 5} min={1} max={10} onChange={(n) => setScore(o.id, c.key, n)} className={cn('w-20', !ok && '[&_input]:border-dashed [&_input]:bg-warn-soft')} /></td>; })}
              </tr>)])}</tbody>
            <tfoot><tr><th scope="row" className="sticky left-0 bg-surface py-3 text-left font-semibold">Total</th><td className="px-1 tabular-nums text-ink-2">{num(CRITERIA.reduce((s, c) => s + (d.weights[c.key] ?? 0), 0))}</td>{d.options.map((o) => <td key={o.id} className="px-1.5 text-[15px] font-semibold tabular-nums">{a.results.find((r) => r.id === o.id)!.total.toFixed(1)}</td>)}</tr></tfoot></table>
        </div>
        <form className="mt-4 flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; patch((x) => ({ options: [...x.options, makeOption(name.trim())] })); setName(''); }}><Input aria-label="New alternative" placeholder="Add another alternative" value={name} onChange={(e) => setName(e.target.value)} /><Button type="submit" disabled={d.options.length >= 10 || !name.trim()}><Plus />Add</Button></form>
        {d.options.length >= 10 && <p className="mt-1 text-xs text-ink-2">Ten alternatives is the limit.</p>}
      </Panel>
    </div>
  );
}

function Money({ d, a, patch }: { d: Decision; a: DecisionAnalysis; patch: P }) {
  const c = d.constraints;
  const setC = (p: Partial<typeof c>) => patch((x) => ({ constraints: { ...x.constraints, ...p } }));
  const setF = (oid: string, p: Partial<Decision['options'][number]['financials']>) => patch((x) => ({ options: x.options.map((o) => (o.id === oid ? { ...o, financials: { ...o.financials, ...p } } : o)) }));
  const withVal = a.ranked.filter((r) => r.fin.hasEstimate).slice(0, 5);
  const months = Array.from({ length: c.horizonMonths + 1 }, (_, m) => m);
  return (
    <div className="space-y-5">
      <Panel title="Estimates per alternative" sub="These stay blank until you fill them in. Betwise never guesses revenue." actions={<OriginTag kind="user" />}>
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Financial estimates"><table className="w-full min-w-[820px] text-[13px]"><thead><tr className="text-left text-ink-2">{['Alternative', 'Engineer-weeks', 'Other one-time cost', 'Added monthly cost', 'Monthly profit at full effect', 'Months to ramp', 'Investment', 'NPV', 'Payback'].map((h) => <th key={h} scope="col" className="pb-2 pr-3 font-medium">{h}</th>)}</tr></thead>
          <tbody>{d.options.map((o) => { const r = a.results.find((x) => x.id === o.id)!; const f = o.financials; return <tr key={o.id} className="border-t border-line"><th scope="row" className="min-w-40 py-2 pr-3 text-left font-medium">{o.name}</th><td className="pr-3"><NumberInput label={`${o.name}: engineer-weeks`} value={f.engineerWeeks} min={0} onChange={(n) => setF(o.id, { engineerWeeks: n })} className="w-20" /></td><td className="pr-3"><NumberInput label={`${o.name}: one-time cost`} value={f.upfrontCost} min={0} onChange={(n) => setF(o.id, { upfrontCost: n })} className="w-24" /></td><td className="pr-3"><NumberInput label={`${o.name}: monthly cost`} value={f.monthlyOpex} min={0} onChange={(n) => setF(o.id, { monthlyOpex: n })} className="w-24" /></td><td className="pr-3"><NumberInput label={`${o.name}: monthly profit`} value={f.monthlyValue} min={0} onChange={(n) => setF(o.id, { monthlyValue: n })} className="w-28" /></td><td className="pr-3"><NumberInput label={`${o.name}: ramp`} value={f.rampMonths} min={0} max={36} onChange={(n) => setF(o.id, { rampMonths: n })} className="w-16" /></td><td className="pr-3 tabular-nums">{money(r.fin.investment)}</td><td className={cn('pr-3 font-medium tabular-nums', r.fin.hasEstimate && r.fin.npv < 0 && 'text-bad')}>{r.fin.hasEstimate ? money(r.fin.npv) : '–'}</td><td className="tabular-nums">{r.fin.hasEstimate ? (r.fin.payback === null ? 'Not reached' : `${num(r.fin.payback)} mo`) : '–'}</td></tr>; })}</tbody></table></div>
        <div className="mt-5 grid gap-4 sm:grid-cols-3 lg:grid-cols-5"><Field label="Cost per engineer-week"><NumberInput label="Cost per engineer-week" value={c.weeklyCost} min={0} onChange={(n) => setC({ weeklyCost: n })} /></Field><Field label="Focus on this work"><NumberInput pct label="Focus" value={c.focus} min={0.05} max={1} onChange={(n) => setC({ focus: n })} /></Field><Field label="Months counted"><NumberInput label="Horizon" value={c.horizonMonths} min={3} max={60} onChange={(n) => setC({ horizonMonths: Math.round(n) })} /></Field><Field label="Annual discount rate"><NumberInput pct label="Discount rate" value={c.annualDiscount} min={0} max={1} onChange={(n) => setC({ annualDiscount: n })} /></Field><Field label="Worst and best case"><span className="flex gap-1.5"><NumberInput pct label="Worst case share of value" value={d.worst} min={0} max={1} onChange={(n) => patch({ worst: n })} /><NumberInput pct label="Best case share of value" value={d.best} min={1} max={5} onChange={(n) => patch({ best: n })} /></span></Field></div>
      </Panel>
      {withVal.length ? <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Cumulative cash" sub="Starts at minus the investment. Crossing zero is payback." actions={<OriginTag kind="calculated" />}><Lines summary="Cumulative cash flow by month for each alternative" data={months.map((m) => ({ month: `M${m}`, ...Object.fromEntries(withVal.map((r) => [r.id, Math.round(r.fin.flows.slice(0, m + 1).reduce((x, y) => x + y, 0))])) }))} x="month" ys={withVal.map((r, i) => ({ key: r.id, label: r.name, color: SERIES[i] }))} f={(n) => money(n)} refY={{ v: 0, label: 'Break-even' }} height={280} /></Panel>
        <Panel title="Worst, base and best case" sub={`Net present value at ${pct(d.worst, 0)}, 100% and ${pct(d.best, 0)} of the estimated profit.`} actions={<OriginTag kind="calculated" />}><Columns summary="Net present value by scenario" x="name" data={a.scenarios.filter((s) => withVal.some((r) => r.id === s.id)).map((s) => ({ name: s.name.length > 16 ? `${s.name.slice(0, 15)}…` : s.name, worst: Math.round(s.worst), base: Math.round(s.base), best: Math.round(s.best) }))} ys={[{ key: 'worst', label: 'Worst', color: 'var(--s3)' }, { key: 'base', label: 'Base', color: 'var(--s1)' }, { key: 'best', label: 'Best', color: 'var(--s2)' }]} f={(n) => money(n)} height={280} /></Panel>
      </div> : <Notice title="No return figures yet">Enter a monthly profit estimate for at least one alternative to see cash flow and payback.</Notice>}
      <p className="text-[13px] text-ink-2">For full revenue modelling with churn, pricing and Monte Carlo runs, use the <Link className="text-accent-ink underline" to={`/app/simulator?decision=${d.id}`}>Strategy Simulator</Link>.</p>
    </div>
  );
}

function EvidenceTab({ d, rows }: { d: Decision; rows: Evidence[] }) {
  const wsId = useWsId();
  const feedback = useRows('feedback');
  const [pick, setPick] = useState(false);
  const [q, setQ] = useState('');
  const blank = { text: '', kind: 'note' as Evidence['kind'], stance: 'supports' as Evidence['stance'], strength: 2 as 1 | 2 | 3, source: '', url: '', optionId: '' };
  const [n, setN] = useState(blank);
  const linked = new Set(rows.map((r) => r.sourceId));
  const found = q.length > 1 ? feedback.filter((f) => !linked.has(f.id) && f.text.toLowerCase().includes(q.toLowerCase())).slice(0, 30) : feedback.filter((f) => !linked.has(f.id) && f.sentiment === 'negative').slice(0, 15);
  const add = async () => { await create('evidence', wsId, { ...n, optionId: n.optionId || undefined, url: n.url || undefined, source: n.source || 'You', decisionId: d.id }); setN(blank); };
  const against = rows.filter((r) => r.stance === 'contradicts').length;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
      <Panel title="Evidence" sub="Ids are used as citations in reports and AI answers." actions={feedback.length ? <Button size="sm" onClick={() => setPick(true)}><Plus />From customer feedback</Button> : undefined}>
        {rows.length > 0 && !against && <div className="mb-4"><Notice tone="warn" title="Everything here agrees">Look for evidence against the leading option too. One-sided evidence is the most common reason decisions disappoint.</Notice></div>}
        {rows.length ? <ul className="divide-y divide-line">{evidenceIds(rows).map(({ id, e }) => <li key={e.id} className="flex gap-3 py-3 first:pt-0"><Badge className="mt-0.5 h-fit">{id}</Badge><div className="min-w-0 flex-1"><p className="text-sm">{e.kind === 'quote' ? `“${e.text}”` : e.text}</p><p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-2"><Badge tone={e.stance === 'supports' ? 'ok' : e.stance === 'contradicts' ? 'bad' : 'neutral'}>{e.stance}</Badge>{['', 'weak', 'moderate', 'strong'][e.strength]} {e.kind} from {e.url ? <a href={/^https?:/.test(e.url) ? e.url : undefined} target="_blank" rel="noreferrer" className="underline">{e.source}</a> : e.source}{e.optionId && <>, about {d.options.find((o) => o.id === e.optionId)?.name}</>}{e.kind === 'quote' && e.sourceId && <Link className="underline" to={`/app/feedback?item=${e.sourceId}`}>Open original</Link>}</p></div><DeleteButton what="this evidence" onConfirm={() => void remove('evidence', e.id)} /></li>)}</ul> : <Empty icon={FileText} title="No evidence yet" body="A decision without evidence stays marked as inconclusive. Add a customer quote, a metric or a research finding." />}
      </Panel>
      <Panel title="Add evidence">
        <div className="space-y-3">
          <Field label="What did you learn?"><Textarea value={n.text} onChange={(e) => setN({ ...n, text: e.target.value })} placeholder="7 of 10 interviewed customers gave up during setup" /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Type"><Select value={n.kind} onChange={(e) => setN({ ...n, kind: e.target.value as never })}>{['note', 'quote', 'metric', 'research', 'document'].map((k) => <option key={k}>{k}</option>)}</Select></Field><Field label="Direction"><Select value={n.stance} onChange={(e) => setN({ ...n, stance: e.target.value as never })}>{['supports', 'contradicts', 'context'].map((k) => <option key={k}>{k}</option>)}</Select></Field><Field label="Strength"><Select value={n.strength} onChange={(e) => setN({ ...n, strength: Number(e.target.value) as never })}><option value={1}>Weak</option><option value={2}>Moderate</option><option value={3}>Strong</option></Select></Field><Field label="About"><Select value={n.optionId} onChange={(e) => setN({ ...n, optionId: e.target.value })}><option value="">The whole decision</option>{d.options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select></Field></div>
          <Field label="Source"><Input value={n.source} onChange={(e) => setN({ ...n, source: e.target.value })} placeholder="March interviews" /></Field>
          <Field label="Link (optional)"><Input type="url" value={n.url} onChange={(e) => setN({ ...n, url: e.target.value })} placeholder="https://" /></Field>
          <Button variant="primary" disabled={!n.text.trim()} onClick={() => void add()}>Add evidence</Button>
        </div>
      </Panel>
      <Modal wide open={pick} onOpenChange={setPick} title="Choose customer feedback" description="Selected quotes stay linked to the original record.">
        <Input aria-label="Search feedback" placeholder="Search feedback" value={q} onChange={(e) => setQ(e.target.value)} />
        <ul className="mt-3 divide-y divide-line">{found.map((f) => <li key={f.id} className="flex items-start gap-3 py-2.5"><p className="flex-1 text-sm">{f.text}<span className="block text-xs text-ink-2">{f.source}, {f.segment}, {date(f.date)}</span></p><Button size="sm" onClick={() => void create('evidence', wsId, { decisionId: d.id, text: f.text, kind: 'quote', stance: f.sentiment === 'positive' ? 'contradicts' : 'supports', strength: 2, source: `${f.source}, ${f.segment}`, sourceId: f.id }).then(() => toast.success('Added'))}>Add</Button></li>)}</ul>
        {!found.length && <p className="py-4 text-sm text-ink-2">No matching feedback.</p>}
      </Modal>
    </div>
  );
}

function Assumptions({ d, a, patch }: { d: Decision; a: DecisionAnalysis; patch: P }) {
  const [t, setT] = useState('');
  const set = (id: string, p: Partial<Decision['assumptions'][number]>) => patch((x) => ({ assumptions: x.assumptions.map((q) => (q.id === id ? { ...q, ...p } : q)) }));
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
      <Panel title="Assumptions" sub="Accept what you believe, edit what is close, reject what is wrong. Rejected ones drop out of reports.">
        <ul className="divide-y divide-line">{d.assumptions.map((x) => <li key={x.id} className="flex flex-wrap items-start gap-2 py-3 first:pt-0"><div className="min-w-56 flex-1"><AutoText aria-label="Assumption" value={x.text} onSave={(v) => set(x.id, { text: v, source: 'user' })} className={cn(x.status === 'rejected' && 'line-through opacity-70')} /><p className="mt-1.5 flex gap-1.5"><OriginTag kind={x.source} /><Badge tone={x.status === 'accepted' ? 'ok' : x.status === 'rejected' ? 'bad' : 'warn'}>{x.status}</Badge></p></div><Button size="sm" variant={x.status === 'accepted' ? 'soft' : 'outline'} aria-pressed={x.status === 'accepted'} onClick={() => set(x.id, { status: 'accepted' })}><Check />Accept</Button><Button size="sm" aria-pressed={x.status === 'rejected'} onClick={() => set(x.id, { status: 'rejected' })}><X />Reject</Button></li>)}</ul>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!t.trim()) return; patch((x) => ({ assumptions: [...x.assumptions, { id: uid(), text: t.trim(), source: 'user', status: 'accepted' }] })); setT(''); }}><Input aria-label="New assumption" value={t} onChange={(e) => setT(e.target.value)} placeholder="Add an assumption" /><Button type="submit" disabled={!t.trim()}><Plus />Add</Button></form>
      </Panel>
      <Panel title="Most influential inputs" sub="Where being wrong costs the most. Check these first."><Bullets items={a.flips.slice(0, 4).map(flipText)} empty="No single input reverses the result." /></Panel>
    </div>
  );
}

function Report({ d, a, ev, patch }: { d: Decision; a: DecisionAnalysis; ev: Evidence[]; patch: P }) {
  const n = rulesNarrative(d, a, ev)!;
  const { run, busy, error } = useAi();
  const s = d.synthesis;
  const stale = s && s.inputHash !== hash(d, ev);
  const generate = async () => {
    const r = await run('decision', { data: decisionContext(d, a, ev), fresh: !!s });
    if (!r) return;
    const known = new Set(evidenceIds(ev).map((x) => x.id));
    const text = keepKnownIds(r.data as DecisionOutput, known);
    patch((x) => ({ synthesis: { text, mode: r.mode, model: r.model, at: Date.now(), inputHash: hash(d, ev) }, assumptions: [...x.assumptions, ...text.assumptions.filter((t) => !x.assumptions.some((q) => q.text === t)).map((t) => ({ id: uid(), text: t, source: 'ai' as const, status: 'proposed' as const }))] }));
    track('insight_generated');
  };
  const Sec = ({ title, items, ai }: { title: string; items: string[]; ai?: string[] }) => <div><h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">{title}</h3><Bullets items={items} empty="None recorded." />{!!ai?.length && <div className="mt-2 border-l-2 border-accent pl-3"><OriginTag kind="ai" /><div className="mt-1"><Bullets items={ai} /></div></div>}</div>;
  return (
    <div className="space-y-5">
      <Panel title="AI interpretation" sub="A model reads the calculated result and your evidence, then explains it. It never changes the numbers." actions={<Button variant={s ? 'outline' : 'primary'} size="sm" loading={busy} onClick={() => void generate()}><Sparkles />{s ? 'Run again' : 'Interpret with AI'}</Button>}>
        <AiFallback error={error} rules="The rules-based report below is complete without it." />
        {s ? <div className="space-y-3"><div className="flex flex-wrap items-center gap-2"><RunMeta r={s} /><Badge tone={s.text.uncertainty === 'low' ? 'ok' : 'warn'}>{s.text.uncertainty} uncertainty</Badge>{stale && <Badge tone="warn">Inputs changed since this was written</Badge>}<Rate what="decision" /></div><p className="text-[17px] font-semibold leading-snug">{s.text.headline}</p><p className="max-w-[72ch] text-sm">{s.text.rationale}</p>{!!s.text.evidence.length && <p className="text-[13px] text-ink-2">Evidence used: {s.text.evidence.map((e) => <Badge key={e} className="mr-1">{e}</Badge>)}</p>}</div> : !error && <p className="text-sm text-ink-2">Not run yet.</p>}
      </Panel>
      <Panel title="Decision report" sub={n.headline} actions={<OriginTag kind="rules" />}>
        <p className="max-w-[72ch] text-sm">{n.rationale}</p>
        <div className="mt-6 grid gap-x-10 gap-y-7 md:grid-cols-2">
          <Sec title="Impact and feasibility" items={[n.customerImpact, n.engineering, n.strategic, n.finance, n.opportunity].filter(Boolean)} ai={s?.text.customerImpact ? [s.text.customerImpact] : []} />
          <Sec title="Trade-offs" items={n.tradeoffs} ai={s?.text.tradeoffs} />
          <Sec title="Why this could be wrong" items={n.whyWrong} ai={s?.text.whyWrong} />
          <Sec title="Missing information" items={n.missing} ai={s?.text.missing} />
          <Sec title="Test before you build" items={n.validation} ai={s?.text.validation} />
          <Sec title="First version" items={n.mvp} ai={s?.text.mvp} />
          <Sec title="What would change this" items={n.changeIf} ai={s?.text.changeIf} />
          <Sec title="First 90 days" items={n.plan.map(([p, t]) => `${p}: ${t}`)} />
        </div>
      </Panel>
    </div>
  );
}
const hash = (d: Decision, ev: Evidence[]) => JSON.stringify([d.options, d.weights, d.constraints, d.risk, ev.map((e) => e.id)]).split('').reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 0).toString(36);

function Decide({ d, a, ev, patch, flush }: { d: Decision; a: DecisionAnalysis; ev: Evidence[]; patch: P; flush: () => Promise<void> }) {
  const nav = useNavigate();
  const wsId = useWsId();
  const approvals = useRows('approvals', { key: 'decisionId', value: d.id });
  const chosen = d.chosenOptionId ?? '';
  const [v, setV] = useState({ reviewer: '', vote: 'approve' as 'approve' | 'reject' | 'abstain', note: '' });
  const setE = (i: number, p: Partial<Decision['expected'][number]>) => patch((x) => ({ expected: x.expected.map((e, j) => (j === i ? { ...e, ...p } : e)) }));
  const done = d.status === 'approved' || d.status === 'measured';
  const decide = async (status: 'approved' | 'rejected') => {
    patch({ status, decidedAt: Date.now() });
    await flush();
    await saveVersion({ ...d, status }, status === 'approved' ? 'Approved' : 'Rejected');
    if (status === 'approved') {
      const o = d.options.find((x) => x.id === chosen)!;
      const f = scoreOption(o, d.weights, d.constraints, d.risk).fin;
      const { db } = await import('@/db');
      if (!(await db.t('outcomes').where('decisionId').equals(d.id).count())) await create('outcomes', wsId, { decisionId: d.id, metrics: d.expected.filter((e) => e.metric).map((e) => ({ ...e, actual: null })), estCost: f.investment, actualCost: null, estWeeks: o.financials.engineerWeeks, actualWeeks: null, estValue: o.financials.monthlyValue, actualValue: null, customerFeedback: '', otherChanges: '', lessons: '' });
      await notify(wsId, 'Decision approved', `“${d.title}” is ready to execute.`, `/app/lab/${d.id}?tab=decide`);
      track('decision_approved');
    }
    toast.success(status === 'approved' ? 'Approved. The original forecast is frozen in the Impact Tracker.' : 'Marked as rejected');
  };
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
      <div className="space-y-5">
        <Panel title="Your decision" sub="Betwise ranks. You decide, including against the ranking.">
          <div className="space-y-4">
            <Field label="Chosen alternative"><Select value={chosen} disabled={done} onChange={(e) => patch({ chosenOptionId: e.target.value || undefined })}><option value="">Choose one</option>{a.ranked.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.total.toFixed(1)}){r.feasible ? '' : ', does not fit limits'}</option>)}</Select></Field>
            {chosen && chosen !== a.winner?.id && <Notice tone="warn">This differs from the highest score. Record why below, so the journal can learn from it.</Notice>}
            <Field label="Reason"><Textarea value={d.rationale} disabled={done} onChange={(e) => patch({ rationale: e.target.value })} placeholder="What decided it, in your own words" /></Field>
            <div><p className="mb-2 text-[13px] font-medium">Expected outcome</p>
              {d.expected.map((e, i) => <div key={i} className="mb-2 grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1.6fr_1fr_1fr_1.2fr_auto]"><Input aria-label="Metric" placeholder="Activation rate" value={e.metric} disabled={done} onChange={(x) => setE(i, { metric: x.target.value })} /><NumberInput label="Baseline" value={e.baseline} onChange={(n) => setE(i, { baseline: n })} /><NumberInput label="Target" value={e.target} onChange={(n) => setE(i, { target: n })} /><Select aria-label="Direction" value={e.higherIsBetter ? '1' : '0'} onChange={(x) => setE(i, { higherIsBetter: x.target.value === '1' })}><option value="1">Higher is better</option><option value="0">Lower is better</option></Select><IconButton label="Remove metric" disabled={done} onClick={() => patch((x) => ({ expected: x.expected.filter((_, j) => j !== i) }))}><X /></IconButton></div>)}
              {!done && <Button size="sm" onClick={() => patch((x) => ({ expected: [...x.expected, defaultExpected()] }))}><Plus />Add metric (name, today, target)</Button>}
            </div>
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              {done ? <><Badge tone="ok" className="h-9 px-3"><Check />Approved {d.decidedAt && date(d.decidedAt)}</Badge><Button onClick={() => patch({ status: 'draft' })}>Reopen</Button></> : <><Button variant="primary" disabled={!chosen} onClick={() => void decide('approved')}><Check />Approve decision</Button><Button onClick={() => { patch({ status: 'review' }); void notify(wsId, 'Review requested', `“${d.title}” is waiting for review.`, `/app/lab/${d.id}?tab=decide`); toast.success('Marked for review'); }}>Mark for review</Button><Button variant="ghost" onClick={() => void decide('rejected')}>Reject</Button></>}
              {!chosen && !done && <p className="self-center text-[13px] text-ink-2">Choose an alternative to approve.</p>}
            </div>
          </div>
        </Panel>
        {done && <Panel title="Carry it out" sub="Each one starts from this decision and links back to it."><div className="flex flex-wrap gap-2"><Button onClick={() => void makePrd(d, a, ev, nav)}><FileText />Generate PRD</Button><Button onClick={() => void toRoadmap(d, a).then(() => { toast.success('Added to the roadmap'); nav('/app/roadmap'); })}><MapIcon />Create initiative</Button><Button onClick={() => void toExperiment(d, a).then((n) => nav(`/app/experiments/${n}`))}><FlaskConical />Create experiment</Button><Button onClick={() => nav(`/app/impact?decision=${d.id}`)}>Record outcome</Button></div></Panel>}
      </div>
      <div className="space-y-5">
        <Panel title="Reviewer votes" sub="Recorded in this workspace on your behalf. For votes from other people, share a review link.">
          <ul className="space-y-2 text-sm">{approvals.map((x) => <li key={x.id} className="flex items-start gap-2"><Badge tone={x.vote === 'approve' ? 'ok' : x.vote === 'reject' ? 'bad' : 'neutral'}>{x.vote}</Badge><span className="flex-1"><strong>{x.reviewer}</strong>{x.note && `: ${x.note}`}</span><DeleteButton what="this vote" onConfirm={() => void remove('approvals', x.id)} /></li>)}</ul>
          <div className="mt-3 space-y-2"><div className="flex gap-2"><Input aria-label="Reviewer name" placeholder="Reviewer" value={v.reviewer} onChange={(e) => setV({ ...v, reviewer: e.target.value })} /><Select aria-label="Vote" value={v.vote} onChange={(e) => setV({ ...v, vote: e.target.value as never })} className="w-36"><option value="approve">Approve</option><option value="reject">Reject</option><option value="abstain">Abstain</option></Select></div><Input aria-label="Note" placeholder="Note (optional)" value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} /><Button disabled={!v.reviewer.trim()} onClick={() => void create('approvals', wsId, { ...v, decisionId: d.id }).then(() => setV({ reviewer: '', vote: 'approve', note: '' }))}>Record vote</Button></div>
        </Panel>
        <Panel title="Comments"><Comments entityId={d.id} /></Panel>
      </div>
    </div>
  );
}

function History({ d }: { d: Decision }) {
  const versions = useRows('decisionVersions', { key: 'decisionId', value: d.id }).slice().sort((x, y) => y.version - x.version);
  const [sel, setSel] = useState<string | null>(null);
  const v = versions.find((x) => x.id === sel);
  const now = analyze(d, []);
  const then = v && analyze(v.snapshot, []);
  if (!versions.length) return <Empty icon={Copy} title="No saved versions" body="A version is saved when you approve or reject. You can also save one from the menu before a big change." />;
  const diffs = v ? [
    ...CRITERIA.filter((c) => v.snapshot.weights[c.key] !== d.weights[c.key]).map((c) => `Weight of ${c.label.toLowerCase()}: ${num(v.snapshot.weights[c.key])} to ${num(d.weights[c.key])}`),
    ...d.options.flatMap((o) => { const b = v.snapshot.options.find((x) => x.id === o.id); return b ? CRITERIA.filter((c) => b.scores[c.key] !== o.scores[c.key]).map((c) => `${o.name}, ${c.label.toLowerCase()}: ${num(b.scores[c.key])} to ${num(o.scores[c.key])}`) : [`Added alternative: ${o.name}`]; }),
    ...(['engineers', 'weeks', 'budget'] as const).filter((k) => v.snapshot.constraints[k] !== d.constraints[k]).map((k) => `${k}: ${num(v.snapshot.constraints[k])} to ${num(d.constraints[k])}`),
  ] : [];
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.6fr]">
      <Panel title="Versions"><ul className="space-y-1">{versions.map((x) => <li key={x.id}><button type="button" aria-pressed={sel === x.id} onClick={() => setSel(x.id)} className={cn('w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted', sel === x.id && 'bg-accent-soft')}><strong>Version {x.version}</strong> {x.label}<span className="block text-xs text-ink-2">{ago(x.createdAt)}</span></button></li>)}</ul></Panel>
      {v && then ? <Panel title={`Version ${v.version} compared with now`} actions={<Confirm danger={false} action="Restore" title={`Restore version ${v.version}?`} body="The current state is saved as a version first." onConfirm={() => void saveVersion(d, 'Before restoring').then(() => { const { id: _i, wsId: _w, createdAt: _c, version: _v, ...r } = v.snapshot; return update('decisions', d.id, r); }).then(() => toast.success('Version restored'))} trigger={<Button size="sm">Restore this version</Button>} />}>
        <Columns summary="Scores then and now" x="name" data={d.options.map((o) => ({ name: o.name.slice(0, 16), then: +(then.results.find((r) => r.id === o.id)?.total ?? 0).toFixed(1), now: +now.results.find((r) => r.id === o.id)!.total.toFixed(1) }))} ys={[{ key: 'then', label: `Version ${v.version}`, color: STATUS.mid }, { key: 'now', label: 'Now', color: 'var(--s1)' }]} />
        <h3 className="mb-2 mt-4 text-sm font-semibold">What changed</h3><Bullets items={diffs} empty="No difference in scores, weights or limits." />
      </Panel> : <p className="text-sm text-ink-2">Select a version to compare it with the current state.</p>}
    </div>
  );
}

export async function makePrd(d: Decision, a: DecisionAnalysis, ev: Evidence[], nav: (to: string) => void) {
  const p = buildPrd({ decision: d, analysis: a, evidence: ev });
  const id = await create('prds', d.wsId, p);
  track('prd_generated');
  toast.success('PRD created from this decision');
  nav(`/app/prd/${id}`);
}
const target = (d: Decision, a: DecisionAnalysis) => d.options.find((o) => o.id === (d.chosenOptionId ?? a.winner?.id))!;
async function toRoadmap(d: Decision, a: DecisionAnalysis) {
  const o = target(d, a);
  const weeks = a.results.find((r) => r.id === o.id)!.fin.deliveryWeeks || 2;
  return create('roadmap', d.wsId, { title: o.name, type: 'initiative', lane: 'now', status: 'todo', start: Date.now(), end: Date.now() + Math.max(1, weeks) * 7 * 864e5, owner: '', effort: +(o.financials.engineerWeeks).toFixed(1), progress: 0, objective: OBJECTIVES[d.objective]?.label ?? '', keyResult: d.expected[0]?.metric ? `${d.expected[0].metric}: ${num(d.expected[0].baseline, 3)} to ${num(d.expected[0].target, 3)}` : '', dependsOn: [], risk: o.scores.deliveryRisk! > 6 ? 'high' : o.scores.deliveryRisk! > 3 ? 'medium' : 'low', priority: 1, decisionId: d.id, order: Date.now() });
}
async function toExperiment(d: Decision, a: DecisionAnalysis) {
  const o = target(d, a);
  const e = d.expected[0];
  const rate = e?.baseline && e.baseline > 0 && e.baseline < 1 ? e.baseline : 0.2;
  const id = await create('experiments', d.wsId, { title: `Test: ${o.name}`, type: 'ab', hypothesis: `If we ${o.name.charAt(0).toLowerCase()}${o.name.slice(1)}, then ${e?.metric || 'the target metric'} will improve, because customers report this problem.`, audience: d.customers, primaryMetric: e?.metric ?? '', secondaryMetrics: '', guardrails: 'Support contacts, error rate', baseline: rate, mde: 0.1, alpha: 0.05, power: 0.8, dailyUsers: 200, minPractical: 0.01, stopConditions: 'Stop if a guardrail gets worse by more than 10%.', successCriteria: 'Significant, and larger than the smallest change worth having.', status: 'draft', arms: [{ name: 'Control', users: 0, conversions: 0 }, { name: 'Treatment', users: 0, conversions: 0 }], peeks: 0, findings: '', decisionId: d.id, notes: '' });
  track('experiment_created');
  return id;
}
