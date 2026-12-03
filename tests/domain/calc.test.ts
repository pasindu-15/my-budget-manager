import { describe, expect, it } from 'vitest';
import { buildMonthView, compareMonths, progress, resultLabel, yearSummary, type MonthView } from '../../src/domain/calc';
import { monthsOfYear } from '../../src/domain/monthId';
import { oracleMonth } from '../helpers/oracle';

function view(monthId = '2026-11', override: Record<string, number> = {}): MonthView {
  const { lines, categories, expenses } = oracleMonth(monthId, override);
  return buildMonthView(monthId, lines, categories, expenses);
}

describe('buildMonthView', () => {
  const nov = view();
  it('reproduces the November Summary totals', () => {
    expect(nov.variableLimit).toBe(361000);
    expect(nov.variableSpent).toBe(333682);
    expect(nov.fixedTotal).toBe(405000);
    expect(nov.totalBudget).toBe(766000);
    expect(nov.totalSpent).toBe(738682);
    expect(nov.result).toBe(27318);
  });
  it('shows Clothes as overspent and full', () => {
    const clothes = nov.variable.find((l) => l.name === 'Clothes')!;
    expect(clothes.left).toBe(-28570);
    expect(clothes.progress).toEqual({ pct: 457, over: true, fill: 1 });
  });
  it('treats exactly-at-limit as not over', () => {
    const rent = nov.variable.find((l) => l.name === 'Rent')!;
    expect(rent.progress.pct).toBe(100);
    expect(rent.progress.over).toBe(false);
  });
  it('counts fixed commitments as fully spent', () => {
    const lease = nov.fixed.find((l) => l.name === 'Lease')!;
    expect(lease.spent).toBe(80000);
    expect(lease.left).toBe(0);
  });
  it('orders lines by sortOrder', () => {
    expect(nov.variable[0].name).toBe('Utilities');
    expect(nov.fixed.map((l) => l.name)).toEqual(['Personal Loan', 'Lease', 'Housing Loan']);
  });
});

describe('progress', () => {
  it('handles a zero limit with no spending', () => {
    expect(progress(0, 0)).toEqual({ pct: null, over: false, fill: 0 });
  });
  it('flags spending against a zero limit as over', () => {
    expect(progress(10, 0)).toEqual({ pct: null, over: true, fill: 1 });
  });
  it('fills partially under the limit', () => {
    expect(progress(31200, 35000)).toEqual({ pct: 89, over: false, fill: 31200 / 35000 });
  });
});

describe('compareMonths', () => {
  it('returns null without a previous month', () => {
    expect(compareMonths(view(), undefined)).toBeNull();
  });
  it('reports total and per-category change', () => {
    const oct = view('2026-10', { Clothes: 6570 });
    const cmp = compareMonths(view(), oct)!;
    expect(cmp.totalDelta).toBe(30000);
    expect(cmp.byCategory.find((c) => c.name === 'Clothes')!.delta).toBe(30000);
    expect(cmp.byCategory.find((c) => c.name === 'Rent')!.delta).toBe(0);
  });
});

describe('resultLabel', () => {
  it('says Saved for an ended month with a surplus', () => {
    expect(resultLabel('2026-11', 27318, '2026-12')).toBe('Saved');
  });
  it('says Overspent for an ended month with a deficit', () => {
    expect(resultLabel('2026-11', -1, '2026-12')).toBe('Overspent');
  });
  it('says Balance for the current month', () => {
    expect(resultLabel('2026-12', -5, '2026-12')).toBe('Balance');
  });
  it('says Balance for a future month', () => {
    expect(resultLabel('2027-01', 10, '2026-12')).toBe('Balance');
  });
});

describe('yearSummary', () => {
  it('sums only months that exist', () => {
    const views = new Map([['2026-11', view()]]);
    const ys = yearSummary(monthsOfYear(2026), views);
    expect(ys.total).toBe(27318);
    expect(ys.rows[0]).toEqual({ monthId: '2026-01', result: null });
    expect(ys.rows[10]).toEqual({ monthId: '2026-11', result: 27318 });
  });
});
