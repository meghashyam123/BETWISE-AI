import { describe, expect, it } from 'vitest';
import { emptyRow, emptyValues, tool, TOOLS } from './defs';
describe('free tools', () => {
  it('has exactly 20 tools with unique addresses and valid related links', () => { expect(TOOLS).toHaveLength(20); expect(new Set(TOOLS.map((t) => t.slug)).size).toBe(20); TOOLS.forEach((t) => t.related.forEach((r) => expect(tool(r), `${t.slug} links to ${r}`).toBeTruthy())); });
  for (const t of TOOLS) {
    it(`${t.name}: the example gives a full result`, () => { const r = t.run(t.example, t.exampleRows ?? []); expect(r).not.toBeNull(); expect(r!.headline.length).toBeGreaterThan(5); expect(r!.blocks.length).toBeGreaterThan(1); expect(JSON.stringify(r)).not.toMatch(/NaN|undefined|Infinity|\[object/); });
    it(`${t.name}: empty input does not crash`, () => { const r = t.run(emptyValues(t), t.table ? [emptyRow(t)] : []); expect(JSON.stringify(r)).not.toMatch(/NaN|undefined|Infinity/); const z = t.run({}, []); expect(JSON.stringify(z)).not.toMatch(/NaN|Infinity/); });
  }
  it('RICE matches a hand calculation', () => { const r = tool('rice-calculator')!.run({}, [{ name: 'A', reach: 1000, impact: '2', conf: 0.8, effort: 4 }])!; expect(r.chart![0]!.value).toBe(400); });
  it('ROI matches a hand calculation', () => { const r = tool('saas-roi-calculator')!.run({ people: 10, hours: 3, rate: 10, real: 1, rev: 0, sub: 100, one: 0, months: 12 }, [])!; expect(r.stats![0]!.v).toBe('1,200%'); });
});
