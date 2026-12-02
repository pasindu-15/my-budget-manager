import Dexie, { type Table } from 'dexie';
import type { Category, Expense, Meta, Month, MonthLine } from '../domain/types';

export class BudgetDB extends Dexie {
  categories!: Table<Category, string>;
  months!: Table<Month, string>;
  monthLines!: Table<MonthLine, string>;
  expenses!: Table<Expense, string>;
  meta!: Table<Meta, string>;

  constructor() {
    super('my-budget');
    this.version(1).stores({
      categories: '&id, name',
      months: '&id',
      monthLines: '&id, monthId, categoryId',
      expenses: '&id, monthId, categoryId, date',
      meta: '&key',
    });
  }
}

export const db = new BudgetDB();

export const DEFAULT_META: Meta = { key: 'meta', schemaVersion: 1, onboarded: false };

export async function getMeta(): Promise<Meta> {
  const meta = await db.meta.get('meta');
  if (meta) return meta;
  await db.meta.put(DEFAULT_META);
  return { ...DEFAULT_META };
}

export async function updateMeta(patch: Partial<Meta>): Promise<void> {
  const meta = await getMeta();
  await db.meta.put({ ...meta, ...patch, key: 'meta' });
}

export async function resetDb(): Promise<void> {
  await db.transaction('rw', [db.categories, db.months, db.monthLines, db.expenses, db.meta], async () => {
    await Promise.all([db.categories.clear(), db.months.clear(), db.monthLines.clear(), db.expenses.clear(), db.meta.clear()]);
  });
}
