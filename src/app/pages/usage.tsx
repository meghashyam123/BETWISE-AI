import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { cloudStatus, type AiStatus } from '@/ai/client';
import { useAiStatus } from '@/components/ai';
import { Columns } from '@/components/charts';
import { Badge, Button, Meter, PageHead, Panel, Stat } from '@/components/ui';
import { db, useRows } from '@/db';
import { ago, num, pct } from '@/lib/utils';
import { toast } from 'sonner';
export default function Usage() {
  const use = useRows('usage'), st = useAiStatus();
  const [s, setS] = useState<AiStatus | null>(null);
  useEffect(() => { void cloudStatus(true).then(setS); }, []);
  const ai = use.filter((u) => u.kind === 'ai'), ev = use.filter((u) => u.kind === 'event' && !u.name.startsWith('rating_'));
  const count = (n: string) => ev.filter((e) => e.name === n).length;
  const days = Array.from({ length: 14 }, (_, i) => new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10));
  const fail = ai.filter((a) => !a.ok);
  const wk = Date.now() - 7 * 864e5;
  const weekly = new Set(ev.filter((e) => ['decision_approved', 'report_exported', 'report_shared'].includes(e.name) && e.createdAt > wk).map((e) => e.id)).size;
  return (
    <>
      <PageHead title="Usage and Limits" sub="Your own activity in this workspace, and what is left of the free cloud quota." actions={<Button onClick={() => void db.aiCache.clear().then(() => toast.success('Saved AI answers cleared'))}>Clear saved AI answers</Button>} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Cloud AI today" sub="Shared by everyone who uses this site.">{!s ? <p className="text-sm text-ink-2">Checking</p> : s.enabled || s.remaining !== undefined ? <><div className="mb-2 flex justify-between text-sm"><span>{num(((s.cap ?? 0) - (s.remaining ?? 0)) / Math.max(1, s.cap ?? 1) * 100, 0)}% used</span><Badge tone={s.enabled ? 'ok' : 'warn'}>{s.enabled ? 'available' : 'paused'}</Badge></div><Meter label="Quota used" value={s.cap ? 1 - (s.remaining ?? 0) / s.cap : 0} tone={(s.remaining ?? 1) / (s.cap ?? 1) < 0.15 ? 'bad' : 'accent'} /><p className="mt-3 text-[13px] text-ink-2">{s.reason} {s.resetsAt && `Resets ${new Date(s.resetsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} your time.`} When it runs out, requests stop. They never become paid.</p></> : <p className="text-sm">{s.reason}</p>}<p className="mt-4 text-[13px]">Current mode: {{ cloud: 'cloud AI', local: 'local AI', calc: 'calculations only' }[st.active]}. <Link className="text-accent-ink underline" to="/app/settings?tab=ai">Change</Link></p></Panel>
        <Panel title="Your AI requests"><div className="grid grid-cols-3 gap-4"><Stat label="Requests" value={ai.length} /><Stat label="Succeeded" value={ai.length ? pct(1 - fail.length / ai.length, 0) : '–'} /><Stat label="Average time" value={ai.length ? `${num(ai.filter((a) => a.ok).reduce((a, b) => a + (b.ms ?? 0), 0) / Math.max(1, ai.length - fail.length) / 1000)} s` : '–'} /></div>{ai.length > 0 && <div className="mt-4"><Columns data={days.map((d) => ({ d: d.slice(5), ok: ai.filter((a) => a.day === d && a.ok).length, bad: ai.filter((a) => a.day === d && !a.ok).length }))} x="d" ys={[{ key: 'ok', label: 'Succeeded' }, { key: 'bad', label: 'Failed', color: '#dc2626' }]} stacked height={180} summary="AI requests a day" /></div>}{fail[0] && <p className="mt-2 text-[13px] text-ink-2">Last failure {ago(fail[0].createdAt)}: {fail[0].error}.</p>}</Panel>
        <Panel title="What you did here" className="lg:col-span-2"><div className="grid grid-cols-2 gap-5 sm:grid-cols-4"><Stat label="Settled or shared this week" value={weekly} hint="Decisions approved, exported or shared in the last 7 days." /><Stat label="Decisions created" value={count('decision_created')} /><Stat label="Simulations" value={count('simulation_completed')} /><Stat label="Boardroom reviews" value={count('boardroom_completed')} /><Stat label="Documents generated" value={count('prd_generated')} /><Stat label="Reports exported" value={count('report_exported')} /><Stat label="Experiments" value={count('experiment_created')} /><Stat label="Outcomes recorded" value={count('outcome_recorded')} /></div></Panel>
      </div>
      <p className="mt-4 text-[13px] text-ink-2">See how well the analysis performs in <Link className="underline" to="/app/quality">AI Quality</Link>.</p>
    </>
  );
}
