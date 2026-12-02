import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import type { Expense, MonthId } from '../domain/types';
import { db, DEFAULT_META } from './db';
import { ensureMonth, loadMonthView } from './months';

/** The month's view, creating the month on first visit. */
export function useMonthView(monthId: MonthId) {
  useEffect(() => {
    void ensureMonth(monthId);
  }, [monthId]);
  return useLiveQuery(() => loadMonthView(monthId), [monthId]);
}

export type ExpenseRow = Expense & { categoryName: string };

export function useMonthExpenses(monthId: MonthId): ExpenseRow[] | undefined {
  return useLiveQuery(async () => {
    const [expenses, categories] = await Promise.all([
      db.expenses.where('monthId').equals(monthId).toArray(),
      db.categories.toArray(),
    ]);
    const names = new Map(categories.map((c) => [c.id, c.name]));
    return expenses.map((e) => ({ ...e, categoryName: names.get(e.categoryId) ?? '—' }));
  }, [monthId]);
}

export function useMeta() {
  // Live queries are read-only, so fall back to the defaults instead of writing them.
  return useLiveQuery(async () => (await db.meta.get('meta')) ?? { ...DEFAULT_META }, []);
}
