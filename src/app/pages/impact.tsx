import { Gauge, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Columns } from '@/components/charts';
import { DeleteButton, ExportMenu } from '@/components/common';
import { AutoText, Badge, Button, DataTable, Empty, Field, IconButton, Input, Notice, NumberInput, OriginTag, PageHead, Panel, Select, Stat, Toggle } from '@/components/ui';
import { create, notify, remove, update, useRows, useRowsState, useWorkspace, useWsId } from '@/db';
import type { Decision, Outcome } from '@/db/types';
import { accuracy, achieved, newOutcome, patterns, recommendNext, variance } from '@/lib/outcomes';
import type { ReportDoc } from '@/lib/report';
import { track } from '@/lib/track';
import { date, money, num, pct, plural, showVal } from '@/lib/utils';
import { useDraft } from '@/lib/useDraft';

export default function Impact() {
  const decisions = useRows('decisions'), loaded = useRowsState('outcomes'), outcomes = loaded ?? [];
  const [sp, setSp] = useSearchParams();
  const wsId = useWsId();
  const did = sp.get('decision') ?? '';
  const settled = decisions.filter((d) => d.status === 'approved' || d.status === 'measured');
  const measured = outcomes.filter((o) => o.measuredAt);
  const waiting = settled.filter((d) => !measured.some((o) => o.decisionId === d.id));
  const cur = outcomes.find((o) => o.decisionId === did), d = decisions.find((x) => x.id === did);
  const making = useRef('');
  useEffect(() => { if (d && !cur && loaded && making.current !== d.id && (d.status === 'approved' || d.status === 'measured')) { making.current = d.id; void create('outcomes', wsId, newOutcome(d)); } }, [d, cur, wsId, loaded]);
  if (d && cur) return <Record d={d} id={cur.id} back={() => setSp({})} />;
  const name = new Map(decisions.map((x) => [x.id, x.title]));
  const val = measured.filter((o) => o.actualValue !== null), wk = measured.filter((o) => o.actualWeeks !== null);
  const acc = val.map((o) => accuracy(o.estValue, o.actualValue)).filter((x): x is number => x !== null);
  const wkA = wk.map((o) => accuracy(o.estWeeks, o.actualWeeks)).filter((x): x is number => x !== null);
  const avg = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
  const pat = patterns(decisions, measured);
  return (
    <>
      <PageHead title="Impact Tracker" sub="What you expected against what happened. A change after a launch does not prove the launch caused it." actions={<Select aria-label="Record an outcome" className="w-60" value="" onChange={(e) => e.target.value && setSp({ decision: e.target.value })}><option value="">Record an outcome…</option>{waiting.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</Select>} />
      {!measured.length ? <Empty icon={Gauge} title="No outcomes yet" body={settled.length ? 'Pick an approved decision above and record what happened.' : 'Approve a decision first. Its targets carry over here so you can compare them with reality.'} action={!settled.length && <Link className="text-sm font-medium text-accent-ink underline" to="/app/lab">Go to Decision Lab</Link>} /> : <div className="space-y-5">
        <Panel title="So far"><div className="grid grid-cols-2 gap-5 sm:grid-cols-4"><Stat label="Decisions measured" value={measured.length} sub={waiting.length ? `${waiting.length} waiting` : 'none waiting'} /><Stat label="Monthly value realized" value={money(val.reduce((a, o) => a + o.actualValue!, 0))} sub={`of ${money(val.reduce((a, o) => a + o.estValue, 0))} forecast`} /><Stat label="Value forecast accuracy" value={pct(avg(acc), 0)} hint="100% means the forecast was exact. Being off by the full amount or more counts as 0%." /><Stat label="Effort forecast accuracy" value={pct(avg(wkA), 0)} /></div></Panel>
        {!!val.length && <Panel title="Forecast against actual monthly value"><Columns data={val.slice(0, 8).map((o) => ({ name: (name.get(o.decisionId) ?? '').slice(0, 28), est: o.estValue, act: o.actualValue }))} x="name" ys={[{ key: 'est', label: 'Forecast', color: 'var(--line-strong)' }, { key: 'act', label: 'Actual' }]} f={(n) => money(Number(n))} summary="Forecast and actual value by decision" /></Panel>}
        {!!pat.length && <Panel title="Patterns in your forecasts" sub="Shown only when at least two decisions support them."><ul className="space-y-3 text-sm">{pat.map((p) => <li key={p.id}><strong>{p.title}.</strong> {p.detail}</li>)}</ul></Panel>}
        <Panel title="Measured decisions"><DataTable<Outcome> rows={measured} caption="Outcomes" onRow={(o) => setSp({ decision: o.decisionId })} cols={[{ key: 't', label: 'Decision', className: 'min-w-56', sort: (o) => name.get(o.decisionId) ?? '', render: (o) => <button type="button" className="text-left font-medium hover:underline" onClick={() => setSp({ decision: o.decisionId })}>{name.get(o.decisionId)}</button> }, { key: 'm', label: 'Main metric', render: (o) => { const m = o.metrics[0]; return m ? `${m.metric}: ${showVal(m.baseline)} → ${showVal(m.actual)} (target ${showVal(m.target)})` : '–'; } }, { key: 'w', label: 'Engineer-weeks', align: 'right', render: (o) => `${num(o.actualWeeks)} / ${num(o.estWeeks)}` }, { key: 'v', label: 'Monthly value', align: 'right', sort: (o) => o.actualValue ?? 0, render: (o) => `${money(o.actualValue)} / ${money(o.estValue)}` }, { key: 'n', label: 'Suggested next step', render: (o) => <Badge>{recommendNext(o).next}</Badge> }, { key: 'x', label: '', render: (o) => <DeleteButton what="this outcome" onConfirm={() => void remove('outcomes', o.id)} /> }]} /><p className="mt-2 text-xs text-ink-2">Effort and value show actual, then estimate.</p></Panel>
      </div>}
    </>
  );
}
function Record({ d, id, back }: { d: Decision; id: string; back: () => void }) {
  const { row: o, patch, state } = useDraft('outcomes', id);
  const ws = useWorkspace();
  const [name, setName] = useState('');
  if (!o) return null;
  const rec = recommendNext(o);
  const m = (i: number, p: Partial<Outcome['metrics'][number]>) => patch((x) => ({ metrics: x.metrics.map((q, j) => (j === i ? { ...q, ...p } : q)) }));
  const finish = async () => {
    patch({ measuredAt: Date.now() });
    await update('decisions', d.id, { status: 'measured' });
    await notify(d.wsId, 'Outcome recorded', d.title, `/app/impact?decision=${d.id}`);
    track('outcome_recorded'); toast.success('Outcome recorded', { description: 'It now counts in your forecast accuracy and Decision Journal.' });
  };
  const chosen = d.options.find((x) => x.id === d.chosenOptionId);
  const doc = (): ReportDoc => ({ title: `Retrospective: ${d.title}`, subtitle: `Decided ${d.decidedAt ? date(d.decidedAt) : 'without a date'}. Measured ${o.measuredAt ? date(o.measuredAt) : 'in progress'}.`, synthetic: ws?.kind === 'demo', blocks: [
    { t: 'h', l: 1, x: 'What was decided' }, { t: 'p', x: `${chosen?.name ?? 'No option recorded'}. ${d.rationale}` },
    { t: 'h', l: 1, x: 'Expected and actual' }, { t: 'table', head: ['Item', 'Expected', 'Actual', 'Difference'], rows: [...o.metrics.map((x) => [x.metric, `${num(x.baseline)} to ${num(x.target)}`, num(x.actual), achieved(x) === null ? '–' : `${pct(achieved(x), 0)} of the planned change`]), ['Engineer-weeks', num(o.estWeeks), num(o.actualWeeks), pct(variance(o.estWeeks, o.actualWeeks), 0)], ['Cost', money(o.estCost), money(o.actualCost), pct(variance(o.estCost, o.actualCost), 0)], ['Monthly value', money(o.estValue), money(o.actualValue), pct(variance(o.estValue, o.actualValue), 0)]] },
    { t: 'h', l: 1, x: 'Suggested next step' }, { t: 'p', x: `${rec.next}: ${rec.why}` },
    { t: 'h', l: 1, x: 'What else changed' }, { t: 'p', x: o.otherChanges || 'Nothing recorded. Without this, the change in metrics cannot be tied to the decision.' },
    { t: 'h', l: 1, x: 'Customer feedback' }, { t: 'p', x: o.customerFeedback || 'None recorded.' }, { t: 'h', l: 1, x: 'Lessons' }, { t: 'p', x: o.lessons || 'None recorded.' }] });
  const Pair = ({ label, est, act, k, f }: { label: string; est: 'estCost' | 'estWeeks' | 'estValue'; act: 'actualCost' | 'actualWeeks' | 'actualValue'; k: 'cost' | 'gain'; f: (n: number | null) => string }) => { const v = variance(o[est], o[act]); return <tr className="border-b border-line"><th scope="row" className="py-2.5 pr-3 text-left font-medium">{label}</th><td className="pr-3"><NumberInput label={`${label} estimate`} min={0} value={o[est]} onChange={(n) => patch({ [est]: n })} className="w-28" /></td><td className="pr-3"><NumberInput label={`${label} actual`} min={0} value={o[act]} onChange={(n) => patch({ [act]: n })} className="w-28" /></td><td>{v === null ? '–' : <Badge tone={Math.abs(v) < 0.1 ? 'neutral' : (k === 'cost') === (v > 0) ? 'bad' : 'ok'}>{v > 0 ? '+' : ''}{pct(v, 0)} ({f(o[act]! - o[est])})</Badge>}</td></tr>; };
  return (
    <>
      <PageHead title={d.title} crumb={<button type="button" onClick={back} className="mb-1 text-[13px] text-ink-2 underline">All outcomes</button>} sub={<>Chosen: {chosen?.name ?? 'not recorded'}. <Link className="text-accent-ink underline" to={`/app/lab/${d.id}`}>Open the decision</Link> <span aria-live="polite" className="ml-2">{state === 'saving' ? 'Saving' : 'Saved'}</span></>} actions={<><ExportMenu label="Retrospective" doc={doc} raw={() => o} /><Button variant="primary" onClick={() => void finish()} disabled={!o.metrics.some((x) => x.actual !== null) && o.actualValue === null}>{o.measuredAt ? 'Update result' : 'Record outcome'}</Button></>} />
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]"><div className="space-y-5">
        <Panel title="Target metrics" sub="Baselines and targets come from the decision.">{o.metrics.length ? <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-[13px]"><thead><tr className="border-b border-line text-left text-ink-2">{['Metric', 'Before', 'Target', 'Actual', 'Reached', ''].map((h) => <th key={h} scope="col" className="py-2 pr-3 font-medium">{h}</th>)}</tr></thead><tbody>{o.metrics.map((x, i) => { const a = achieved(x); return <tr key={i} className="border-b border-line"><th scope="row" className="py-2.5 pr-3 text-left font-medium">{x.metric}</th><td className="pr-3"><NumberInput label={`${x.metric} before`} value={x.baseline} onChange={(n) => m(i, { baseline: n })} className="w-24" /></td><td className="pr-3"><NumberInput label={`${x.metric} target`} value={x.target} onChange={(n) => m(i, { target: n })} className="w-24" /></td><td className="pr-3"><NumberInput label={`${x.metric} actual`} value={x.actual} onChange={(n) => m(i, { actual: n })} className="w-24" /></td><td>{a === null ? '–' : <Badge tone={a >= 0.9 ? 'ok' : a >= 0.4 ? 'warn' : 'bad'}>{pct(a, 0)}</Badge>}</td><td><IconButton label={`Remove ${x.metric}`} onClick={() => patch((q) => ({ metrics: q.metrics.filter((_, j) => j !== i) }))}><Trash2 /></IconButton></td></tr>; })}</tbody></table></div> : <p className="text-sm text-ink-2">No target metric was set. Add one to judge the result.</p>}
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { patch((x) => ({ metrics: [...x.metrics, { metric: name.trim(), baseline: null, target: null, actual: null, higherIsBetter: true }] })); setName(''); } }}><Input aria-label="Metric name" placeholder="Activation rate, %" value={name} onChange={(e) => setName(e.target.value)} className="max-w-60" /><Button type="submit" disabled={!name.trim()}><Plus />Add metric</Button></form></Panel>
        <Panel title="Cost, time and value"><div className="overflow-x-auto"><table className="w-full min-w-[480px] text-[13px]"><thead><tr className="border-b border-line text-left text-ink-2">{['', 'Estimate', 'Actual', 'Difference'].map((h) => <th key={h} scope="col" className="py-2 pr-3 font-medium">{h}</th>)}</tr></thead><tbody>{Pair({ label: 'Engineer-weeks', est: 'estWeeks', act: 'actualWeeks', k: 'cost', f: (n) => plural(n ?? 0, 'week') })}{Pair({ label: 'Cost', est: 'estCost', act: 'actualCost', k: 'cost', f: money })}{Pair({ label: 'Monthly value', est: 'estValue', act: 'actualValue', k: 'gain', f: money })}</tbody></table></div></Panel>
        <Panel title="What happened"><div className="space-y-4"><Field label="What else changed at the same time?" hint="Seasonality, a price change, a campaign. This decides how far you can credit the decision."><AutoText multiline value={o.otherChanges} onSave={(v) => patch({ otherChanges: v })} /></Field><Field label="Customer feedback since launch"><AutoText multiline value={o.customerFeedback} onSave={(v) => patch({ customerFeedback: v })} /></Field><Field label="Lessons"><AutoText multiline value={o.lessons} placeholder="What would you estimate or check differently next time?" onSave={(v) => patch({ lessons: v })} /></Field></div></Panel>
      </div><div className="space-y-5 lg:sticky lg:top-20"><Panel title="Suggested next step" actions={<OriginTag kind="calculated" />}><p className="mb-1 text-lg font-semibold capitalize">{rec.next}</p><p className="text-sm text-ink-2">{rec.why}</p></Panel><Notice title="Before and after is not proof">These numbers show what changed, not why. Only a controlled experiment separates the effect of this decision from everything else.</Notice>{o.metrics.map((x, i) => <Toggle key={i} label={`Higher is better: ${x.metric}`} checked={x.higherIsBetter} onChange={(v) => m(i, { higherIsBetter: v })} />)}</div></div>
    </>
  );
}
