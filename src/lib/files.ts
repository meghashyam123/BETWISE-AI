export const MAX_FILE = 15 * 1024 * 1024;
export const MAX_ROWS = 20000;
export interface Extracted { kind: 'table' | 'text'; text: string; rows?: Record<string, string>[]; columns?: string[]; truncated?: boolean }
const ext = (n: string) => n.toLowerCase().split('.').pop() ?? '';

/** Reads files entirely in the browser. Content is treated as untrusted text. */
export async function extractFile(file: File): Promise<Extracted> {
  if (file.size === 0) throw new Error(`${file.name} is empty.`);
  if (file.size > MAX_FILE) throw new Error(`${file.name} is over the 15 MB limit.`);
  const e = ext(file.name);
  if (['csv', 'tsv'].includes(e)) return table(await parseCsv(await file.text(), e === 'tsv' ? '\t' : undefined));
  if (e === 'xlsx') return table(await readXlsx(file));
  if (e === 'json') return readJson(await file.text(), file.name);
  if (e === 'pdf') return { kind: 'text', text: await readPdf(file) };
  if (['txt', 'md', 'vtt', 'srt'].includes(e)) return { kind: 'text', text: await file.text() };
  if (e === 'xls') throw new Error('Old .xls files are not supported. Save it as .xlsx or .csv first.');
  throw new Error(`.${e} files are not supported. Use CSV, XLSX, PDF, JSON or text.`);
}
export async function parseCsv(text: string, delimiter?: string) {
  const P = (await import('papaparse')).default;
  const r = P.parse<Record<string, string>>(text.replace(/^\uFEFF/, ''), { header: true, skipEmptyLines: 'greedy', delimiter, transformHeader: (h, i) => h.trim() || `Column ${i + 1}` });
  if (!r.data.length || !r.meta.fields?.length) throw new Error('No rows were found. The first row should hold column names.');
  return r.data;
}
function table(rows: Record<string, string>[]): Extracted {
  const columns = [...new Set(rows.slice(0, 50).flatMap((r) => Object.keys(r)))].filter((c) => c !== '__parsed_extra');
  return { kind: 'table', rows: rows.slice(0, MAX_ROWS), columns, truncated: rows.length > MAX_ROWS, text: rows.slice(0, 200).map((r) => columns.map((c) => `${c}: ${r[c] ?? ''}`).join('; ')).join('\n') };
}
async function readXlsx(file: File) {
  const X = (await import('exceljs')).default;
  const wb = new X.Workbook();
  try { await wb.xlsx.load(await file.arrayBuffer()); } catch { throw new Error(`${file.name} is not a readable Excel file.`); }
  const ws = wb.worksheets.find((w) => w.actualRowCount > 1);
  if (!ws) throw new Error('No sheet with data was found.');
  const cell = (v: unknown): string => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : typeof v === 'object' ? ('text' in v ? String(v.text) : 'result' in v ? cell(v.result) : 'richText' in v ? (v.richText as { text: string }[]).map((t) => t.text).join('') : '') : String(v));
  const head: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => { head[i] = cell(c.value).trim() || `Column ${i}`; });
  const rows: Record<string, string>[] = [];
  ws.eachRow((r, n) => { if (n === 1 || rows.length > MAX_ROWS) return; const o: Record<string, string> = {}; head.forEach((h, i) => (o[h] = cell(r.getCell(i).value))); if (Object.values(o).some(Boolean)) rows.push(o); });
  if (!rows.length) throw new Error('The sheet has column names but no rows.');
  return rows;
}
function readJson(text: string, name: string): Extracted {
  let j: unknown;
  try { j = JSON.parse(text); } catch { throw new Error(`${name} is not valid JSON.`); }
  const arr = Array.isArray(j) ? j : Object.values(j as object).find(Array.isArray);
  if (arr?.length && typeof arr[0] === 'object') return table((arr as object[]).map((o) => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, typeof v === 'object' && v ? JSON.stringify(v) : String(v ?? '')]))));
  if (arr?.length) return table((arr as unknown[]).map((x) => ({ text: String(x) })));
  return { kind: 'text', text: JSON.stringify(j, null, 2) };
}
async function readPdf(file: File) {
  const pdf = await import('pdfjs-dist');
  pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  let doc;
  try { doc = await pdf.getDocument({ data: await file.arrayBuffer() }).promise; } catch { throw new Error(`${file.name} could not be opened. It may be damaged or password-protected.`); }
  const out: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, 150); i++) {
    const c = await (await doc.getPage(i)).getTextContent();
    out.push(c.items.map((x) => ('str' in x ? x.str + (x.hasEOL ? '\n' : '') : '')).join(''));
  }
  const text = out.join('\n\n').trim();
  if (!text) throw new Error(`${file.name} has no selectable text. It may be a scan.`);
  return text;
}
/** Splits a transcript or notes into one item per paragraph or speaker turn. */
export const splitText = (t: string) => {
  const parts = /\n\s*\n/.test(t) ? t.split(/\n\s*\n/) : t.split(/\n+/);
  return parts.map((p) => p.replace(/^\d{1,2}:\d{2}(:\d{2})?([.,]\d+)?\s*(-->.*)?$/gm, '').replace(/\s+/g, ' ').trim()).filter((p) => p.split(' ').length >= 3);
};
