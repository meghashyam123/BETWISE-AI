import Dexie, { type Table, type UpdateSpec } from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useState } from 'react';
import type * as T from './types';

export interface Tables {
  projects: T.Project; decisions: T.Decision; decisionVersions: T.DecisionVersion; evidence: T.Evidence; documents: T.Doc; chunks: T.Chunk; feedback: T.FeedbackItem; themes: T.Theme; personas: T.Persona;
  opportunities: T.Opportunity; assessments: T.Assessment; simulations: T.Simulation; competitors: T.Competitor; insights: T.Insight; priorityModels: T.PriorityModel; roadmap: T.RoadItem; prds: T.Prd; prdVersions: T.PrdVersion;
  experiments: T.Experiment; metrics: T.Metric; observations: T.Observation; outcomes: T.Outcome; businessCases: T.BusinessCase; launches: T.Launch; conversations: T.Conversation; messages: T.ChatMessage; comments: T.Comment;
  approvals: T.Approval; notifications: T.Notification; usage: T.Usage; evaluations: T.Evaluation; audit: T.Audit; integrations: T.Integration; sharedReports: T.SharedReport;
}
export type TableName = keyof Tables;

/** Every table is indexed by wsId. Extra entries are secondary indexes and foreign keys. */
export const SCHEMA_V1: Record<TableName, string> = {
  projects: '', decisions: 'status, projectId, [wsId+updatedAt]', decisionVersions: 'decisionId', evidence: 'decisionId, opportunityId', documents: '', chunks: 'documentId', feedback: 'themeId, date, importId, [wsId+date]', themes: '',
  personas: '', opportunities: 'status, themeId', assessments: 'decisionId', simulations: 'decisionId', competitors: '', insights: 'competitorId', priorityModels: '', roadmap: 'decisionId, parentId', prds: 'decisionId', prdVersions: 'prdId',
  experiments: 'status, decisionId', metrics: '', observations: 'metricId, date', outcomes: 'decisionId', businessCases: 'decisionId', launches: 'decisionId', conversations: '', messages: 'conversationId', comments: 'entityId', approvals: 'decisionId',
  notifications: 'read', usage: 'kind, name, day', evaluations: '', audit: 'entityId', integrations: 'provider', sharedReports: 'decisionId',
};
export const TABLE_NAMES = Object.keys(SCHEMA_V1) as TableName[];
/** Children removed with their parent, so no orphaned rows are left behind. */
export const CASCADE: Partial<Record<TableName, [TableName, string][]>> = {
  decisions: [['decisionVersions', 'decisionId'], ['evidence', 'decisionId'], ['assessments', 'decisionId'], ['outcomes', 'decisionId'], ['approvals', 'decisionId'], ['comments', 'entityId'], ['sharedReports', 'decisionId']],
  opportunities: [['evidence', 'opportunityId'], ['comments', 'entityId']],
  documents: [['chunks', 'documentId']],
  competitors: [['insights', 'competitorId']],
  prds: [['prdVersions', 'prdId'], ['comments', 'entityId']],
  metrics: [['observations', 'metricId']],
  conversations: [['messages', 'conversationId']],
};

export class BetwiseDB extends Dexie {
  workspaces!: Table<T.Workspace, string>;
  aiCache!: Table<T.AiCache, string>;
  constructor(name = 'betwise') {
    super(name);
    const stores = Object.fromEntries(TABLE_NAMES.map((n) => [n, ['id', 'wsId', SCHEMA_V1[n]].filter(Boolean).join(', ')]));
    this.version(1).stores({ workspaces: 'id, kind, updatedAt', aiCache: 'key, at', ...stores });
    // v2 added per-workspace currency and time zone. Existing workspaces are backfilled in place.
    this.version(2)
      .stores({})
      .upgrade((tx) =>
        tx.table('workspaces').toCollection().modify((w) => {
          w.currency ??= 'USD';
          w.timezone ??= Intl.DateTimeFormat().resolvedOptions().timeZone;
          w.localOnly ??= false;
          w.profile ??= {};
        }),
      );
  }
  t<K extends TableName>(name: K): Table<Tables[K], string> {
    return this.table(name) as Table<Tables[K], string>;
  }
}
export const db = new BetwiseDB();
export const uid = () => crypto.randomUUID();

type New<R extends T.Row> = Omit<R, keyof T.Row> & Partial<T.Row>;
const QUIET = new Set<TableName>(['audit', 'usage', 'notifications', 'messages', 'conversations', 'chunks', 'observations', 'evaluations']);

export async function create<K extends TableName>(name: K, wsId: string, data: New<Tables[K]>): Promise<string> {
  const now = Date.now();
  const row = { ...data, id: data.id ?? uid(), wsId, createdAt: data.createdAt ?? now, updatedAt: now } as unknown as Tables[K];
  await db.t(name).add(row);
  if (!QUIET.has(name)) await audit(wsId, 'created', name, row.id, nameOf(row));
  return row.id;
}
export async function update<K extends TableName>(name: K, id: string, patch: Partial<Tables[K]>) {
  await db.t(name).update(id, { ...patch, updatedAt: Date.now() } as unknown as UpdateSpec<Tables[K]>);
}
export async function remove(name: TableName, id: string) {
  const row = await db.t(name).get(id);
  const kids = CASCADE[name] ?? [];
  await db.transaction('rw', [name, 'audit', ...kids.map((k) => k[0])].map((n) => db.table(n)), async () => {
    for (const [t, fk] of kids) await db.table(t).where(fk).equals(id).delete();
    await db.t(name).delete(id);
    if (row && !QUIET.has(name)) await audit(row.wsId, 'deleted', name, id, nameOf(row));
  });
}
const nameOf = (r: unknown) => {
  const x = r as Record<string, unknown>;
  return String(x.title ?? x.name ?? x.label ?? x.text ?? '').slice(0, 120);
};
export const audit = (wsId: string, action: string, entity: string, entityId: string, detail = '') => {
  const now = Date.now();
  return db.t('audit').add({ id: uid(), wsId, createdAt: now, updatedAt: now, action, entity, entityId, detail });
};
export const notify = (wsId: string, title: string, body: string, href: string) => create('notifications', wsId, { title, body, href, read: 0 });

/* ---------- Active workspace (one per browser profile, shared across components) ---------- */
const KEY = 'betwise.workspace';
const EVT = 'betwise:workspace';
const store = typeof localStorage === 'undefined' ? null : localStorage;
export const getActiveWsId = () => store?.getItem(KEY) ?? null;
export function setActiveWsId(id: string | null) {
  if (id) store?.setItem(KEY, id);
  else store?.removeItem(KEY);
  window.dispatchEvent(new Event(EVT));
}
export function useActiveWsId() {
  const [id, set] = useState(getActiveWsId);
  useEffect(() => {
    const f = () => set(getActiveWsId());
    window.addEventListener(EVT, f);
    window.addEventListener('storage', f);
    return () => { window.removeEventListener(EVT, f); window.removeEventListener('storage', f); };
  }, []);
  return id;
}
export function useWorkspace() {
  const id = useActiveWsId();
  return useLiveQuery(async () => (id ? ((await db.workspaces.get(id)) ?? null) : null), [id]);
}
export function useWsId(): string {
  return useActiveWsId() ?? '';
}

/* ---------- Hooks: every read is scoped to the active workspace ---------- */
const EMPTY: never[] = [];
export function useRows<K extends TableName>(name: K, where?: { key: string; value: string | undefined }): Tables[K][] {
  return useRowsState(name, where) ?? (EMPTY as Tables[K][]);
}
export function useRowsState<K extends TableName>(name: K, where?: { key: string; value: string | undefined }): Tables[K][] | undefined {
  const ws = useWsId();
  return useLiveQuery(async () => {
    if (!ws || (where && !where.value)) return [] as Tables[K][];
    const rows = where ? await db.t(name).where(where.key).equals(where.value!).toArray() : await db.t(name).where('wsId').equals(ws).toArray();
    return rows.filter((r) => r.wsId === ws).sort((a, b) => b.updatedAt - a.updatedAt);
  }, [ws, name, where?.key, where?.value]);
}
/** undefined while loading, null when it does not exist in this workspace. */
export function useRow<K extends TableName>(name: K, id: string | undefined): Tables[K] | null | undefined {
  const ws = useWsId();
  return useLiveQuery(async () => {
    if (!id) return null;
    const r = await db.t(name).get(id);
    return r && r.wsId === ws ? r : null;
  }, [ws, name, id]);
}
export function usePatch<K extends TableName>(name: K, id: string | undefined) {
  return useCallback((patch: Partial<Tables[K]>) => (id ? update(name, id, patch) : Promise.resolve()), [name, id]);
}

/* ---------- Workspaces ---------- */
export async function createWorkspace(data: Partial<T.Workspace> & { name: string }): Promise<string> {
  const now = Date.now();
  const ws: T.Workspace = { id: uid(), kind: 'personal', currency: 'USD', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, profile: {}, localOnly: false, createdAt: now, updatedAt: now, ...data };
  await db.workspaces.add(ws);
  return ws.id;
}
export async function deleteWorkspace(id: string) {
  await db.transaction('rw', [db.workspaces, ...TABLE_NAMES.map((n) => db.table(n))], async () => {
    for (const n of TABLE_NAMES) await db.table(n).where('wsId').equals(id).delete();
    await db.workspaces.delete(id);
  });
}
export async function deleteEverything() {
  await db.delete();
  if (store) Object.keys(store).filter((k) => k.startsWith('betwise.')).forEach((k) => store.removeItem(k));
}
