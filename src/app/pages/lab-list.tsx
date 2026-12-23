import { Files, Plus, Scale } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Badge, Button, DataTable, Empty, PageHead, Select } from '@/components/ui';
import { DeleteButton } from '@/components/common';
import { remove, useRows } from '@/db';
import type { Decision } from '@/db/types';
import { analyze, VERDICT } from '@/lib/decision';
import { ago } from '@/lib/utils';

export const STATUS_TONE = { draft: 'neutral', review: 'warn', approved: 'ok', rejected: 'bad', measured: 'teal' } as const;
export default function Decisions({ lab }: { lab?: boolean }) {
  const nav = useNavigate();
  const rows = useRows('decisions');
  const evidence = useRows('evidence');
  const projects = useRows('projects');
  const [status, setStatus] = useState('');
  const [project, setProject] = useState('');
  const list = useMemo(() => rows.filter((r) => (!status || r.status === status) && (!project || r.projectId === project)).map((d) => ({ ...d, a: analyze(d, evidence.filter((e) => e.decisionId === d.id)) })), [rows, evidence, status, project]);
  return (
    <>
      <PageHead title={lab ? 'Decision Lab' : 'My Decisions'} sub={lab ? 'Compare alternatives on the same criteria, see what the answer depends on, and find the point where it would change.' : 'Every decision in this workspace, from first draft to measured outcome.'} actions={<Button variant="primary" onClick={() => nav('/app/lab/new')}><Plus />New decision</Button>} />
      {!rows.length ? <Empty icon={lab ? Scale : Files} title="No decisions yet" body="Describe a choice in a sentence. You get a starting comparison in seconds, then refine it with your own evidence." action={<Button variant="primary" onClick={() => nav('/app/lab/new')}>Describe a decision</Button>} /> : (
        <>
          <div className="mb-4 flex flex-wrap gap-2"><Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-40"><option value="">Any status</option>{Object.keys(STATUS_TONE).map((s) => <option key={s}>{s}</option>)}</Select><Select aria-label="Project" value={project} onChange={(e) => setProject(e.target.value)} className="w-52"><option value="">Any project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></div>
          <DataTable<Decision & { a: ReturnType<typeof analyze> }> rows={list} caption="Decisions" onRow={(r) => nav(`/app/lab/${r.id}`)} search={(r) => r.title} cols={[
            { key: 'title', label: 'Decision', sort: (r) => r.title, className: 'min-w-64', render: (r) => <button type="button" className="text-left font-medium hover:underline" onClick={() => nav(`/app/lab/${r.id}`)}>{r.title}</button> },
            { key: 'lead', label: 'Leading or chosen', className: 'min-w-44', render: (r) => r.options.find((o) => o.id === r.chosenOptionId)?.name ?? r.a.winner?.name ?? '–' },
            { key: 'verdict', label: 'Analysis', render: (r) => <Badge tone={VERDICT[r.a.verdict].tone}>{VERDICT[r.a.verdict].label}</Badge> },
            { key: 'status', label: 'Status', sort: (r) => r.status, render: (r) => <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge> },
            { key: 'updatedAt', label: 'Updated', sort: (r) => r.updatedAt, render: (r) => <span className="whitespace-nowrap text-ink-2">{ago(r.updatedAt)}</span> },
            { key: 'x', label: '', render: (r) => <DeleteButton what="this decision" body="Its evidence, reviews and recorded outcomes are deleted too." onConfirm={() => void remove('decisions', r.id)} /> },
          ]} />
        </>
      )}
    </>
  );
}
