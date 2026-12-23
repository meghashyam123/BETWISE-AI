import { FileText, MessageCircle, Paperclip, Plus, SendHorizontal, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { stripUnknownCitations } from '@shared/ai';
import { Columns } from '@/components/charts';
import { AiFallback, Rate, useAi, useAiStatus } from '@/components/ai';
import { copy, DeleteButton, Markdown } from '@/components/common';
import { Badge, Button, OriginTag, Textarea } from '@/components/ui';
import { create, db, remove, update, useRows, useWorkspace, useWsId } from '@/db';
import type { ChatMessage } from '@/db/types';
import { answer, asContext, attachDoc, citations, retrieve, workspaceFacts } from '@/lib/assistant';
import { analyze } from '@/lib/decision';
import { extractFile } from '@/lib/files';
import { buildPrd } from '@/lib/prd';
import { putDraft } from '@/lib/handoff';
import { decisionReport, exportReport } from '@/lib/report';
import { track } from '@/lib/track';
import { ago, cn } from '@/lib/utils';
import { makePrd, toExperiment, toRoadmap } from './lab-detail';

const PROMPTS = ['What are customers complaining about most?', 'What should we build next?', 'Which segment is the unhappiest?', 'How accurate have our forecasts been?', 'Draft a PRD for the leading option', 'Summarize this week'];
export default function Ask() {
  const wsId = useWsId(), ws = useWorkspace();
  const convs = useRows('conversations');
  const [sp, setSp] = useSearchParams();
  const cid = sp.get('c') ?? '';
  const msgs = useRows('messages', { key: 'conversationId', value: cid || undefined }).slice().sort((a, b) => a.createdAt - b.createdAt);
  const [text, setText] = useState('');
  const [live, setLive] = useState<string | null>(null);
  const [files, setFiles] = useState<string[]>([]);
  const ai = useAi(), st = useAiStatus();
  const abort = useRef<AbortController>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [msgs.length, live]);
  const send = async (raw: string) => {
    const q = raw.trim();
    if (!q || live !== null) return;
    setText(''); setLive('');
    try {
      let c = cid;
      if (!c) { c = await create('conversations', wsId, { title: q.slice(0, 80) }); setSp({ c }, { replace: true }); }
      const prev = msgs.filter((m) => m.role === 'user').at(-1)?.text ?? '';
      await create('messages', wsId, { conversationId: c, role: 'user', text: q });
      const rules = await answer(wsId, q, prev);
      let out: Partial<ChatMessage> = { ...rules, mode: 'rules' };
      if (st.active !== 'calc' && !rules.action) {
        const src = await retrieve(wsId, `${prev} ${q}`, 8);
        abort.current = new AbortController();
        const history = msgs.slice(-4).map((m) => `${m.role === 'user' ? 'USER' : 'ASSISTANT'}: ${m.text.slice(0, 400)}`).join('\n');
        const r = await ai.run('ask', { ask: q, data: `${history ? `EARLIER IN THIS CONVERSATION:\n${history}\n\n` : ''}${await workspaceFacts(rules, wsId)}\n\nPASSAGES:\n${asContext(src)}`.slice(0, 11800), onToken: setLive, signal: abort.current.signal, fresh: true });
        if (r) {
          const known = new Set(src.map((_, i) => `E${i + 1}`));
          const clean = stripUnknownCitations(r.data, known);
          out = { text: clean.text.replace(/\[E(\d+)\]/g, '[$1]') + (clean.removed ? `\n\n_${clean.removed} citation${clean.removed > 1 ? 's' : ''} removed because the source does not exist in this workspace._` : ''), mode: r.mode, citations: citations(src), table: rules.table, chart: rules.chart };
        }
      }
      await create('messages', wsId, { conversationId: c, role: 'assistant', text: out.text!, mode: out.mode, citations: out.citations, table: out.table, chart: out.chart, action: out.action });
      await update('conversations', c, {});
    } catch (e) { console.error(e); toast.error('That question could not be answered. Try again.'); setText(q); } finally { setLive(null); abort.current = null; }
  };
  const asked = useRef(false);
  useEffect(() => { const q = sp.get('q'); if (q && !asked.current && wsId && st.status) { asked.current = true; setSp({}, { replace: true }); void send(q); } }); // eslint-disable-line react-hooks/exhaustive-deps
  const attach = async (l: FileList | null) => { for (const f of l ?? []) try { const x = await extractFile(f); await attachDoc(wsId, { name: f.name, type: f.type, size: f.size, text: x.text }); setFiles((o) => [...o, f.name]); toast.success(`${f.name} can now be searched`); } catch (e) { toast.error(e instanceof Error ? e.message : 'That file could not be read.'); } };
  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <aside className="order-2 lg:order-1"><Button className="w-full" onClick={() => { setSp({}); setFiles([]); }}><Plus />New conversation</Button><h2 className="mb-1 mt-5 text-[13px] font-medium text-ink-2">Saved conversations</h2><ul className="max-h-[60vh] overflow-y-auto">{convs.map((c) => <li key={c.id} className={cn('flex items-center rounded-lg', c.id === cid && 'bg-muted')}><button type="button" onClick={() => setSp({ c: c.id })} className="min-w-0 flex-1 px-2.5 py-2 text-left text-[13px]"><span className="block truncate font-medium">{c.title}</span><span className="text-ink-2">{ago(c.updatedAt)}</span></button><DeleteButton what="this conversation" onConfirm={() => { void remove('conversations', c.id); if (c.id === cid) setSp({}); }} /></li>)}</ul></aside>
      <section className="order-1 flex min-h-[70vh] min-w-0 flex-col lg:order-2">
        <h1 className="text-[24px] font-semibold">Ask Betwise</h1><p className="mt-1 max-w-[66ch] text-sm text-ink-2">Answers come only from this workspace. {st.active === 'calc' ? 'AI is off, so answers are calculated and quoted, not written by a model.' : ''}</p>
        <div className="mt-6 flex-1 space-y-6" aria-live="polite">
          {!msgs.length && live === null && <div className="flex flex-col items-start gap-2"><MessageCircle aria-hidden className="size-5 text-ink-2" />{PROMPTS.map((p) => <button key={p} type="button" onClick={() => void send(p)} className="rounded-lg border border-line bg-surface px-3.5 py-2 text-left text-sm hover:border-accent hover:bg-accent-soft">{p}</button>)}</div>}
          {msgs.map((m) => <Message key={m.id} m={m} demo={ws?.kind === 'demo'} ask={send} />)}
          {live !== null && <div role="status">{live ? <Markdown text={live} /> : <p className="text-sm text-ink-2">Looking through your workspace</p>}</div>}
          <AiFallback error={ai.error} rules="The answer above was calculated instead." /><div ref={end} />
        </div>
        <form className="sticky bottom-0 mt-6 bg-bg pb-4 pt-2" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
          {!!files.length && <p className="mb-2 flex flex-wrap gap-1.5">{files.map((f) => <Badge key={f}><FileText />{f}</Badge>)}</p>}
          <div className="flex items-end gap-2 rounded-xl border border-line-strong/60 bg-surface p-2 focus-within:border-accent"><label className="grid size-9 cursor-pointer place-items-center rounded-lg text-ink-2 focus-within:outline-2 focus-within:outline-accent hover:bg-muted"><Paperclip className="size-4" /><span className="sr-only">Attach a file</span><input type="file" multiple className="sr-only" accept=".pdf,.txt,.md,.csv,.xlsx,.json" onChange={(e) => { void attach(e.target.files); e.target.value = ''; }} /></label><Textarea aria-label="Your question" rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(text); } }} placeholder="Ask about your customers, decisions or results" className="max-h-40 min-h-9 flex-1 resize-none border-0 bg-transparent" />{live !== null && abort.current ? <Button size="icon" aria-label="Stop" onClick={() => abort.current?.abort()}><Square /></Button> : <Button type="submit" size="icon" variant="primary" aria-label="Send" disabled={!text.trim() || live !== null}><SendHorizontal /></Button>}</div>
        </form>
      </section>
    </div>
  );
}
function Message({ m, demo, ask }: { m: ChatMessage; demo?: boolean; ask: (q: string) => Promise<void> }) {
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  if (m.role === 'user') return <p className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-xl bg-accent-soft px-4 py-2.5 text-sm">{m.text}</p>;
  const act = async () => {
    const a = m.action!, p = a.payload as { decisionId?: string; themeId?: string; text?: string; q?: string };
    if (a.kind === 'decision') { if (p.q) putDraft(p.q); nav('/app/lab/new'); return; }
    setBusy(true);
    try {
      if (a.kind === 'opportunity') {
        const t = p.themeId ? await db.t('themes').get(p.themeId) : null;
        const items = t ? await db.t('feedback').where('themeId').equals(t.id).toArray() : [];
        const w = items.slice().sort((x, y) => x.score - y.score)[0];
        const id = await create('opportunities', m.wsId, { title: t?.label ?? p.text!.slice(0, 80), problem: w?.text ?? p.text ?? '', segment: '', outcome: '', themeId: t?.id, feedbackIds: items.map((i) => i.id), frequency: items.length, severity: Math.round(Math.min(10, 1 + 9 * (items.filter((i) => i.sentiment === 'negative').length / Math.max(1, items.length)))), reach: null, value: '', revenueAffected: null, alternatives: '', solutions: [], validation: '', owner: '', status: 'new' });
        track('opportunity_created'); nav(`/app/opportunities?id=${id}`);
      } else if (a.kind === 'prd' && !p.decisionId) { const id = await create('prds', m.wsId, buildPrd({ text: p.text })); track('prd_generated'); nav(`/app/prd/${id}`); }
      else {
        const d = await db.t('decisions').get(p.decisionId!);
        if (!d) { toast.error('That decision no longer exists.'); return; }
        const ev = await db.t('evidence').where('decisionId').equals(d.id).sortBy('createdAt'), an = analyze(d, ev);
        if (a.kind === 'prd') await makePrd(d, an, ev, nav);
        if (a.kind === 'roadmap') { await toRoadmap(d, an); toast.success('Added to the roadmap', { action: { label: 'Open', onClick: () => nav('/app/roadmap') } }); }
        if (a.kind === 'experiment') nav(`/app/experiments/${await toExperiment(d, an)}`);
        if (a.kind === 'report') { await exportReport(decisionReport(d, an, ev, undefined, !!demo), 'pdf'); track('report_exported'); toast.success('Report downloaded'); }
      }
      await update('messages', m.id, { action: { ...a, done: true } });
    } finally { setBusy(false); }
  };
  return (
    <article className="max-w-[78ch] space-y-3">
      <Markdown text={m.text} className="text-sm" />
      {m.chart && m.chart.length > 1 && <Columns data={m.chart.map((c) => ({ ...c, name: c.name.slice(0, 20) }))} x="name" ys={[{ key: 'value', label: 'Value' }]} summary="Values from the answer" height={180} />}
      {m.table && <div className="overflow-x-auto"><table className="w-full text-left text-[13px]"><thead><tr className="border-b border-line text-ink-2">{m.table.head.map((h) => <th key={h} scope="col" className="py-1.5 pr-4 font-medium">{h}</th>)}</tr></thead><tbody>{m.table.rows.map((r, i) => <tr key={i} className="border-b border-line">{r.map((c, j) => <td key={j} className="py-1.5 pr-4">{c}</td>)}</tr>)}</tbody></table></div>}
      {m.action && <div className="flex items-center gap-2"><Button variant={m.action.done ? 'outline' : 'primary'} loading={busy} disabled={m.action.done} onClick={() => void act()}>{m.action.done ? 'Done' : m.action.label}</Button></div>}
      {!!m.citations?.length && <details className="text-[13px]"><summary className="cursor-pointer font-medium text-ink-2">Sources ({m.citations.length})</summary><ol className="mt-2 space-y-2">{m.citations.map((c) => <li key={c.n}><span className="tabular-nums">[{c.n}]</span> <Link to={c.href} className="font-medium text-accent-ink hover:underline">{c.label}</Link><span className="block text-ink-2">{c.text}</span></li>)}</ol></details>}
      <div className="flex flex-wrap items-center gap-2"><OriginTag kind={m.mode === 'rules' ? 'calculated' : 'ai'} /><Button size="sm" variant="ghost" onClick={() => void copy(m.text)}>Copy</Button>{m.mode !== 'rules' && <Rate what="ask" />}{m.citations && m.citations.length > 0 && <Button size="sm" variant="ghost" onClick={() => void ask('What evidence is missing?')}>What is missing?</Button>}</div>
    </article>
  );
}
