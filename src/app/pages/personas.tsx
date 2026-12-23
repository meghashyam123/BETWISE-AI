import { Plus, UserRound, Wand2 } from 'lucide-react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { DeleteButton } from '@/components/common';
import { AutoText, Button, Card, Empty, Field, OriginTag, PageHead } from '@/components/ui';
import { create, remove, update, useRows, useWsId } from '@/db';
import type { Persona } from '@/db/types';
export default function Personas() {
  const ps = useRows('personas').slice().sort((a, b) => a.createdAt - b.createdAt), fb = useRows('feedback'), themes = useRows('themes');
  const wsId = useWsId();
  const build = async () => {
    const segs = [...new Set(fb.map((f) => f.segment))].filter((s) => s !== 'Unspecified' && !ps.some((p) => p.segment === s));
    let n = 0;
    for (const s of segs.slice(0, 6)) {
      const l = fb.filter((f) => f.segment === s);
      if (l.length < 5) continue;
      const by = new Map<string, number>();
      l.filter((f) => f.sentiment === 'negative' && f.themeId).forEach((f) => by.set(f.themeId!, (by.get(f.themeId!) ?? 0) + 1));
      const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => themes.find((t) => t.id === id)?.label).filter(Boolean);
      const q = l.slice().sort((a, b) => a.score - b.score)[0]!;
      await create('personas', wsId, { name: s, segment: s, role: '', goals: '', pains: top.length ? `Most common complaints: ${top.join(', ')}.` : '', behaviours: `${l.length} comments in the workspace, most often from ${mode(l.map((f) => f.source))}.`, quote: q.text, quoteSourceId: q.id, origin: 'evidence' }); n++;
    }
    toast[n ? 'success' : 'info'](n ? `${n} personas drafted from feedback. Goals are blank because comments rarely state them.` : 'No new segment has at least 5 comments.');
  };
  const F = ({ p, k, l, ph }: { p: Persona; k: 'goals' | 'pains' | 'behaviours'; l: string; ph: string }) => <Field label={l}><AutoText multiline rows={2} value={p[k]} placeholder={ph} onSave={(v) => void update('personas', p.id, { [k]: v })} /></Field>;
  return (
    <>
      <PageHead title="Customer Personas" sub="Who you are deciding for. Each quote is a real comment from your workspace." actions={<>{fb.length > 0 && <Button onClick={() => void build()}><Wand2 />Draft from feedback</Button>}<Button variant="primary" onClick={() => void create('personas', wsId, { name: 'New persona', segment: '', role: '', goals: '', pains: '', behaviours: '', quote: '', origin: 'user' })}><Plus />Add persona</Button></>} />
      {ps.length ? <div className="grid gap-4 lg:grid-cols-2">{ps.map((p) => <Card key={p.id} className="space-y-4 p-5"><div className="flex items-start gap-2"><div className="flex-1"><AutoText aria-label="Name" value={p.name} onSave={(v) => void update('personas', p.id, { name: v || 'Persona' })} className="font-semibold" /><div className="mt-2 grid grid-cols-2 gap-2"><AutoText aria-label="Segment" placeholder="Segment" value={p.segment} onSave={(v) => void update('personas', p.id, { segment: v })} /><AutoText aria-label="Role" placeholder="Role" value={p.role} onSave={(v) => void update('personas', p.id, { role: v })} /></div></div><DeleteButton what={p.name} onConfirm={() => void remove('personas', p.id)} /></div><F p={p} k="goals" l="Goals" ph="What are they trying to get done?" /><F p={p} k="pains" l="Pains" ph="What gets in their way?" /><F p={p} k="behaviours" l="Behaviours" ph="How do they work today?" />{p.quote && <blockquote className="rounded-lg bg-muted px-4 py-3 text-sm">“{p.quote}”{p.quoteSourceId && <Link className="mt-1 block text-[13px] text-accent-ink underline" to={`/app/feedback?item=${p.quoteSourceId}`}>See the original comment</Link>}</blockquote>}<OriginTag kind={p.origin === 'evidence' ? 'calculated' : p.origin} /></Card>)}</div> : <Empty icon={UserRound} title="No personas yet" body="Draft them from imported feedback, one for each segment, or write your own." />}
    </>
  );
}
const mode = (l: string[]) => { const m = new Map<string, number>(); l.forEach((x) => m.set(x, (m.get(x) ?? 0) + 1)); return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''; };
