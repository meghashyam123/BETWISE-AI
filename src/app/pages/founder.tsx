import { useState } from 'react';
import { toast } from 'sonner';
import { Columns } from '@/components/charts';
import { Button, Field, Input, Meter, Notice, PageHead, Panel, Stat, Toggle } from '@/components/ui';
import { api } from '@/lib/cloud';
import { num, pct } from '@/lib/utils';
export interface AdminStats { events: { day: string; name: string; n: number }[]; ai: { day: string; neurons: number; requests: number; failures: number; ms: number }[]; cap: number; aiSwitch: boolean; users: number; shares: number; resetsAt: string }
export default function Founder() {
  const [token, setToken] = useState(''), [s, setS] = useState<AdminStats | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const h = { 'x-admin-token': token };
  const load = async () => { setBusy(true); setErr(''); try { setS(await api<AdminStats>('/api/admin/stats', { headers: h })); } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); } finally { setBusy(false); } };
  if (!s) return <><PageHead title="Founder dashboard" sub="Platform totals for the person who runs this site." /><Panel title="Administrators only" className="max-w-lg"><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void load(); }}><Field label="Admin token" hint="The ADMIN_TOKEN secret set on the Worker. Leave it empty if you are signed in with an admin account. It is kept only while this page is open." error={err || undefined}><Input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} /></Field><Button type="submit" variant="primary" loading={busy}>Open dashboard</Button></form></Panel></>;
  const sum = (n: string, d = 30) => { const from = new Date(Date.now() - d * 864e5).toISOString().slice(0, 10); return s.events.filter((e) => e.name === n && e.day >= from).reduce((a, e) => a + e.n, 0); };
  const today = s.ai.find((a) => a.day === new Date().toISOString().slice(0, 10));
  const days = Array.from({ length: 30 }, (_, i) => new Date(Date.now() - (29 - i) * 864e5).toISOString().slice(0, 10));
  const F: [string, string][] = [['Visited the site', 'landing_page_viewed'], ['Tried the playground', 'playground_started'], ['Created a workspace', 'workspace_created'], ['Created a decision', 'decision_created'], ['Approved a decision', 'decision_approved'], ['Shared or exported', 'report_exported']];
  const max = Math.max(1, ...F.map(([, k]) => sum(k)));
  const act = sum('first_session_started') ? sum('first_session_activated') / sum('first_session_started') : null;
  return (
    <>
      <PageHead title="Founder dashboard" sub="Anonymous daily counts from the server. They hold no text, identity or workspace data, and exclude people who turned counting off." actions={<Button onClick={() => void load()} loading={busy}>Refresh</Button>} />
      <div className="grid gap-5 lg:grid-cols-3"><Panel title="North Star" sub="Decisions completed and shared, last 7 days"><p className="text-3xl font-semibold">{num(sum('decision_approved', 7) + sum('report_shared', 7) + sum('report_exported', 7), 0)}</p><p className="mt-2 text-[13px] text-ink-2">Approvals, exports and shares are counted separately, so one decision can appear more than once.</p></Panel><Panel title="First-session activation" sub="Last 30 days"><p className="text-3xl font-semibold">{pct(act, 0)}</p><p className="mt-2 text-[13px] text-ink-2">Created a decision after opening the start page for the first time.</p></Panel><Panel title="Accounts"><div className="grid grid-cols-2 gap-4"><Stat label="Cloud users" value={s.users} /><Stat label="Live share links" value={s.shares} /></div></Panel></div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2"><Panel title="Funnel" sub="Event totals, last 30 days"><ul className="space-y-3">{F.map(([l, k]) => <li key={k}><div className="mb-1 flex justify-between text-sm"><span>{l}</span><span className="tabular-nums">{num(sum(k), 0)}</span></div><Meter label={l} value={sum(k) / max} /></li>)}</ul></Panel>
        <Panel title="Cost protection" sub="Workers AI allows 10,000 free neurons a day. This app stops itself earlier."><div className="mb-2 flex justify-between text-sm"><span>{num(today?.neurons ?? 0, 0)} of {num(s.cap, 0)} neurons today</span><span>{pct((today?.neurons ?? 0) / s.cap, 0)}</span></div><Meter label="Quota used" value={(today?.neurons ?? 0) / s.cap} tone={(today?.neurons ?? 0) / s.cap > 0.85 ? 'bad' : 'accent'} /><div className="mt-4 grid grid-cols-3 gap-4"><Stat label="Requests" value={num(today?.requests ?? 0, 0)} /><Stat label="Failures" value={num(today?.failures ?? 0, 0)} /><Stat label="Average" value={today?.requests ? `${num(today.ms / today.requests / 1000)} s` : '–'} /></div><div className="mt-5"><Toggle label="Cloud AI" hint="Turn off to stop all cloud AI at once. Local AI and calculations keep working." checked={s.aiSwitch} onChange={(v) => void api('/api/admin/ai', { method: 'POST', headers: h, json: { enabled: v } }).then(() => { setS({ ...s, aiSwitch: v }); toast.success(v ? 'Cloud AI is on' : 'Cloud AI is off'); }, (e: Error) => toast.error(e.message))} /></div></Panel>
        <Panel title="Neurons a day" className="lg:col-span-2"><Columns data={days.map((d) => ({ d: d.slice(5), n: Math.round(s.ai.find((a) => a.day === d)?.neurons ?? 0) }))} x="d" ys={[{ key: 'n', label: 'Neurons' }]} height={200} summary="Neurons used by day" /></Panel></div>
      {!s.events.length && <div className="mt-5"><Notice title="No events yet">Counts appear once people use the deployed site.</Notice></div>}
    </>
  );
}
