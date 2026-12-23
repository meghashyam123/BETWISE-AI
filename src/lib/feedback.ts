import { clusterTexts, fingerprint, redactPII, type Cluster } from '@/engine/text';
import { create, db, uid } from '@/db';
import { analyzeItem } from '@/db/feedback';
import type { FeedbackItem, Theme } from '@/db/types';

export interface RawRow { text: string; source?: string; segment?: string; date?: string }
export interface ImportReport { added: number; duplicates: number; empty: number; redacted: number; flagged: number; badDates: number }
export function parseDate(s: string | undefined, now = Date.now()): number | null {
  if (!s?.trim()) return null;
  const t = s.trim();
  const n = Number(t);
  if (Number.isFinite(n) && n > 20000 && n < 80000) return Math.round((n - 25569) * 864e5); // Excel serial
  const v = Date.parse(t);
  return Number.isFinite(v) && v < now + 864e5 * 366 && v > 0 ? v : null;
}
export async function importFeedback(wsId: string, rows: RawRow[], o: { redact: boolean; dedupe: boolean; source: string; onProgress?: (p: number) => void }): Promise<ImportReport> {
  const rep: ImportReport = { added: 0, duplicates: 0, empty: 0, redacted: 0, flagged: 0, badDates: 0 };
  const seen = new Set(o.dedupe ? (await db.t('feedback').where('wsId').equals(wsId).toArray()).map((f) => fingerprint(f.text)) : []);
  const importId = uid(), now = Date.now();
  const out: FeedbackItem[] = [];
  for (const [i, r] of rows.entries()) {
    let text = r.text.trim().slice(0, 5000);
    if (!text) { rep.empty++; continue; }
    if (o.redact) { const x = redactPII(text); text = x.text; if (x.found) rep.redacted++; }
    const fp = fingerprint(text);
    if (o.dedupe) { if (seen.has(fp)) { rep.duplicates++; continue; } seen.add(fp); }
    const d = parseDate(r.date);
    if (r.date?.trim() && d === null) rep.badDates++;
    const a = analyzeItem(text);
    if (a.flagged) rep.flagged++;
    out.push({ id: uid(), wsId, createdAt: now, updatedAt: now, text, source: r.source?.trim() || o.source, segment: r.segment?.trim() || 'Unspecified', date: d ?? now, importId, ...a });
    if (i % 400 === 399) { o.onProgress?.(i / rows.length); await new Promise((f) => setTimeout(f)); }
  }
  await db.t('feedback').bulkAdd(out);
  rep.added = out.length;
  return rep;
}
export function clusterInWorker(docs: string[], k?: number): Promise<Cluster[]> {
  if (typeof Worker === 'undefined') return Promise.resolve(clusterTexts(docs, k));
  return new Promise((ok, no) => {
    const w = new Worker(new URL('../engine/text.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ clusters?: Cluster[]; error?: string }>) => { w.terminate(); if (e.data.clusters) ok(e.data.clusters); else no(new Error(e.data.error)); };
    w.onerror = () => { w.terminate(); no(new Error('Grouping failed')); };
    w.postMessage({ docs, k });
  });
}
/** Regroups everything except items a person has moved by hand and themes they renamed. */
export async function regroup(wsId: string): Promise<number> {
  const items = await db.t('feedback').where('wsId').equals(wsId).toArray();
  const themes = await db.t('themes').where('wsId').equals(wsId).toArray();
  const keep = new Set(themes.filter((t) => t.renamed).map((t) => t.id));
  const free = items.filter((i) => !(i.themeId && (i.corrected || keep.has(i.themeId))));
  if (!free.length) return themes.length;
  const clusters = await clusterInWorker(free.map((f) => f.text));
  await db.transaction('rw', [db.table('feedback'), db.table('themes'), db.table('audit')], async () => {
    const used = new Set(items.filter((i) => i.corrected).map((i) => i.themeId));
    await db.t('themes').bulkDelete(themes.filter((t) => !keep.has(t.id) && !used.has(t.id)).map((t) => t.id));
    for (const c of clusters) {
      const id = await create('themes', wsId, { label: c.label, keywords: c.keywords });
      await db.t('feedback').bulkPut(c.members.map((m) => ({ ...free[m]!, themeId: id })));
    }
  });
  return clusters.length;
}
/** One split = two-way clustering inside a theme. */
export async function splitTheme(wsId: string, t: Theme): Promise<boolean> {
  const items = await db.t('feedback').where('themeId').equals(t.id).toArray();
  if (items.length < 4) return false;
  const c = await clusterInWorker(items.map((i) => i.text), 2);
  if (c.length < 2) return false;
  for (const x of c.slice(1)) {
    const id = await create('themes', wsId, { label: x.label, keywords: x.keywords, renamed: true });
    await db.t('feedback').bulkPut(x.members.map((m) => ({ ...items[m]!, themeId: id })));
  }
  return true;
}
export async function mergeThemes(from: Theme, into: Theme) {
  const items = await db.t('feedback').where('themeId').equals(from.id).toArray();
  await db.t('feedback').bulkPut(items.map((i) => ({ ...i, themeId: into.id })));
  await db.t('themes').update(into.id, { renamed: true, updatedAt: Date.now() });
  await db.t('themes').delete(from.id);
}
export interface ThemeStat { theme: Theme; items: FeedbackItem[]; negative: number; severity: number; urgent: number; months: number[]; segments: string[] }
export function themeStats(themes: Theme[], items: FeedbackItem[], months: number[]): ThemeStat[] {
  const by = new Map<string, FeedbackItem[]>();
  for (const i of items) if (i.themeId) { const l = by.get(i.themeId); if (l) l.push(i); else by.set(i.themeId, [i]); }
  return themes.map((theme) => {
    const l = by.get(theme.id) ?? [];
    const negative = l.filter((i) => i.sentiment === 'negative').length;
    const seg = new Map<string, number>();
    l.forEach((i) => seg.set(i.segment, (seg.get(i.segment) ?? 0) + 1));
    return { theme, items: l, negative, urgent: l.filter((i) => i.urgency >= 2).length,
      // 1 to 10: how negative the average comment is, plus how often it is urgent.
      severity: l.length ? Math.min(10, 1 + 7 * (l.reduce((a, i) => a + Math.max(0, -i.score), 0) / l.length) + (4 * l.reduce((a, i) => a + i.urgency, 0)) / (3 * l.length)) : 0,
      months: months.map((m, j) => l.filter((i) => i.date >= m && i.date < (months[j + 1] ?? Infinity)).length), segments: [...seg].sort((a, b) => b[1] - a[1]).map((x) => x[0]) };
  }).filter((x) => x.items.length).sort((a, b) => b.items.length - a.items.length);
}
export function monthStarts(n: number, now = Date.now()) {
  return Array.from({ length: n }, (_, i) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(1); d.setMonth(d.getMonth() - (n - 1 - i)); return d.getTime(); });
}
