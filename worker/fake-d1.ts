import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { readFileSync } from 'node:fs';
/** D1 is SQLite. This runs the real migration and queries on Node's SQLite, so tests need no account or network. */
export function fakeD1(): D1Database {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;' + readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));
  const prepare = (sql: string) => {
    let args: SQLInputValue[] = [];
    const run = () => { const s = db.prepare(sql); if (/^\s*select/i.test(sql)) return { results: s.all(...args), success: true, meta: { changes: 0 } }; const r = s.run(...args); return { results: [], success: true, meta: { changes: Number(r.changes) } }; };
    const o = { bind: (...a: SQLInputValue[]) => { args = a; return o; }, run: async () => run(), all: async () => run(), first: async () => (db.prepare(sql).get(...args) ?? null), now: run };
    return o;
  };
  return { prepare, batch: async (l: { now: () => unknown }[]) => { db.exec('BEGIN'); try { const r = l.map((x) => x.now()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } } as unknown as D1Database;
}
