import type { Category, Expense, MonthLine, MonthId } from '../../src/domain/types';

/** November 2026 figures from the spec §7 acceptance oracle. */
export const VARIABLE: [name: string, limit: number, spent: number][] = [
  ['Utilities', 15000, 6100],
  ['Fish/Meat/Eggs', 15000, 7435],
  ['Groceries', 35000, 7625],
  ['Vegetables', 7000, 5870],
  ['Fruits', 6000, 7445],
  ['Dairy Products', 6000, 7200],
  ['Transport', 40000, 61900],
  ['Outing', 30000, 19390],
  ['Credit Card installments', 103000, 68500],
  ['Clothes', 8000, 36570],
  ['Donation/Gift', 3000, 10280],
  ['Rent', 46000, 46000],
  ['Amma', 30000, 32092],
  ['Other', 17000, 17275],
];
export const FIXED: [name: string, limit: number][] = [
  ['Personal Loan', 87000],
  ['Lease', 80000],
  ['Housing Loan', 238000],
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
