import { useSyncExternalStore } from 'react';
export type AiMode = 'auto' | 'cloud' | 'local' | 'calc';
export interface Prefs { theme: 'light' | 'dark' | 'system'; aiMode: AiMode; cloudConsent: boolean; analytics: boolean; collapsed: string[]; sidebar: boolean }
const DEF: Prefs = { theme: 'light', aiMode: 'auto', cloudConsent: false, analytics: true, collapsed: [], sidebar: true };
const KEY = 'betwise.prefs';
let cache: Prefs | null = null;
const subs = new Set<() => void>();
const ls = () => (typeof localStorage === 'undefined' ? null : localStorage);
export function getPrefs(): Prefs {
  if (cache) return cache;
  try { cache = { ...DEF, ...JSON.parse(ls()?.getItem(KEY) ?? '{}') }; } catch { cache = { ...DEF }; }
  return cache!;
}
export function setPrefs(p: Partial<Prefs>) {
  cache = { ...getPrefs(), ...p };
  try {
    ls()?.setItem(KEY, JSON.stringify(cache));
    if (p.theme) ls()?.setItem('betwise.theme', p.theme);
  } catch { /* storage blocked: keep the preference for this visit */ }
  if (p.theme) applyTheme(p.theme);
  subs.forEach((f) => f());
}
export function applyTheme(t: Prefs['theme']) {
  document.documentElement.classList.toggle('dark', t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches));
}
export const usePrefs = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, getPrefs, () => DEF);
