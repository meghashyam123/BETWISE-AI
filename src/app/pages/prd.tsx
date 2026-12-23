import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import TurndownService from 'turndown';
import { Bold, FileText, Heading2, Heading3, Italic, List as ListIcon, ListOrdered, Plus, Quote, Redo2, Sparkles, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { AiFallback, Rate, useAi } from '@/components/ai';
import { Comments, DeleteButton, ExportMenu, Markdown } from '@/components/common';
import { Button, DataTable, Empty, Field, Input, Menu, Modal, OriginTag, PageHead, PageSkeleton, Panel, Select, Textarea } from '@/components/ui';
import { create, db, remove, update, useRow, useRows, useWorkspace, useWsId } from '@/db';
import type { Prd } from '@/db/types';
import { analyze } from '@/lib/decision';
import { extractFile } from '@/lib/files';
import { buildPrd, buildPrdMarkdown, mdToHtml } from '@/lib/prd';
import { fromMarkdown } from '@/lib/report';
import { track } from '@/lib/track';
import { ago, date, download, slug, toCsv } from '@/lib/utils';

const td = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-' });
export const htmlToMd = (h: string) => td.turndown(h);

export default function PrdStudio() {
  const { id } = useParams();
  return id ? <Edit key={id} id={id} /> : <List />;
}
function List() {
  const rows = useRows('prds');
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PageHead title="PRD Studio" sub="Requirements that stay linked to the decision and customer evidence behind them." actions={<Button variant="primary" onClick={() => setOpen(true)}><Plus />New PRD</Button>} />
      {rows.length ? <DataTable<Prd> rows={rows} caption="Product requirement documents" onRow={(r) => nav(`/app/prd/${r.id}`)} search={(r) => r.title} cols={[{ key: 'title', label: 'Document', sort: (r) => r.title, render: (r) => <Link className="font-medium hover:underline" to={`/app/prd/${r.id}`}>{r.title}</Link> }, { key: 'src', label: 'Built from', render: (r) => (r.decisionId ? 'Decision' : r.opportunityId ? 'Opportunity' : 'Written directly') }, { key: 'version', label: 'Version', align: 'right' }, { key: 'u', label: 'Updated', sort: (r) => r.updatedAt, render: (r) => ago(r.updatedAt) }, { key: 'x', label: '', render: (r) => <DeleteButton what="this document" onConfirm={() => void remove('prds', r.id)} /> }]} /> : <Empty icon={FileText} title="No documents yet" body="Start from a decision, an opportunity, a file or a sentence. A structured draft is ready in seconds, without AI." action={<Button variant="primary" onClick={() => setOpen(true)}>New PRD</Button>} />}
      <NewPrd open={open} set={setOpen} />
    </>
  );
}
function NewPrd({ open, set }: { open: boolean; set: (o: boolean) => void }) {
  const decisions = useRows('decisions'), opps = useRows('opportunities'), themes = useRows('themes');
  const wsId = useWsId();
  const nav = useNavigate();
  const [src, setSrc] = useState('text');
  const [pick, setPick] = useState('');
  const [text, setText] = useState('');
  const go = async () => {
    let p: ReturnType<typeof buildPrd>;
    if (src === 'decision') { const d = decisions.find((x) => x.id === pick)!; const ev = await db.t('evidence').where('decisionId').equals(d.id).sortBy('createdAt'); p = buildPrd({ decision: d, analysis: analyze(d, ev), evidence: ev }); }
    else if (src === 'opportunity') { const o = opps.find((x) => x.id === pick)!; const q = (await db.t('feedback').bulkGet(o.feedbackIds.slice(0, 5))).filter((x) => !!x); p = buildPrd({ opportunity: o, quotes: q }); }
    else if (src === 'theme') { const t = themes.find((x) => x.id === pick)!; const q = (await db.t('feedback').where('themeId').equals(t.id).toArray()).sort((a, b) => a.score - b.score).slice(0, 6); p = buildPrd({ text: `${t.label}. Customers report: ${q[0]?.text ?? ''}`, quotes: q }); }
    else p = buildPrd({ text });
    const id = await create('prds', wsId, p);
    track('prd_generated'); set(false); nav(`/app/prd/${id}`);
  };
  const lists: Record<string, { id: string; t: string }[]> = { decision: decisions.map((d) => ({ id: d.id, t: d.title })), opportunity: opps.map((d) => ({ id: d.id, t: d.title })), theme: themes.map((d) => ({ id: d.id, t: d.label })) };
  const ready = src === 'text' ? text.trim().length > 3 : !!pick;
  return (
    <Modal open={open} onOpenChange={set} title="New PRD" footer={<Button variant="primary" disabled={!ready} onClick={() => void go()}>Create draft</Button>}>
      <div className="space-y-4"><Field label="Start from"><Select value={src} onChange={(e) => { setSrc(e.target.value); setPick(''); }}><option value="text">A description or file</option><option value="decision">A decision</option><option value="opportunity">An opportunity</option><option value="theme">A feedback theme</option></Select></Field>
        {src === 'text' ? <><Field label="What should it do?"><Textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Let new accounts import an existing spreadsheet in one step." /></Field><Field label="Or read it from a file"><input type="file" accept=".pdf,.txt,.md" className="text-sm" onChange={(e) => { const f = e.target.files?.[0]; if (f) extractFile(f).then((x) => setText(x.text.slice(0, 4000)), (er: Error) => toast.error(er.message)); }} /></Field></> : <Field label="Which one?"><Select value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Choose…</option>{lists[src]!.map((x) => <option key={x.id} value={x.id}>{x.t}</option>)}</Select></Field>}
      </div>
    </Modal>
  );
}
function Edit({ id }: { id: string }) {
  const row = useRow('prds', id);
  const nav = useNavigate();
  if (row === undefined) return <PageSkeleton />;
  if (!row) return <Empty icon={FileText} title="Document not found" body="It may have been deleted." action={<Button onClick={() => nav('/app/prd')}>All documents</Button>} />;
  return <EditorView p={row} />;
}
function EditorView({ p }: { p: Prd }) {
  const ws = useWorkspace();
  const versions = useRows('prdVersions', { key: 'prdId', value: p.id }).slice().sort((a, b) => b.version - a.version);
  const nav = useNavigate();
  const ai = useAi();
  const [saved, setSaved] = useState(true);
  const [side, setSide] = useState<'trace' | 'versions' | 'comments'>('trace');
  const [draft, setDraft] = useState<{ text: string; from: number; to: number; whole?: boolean; done?: boolean } | null>(null);
  const [custom, setCustom] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pending = useRef<string | null>(null);
  const flush = () => { clearTimeout(timer.current); if (pending.current !== null) { const html = pending.current; pending.current = null; void update('prds', p.id, { html }).then(() => setSaved(true)); } };
  const editor = useEditor({
    extensions: [StarterKit, Placeholder.configure({ placeholder: 'Start writing' })], content: p.html, immediatelyRender: true,
    editorProps: { attributes: { class: 'prose-b', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Document' } },
    onUpdate: ({ editor: e }) => { setSaved(false); pending.current = e.getHTML(); clearTimeout(timer.current); timer.current = setTimeout(flush, 500); },
  });
  useEffect(() => { const f = () => flush(); window.addEventListener('pagehide', f); return () => { window.removeEventListener('pagehide', f); f(); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const md = () => htmlToMd(editor.getHTML());
  const synthetic = ws?.kind === 'demo';
  const version = async (label: string) => { flush(); await create('prdVersions', p.wsId, { prdId: p.id, version: p.version, html: editor.getHTML(), label }); await update('prds', p.id, { version: p.version + 1 }); };
  const rewrite = async (ask: string) => {
    const { from, to } = editor.state.selection;
    if (from === to) { toast('Select some text first.'); return; }
    const text = editor.state.doc.textBetween(from, to, '\n');
    setDraft({ text: '', from, to });
    const r = await ai.run('rewrite', { ask, data: text, onToken: (t) => setDraft((d) => d && { ...d, text: t }), fresh: true });
    if (r) setDraft({ text: r.data, from, to, done: true }); else setDraft(null);
  };
  const enrich = async () => {
    setDraft({ text: '', from: 0, to: 0, whole: true });
    let ctx = md();
    if (p.decisionId) { const d = await db.t('decisions').get(p.decisionId); if (d) { const ev = await db.t('evidence').where('decisionId').equals(d.id).sortBy('createdAt'); ctx = buildPrdMarkdown({ decision: d, analysis: analyze(d, ev), evidence: ev }).md; } }
    const r = await ai.run('document', { ask: 'A complete product requirements document. Keep the same section headings as the draft, make each section specific to this product, and keep evidence ids.', data: ctx.slice(0, 11500), onToken: (t) => setDraft((d) => d && { ...d, text: t }), fresh: true });
    if (r) setDraft({ text: r.data, from: 0, to: 0, whole: true, done: true }); else setDraft(null);
  };
  const apply = async () => {
    if (!draft) return;
    await version(draft.whole ? 'Before AI draft' : 'Before AI edit');
    if (draft.whole) { editor.commands.setContent(mdToHtml(draft.text)); pending.current = editor.getHTML(); flush(); await update('prds', p.id, { origin: 'ai' }); } else editor.chain().focus().insertContentAt({ from: draft.from, to: draft.to }, mdToHtml(draft.text).replace(/^<p>([\s\S]*)<\/p>\s*$/, '$1')).run();
    setDraft(null);
  };
  const tickets = () => {
    const lines = md().split('\n');
    const get = (h: string) => { const i = lines.findIndex((l) => l.toLowerCase().startsWith(`## ${h}`)); if (i < 0) return []; const out: string[] = []; for (const l of lines.slice(i + 1)) { if (l.startsWith('## ')) break; const m = l.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/); if (m) out.push(m[1]!.replace(/\\/g, '').trim()); } return out; };
    const ac = get('acceptance criteria').join('\n');
    const epic = p.title.replace(/^PRD:\s*/, '');
    const rows = [['1', 'Epic', epic, get('goals').join('\n'), 'High', ''], ...get('user stories').map((s, i) => [String(i + 2), 'Story', s.slice(0, 240), ac, 'Medium', '1']), ...get('functional requirements').map((s, i) => [String(100 + i), 'Task', s.slice(0, 240), '', 'Medium', '1'])];
    download(`${slug(epic)}-jira.csv`, toCsv(['Issue Id', 'Issue Type', 'Summary', 'Description', 'Priority', 'Parent Id'], rows), 'text/csv');
    toast.success('Jira CSV downloaded', { description: 'In Jira, use the CSV importer and map the columns by name.' });
  };
  return (
    <>
      <PageHead title={<input aria-label="Document title" defaultValue={p.title} onBlur={(e) => void update('prds', p.id, { title: e.target.value || 'Untitled' })} className="-ml-1.5 w-full max-w-2xl rounded-md border border-transparent bg-transparent px-1.5 hover:border-line" />} sub={<span className="flex flex-wrap items-center gap-2"><OriginTag kind={p.origin} />Version {p.version}<span aria-live="polite">{saved ? 'Saved' : 'Saving'}</span>{p.origin === 'ai' && <Rate what="prd" />}</span>}
        actions={<><Button loading={ai.busy && !!draft?.whole} onClick={() => void enrich()}><Sparkles />Draft with AI</Button><Button onClick={() => void version('Saved by hand').then(() => toast.success('Version saved'))}>Save version</Button><ExportMenu doc={() => fromMarkdown(p.title, md(), date(Date.now()), synthetic)} raw={() => ({ ...p, html: editor.getHTML() })} extra={[{ label: 'Jira tickets (CSV)', onSelect: tickets }, { label: 'Markdown for Notion', onSelect: () => download(`${slug(p.title)}-notion.md`, md(), 'text/markdown') }]} /></>} />
      <div className="mb-4"><AiFallback error={ai.error} rules="The structured draft and editor work without AI." /></div>
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0 rounded-xl border border-line bg-surface shadow-card">
          <Toolbar editor={editor} rewrite={rewrite} busy={ai.busy} custom={custom} setCustom={setCustom} />
          <EditorContent editor={editor} className="px-5 py-6 sm:px-10" />
        </div>
        <Panel title={<Select aria-label="Side panel" value={side} onChange={(e) => setSide(e.target.value as never)}><option value="trace">Where it comes from</option><option value="versions">Versions ({versions.length})</option><option value="comments">Comments</option></Select>} className="lg:sticky lg:top-20">
          {side === 'trace' && (p.trace.length ? <ul className="max-h-[60vh] space-y-3 overflow-y-auto text-[13px]">{p.trace.map((t, i) => <li key={i}>{t.href ? <Link className="font-medium text-accent-ink underline-offset-2 hover:underline" to={t.href}>{t.claim}</Link> : <span className="font-medium">{t.claim}</span>}<span className="block text-ink-2">{t.ref}</span></li>)}</ul> : <p className="text-[13px] text-ink-2">This document was not built from a decision or opportunity, so there is nothing to trace.</p>)}
          {side === 'versions' && (versions.length ? <ul className="space-y-2 text-[13px]">{versions.map((v) => <li key={v.id} className="flex items-center justify-between gap-2"><span>Version {v.version}, {v.label}<span className="block text-ink-2">{ago(v.createdAt)}</span></span><Button size="sm" onClick={() => void version('Before restoring').then(() => { editor.commands.setContent(v.html); pending.current = v.html; flush(); toast.success('Restored'); })}>Restore</Button></li>)}</ul> : <p className="text-[13px] text-ink-2">Save a version before large edits. AI changes save one for you.</p>)}
          {side === 'comments' && <Comments entityId={p.id} />}
        </Panel>
      </div>
      <Modal wide open={!!draft} onOpenChange={(o) => !o && setDraft(null)} title={draft?.whole ? 'AI draft' : 'Suggested edit'} description="Nothing changes until you accept. Your current text is saved as a version first." footer={<><Button onClick={() => setDraft(null)}>Discard</Button><Button variant="primary" disabled={!draft?.done} onClick={() => void apply()}>Use this text</Button></>}>{draft?.text ? <Markdown text={draft.text} className="text-sm" /> : <p className="text-sm text-ink-2" role="status">Writing</p>}</Modal>
      <p className="mt-4 text-[13px] text-ink-2"><button type="button" className="underline" onClick={() => nav('/app/prd')}>All documents</button></p>
    </>
  );
}
function Toolbar({ editor, rewrite, busy, custom, setCustom }: { editor: Editor; rewrite: (a: string) => Promise<void>; busy: boolean; custom: string; setCustom: (s: string) => void }) {
  const s = useEditorState({ editor, selector: ({ editor: e }) => ({ b: e.isActive('bold'), i: e.isActive('italic'), h2: e.isActive('heading', { level: 2 }), h3: e.isActive('heading', { level: 3 }), ul: e.isActive('bulletList'), ol: e.isActive('orderedList'), q: e.isActive('blockquote'), undo: e.can().undo(), redo: e.can().redo() }) });
  const c = () => editor.chain().focus();
  const B = ({ label, on, icon: I, run, off }: { label: string; on?: boolean; icon: typeof Bold; run: () => void; off?: boolean }) => <Button size="icon-sm" variant={on ? 'soft' : 'ghost'} aria-label={label} aria-pressed={on} title={label} disabled={off} onClick={run}><I /></Button>;
  return (
    <div role="toolbar" aria-label="Formatting" className="sticky top-14 z-20 flex flex-wrap items-center gap-0.5 rounded-t-xl border-b border-line bg-surface px-2 py-1.5">
      <B label="Heading" icon={Heading2} on={s.h2} run={() => c().toggleHeading({ level: 2 }).run()} /><B label="Subheading" icon={Heading3} on={s.h3} run={() => c().toggleHeading({ level: 3 }).run()} /><B label="Bold" icon={Bold} on={s.b} run={() => c().toggleBold().run()} /><B label="Italic" icon={Italic} on={s.i} run={() => c().toggleItalic().run()} /><B label="Bullet list" icon={ListIcon} on={s.ul} run={() => c().toggleBulletList().run()} /><B label="Numbered list" icon={ListOrdered} on={s.ol} run={() => c().toggleOrderedList().run()} /><B label="Quote" icon={Quote} on={s.q} run={() => c().toggleBlockquote().run()} /><B label="Undo" icon={Undo2} off={!s.undo} run={() => c().undo().run()} /><B label="Redo" icon={Redo2} off={!s.redo} run={() => c().redo().run()} />
      <span className="ml-auto flex items-center gap-1"><Menu trigger={<Button size="sm" variant="soft" disabled={busy}><Sparkles />Edit selection</Button>} items={[['Rewrite more clearly', 'Rewrite this to be clearer and more direct.'], ['Shorten', 'Cut this to about half the length and keep the key facts.'], ['Expand', 'Expand this with specific, useful detail. Mark anything unknown as "To confirm".'], ['Turn into Given-When-Then', 'Rewrite as Given-When-Then acceptance criteria.'], ['Find gaps', 'List what is ambiguous or missing in this text.']].map(([label, ask]) => ({ label: label!, onSelect: () => void rewrite(ask!) }))} /><form className="hidden sm:flex" onSubmit={(e) => { e.preventDefault(); if (custom.trim()) void rewrite(custom); }}><Input aria-label="Custom instruction for the selection" className="h-8 w-44" placeholder="Or type an instruction" value={custom} onChange={(e) => setCustom(e.target.value)} /></form></span>
    </div>
  );
}
