import { useState } from 'react';
import { Link } from 'react-router';
import { DataTable, Badge, LinkButton, Notice, PageHead, Panel, Tabs } from '@/components/ui';
import { DeleteButton } from '@/components/common';
import { remove, update, useRows } from '@/db';
import type { Audit } from '@/db/types';
import { ago, date, download, toCsv } from '@/lib/utils';
import { Button } from '@/components/ui';
import { ENT } from './overview';
export default function Team() {
  const votes = useRows('approvals'), audit = useRows('audit').slice().sort((a, b) => b.createdAt - a.createdAt), comments = useRows('comments'), links = useRows('sharedReports'), ds = useRows('decisions');
  const [tab, setTab] = useState('collab');
  const t = new Map(ds.map((d) => [d.id, d.title]));
  return (
    <>
      <PageHead title="Team" sub="How to work with others, and a record of what changed." />
      <div className="mb-5"><Notice title="This workspace is on this device only">Live shared workspaces with roles are not built yet. Today you can record votes and comments here, send reports as files, or hand over the whole workspace as a backup.</Notice></div>
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'collab', label: 'Votes and comments', badge: votes.length + comments.length }, { id: 'links', label: 'Shared links', badge: links.length }, { id: 'history', label: 'Change history' }]}>
        {tab === 'collab' && <div className="grid gap-5 lg:grid-cols-2"><Panel title="Votes" sub="Add these from the Decide tab of a decision.">{votes.length ? <ul className="divide-y divide-line text-sm">{votes.map((v) => <li key={v.id} className="flex items-center gap-3 py-2.5"><span className="flex-1"><strong className="font-medium">{v.reviewer}</strong> on <Link className="underline" to={`/app/lab/${v.decisionId}?tab=decide`}>{t.get(v.decisionId)}</Link>{v.note && <span className="block text-[13px] text-ink-2">{v.note}</span>}</span><Badge tone={v.vote === 'approve' ? 'ok' : v.vote === 'reject' ? 'bad' : 'neutral'}>{v.vote}</Badge></li>)}</ul> : <p className="text-sm text-ink-2">No votes yet.</p>}</Panel><Panel title="Comments">{comments.length ? <ul className="divide-y divide-line text-sm">{comments.map((c) => <li key={c.id} className="flex gap-3 py-2.5"><span className="flex-1"><strong className="font-medium">{c.author}</strong> <span className="text-[13px] text-ink-2">{ago(c.createdAt)}{t.get(c.entityId) && ` on ${t.get(c.entityId)}`}</span><span className={`block ${c.resolved ? 'text-ink-2 line-through' : ''}`}>{c.text}</span></span><Button size="sm" onClick={() => void update('comments', c.id, { resolved: !c.resolved })}>{c.resolved ? 'Reopen' : 'Resolve'}</Button></li>)}</ul> : <p className="text-sm text-ink-2">No comments yet.</p>}</Panel><Panel title="Hand over a workspace" className="lg:col-span-2"><p className="mb-3 text-sm">Download a backup and send the file to a colleague. They restore it from the start page and get their own copy. Changes do not sync back.</p><LinkButton to="/app/settings?tab=data">Go to backup</LinkButton></Panel></div>}
        {tab === 'links' && <Panel title="Shared links" sub="Create or revoke links from the Share button on a decision.">{links.length ? <ul className="divide-y divide-line text-sm">{links.map((l) => <li key={l.id} className="flex items-center gap-3 py-2.5"><Link className="flex-1 underline" to={`/app/lab/${l.decisionId}`}>{t.get(l.decisionId)}</Link><Badge tone={l.revoked || l.expiresAt < Date.now() ? 'neutral' : 'warn'}>{l.revoked ? 'revoked' : l.expiresAt < Date.now() ? 'expired' : `live until ${date(l.expiresAt)}`}</Badge>{(l.revoked || l.expiresAt < Date.now()) && <DeleteButton what="this record" onConfirm={() => void remove('sharedReports', l.id)} />}</li>)}</ul> : <p className="text-sm text-ink-2">Nothing has been shared by link.</p>}</Panel>}
        {tab === 'history' && <Panel title="Change history" actions={<Button size="sm" onClick={() => download('history.csv', toCsv(['When', 'Action', 'Item', 'Detail'], audit.map((a) => [new Date(a.createdAt).toISOString(), a.action, a.entity, a.detail])), 'text/csv')}>CSV</Button>}><DataTable<Audit> rows={audit} caption="Change history" search={(a) => `${a.action} ${a.entity} ${a.detail}`} cols={[{ key: 'when', label: 'When', render: (a) => ago(a.createdAt), sort: (a) => a.createdAt }, { key: 'action', label: 'Action' }, { key: 'entity', label: 'Item', render: (a) => ENT[a.entity] ?? a.entity }, { key: 'detail', label: 'Name' }]} /></Panel>}
      </Tabs>
    </>
  );
}
