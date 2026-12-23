import { Briefcase, Plus, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { AiFallback, useAi } from '@/components/ai';
import { Lines } from '@/components/charts';
import { DeleteButton, ExportMenu } from '@/components/common';
import { AutoText, Badge, Button, Empty, Field, Input, Notice, NumberInput, OriginTag, PageHead, Panel, Select, Stat } from '@/components/ui';
import { create, db, remove, useRows, useWorkspace, useWsId } from '@/db';
import type { BusinessCase as BC } from '@/db/types';
import { CASE_FIELDS, caseModel, SCEN, scenario } from '@/lib/bizcase';
import { analyze, rulesNarrative } from '@/lib/decision';
import type { Block, ReportDoc } from '@/lib/report';
import { useDraft } from '@/lib/useDraft';
import { date, money, num, pct } from '@/lib/utils';

export default function BusinessCases() {
  const rows = useRows('businessCases'), ds = useRows('decisions');
  const wsId = useWsId();
  const [sp, setSp] = useSearchParams();
  const id = sp.get('id') ?? '';
  const add = async (did?: string) => {
    const d = ds.find((x) => x.id === did);
    const fields: Record<string, string> = {};
    let inv = 50000;
    if (d) {
      const ev = await db.t('evidence').where('decisionId').equals(d.id).toArray(), a = analyze(d, ev), n = rulesNarrative(d, a, ev), w = a.results.find((r) => r.id === d.chosenOptionId) ?? a.winner;
      inv = Math.round(w?.fin.investment ?? inv);
      Object.assign(fields, { problem: d.problem, solution: w?.name ?? '', customers: d.customers, alternatives: a.ranked.map((r) => `${r.name}: ${num(r.total)} of 100${r.feasible ? '' : ', not feasible'}`).join('\n'), risks: n?.whyWrong.join('\n') ?? '', resources: n?.engineering ?? '', strategy: n?.strategic ?? '', metrics: d.expected.map((e) => `${e.metric}: ${num(e.baseline, 3)} to ${num(e.target, 3)}`).join('\n'), recommendation: n?.headline ?? '' });
    }
    setSp({ id: await create('businessCases', wsId, { title: d ? `Business case: ${d.title}` : 'New business case', decisionId: d?.id, fields, tam: 0, samPct: 0.2, somPct: 0.05, sizingSource: '', sizingUrl: '', units: { customers: 100, arpu: 50, margin: 0.8, churn: 0.03, cac: 200, growth: 0.06, fixed: 3000, investment: inv } }) });
  };
  if (id) return <Edit key={id} id={id} back={() => setSp({})} />;
  return <><PageHead title="Business Case Builder" sub="The argument and the numbers behind a request, with every assumption visible." actions={<><Select aria-label="Start from a decision" className="w-56" value="" onChange={(e) => e.target.value && void add(e.target.value)}><option value="">Start from a decision…</option>{ds.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</Select><Button variant="primary" onClick={() => void add()}><Plus />Blank case</Button></>} />
    {rows.length ? <ul className="divide-y divide-line rounded-xl border border-line bg-surface">{rows.map((r) => <li key={r.id} className="flex items-center gap-3 px-4 py-3"><button type="button" className="flex-1 text-left font-medium hover:underline" onClick={() => setSp({ id: r.id })}>{r.title}</button><span className="text-[13px] text-ink-2">{date(r.updatedAt)}</span><DeleteButton what={r.title} onConfirm={() => void remove('businessCases', r.id)} /></li>)}</ul> : <Empty icon={Briefcase} title="No business cases yet" body="Start from a decision to carry over the problem, alternatives, risks and cost." />}</>;
}
function Edit({ id, back }: { id: string; back: () => void }) {
  const { row: b, patch, state } = useDraft('businessCases', id);
  const ws = useWorkspace();
  const ai = useAi();
  const [writing, setWriting] = useState(false);
  if (!b) return null;
  const setF = (k: string, v: string) => patch((x) => ({ fields: { ...x.fields, [k]: v } }));
  const setU = (p: Partial<BC['units']>) => patch((x) => ({ units: { ...x.units, ...p } }));
  const res = SCEN.map((s) => ({ s, r: caseModel(scenario(b.units, s)) })), base = res[1]!.r;
  const sam = b.tam * b.samPct, som = sam * b.somPct;
  const sourced = !!b.sizingSource.trim();
  const write = async () => {
    setWriting(true);
    const r = await ai.run('document', { ask: 'An executive summary of 3 to 5 sentences for this business case. No heading.', data: `${CASE_FIELDS.map(([k, l]) => `${l}: ${b.fields[k] ?? ''}`).join('\n')}\nCALCULATED: investment ${b.units.investment}, 36-month NPV ${Math.round(base.npv)}, payback ${base.payback === null ? 'not within 36 months' : `${num(base.payback)} months`}. All inputs are user assumptions.` });
    if (r) { setF('summary', r.data); toast.success('Summary written. Check it before you share it.'); } setWriting(false);
  };
  const doc = (): ReportDoc => ({ title: b.title, subtitle: date(Date.now()), synthetic: ws?.kind === 'demo', blocks: [...CASE_FIELDS.filter(([k]) => b.fields[k]).flatMap(([k, l]) => [{ t: 'h', l: 1, x: l }, { t: 'p', x: b.fields[k]! }] as Block[]), { t: 'h', l: 1, x: 'Market size' }, { t: 'p', x: b.tam ? `TAM ${money(b.tam)}, SAM ${money(sam)}, SOM ${money(som)} a year. ${sourced ? `Source: ${b.sizingSource} ${b.sizingUrl}` : 'No source given. Treat these as assumptions.'}` : 'Not estimated.' }, { t: 'h', l: 1, x: 'Financial case' }, { t: 'p', x: 'All inputs are assumptions entered by the author. 36 months, 10% annual discount rate.' }, { t: 'table', head: ['Scenario', 'NPV', 'Payback', 'Cumulative profit'], rows: res.map(({ s, r }) => [s.name, money(r.npv), r.payback === null ? 'over 36 months' : `${num(r.payback)} months`, money(r.profit)]) }, { t: 'table', head: ['Assumption', 'Value'], rows: [['Starting customers', num(b.units.customers, 0)], ['Monthly revenue per customer', money(b.units.arpu)], ['Gross margin', pct(b.units.margin)], ['Monthly churn', pct(b.units.churn)], ['New customers a month', pct(b.units.growth)], ['Acquisition cost', money(b.units.cac)], ['Fixed monthly cost', money(b.units.fixed)], ['Investment', money(b.units.investment)]] }] });
  const N = ({ k, l, p, h }: { k: keyof BC['units']; l: string; p?: boolean; h?: string }) => <Field label={l} hint={h}><NumberInput label={l} min={0} max={p ? 1 : undefined} pct={p} value={b.units[k]} onChange={(n) => setU({ [k]: n })} /></Field>;
  return (
    <>
      <PageHead crumb={<button type="button" onClick={back} className="mb-1 text-[13px] text-ink-2 underline">All business cases</button>} title={<Input aria-label="Title" value={b.title} onChange={(e) => patch({ title: e.target.value })} className="h-auto max-w-2xl border-transparent bg-transparent px-0 text-[24px] font-semibold" />} sub={<>{b.decisionId && <Link to={`/app/lab/${b.decisionId}`} className="mr-2 text-accent-ink underline">Linked decision</Link>}<span aria-live="polite">{state === 'saving' ? 'Saving' : 'Saved'}</span></>} actions={<><Button loading={writing} onClick={() => void write()}><Sparkles />Write summary with AI</Button><ExportMenu label="Download case" doc={doc} raw={() => b} /></>} />
      <div className="mb-4"><AiFallback error={ai.error} /></div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]"><Panel title="The argument"><div className="space-y-4">{CASE_FIELDS.map(([k, l, ph]) => <Field key={k} label={l}><AutoText multiline rows={3} value={b.fields[k] ?? ''} placeholder={ph} onSave={(v) => setF(k, v)} /></Field>)}</div></Panel>
        <div className="space-y-5"><Panel title="Result after 36 months" actions={<OriginTag kind="calculated" />}><div className="space-y-3">{res.map(({ s, r }) => <div key={s.id} className="grid grid-cols-3 gap-2"><Stat label={s.name} value={money(r.npv)} sub="NPV" /><Stat label="Payback" value={r.payback === null ? 'Over 36' : num(r.payback)} sub="months" /><Stat label="Profit" value={money(r.profit)} sub="cumulative" /></div>)}</div><p className="mt-3 text-xs text-ink-2">Cautious: 40% less growth, 30% more churn, 25% more investment. Optimistic: 30% more growth, 20% less churn.</p></Panel>
          <Panel title="Cumulative cash"><Lines data={base.rows.map((r, i) => ({ m: r.m, worst: res[0]!.r.rows[i]!.cum, base: r.cum, best: res[2]!.r.rows[i]!.cum }))} x="m" ys={[{ key: 'worst', label: 'Cautious', dash: true }, { key: 'base', label: 'Expected' }, { key: 'best', label: 'Optimistic', dash: true }]} f={(n) => money(Number(n))} refY={{ v: 0, label: 'Break-even' }} summary="Cumulative cash by month" /></Panel>
          <Panel title="Assumptions"><div className="grid grid-cols-2 gap-4">{N({ k: 'investment', l: 'Investment' })}{N({ k: 'fixed', l: 'Fixed cost a month' })}{N({ k: 'customers', l: 'Starting customers' })}{N({ k: 'growth', l: 'New customers a month', p: true })}{N({ k: 'arpu', l: 'Revenue per customer' })}{N({ k: 'margin', l: 'Gross margin', p: true })}{N({ k: 'churn', l: 'Monthly churn', p: true })}{N({ k: 'cac', l: 'Acquisition cost' })}</div><div className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-4"><Stat label="LTV to CAC" value={base.eco.ltvCac === null ? '–' : `${num(base.eco.ltvCac)}×`} /><Stat label="Break-even customers" value={num(base.breakEvenCustomers, 0)} sub="to cover fixed cost" /></div></Panel>
          <Panel title="Market size" sub="A source, or a clearly stated assumption."><div className="grid grid-cols-2 gap-4"><Field label="Total market a year"><NumberInput label="TAM" min={0} value={b.tam} onChange={(n) => patch({ tam: n })} /></Field><Field label="Reachable share"><NumberInput label="SAM share" pct min={0} max={1} value={b.samPct} onChange={(n) => patch({ samPct: n })} /></Field><Field label="Share you can win"><NumberInput label="SOM share" pct min={0} max={1} value={b.somPct} onChange={(n) => patch({ somPct: n })} /></Field><div><p className="text-[13px] text-ink-2">Obtainable</p><p className="text-lg font-semibold">{money(som)}</p><Badge tone={sourced ? 'teal' : 'warn'}>{sourced ? 'sourced' : 'assumption'}</Badge></div><Field label="Source or reasoning" className="col-span-2"><AutoText multiline rows={2} value={b.sizingSource} onSave={(v) => patch({ sizingSource: v })} /></Field><Field label="Link" className="col-span-2"><AutoText value={b.sizingUrl} placeholder="https://" onSave={(v) => patch({ sizingUrl: v })} /></Field></div>{!sourced && b.tam > 0 && <div className="mt-3"><Notice tone="warn">Add where this number comes from. Exports label it as an assumption until you do.</Notice></div>}{b.tam > 0 && base.rows.at(-1)!.revenue * 12 > som && <div className="mt-3"><Notice tone="warn">The model reaches {money(base.rows.at(-1)!.revenue * 12)} a year, more than the {money(som)} you say you can win.</Notice></div>}</Panel></div></div>
    </>
  );
}
