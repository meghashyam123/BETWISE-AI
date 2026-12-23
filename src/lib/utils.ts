import { HAS_BACKEND } from '@/config';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
export const cn = (...c: ClassValue[]) => twMerge(clsx(c));

let currency = 'USD';
let timezone: string | undefined;
export const setLocale = (c: string, tz?: string) => { currency = c; timezone = tz; };
export const getCurrency = () => currency;
/**
 * Public pages are built on one machine and opened on another, so they always use one format. Otherwise the saved
 * HTML and the browser disagree, for example "$1.1L" from a computer set to India and "$105K" in the visitor's browser.
 * The workspace is never prerendered, so it follows the browser.
 */
const isPublic = () => typeof location === 'undefined' || !/^\/app(\/|$)/.test(location.pathname);
const locale = () => (isPublic() ? 'en-US' : undefined);
const nf = new Map<string, Intl.NumberFormat>();
const fmt = (k: string, o: Intl.NumberFormatOptions) => { const l = locale(), key = `${l}|${k}`; let f = nf.get(key); if (!f) nf.set(key, (f = new Intl.NumberFormat(l, o))); return f; };
export function money(n: number | null | undefined, compact = Math.abs(n ?? 0) >= 10000) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–';
  const small = Math.abs(n) > 0 && Math.abs(n) < 1;
  return fmt(`m${currency}${compact}${small}`, { style: 'currency', currency, notation: compact ? 'compact' : 'standard', maximumFractionDigits: small ? 4 : compact ? 1 : Math.abs(n) < 100 ? 2 : 0, minimumFractionDigits: 0 }).format(n);
}
export function num(n: number | null | undefined, d = 1) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–';
  return fmt(`n${d}`, { maximumFractionDigits: d }).format(n);
}
/** A measured value: small numbers keep the digits that distinguish them. */
export const showVal = (n: number | null | undefined) => num(n, n && Math.abs(n) < 1 ? 3 : 1);
export const pct = (n: number | null | undefined, d = 1) => (n === null || n === undefined || !Number.isFinite(n) ? '–' : fmt(`p${d}`, { style: 'percent', maximumFractionDigits: d }).format(n));
export const date = (t: number, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) => new Intl.DateTimeFormat(locale(), { ...o, timeZone: timezone }).format(t);
export const isoDay = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const fromDay = (s: string) => new Date(`${s}T12:00:00`).getTime();
export function ago(t: number) {
  const s = (Date.now() - t) / 1000;
  const r = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  if (s < 60) return 'just now';
  if (s < 3600) return r.format(-Math.round(s / 60), 'minute');
  if (s < 86400) return r.format(-Math.round(s / 3600), 'hour');
  if (s < 86400 * 30) return r.format(-Math.round(s / 86400), 'day');
  return date(t);
}
export const plural = (n: number, w: string, p = `${w}s`) => `${num(n, 0)} ${n === 1 ? w : p}`;
export function download(name: string, data: BlobPart, type = 'text/plain') {
  // Hosted previews block normal downloads and offer their own save call instead.
  const host = (globalThis as { claude?: { use(n: string): Promise<{ save(f: { filename: string; data: Blob }): Promise<unknown> } | null> } }).claude;
  if (!HAS_BACKEND && host) { void host.use('downloads').then((d) => d?.save({ filename: name, data: data instanceof Blob ? data : new Blob([data], { type }) })).catch(() => {}); return; }
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'untitled';
/** Quotes cells and defuses spreadsheet formulas. */
export const csvCell = (v: unknown) => { let s = v === null || v === undefined ? '' : String(v); if (/^[=+@\t\r]|^-(?!\d+(\.\d+)?$)/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCsv = (head: string[], rows: unknown[][]) => [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
