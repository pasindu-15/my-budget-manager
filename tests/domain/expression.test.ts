import { describe, expect, it } from 'vitest';
import { evaluateExpression } from '../../src/domain/expression';

const value = (e: string) => {
  const r = evaluateExpression(e);
  if (!r.ok) throw new Error(`expected ok for ${e}: ${r.error}`);
  return r.value;
};

describe('evaluateExpression', () => {
  it('adds a shopping trip', () => expect(value('1600+300+230')).toBe(2130));
  it('multiplies with * and ×', () => {
    expect(value('46*30')).toBe(1380);
    expect(value('46×30')).toBe(1380);
  });
  it('strips a leading = and accepts both minus signs', () => {
    expect(value('=1640-380')).toBe(1260);
    expect(value('1640−380')).toBe(1260);
  });
  it('handles a long Excel sum', () => expect(value('3742+8000+3600+1650+2000+5900')).toBe(24892));
  it('gives × precedence over +', () => expect(value('2+3×4')).toBe(14));
  it('ignores whitespace', () => expect(value(' 10 + 5 ')).toBe(15));
  it('returns negative results for the caller to reject', () => expect(value('5-10')).toBe(-5));

  it.each([
    ['', 'Incomplete'],
    ['1600++300', 'Incomplete'],
    ['1600+', 'Incomplete'],
    ['+5', 'Incomplete'],
    ['abc', 'Invalid character'],
    ['1.5', 'Invalid character'],
  ])('rejects %j', (expr, error) => {
    expect(evaluateExpression(expr)).toEqual({ ok: false, error });
  });
});
