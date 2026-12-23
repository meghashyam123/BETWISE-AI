import { Link2, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { cloudStatus } from '@/ai/client';
import { create, update, useRows, useWsId } from '@/db';
import { exportReport, toMarkdown, type ReportDoc } from '@/lib/report';
import { track } from '@/lib/track';
import { date } from '@/lib/utils';
import { copy, Markdown } from './common';
import { Badge, Button, Field, Modal, Notice, Select, Toggle } from './ui';

/** Sections a person can leave out before anything is shared. */
const SENSITIVE = ['Evidence', 'Financial analysis', 'Assumptions', 'Boardroom review'];
export function ShareDialog({ open, onOpenChange, doc, decisionId, synthetic }: { open: boolean; onOpenChange: (o: boolean) => void; doc: () => ReportDoc; decisionId: string; synthetic: boolean }) {
  const wsId = useWsId();
  const links = useRows('sharedReports', { key: 'decisionId', value: open ? decisionId : undefined });
  const [cloud, setCloud] = useState<{ ok: boolean; why: string }>({ ok: false, why: 'Checking' });
  const [omit, setOmit] = useState<string[]>(['Evidence']);
  const [days, setDays] = useState('7');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) void cloudStatus(true).then((s) => setCloud(s.features?.share ? { ok: true, why: '' } : { ok: false, why: 'Links need the cloud database and a signed-in account. This deployment has not set them up, or it is offline. You can still send a file.' })); }, [open]);
  if (!open) return null;
  const full = doc();
  const blocks: ReportDoc['blocks'] = [];
  let skip = false;
  for (const b of full.blocks) { if (b.t === 'h' && b.l === 1) skip = omit.includes(b.x); if (!skip) blocks.push(b); }
  const shared = { ...full, blocks };
  const sections = SENSITIVE.filter((s) => full.blocks.some((b) => b.t === 'h' && b.x === s));
  const make = async () => {
    setBusy(true);
    try {
      const r = await fetch('/api/shares', { method: 'POST', headers: { 'content-type': 'application/json', 'x-betwise': '1' }, body: JSON.stringify({ title: shared.title, body: shared, days: Number(days) }) });
      const j = (await r.json()) as { id?: string; token?: string; expiresAt?: number; message?: string };
      if (!r.ok || !j.token) throw new Error(j.message ?? 'The link could not be created.');
      const url = `${location.origin}/shared/${j.token}`;
      await create('sharedReports', wsId, { decisionId, url, token: j.id!, expiresAt: j.expiresAt! });
      track('report_shared');
      await copy(url);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'The link could not be created.'); } finally { setBusy(false); }
  };
  const revoke = async (id: string, token: string) => {
    const r = await fetch(`/api/shares/${token}`, { method: 'DELETE', headers: { 'x-betwise': '1' } });
    if (r.ok) { await update('sharedReports', id, { revoked: true }); toast.success('Link revoked'); } else toast.error('The link could not be revoked. Sign in with the account that created it.');
  };
  return (
    <Modal wide open={open} onOpenChange={onOpenChange} title="Share this report" description="Reports are private until you share one. This is exactly what the other person will see."
      footer={<><Button onClick={() => void exportReport(shared, 'pdf').then(() => track('report_shared'))}>Download PDF</Button><Button onClick={() => void copy(toMarkdown(shared))}>Copy text</Button><Button variant="primary" loading={busy} disabled={!cloud.ok} onClick={() => void make()}><Link2 />Create link</Button></>}>
      <div className="space-y-4">
        {sections.length > 0 && <fieldset className="space-y-2"><legend className="mb-1 text-sm font-semibold">Include</legend>{sections.map((s) => <Toggle key={s} label={s} hint={s === 'Evidence' ? 'May contain customer quotes. Off by default.' : undefined} checked={!omit.includes(s)} onChange={(v) => setOmit(v ? omit.filter((x) => x !== s) : [...omit, s])} />)}</fieldset>}
        {cloud.ok ? <Field label="Link expires after" className="max-w-52"><Select value={days} onChange={(e) => setDays(e.target.value)}><option value="1">1 day</option><option value="7">7 days</option><option value="30">30 days</option></Select></Field> : <Notice title="Links are not available here">{cloud.why}</Notice>}
        {links.length > 0 && <ul className="space-y-2 text-[13px]">{links.map((l) => <li key={l.id} className="flex flex-wrap items-center gap-2"><Badge tone={l.revoked || l.expiresAt < Date.now() ? 'neutral' : 'ok'}>{l.revoked ? 'Revoked' : l.expiresAt < Date.now() ? 'Expired' : 'Active'}</Badge>Until {date(l.expiresAt)}{!l.revoked && <><Button size="sm" onClick={() => void copy(l.url)}>Copy</Button><Button size="sm" onClick={() => void revoke(l.id, l.token)}>Revoke</Button></>}</li>)}</ul>}
        {!omit.includes('Evidence') && !synthetic && <Notice tone="warn" title="Customer quotes are included"><ShieldAlert className="hidden" />Check that names and private details are removed.</Notice>}
        <section aria-label="Preview" className="max-h-72 overflow-y-auto rounded-xl border border-line p-4"><Markdown text={toMarkdown(shared)} className="text-[13px]" /></section>
      </div>
    </Modal>
  );
}
