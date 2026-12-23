import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import { Badge, Button, Field, LinkButton, Notice, PageSkeleton, Segmented, Textarea } from '@/components/ui';
import { Markdown } from '@/components/common';
import { api, ApiError, me, type User } from '@/lib/cloud';
import { exportReport, toMarkdown, type ReportDoc } from '@/lib/report';
import { ago, date } from '@/lib/utils';
import { Wrap } from './layout';
interface View { title: string; body: ReportDoc; expiresAt: number; reviews: { id: string; name: string; vote: string; note: string; at: number }[] }
export default function Shared() {
  const { token } = useParams();
  const [v, setV] = useState<View | null>(null), [err, setErr] = useState(''), [u, setU] = useState<User | null>(null), [providers, setP] = useState<string[]>([]), [vote, setVote] = useState('approve'), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const load = useCallback(() => api<View>(`/api/shares/view/${encodeURIComponent(token ?? '')}`).then(setV, (e: ApiError) => setErr(e.status === 404 ? 'This link has expired, was revoked, or never existed.' : e.message)), [token]);
  useEffect(() => { document.title = 'Shared report | Betwise AI'; const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex'; document.head.append(m); void load(); void me().then((x) => { setU(x.user); setP(x.providers); }); return () => m.remove(); }, [load]);
  if (err) return <Wrap className="py-20"><h1 className="text-3xl font-semibold">This report is not available</h1><p className="mt-3 text-ink-2">{err}</p><LinkButton to="/" className="mt-6">Go to the home page</LinkButton></Wrap>;
  if (!v) return <Wrap className="py-20"><PageSkeleton /></Wrap>;
  const send = async () => { setBusy(true); try { await api(`/api/shares/view/${token}/review`, { method: 'POST', json: { vote, note } }); setNote(''); await load(); toast.success('Your review was added'); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };
  return <Wrap className="grid gap-10 py-12 lg:grid-cols-[1fr_300px]"><article className="min-w-0"><p className="mb-3 text-sm text-ink-2">Shared until {date(v.expiresAt)}</p>{v.body.synthetic && <div className="mb-4"><Notice tone="warn">This report uses fictional sample data.</Notice></div>}<Markdown text={toMarkdown(v.body)} className="text-[15px]" /></article>
    <aside className="space-y-5"><Button onClick={() => void exportReport(v.body, 'pdf')}>Download PDF</Button><section><h2 className="font-semibold">Reviews</h2><ul className="mt-2 divide-y divide-line">{v.reviews.map((r) => <li key={r.id} className="py-3 text-sm"><span className="font-medium">{r.name}</span> <Badge tone={r.vote === 'approve' ? 'ok' : r.vote === 'reject' ? 'bad' : 'neutral'}>{r.vote}</Badge><span className="block text-ink-2">{ago(r.at)}</span>{r.note && <p className="mt-1">{r.note}</p>}</li>)}</ul>{!v.reviews.length && <p className="text-sm text-ink-2">None yet.</p>}</section>{u ? <section className="space-y-3"><Segmented label="Your view" value={vote} onChange={setVote} options={[{ id: 'approve', label: 'Approve' }, { id: 'comment', label: 'Comment' }, { id: 'reject', label: 'Reject' }]} /><Field label="Note"><Textarea value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} /></Field><Button variant="primary" loading={busy} onClick={() => void send()}>Add review as {u.name}</Button></section> : providers.length > 0 && <p className="text-sm"><LinkButton to="/sign-in">Sign in to review</LinkButton></p>}</aside></Wrap>;
}
