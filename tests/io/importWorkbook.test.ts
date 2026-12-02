import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, getMeta, resetDb } from '../../src/db/db';
import { loadMonthView } from '../../src/db/months';
import { importParsed, MonthHasDataError, monthIdFromFilename, parseBudgetWorkbook } from '../../src/io/importWorkbook';
import { makeNovemberWorkbook } from '../helpers/makeWorkbook';

beforeEach(() => resetDb());

describe('parseBudgetWorkbook', () => {
  it('reads the budget sections and trims names', async () => {
    const parsed = await parseBudgetWorkbook(await makeNovemberWorkbook());
    expect(parsed.variable).toHaveLength(14);
    expect(parsed.fixed).toEqual([
      { name: 'Personal Loan', limit: 87000 },
      { name: 'Lease', limit: 80000 },
      { name: 'Housing Loan', limit: 238000 },
    ]);
    expect(parsed.variable.map((v) => v.name)).toContain('Credit Card installments');
  });
  it('keeps the formula of an Excel-sum amount', async () => {
    const parsed = await parseBudgetWorkbook(await makeNovemberWorkbook());
    const sum = parsed.expenses.find((e) => e.amountExpr);
    expect(sum).toMatchObject({ categoryName: 'Other', amount: 2130, amountExpr: '1600+300+230' });
    expect(parsed.expenses.find((e) => e.note === 'Dinner')).toBeDefined();
  });
});

describe('importParsed', () => {
  it('reproduces the November Summary and dates rows on the 1st', async () => {
    const parsed = await parseBudgetWorkbook(await makeNovemberWorkbook());
    await importParsed('2026-11', parsed, { replace: false });
    const nov = (await loadMonthView('2026-11'))!;
    expect(nov.variableSpent).toBe(333682);
    expect(nov.totalBudget).toBe(766000);
    expect(nov.result).toBe(27318);
    const all = await db.expenses.toArray();
    expect(all.every((e) => e.date === '2026-11-01')).toBe(true);
    expect((await getMeta()).onboarded).toBe(true);
  });
  it('refuses to import over existing data unless replacing', async () => {
    const parsed = await parseBudgetWorkbook(await makeNovemberWorkbook());
    await importParsed('2026-11', parsed, { replace: false });
    const count = await db.expenses.count();
    await expect(importParsed('2026-11', parsed, { replace: false })).rejects.toBeInstanceOf(MonthHasDataError);
    await importParsed('2026-11', parsed, { replace: true });
    expect(await db.expenses.count()).toBe(count);
    expect(await db.categories.count()).toBe(17);
  });
  it('adds an unknown expense category with limit 0 and a warning', async () => {
    const parsed = await parseBudgetWorkbook(await makeNovemberWorkbook({ extraExpense: { category: 'Medical ', amount: 500 } }));
    const { warnings } = await importParsed('2026-11', parsed, { replace: false });
    expect(warnings).toContain('Added category "Medical" with limit 0');
    const medical = (await loadMonthView('2026-11'))!.variable.find((l) => l.name === 'Medical')!;
    expect(medical).toMatchObject({ limit: 0, spent: 500 });
  });
  it('moves a date outside the month to the 1st with a warning', async () => {
    const parsed = await parseBudgetWorkbook(await makeNovemberWorkbook());
    parsed.expenses[0].date = '2026-10-15';
    const { warnings } = await importParsed('2026-11', parsed, { replace: false });
    expect(warnings.some((w) => w.includes('2026-10-15'))).toBe(true);
    expect(await db.expenses.where('date').equals('2026-10-15').count()).toBe(0);
  });
});

describe('monthIdFromFilename', () => {
  it('reads the month from the owner file name', () => {
    expect(monthIdFromFilename('Budget-2026-Nov.xlsx')).toBe('2026-11');
    expect(monthIdFromFilename('budget-2027-jan.xlsx')).toBe('2027-01');
    expect(monthIdFromFilename('foo.xlsx')).toBeNull();
  });
});

const realFile = resolve(__dirname, '../../Budget-2026-Nov.xlsx');
describe('owner workbook (local only, never committed)', () => {
  it.skipIf(!existsSync(realFile))('matches the Excel Summary', async () => {
    const buf = readFileSync(realFile);
    const parsed = await parseBudgetWorkbook(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    const { expenseCount } = await importParsed('2026-11', parsed, { replace: false });
    expect(expenseCount).toBe(77);
    const nov = (await loadMonthView('2026-11'))!;
    expect(nov.variableSpent).toBe(333682);
    expect(nov.result).toBe(27318);
  });
});
