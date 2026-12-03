import type { Category, Expense, MonthLine, MonthId } from '../../src/domain/types';

/** Made-up sample month (not the owner's real figures), matching the spec §7 oracle. */
export const VARIABLE: [name: string, limit: number, spent: number][] = [
  ['Utilities', 12000, 5240],
  ['Fish/Meat/Eggs', 10000, 6315],
  ['Groceries', 30000, 8460],
  ['Vegetables', 6000, 4730],
  ['Fruits', 5000, 6120],
  ['Dairy Products', 5000, 5380],
  ['Transport', 25000, 31650],
  ['Outing', 20000, 12870],
  ['Credit Card installments', 50000, 41200],
  ['Clothes', 8000, 21450],
  ['Donation/Gift', 3000, 4160],
  ['Rent', 40000, 40000],
  ['Amma', 20000, 21310],
  ['Other', 10000, 10590],
];
export const FIXED: [name: string, limit: number][] = [
  ['Personal Loan', 50000],
  ['Lease', 60000],
  ['Housing Loan', 150000],
];

export function oracleMonth(monthId: MonthId = '2026-11', spendOverride: Record<string, number> = {}) {
  const categories: Category[] = [];
  const lines: MonthLine[] = [];
  const expenses: Expense[] = [];
  VARIABLE.forEach(([name, limit, spent], i) => {
    const id = `c-${name}`;
    categories.push({ id, name, kind: 'variable' });
    lines.push({ id: `${monthId}:${id}`, monthId, categoryId: id, limit, sortOrder: i });
    const amount = spendOverride[name] ?? spent;
    expenses.push({
      id: `e-${monthId}-${name}`, monthId, date: `${monthId}-01`, categoryId: id,
      amount, createdAt: 0, updatedAt: 0,
    });
  });
  FIXED.forEach(([name, limit], i) => {
    const id = `c-${name}`;
    categories.push({ id, name, kind: 'fixed' });
    lines.push({ id: `${monthId}:${id}`, monthId, categoryId: id, limit, sortOrder: i });
  });
  return { categories, lines, expenses };
}
