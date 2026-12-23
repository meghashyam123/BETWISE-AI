import { useNavigate } from 'react-router';
import { Button, Card, PageHead } from '@/components/ui';
import { create, uid, useWsId } from '@/db';
import { putDraft } from '@/lib/handoff';
import { buildPrd } from '@/lib/prd';
import { TEMPLATES, type Template } from '@/lib/templates';
import { STARTER } from './launch';
const NAME = { decision: 'Decisions', prd: 'Documents', experiment: 'Experiments', launch: 'Launches' } as const;
export default function Templates() {
  const nav = useNavigate(), wsId = useWsId();
  const use = async (t: Template) => {
    if (t.kind === 'decision') { putDraft(t.text); nav('/app/lab/new'); }
    if (t.kind === 'prd') nav(`/app/prd/${await create('prds', wsId, buildPrd({ text: t.text }))}`);
    if (t.kind === 'experiment') nav(`/app/experiments/${await create('experiments', wsId, { title: t.title, type: t.id === 'exp-price' ? 'pricing' : 'ab', hypothesis: t.text, audience: 'New accounts', primaryMetric: t.id === 'exp-price' ? 'Paid conversion' : 'Activation within 7 days', secondaryMetrics: '', guardrails: 'Support contacts, early cancellations', baseline: 0.2, mde: 0.1, alpha: 0.05, power: 0.8, dailyUsers: 200, minPractical: 0.01, stopConditions: 'Stop if a guardrail gets worse by more than 10%.', successCriteria: 'Significant, and larger than the smallest change worth having.', status: 'draft', arms: [{ name: 'Control', users: 0, conversions: 0 }, { name: 'Treatment', users: 0, conversions: 0 }], peeks: 0, findings: '', notes: '' })}`);
    if (t.kind === 'launch') nav(`/app/launch?id=${await create('launches', wsId, { title: 'Beta to launch', date: Date.now() + 42 * 864e5, fields: {}, checklist: STARTER.map(([phase, text]) => ({ id: uid(), phase, text, done: false, owner: '' })) })}`);
  };
  return <><PageHead title="Templates" sub="Starting points. The details are examples to replace, not recommendations." />{(Object.keys(NAME) as (keyof typeof NAME)[]).map((k) => <section key={k} className="mb-8"><h2 className="mb-3 text-base font-semibold">{NAME[k]}</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{TEMPLATES.filter((t) => t.kind === k).map((t) => <Card key={t.id} className="flex flex-col p-5"><h3 className="font-medium">{t.title}</h3><p className="mt-1 text-[13px] text-ink-2">{t.body}</p>{t.text && <p className="mt-3 flex-1 text-sm">{t.text}</p>}<Button className="mt-4 self-start" size="sm" onClick={() => void use(t)}>Use template</Button></Card>)}</div></section>)}</>;
}
