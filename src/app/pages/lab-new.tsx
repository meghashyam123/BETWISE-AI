import { ArrowRight, Paperclip, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button, Field, IconButton, Input, NumberInput, PageHead, Panel, Select, Textarea } from '@/components/ui';
import { clarifications, OBJECTIVES, parseDecision } from '@/engine/parse';
import { create, useRows, useWorkspace, useWsId } from '@/db';
import { baselineOption, draftFromText, makeOption } from '@/lib/decision';
import { extractFile } from '@/lib/files';
import { clearDraft, peekDraft } from '@/lib/handoff';
import { track, trackOnce } from '@/lib/track';

export default function NewDecision() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const ws = useWorkspace();
  const wsId = useWsId();
  const projects = useRows('projects');
  const opp = useRows('opportunities').find((o) => o.id === sp.get('opportunity'));
  const [text, setText] = useState(() => sp.get('q') ?? peekDraft() ?? '');
  const [touched, setTouched] = useState<{ options?: string[]; engineers?: number; weeks?: number; budget?: number }>({});
  const [objective, setObjective] = useState('');
  const [f, setF] = useState({ customers: '', product: '', context: '', metricsText: '', constraintsText: '', priorities: '', projectId: '' });
  const [docs, setDocs] = useState<{ name: string; text: string; size: number; type: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const seeded = opp && !text ? `${opp.problem} Should we ${opp.solutions.map((s) => s.text.toLowerCase()).join(' or ') || 'address this'}?` : text;
  const parsed = useMemo(() => parseDecision(seeded), [seeded]);
  const options = touched.options ?? parsed.options;
  const eng = touched.engineers ?? parsed.engineers ?? 4, weeks = touched.weeks ?? parsed.weeks ?? 8, budget = touched.budget ?? parsed.budget ?? 100000;
  const obj = objective || ws?.profile.objective || 'balanced';
  const ask = clarifications({ engineers: touched.engineers ?? parsed.engineers, weeks: touched.weeks ?? parsed.weeks, budget: touched.budget ?? parsed.budget, objective, customers: f.customers, evidence: docs.length, options: options.filter((o) => o.trim()).length, hasValues: false }).filter((q) => q.field !== 'value');
  const names = options.map((o) => o.trim()).filter(Boolean);
  const submit = async () => {
    setBusy(true);
    try {
      const d = draftFromText(seeded, obj);
      const base = d.options.find((o) => o.isBaseline);
      const opts = names.map((n) => d.options.find((o) => o.name === n) ?? makeOption(n));
      if (!opts.some((o) => o.isBaseline)) opts.push(base ?? baselineOption());
      const id = await create('decisions', wsId, { ...d, ...f, projectId: f.projectId || undefined, customers: f.customers || opp?.segment || '', options: opts, constraints: { ...d.constraints, engineers: eng, weeks, budget }, analyzedAt: Date.now() });
      for (const doc of docs) {
        const did = await create('documents', wsId, doc);
        await create('evidence', wsId, { decisionId: id, text: doc.text.slice(0, 600), kind: 'document', stance: 'context', strength: 1, source: doc.name, sourceId: did });
      }
      if (opp) {
        const { db } = await import('@/db');
        const items = (await db.t('feedback').bulkGet(opp.feedbackIds.slice(0, 5))).filter((x) => x && x.sentiment !== 'positive');
        for (const i of items.slice(0, 3)) await create('evidence', wsId, { decisionId: id, opportunityId: opp.id, optionId: opts[0]!.id, text: i!.text, kind: 'quote', stance: 'supports', strength: 2, source: `${i!.source}, ${i!.segment}`, sourceId: i!.id });
      }
      clearDraft(); track('decision_created'); track('decision_analysis_completed'); trackOnce('first_session_activated');
      nav(`/app/lab/${id}`);
    } catch (e) { console.error(e); toast.error('The decision could not be saved. Check that this browser allows storage.'); } finally { setBusy(false); }
  };
  const attach = async (files: FileList | null) => {
    for (const file of files ?? []) try { const x = await extractFile(file); setDocs((d) => [...d, { name: file.name, type: file.type, size: file.size, text: x.text }]); } catch (e) { toast.error(e instanceof Error ? e.message : 'That file could not be read.'); }
  };
  const inp = (k: keyof typeof f, label: string, hint: string) => <Field label={label}><Textarea rows={2} value={f[k]} placeholder={hint} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>;
  return (
    <>
      <PageHead title="New decision" sub="Write it the way you would say it. Alternatives, team size, time and budget are picked out as you type." />
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-5">
          <Panel title="What are you deciding?">
            <Textarea autoFocus aria-label="Describe the decision" rows={4} className="text-[15px]" value={seeded} onChange={(e) => setText(e.target.value)} placeholder="We have four engineers and eight weeks. Should we improve onboarding, introduce a referral program or build an AI assistant?" />
          </Panel>
          <Panel title="Alternatives" sub="Two to ten. “Maintain current approach” is always added, so doing nothing is a real choice.">
            <ul className="space-y-2">{options.map((o, i) => <li key={i} className="flex gap-2"><Input aria-label={`Alternative ${i + 1}`} value={o} onChange={(e) => setTouched({ ...touched, options: options.map((x, j) => (j === i ? e.target.value : x)) })} /><IconButton label="Remove" onClick={() => setTouched({ ...touched, options: options.filter((_, j) => j !== i) })}><X /></IconButton></li>)}</ul>
            <Button size="sm" className="mt-3" disabled={options.length >= 9} onClick={() => setTouched({ ...touched, options: [...options, ''] })}><Plus />Add alternative</Button>
          </Panel>
          <Panel title="Limits and objective">
            <div className="grid gap-4 sm:grid-cols-4"><Field label="Engineers"><NumberInput label="Engineers" value={eng} min={0} max={1000} onChange={(n) => setTouched({ ...touched, engineers: n })} /></Field><Field label="Weeks"><NumberInput label="Weeks" value={weeks} min={0} max={260} onChange={(n) => setTouched({ ...touched, weeks: n })} /></Field><Field label="Budget"><NumberInput label="Budget" value={budget} min={0} onChange={(n) => setTouched({ ...touched, budget: n })} /></Field><Field label="Main objective"><Select value={obj} onChange={(e) => setObjective(e.target.value)}>{Object.entries(OBJECTIVES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select></Field></div>
          </Panel>
          <details className="group rounded-xl border border-line bg-surface shadow-card"><summary className="cursor-pointer px-5 py-4 text-[15px] font-semibold">More context (optional)</summary>
            <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">{inp('customers', 'Target customers', 'Operations managers in small teams')}{inp('product', 'Product', 'What it is and how it earns money')}{inp('context', 'Company context', 'Stage, team, recent changes')}{inp('metricsText', 'Current metrics', 'Activation 42%, monthly churn 6%')}{inp('constraintsText', 'Constraints', 'Must ship before the March release')}{inp('priorities', 'Strategic priorities', 'Protect existing revenue first')}
              <Field label="Project"><Select value={f.projectId} onChange={(e) => setF({ ...f, projectId: e.target.value })}><option value="">None</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
              <div><span className="mb-1 block text-[13px] font-medium">Supporting documents</span><label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium focus-within:outline-2 focus-within:outline-accent hover:bg-muted"><Paperclip className="size-4" />Attach files<input type="file" multiple accept=".pdf,.txt,.md,.csv,.json,.xlsx" className="sr-only" onChange={(e) => { void attach(e.target.files); e.target.value = ''; }} /></label>{docs.map((d) => <p key={d.name} className="mt-1 text-xs text-ink-2">{d.name}, read in this browser</p>)}</div>
            </div></details>
        </div>
        <div className="space-y-5 lg:sticky lg:top-20">
          {!!ask.length && <Panel title="Would sharpen the result" sub="Optional. These are the gaps most likely to change the ranking."><ul className="space-y-3">{ask.map((q) => <li key={q.id}><p className="text-sm font-medium">{q.question}</p><p className="text-[13px] text-ink-2">{q.why}</p></li>)}</ul></Panel>}
          <Button variant="primary" size="lg" className="w-full" loading={busy} disabled={!names.length || !seeded.trim()} onClick={() => void submit()}>Compare alternatives<ArrowRight /></Button>
          {!names.length && <p className="text-[13px] text-ink-2">Add at least one alternative to continue.</p>}
          <p className="text-[13px] text-ink-2">Runs in this browser. No AI and no upload needed.</p>
        </div>
      </div>
    </>
  );
}
