export interface Env {
  DB?: D1Database;
  AI?: { run(model: string, input: unknown): Promise<unknown> };
  /** "false" stops cloud AI at deploy level. The founder dashboard has a second switch. */
  AI_ENABLED?: string;
  AI_MODEL?: string;
  AI_FALLBACK_MODEL?: string;
  AI_DAILY_NEURONS?: string;
  AI_PERSON_NEURONS?: string;
  ADMIN_TOKEN?: string;
  ADMIN_EMAILS?: string;
  GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string;
  MICROSOFT_CLIENT_ID?: string; MICROSOFT_CLIENT_SECRET?: string;
  GITHUB_CLIENT_ID?: string; GITHUB_CLIENT_SECRET?: string;
}
export interface UserRow { id: string; provider: string; name: string; email: string; email_verified: number }
export type App = { Bindings: Env; Variables: { user: UserRow | null } };

/** An error whose message is safe to show to the person. */
export class Fail extends Error {
  constructor(public status: 400 | 401 | 403 | 404 | 409 | 413 | 429 | 502 | 503 | 504, public code: string, message: string) { super(message); }
}
export const today = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
export const resetsAt = (t = Date.now()) => new Date(Date.parse(`${today(t)}T00:00:00Z`) + 864e5).toISOString();
export const needDb = (e: Env) => { if (!e.DB) throw new Fail(503, 'unavailable', 'This site has no cloud database set up.'); return e.DB; };
export const token = (bytes = 32) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function sha(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
/** Compares digests, so neither the length nor the position of a mismatch shows in the timing. */
export async function same(a: string, b: string) {
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}
/** Reads JSON with a hard size limit, before parsing it. */
export async function readJson(req: Request, max: number): Promise<unknown> {
  if (Number(req.headers.get('content-length') ?? 0) > max) throw new Fail(413, 'invalid', 'That is too large.');
  const b = await req.arrayBuffer();
  if (b.byteLength > max) throw new Fail(413, 'invalid', 'That is too large.');
  try { return JSON.parse(new TextDecoder().decode(b)); } catch { throw new Fail(400, 'invalid', 'The request was not valid JSON.'); }
}
/** Per-isolate limiter for cheap endpoints. It costs no database writes, and is a first line only. */
const hits = new Map<string, { m: number; n: number }>();
export function throttle(key: string, perMinute: number) {
  const m = Math.floor(Date.now() / 60000);
  if (hits.size > 5000) for (const [k, v] of hits) if (v.m !== m) hits.delete(k);
  const h = hits.get(key);
  if (!h || h.m !== m) { hits.set(key, { m, n: 1 }); return; }
  if (++h.n > perMinute) throw new Fail(429, 'rate', 'Too many requests. Wait a minute and try again.');
}
export const address = (req: Request) => {
  const ip = req.headers.get('cf-connecting-ip') ?? 'local';
  return ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip; // One IPv6 customer usually holds a whole /64.
};
