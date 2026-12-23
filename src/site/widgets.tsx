import { ArrowRight, RotateCcw } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { ROLES, type RoleId } from '@shared/ai';
import { Lines } from '@/components/charts';
import { Badge, Button, Hint, Meter, OriginTag, Range, Textarea } from '@/components/ui';
import { getActiveWsId } from '@/db';
import type { Decision } from '@/db/types';
import { DEFAULT_SIM, simulate, type SimInputs } from '@/engine/simulation';
import { analyze, draftFromText, flipText, rulesNarrative, VERDICT, type DecisionDraft } from '@/lib/decision';
import { clusterTexts, sentimentLabel, sentimentScore } from '@/engine/text';
import { putDraft } from '@/lib/handoff';
import { lensRank, rulesPanel, rulesSummary } from '@/lib/boardroom';
import { track } from '@/lib/track';
import { cn, money, num, pct, plural } from '@/lib/utils';

export const EXAMPLE = 'We have four engineers and eight weeks. Should we improve onboarding, introduce a referral program or build an AI assistant?';
const EXAMPLES = [['Pricing', 'We have 2 engineers and 5 weeks. Should we raise prices for new customers, introduce usage-based pricing or add an annual plan?'], ['Technical debt', 'We have 6 engineers and 8 weeks. Should we rewrite the reporting service, improve reliability or ship the requested dashboard features?'], ['Build or buy', 'We have 3 engineers and 10 weeks. Should we build our own billing system or buy a billing platform?']] as const;

export function useTry(initial = EXAMPLE) {
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<DecisionDraft>(() => draftFromText(initial));
  const [mine, setMine] = useState(false);
  const [err, setErr] = useState('');
  const run = (t = text) => {
    const v = t.trim();
    if (v.length < 12) { setErr('Describe the choice in a sentence, with at least two alternatives.'); return false; }
    const d = draftFromText(v);
    if (d.options.length < 2) { setErr('I could not find alternatives in that. Try “Should we do A, B or C?”'); return false; }
    setErr(''); setDraft(d); setMine(true); track('playground_started'); track('playground_completed');
    return true;
  };
  return { text, setText, draft, mine, err, run, reset: () => { setDraft(draftFromText(initial)); setMine(false); setText(''); } };
}
export function useCarryOver() {
  const nav = useNavigate();
  return (text: string) => { putDraft(text); void nav(getActiveWsId() ? '/app/lab/new' : '/app/start?new=1'); };
}
export function DecisionForm({ t, after }: { t: ReturnType<typeof useTry>; after?: () => void }) {
  const go = (s?: string) => { if (t.run(s)) after?.(); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); go(); }}>
      <div className="rounded-xl border border-line-strong/60 bg-surface p-2 shadow-card focus-within:border-accent"><Textarea aria-label="Describe a product decision" aria-invalid={!!t.err} aria-describedby={t.err ? 'try-err' : undefined} rows={3} value={t.text} onChange={(e) => t.setText(e.target.value)} placeholder={EXAMPLE} className="resize-none border-0 bg-transparent text-[15px]" onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) go(); }} /><div className="flex items-center justify-between gap-2 px-1 pt-1"><span className="text-[13px] text-ink-2">Runs in your browser</span><Button type="submit" variant="primary">Compare options<ArrowRight /></Button></div></div>
      {t.err && <p id="try-err" role="alert" className="mt-2 text-[13px] text-bad">{t.err}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px]"><span className="text-ink-2">Or try</span>{EXAMPLES.map(([l, x]) => <button key={l} type="button" className="rounded-md px-1.5 py-1 font-medium text-accent-ink underline-offset-2 hover:underline" onClick={() => { t.setText(x); go(x); }}>{l}</button>)}</div>
    </form>
  );
}
/** The same scoring that runs in the workspace, in a compact form. */
export function DecisionSheet({ d, mine, reset }: { d: DecisionDraft; mine: boolean; reset?: () => void }) {
  const a = useMemo(() => analyze(d, []), [d]), n = useMemo(() => rulesNarrative(d, a, []), [d, a]);
  const carry = useCarryOver();
  if (!a.winner || !n) return null;
  const top = a.ranked[0]!.total;
  return (
    <section aria-label={mine ? 'Your comparison' : 'Example comparison'} aria-live="polite" className="rounded-2xl border border-line bg-surface shadow-pop">
      <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3"><span className="text-sm font-semibold">{mine ? 'Your first comparison' : 'Example comparison'}</span><Badge tone={VERDICT[a.verdict].tone}>{VERDICT[a.verdict].label}</Badge></header>
      <div className="px-5 py-4"><p className="text-[15px] font-medium leading-snug">{n.headline}</p>
        <ol className="mt-4 space-y-3">{a.ranked.map((r, i) => <li key={r.id}><div className="mb-1 flex items-baseline justify-between gap-3 text-sm"><span className={cn(i === 0 && 'font-semibold')}>{r.name}{!r.feasible && <span className="ml-2 text-[13px] text-bad">does not fit the time</span>}</span><span className="tabular-nums">{num(r.total)}</span></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className={cn('h-full rounded-full transition-[width] duration-500', i === 0 ? 'bg-accent' : 'bg-line-strong/60')} style={{ width: `${(r.total / Math.max(top, 1)) * 100}%` }} /></div></li>)}</ol>
        {a.flips[0] && <div className="mt-5 border-t border-line pt-4"><p className="text-[13px] font-semibold">What would change this</p><p className="mt-1 text-sm text-ink-2">{flipText(a.flips[0])}</p></div>}
        <div className="mt-4"><p className="text-[13px] font-semibold">Before you trust it</p><ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-ink-2">{n.missing.slice(0, 2).map((m) => <li key={m}>{m}</li>)}</ul></div></div>
      <footer className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3"><OriginTag kind="template" /><span className="flex-1 text-[13px] text-ink-2">Scores start from rules of thumb. You correct them.</span>{mine && reset && <Button size="sm" variant="ghost" onClick={reset}><RotateCcw />Reset</Button>}<Button size="sm" variant={mine ? 'primary' : 'outline'} onClick={() => carry(d.problem)}>{mine ? 'Save and continue' : 'Open this one'}</Button></footer>
    </section>
  );
}
export function BoardTry({ draft }: { draft?: DecisionDraft }) {
  const [role, setRole] = useState<RoleId>('cfo');
  const d = useMemo(() => ({ ...(draft ?? draftFromText(EXAMPLE)), id: 'preview', wsId: '', createdAt: 0, updatedAt: 0 }) as Decision, [draft]);
  const R: RoleId[] = ['ceo', 'cfo', 'cto', 'cpo', 'growth', 'devil'];
  const { a, panels, sum } = useMemo(() => { const x = analyze(d, []), p = R.map((r) => rulesPanel(d, x, [], r)); return { a: x, panels: p, sum: rulesSummary(x, p) }; }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = panels.find((x) => x.role === role)!, rk = lensRank(d, role);
  return (
    <div className="grid overflow-hidden rounded-2xl border border-line bg-surface shadow-card md:grid-cols-[220px_1fr]">
      <ul className="flex gap-1 overflow-x-auto border-b border-line p-2 md:flex-col md:border-b-0 md:border-r">{R.map((r) => { const x = panels.find((q) => q.role === r)!; return <li key={r} className="shrink-0"><button type="button" aria-pressed={role === r} onClick={() => setRole(r)} className={cn('w-full rounded-lg px-3 py-2 text-left hover:bg-muted', role === r && 'bg-accent-soft')}><span className="block whitespace-nowrap text-sm font-medium">{ROLES[r].name}</span><span className="hidden truncate text-[13px] text-ink-2 md:block md:max-w-44">{x.option}</span></button></li>; })}</ul>
      <div className="p-5 sm:p-6" aria-live="polite"><p className="text-[13px] text-ink-2">Cares about {ROLES[role].lens}</p><p className="mt-2 text-[17px] font-medium leading-snug">{p.recommendation}</p>
        <div className="mt-5 grid gap-5 sm:grid-cols-2"><div><h3 className="text-[13px] font-semibold">Ranks the options</h3><ul className="mt-2 space-y-2">{rk.ranked.slice(0, 4).map((x) => <li key={x.id} className="text-[13px]"><div className="mb-1 flex justify-between"><span>{x.name}</span><span className="tabular-nums">{num(x.score, 0)}</span></div><Meter label={x.name} value={x.score / 100} /></li>)}</ul></div><div><h3 className="text-[13px] font-semibold">Asks</h3><ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm">{p.questions.slice(0, 3).map((q) => <li key={q}>{q}</li>)}</ul></div></div>
        <p className="mt-5 rounded-lg bg-muted px-4 py-3 text-sm">{sum.disagreements[0] ?? sum.consensus}</p><p className="mt-3 text-[13px] text-ink-2">These are simulated viewpoints worked out from the scores, not real people. {a.winner?.name && `The overall score currently favours “${a.winner.name}”.`}</p></div>
    </div>
  );
}
const SAMPLE = `Setup took me two hours and I still could not import my data
The import failed three times with no explanation
I love the new editor, so much faster
Importing a spreadsheet is really confusing
Slack messages stopped arriving yesterday
Slack notifications are delayed by hours
Reports are great for our Monday meeting
Could not finish setup without calling support
Slack integration broke again after the update
Import error 500 when the file is large`;
export function FeedbackTry() {
  const [text, set] = useState(SAMPLE);
  const t = useDeferredValue(text);
  const r = useMemo(() => {
    const l = t.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 300);
    const c = clusterTexts(l, l.length < 40 ? Math.max(2, Math.min(5, Math.round(l.length / 3.3))) : undefined).filter((x) => x.members.length).sort((a, b) => b.members.length - a.members.length);
    return { l, c, neg: l.filter((x) => sentimentLabel(sentimentScore(x)) === 'negative').length };
  }, [t]);
  return (
    <div className="grid gap-5 lg:grid-cols-2"><div><Textarea aria-label="Customer comments, one per line" rows={12} value={text} onChange={(e) => set(e.target.value)} className="text-[13px] leading-6" /><p className="mt-2 text-[13px] text-ink-2">Sample comments, one per line. Replace them with your own. They stay on this page.</p></div>
      <div aria-live="polite" className="rounded-2xl border border-line bg-surface p-5 shadow-card"><p className="text-sm"><strong className="font-semibold">{plural(r.l.length, 'comment')}</strong>, {pct(r.l.length ? r.neg / r.l.length : 0, 0)} negative, in {plural(r.c.length, 'group')}</p><ul className="mt-4 divide-y divide-line">{r.c.slice(0, 5).map((c, i) => <li key={i} className="py-3"><div className="flex justify-between gap-3 text-sm"><span className="font-medium">{c.label}</span><span className="tabular-nums text-ink-2">{c.members.length}</span></div><p className="mt-1 text-[13px] text-ink-2">“{r.l[c.exemplars[0] ?? c.members[0]!]}”</p></li>)}</ul></div></div>
  );
}
export function SimTry() {
  const [i, set] = useState<SimInputs>({ ...DEFAULT_SIM, churnDelta: -0.008, investment: 60000, monthlyCost: 500 });
  const r = useMemo(() => simulate(i), [i]), F = [['churnDelta', 'Change in monthly churn', -0.03, 0.01, 0.001, (n: number) => `${num(n * 100, 1)} points`], ['acquisitionLift', 'Change in new customers', -0.2, 0.5, 0.01, (n: number) => pct(n, 0)], ['investment', 'One-time cost', 0, 300000, 5000, (n: number) => money(n)], ['delayMonths', 'Months until launch', 0, 12, 1, (n: number) => String(n)]] as const;
  const chart = r.base.map((b, m) => ({ m, without: b.mrr, with: r.scenario[m]!.mrr }));
  return (
    <div className="grid gap-6 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6 lg:grid-cols-[300px_1fr]"><div className="space-y-5">{F.map(([k, l, min, max, step, f]) => <Range key={k} label={l} min={min} max={max} step={step} value={i[k]} format={f} onChange={(n) => set({ ...i, [k]: n })} />)}<p className="text-[13px] text-ink-2">Example business: {num(i.customers, 0)} customers paying {money(i.arpu)} a month, {pct(i.churn)} monthly churn.</p></div>
      <div className="min-w-0"><div className="mb-3 grid grid-cols-3 gap-3">{([['Net present value', money(r.npv), 'All future cash at today’s value, using a 10% yearly rate.'], ['Payback', r.payback === null ? 'Not reached' : `${num(r.payback)} months`, 'When the extra profit has covered the cost.'], ['Revenue at the end', `${r.mrrDelta >= 0 ? '+' : ''}${money(r.mrrDelta)}`, 'Extra monthly revenue in the last month.']] as const).map(([l, v, h]) => <div key={l}><p className="flex items-center text-[13px] text-ink-2">{l}<Hint text={h} /></p><p className={cn('text-lg font-semibold tabular-nums sm:text-xl', l === 'Net present value' && r.npv < 0 && 'text-bad')}>{v}</p></div>)}</div><Lines data={chart} x="m" ys={[{ key: 'without', label: 'Without', color: 'var(--line-strong)' }, { key: 'with', label: 'With the change' }]} f={(n) => money(Number(n))} height={230} summary="Monthly revenue with and without the change" /></div></div>
  );
}

const KNOBS: [string, string][] = [['customerValue', 'Customer value'], ['revenue', 'Revenue potential'], ['acquisition', 'Bringing in new customers'], ['effort', 'Low effort'], ['deliveryRisk', 'Low delivery risk']];
/** Changes the weights of the current example and shows where the leader's points come from. */
export function WeightsTry({ draft }: { draft: DecisionDraft }) {
  const [w, setW] = useState<Record<string, number>>({});
  const d = useMemo(() => ({ ...draft, weights: { ...draft.weights, ...w } }), [draft, w]);
  const a = useMemo(() => analyze(d, []), [d]), was = useMemo(() => analyze(draft, []), [draft]);
  const lead = a.ranked[0];
  if (!lead) return null;
  const parts = [...lead.contributions].sort((x, y) => y.points - x.points).slice(0, 4);
  return (
    <div className="rounded-2xl border border-line bg-surface p-6 shadow-card">
      <p className="mb-4 text-sm font-semibold">How much does each of these matter?</p>
      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">{KNOBS.map(([k, l]) => <Range key={k} label={l} value={d.weights[k] ?? 0} min={0} max={20} step={1} format={(n) => (n === 0 ? 'ignored' : String(n))} onChange={(n) => setW((x) => ({ ...x, [k]: n }))} />)}{Object.keys(w).length > 0 && <Button size="sm" variant="ghost" className="self-end justify-self-start" onClick={() => setW({})}><RotateCcw />Reset weights</Button>}</div>
      <ol aria-live="polite" className="mt-6 space-y-2 border-t border-line pt-5">{a.ranked.map((r, i) => { const from = was.ranked.findIndex((x) => x.id === r.id); return <li key={r.id} className="flex items-baseline gap-3 text-sm"><span className="w-4 tabular-nums text-ink-2">{i + 1}</span><span className={cn('flex-1', i === 0 && 'font-semibold')}>{r.name}{!r.feasible && <span className="ml-2 text-[13px] text-bad">does not fit</span>}</span>{from !== i && <span className="text-[13px] text-ink-2">was {from + 1}</span>}<span className="tabular-nums">{num(r.total)}</span></li>; })}</ol>
      <p className="mt-5 text-[13px] text-ink-2">“{lead.name}” earns most of its points from {parts.map((p) => `${p.label.toLowerCase()} (${num(p.points)})`).join(', ')}.</p>
    </div>
  );
}
