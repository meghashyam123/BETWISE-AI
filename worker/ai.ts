import { AiRequest, buildPrompt, estimateTokens, parseOutput, TASKS } from '../shared/ai';
import { exhaust, neurons, reserve, settle, switchOn, sweep, whoIs, dailyCap } from './budget';
import { Fail, readJson, resetsAt, today, type Env, type UserRow } from './env';

export const MODEL = '@cf/zai-org/glm-4.7-flash';
export const FALLBACK = '@cf/google/gemma-4-26b-a4b-it';
interface Reply { response?: unknown; choices?: { message?: { content?: string | null } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } }

export interface Status { enabled: boolean; reason?: string; model?: string; remaining?: number; cap?: number; resetsAt?: string }
export async function status(e: Env): Promise<Status> {
  const cap = dailyCap(e), base = { cap, resetsAt: resetsAt() };
  if (!e.AI) return { enabled: false, reason: 'Cloud AI is not set up on this site. Calculations and local AI still work.' };
  if (e.AI_ENABLED === 'false') return { ...base, enabled: false, reason: 'Cloud AI is switched off on this site. Calculations and local AI still work.' };
  // Without a counter there is no way to stay inside the free allocation, so AI stays off.
  if (!e.DB) return { enabled: false, reason: 'Cloud AI needs a database to keep track of the free quota, and this site has none. Calculations and local AI still work.' };
  try {
    if (!(await switchOn(e.DB))) return { ...base, enabled: false, reason: 'Cloud AI is paused by the site owner. Calculations and local AI still work.' };
    const r = await e.DB.prepare('SELECT neurons FROM ai_days WHERE day = ?').bind(today()).first<{ neurons: number }>();
    const remaining = Math.max(0, cap - (r?.neurons ?? 0));
    // Smaller than any useful request costs.
    if (remaining < 40) return { ...base, enabled: false, remaining: 0, reason: 'Today’s free cloud AI is used up. It resets at midnight UTC. Calculations and local AI still work.' };
    return { ...base, enabled: true, model: e.AI_MODEL ?? MODEL, remaining };
  } catch { return { enabled: false, reason: 'Cloud AI is not available right now. Calculations and local AI still work.' }; }
}

const isQuota = (x: unknown) => /4006|daily free allocation|neurons/i.test(String((x as Error)?.message ?? x));
const textOf = (r: Reply) => { const v = r.choices?.[0]?.message?.content ?? r.response; return typeof v === 'string' ? v : v ? JSON.stringify(v) : ''; };

export async function ask(e: Env, req: Request, user: UserRow | null, later: (p: Promise<unknown>) => void): Promise<Response> {
  const s = await status(e);
  if (!s.enabled) throw new Fail(s.remaining === 0 ? 429 : 503, s.remaining === 0 ? 'quota' : 'unavailable', s.reason!);
  const p = AiRequest.safeParse(await readJson(req, 64_000));
  if (!p.success) throw new Fail(400, 'invalid', 'The request did not match what this service accepts.');
  const r = p.data, t = TASKS[r.task], db = e.DB!, ai = e.AI!;
  if (r.task === 'board' && !r.roles.length) throw new Fail(400, 'invalid', 'Choose at least one perspective.');
  const { system, user: content } = buildPrompt(r);
  const inTokens = estimateTokens(system + content);
  const { who, newDay } = await whoIs(db, req, user?.id);
  if (newDay) later(sweep(db).catch(() => {}));

  let last: Fail = new Fail(502, 'unavailable', 'The AI service returned an error. Nothing was lost. Try again in a moment.');
  // At most two calls. Each one is booked separately, so a retry can not slip past the limits.
  for (const model of [e.AI_MODEL ?? MODEL, e.AI_FALLBACK_MODEL ?? FALLBACK]) {
    const booking = await reserve(e, db, who, neurons(model, inTokens, t.maxOut)), t0 = Date.now();
    const input = { messages: [{ role: 'system', content: system }, { role: 'user', content }], max_completion_tokens: t.maxOut, temperature: t.kind === 'json' ? 0.2 : 0.4, chat_template_kwargs: { enable_thinking: false }, ...(t.kind === 'json' ? { response_format: { type: 'json_object' } } : {}), ...(r.stream && t.kind === 'text' ? { stream: true, stream_options: { include_usage: true } } : {}) };
    let out: unknown, timer: ReturnType<typeof setTimeout> | undefined;
    try {
      out = await Promise.race([ai.run(model, input), new Promise((_, no) => { timer = setTimeout(() => no(new Fail(504, 'timeout', 'The AI took too long. Try again, or ask for less at once.')), t.timeoutMs); })]);
    } catch (x) {
      if (x instanceof Fail) { later(settle(db, booking, booking.cost, Date.now() - t0, false)); throw x; } // It may still finish and count, so keep the booking.
      await settle(db, booking, 0, Date.now() - t0, false);
      if (isQuota(x)) { await exhaust(e, db); throw new Fail(429, 'quota', 'Today’s free cloud AI is used up. It resets at midnight UTC. Local AI and calculations still work.'); }
      console.error('ai', model, String((x as Error)?.message ?? x).slice(0, 200)); // The provider's message only. Never the prompt.
      continue;
    } finally { clearTimeout(timer ?? null); }
    if (out instanceof ReadableStream) return new Response(meter(out, (used, ok) => later(settle(db, booking, used ? neurons(model, used.in, used.out) : booking.cost, Date.now() - t0, ok))), { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-model': model } });
    const j = out as Reply, raw = textOf(j);
    await settle(db, booking, neurons(model, j.usage?.prompt_tokens ?? inTokens, j.usage?.completion_tokens ?? estimateTokens(raw)), Date.now() - t0, true);
    try {
      return Response.json({ data: parseOutput(r.task, raw), tokens: (j.usage?.prompt_tokens ?? 0) + (j.usage?.completion_tokens ?? 0) }, { headers: { 'x-model': model, 'cache-control': 'no-store' } });
    } catch { last = new Fail(502, 'invalid', 'The AI returned something unusable, so it was discarded. Try again.'); }
  }
  throw last;
}
/** Passes the stream through untouched and reads only the token counts near its end. */
function meter(s: ReadableStream<Uint8Array>, done: (used: { in: number; out: number } | null, ok: boolean) => void) {
  const reader = s.getReader(), dec = new TextDecoder();
  let tail = '', closed = false;
  const end = (ok: boolean) => {
    if (closed) return;
    closed = true;
    const a = [...tail.matchAll(/"prompt_tokens":\s*(\d+)/g)].pop(), b = [...tail.matchAll(/"completion_tokens":\s*(\d+)/g)].pop();
    done(ok && a?.[1] && b?.[1] ? { in: Number(a[1]), out: Number(b[1]) } : null, ok);
  };
  return new ReadableStream<Uint8Array>({
    async pull(c) {
      try {
        const { value, done: d } = await reader.read();
        if (d) { end(true); c.close(); return; }
        tail = (tail + dec.decode(value, { stream: true })).slice(-1500);
        c.enqueue(value);
      } catch (x) { end(false); c.error(x); }
    },
    cancel(x) { end(false); return reader.cancel(x); },
  });
}
