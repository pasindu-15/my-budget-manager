import type { CategoryKind } from '../domain/types';

/**
 * Category names from the owner's November 2026 workbook, with limit 0.
 * Real limits are personal and arrive only through the Excel import (spec §9, §10.3).
 */
const VARIABLE = [
  'Utilities', 'Fish/Meat/Eggs', 'Groceries', 'Vegetables', 'Fruits', 'Dairy Products', 'Transport',
  'Outing', 'Credit Card installments', 'Clothes', 'Donation/Gift', 'Rent', 'Amma', 'Other',
];
const FIXED = ['Personal Loan', 'Lease', 'Housing Loan'];

export const DEFAULT_CATEGORIES: { name: string; kind: CategoryKind; limit: number }[] = [
  ...VARIABLE.map((name) => ({ name, kind: 'variable' as const, limit: 0 })),
  ...FIXED.map((name) => ({ name, kind: 'fixed' as const, limit: 0 })),
];
