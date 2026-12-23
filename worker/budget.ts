import { Fail, sha, today, token, address, type Env } from './env';

/** Neurons per million tokens, from the Workers AI pricing page (checked 2026-12-23). Update these when the model changes. */
export const RATES: Record<string, { in: number; out: number }> = {
  '@cf/zai-org/glm-4.7-flash': { in: 5500, out: 36400 },
  '@cf/google/gemma-4-26b-a4b-it': { in: 9091, out: 27273 },
};
/** An unlisted model is budgeted as an expensive one, so a config change can not cause overspending. */
const UNKNOWN = { in: 60000, out: 220000 };
export const neurons = (model: string, input: number, output: number) => { const r = RATES[model] ?? UNKNOWN; return Math.ceil((input * r.in + output * r.out) / 1e6); };

/** The free allocation is 10,000 neurons a day. The margin covers estimates that run low. */
export const FREE_NEURONS = 10000;
const int = (v: string | undefined, d: number) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? n : d; };
export const dailyCap = (e: Env) => Math.min(9500, int(e.AI_DAILY_NEURONS, 8000));
export const personCap = (e: Env) => Math.min(dailyCap(e), int(e.AI_PERSON_NEURONS, 1200));
export const PER_MINUTE = 12;

/** Anonymous people are counted by a hash that can not be reversed once the day's salt is gone. */
export async function whoIs(db: D1Database, req: Request, userId?: string): Promise<{ who: string; newDay: boolean }> {
  if (userId) return { who: `u:${userId}`, newDay: false };
  const key = `salt:${today()}`;
  let row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first<{ value: string }>();
  let newDay = false;
  if (!row) {
    const r = await db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').bind(key, token()).run();
    newDay = r.meta.changes > 0;
    row = (await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first<{ value: string }>())!;
  }
  return { who: `a:${(await sha(row.value + address(req))).slice(0, 32)}`, newDay };
}
export const sweep = (db: D1Database) => db.batch([
  db.prepare("DELETE FROM settings WHERE key LIKE 'salt:%' AND key <> ?").bind(`salt:${today()}`),
  db.prepare('DELETE FROM ai_people WHERE day < ?').bind(today()),
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()),
  db.prepare('DELETE FROM shares WHERE expires_at < ?').bind(Date.now()),
  db.prepare('DELETE FROM events WHERE day < ?').bind(today(Date.now() - 400 * 864e5)),
]);

/**
 * Books the most a call could cost before making it. Each condition sits inside the UPDATE, so requests that arrive
 * together can not both take the last of the budget.
 */
export async function reserve(e: Env, db: D1Database, who: string, cost: number) {
  const day = today(), minute = Math.floor(Date.now() / 60000), cap = dailyCap(e), mine = personCap(e);
  await db.batch([db.prepare('INSERT OR IGNORE INTO ai_days (day) VALUES (?)').bind(day), db.prepare('INSERT OR IGNORE INTO ai_people (day, who) VALUES (?, ?)').bind(day, who)]);
  const p = await db.prepare('UPDATE ai_people SET neurons = neurons + ?1, in_minute = CASE WHEN minute = ?2 THEN in_minute + 1 ELSE 1 END, minute = ?2 WHERE day = ?3 AND who = ?4 AND neurons + ?1 <= ?5 AND NOT (minute = ?2 AND in_minute >= ?6)').bind(cost, minute, day, who, mine, PER_MINUTE).run();
  if (!p.meta.changes) {
    const r = await db.prepare('SELECT neurons FROM ai_people WHERE day = ? AND who = ?').bind(day, who).first<{ neurons: number }>();
    if ((r?.neurons ?? 0) + cost > mine) throw new Fail(429, 'quota', 'You have used your share of today’s free cloud AI. It resets at midnight UTC. Local AI and calculations still work.');
    throw new Fail(429, 'rate', 'Too many AI requests in a minute. Wait a moment and try again.');
  }
  const g = await db.prepare('UPDATE ai_days SET neurons = neurons + ?1, requests = requests + 1 WHERE day = ?2 AND neurons + ?1 <= ?3').bind(cost, day, cap).run();
  if (!g.meta.changes) {
    await db.prepare('UPDATE ai_people SET neurons = MAX(0, neurons - ?) WHERE day = ? AND who = ?').bind(cost, day, who).run();
    throw new Fail(429, 'quota', 'Today’s free cloud AI is used up for everyone. It resets at midnight UTC. Local AI and calculations still work.');
  }
  return { day, who, cost };
}
/** Replaces the booking with what the call really used. */
export const settle = (db: D1Database, b: { day: string; who: string; cost: number }, used: number, ms: number, ok: boolean) => db.batch([
  db.prepare('UPDATE ai_days SET neurons = MAX(0, neurons + ?), ms = ms + ?, failures = failures + ? WHERE day = ?').bind(used - b.cost, Math.round(ms), ok ? 0 : 1, b.day),
  db.prepare('UPDATE ai_people SET neurons = MAX(0, neurons + ?) WHERE day = ? AND who = ?').bind(used - b.cost, b.day, b.who),
]);
/** After a provider quota error, closes the day so nobody else waits for a call that can not succeed. */
export const exhaust = (e: Env, db: D1Database) => db.prepare('INSERT INTO ai_days (day, neurons) VALUES (?1, ?2) ON CONFLICT (day) DO UPDATE SET neurons = MAX(neurons, ?2)').bind(today(), dailyCap(e)).run();
export const switchOn = async (db: D1Database) => (await db.prepare("SELECT value FROM settings WHERE key = 'ai'").first<{ value: string }>())?.value !== 'off';
