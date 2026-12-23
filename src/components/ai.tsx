import { Cloud, Cpu, Calculator, Sparkles, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router';
import type { TaskName } from '@shared/ai';
import { AiError, cloudStatus, runAi, type AiResult, type AiStatus, type RunOptions } from '@/ai/client';
import * as local from '@/ai/local';
import { getPrefs, setPrefs, usePrefs, type AiMode } from '@/lib/prefs';
import { track } from '@/lib/track';
import { useWorkspace } from '@/db';
import { Badge, Button, IconButton, Menu, Modal, Tip } from './ui';

export const MODE_LABEL: Record<AiMode, string> = { auto: 'Automatic', cloud: 'Free Cloud AI', local: 'Local AI', calc: 'Calculation only' };
export function useAiStatus() {
  const prefs = usePrefs();
  const ws = useWorkspace();
  const [status, set] = useState<AiStatus | null>(null);
  const [loaded, setLoaded] = useState(local.isLoaded());
  useEffect(() => { let on = true; void cloudStatus().then((s) => on && set(s)); return () => { on = false; }; }, [prefs.aiMode]);
  useEffect(() => local.onLocalChange(() => setLoaded(local.isLoaded())), []);
  const active: 'cloud' | 'local' | 'calc' = prefs.aiMode === 'calc' ? 'calc' : prefs.aiMode === 'local' ? (loaded ? 'local' : 'calc') : ws?.localOnly ? (loaded ? 'local' : 'calc') : status?.enabled ? 'cloud' : prefs.aiMode === 'auto' && loaded ? 'local' : 'calc';
  return { active, status, loaded, mode: prefs.aiMode, localOnly: !!ws?.localOnly };
}
export function AiModeButton() {
  const s = useAiStatus();
  const nav = useNavigate();
  const I = { cloud: Cloud, local: Cpu, calc: Calculator }[s.active];
  const label = { cloud: 'Cloud AI', local: 'Local AI', calc: 'Calculation only' }[s.active];
  return (
    <Menu
      trigger={<Button size="sm" variant="outline" aria-label={`Processing mode: ${label}. Change`}><I /><span className="hidden md:inline">{label}</span></Button>}
      items={[
        ...(['auto', 'cloud', 'local', 'calc'] as const).map((m) => ({ label: MODE_LABEL[m], checked: s.mode === m, disabled: m === 'cloud' && s.status && !s.status.enabled ? (s.status.reason ?? 'Not available') : m === 'cloud' && s.localOnly ? 'This workspace is local-only' : undefined, onSelect: () => { setPrefs({ aiMode: m }); if (m === 'local' && !local.isLoaded()) { toast('Pick a local model to download first.'); nav('/app/settings?tab=ai'); } } })),
        { label: '', separator: true },
        { label: 'AI settings', onSelect: () => nav('/app/settings?tab=ai') },
      ]}
    />
  );
}

const pending: { resolve?: (ok: boolean) => void; open?: (v: boolean) => void } = {};
/** Mounted once in the shell. Asks before anything is sent to the cloud for the first time. */
export function ConsentHost() {
  const [open, set] = useState(false);
  useEffect(() => { pending.open = set; return () => { pending.open = undefined; }; }, []);
  const done = (ok: boolean) => { set(false); pending.resolve?.(ok); pending.resolve = undefined; };
  return (
    <Modal open={open} onOpenChange={(o) => !o && done(false)} title="Send this to cloud AI?" description="Cloud AI runs on Cloudflare Workers AI, inside its free daily limit."
      footer={<><Button onClick={() => done(false)}>Not now</Button><Button variant="primary" onClick={() => { setPrefs({ cloudConsent: true }); done(true); }}>Allow cloud AI</Button></>}>
      <ul className="list-disc space-y-2 pl-5 text-sm">
        <li>The text needed for each request leaves your browser: the decision, attached evidence or selected feedback.</li>
        <li>This app’s server passes it to the model and does not store or log it.</li>
        <li>Nothing is sent until you press an AI button, and you can withdraw permission in Settings.</li>
        <li>For confidential work, mark the workspace local-only, or use a local model.</li>
      </ul>
    </Modal>
  );
}
export const askConsent = () => new Promise<boolean>((resolve) => { if (!pending.open) return resolve(false); pending.resolve = resolve; pending.open(true); });

/** Runs a task, handling consent and errors in one place. Returns null when it did not run. */
export function useAi() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const run = useCallback(async <K extends TaskName>(task: K, o: RunOptions = {}) => {
    type R = Awaited<ReturnType<typeof runAi<K>>>;
    setBusy(true); setError(null);
    try {
      try { return (await runAi(task, o)) as R; } catch (e) {
        if (e instanceof AiError && e.code === 'consent') { if (await askConsent()) return (await runAi(task, o)) as R; return null; }
        throw e;
      }
    } catch (e) {
      const err = e instanceof AiError ? e : new AiError('unavailable', 'The AI request failed.');
      if (alive.current) setError(err);
      return null;
    } finally { if (alive.current) setBusy(false); }
  }, []);
  return { run, busy, error, clear: () => setError(null) };
}
export function AiFallback({ error, rules }: { error: AiError | null; rules?: string }) {
  const nav = useNavigate();
  if (!error) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl bg-muted px-4 py-3 text-[13px]">
      <Sparkles aria-hidden className="size-4 text-ink-2" />
      <p className="min-w-[200px] flex-1">{error.message} {rules}</p>
      {error.code !== 'invalid' && error.code !== 'timeout' && <Button size="sm" onClick={() => nav('/app/settings?tab=ai')}>AI options</Button>}
    </div>
  );
}
export function RunMeta({ r }: { r: Pick<AiResult<unknown>, 'mode' | 'model'> & { cached?: boolean; ms?: number } }) {
  return <Tip text={`Model: ${r.model}${r.ms ? `, ${(r.ms / 1000).toFixed(1)} s` : ''}${r.cached ? ', reused from this browser' : ''}`}><Badge tone="accent" tabIndex={0}>{r.mode === 'cloud' ? <Cloud /> : <Cpu />}{r.mode === 'cloud' ? 'Cloud AI' : 'Local AI'}</Badge></Tip>;
}
export function Rate({ what }: { what: string }) {
  const [v, set] = useState<1 | -1 | null>(null);
  const ws = useWorkspace();
  const go = async (x: 1 | -1) => {
    set(x);
    const { create } = await import('@/db');
    if (ws) await create('usage', ws.id, { kind: 'event', name: `rating_${x === 1 ? 'up' : 'down'}`, day: new Date().toISOString().slice(0, 10), mode: what });
    track('ai_feedback_submitted');
  };
  return <span className="inline-flex items-center gap-0.5"><IconButton label="Useful" aria-pressed={v === 1} onClick={() => go(1)} className={v === 1 ? 'text-ok' : ''}><ThumbsUp /></IconButton><IconButton label="Not useful" aria-pressed={v === -1} onClick={() => go(-1)} className={v === -1 ? 'text-bad' : ''}><ThumbsDown /></IconButton></span>;
}
export const aiPreferred = () => getPrefs().aiMode !== 'calc';
