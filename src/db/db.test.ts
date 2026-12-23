import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportWorkspace, importWorkspace, parseBackup } from './backup';
import { generateFeedback, loadScenario, resetScenario, SCENARIOS, scenarioOptions } from './demo';
import { BetwiseDB, create, createWorkspace, db, deleteWorkspace, remove, SCHEMA_V1 } from './index';
import { analyzeDecision, DEFAULT_CONSTRAINTS } from '@/engine/decision';
import { weightsFor } from '@/engine/parse';

beforeEach(async () => { await db.delete(); await db.open(); });
const project = (n: string) => ({ name: n, description: '', status: 'active' as const });

describe('local database', () => {
  it('persists across reopening', async () => {
    const ws = await createWorkspace({ name: 'A' });
    const id = await create('projects', ws, project('P'));
    db.close();
    await db.open();
    expect((await db.t('projects').get(id))!.name).toBe('P');
  });
  it('deletes children with the parent and only touches its own workspace', async () => {
    const a = await createWorkspace({ name: 'A' });
    const b = await createWorkspace({ name: 'B' });
    const c = await create('competitors', a, { name: 'X' } as never);
    await create('insights', a, { competitorId: c, claim: 'y' } as never);
    await create('projects', b, project('keep'));
    await remove('competitors', c);
    expect(await db.t('insights').count()).toBe(0);
    await deleteWorkspace(a);
    expect(await db.t('projects').count()).toBe(1);
    expect(await db.t('audit').where('wsId').equals(a).count()).toBe(0);
  });
  it('migrates version 1 workspaces', async () => {
    const old = new Dexie('betwise-mig');
    old.version(1).stores({ workspaces: 'id, kind, updatedAt', aiCache: 'key, at', ...Object.fromEntries(Object.entries(SCHEMA_V1).map(([k, v]) => [k, ['id', 'wsId', v].filter(Boolean).join(', ')])) });
    await old.table('workspaces').add({ id: 'w', name: 'Old', kind: 'personal', updatedAt: 1 });
    old.close();
    const next = new BetwiseDB('betwise-mig');
    const w = await next.workspaces.get('w');
    expect(w).toMatchObject({ currency: 'USD', localOnly: false, profile: {} });
    next.close();
  });
});

describe('backup', () => {
  it('round-trips into a separate workspace with intact relationships and no secrets', async () => {
    const src = await loadScenario('orbitflow');
    await create('integrations', src, { provider: 'jira', config: { token: 'secret' } });
    const text = JSON.stringify(await exportWorkspace(src));
    expect(text).not.toContain('secret');
    const dst = await importWorkspace(parseBackup(text));
    expect(dst).not.toBe(src);
    for (const t of ['feedback', 'decisions', 'evidence', 'roadmap'] as const)
      expect(await db.t(t).where('wsId').equals(dst).count()).toBe(await db.t(t).where('wsId').equals(src).count());
    const ev = await db.t('evidence').where('wsId').equals(dst).toArray();
    for (const e of ev) expect((await db.t('decisions').get(e.decisionId!))!.wsId).toBe(dst);
    const ro = (await db.t('roadmap').where('wsId').equals(dst).toArray()).find((r) => r.dependsOn.length)!;
    expect((await db.t('roadmap').get(ro.dependsOn[0]!))!.wsId).toBe(dst);
  });
  it('rejects invalid files', () => {
    expect(() => parseBackup('nope')).toThrow(/valid JSON/);
    expect(() => parseBackup('{"format":"other"}')).toThrow(/not a Betwise/);
    expect(() => parseBackup(JSON.stringify({ format: 'betwise-workspace', version: 99, exportedAt: '', workspace: {}, tables: {} }))).toThrow();
  });
});

describe('demo data', () => {
  it('has at least 1,000 varied records and coherent OrbitFlow economics', () => {
    const f = generateFeedback(SCENARIOS[0]!);
    expect(f.length).toBeGreaterThanOrEqual(1000);
    expect(new Set(f.map((x) => x.text)).size).toBeGreaterThan(900);
    const m = Object.fromEntries(SCENARIOS[0]!.metrics.map((x) => [x.name, x.to]));
    expect(m['Monthly recurring revenue']! / m['Paying accounts']!).toBeCloseTo(120);
    expect(m['Monthly recurring revenue']! * 12).toBeCloseTo(5_000_000, -5);
  });
  it('gives every scenario a feasible leader that is not the baseline', () => {
    for (const s of SCENARIOS) {
      const r = analyzeDecision({ options: scenarioOptions(s), weights: weightsFor(s.objective), constraints: { ...DEFAULT_CONSTRAINTS, engineers: s.engineers, weeks: s.weeks, budget: s.budget }, risk: 'medium', reviewedShare: 1, evidenceCount: 4 });
      expect(r.winner!.isBaseline).toBe(false);
      expect(r.winner!.feasible).toBe(true);
    }
  });
  it('resets demo workspaces but refuses to reset personal ones', async () => {
    const d = await loadScenario('lumen');
    const n = await resetScenario(d);
    expect(await db.t('feedback').where('wsId').equals(d).count()).toBe(0);
    expect(await db.t('feedback').where('wsId').equals(n).count()).toBe(220);
    await expect(resetScenario(await createWorkspace({ name: 'mine' }))).rejects.toThrow();
  });
});
