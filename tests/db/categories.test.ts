import { beforeEach, describe, expect, it } from 'vitest';
import { db, resetDb } from '../../src/db/db';
import { addCategory, deleteCategory, moveCategory, renameCategory, setLimit } from '../../src/db/categories';
import { addExpense } from '../../src/db/expenses';
import { DuplicateNameError, InvalidAmountError } from '../../src/db/errors';
import { ensureMonth, loadMonthView } from '../../src/db/months';
import { catId, seedOracle } from '../helpers/seed';

beforeEach(async () => {
  await resetDb();
  await seedOracle('2026-11');
});

describe('addCategory', () => {
  it('rejects a duplicate name regardless of case and spaces', async () => {
    await addCategory('2026-11', { name: 'Medical', kind: 'variable', limit: 5000 });
    await expect(addCategory('2026-11', { name: ' medical ', kind: 'variable', limit: 1 })).rejects.toBeInstanceOf(DuplicateNameError);
  });
  it('adds to the selected month and already-created later months', async () => {
    await ensureMonth('2026-12');
    const id = await addCategory('2026-11', { name: 'Medical', kind: 'variable', limit: 5000 });
    expect((await db.monthLines.get(`2026-11:${id}`))!.limit).toBe(5000);
    expect((await db.monthLines.get(`2026-12:${id}`))!.limit).toBe(5000);
    const nov = (await loadMonthView('2026-11'))!;
    expect(nov.variable.at(-1)!.name).toBe('Medical');
  });
});

describe('renameCategory', () => {
  it('shows the new name in past months', async () => {
    await renameCategory(catId('Amma'), 'Mother');
    const nov = (await loadMonthView('2026-11'))!;
    expect(nov.variable.some((l) => l.name === 'Mother')).toBe(true);
  });
  it('rejects a name already used by another category', async () => {
    await expect(renameCategory(catId('Amma'), 'groceries')).rejects.toBeInstanceOf(DuplicateNameError);
  });
});

describe('setLimit', () => {
  it('changes only the selected month', async () => {
    await ensureMonth('2026-12');
    await setLimit('2026-12', catId('Groceries'), 40000);
    expect((await db.monthLines.get(`2026-11:${catId('Groceries')}`))!.limit).toBe(30000);
    expect((await db.monthLines.get(`2026-12:${catId('Groceries')}`))!.limit).toBe(40000);
  });
  it('rejects negative or fractional limits', async () => {
    await expect(setLimit('2026-11', catId('Groceries'), -1)).rejects.toBeInstanceOf(InvalidAmountError);
    await expect(setLimit('2026-11', catId('Groceries'), 1.5)).rejects.toBeInstanceOf(InvalidAmountError);
  });
});

describe('deleteCategory', () => {
  it('keeps a category with expenses until the month ends', async () => {
    await ensureMonth('2026-12');
    await addExpense({ date: '2026-12-03', categoryId: catId('Clothes'), amount: 500 });
    expect(await deleteCategory('2026-12', catId('Clothes'))).toBe('removed-from-next-month');
    expect(await db.monthLines.get(`2026-12:${catId('Clothes')}`)).toBeDefined();
    await ensureMonth('2027-01');
    expect(await db.monthLines.get(`2027-01:${catId('Clothes')}`)).toBeUndefined();
  });
  it('removes a category without expenses now and leaves past months alone', async () => {
    await ensureMonth('2026-12');
    expect(await deleteCategory('2026-12', catId('Clothes'))).toBe('removed-now');
    expect(await db.monthLines.get(`2026-12:${catId('Clothes')}`)).toBeUndefined();
    const nov = (await loadMonthView('2026-11'))!;
    const clothes = nov.variable.find((l) => l.name === 'Clothes')!;
    expect(clothes.spent).toBe(21450);
    expect(clothes.limit).toBe(8000);
  });
  it('removes the category from already-created later months without its expenses', async () => {
    await ensureMonth('2027-02');
    await ensureMonth('2026-12');
    await deleteCategory('2026-12', catId('Lease'));
    expect(await db.monthLines.get(`2027-02:${catId('Lease')}`)).toBeUndefined();
  });
});

describe('moveCategory', () => {
  it('swaps with the previous line of the same kind', async () => {
    await moveCategory('2026-11', catId('Groceries'), 'up');
    const nov = (await loadMonthView('2026-11'))!;
    expect(nov.variable.slice(0, 3).map((l) => l.name)).toEqual(['Utilities', 'Groceries', 'Fish/Meat/Eggs']);
  });
  it('does nothing when already first', async () => {
    await moveCategory('2026-11', catId('Utilities'), 'up');
    expect((await loadMonthView('2026-11'))!.variable[0].name).toBe('Utilities');
  });
});
