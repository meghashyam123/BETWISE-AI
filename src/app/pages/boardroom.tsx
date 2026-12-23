import { ChevronDown, Cpu, ListChecks, MessageCircleQuestion, Sparkles, UsersRound } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { keepKnownIds, ROLE_IDS, ROLES, type BoardSummary, type Panel as P, type RoleId } from '@shared/ai';
import { AiFallback, Rate, RunMeta, useAi, useAiStatus } from '@/components/ai';
import { Bullets, DeleteButton, ExportMenu } from '@/components/common';
import { Badge, Button, Empty, Input, Meter, Notice, OriginTag, PageHead, PageSkeleton, Panel } from '@/components/ui';
import { create, remove, update, useRow, useRows, useWorkspace } from '@/db';
import type { Assessment } from '@/db/types';
import { lensRank, rulesFollowup, rulesPanel, rulesSummary } from '@/lib/boardroom';
import { analyze, decisionContext, evidenceIds } from '@/lib/decision';
import { decisionReport } from '@/lib/report';
import { track } from '@/lib/track';
import { ago, cn, num } from '@/lib/utils';

const TONE = { support: 'ok', caution: 'warn', oppose: 'bad' } as const;
const STANCE = { support: 'Supports the leader', caution: 'Supports with concerns', oppose: 'Prefers another option' };
type Style = 'rules' | 'quick' | 'advanced' | 'local';
const STYLES: { id: Style; name: string; icon: typeof Cpu; text: string }[] = [
  { id: 'rules', name: 'Checks only', icon: ListChecks, text: 'Fixed rules re-score the decision from each viewpoint. No AI, instant.' },
  { id: 'quick', name: 'Quick review', icon: Sparkles, text: 'One AI request writes every viewpoint together. A multi-perspective analysis, not separate reviewers.' },
  { id: 'advanced', name: 'Advanced review', icon: UsersRound, text: 'One independent AI request per viewpoint, then a critique of all of them. Uses more of the daily limit.' },
  { id: 'local', name: 'Local review', icon: Cpu, text: 'Independent viewpoints from a model running in this browser. Nothing is sent anywhere.' },
];
/** Only names people who took part in this review. */
const suggest = (r: RoleId[]) => [...(r.length > 1 ? [`Why might the ${ROLES[r[0]!].name} and the ${ROLES[r[1]!].name} see this differently?`] : []), ...(r.length ? [`What evidence would change the ${ROLES[r.at(-1)!].name}’s recommendation?`] : []), 'How can we reduce development costs?', 'What are the biggest risks we are ignoring?', 'What is the strongest argument against this proposal?'];

export default function Boardroom() {
  const { id } = useParams();
  const nav = useNavigate();
  const decisions = useRows('decisions');
  const d = useRow('decisions', id);
  const evidence = useRows('evidence', { key: 'decisionId', value: id }).slice().reverse();
  const past = useRows('assessments', { key: 'decisionId', value: id }).slice().sort((a, b) => b.createdAt - a.createdAt);
  const ws = useWorkspace();
  const ai = useAi();
  const status = useAiStatus();
  const [roles, setRoles] = useState<RoleId[]>(['ceo', 'cfo', 'cto', 'cpo', 'devil']);
  const [style, setStyle] = useState<Style>('rules');
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const a = useMemo(() => (d ? analyze(d, evidence) : null), [d, evidence]);
  const cur = past.find((p) => p.id === sel) ?? past[0];

  if (!id) return (
    <>
      <PageHead title="AI Boardroom" sub="Ten viewpoints examine the same decision and show where their priorities conflict. They are simulations. Real stakeholders still need to be asked." />
      {decisions.length ? <Panel title="Choose a decision to review"><ul className="divide-y divide-line">{decisions.map((x) => <li key={x.id}><Link to={`/app/boardroom/${x.id}`} className="flex items-center justify-between gap-4 rounded-lg px-2 py-3 hover:bg-muted"><span className="font-medium">{x.title}</span><span className="shrink-0 text-[13px] text-ink-2">{x.options.length} alternatives</span></Link></li>)}</ul></Panel> : <Empty icon={UsersRound} title="No decision to review yet" body="The Boardroom reviews a decision from the Decision Lab." action={<Button variant="primary" onClick={() => nav('/app/lab/new')}>Describe a decision</Button>} />}
    </>
  );
  if (d === undefined || !ws) return <PageSkeleton />;
  if (!d || !a?.winner) return <Empty icon={UsersRound} title="Decision not found" body="It may have been deleted." action={<Button onClick={() => nav('/app/boardroom')}>Choose another</Button>} />;

  const known = new Set(evidenceIds(evidence).map((x) => x.id));
  const save = (x: { mode: Assessment['mode']; style: Assessment['style']; model?: string; panels: P[]; summary: BoardSummary }) => create('assessments', d.wsId, { decisionId: d.id, followups: [], ...x }).then((n) => { setSel(n); track('boardroom_completed'); });
  const start = async () => {
    track('boardroom_started');
    if (style === 'rules') { const panels = roles.map((r) => rulesPanel(d, a, evidence, r)); await save({ mode: 'rules', style: 'quick', panels, summary: rulesSummary(a, panels) }); return; }
    const data = decisionContext(d, a, evidence);
    if (style === 'quick') {
      const r = await ai.run('board', { data, roles, fresh: !!cur });
      if (!r) return;
      const got = r.data.panels.filter((p, i, all) => roles.includes(p.role) && all.findIndex((q) => q.role === p.role) === i).map((p) => keepKnownIds(p, known));
      if (got.length < roles.length) toast(`The model answered for ${got.length} of ${roles.length} viewpoints.`);
      if (got.length) await save({ mode: r.mode, style: 'quick', model: r.model, panels: got, summary: r.data.summary });
      return;
    }
    const mode = style === 'local' ? ('local' as const) : undefined;
    const panels: P[] = [];
    let used: { mode: 'cloud' | 'local'; model: string } | null = null;
    for (const [i, role] of roles.entries()) {
      setProgress({ done: i, total: roles.length + 1, label: `${ROLES[role].name} is reviewing` });
      const r = await ai.run('boardAgent', { data, roles: [role], mode, fresh: !!cur });
      if (!r) break; // Limit reached or model failed: keep what we already have.
      used = r;
      panels.push(keepKnownIds({ ...r.data, role }, known));
    }
    if (panels.length && used) {
      setProgress({ done: roles.length, total: roles.length + 1, label: 'Comparing the assessments' });
      const brief = panels.map((p) => `${ROLES[p.role].name}: ${p.stance}, prefers "${p.option}". ${p.recommendation} Concerns: ${p.concerns.join(' ')}`).join('\n');
      const s = panels.length > 1 ? await ai.run('boardSummary', { data: `${brief}\n\n${data}`.slice(0, 11500), mode }) : null;
      await save({ mode: used.mode, style: 'advanced', model: used.model, panels, summary: s?.data ?? rulesSummary(a, panels) });
      if (panels.length < roles.length) toast(`Stopped after ${panels.length} of ${roles.length}. Completed assessments were kept.`);
    }
    setProgress(null);
  };
  const why = (s: Style) => (s === 'rules' ? null : s === 'local' ? (status.loaded ? null : 'Load a local model in Settings first.') : status.active === 'calc' ? (status.status?.reason ?? 'AI is off or not available.') : null);
  const blocked = why(style);
  return (
    <>
      <PageHead title="AI Boardroom" sub={<>Reviewing <Link className="font-medium text-accent-ink underline underline-offset-2" to={`/app/lab/${d.id}`}>{d.title}</Link></>} actions={cur && <ExportMenu doc={() => decisionReport(d, a, evidence, cur, ws.kind === 'demo')} label="Export report" />} />
      <div className="grid items-start gap-5 lg:grid-cols-[300px_1fr]">
        <div className="space-y-5 lg:sticky lg:top-20">
          <Panel title="Viewpoints" actions={<button type="button" className="text-[13px] text-accent-ink hover:underline" onClick={() => setRoles(roles.length === ROLE_IDS.length ? [] : ROLE_IDS)}>{roles.length === ROLE_IDS.length ? 'Clear' : 'Select all'}</button>}>
            <ul className="space-y-1">{ROLE_IDS.map((r) => <li key={r}><label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-1.5 py-1 hover:bg-muted"><input type="checkbox" className="mt-1" checked={roles.includes(r)} onChange={(e) => setRoles(e.target.checked ? ROLE_IDS.filter((x) => x === r || roles.includes(x)) : roles.filter((x) => x !== r))} /><span className="text-sm font-medium">{ROLES[r].name}<span className="block text-xs font-normal text-ink-2">{ROLES[r].lens.split(',').slice(0, 2).join(',')}</span></span></label></li>)}</ul>
          </Panel>
          <Panel title="Type of review">
            <div role="radiogroup" aria-label="Type of review" className="space-y-1.5">{STYLES.map((s) => <button key={s.id} type="button" role="radio" aria-checked={style === s.id} onClick={() => setStyle(s.id)} className={cn('flex w-full items-start gap-2.5 rounded-lg border border-line px-3 py-2 text-left hover:bg-muted', style === s.id && 'border-accent-strong bg-accent-soft hover:bg-accent-soft')}><s.icon aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-2" /><span className="text-sm font-medium">{s.name}<span className="block text-xs font-normal text-ink-2">{s.text}</span></span></button>)}</div>
            <Button variant="primary" className="mt-4 w-full" loading={ai.busy || !!progress} disabled={!roles.length || !!blocked} onClick={() => void start()}>Start review</Button>
            {(blocked || !roles.length) && <p className="mt-2 text-[13px] text-ink-2">{roles.length ? blocked : 'Select at least one viewpoint.'}</p>}
          </Panel>
          {past.length > 1 && <Panel title="Earlier reviews"><ul className="space-y-1 text-[13px]">{past.map((p) => <li key={p.id} className="flex items-center gap-1"><button type="button" aria-pressed={cur?.id === p.id} className={cn('flex-1 rounded-md px-2 py-1 text-left hover:bg-muted', cur?.id === p.id && 'bg-accent-soft')} onClick={() => setSel(p.id)}>{p.mode === 'rules' ? 'Checks' : p.style === 'quick' ? 'Quick' : 'Advanced'}, {ago(p.createdAt)}</button><DeleteButton what="this review" onConfirm={() => void remove('assessments', p.id)} /></li>)}</ul></Panel>}
        </div>
        <div className="min-w-0 space-y-5">
          {progress && <Panel title={progress.label}><Meter label="Review progress" value={progress.done / progress.total} /><p className="mt-2 text-[13px] text-ink-2" aria-live="polite">{progress.done} of {progress.total} steps done</p></Panel>}
          <AiFallback error={ai.error} rules="“Checks only” works without AI." />
          {cur ? <Result key={cur.id} x={cur} d={d} a={a} evidence={evidence} /> : !progress && <Empty icon={UsersRound} title="Ready when you are" body="Pick the viewpoints that matter for this decision and start the review. Checks only is instant and shows how each role would rank the alternatives from your own scores." action={<Button variant="primary" loading={ai.busy} disabled={!roles.length || !!blocked} onClick={() => void start()}>Start review</Button>} />}
        </div>
      </div>
    </>
  );
}

function Result({ x, d, a, evidence }: { x: Assessment; d: import('@/db/types').Decision; a: ReturnType<typeof analyze>; evidence: import('@/db/types').Evidence[] }) {
  const [open, setOpen] = useState<RoleId | null>(null);
  const [q, setQ] = useState('');
  const ai = useAi();
  const groups = [...new Set(x.panels.map((p) => p.option))].map((o) => ({ o, who: x.panels.filter((p) => p.option === o) })).sort((m, n) => n.who.length - m.who.length);
  const ask = async (question: string) => {
    if (!question.trim()) return;
    let ans: { a: string; mode: 'rules' | 'cloud' | 'local' } = { a: rulesFollowup(d, a, x.panels, question), mode: 'rules' };
    if (x.mode !== 'rules') {
      const ctx = `${x.panels.map((p) => `${ROLES[p.role].name} (simulated): ${p.stance}, prefers "${p.option}". ${p.recommendation} Concerns: ${p.concerns.join(' ')}`).join('\n')}\n\n${decisionContext(d, a, evidence)}`.slice(0, 11500);
      const r = await ai.run('ask', { ask: question, data: ctx, mode: x.mode === 'local' ? 'local' : undefined });
      if (r) ans = { a: r.data, mode: r.mode };
    }
    await update('assessments', x.id, { followups: [...x.followups, { q: question, ...ans }] });
    setQ('');
  };
  return (
    <>
      <Notice title={x.mode === 'rules' ? 'These are rules-based viewpoints' : x.style === 'quick' ? 'This is a multi-perspective AI analysis' : 'These are simulated AI viewpoints'}>Agreement between them is not stakeholder approval. Use the disagreements to decide who to talk to.</Notice>
      <Panel title="Where they stand" sub={x.summary.consensus} actions={<>{x.mode === 'rules' ? <OriginTag kind="rules" /> : <RunMeta r={{ mode: x.mode, model: x.model ?? '' }} />}<Rate what="boardroom" /></>}>
        <div className="grid gap-3 sm:grid-cols-2">{groups.map((g) => <div key={g.o} className="rounded-lg border border-line p-3"><p className="text-sm font-semibold">{g.o || 'No clear preference'}</p><p className="mt-1.5 flex flex-wrap gap-1">{g.who.map((p) => <Badge key={p.role} tone={TONE[p.stance]}>{ROLES[p.role].name}</Badge>)}</p></div>)}</div>
        <div className="mt-5 grid gap-6 md:grid-cols-2">
          <div><h3 className="mb-2 text-sm font-semibold">Disagreements</h3><Bullets items={x.summary.disagreements} empty="No difference in preferred option." /></div>
          <div><h3 className="mb-2 text-sm font-semibold">Unresolved questions</h3><Bullets items={x.summary.unresolved} empty="None raised." /></div>
          {!!x.summary.critique.length && <div className="md:col-span-2"><h3 className="mb-2 text-sm font-semibold">Weak points in the case</h3><Bullets items={x.summary.critique} /></div>}
        </div>
      </Panel>
      <div className="grid gap-3 md:grid-cols-2">{x.panels.map((p) => {
        const on = open === p.role;
        const lens = lensRank(d, p.role);
        return (
          <section key={p.role} className={cn('rounded-xl border border-line bg-surface shadow-card', on && 'md:col-span-2')} aria-label={`${ROLES[p.role].name} assessment`}>
            <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : p.role)} className="flex w-full items-start gap-3 p-4 text-left">
              <div className="min-w-0 flex-1"><p className="flex flex-wrap items-center gap-2"><span className="text-[15px] font-semibold">{ROLES[p.role].name}</span><Badge tone={TONE[p.stance]}>{STANCE[p.stance]}</Badge></p><p className="mt-1.5 text-sm">{p.recommendation}</p></div>
              <ChevronDown aria-hidden className={cn('mt-1 size-4 shrink-0 text-ink-2 transition-transform', on && 'rotate-180')} />
            </button>
            {on && <div className="grid gap-x-8 gap-y-5 border-t border-line p-4 sm:grid-cols-2">
              {([['Observations', p.observations], ['Concerns', p.concerns], ['Questions', p.questions], ['Risks', p.risks], ['Would change this view', p.wouldChange]] as const).map(([t, l]) => <div key={t}><h4 className="mb-1.5 text-[13px] font-semibold">{t}</h4><Bullets items={[...l]} empty="None noted." /></div>)}
              <div><h4 className="mb-1.5 text-[13px] font-semibold">Ranking on this viewpoint’s criteria</h4><ol className="space-y-1 text-[13px]">{lens.ranked.map((r) => <li key={r.id} className="flex justify-between gap-3"><span className="truncate">{r.name}</span><span className="tabular-nums text-ink-2">{num(r.score, 0)}</span></li>)}</ol><p className="mt-2 text-[13px] text-ink-2">Evidence quality: {p.evidenceQuality}. {p.evidence.length ? `Refers to ${p.evidence.join(', ')}.` : 'Refers to no attached evidence.'}</p></div>
            </div>}
          </section>
        );
      })}</div>
      <Panel title="Follow up" sub="Ask one viewpoint, or play two against each other.">
        <ul className="space-y-4" aria-live="polite">{x.followups.map((f, i) => <li key={i}><p className="text-sm font-semibold">{f.q}</p><p className="mt-1 whitespace-pre-wrap text-sm">{f.a}</p><div className="mt-1"><OriginTag kind={f.mode === 'rules' ? 'rules' : 'ai'} /></div></li>)}</ul>
        <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); void ask(q); }}><Input aria-label="Follow-up question" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask the board" /><Button type="submit" variant="primary" loading={ai.busy} disabled={!q.trim()}>Ask</Button></form>
        <div className="mt-3 flex flex-wrap gap-1.5">{suggest(x.panels.map((p) => p.role)).map((s) => <Button key={s} size="sm" className="h-auto min-h-8 whitespace-normal py-1 text-left" onClick={() => void ask(s)}><MessageCircleQuestion />{s}</Button>)}</div>
        <div className="mt-3"><AiFallback error={ai.error} rules="The answer above came from fixed rules instead." /></div>
      </Panel>
      <p className="text-[13px] text-ink-2">Final step: a person decides. <Link className="text-accent-ink underline" to={`/app/lab/${d.id}?tab=decide`}>Record your decision</Link>.</p>
    </>
  );
}
