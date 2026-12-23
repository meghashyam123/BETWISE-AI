import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { Fail, needDb, same, sha, token, type App, type Env, type UserRow } from './env';

interface Provider { id: string; secret: string; authorize: string; token: string; scope: string; profile(access: string): Promise<{ id: string; name: string; email: string; verified: boolean }> }
const get = async (url: string, access: string) => {
  const r = await fetch(url, { headers: { authorization: `Bearer ${access}`, accept: 'application/json', 'user-agent': 'betwise' }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`profile ${r.status}`);
  return (await r.json()) as Record<string, unknown>;
};
const s = (v: unknown) => (typeof v === 'string' ? v : '').slice(0, 200);

export function providers(e: Env): Record<string, Provider> {
  const all: Record<string, Provider | null> = {
    google: e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET ? { id: e.GOOGLE_CLIENT_ID, secret: e.GOOGLE_CLIENT_SECRET, authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', scope: 'openid email profile', profile: async (a) => { const u = await get('https://openidconnect.googleapis.com/v1/userinfo', a); return { id: s(u.sub), name: s(u.name), email: s(u.email), verified: u.email_verified === true }; } } : null,
    // Microsoft does not promise that the address belongs to the person, so it never counts as verified.
    microsoft: e.MICROSOFT_CLIENT_ID && e.MICROSOFT_CLIENT_SECRET ? { id: e.MICROSOFT_CLIENT_ID, secret: e.MICROSOFT_CLIENT_SECRET, authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token', scope: 'openid email profile', profile: async (a) => { const u = await get('https://graph.microsoft.com/oidc/userinfo', a); return { id: s(u.sub), name: s(u.name), email: s(u.email), verified: false }; } } : null,
    github: e.GITHUB_CLIENT_ID && e.GITHUB_CLIENT_SECRET ? { id: e.GITHUB_CLIENT_ID, secret: e.GITHUB_CLIENT_SECRET, authorize: 'https://github.com/login/oauth/authorize', token: 'https://github.com/login/oauth/access_token', scope: 'read:user user:email', profile: async (a) => { const [u, m] = await Promise.all([get('https://api.github.com/user', a), get('https://api.github.com/user/emails', a) as unknown as Promise<{ email: string; primary: boolean; verified: boolean }[]>]); const p = m.find((x) => x.primary); return { id: String(u.id ?? ''), name: s(u.name) || s(u.login), email: s(p?.email), verified: !!p?.verified }; } } : null,
  };
  return Object.fromEntries(Object.entries(all).filter((x): x is [string, Provider] => !!x[1]));
}
export const SESSION = '__Host-betwise', FLOW = '__Host-betwise-flow';
const COOKIE = { path: '/', secure: true, httpOnly: true, sameSite: 'Lax' } as const;
const DAYS = 30;
const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const back = (c: Context<App>, p: string) => `${new URL(c.req.url).origin}/api/auth/${p}/callback`;

export async function currentUser(e: Env, cookie: string | undefined): Promise<UserRow | null> {
  if (!e.DB || !cookie) return null;
  return e.DB.prepare('SELECT u.id, u.provider, u.name, u.email, u.email_verified FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id_hash = ? AND s.expires_at > ?').bind(await sha(cookie), Date.now()).first<UserRow>();
}
export const isAdmin = (e: Env, u: UserRow | null) => !!u && !!u.email_verified && (e.ADMIN_EMAILS ?? '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean).includes(u.email.toLowerCase());
export async function requireAdmin(e: Env, u: UserRow | null, given: string | undefined) {
  if (isAdmin(e, u)) return;
  if (e.ADMIN_TOKEN && e.ADMIN_TOKEN.length >= 24 && given && (await same(given, e.ADMIN_TOKEN))) return;
  throw new Fail(403, 'forbidden', e.ADMIN_TOKEN && e.ADMIN_TOKEN.length < 24 ? 'The ADMIN_TOKEN secret must have at least 24 characters.' : 'That is not an administrator token or account.');
}
export async function begin(c: Context<App>, name: string) {
  needDb(c.env);
  const p = providers(c.env)[name];
  if (!p) throw new Fail(404, 'unavailable', 'That sign-in is not set up on this site.');
  const state = token(), verifier = token(48);
  setCookie(c, FLOW, `${name}.${state}.${verifier}`, { ...COOKIE, maxAge: 600 });
  const u = new URL(p.authorize);
  u.search = new URLSearchParams({ client_id: p.id, redirect_uri: back(c, name), response_type: 'code', scope: p.scope, state, code_challenge: b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))), code_challenge_method: 'S256' }).toString();
  return c.redirect(u.toString());
}
export async function finish(c: Context<App>, name: string) {
  const db = needDb(c.env), p = providers(c.env)[name], [n, state, verifier] = (getCookie(c, FLOW) ?? '').split('.');
  deleteCookie(c, FLOW, COOKIE);
  const code = c.req.query('code');
  if (!p || n !== name || !state || !verifier || !code || !(await same(state, c.req.query('state') ?? ''))) return c.redirect('/sign-in?error=state');
  try {
    const r = await fetch(p.token, { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', client_id: p.id, client_secret: p.secret, code, redirect_uri: back(c, name), code_verifier: verifier }), signal: AbortSignal.timeout(10000) });
    const access = ((await r.json()) as { access_token?: string }).access_token;
    if (!r.ok || !access) throw new Error(`token ${r.status}`);
    const u = await p.profile(access); // The provider's token is used once here and not kept.
    if (!u.id) throw new Error('no id');
    await db.prepare('INSERT INTO users (id, provider, provider_id, name, email, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (provider, provider_id) DO UPDATE SET name = excluded.name, email = excluded.email, email_verified = excluded.email_verified').bind(crypto.randomUUID(), name, u.id, u.name || 'Someone', u.email, u.verified ? 1 : 0, Date.now()).run();
    const row = (await db.prepare('SELECT id FROM users WHERE provider = ? AND provider_id = ?').bind(name, u.id).first<{ id: string }>())!;
    const session = token();
    await db.prepare('INSERT INTO sessions (id_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha(session), row.id, Date.now() + DAYS * 864e5).run();
    setCookie(c, SESSION, session, { ...COOKIE, maxAge: DAYS * 86400 });
    return c.redirect('/app/settings?tab=account');
  } catch (x) { console.error('auth', name, (x as Error).message); return c.redirect('/sign-in?error=provider'); }
}
export async function signOut(c: Context<App>) {
  const k = getCookie(c, SESSION);
  if (k && c.env.DB) await c.env.DB.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(await sha(k)).run();
  deleteCookie(c, SESSION, COOKIE);
}
