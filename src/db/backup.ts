import { z } from 'zod';

z.config({ jitless: true }); // Zod's fast path needs eval, which the content security policy forbids.
import { db, TABLE_NAMES, uid, type TableName } from './index';
import type { Workspace } from './types';

export const BACKUP_VERSION = 2;
export const MAX_BACKUP_BYTES = 60 * 1024 * 1024;
const row = z.looseObject({ id: z.string().min(1).max(80), wsId: z.string(), createdAt: z.number(), updatedAt: z.number() });
const Backup = z.object({
  format: z.literal('betwise-workspace'),
  version: z.number().int().min(1).max(BACKUP_VERSION),
  exportedAt: z.string(),
  workspace: z.looseObject({ id: z.string(), name: z.string().max(200), kind: z.enum(['personal', 'demo']) }),
  tables: z.record(z.string(), z.array(row)),
});
export type BackupFile = z.infer<typeof Backup>;

export async function exportWorkspace(id: string): Promise<BackupFile> {
  const workspace = await db.workspaces.get(id);
  if (!workspace) throw new Error('This workspace no longer exists.');
  const tables: Record<string, unknown[]> = {};
  for (const n of TABLE_NAMES) {
    const rows = await db.table(n).where('wsId').equals(id).toArray();
    // Integration settings can hold tokens, so they never leave the browser.
    if (rows.length && n !== 'integrations') tables[n] = rows;
  }
  return { format: 'betwise-workspace', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), workspace, tables } as unknown as BackupFile;
}

export function parseBackup(text: string): BackupFile {
  if (text.length > MAX_BACKUP_BYTES) throw new Error('This file is larger than the 60 MB limit.');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('This is not a valid JSON file.');
  }
  const r = Backup.safeParse(json);
  if (!r.success) throw new Error('This is not a Betwise workspace backup, or it came from a newer version.');
  return r.data;
}

/** Restores into a new workspace with fresh ids, so an import can never overwrite existing work. */
export async function importWorkspace(file: BackupFile): Promise<string> {
  const map = new Map<string, string>([[file.workspace.id, uid()]]);
  const known = Object.entries(file.tables).filter(([n]) => (TABLE_NAMES as string[]).includes(n) && n !== 'integrations') as [TableName, z.infer<typeof row>[]][];
  for (const [, rows] of known) for (const r of rows) map.set(r.id, uid());
  const remap = (v: unknown): unknown => {
    if (typeof v === 'string') return map.get(v) ?? (v.startsWith('/app/') ? v.replace(/[0-9a-f-]{36}/g, (m) => map.get(m) ?? m) : v);
    if (Array.isArray(v)) return v.map(remap);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, remap(x)]));
    return v;
  };
  const wsId = map.get(file.workspace.id)!;
  const now = Date.now();
  const src = file.workspace as unknown as Workspace;
  const ws: Workspace = { ...src, currency: src.currency ?? 'USD', timezone: src.timezone ?? 'UTC', localOnly: src.localOnly ?? false, profile: src.profile ?? {}, id: wsId, name: `${src.name} (restored)`, createdAt: now, updatedAt: now };
  await db.transaction('rw', [db.workspaces, ...TABLE_NAMES.map((n) => db.table(n))], async () => {
    await db.workspaces.add(ws);
    for (const [n, rows] of known) await db.table(n).bulkAdd(rows.map((r) => ({ ...(remap(r) as object), wsId })));
  });
  return wsId;
}
export async function storageEstimate() {
  const e = (await navigator.storage?.estimate?.()) ?? {};
  return { used: e.usage ?? null, quota: e.quota ?? null, persisted: (await navigator.storage?.persisted?.()) ?? false };
}
