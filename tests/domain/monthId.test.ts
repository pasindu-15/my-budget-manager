import { describe, expect, it } from 'vitest';
import { monthIdOf, monthLabel, monthShort, monthsOfYear, nextMonthId, prevMonthId, todayISO } from '../../src/domain/monthId';

describe('monthId helpers', () => {
  it('steps back across a year boundary', () => {
    expect(prevMonthId('2026-01')).toBe('2025-12');
  });
  it('steps forward across a year boundary', () => {
    expect(nextMonthId('2026-12')).toBe('2027-01');
  });
  it('labels a month in full', () => {
    expect(monthLabel('2026-11')).toBe('November 2026');
    expect(monthShort('2026-11')).toBe('Nov');
  });
  it('derives the month from a date string', () => {
    expect(monthIdOf('2026-11-30')).toBe('2026-11');
  });
  it('derives the month from a local Date', () => {
    expect(monthIdOf(new Date(2026, 0, 31))).toBe('2026-01');
  });
  it('lists the 12 months of a year', () => {
    const months = monthsOfYear(2026);
    expect(months).toHaveLength(12);
    expect(months[0]).toBe('2026-01');
    expect(months[11]).toBe('2026-12');
  });
  it('formats today as a local ISO date', () => {
    expect(todayISO(new Date(2026, 11, 2, 23, 30))).toBe('2026-12-02');
  });
});
