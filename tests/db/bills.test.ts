import { beforeEach, describe, expect, it } from 'vitest';
import { findBillImport, deleteItemRule, getItemRules, saveBill } from '../../src/db/bills';
import { db, resetDb } from '../../src/db/db';
import { CategoryNotInMonthError } from '../../src/db/errors';
import { deleteCategory } from '../../src/db/categories';
import { ensureMonth } from '../../src/db/months';
import { catId, seedOracle } from '../helpers/seed';

beforeEach(async () => {
  await resetDb();
  await seedOracle('2026-11');
});

const BILL = {
  date: '2026-11-14',
  billRef: 'keells:1000001:2026-11-14',
  groups: [
    { categoryId: catId('Fish/Meat/Eggs'), amount: 1080, note: 'Keells 14 Nov: Chicken' },
    { categoryId: catId('Vegetables'), amount: 216, note: 'Keells 14 Nov: Tomatoes' },
  ],
  rules: [{ key: 'code:912005', label: 'COCONUT', categoryId: catId('Vegetables') }],
};

describe('saveBill', () => {
  it('saves one expense per category, tagged with the bill', async () => {
    const before = await db.expenses.count();
    await saveBill(BILL);
    const saved = await db.expenses.where('billRef').equals(BILL.billRef).toArray();
    expect(saved).toHaveLength(2);
    expect(saved.find((e) => e.categoryId === catId('Vegetables'))).toMatchObject({ amount: 216, date: '2026-11-14', monthId: '2026-11', note: 'Keells 14 Nov: Tomatoes' });
    expect(await db.expenses.count()).toBe(before + 2);
  });

  it('remembers the owner\'s category choices', async () => {
    await saveBill(BILL);
    expect((await getItemRules()).get('code:912005')).toBe(catId('Vegetables'));
    expect(await db.itemRules.get('code:912005')).toMatchObject({ label: 'COCONUT' });
  });

  it('undoes the whole bill at once', async () => {
    const before = await db.expenses.count();
    const undo = await saveBill(BILL);
    await undo();
    expect(await db.expenses.count()).toBe(before);
  });

  it('saves nothing when a category is not in the bill\'s month', async () => {
    await ensureMonth('2026-12');
    expect(await deleteCategory('2026-12', catId('Vegetables'))).toBe('removed-now');
    const before = await db.expenses.count();
    await expect(saveBill({ ...BILL, date: '2026-12-02', rules: [] })).rejects.toBeInstanceOf(CategoryNotInMonthError);
    expect(await db.expenses.count()).toBe(before);
  });

  it('creates the bill\'s month when it does not exist yet', async () => {
    await saveBill({ ...BILL, date: '2026-12-02', billRef: 'keells:2:2026-12-02' });
    expect(await db.months.get('2026-12')).toBeDefined();
  });
});

describe('findBillImport', () => {
  it('finds a bill that was already added', async () => {
    expect(await findBillImport(BILL.billRef)).toBeUndefined();
    await saveBill(BILL);
    expect(await findBillImport(BILL.billRef)).toMatchObject({ billRef: BILL.billRef });
  });
});

describe('item rules', () => {
  it('can be deleted', async () => {
    await saveBill(BILL);
    await deleteItemRule('code:912005');
    expect((await getItemRules()).size).toBe(0);
  });
});
