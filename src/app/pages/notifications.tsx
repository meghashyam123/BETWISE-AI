import { Bell } from 'lucide-react';
import { Link } from 'react-router';
import { DeleteButton } from '@/components/common';
import { Button, Empty, PageHead } from '@/components/ui';
import { db, remove, update, useRows } from '@/db';
import { ago, cn } from '@/lib/utils';
export default function Notifications() {
  const rows = useRows('notifications').slice().sort((a, b) => b.createdAt - a.createdAt);
  return <><PageHead title="Notifications" sub="Created in this browser when something you did needs a follow-up. Nothing is emailed." actions={rows.some((r) => !r.read) && <Button onClick={() => void db.t('notifications').bulkPut(rows.map((r) => ({ ...r, read: 1 as const })))}>Mark all as read</Button>} />{rows.length ? <ul className="divide-y divide-line rounded-xl border border-line bg-surface">{rows.map((r) => <li key={r.id} className={cn('flex items-center gap-3 px-4 py-3', !r.read && 'bg-accent-soft/60')}><Link to={r.href} onClick={() => void update('notifications', r.id, { read: 1 })} className="flex-1"><span className="block text-sm font-medium">{r.title}{!r.read && <span className="sr-only"> (unread)</span>}</span><span className="text-[13px] text-ink-2">{r.body}</span></Link><span className="text-[13px] text-ink-2">{ago(r.createdAt)}</span><DeleteButton what="this notification" onConfirm={() => void remove('notifications', r.id)} /></li>)}</ul> : <Empty icon={Bell} title="Nothing new" body="Approvals, finished reviews and recorded outcomes show up here." />}</>;
}
