import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { setActiveWsId } from '@/db';
import { exportWorkspace, importWorkspace, parseBackup } from '@/db/backup';
import type { Workspace } from '@/db/types';
import { api, me, type CloudBackup, type User } from '@/lib/cloud';
import { ago, num } from '@/lib/utils';
import { DeleteButton } from './common';
import { Button, Confirm, LinkButton, Notice, Panel, Skeleton } from './ui';

export const PROVIDER_NAME: Record<string, string> = { google: 'Google', microsoft: 'Microsoft', github: 'GitHub' };
export function Account({ ws }: { ws: Workspace }) {
  const [s, setS] = useState<{ user: User | null; providers: string[] } | null>(null);
  const [list, setList] = useState<CloudBackup[]>([]);
  const [busy, setBusy] = useState('');
  const nav = useNavigate();
  const load = useCallback(async () => { const r = await me(); setS(r); if (r.user) setList(await api<{ backups: CloudBackup[] }>('/api/backups').then((x) => x.backups).catch(() => [])); }, []);
  useEffect(() => { void load(); }, [load]);
  const act = async (k: string, f: () => Promise<unknown>, ok?: string) => { setBusy(k); try { await f(); if (ok) toast.success(ok); await load(); } catch (e) { toast.error(e instanceof Error ? e.message : 'That did not work.'); } finally { setBusy(''); } };
  if (!s) return <Skeleton className="h-40" />;
  if (!s.user) return <Panel title="Cloud account">{s.providers.length ? <><p className="mb-3 text-sm">Sign in to keep an online copy of a workspace and to share reports by link. Nothing is uploaded until you ask.</p><LinkButton variant="primary" to="/sign-in">Sign in</LinkButton></> : <Notice title="Setup required">Cloud sign-in needs a database and an OAuth app that whoever runs this site registers. Until then, use file backups. Every other feature works without an account.</Notice>}</Panel>;
  return <div className="grid items-start gap-5 lg:grid-cols-2"><Panel title="Signed in"><p className="text-sm">{s.user.name}, {s.user.email}</p><p className="mb-4 text-[13px] text-ink-2">Through {PROVIDER_NAME[s.user.provider] ?? s.user.provider}</p><div className="flex flex-wrap gap-2"><Button loading={busy === 'out'} onClick={() => void act('out', () => api('/api/auth/logout', { method: 'POST' }))}>Sign out</Button><Confirm action="Delete account" title="Delete your cloud account?" body="Your profile, online backups and shared links are deleted now. Workspaces in this browser are kept." onConfirm={() => void act('del', () => api('/api/account', { method: 'DELETE' }), 'Cloud account deleted')} trigger={<Button variant="ghost">Delete cloud account</Button>} /></div></Panel>
    <Panel title="Online backups" sub="A copy you upload by hand. It does not sync."><Button variant="primary" loading={busy === 'up'} disabled={ws.localOnly} onClick={() => void act('up', async () => { const b = JSON.stringify(await exportWorkspace(ws.id)); if (b.length > 900_000) throw new Error('This workspace is over the 0.9 MB online limit. Download a file backup instead.'); await api('/api/backups', { method: 'PUT', json: { workspaceId: ws.id, name: ws.name, body: b } }); }, 'Uploaded')}>Upload this workspace</Button>{ws.localOnly && <p className="mt-2 text-[13px] text-ink-2">This workspace is local-only, so it is not uploaded.</p>}<ul className="mt-4 divide-y divide-line">{list.map((b) => <li key={b.id} className="flex items-center gap-3 py-2.5"><span className="flex-1"><span className="block text-sm font-medium">{b.name}</span><span className="text-[13px] text-ink-2">{ago(b.updatedAt)}, {num(b.size / 1000, 0)} KB</span></span><Button size="sm" loading={busy === b.id} onClick={() => void act(b.id, async () => { const x = await api<{ body: string }>(`/api/backups/${b.id}`); setActiveWsId(await importWorkspace(parseBackup(x.body))); nav('/app'); }, 'Restored as a new workspace')}>Restore</Button><DeleteButton what={b.name} onConfirm={() => void act(b.id, () => api(`/api/backups/${b.id}`, { method: 'DELETE' }), 'Deleted')} /></li>)}</ul></Panel></div>;
}
