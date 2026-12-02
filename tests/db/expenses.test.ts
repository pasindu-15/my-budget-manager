import { beforeEach, describe, expect, it } from 'vitest';
import { db, resetDb } from '../../src/db/db';
import { deleteCategory } from '../../src/db/categories';
import { addExpense, categoryUsage, deleteExpense, restoreExpense, updateExpense } from '../../src/db/expenses';
import { CategoryNotInMonthError, InvalidAmountError } from '../../src/db/errors';
import { ensureMonth } from '../../src/db/months';
import { catId, seedOracle } from '../helpers/seed';

beforeEach(async () => {
  await resetDb();
  await seedOracle('2026-11');
});

describe('addExpense', () => {
  it('creates the month of its date when missing', async () => {
    const id = await addExpense({ date: '2026-12-05', categoryId: catId('Groceries'), amount: 2130, amountExpr: '1600+300+230' });
    const e = (await db.expenses.get(id))!;
    expect(e.monthId).toBe('2026-12');
    expect(e.amountExpr).toBe('1600+300+230');
    expect(await db.months.get('2026-12')).toBeDefined();
  });
  it('rejects zero, negative and fractional amounts', async () => {
    for (const amount of [0, -5, 1.5]) {
      await expect(addExpense({ date: '2026-11-05', categoryId: catId('Groceries'), amount })).rejects.toBeInstanceOf(InvalidAmountError);
    }
  });
  it('rejects a category that is not in that month', async () => {
    await ensureMonth('2026-12');
    await deleteCategory('2026-12', catId('Lease'));
    await expect(addExpense({ date: '2026-12-05', categoryId: catId('Lease'), amount: 10 })).rejects.toBeInstanceOf(CategoryNotInMonthError);
  });
});

describe('updateExpense', () => {
  it('moves an expense to the month of its new date', async () => {
    const id = await addExpense({ date: '2026-11-05', categoryId: catId('Groceries'), amount: 100 });
    await updateExpense(id, { date: '2026-12-01', categoryId: catId('Groceries'), amount: 150 });
    const e = (await db.expenses.get(id))!;
    expect(e.monthId).toBe('2026-12');
    expect(e.amount).toBe(150);
  });
  it('keeps the expense unchanged when its category is gone from the target month', async () => {
    await ensureMonth('2026-12');
    const id = await addExpense({ date: '2026-12-10', categoryId: catId('Clothes'), amount: 700 });
    await ensureMonth('2027-01');
    expect(await deleteCategory('2027-01', catId('Clothes'))).toBe('removed-now');
    await expect(updateExpense(id, { date: '2027-01-03', categoryId: catId('Clothes'), amount: 700 })).rejects.toBeInstanceOf(CategoryNotInMonthError);
    const e = (await db.expenses.get(id))!;
    expect(e.monthId).toBe('2026-12');
    expect(e.date).toBe('2026-12-10');
  });
});

describe('delete and restore', () => {
  it('restores exactly the deleted row', async () => {
    const id = await addExpense({ date: '2026-11-05', categoryId: catId('Fruits'), amount: 300, note: 'Mangoes' });
    const before = await db.expenses.get(id);
    const deleted = await deleteExpense(id);
    expect(await db.expenses.get(id)).toBeUndefined();
    await restoreExpense(deleted);
    expect(await db.expenses.get(id)).toEqual(before);
  });
});

describe('categoryUsage', () => {
  it('counts expenses per category', async () => {
    await addExpense({ date: '2026-11-05', categoryId: catId('Fruits'), amount: 300 });
    const usage = await categoryUsage();
    expect(usage.get(catId('Fruits'))).toBe(2);
    expect(usage.get(catId('Rent'))).toBe(1);
  });
});
