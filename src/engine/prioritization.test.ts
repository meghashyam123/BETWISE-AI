import { describe, expect, it } from 'vitest';
import { agreement, capacityPlan, cd3, dependencyWarnings, hasCycle, ice, kanoClassify, kanoResult, newInitiative, rank, rice, riceSensitivity, weightedScore, wsjf } from './prioritization';

const mk = (id: string, p = {}) => ({ ...newInitiative(id, id), ...p });
describe('prioritization', () => {
  it('uses the right formulas', () => {
    expect(rice(1000, 2, 0.8, 4)).toBe(400);
    expect(rice(1000, 2, 80, 4)).toBeNull();
    expect(rice(1000, 2, 0.8, 0)).toBeNull();
    expect(ice(8, 7, 5)).toBe(280);
    expect(wsjf(8, 5, 3, 4)).toBe(4);
    expect(cd3(10000, 4)).toBe(2500);
    expect(weightedScore({ a: 10, b: 0 }, { a: 3, b: 1 })).toBe(7.5);
  });
  it('classifies Kano pairs from the standard table and refuses thin evidence', () => {
    expect(kanoClassify('like', 'dislike')).toBe('O');
    expect(kanoClassify('like', 'neutral')).toBe('A');
    expect(kanoClassify('expect', 'dislike')).toBe('M');
    expect(kanoClassify('like', 'like')).toBe('Q');
    expect(kanoClassify('dislike', 'like')).toBe('R');
    expect(kanoResult({ A: 3, O: 2, M: 0, I: 0, R: 0, Q: 0 })).toBeNull();
    expect(kanoResult({ A: 8, O: 4, M: 2, I: 1, R: 0, Q: 0 })!.cls).toBe('A');
  });
  it('ranks, plans capacity and warns about dependencies', () => {
    const a = mk('a', { reach: 5000, effort: 2, dependsOn: ['b'] });
    const b = mk('b', { reach: 100, effort: 3 });
    const order = rank([b, a], 'rice').map((r) => r.item);
    expect(order[0]!.id).toBe('a');
    expect(dependencyWarnings(order)).toHaveLength(1);
    expect(capacityPlan(order, 4).map((x) => x.fits)).toEqual([true, false]);
    expect(hasCycle([{ id: 'a', dependsOn: ['b'] }, { id: 'b', dependsOn: ['a'] }])).toBe(true);
  });
  it('reports rank ranges and agreement', () => {
    const items = [mk('a', { reach: 1000 }), mk('b', { reach: 900 }), mk('c', { reach: 100 })];
    const s = riceSensitivity(items);
    expect(s[0]!.worst).toBe(2);
    expect(s[1]!.best).toBe(1);
    expect(s[2]!.best).toBe(3);
    expect(agreement(items, 'rice', 'rice')).toBeCloseTo(1);
  });
});
