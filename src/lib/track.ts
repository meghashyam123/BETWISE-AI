import type { EventName } from '@shared/events';
import { HAS_BACKEND } from '@/config';
import { create, db, getActiveWsId } from '@/db';
import { getPrefs } from './prefs';

/** Local row for the user's own statistics, plus an anonymous counter (event name only) when analytics are on. */
export function track(name: EventName) {
  const wsId = getActiveWsId();
  if (wsId) void create('usage', wsId, { kind: 'event', name, day: new Date().toISOString().slice(0, 10) }).catch(() => {});
  void (async () => {
    const ws = wsId ? await db.workspaces.get(wsId).catch(() => null) : null;
    // Demo activity must not inflate platform numbers.
    if (!HAS_BACKEND || !getPrefs().analytics || ws?.kind === 'demo' || navigator.doNotTrack === '1' || import.meta.env.MODE === 'test') return;
    navigator.sendBeacon?.('/api/events', new Blob([JSON.stringify({ name })], { type: 'application/json' }));
  })();
}
/** First-session activation: counted once per browser profile. */
export function trackOnce(name: EventName) {
  const k = `betwise.once.${name}`;
  if (localStorage.getItem(k)) return;
  localStorage.setItem(k, String(Date.now()));
  track(name);
}
