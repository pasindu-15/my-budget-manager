import { describe, expect, it } from 'vitest';
import { evaluateExpression } from '../../src/domain/expression';

const value = (e: string) => {
  const r = evaluateExpression(e);
  if (!r.ok) throw new Error(`expected ok for ${e}: ${r.error}`);
  return r.value;
};

describe('evaluateExpression', () => {
  it('adds a shopping trip', () => expect(value('1500+250+380')).toBe(2130));
  it('multiplies with * and ×', () => {
    expect(value('45*20')).toBe(900);
    expect(value('45×20')).toBe(900);
  });
  it('strips a leading = and accepts both minus signs', () => {
    expect(value('=1500-240')).toBe(1260);
    expect(value('1500−240')).toBe(1260);
  });
  it('handles a long Excel sum', () => expect(value('2500+7000+3600+1500+2000+5000')).toBe(21600));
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
