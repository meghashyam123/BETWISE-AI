import { FolderKanban, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { DeleteButton } from '@/components/common';
import { AutoText, Badge, Button, Card, Empty, Field, Input, Modal, PageHead, Textarea } from '@/components/ui';
import { create, db, remove, update, useRows, useWsId } from '@/db';
import { plural } from '@/lib/utils';
export default function Projects() {
  const ps = useRows('projects'), ds = useRows('decisions');
  const wsId = useWsId();
  const nav = useNavigate();
  const [open, set] = useState(false), [name, setName] = useState(''), [desc, setDesc] = useState('');
  return (
    <>
      <PageHead title="Projects" sub="Group related decisions, such as a product line or a quarter." actions={<Button variant="primary" onClick={() => set(true)}><Plus />New project</Button>} />
      {ps.length ? <div className="grid gap-4 md:grid-cols-2">{ps.map((p) => { const l = ds.filter((d) => d.projectId === p.id); return <Card key={p.id} className="p-5"><div className="flex items-start gap-2"><AutoText aria-label="Project name" value={p.name} onSave={(v) => void update('projects', p.id, { name: v || p.name })} className="flex-1 border-transparent font-semibold" /><DeleteButton what={p.name} body="Its decisions are kept and become unassigned." onConfirm={() => { void db.t('decisions').bulkPut(l.map((d) => ({ ...d, projectId: undefined }))); void remove('projects', p.id); }} /></div><AutoText multiline rows={2} aria-label="Description" placeholder="What is this project about?" value={p.description} onSave={(v) => void update('projects', p.id, { description: v })} className="mt-1 border-transparent text-ink-2" /><ul className="mt-3 space-y-1 text-sm">{l.slice(0, 4).map((d) => <li key={d.id} className="flex justify-between gap-2"><Link className="hover:underline" to={`/app/lab/${d.id}`}>{d.title}</Link><Badge>{d.status}</Badge></li>)}</ul><div className="mt-3 flex items-center justify-between text-[13px] text-ink-2"><span>{plural(l.length, 'decision')}</span><Button size="sm" onClick={() => void update('projects', p.id, { status: p.status === 'active' ? 'archived' : 'active' })}>{p.status === 'active' ? 'Archive' : 'Reactivate'}</Button></div></Card>; })}</div> : <Empty icon={FolderKanban} title="No projects yet" body="Projects are optional. They help once you have more than a handful of decisions." action={<><Button onClick={() => set(true)}>New project</Button><Button variant="ghost" onClick={() => nav('/app/decisions')}>See decisions</Button></>} />}
      <Modal open={open} onOpenChange={set} title="New project" footer={<Button variant="primary" disabled={!name.trim()} onClick={() => void create('projects', wsId, { name: name.trim(), description: desc, status: 'active' }).then(() => { set(false); setName(''); setDesc(''); })}>Create project</Button>}><div className="space-y-4"><Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field><Field label="Description"><Textarea value={desc} onChange={(e) => setDesc(e.target.value)} /></Field></div></Modal>
    </>
  );
}
