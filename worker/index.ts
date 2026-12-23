import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { z } from 'zod';
import { EVENTS } from '../shared/events';
import { ask, status } from './ai';
import { begin, currentUser, finish, isAdmin, providers, requireAdmin, SESSION, signOut } from './auth';
import { dailyCap, switchOn } from './budget';
import { address, Fail, needDb, readJson, resetsAt, sha, throttle, today, token, type App } from './env';

const app = new Hono<App>().basePath('/api');

app.use(async (c, next) => {
  const m = c.req.method, origin = c.req.header('origin');
  if (m !== 'GET' && m !== 'HEAD') {
    // A browser always sends Origin on cross-site writes, and other sites can not add the custom header without a preflight that this API never answers.
    if (origin && origin !== new URL(c.req.url).origin) throw new Fail(403, 'forbidden', 'Requests from other sites are not accepted.');
    if (c.req.path !== '/api/events' && c.req.header('x-betwise') !== '1') throw new Fail(403, 'forbidden', 'This request did not come from the app.');
  }
  throttle(`all:${address(c.req.raw)}`, 120);
  c.set('user', await currentUser(c.env, getCookie(c, SESSION)).catch(() => null));
  await next();
  c.header('x-content-type-options', 'nosniff');
  c.header('referrer-policy', 'no-referrer');
  c.header('content-security-policy', "default-src 'none'; frame-ancestors 'none'");
  c.header('strict-transport-security', 'max-age=31536000');
  if (!c.res.headers.has('cache-control')) c.header('cache-control', 'no-store');
});
app.onError((e, c) => {
  if (e instanceof Fail) return c.json({ code: e.code, message: e.message }, e.status);
  console.error('unhandled', c.req.path, e.message);
  return c.json({ code: 'unavailable', message: 'Something went wrong on the server. Your workspace in this browser is not affected.' }, 500);
});
app.notFound((c) => c.json({ code: 'not-found', message: 'There is nothing at this address.' }, 404));
const signedIn = (u: App['Variables']['user']) => { if (!u) throw new Fail(401, 'signed-out', 'Sign in first.'); return u; };
const parse = <T>(s: z.ZodType<T>, v: unknown): T => { const r = s.safeParse(v); if (!r.success) throw new Fail(400, 'invalid', 'The request did not match what this service accepts.'); return r.data; };

app.get('/status', async (c) => { const auth = c.env.DB ? Object.keys(providers(c.env)) : []; return c.json({ ...(await status(c.env)), features: { auth, share: auth.length > 0 } }); });
app.post('/ai', (c) => ask(c.env, c.req.raw, c.get('user'), (p) => c.executionCtx.waitUntil(p)));

app.post('/events', async (c) => {
  throttle(`ev:${address(c.req.raw)}`, 40);
  const { name } = parse(z.object({ name: z.enum(EVENTS) }), await readJson(c.req.raw, 200));
  if (c.env.DB) await c.env.DB.prepare('INSERT INTO events (day, name, n) VALUES (?, ?, 1) ON CONFLICT (day, name) DO UPDATE SET n = n + 1').bind(today(), name).run();
  return c.body(null, 204);
});

/* ---------- Accounts ---------- */
app.get('/me', (c) => { const u = c.get('user'); return c.json({ user: u && { id: u.id, name: u.name, email: u.email, provider: u.provider, admin: isAdmin(c.env, u) }, providers: c.env.DB ? Object.keys(providers(c.env)) : [] }); });
app.get('/auth/:p', (c) => { throttle(`auth:${address(c.req.raw)}`, 15); return begin(c, c.req.param('p')); });
app.get('/auth/:p/callback', (c) => { throttle(`auth:${address(c.req.raw)}`, 15); return finish(c, c.req.param('p')); });
app.post('/auth/logout', async (c) => { await signOut(c); return c.json({ ok: true }); });
app.delete('/account', async (c) => {
  const u = signedIn(c.get('user')), db = needDb(c.env), del = (t: string) => db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(u.id);
  await db.batch([db.prepare('DELETE FROM reviews WHERE user_id = ?1 OR share_id IN (SELECT id FROM shares WHERE user_id = ?1)').bind(u.id), del('shares'), del('backups'), del('sessions'), db.prepare('DELETE FROM ai_people WHERE who = ?').bind(`u:${u.id}`), db.prepare('DELETE FROM users WHERE id = ?').bind(u.id)]);
  await signOut(c);
  return c.json({ ok: true });
});

/* ---------- Backups: whole-workspace copies the person uploads by hand ---------- */
const MAX_BACKUPS = 5;
app.get('/backups', async (c) => { const r = await needDb(c.env).prepare('SELECT id, name, size, updated_at AS updatedAt FROM backups WHERE user_id = ? ORDER BY updated_at DESC').bind(signedIn(c.get('user')).id).all(); return c.json({ backups: r.results }); });
app.put('/backups', async (c) => {
  const u = signedIn(c.get('user')), db = needDb(c.env);
  throttle(`bk:${u.id}`, 6);
  // D1 stores at most 2 MB in a row.
  const b = parse(z.object({ workspaceId: z.string().min(1).max(64), name: z.string().min(1).max(200), body: z.string().min(2).max(900_000) }), await readJson(c.req.raw, 1_800_000));
  const n = await db.prepare('SELECT COUNT(*) AS n FROM backups WHERE user_id = ? AND workspace_id <> ?').bind(u.id, b.workspaceId).first<{ n: number }>();
  if ((n?.n ?? 0) >= MAX_BACKUPS) throw new Fail(409, 'full', `You can keep ${MAX_BACKUPS} online backups. Delete one first.`);
  await db.prepare('INSERT INTO backups (id, user_id, workspace_id, name, body, size, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, workspace_id) DO UPDATE SET name = excluded.name, body = excluded.body, size = excluded.size, updated_at = excluded.updated_at').bind(crypto.randomUUID(), u.id, b.workspaceId, b.name, b.body, b.body.length, Date.now()).run();
  return c.json({ ok: true });
});
app.get('/backups/:id', async (c) => { const r = await needDb(c.env).prepare('SELECT body FROM backups WHERE id = ? AND user_id = ?').bind(c.req.param('id'), signedIn(c.get('user')).id).first<{ body: string }>(); if (!r) throw new Fail(404, 'not-found', 'That backup does not exist.'); return c.json(r); });
app.delete('/backups/:id', async (c) => { const r = await needDb(c.env).prepare('DELETE FROM backups WHERE id = ? AND user_id = ?').bind(c.req.param('id'), signedIn(c.get('user')).id).run(); if (!r.meta.changes) throw new Fail(404, 'not-found', 'That backup does not exist.'); return c.json({ ok: true }); });

/* ---------- Shared reports: created on purpose, expiring, revocable ---------- */
const str = z.string().max(6000);
const Report = z.object({
  title: z.string().max(300), subtitle: z.string().max(300), synthetic: z.boolean().optional(),
  blocks: z.array(z.discriminatedUnion('t', [
    z.object({ t: z.literal('h'), l: z.union([z.literal(1), z.literal(2), z.literal(3)]), x: str }), z.object({ t: z.literal('p'), x: str, muted: z.boolean().optional() }), z.object({ t: z.literal('ul'), x: z.array(str).max(200) }),
    z.object({ t: z.literal('table'), head: z.array(str).max(20), rows: z.array(z.array(str).max(20)).max(300) }),
  ])).max(400),
});
app.post('/shares', async (c) => {
  const u = signedIn(c.get('user')), db = needDb(c.env);
  throttle(`sh:${u.id}`, 10);
  const b = parse(z.object({ title: z.string().min(1).max(300), body: Report, days: z.number().int().min(1).max(30) }), await readJson(c.req.raw, 300_000));
  const n = await db.prepare('SELECT COUNT(*) AS n FROM shares WHERE user_id = ? AND expires_at > ?').bind(u.id, Date.now()).first<{ n: number }>();
  if ((n?.n ?? 0) >= 25) throw new Fail(409, 'full', 'You have 25 active links. Revoke one first.');
  const id = crypto.randomUUID(), key = token(24), expiresAt = Date.now() + b.days * 864e5;
  await db.prepare('INSERT INTO shares (id, token_hash, user_id, title, body, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, await sha(key), u.id, b.title, JSON.stringify(b.body), Date.now(), expiresAt).run();
  return c.json({ id, token: key, expiresAt });
});
app.delete('/shares/:id', async (c) => {
  const u = signedIn(c.get('user')), db = needDb(c.env), id = c.req.param('id');
  const [, r] = await db.batch([db.prepare('DELETE FROM reviews WHERE share_id IN (SELECT id FROM shares WHERE id = ? AND user_id = ?)').bind(id, u.id), db.prepare('DELETE FROM shares WHERE id = ? AND user_id = ?').bind(id, u.id)]);
  if (!r!.meta.changes) throw new Fail(404, 'not-found', 'That link does not exist, or another account created it.');
  return c.json({ ok: true });
});
const findShare = async (db: D1Database, key: string) => {
  const s = await db.prepare('SELECT id, title, body, expires_at AS expiresAt FROM shares WHERE token_hash = ? AND expires_at > ?').bind(await sha(key), Date.now()).first<{ id: string; title: string; body: string; expiresAt: number }>();
  if (!s) throw new Fail(404, 'not-found', 'This link has expired, was revoked, or never existed.');
  return s;
};
app.get('/shares/view/:token', async (c) => {
  const db = needDb(c.env), s = await findShare(db, c.req.param('token'));
  const r = await db.prepare('SELECT r.id, u.name, r.vote, r.note, r.at FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.share_id = ? ORDER BY r.at DESC LIMIT 100').bind(s.id).all();
  return c.json({ title: s.title, body: JSON.parse(s.body), expiresAt: s.expiresAt, reviews: r.results });
});
app.post('/shares/view/:token/review', async (c) => {
  const u = signedIn(c.get('user')), db = needDb(c.env), s = await findShare(db, c.req.param('token'));
  throttle(`rv:${u.id}`, 10);
  const b = parse(z.object({ vote: z.enum(['approve', 'comment', 'reject']), note: z.string().max(1000) }), await readJson(c.req.raw, 8000));
  await db.prepare('INSERT INTO reviews (id, share_id, user_id, vote, note, at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (share_id, user_id) DO UPDATE SET vote = excluded.vote, note = excluded.note, at = excluded.at').bind(crypto.randomUUID(), s.id, u.id, b.vote, b.note, Date.now()).run();
  return c.json({ ok: true });
});

/* ---------- Administration ---------- */
app.use('/admin/*', async (c, next) => { throttle(`admin:${address(c.req.raw)}`, 20); needDb(c.env); await requireAdmin(c.env, c.get('user'), c.req.header('x-admin-token')); await next(); });
app.get('/admin/stats', async (c) => {
  const db = needDb(c.env), from = today(Date.now() - 60 * 864e5);
  const [ev, ai, users, shares] = await db.batch<Record<string, unknown>>([db.prepare('SELECT day, name, n FROM events WHERE day >= ? ORDER BY day').bind(from), db.prepare('SELECT * FROM ai_days WHERE day >= ? ORDER BY day').bind(from), db.prepare('SELECT COUNT(*) AS n FROM users'), db.prepare('SELECT COUNT(*) AS n FROM shares WHERE expires_at > ?').bind(Date.now())]);
  return c.json({ events: ev!.results, ai: ai!.results, cap: dailyCap(c.env), aiSwitch: await switchOn(db), users: users!.results[0]!.n, shares: shares!.results[0]!.n, resetsAt: resetsAt() });
});
app.post('/admin/ai', async (c) => {
  const { enabled } = parse(z.object({ enabled: z.boolean() }), await readJson(c.req.raw, 200));
  await needDb(c.env).prepare("INSERT INTO settings (key, value) VALUES ('ai', ?1) ON CONFLICT (key) DO UPDATE SET value = ?1").bind(enabled ? 'on' : 'off').run();
  return c.json({ ok: true });
});

export default app;
