import { BRAND } from '@/config';
import { create } from '@/db';
import { ROLES } from '@shared/ai';
import type { DecisionAnalysis } from '@/engine/decision';
import type { Assessment, Decision, Evidence } from '@/db/types';
import { evidenceIds, rulesNarrative, VERDICT } from './decision';
import { track } from './track';
import { date, download, money, num, pct, slug } from './utils';

/** One neutral document model feeds every export format. */
export type Block = { t: 'h'; l: 1 | 2 | 3; x: string } | { t: 'p'; x: string; muted?: boolean } | { t: 'ul'; x: string[] } | { t: 'table'; head: string[]; rows: string[][] };
export interface ReportDoc { title: string; subtitle: string; synthetic?: boolean; blocks: Block[] }
export type Format = 'pdf' | 'docx' | 'pptx' | 'md' | 'json';
export const FORMATS: { id: Format; label: string }[] = [{ id: 'pdf', label: 'PDF' }, { id: 'docx', label: 'Word (DOCX)' }, { id: 'pptx', label: 'PowerPoint' }, { id: 'md', label: 'Markdown' }, { id: 'json', label: 'JSON' }];

export function toMarkdown(d: ReportDoc): string {
  const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
  return [`# ${d.title}`, `_${d.subtitle}_`, ...(d.synthetic ? ['> Synthetic demonstration data. Not a real company.'] : []), ...d.blocks.map((b) => b.t === 'h' ? `${'#'.repeat(b.l + 1)} ${b.x}` : b.t === 'p' ? b.x : b.t === 'ul' ? b.x.map((i) => `- ${i}`).join('\n') : `| ${b.head.map(esc).join(' | ')} |\n|${b.head.map(() => ' --- ').join('|')}|\n${b.rows.map((r) => `| ${r.map(esc).join(' | ')} |`).join('\n')}`)].join('\n\n') + '\n';
}
/** Small markdown reader so generated text and PRDs can use the same exporters. */
export function fromMarkdown(title: string, md: string, subtitle = '', synthetic = false): ReportDoc {
  const blocks: Block[] = [];
  const clean = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$|[.,;:])/g, '$1$2').replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1 ($2)').replace(/\\([\\`*_{}[\]()#+\-.!|>])/g, '$1').trim();
  const lines = md.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!.trim();
    if (!l) continue;
    const h = l.match(/^(#{1,6})\s+(.*)/);
    if (h) { const x = clean(h[2]!); if (h[1]!.length === 1 && x === title) continue; blocks.push({ t: 'h', l: Math.min(3, Math.max(1, h[1]!.length - 1)) as 1 | 2 | 3, x }); continue; }
    if (/^([-*+]|\d+[.)])\s+/.test(l)) { const x = clean(l.replace(/^([-*+]|\d+[.)])\s+(\[[ x]\]\s*)?/, '')); const p = blocks.at(-1); if (p?.t === 'ul') p.x.push(x); else blocks.push({ t: 'ul', x: [x] }); continue; }
    if (l.startsWith('|')) { const rows: string[][] = []; while (i < lines.length && lines[i]!.trim().startsWith('|')) rows.push(lines[i++]!.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(clean)); i--; const body = rows.filter((r) => !r.every((c) => /^:?-+:?$/.test(c))); if (body.length) blocks.push({ t: 'table', head: body[0]!, rows: body.slice(1) }); continue; }
    blocks.push({ t: 'p', x: clean(l.replace(/^>\s*/, '')) });
  }
  return { title, subtitle, synthetic, blocks };
}

const footer = (d: ReportDoc) => `${BRAND.name}${d.synthetic ? ' | Synthetic demonstration data' : ''}`;
// Built-in PDF fonts cover Latin-1 only.
const latin = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, '-').replace(/…/g, '...').replace(/•/g, '-').replace(/→/g, '->').replace(/[×]/g, 'x').replace(/₹/g, 'INR ').replace(/€/g, 'EUR ').replace(/[^\x20-\xff\n]/g, '?');

export async function toPdf(d: ReportDoc): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight(), M = 50;
  let y = M;
  const room = (n: number) => { if (y + n > H - M) { pdf.addPage(); y = M; } };
  const text = (s: string, size: number, o: { bold?: boolean; color?: string; indent?: number; gap?: number } = {}) => {
    pdf.setFont('helvetica', o.bold ? 'bold' : 'normal').setFontSize(size).setTextColor(o.color ?? '#0F172A');
    const lines = pdf.splitTextToSize(latin(s), W - 2 * M - (o.indent ?? 0)) as string[];
    for (const l of lines) { room(size * 1.45); pdf.text(l, M + (o.indent ?? 0), y + size); y += size * 1.45; }
    y += o.gap ?? 4;
  };
  pdf.setFillColor('#6366F1').rect(M, y, 28, 3, 'F'); y += 12;
  text(d.title, 20, { bold: true }); text(d.subtitle, 9.5, { color: '#64748B', gap: 8 });
  if (d.synthetic) text('Synthetic demonstration data. This is not a real company.', 9.5, { color: '#B45309', gap: 8 });
  for (const b of d.blocks) {
    if (b.t === 'h') { y += b.l === 1 ? 10 : 5; room(50); text(b.x, [14, 11.5, 10.5][b.l - 1]!, { bold: true, gap: 3 }); }
    else if (b.t === 'p') text(b.x, 10, { color: b.muted ? '#64748B' : undefined, gap: 6 });
    else if (b.t === 'ul') { for (const i of b.x) { room(15); pdf.setFillColor('#6366F1').circle(M + 4, y + 7, 1.6, 'F'); text(i, 10, { indent: 14, gap: 2 }); } y += 5; }
    else {
      const w = W - 2 * M; const first = Math.min(0.36, 1.6 / b.head.length); const cw = b.head.map((_, i) => (i === 0 ? w * first : (w * (1 - first)) / Math.max(1, b.head.length - 1)));
      const row = (cells: string[], head: boolean) => {
        pdf.setFont('helvetica', head ? 'bold' : 'normal').setFontSize(8.5);
        const ls = cells.map((c, i) => pdf.splitTextToSize(latin(c), cw[i]! - 8) as string[]);
        const h = Math.max(...ls.map((l) => l.length)) * 11 + 8;
        room(h);
        if (head) pdf.setFillColor('#F1F5F9').rect(M, y, w, h, 'F');
        pdf.setTextColor(head ? '#475569' : '#0F172A');
        let x = M; ls.forEach((l, i) => { l.forEach((s, j) => pdf.text(s, x + 4, y + 12 + j * 11)); x += cw[i]!; });
        y += h; pdf.setDrawColor('#E2E8F0').line(M, y, M + w, y);
      };
      row(b.head, true); b.rows.forEach((r) => row(r, false)); y += 10;
    }
  }
  const n = pdf.getNumberOfPages();
  for (let i = 1; i <= n; i++) { pdf.setPage(i); pdf.setFont('helvetica', 'normal').setFontSize(8).setTextColor('#64748B'); pdf.text(latin(footer(d)), M, H - 24); pdf.text(`${i} / ${n}`, W - M, H - 24, { align: 'right' }); }
  return pdf.output('blob');
}
export async function toDocx(d: ReportDoc): Promise<Blob> {
  const D = await import('docx');
  const line = { style: D.BorderStyle.SINGLE, size: 4, color: 'E2E8F0' };
  const doc = new D.Document({
    creator: BRAND.name, title: d.title, styles: { default: { document: { run: { font: 'Calibri', size: 22 } } } },
    sections: [{
      footers: { default: new D.Footer({ children: [new D.Paragraph({ children: [new D.TextRun({ text: footer(d), size: 16, color: '64748B' })] })] }) },
      children: [
        new D.Paragraph({ text: d.title, heading: D.HeadingLevel.TITLE }), new D.Paragraph({ children: [new D.TextRun({ text: d.subtitle, color: '64748B' })], spacing: { after: 200 } }),
        ...(d.synthetic ? [new D.Paragraph({ children: [new D.TextRun({ text: 'Synthetic demonstration data. This is not a real company.', color: 'B45309', bold: true })] })] : []),
        ...d.blocks.flatMap((b) => b.t === 'h' ? [new D.Paragraph({ text: b.x, heading: [D.HeadingLevel.HEADING_1, D.HeadingLevel.HEADING_2, D.HeadingLevel.HEADING_3][b.l - 1] })]
          : b.t === 'p' ? [new D.Paragraph({ children: [new D.TextRun({ text: b.x, color: b.muted ? '64748B' : undefined })], spacing: { after: 120 } })]
          : b.t === 'ul' ? b.x.map((i) => new D.Paragraph({ text: i, bullet: { level: 0 } }))
          : [new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE }, borders: { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line }, rows: [b.head, ...b.rows].map((r, i) => new D.TableRow({ tableHeader: i === 0, children: r.map((c) => new D.TableCell({ shading: i === 0 ? { fill: 'F1F5F9' } : undefined, margins: { top: 60, bottom: 60, left: 90, right: 90 }, children: [new D.Paragraph({ children: [new D.TextRun({ text: c, bold: i === 0, size: 18 })] })] })) })) }), new D.Paragraph('')]),
      ],
    }],
  });
  return D.Packer.toBlob(doc);
}
export async function toPptx(d: ReportDoc): Promise<Blob> {
  const P = (await import('pptxgenjs')).default;
  const p = new P();
  p.layout = 'LAYOUT_WIDE'; p.title = d.title;
  const cover = p.addSlide(); cover.background = { color: '0B1220' };
  cover.addShape('rect', { x: 0.8, y: 2.3, w: 0.6, h: 0.07, fill: { color: '2DD4BF' } });
  cover.addText(d.title, { x: 0.8, y: 2.5, w: 11.4, h: 1.7, fontSize: 34, bold: true, color: 'FFFFFF', fontFace: 'Calibri', valign: 'top', fit: 'shrink' });
  cover.addText(d.subtitle + (d.synthetic ? '\nSynthetic demonstration data' : ''), { x: 0.8, y: 4.3, w: 11, h: 0.9, fontSize: 15, color: '9FB0C9', valign: 'top' });
  const secs: { title: string; blocks: Block[] }[] = [];
  for (const b of d.blocks) { if (b.t === 'h' && b.l === 1) secs.push({ title: b.x, blocks: [] }); else (secs.at(-1) ?? (secs.push({ title: 'Summary', blocks: [] }), secs[0]!)).blocks.push(b); }
  for (const s of secs) {
    let slide!: ReturnType<typeof p.addSlide>, y = 0;
    const open = (cont = false) => { slide = p.addSlide(); slide.addText(s.title + (cont ? ' (continued)' : ''), { x: 0.6, y: 0.4, w: 12.1, h: 0.7, fontSize: 24, bold: true, color: '0F172A' }); slide.addText(footer(d), { x: 0.6, y: 7, w: 9, h: 0.3, fontSize: 9, color: '64748B' }); y = 1.3; };
    if (!s.blocks.length) continue;
    open();
    const height = (t: string, w = 118) => Math.max(1, Math.ceil(t.length / w)) * 0.3 + 0.08;
    for (const b of s.blocks) {
      if (b.t === 'table') {
        for (let i = 0; i < b.rows.length; i += 9) {
          const part = b.rows.slice(i, i + 9); const h = (part.length + 1) * 0.42;
          if (y > 1.4 && y + h > 6.8) open(true);
          slide.addTable([b.head.map((c) => ({ text: c, options: { bold: true, fill: { color: 'F1F5F9' }, color: '475569' } })), ...part.map((r) => r.map((c) => ({ text: c })))], { x: 0.6, y, w: 12.1, fontSize: 11, color: '0F172A', border: { type: 'solid', pt: 0.5, color: 'E2E8F0' }, valign: 'middle' });
          y += h + 0.25;
        }
      } else for (const x of b.t === 'ul' ? b.x : [b.x]) {
        const h = b.t === 'h' ? 0.45 : height(x);
        if (y + h > 6.8) open(true);
        slide.addText(x, { x: 0.6, y, w: 12.1, h, fontSize: b.t === 'h' ? 16 : 14, bold: b.t === 'h', color: '0F172A', bullet: b.t === 'ul' ? { indent: 14 } : false, valign: 'top', margin: 0 });
        y += h + 0.06;
      }
    }
  }
  return (await p.write({ outputType: 'blob' })) as Blob;
}
export async function exportReport(d: ReportDoc, f: Format, raw?: unknown) {
  const name = `${slug(d.title)}.${f}`;
  if (f === 'md') download(name, toMarkdown(d), 'text/markdown');
  else if (f === 'json') download(name, JSON.stringify(raw ?? d, null, 2), 'application/json');
  else download(name, f === 'pdf' ? await toPdf(d) : f === 'docx' ? await toDocx(d) : await toPptx(d));
  track('report_exported');
}
export const logReport = (wsId: string, d: ReportDoc, href: string) => create('audit', wsId, { action: 'exported', entity: 'report', entityId: href, detail: d.title });

export function decisionReport(d: Decision, a: DecisionAnalysis, ev: Evidence[], board: Assessment | undefined, synthetic: boolean): ReportDoc {
  const n = rulesNarrative(d, a, ev)!;
  const s = d.synthesis?.text;
  const B: Block[] = [];
  const h = (x: string, l: 1 | 2 | 3 = 1) => B.push({ t: 'h', l, x }), p = (x?: string, muted = false) => x && B.push({ t: 'p', x, muted }), ul = (x: string[]) => x.length && B.push({ t: 'ul', x });
  const w = a.winner!;
  h('Executive summary'); p(n.headline); p(n.rationale); p(`Status: ${VERDICT[a.verdict].label}. Decision state: ${d.status}.${d.chosenOptionId ? ` Chosen: ${d.options.find((o) => o.id === d.chosenOptionId)?.name}.` : ''}`);
  if (s) { h('AI interpretation', 2); p(`Written by ${d.synthesis!.model} on ${date(d.synthesis!.at)}. Check before relying on it.`, true); p(s.headline); p(s.rationale); }
  h('Comparison');
  B.push({ t: 'table', head: ['Alternative', 'Score', 'Fits limits', 'Investment', 'NPV', 'Payback'], rows: a.ranked.map((r) => [r.name, r.total.toFixed(1), r.feasible ? 'Yes' : 'No', money(r.fin.investment), r.fin.hasEstimate ? money(r.fin.npv) : 'Not estimated', r.fin.hasEstimate ? (r.fin.payback === null ? 'Not reached' : `${num(r.fin.payback)} mo`) : '–']) });
  p('Score = sum of (criterion weight share x normalized 1-10 rating) x 100, then discounted for risk. NPV uses your value estimates.', true);
  h('Weighted decision matrix');
  B.push({ t: 'table', head: ['Criterion', 'Weight', ...a.ranked.slice(0, 5).map((r) => r.name)], rows: w.contributions.map((c) => [c.label, pct(c.weightShare, 0), ...a.ranked.slice(0, 5).map((r) => num(r.contributions.find((x) => x.key === c.key)?.raw))]) });
  h('Financial analysis'); p(n.finance);
  if (a.scenarios.some((x) => x.base !== x.worst)) B.push({ t: 'table', head: ['NPV by scenario', `Worst (${pct(d.worst, 0)} of value)`, 'Base', `Best (${pct(d.best, 0)} of value)`], rows: a.scenarios.map((x) => [x.name, money(x.worst), money(x.base), money(x.best)]) });
  h('Impact and feasibility'); p(`Customer impact: ${s?.customerImpact || n.customerImpact}`); p(`Engineering: ${n.engineering}`); p(`Strategic alignment: ${n.strategic}`); p(`Opportunity cost: ${n.opportunity}`);
  h('Risks and trade-offs'); ul([...n.tradeoffs, ...(s?.risks ?? [])]);
  h('Why this could be wrong'); ul([...n.whyWrong, ...(s?.whyWrong ?? [])]);
  h('Evidence'); if (ev.length) B.push({ t: 'table', head: ['Id', 'Evidence', 'Direction', 'Source'], rows: evidenceIds(ev).map(({ id, e }) => [id, e.text, e.stance, e.source]) }); else p('No evidence attached.');
  h('Assumptions'); ul(d.assumptions.filter((x) => x.status !== 'rejected').map((x) => `${x.text} (${x.status})`));
  h('Missing information'); ul([...n.missing, ...(s?.missing ?? [])]);
  h('Validation and first version'); ul([...n.validation, ...(s?.validation ?? [])]); h('Proposed MVP', 2); ul(s?.mvp.length ? s.mvp : n.mvp);
  h('Success metrics'); if (d.expected.length) ul(d.expected.map((e) => `${e.metric}: ${num(e.baseline, 3)} to ${num(e.target, 3)}`)); else p('No target set yet.');
  h('30-60-90 day plan'); B.push({ t: 'table', head: ['Period', 'Focus'], rows: n.plan });
  h('What would change this'); ul([...n.changeIf, ...(s?.changeIf ?? [])]);
  if (board) {
    h('Boardroom review'); p(`${board.mode === 'rules' ? 'Rules-based checks' : 'Simulated AI perspectives'}. These are not real stakeholders.`, true); p(board.summary.consensus);
    B.push({ t: 'table', head: ['Perspective', 'Stance', 'Prefers', 'Recommendation'], rows: board.panels.map((x) => [ROLES[x.role].name, x.stance, x.option, x.recommendation]) }); ul(board.summary.disagreements);
  }
  return { title: d.title, subtitle: `Decision report, version ${d.version}, ${date(Date.now())}`, synthetic, blocks: B };
}
