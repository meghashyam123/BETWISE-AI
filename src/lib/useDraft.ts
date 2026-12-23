import { useCallback, useEffect, useRef, useState } from 'react';
import { update, useRow, type TableName, type Tables } from '@/db';

/** Instant local edits with a debounced write. Pending edits flush on unmount and when the tab is hidden. */
export function useDraft<K extends TableName>(name: K, id: string | undefined) {
  const row = useRow(name, id);
  const [draft, setDraft] = useState<Tables[K] | null | undefined>(undefined);
  const [state, setState] = useState<'saved' | 'saving'>('saved');
  const pending = useRef<Partial<Tables[K]>>({});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const idRef = useRef(id);
  idRef.current = id;
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const p = pending.current;
    if (!Object.keys(p).length || !idRef.current) return;
    pending.current = {};
    await update(name, idRef.current, p);
    if (!Object.keys(pending.current).length) setState('saved');
  }, [name]);
  useEffect(() => { if (row !== undefined) setDraft(row ? { ...row, ...pending.current } : row); }, [row]);
  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') void flush(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', flush);
    return () => { document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', flush); void flush(); };
  }, [flush]);
  const patch = useCallback((p: Partial<Tables[K]> | ((d: Tables[K]) => Partial<Tables[K]>)) => {
    setDraft((d) => {
      if (!d) return d;
      const x = typeof p === 'function' ? p(d) : p;
      Object.assign(pending.current, x);
      return { ...d, ...x };
    });
    setState('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 300);
  }, [flush]);
  return { row: draft, patch, state, flush };
}
