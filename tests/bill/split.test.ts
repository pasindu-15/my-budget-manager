import { describe, expect, it } from 'vitest';
import { billNote, splitBill } from '../../src/bill/split';

describe('splitBill (spec §7.1)', () => {
  const items = [
    { n: 1, amount: 1200, categoryId: 'meat' },
    { n: 2, amount: 300, categoryId: 'veg' },
    { n: 3, amount: 400, categoryId: 'groc' },
    { n: 4, amount: 10, categoryId: 'other' },
  ];

  it('takes item discounts off their item and spreads bill-wide ones', () => {
    const split = splitBill(items, [{ n: 2, amount: 60 }], 185);
    expect(Object.fromEntries(split.byCategory)).toEqual({ meat: 1080, veg: 216, groc: 360, other: 9 });
    expect(split.total).toBe(1665);
  });

  it('adds up to the paid total in whole rupees after rounding', () => {
    const split = splitBill(
      [{ n: 1, amount: 100.33, categoryId: 'a' }, { n: 2, amount: 100.33, categoryId: 'b' }, { n: 3, amount: 100.34, categoryId: 'c' }],
      [], 0.5,
    );
    const sum = [...split.byCategory.values()].reduce((a, b) => a + b, 0);
    expect(sum).toBe(split.total);
    expect(split.total).toBe(301); // 300.50 rounds half up
  });

  it('works with no discounts', () => {
    expect(Object.fromEntries(splitBill([{ amount: 250, categoryId: 'a' }], [], 0).byCategory)).toEqual({ a: 250 });
  });
});

describe('billNote', () => {
  it('names the shop, the day and the items in plain case', () => {
    expect(billNote('2026-11-14', ['CHICKEN FULL BREAST SKINLESS', 'MUTTON CURRY CUT']))
      .toBe('Keells 14 Nov: Chicken full breast skinless, Mutton curry cut');
  });
  it('shortens a long list with "+ N more"', () => {
    const names = Array.from({ length: 12 }, (_, i) => `VEGETABLE NUMBER ${i + 1}`);
    const note = billNote('2026-11-14', names);
    expect(note.length).toBeLessThanOrEqual(130);
    expect(note).toMatch(/\+ \d+ more$/);
  });
});
