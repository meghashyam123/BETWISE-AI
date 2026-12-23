import { Copy, Download, FileText, MessageSquare, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { create, remove, useRows, useWorkspace, useWsId } from '@/db';
import { exportReport, FORMATS, toMarkdown, type Format, type ReportDoc } from '@/lib/report';
import { ago } from '@/lib/utils';
import { Button, Confirm, IconButton, Input, Menu, Textarea } from './ui';

export function ExportMenu({ doc, raw, label = 'Export', size = 'md', extra = [] }: { doc: () => ReportDoc; raw?: () => unknown; label?: string; size?: 'sm' | 'md'; extra?: { label: string; onSelect: () => void }[] }) {
  const [busy, set] = useState(false);
  const go = async (f: Format) => {
    set(true);
    try { await exportReport(doc(), f, raw?.()); toast.success('Report downloaded'); } catch (e) { console.error(e); toast.error('The export failed. Try another format.'); } finally { set(false); }
  };
  return (
    <Menu trigger={<Button size={size} loading={busy}><Download />{label}</Button>} items={[
      ...FORMATS.map((f) => ({ label: f.label, icon: FileText, onSelect: () => void go(f.id) })), ...extra,
      { label: 'Copy as Markdown', icon: Copy, onSelect: () => void copy(toMarkdown(doc())) },
    ]} />
  );
}
export async function copy(s: string) {
  try { await navigator.clipboard.writeText(s); toast.success('Copied'); } catch { toast.error('The browser blocked copying. Select the text and copy it instead.'); }
}
export const DeleteButton = ({ what, onConfirm, label = 'Delete', body, icon = true }: { what: string; onConfirm: () => void; label?: string; body?: string; icon?: boolean }) => (
  <Confirm title={`Delete ${what}?`} body={body ?? 'This cannot be undone.'} onConfirm={onConfirm} trigger={icon ? <Button size="icon-sm" variant="ghost" aria-label={label}><Trash2 /></Button> : <Button variant="ghost">{label}</Button>} />
);
/** Markdown from models or users. Always sanitized; links and images limited. */
export const Markdown = ({ text, className = '' }: { text: string; className?: string }) => (
  <div className={`prose-b ${className}`} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(marked.parse(text, { async: false }), { FORBID_TAGS: ['img', 'style', 'form', 'input', 'iframe'], FORBID_ATTR: ['style'] }) }} />
);
export function Comments({ entityId }: { entityId: string }) {
  const rows = useRows('comments', { key: 'entityId', value: entityId }).slice().reverse();
  const ws = useWorkspace();
  const wsId = useWsId();
  const [text, set] = useState('');
  const [who, setWho] = useState('');
  const add = async () => { if (!text.trim()) return; await create('comments', wsId, { entityId, text: text.trim(), author: who.trim() || ws?.profile.name || 'You' }); set(''); };
  return (
    <div>
      <ul className="space-y-3">{rows.map((c) => <li key={c.id} className="flex gap-3"><MessageSquare aria-hidden className="mt-1 size-4 shrink-0 text-ink-2" /><div className="flex-1"><p className="text-[13px]"><strong>{c.author}</strong> <span className="text-ink-2">{ago(c.createdAt)}</span></p><p className="whitespace-pre-wrap text-sm">{c.text}</p></div><IconButton label="Delete comment" onClick={() => void remove('comments', c.id)}><Trash2 /></IconButton></li>)}</ul>
      <div className="mt-3 space-y-2"><Textarea aria-label="Comment" placeholder="Add a comment" value={text} onChange={(e) => set(e.target.value)} rows={2} />
        <div className="flex gap-2"><Input aria-label="Name" placeholder="Name (optional)" value={who} onChange={(e) => setWho(e.target.value)} className="max-w-44" /><Button onClick={() => void add()} disabled={!text.trim()}>Add comment</Button></div></div>
    </div>
  );
}
export const Bullets = ({ items, empty }: { items: ReactNode[]; empty?: string }) => items.length ? <ul className="list-disc space-y-1.5 pl-5 text-sm marker:text-ink-2">{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : empty ? <p className="text-sm text-ink-2">{empty}</p> : null;
