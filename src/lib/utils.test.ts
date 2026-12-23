import { describe, expect, it } from 'vitest';
import { showVal, toCsv } from './utils';
describe('spreadsheet export', () => {
  it('cannot start a formula', () => { const [, row] = toCsv(['a'], [['=HYPERLINK("http://x","y")']]).split('\n'); expect(row!.replace(/^"/, '')).not.toMatch(/^[=+\-@]/); });
  it('keeps numbers as numbers and quotes commas', () => expect(toCsv(['a', 'b'], [[-5, 'x, y']])).toBe('a,b\n-5,"x, y"'));
});
it('shows small measured values with enough digits to tell them apart', () => expect([showVal(0.11), showVal(0.118), showVal(1234.56)]).toEqual(['0.11', '0.118', '1,234.6']));
