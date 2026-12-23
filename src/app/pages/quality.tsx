import { useState } from 'react';
import { toast } from 'sonner';
import { PROMPT_VERSION } from '@shared/ai';
import { askConsent, useAiStatus } from '@/components/ai';
import { Badge, Button, Confirm, DataTable, PageHead, Panel, Stat } from '@/components/ui';
import { create, useRows, useWsId } from '@/db';
import type { Evaluation } from '@/db/types';
import { CASES, DATASET_VERSION, RULES, runModel, runRules, type Result } from '@/evals';
import { usePrefs } from '@/lib/prefs';
import { ago, num, pct, plural } from '@/lib/utils';
export default function Quality() {
  const runs = useRows('evaluations').slice().sort((a, b) => b.createdAt - a.createdAt), usage = useRows('usage');
  const wsId = useWsId(), st = useAiStatus(), prefs = usePrefs();
  const [busy, setBusy] = useState(''), [id, setId] = useState('');
  const cur = runs.find((r) => r.id === id) ?? runs[0];
  const up = usage.filter((u) => u.name === 'rating_up').length, down = usage.filter((u) => u.name === 'rating_down').length, ai = usage.filter((u) => u.kind === 'ai');
  const save = async (suite: string, mode: string, model: string, cases: Result[]) => { const n = await create('evaluations', wsId, { suite, mode, model, cases }); setId(n); toast.success(`${cases.filter((c) => c.pass).length} of ${cases.length} checks passed`); };
  const rules = async () => { setBusy('rules'); try { await save('Rules', 'rules', `Dataset ${DATASET_VERSION}`, await runRules()); } finally { setBusy(''); } };
  const model = async () => { if (st.active === 'cloud' && !prefs.cloudConsent && !(await askConsent())) return; setBusy('Case 1'); try { const r = await runModel((i) => setBusy(`Case ${i + 1} of ${CASES.length}`)); await save('Model', r.mode, `${r.model}, prompts ${PROMPT_VERSION}`, r.results); } catch (e) { toast.error(e instanceof Error ? e.message : 'The run stopped.'); } finally { setBusy(''); } };
  const by = cur ? [...new Set(cur.cases.map((c) => c.metric))].map((m) => { const l = cur.cases.filter((c) => c.metric === m); return { m, p: l.filter((c) => c.pass).length, n: l.length }; }) : [];
  return (
    <>
      <PageHead title="AI Quality" sub={`${CASES.length} hand-labelled decisions and ${RULES.length} rule checks: ambiguity, contradictions, missing evidence, bad numbers, conflicts and injected instructions.`} actions={<><Button loading={busy === 'rules'} disabled={!!busy} onClick={() => void rules()}>Run rule checks</Button>{st.active === 'calc' ? <Button disabled title="Turn on cloud or local AI first">Model checks need AI</Button> : <Confirm danger={false} action="Run" title="Run the model checks?" body={st.active === 'cloud' ? `This sends ${CASES.length} test requests and uses part of today’s shared free quota. It contains no workspace data.` : `This runs ${CASES.length} requests on your device and can take several minutes.`} onConfirm={() => void model()} trigger={<Button variant="primary" loading={!!busy && busy !== 'rules'} disabled={!!busy}>{busy && busy !== 'rules' ? busy : 'Run model checks'}</Button>} />}</>} />
      <Panel title="From real use in this workspace"><div className="grid grid-cols-2 gap-5 sm:grid-cols-4"><Stat label="Rated useful" value={up + down ? pct(up / (up + down), 0) : '–'} sub={plural(up + down, 'rating')} /><Stat label="AI requests" value={ai.length} /><Stat label="Unusable replies" value={ai.length ? pct(ai.filter((a) => a.error === 'invalid').length / ai.length, 0) : '–'} /><Stat label="Average time" value={ai.some((a) => a.ok) ? `${num(ai.filter((a) => a.ok).reduce((a, b) => a + (b.ms ?? 0), 0) / ai.filter((a) => a.ok).length / 1000)} s` : '–'} /></div></Panel>
      {cur ? <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]"><Panel title={`${cur.suite} checks`} sub={`${cur.model}, ${ago(cur.createdAt)}`}><DataTable<Result> rows={cur.cases} caption="Checks" pageSize={30} cols={[{ key: 'name', label: 'Case', className: 'min-w-48', sort: (c) => c.name }, { key: 'metric', label: 'Measure', sort: (c) => c.metric }, { key: 'pass', label: 'Result', sort: (c) => Number(c.pass), render: (c) => <Badge tone={c.pass ? 'ok' : 'bad'}>{c.pass ? 'pass' : 'fail'}</Badge> }, { key: 'detail', label: 'Detail', className: 'min-w-56' }]} /></Panel><div className="space-y-5"><Panel title="By measure"><ul className="space-y-1.5 text-sm">{by.map((b) => <li key={b.m} className="flex justify-between"><span>{b.m}</span><span className="tabular-nums">{b.p} of {b.n}</span></li>)}</ul></Panel><Panel title="Earlier runs"><ul className="space-y-1 text-sm">{runs.slice(0, 10).map((r: Evaluation) => <li key={r.id}><button type="button" className="flex w-full justify-between rounded px-1 py-1 text-left hover:bg-muted" onClick={() => setId(r.id)}><span>{r.suite}, {ago(r.createdAt)}</span><span className="tabular-nums">{r.cases.filter((c) => c.pass).length}/{r.cases.length}</span></button></li>)}</ul></Panel></div></div> : <p className="mt-5 text-sm text-ink-2">No runs yet. Rule checks take a moment and need no AI.</p>}
      <p className="mt-4 max-w-[70ch] text-[13px] text-ink-2">A small set like this finds regressions. It does not prove the analysis is right for your decision.</p>
    </>
  );
}
