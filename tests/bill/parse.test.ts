import { describe, expect, it } from 'vitest';
import { mergeBills, parseBill } from '../../src/bill/parse';
import { BILL_TEXT, BILL_TEXT_PART_2 } from '../fixtures/billText';

describe('parseBill', () => {
  const bill = parseBill(BILL_TEXT);

  it('reads every item line, including the quirky ones', () => {
    expect(bill.items.map((i) => [i.n, i.amount])).toEqual([[1, 1200], [2, 450], [3, 300], [4, 400], [5, 10]]);
  });
  it('joins a wrapped description and ignores stray card text', () => {
    expect(bill.items[1].description).toBe('HIGHLAND FULL CREAM UHT MILK PKT 900ML');
  });
  it('keeps a legible product code and drops a garbled one', () => {
    expect(bill.items[0].code).toBe('935008');
    expect(bill.items[2].code).toBeUndefined();
    expect(bill.items[3]).toMatchObject({ n: 4, code: '110200', description: 'MALIBAN CREAM CRACKER BUDDY' });
  });
  it('reads the header and totals', () => {
    expect(bill).toMatchObject({ date: '2026-11-14', billNo: '1000001', gross: 2360, net: 2115 });
  });
  it('separates item discounts from bill-wide ones', () => {
    expect(bill.itemDiscounts).toEqual([{ n: 3, amount: 60 }]);
    expect(bill.billDiscounts).toEqual([{ label: 'NTB | 25% off on Fresh', amount: 185 }]);
  });
  it('returns no items for text that is not a bill', () => {
    expect(parseBill('Hello there\nNothing to see').items).toEqual([]);
  });
  it('accepts a date with misread separators', () => {
    expect(parseBill('Bill Date :14:Nov-2026').date).toBe('2026-11-14');
  });
});

describe('mergeBills', () => {
  it('combines screenshots of one long bill, dropping overlapping items', () => {
    const merged = mergeBills([parseBill(BILL_TEXT), parseBill(BILL_TEXT_PART_2)]);
    expect(merged.items.map((i) => i.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(merged).toMatchObject({ date: '2026-11-14', billNo: '1000001', gross: 2459, net: 2214 });
    expect(merged.itemDiscounts).toEqual([{ n: 3, amount: 60 }]);
  });
});
