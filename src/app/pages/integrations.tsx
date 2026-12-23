import { FileUp } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge, Button, Card, Confirm, Field, Input, LinkButton, Notice, PageHead, Panel } from '@/components/ui';
import { useRows } from '@/db';
import { forget, getSecret, PROVIDERS, pushItems, testConnection } from '@/lib/connectors';
import { plural } from '@/lib/utils';

export default function Integrations() {
  const groups = [...new Set(PROVIDERS.map((p) => p.group))];
  return (
    <>
      <PageHead title="Integrations" sub="Files work today with no setup. Everything else is marked with what it needs." />
      <Panel title="Files" sub="Available now"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{([['Customer feedback', 'CSV, Excel, JSON, PDF or text', '/app/feedback?import=1'], ['Product metrics', 'CSV or Excel with a date column', '/app/metrics'], ['Roadmap', 'CSV or JSON, in and out', '/app/roadmap'], ['Whole workspace', 'JSON backup and restore', '/app/settings?tab=data']] as const).map(([t, d, to]) => <div key={t}><FileUp aria-hidden className="size-4 text-ink-2" /><p className="mt-2 text-sm font-medium">{t}</p><p className="mb-2 text-[13px] text-ink-2">{d}</p><LinkButton size="sm" to={to}>Open</LinkButton></div>)}</div></Panel>
      <h2 className="mb-3 mt-8 text-base font-semibold">Connect with your own token</h2>
      <div className="grid gap-4 lg:grid-cols-2"><Conn p="github" name="GitHub Issues" what="Creates an issue for each roadmap item you choose to send." extra={{ k: 'repo', l: 'Repository', ph: 'owner/name' }} how="Create a fine-grained token limited to one repository, with read and write access to Issues." /><Conn p="linear" name="Linear" what="Creates an issue for each roadmap item in one team." extra={{ k: 'team', l: 'Team key', ph: 'ENG' }} how="Create a personal API key in Linear, under Settings, Security and access." /></div>
      <div className="mt-4"><Notice title="Where the token goes">It stays in memory while this tab is open and goes straight to that service from your browser. It is not saved, not in backups, and never sent to Betwise.</Notice></div>
      {groups.map((g) => <section key={g} className="mt-8"><h2 className="mb-3 text-base font-semibold">{g}</h2><Card><ul className="divide-y divide-line">{PROVIDERS.filter((p) => p.group === g).map((p) => <li key={p.name} className="grid gap-x-6 gap-y-1 px-5 py-4 sm:grid-cols-[150px_1fr_auto]"><p className="text-sm font-medium">{p.name}</p><div className="text-[13px]"><p>{p.now}</p><p className="text-ink-2">{p.needs}</p></div><Badge className="h-fit">Setup required</Badge></li>)}</ul></Card></section>)}
    </>
  );
}
function Conn({ p, name, what, extra, how }: { p: 'github' | 'linear'; name: string; what: string; extra: { k: string; l: string; ph: string }; how: string }) {
  const items = useRows('roadmap').filter((r) => r.status !== 'done' && r.type !== 'milestone');
  const [cfg, setCfg] = useState<Record<string, string>>({ token: '', [extra.k]: '' });
  const [st, setSt] = useState<{ ok: boolean; message: string } | null>(getSecret(p) ? { ok: true, message: 'Connected for this session.' } : null);
  const [busy, setBusy] = useState(false), [n, setN] = useState(0), [sel, setSel] = useState<string[]>([]);
  const go = async () => { setBusy(true); const r = await testConnection(p, cfg); setSt(r); setBusy(false); if (r.ok) setCfg({ ...cfg, token: '' }); };
  const send = async () => { setBusy(true); setN(0); try { const r = await pushItems(p, items.filter((i) => sel.includes(i.id)), setN); if (r.made.length) toast.success(`${plural(r.made.length, 'issue')} created`, { description: r.made[0] }); if (r.failed.length) toast.error(`Not created: ${r.failed.join(', ')}`); setSel([]); } catch (e) { toast.error(e instanceof Error ? e.message : 'Sending failed.'); } finally { setBusy(false); } };
  return (
    <Panel title={name} sub={what} actions={<Badge tone={st?.ok ? 'ok' : 'neutral'}>{st?.ok ? 'Connected for this session' : 'Setup required'}</Badge>}>
      {!st?.ok ? <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void go(); }}><p className="text-[13px] text-ink-2">{how}</p><Field label={extra.l}><Input value={cfg[extra.k]} placeholder={extra.ph} onChange={(e) => setCfg({ ...cfg, [extra.k]: e.target.value })} /></Field><Field label="Token" error={st && !st.ok ? st.message : undefined}><Input type="password" autoComplete="off" value={cfg.token} onChange={(e) => setCfg({ ...cfg, token: e.target.value })} /></Field><Button type="submit" loading={busy} disabled={!cfg.token}>Test connection</Button></form>
        : <div><p className="mb-3 text-sm">{st.message}</p>{items.length ? <ul className="mb-3 max-h-48 overflow-y-auto">{items.map((i) => <li key={i.id}><label className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" className="size-4 accent-(--accent-strong)" checked={sel.includes(i.id)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, i.id] : s.filter((x) => x !== i.id)))} />{i.title}</label></li>)}</ul> : <p className="mb-3 text-[13px] text-ink-2">Add something to the roadmap first.</p>}<div className="flex gap-2"><Confirm danger={false} action="Create issues" title={`Create ${plural(sel.length, 'issue')}?`} body={`They will be visible to everyone with access to ${name}.`} onConfirm={() => void send()} trigger={<Button variant="primary" disabled={!sel.length} loading={busy}>{busy ? `${n} of ${sel.length}` : 'Send selected'}</Button>} /><Button onClick={() => { forget(p); setSt(null); }}>Disconnect</Button></div></div>}
    </Panel>
  );
}
