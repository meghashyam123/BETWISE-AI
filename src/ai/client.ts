import { AiRequest, buildPrompt, parseOutput, PROMPT_VERSION, TASKS, type TaskName, MAX_DATA_CHARS } from '@shared/ai';
import type { z } from 'zod';
import { HAS_BACKEND } from '@/config';
import { create, db, getActiveWsId } from '@/db';
import { getPrefs, type AiMode } from '@/lib/prefs';
import * as local from './local';

export type ActualMode = 'cloud' | 'local';
export type AiErrorCode = 'calc-only' | 'consent' | 'local-only' | 'quota' | 'unavailable' | 'invalid' | 'timeout' | 'rate' | 'no-model' | 'offline';
export class AiError extends Error {
  constructor(public code: AiErrorCode, message: string) { super(message); }
}
export interface AiStatus { enabled: boolean; reason?: string; model?: string; remaining?: number; cap?: number; resetsAt?: string; features?: { auth: string[]; share: boolean } }
export interface AiResult<T> { data: T; mode: ActualMode; model: string; ms: number; cached: boolean }

let statusCache: { at: number; value: AiStatus } | null = null;
export async function cloudStatus(force = false): Promise<AiStatus> {
  if (!HAS_BACKEND) return { enabled: false, reason: 'This is a static preview without a server.' };
  if (!force && statusCache && Date.now() - statusCache.at < 60_000) return statusCache.value;
  let value: AiStatus;
  try {
    const r = await fetch('/api/status', { signal: AbortSignal.timeout(5000) });
    if (!r.ok || !r.headers.get('content-type')?.includes('json')) throw new Error();
    value = (await r.json()) as AiStatus;
  } catch {
    value = { enabled: false, reason: navigator.onLine ? 'The cloud service is not reachable. Everything local still works.' : 'You are offline.' };
  }
  statusCache = { at: Date.now(), value };
  return value;
}

/** Decides where a request may run. Throws AiError with a user-facing reason when it may not run at all. */
export async function resolveMode(mode: AiMode, wsLocalOnly: boolean, cloudConsent: boolean): Promise<ActualMode> {
  if (mode === 'calc') throw new AiError('calc-only', 'AI is switched off. You are in calculation-only mode.');
  const localReady = local.isLoaded();
  if (mode === 'local') {
    if (!localReady) throw new AiError('no-model', 'No local model is loaded. Load one in Settings, under AI.');
    return 'local';
  }
  if (wsLocalOnly) {
    if (localReady) return 'local';
    throw new AiError('local-only', 'This workspace is set to local-only, so nothing is sent to cloud AI.');
  }
  const s = await cloudStatus();
  if (s.enabled) {
    if (!cloudConsent) throw new AiError('consent', 'Cloud AI needs your permission first.');
    return 'cloud';
  }
  if (mode === 'auto' && localReady) return 'local';
  throw new AiError(s.remaining === 0 ? 'quota' : 'unavailable', s.reason ?? 'Cloud AI is not available right now.');
}

type Output<K extends TaskName> = (typeof TASKS)[K]['schema'] extends z.ZodType<infer O> ? O : string;
export interface RunOptions { data?: string; ask?: string; roles?: AiRequest['roles']; onToken?: (textSoFar: string) => void; signal?: AbortSignal; fresh?: boolean; mode?: AiMode }
const inflight = new Map<string, Promise<AiResult<unknown>>>();

export async function runAi<K extends TaskName>(task: K, o: RunOptions = {}): Promise<AiResult<Output<K>>> {
  const wsId = getActiveWsId();
  const ws = wsId ? await db.workspaces.get(wsId) : null;
  const prefs = getPrefs();
  const mode = await resolveMode(o.mode ?? prefs.aiMode, ws?.localOnly ?? false, prefs.cloudConsent);
  const req = AiRequest.parse({ task, ask: (o.ask ?? '').slice(0, 1500), data: (o.data ?? '').slice(0, MAX_DATA_CHARS), roles: o.roles ?? [], stream: !!o.onToken });
  const key = await sha(`${PROMPT_VERSION}|${mode}|${mode === 'local' ? local.loadedModel() : ''}|${JSON.stringify({ ...req, stream: false })}`);
  if (!o.fresh) {
    const hit = await db.aiCache.get(key);
    if (hit && Date.now() - hit.at < 7 * 864e5) {
      const v = hit.value as AiResult<Output<K>>;
      if (typeof v.data === 'string') o.onToken?.(v.data);
      return { ...v, cached: true };
    }
    const pending = inflight.get(key);
    if (pending) return pending as Promise<AiResult<Output<K>>>;
  }
  const work = (async () => {
    const t0 = performance.now();
    const log = (ok: boolean, error?: string, tokens?: number) =>
      wsId ? create('usage', wsId, { kind: 'ai', name: task, day: new Date().toISOString().slice(0, 10), mode, ms: Math.round(performance.now() - t0), ok, error, tokens, promptVersion: PROMPT_VERSION }).catch(() => {}) : undefined;
    try {
      const r = mode === 'cloud' ? await callCloud(req, o) : await callLocal(req, o);
      const result = { data: r.data, mode, model: r.model, ms: Math.round(performance.now() - t0), cached: false };
      await log(true, undefined, r.tokens);
      await db.aiCache.put({ key, at: Date.now(), value: result });
      return result;
    } catch (e) {
      const err = e instanceof AiError ? e : new AiError('unavailable', 'The AI request failed. Your work is safe, and calculations still run.');
      await log(false, err.code);
      throw err;
    }
  })();
  inflight.set(key, work);
  try {
    return (await work) as AiResult<Output<K>>;
  } finally {
    inflight.delete(key);
  }
}

async function callLocal(req: AiRequest, o: RunOptions) {
  // Small models have a 4k context, so keep the data short.
  const p = buildPrompt({ ...req, data: req.data.slice(0, 5500) });
  const raw = await local.generate(p, req.task, o.onToken);
  try {
    return { data: parseOutput(req.task, raw), model: local.loadedModel()!, tokens: undefined };
  } catch {
    throw new AiError('invalid', 'The local model returned something unusable. Small models sometimes do. Try again or use a larger one.');
  }
}

async function callCloud(req: AiRequest, o: RunOptions) {
  const timeout = AbortSignal.timeout(TASKS[req.task].timeoutMs + 5000);
  let res: Response;
  try {
    res = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json', 'x-betwise': '1' }, body: JSON.stringify(req), signal: o.signal ? AbortSignal.any([o.signal, timeout]) : timeout });
  } catch {
    throw new AiError(timeout.aborted ? 'timeout' : 'offline', timeout.aborted ? 'The AI took too long. Try again.' : 'Could not reach the cloud service.');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { code?: AiErrorCode; message?: string };
    statusCache = null;
    throw new AiError(body.code ?? (res.status === 429 ? 'rate' : 'unavailable'), body.message ?? 'Cloud AI is not available right now.');
  }
  const model = res.headers.get('x-model') ?? 'workers-ai';
  if (res.headers.get('content-type')?.includes('event-stream')) {
    const text = await readSse(res.body!, o.onToken);
    try { return { data: parseOutput(req.task, text), model, tokens: undefined }; } catch { throw new AiError('invalid', 'The AI returned an empty answer. Try again.'); }
  }
  const j = (await res.json()) as { data: unknown; tokens?: number };
  return { data: j.data, model, tokens: j.tokens };
}

export async function readSse(body: ReadableStream<Uint8Array>, onToken?: (t: string) => void): Promise<string> {
  const reader = body.pipeThrough(new TextDecoderStream() as unknown as ReadableWritablePair<string, Uint8Array>).getReader();
  let buf = '';
  let text = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    const lines = buf.split('\n');
    buf = lines.pop()!;
    for (const l of lines) {
      if (!l.startsWith('data:')) continue;
      const d = l.slice(5).trim();
      if (!d || d === '[DONE]') continue;
      try {
        const j = JSON.parse(d) as { response?: string; choices?: { delta?: { content?: string | null } }[] };
        text += j.response ?? j.choices?.[0]?.delta?.content ?? '';
        onToken?.(text.replace(/<think>[\s\S]*?(<\/think>|$)/g, ''));
      } catch { /* partial keep-alive line */ }
    }
  }
  return text;
}
async function sha(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
